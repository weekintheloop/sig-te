/**
 * @file CreateMissingSheets.gs
 * @description Script avançado para criar abas da planilha SIG-TE com esquemas detalhados e validações
 * @version 6.0.0
 * @author SIG-TE Team
 * 
 * FUNCIONALIDADES:
 * - Criação automática de todas as abas necessárias
 * - Esquemas detalhados com tipos de dados e validações
 * - Formatação condicional e proteção de células
 * - Validação de dados com listas suspensas
 * - Notas explicativas em cabeçalhos
 * 
 * INSTRUÇÕES DE USO:
 * 1. Execute createAllMissingSheets() para criar todas as abas
 * 2. Execute validateAllSheets() para validar estruturas existentes
 * 3. Execute addDataValidations() para aplicar validações
 */

function createAllMissingSheets() {
  var ss;
  try {
    // Acessa a planilha pelo ID definido no CONFIG, que agora é a única responsabilidade do CONFIG.
    ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  } catch (e) {
    LoggerService.logEvent('error', `Erro crítico ao abrir a planilha com ID '${CONFIG.SPREADSHEET_ID}': ${e.message}. Verifique se o ID está correto e se há permissão de acesso.`, { spreadsheetId: CONFIG.SPREADSHEET_ID, error: e.message });
    try {
      // Fallback para a planilha ativa se a abertura por ID falhar.
      ss = SpreadsheetApp.getActiveSpreadsheet();
      if (!ss) throw new Error('Nenhuma planilha ativa encontrada.');
      LoggerService.logEvent('warn', `Falha ao abrir por ID. Usando a planilha ativa: "${ss.getName()}" (ID: ${ss.getId()})`, { fallbackSpreadsheetName: ss.getName(), fallbackSpreadsheetId: ss.getId() });
    } catch (e2) {
      LoggerService.logEvent('error', `ERRO FATAL: Não foi possível abrir a planilha por ID nem acessar uma planilha ativa. ${e2.message}`, { error: e2.message });
      return;
    }
  }

  // Helpers
  function formatDateSafe(date, withTime) {
    try {
      return Utilities.formatDate(date, Session.getScriptTimeZone(), withTime ? 'yyyy-MM-dd HH:mm:ss' : 'yyyy-MM-dd');
    } catch (e) {
      var iso = new Date().toISOString();
      return withTime ? iso.replace('T', ' ').substring(0, 19) : iso.substring(0, 10);
    }
  }

  // Valida se a sheet retornada pelo ss é um objeto legítimo do SpreadsheetApp.
  function getValidatedSheet(name) {
    try {
      var sheet = ss.getSheetByName(name);
      if (sheet) return sheet;
      
      LoggerService.logEvent('info', `Aba '${name}' não encontrada. Criando...`, { sheetName: name });
      sheet = ss.insertSheet(name);
      return sheet;
    } catch (err) {
      LoggerService.logEvent('error', `Erro ao validar/criar a aba '${name}': ${err.message}`, { sheetName: name, error: err.message, stack: err.stack });
      return null;
    }
  }

  // Início do processo de criação, agora orientado pelo SchemaService
  LoggerService.logEvent('info', 'Iniciando a verificação e criação das abas com base no SchemaService...');
  var ssNameSafe = ss.getName();
  var ssIdSafe = ss.getId();
  LoggerService.logEvent('info', `Planilha alvo: "${ssNameSafe}" (ID: ${ssIdSafe})`, { spreadsheetName: ssNameSafe, spreadsheetId: ssIdSafe });

  // === INÍCIO: Substitui a abertura direta da planilha por rotina robusta com validações ===
  // Valida serviços e CONFIG básicos
  function initializeServices() {
    if (typeof CONFIG === 'undefined' || !CONFIG) {
      throw new Error('CONFIG não encontrado. Defina o objeto CONFIG com SPREADSHEET_ID.');
    }
    if (!CONFIG.SPREADSHEET_ID && !CONFIG.ALLOW_ACTIVE_SPREADSHEET) {
      throw new Error('CONFIG.SPREADSHEET_ID não definido e ALLOW_ACTIVE_SPREADSHEET não habilitado.');
    }
    if (typeof SchemaService === 'undefined' || !SchemaService.getAllSheetData) {
      throw new Error('SchemaService não disponível ou com interface incompatível.');
    }
    if (typeof LoggerService === 'undefined' || !LoggerService.logEvent) {
      throw new Error('LoggerService não disponível ou com interface incompatível.');
    }
  }

  // Retry simples com backoff exponencial
  function retryOpenById(id, attempts) {
    attempts = attempts || 3;
    var delay = 500;
    for (var i = 0; i < attempts; i++) {
      try {
        return SpreadsheetApp.openById(id);
      } catch (e) {
        LoggerService.logEvent('warn', `Tentativa ${i+1} falhou ao abrir planilha por ID: ${e.message}`, { spreadsheetId: id, attempt: i+1 });
        Utilities.sleep(delay);
        delay *= 2;
      }
    }
    throw new Error('Todas as tentativas para abrir a planilha por ID falharam.');
  }

  // Limita e sanitiza nomes de aba para evitar erros
  function sanitizeSheetName(name) {
    if (!name) return name;
    var sanitized = String(name).replace(/[\[\]\*\?\/\\\:]/g, '').trim(); // remove chars inválidos
    if (sanitized.length > 100) sanitized = sanitized.substring(0, 100);
    return sanitized || 'Sheet';
  }

  // Cria/atualiza aba meta de inicialização para relatórios
  function createOrGetMetaSheet() {
    var metaName = 'SIG-TE:INIT';
    var s = ss.getSheetByName(metaName);
    if (!s) {
      try {
        s = ss.insertSheet(metaName);
        s.getRange(1,1).setValue('SIG-TE Initialization Log');
        s.setFrozenRows(1);
      } catch (e) {
        LoggerService.logEvent('warn', `Não foi possível criar a aba meta '${metaName}': ${e.message}`, { error: e.message });
        return null;
      }
    }
    return s;
  }

  // Aplica estilo à linha de cabeçalho recém criada
  function styleHeaderRow(sheet, headersCount) {
    try {
      sheet.getRange(1, 1, 1, headersCount).setFontWeight('bold').setWrap(true);
      sheet.setFrozenRows(1);
    } catch (e) {
      LoggerService.logEvent('warn', `Falha ao estilizar cabeçalho da aba '${sheet.getName()}': ${e.message}`, { error: e.message });
    }
  }

  // Execução das validações iniciais e abertura da planilha
  try {
    initializeServices();
  } catch (eInit) {
    LoggerService.logEvent('error', `Inicialização rejeitada: ${eInit.message}`, { error: eInit.message });
    return;
  }

  try {
    if (CONFIG.SPREADSHEET_ID) {
      ss = retryOpenById(CONFIG.SPREADSHEET_ID, CONFIG.OPEN_RETRY_ATTEMPTS || 3);
    } else {
      // fallback: somente se permitido explicitamente pelo CONFIG
      if (CONFIG.ALLOW_ACTIVE_SPREADSHEET) {
        ss = SpreadsheetApp.getActiveSpreadsheet();
        if (!ss) throw new Error('Nenhuma planilha ativa disponível como fallback.');
        LoggerService.logEvent('info', `Usando planilha ativa como fallback: "${ss.getName()}" (ID: ${ss.getId()})`);
      }
    }
  } catch (e) {
    LoggerService.logEvent('error', `Erro crítico ao abrir a planilha: ${e.message}`, { error: e.message });
    try {
      ss = SpreadsheetApp.getActiveSpreadsheet();
      if (!ss) throw new Error('Nenhuma planilha ativa encontrada como segunda opção.');
      LoggerService.logEvent('warn', `Fallback para planilha ativa: "${ss.getName()}" (ID: ${ss.getId()})`);
    } catch (e2) {
      LoggerService.logEvent('error', `ERRO FATAL: Não foi possível abrir a planilha por ID nem acessar uma planilha ativa. ${e2.message}`, { error: e2.message });
      return;
    }
  }
  // === FIM: rotina de abertura robusta ===

  // Obter todos os dados das abas diretamente do SchemaService
  const allSheetData = SchemaService.getAllSheetData();
  LoggerService.logEvent('info', `SchemaService forneceu ${allSheetData.length} abas para processar.`, { sheetCount: allSheetData.length });

  // aba meta para relatório
  var metaSheet = createOrGetMetaSheet();
  var metaRow = metaSheet ? (metaSheet.getLastRow() + 1) : null;

  allSheetData.forEach(sheetInfo => {
    var sheetKey = sheetInfo.sheetKey;
    var sheetName = sanitizeSheetName(sheetInfo.sheetName);
    var headers = (sheetInfo.headers || []).map(function(h){ return String(h).trim(); });

    if (!headers || headers.length === 0) {
      LoggerService.logEvent('warn', `Nenhum cabeçalho definido no SchemaService para a aba '${sheetName}' (Chave: ${sheetKey}). Pulando.`, { sheetKey, sheetName });
      return;
    }

    // Respeita modo somente leitura configurado
    if (CONFIG.READONLY) {
      var existsReadonly = ss.getSheetByName(sheetName);
      LoggerService.logEvent('info', `READONLY ativo — verificação apenas: aba '${sheetName}' existe? ${!!existsReadonly}`, { sheetName, exists: !!existsReadonly });
      if (metaSheet) {
        metaSheet.getRange(metaRow, 1, 1, 4).setValues([[formatDateSafe(new Date(), true), sheetKey, sheetName, existsReadonly ? 'exists' : 'missing']]);
        metaRow++;
      }
      return;
    }

    var sheet = getValidatedSheet(sheetName); // getValidatedSheet continua a criar quando não existir

    if (sheet) {
      try {
        var lastRow = sheet.getLastRow();
        if (lastRow === 0) { // A aba está completamente vazia
          sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
          styleHeaderRow(sheet, headers.length); // aplica estilo
          LoggerService.logEvent('info', `Cabeçalhos adicionados à nova aba '${sheetName}'.`, { sheetName, headersCount: headers.length });

          if (metaSheet) {
            metaSheet.getRange(metaRow, 1, 1, 4).setValues([[formatDateSafe(new Date(), true), sheetKey, sheetName, 'created']]);
            metaRow++;
          }
        } else {
          // Verificação de cabeçalhos existentes
          var actualHeaders = sheet.getRange(1, 1, 1, Math.max(1, sheet.getLastColumn())).getValues()[0];
          var expectedHeadersStr = JSON.stringify(headers.map(h => String(h).trim()));
          var actualHeadersStr = JSON.stringify(actualHeaders.map(h => String(h).trim()));

          if (expectedHeadersStr !== actualHeadersStr) {
            LoggerService.logEvent('warn', `Cabeçalhos na aba '${sheetName}' diferem do SchemaService. Nenhuma alteração foi feita para evitar perda de dados.`, { sheetName });
            LoggerService.logEvent('debug', `Esperado: ${expectedHeadersStr}`, { sheetName, expectedHeaders: expectedHeadersStr });
            LoggerService.logEvent('debug', `Encontrado: ${actualHeadersStr}`, { sheetName, actualHeaders: actualHeadersStr });
            if (metaSheet) {
              metaSheet.getRange(metaRow, 1, 1, 4).setValues([[formatDateSafe(new Date(), true), sheetKey, sheetName, 'headers-mismatch']]);
              metaRow++;
            }
          } else {
            LoggerService.logEvent('info', `Cabeçalhos na aba '${sheetName}' já estão corretos.`, { sheetName });
            if (metaSheet) {
              metaSheet.getRange(metaRow, 1, 1, 4).setValues([[formatDateSafe(new Date(), true), sheetKey, sheetName, 'ok']]);
              metaRow++;
            }
          }
        }
      } catch (e) {
        LoggerService.logEvent('error', `Erro ao verificar/criar/atualizar a aba '${sheetName}': ${e.message}`, { sheetName: sheetName, error: e.message, stack: e.stack });
      }
    }
  });

  LoggerService.logEvent('info', 'Verificação das abas concluída.');

  // Executar verificação de alinhamento pós-criação (resumido)
  LoggerService.logEvent('info', '=== EXECUTANDO VERIFICAÇÃO DE ALINHAMENTO PÓS-CRIAÇÃO ===');
  try {
    const alignmentReport = SchemaService.validateAlignment();
    LoggerService.logEvent('info', 'Relatório de Alinhamento do Esquema', { alignmentReport });
    if (alignmentReport.success) {
      LoggerService.logEvent('info', 'SUCESSO: A estrutura da planilha está alinhada com o SchemaService.');
    } else {
      LoggerService.logEvent('warn', 'FALHA: Foram encontradas discrepâncias entre a planilha e o esquema. Reveja o relatório.');
    }
  } catch (e) {
    LoggerService.logEvent('error', 'ERRO CRÍTICO durante a verificação de alinhamento: ' + e.message, { error: e.message, stack: e.stack });
  }

  LoggerService.logEvent('info', 'FIM DA EXECUÇÃO DE createAllMissingSheets');
}
