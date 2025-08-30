
/**
 * @file WebApp_enhanced.gs
 * @description Versão aprimorada do WebApp com função doPost para submissão de dados
 * @version 2.1.0
 */

/**
 * Função doGet simplificada e otimizada para SIG-TE
 * Ativa todos os sistemas avançados e serve o index.html
 */
function doGet(e) {
  try {
    // Executa a inicialização do sistema através do SystemActivation central.
    // Isso garante que todos os serviços (ServiceRegistry, DataService, DropdownService, AuthService, etc.)
    // estejam ativados antes de renderizar o template do frontend.
    var activationResult;
    try {
      if (typeof activateCompleteSIGTESystem === 'function') {
        activationResult = activateCompleteSIGTESystem();
      } else if (typeof SystemActivation !== 'undefined' && SystemActivation.activateCompleteSIGTESystem) {
        activationResult = SystemActivation.activateCompleteSIGTESystem();
      }
    } catch (activationErr) {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('error', 'WebApp', 'Erro ao ativar o sistema completo', { message: activationErr && activationErr.message ? activationErr.message : String(activationErr) });
      }
      // Se a ativação falhar de forma crítica, mostramos uma página de erro de fallback
      return createFallbackErrorPage('Erro na Ativação do Sistema', 'Falha ao ativar os serviços necessários para o SIG-TE.', activationErr && activationErr.message ? activationErr.message : String(activationErr));
    }

    // Se a ativação retornou um objeto indicando falha crítica, usar a página de erro apropriada
    if (activationResult && activationResult.success === false) {
      return createErrorPage(activationResult);
    }

    // Se a ativação retornou estado DEGRADED, carregar modo limitado
    if (activationResult && activationResult.state === 'DEGRADED') {
      return loadApplicationWithLimitedServices(activationResult);
    }

    // No caminho saudável: criar template para index e avaliar para executar scriptlets do lado servidor
    var template = HtmlService.createTemplateFromFile('index');

    // Expor alguns dados de inicialização no template para uso em scriptlets (index.html)
    // Não adicionamos dados sensíveis; somente metadados de ativação e atalhos úteis.
    try {
      template.SIGTE_INIT = activationResult || {};
      // Expor função include já disponível globalmente (Html scriptlets podem chamar <?= include('partial') ?>)
      // Se existirem dados de dashboard disponíveis no momento da ativação, exponha-os também:
      if (typeof getDashboardData === 'function') {
        try {
          template.SIGTE_DASHBOARD = getDashboardData();
        } catch (dashErr) {
          _safeWebAppLog('warn', 'Não foi possível obter dados do dashboard durante doGet: ' + (dashErr && dashErr.message ? dashErr.message : dashErr));
          template.SIGTE_DASHBOARD = { success: false, data: {} };
        }
      } else {
        template.SIGTE_DASHBOARD = { success: false, data: {} };
      }
    } catch (exposeErr) {
      _safeWebAppLog('warn', 'Falha ao expor variáveis no template do index: ' + (exposeErr && exposeErr.message ? exposeErr.message : exposeErr));
    }

    var evaluated = template.evaluate();
    evaluated.setTitle('SIG-TE - Sistema Integrado de Gestão de Transporte Escolar');
    evaluated.setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
    return evaluated;
  } catch (err) {
    _safeWebAppLog('error', 'Erro no doGet durante inicialização', { message: err && err.message ? err.message : String(err) });
    return _createFallbackErrorPage('Erro na Inicialização', 'Ocorreu um erro ao iniciar o SIG-TE.', err && err.message ? err.message : String(err));
  }
}

/**
 * @function _createErrorPage
 * @description Cria uma página de erro HTML formatada para exibir falhas de inicialização.
 * @param {Object} result - O objeto de resultado da falha de inicialização.
 * @returns {HtmlService.HtmlOutput} A página de erro HTML.
 */
function _createErrorPage(result) {
  let errorDetails = 'Não há detalhes disponíveis.';
  if (result && result.results) {
      const criticalFailures = result.results.critical.filter(r => r.status === 'failure');
      if (criticalFailures.length > 0) {
          errorDetails = 'Falha em serviços críticos: ' + criticalFailures.map(f => `${f.name} (${f.message})`).join(', ');
      } else {
          const importantFailures = result.results.important.filter(r => r.status === 'failure');
          if (importantFailures.length > 0) {
             errorDetails = 'Falha em serviços importantes: ' + importantFailures.map(f => `${f.name} (${f.message})`).join(', ');
          }
      }
  } else if (result && result.details) {
      errorDetails = result.details;
  }

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Erro de Inicialização do Sistema</title>
        <style>
          body { font-family: Arial, sans-serif; background-color: #f4f4f4; color: #333; text-align: center; padding: 50px; }
          .container { background-color: #fff; padding: 30px; border-radius: 8px; box-shadow: 0 0 15px rgba(0,0,0,0.1); display: inline-block; }
          h1 { color: #d9534f; }
          p { font-size: 1.1em; }
          .details { margin-top: 20px; padding: 15px; background-color: #f9f2f4; border: 1px solid #d9534f; border-radius: 5px; text-align: left; }
        </style>
      </head>
      <body>
        <div class="container">
          <h1>Ocorreu um Erro Crítico</h1>
          <p>O Sistema Integrado de Gestão de Transporte Escolar (SIG-TE) não pôde ser iniciado.</p>
          <div class="details">
            <strong>Detalhes do Erro:</strong>
            <p>${errorDetails}</p>
          </div>
          <p style="margin-top: 25px;">Por favor, contate o suporte técnico.</p>
        </div>
      </body>
    </html>
  `;
  return HtmlService.createHtmlOutput(html)
      .setTitle('Erro de Inicialização do Sistema')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * NOVA FUNÇÃO: Processa requisições POST do frontend
 * Esta função é chamada quando o frontend envia dados via POST
 * @param {Object} e - Evento de requisição HTTP POST
 * @returns {Object} Resposta JSON com resultado da operação
 */
function doPost(e) {
  // Verificação simples sem logging para evitar erros durante inicialização
  if (!e || !e.postData) {
    return ContentService
      .createTextOutput(JSON.stringify({
        success: false,
        message: 'Requisição inválida',
        error: 'INVALID_REQUEST'
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  
  var requestStartTime = Date.now();
  
  try {

    // Log da requisição POST
    _safeWebAppLog('info', 'Iniciando doPost: Processando submissão de dados', {
      contentLength: e.postData ? e.postData.length : 0,
      contentType: e.postData ? e.postData.type : 'unknown',
      timestamp: new Date().toISOString()
    });

    // Verificar se há dados POST
    if (!e.postData || !e.postData.contents) {
      _safeWebAppLog('error', 'Requisição POST sem dados');
      return ContentService
        .createTextOutput(JSON.stringify({
          success: false,
          message: 'Nenhum dado foi enviado na requisição',
          error: 'NO_POST_DATA'
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // Parse dos dados JSON
    var postData;
    try {
      postData = JSON.parse(e.postData.contents);
    } catch (parseError) {
      _safeWebAppLog('error', 'Erro ao fazer parse dos dados JSON: ' + parseError.message);
      return ContentService
        .createTextOutput(JSON.stringify({
          success: false,
          message: 'Dados JSON inválidos',
          error: 'INVALID_JSON'
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // Validar estrutura básica dos dados
    if (!postData.action) {
      _safeWebAppLog('error', 'Ação não especificada nos dados POST');
      return ContentService
        .createTextOutput(JSON.stringify({
          success: false,
          message: 'Ação não especificada',
          error: 'NO_ACTION'
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    _safeWebAppLog('info', `Processando ação: ${postData.action}`, {
      dataKeys: Object.keys(postData.data || {}),
      action: postData.action
    });

    // Processar diferentes tipos de ação
    var result;
    switch (postData.action) {
      case 'saveFrequencia':
        result = processFrequenciaSubmission(postData.data);
        break;
      
      case 'saveAluno':
        result = processAlunoSubmission(postData.data);
        break;
      
      case 'saveRota':
        result = processRotaSubmission(postData.data);
        break;
      
      case 'saveVeiculo':
        result = processVeiculoSubmission(postData.data);
        break;
      
      case 'saveMonitor':
        result = processMonitorSubmission(postData.data);
        break;
      
      case 'getAlunosByRota':
        result = getAlunosByRota(postData.data.rotaId);
        break;
      
      case 'getDashboardData':
        result = getDashboardData();
        break;

      case 'generateSmartInsights':
        try {
          // Preparar dados básicos para a IA: dashboard + amostra de abas relevantes (FREQUENCIA, ALUNOS, ONIBUS)
          var dashboardResult = getDashboardData();
          var dataForAI = { dashboard: (dashboardResult && dashboardResult.data) ? dashboardResult.data : {} };

          try {
            var ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
            var sheetNames = ['FREQUENCIA', 'ALUNOS', 'ONIBUS'];
            sheetNames.forEach(function(name) {
              var sh = ss.getSheetByName(name);
              if (sh) {
                var values = sh.getDataRange().getValues();
                if (values && values.length > 1) {
                  var headers = values[0].map(function(h){ return String(h || '').trim(); });
                  // Pegar apenas as últimas 200 linhas para não sobrecarregar
                  var rows = values.slice(1);
                  if (rows.length > 200) rows = rows.slice(rows.length - 200);
                  var objs = rows.map(function(r) {
                    var obj = {};
                    for (var i = 0; i < headers.length; i++) {
                      var key = headers[i] || ('col_' + i);
                      obj[key] = r[i];
                    }
                    return obj;
                  });
                  dataForAI[name.toLowerCase()] = objs;
                } else {
                  dataForAI[name.toLowerCase()] = [];
                }
              }
            });
          } catch (sheetErr) {
            _safeWebAppLog('warn', 'Não foi possível carregar algumas abas para AI: ' + (sheetErr && sheetErr.message ? sheetErr.message : sheetErr));
            // continuar mesmo que falhe a leitura de planilhas
          }

          if (typeof AIIntegrationService !== 'undefined' && AIIntegrationService.generateSmartInsights) {
            var aiResult = AIIntegrationService.generateSmartInsights(dataForAI, 'dashboard');
            result = aiResult;
          } else {
            result = { success: false, message: 'Serviço de IA não disponível', error: 'NO_AI_SERVICE' };
          }
        } catch (aiErr) {
          _safeWebAppLog('error', 'Erro na geração de SmartInsights: ' + (aiErr && aiErr.message ? aiErr.message : aiErr));
          result = { success: false, message: 'Erro ao gerar insights inteligentes', error: 'SMART_INSIGHTS_ERROR' };
        }
        break;

      case 'generateDiagnosticReport':
        // Gera relatório diagnóstico via GeminiReportService (aceita opções: id_rota, nome_escola, range_datas)
        try {
          if (typeof GeminiReportService !== 'undefined' && GeminiReportService.generateDiagnosticReport) {
            var reportResult = GeminiReportService.generateDiagnosticReport(postData.data || {});
            // Garantir que report seja string para transporte ao frontend
            if (reportResult && reportResult.report && typeof reportResult.report !== 'string') {
              try {
                reportResult.report = JSON.stringify(reportResult.report, null, 2);
              } catch (e) {
                reportResult.report = String(reportResult.report);
              }
            }
            result = reportResult;
          } else {
            result = { success: false, message: 'Serviço de relatório não disponível', error: 'NO_REPORT_SERVICE' };
          }
        } catch (reportError) {
          _safeWebAppLog('error', 'Erro ao gerar relatório diagnóstico: ' + reportError.message);
          result = { success: false, message: 'Erro ao gerar relatório diagnóstico: ' + reportError.message, error: 'REPORT_GENERATION_ERROR' };
        }
        break;
      
      default:
        _safeWebAppLog('warn', `Ação não reconhecida: ${postData.action}`);
        result = {
          success: false,
          message: `Ação '${postData.action}' não é suportada`,
          error: 'UNSUPPORTED_ACTION'
        };
    }

    // Log do resultado
    const processingTime = Date.now() - requestStartTime;
    _safeWebAppLog('info', `Ação ${postData.action} processada em ${processingTime}ms`, {
      success: result.success,
      processingTime: processingTime
    });

    // Retornar resposta JSON
    return ContentService
      .createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (criticalError) {
    _safeWebAppLog('error', `Erro crítico no doPost: ${criticalError.message}`, {
      stack: criticalError.stack
    });
    
    return ContentService
      .createTextOutput(JSON.stringify({
        success: false,
        message: 'Erro interno do servidor',
        error: 'INTERNAL_SERVER_ERROR',
        details: criticalError.message
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * Processa submissão de frequência
 * @param {Object} data - Dados da frequência
 * @returns {Object} Resultado da operação
 */
function processFrequenciaSubmission(data) {
  try {
    _safeWebAppLog('info', 'Processando submissão de frequência', {
      rota: data.rota,
      data: data.data,
      alunosCount: data.alunos ? data.alunos.length : 0
    });

    // Validar dados obrigatórios
    if (!data.rota || !data.data || !data.alunos) {
      return {
        success: false,
        message: 'Dados obrigatórios não fornecidos (rota, data, alunos)',
        error: 'MISSING_REQUIRED_DATA'
      };
    }

    // Obter referência da planilha
    const SPREADSHEET_ID = CONFIG.SPREADSHEET_ID;
    var spreadsheet;
    
    try {
      spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    } catch (spreadsheetError) {
      _safeWebAppLog('error', 'Erro ao acessar planilha: ' + spreadsheetError.message);
      return {
        success: false,
        message: 'Erro ao acessar a planilha de dados',
        error: 'SPREADSHEET_ACCESS_ERROR'
      };
    }

    // Obter ou criar aba de frequência
    var frequenciaSheet = spreadsheet.getSheetByName('FREQUENCIA');
    if (!frequenciaSheet) {
      frequenciaSheet = spreadsheet.insertSheet('FREQUENCIA');
      // Adicionar cabeçalhos
      frequenciaSheet.getRange(1, 1, 1, 6).setValues([
        ['ID_Frequencia', 'Data', 'Rota', 'Aluno_ID', 'Nome_Aluno', 'Presente']
      ]);
    }

    // Preparar dados para inserção
    var rowsToInsert = [];
    var frequenciaId = Utilities.getUuid();
    
    data.alunos.forEach(function(aluno) {
      rowsToInsert.push([
        frequenciaId,
        data.data,
        data.rota,
        aluno.id || '',
        aluno.nome || '',
        aluno.presente ? 'SIM' : 'NÃO'
      ]);
    });

    // Inserir dados na planilha
    if (rowsToInsert.length > 0) {
      var lastRow = frequenciaSheet.getLastRow();
      var range = frequenciaSheet.getRange(lastRow + 1, 1, rowsToInsert.length, 6);
      range.setValues(rowsToInsert);
      
      _safeWebAppLog('info', `Frequência salva com sucesso: ${rowsToInsert.length} registros inseridos`);
      
      return {
        success: true,
        message: `Frequência salva com sucesso! ${rowsToInsert.length} alunos registrados.`,
        data: {
          frequenciaId: frequenciaId,
          registrosInseridos: rowsToInsert.length,
          rota: data.rota,
          data: data.data
        }
      };
    } else {
      return {
        success: false,
        message: 'Nenhum aluno foi fornecido para registro de frequência',
        error: 'NO_STUDENTS_PROVIDED'
      };
    }

  } catch (error) {
    _safeWebAppLog('error', 'Erro ao processar frequência: ' + error.message);
    return {
      success: false,
      message: 'Erro ao salvar frequência: ' + error.message,
      error: 'FREQUENCIA_SAVE_ERROR'
    };
  }
}

/**
 * Processa submissão de aluno
 * @param {Object} data - Dados do aluno
 * @returns {Object} Resultado da operação
 */
function processAlunoSubmission(data) {
  try {
    _safeWebAppLog('info', 'Processando submissão de aluno', {
      nome: data.nome,
      escola: data.escola
    });

    // Usar DataService se disponível
    if (typeof DataService !== 'undefined' && DataService.saveEntityData) {
      return DataService.saveEntityData('alunos', data);
    }

    // Fallback para acesso direto à planilha
    const SPREADSHEET_ID = CONFIG.SPREADSHEET_ID;
    var spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    var alunosSheet = spreadsheet.getSheetByName('ALUNOS');
    
    if (!alunosSheet) {
      return {
        success: false,
        message: 'Aba ALUNOS não encontrada na planilha',
        error: 'SHEET_NOT_FOUND'
      };
    }

    // Adicionar aluno
    var lastRow = alunosSheet.getLastRow();
    var newId = 'ALU' + Date.now();
    
    alunosSheet.getRange(lastRow + 1, 1, 1, 8).setValues([[
      newId,
      data.nome || '',
      data.escola || '',
      data.serie || '',
      data.endereco || '',
      data.responsavel || '',
      data.telefone || '',
      data.rota || ''
    ]]);

    return {
      success: true,
      message: 'Aluno cadastrado com sucesso!',
      data: { id: newId, nome: data.nome }
    };

  } catch (error) {
    _safeWebAppLog('error', 'Erro ao processar aluno: ' + error.message);
    return {
      success: false,
      message: 'Erro ao salvar aluno: ' + error.message,
      error: 'ALUNO_SAVE_ERROR'
    };
  }
}

/**
 * Processa submissão de rota
 * @param {Object} data - Dados da rota
 * @returns {Object} Resultado da operação
 */
function processRotaSubmission(data) {
  try {
    _safeWebAppLog('info', 'Processando submissão de rota', {
      nome: data.nome,
      veiculo: data.veiculo
    });

    // Usar DataService se disponível
    if (typeof DataService !== 'undefined' && DataService.saveEntityData) {
      return DataService.saveEntityData('rotas', data);
    }

    // Fallback para acesso direto à planilha
    const SPREADSHEET_ID = CONFIG.SPREADSHEET_ID;
    var spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    var rotasSheet = spreadsheet.getSheetByName('ROTAS');
    
    if (!rotasSheet) {
      return {
        success: false,
        message: 'Aba ROTAS não encontrada na planilha',
        error: 'SHEET_NOT_FOUND'
      };
    }

    // Adicionar rota
    var lastRow = rotasSheet.getLastRow();
    var newId = 'ROT' + Date.now();
    
    rotasSheet.getRange(lastRow + 1, 1, 1, 6).setValues([[
      newId,
      data.nome || '',
      data.veiculo || '',
      data.monitor || '',
      data.horario || '',
      data.observacoes || ''
    ]]);

    return {
      success: true,
      message: 'Rota cadastrada com sucesso!',
      data: { id: newId, nome: data.nome }
    };

  } catch (error) {
    _safeWebAppLog('error', 'Erro ao processar rota: ' + error.message);
    return {
      success: false,
      message: 'Erro ao salvar rota: ' + error.message,
      error: 'ROTA_SAVE_ERROR'
    };
  }
}

/**
 * Processa submissão de veículo
 * @param {Object} data - Dados do veículo
 * @returns {Object} Resultado da operação
 */
function processVeiculoSubmission(data) {
  try {
    _safeWebAppLog('info', 'Processando submissão de veículo', {
      placa: data.placa,
      modelo: data.modelo
    });

    // Usar DataService se disponível
    if (typeof DataService !== 'undefined' && DataService.saveEntityData) {
      return DataService.saveEntityData('onibus', data);
    }

    // Fallback para acesso direto à planilha
    const SPREADSHEET_ID = CONFIG.SPREADSHEET_ID;
    var spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    var veiculosSheet = spreadsheet.getSheetByName('ONIBUS');
    
    if (!veiculosSheet) {
      return {
        success: false,
        message: 'Aba ONIBUS não encontrada na planilha',
        error: 'SHEET_NOT_FOUND'
      };
    }

    // Adicionar veículo
    var lastRow = veiculosSheet.getLastRow();
    var newId = 'VEI' + Date.now();
    
    veiculosSheet.getRange(lastRow + 1, 1, 1, 7).setValues([[
      newId,
      data.placa || '',
      data.modelo || '',
      data.capacidade || '',
      data.ano || '',
      data.status || 'ATIVO',
      data.observacoes || ''
    ]]);

    return {
      success: true,
      message: 'Veículo cadastrado com sucesso!',
      data: { id: newId, placa: data.placa }
    };

  } catch (error) {
    _safeWebAppLog('error', 'Erro ao processar veículo: ' + error.message);
    return {
      success: false,
      message: 'Erro ao salvar veículo: ' + error.message,
      error: 'VEICULO_SAVE_ERROR'
    };
  }
}

/**
 * Processa submissão de monitor
 * @param {Object} data - Dados do monitor
 * @returns {Object} Resultado da operação
 */
function processMonitorSubmission(data) {
  try {
    _safeWebAppLog('info', 'Processando submissão de monitor', {
      nome: data.nome,
      telefone: data.telefone
    });

    // Usar DataService se disponível
    if (typeof DataService !== 'undefined' && DataService.saveEntityData) {
      return DataService.saveEntityData('monitores', data);
    }

    // Fallback para acesso direto à planilha
    const SPREADSHEET_ID = CONFIG.SPREADSHEET_ID;
    var spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    var monitoresSheet = spreadsheet.getSheetByName('MONITORES');
    
    if (!monitoresSheet) {
      return {
        success: false,
        message: 'Aba MONITORES não encontrada na planilha',
        error: 'SHEET_NOT_FOUND'
      };
    }

    // Adicionar monitor
    var lastRow = monitoresSheet.getLastRow();
    var newId = 'MON' + Date.now();
    
    monitoresSheet.getRange(lastRow + 1, 1, 1, 6).setValues([[
      newId,
      data.nome || '',
      data.telefone || '',
      data.email || '',
      data.endereco || '',
      data.observacoes || ''
    ]]);

    return {
      success: true,
      message: 'Monitor cadastrado com sucesso!',
      data: { id: newId, nome: data.nome }
    };

  } catch (error) {
    _safeWebAppLog('error', 'Erro ao processar monitor: ' + error.message);
    return {
      success: false,
      message: 'Erro ao salvar monitor: ' + error.message,
      error: 'MONITOR_SAVE_ERROR'
    };
  }
}

/**
 * Obtém alunos por rota
 * @param {string} rotaId - ID da rota
 * @returns {Object} Lista de alunos da rota
 */
function getAlunosByRota(rotaId) {
  try {
    _safeWebAppLog('info', 'Buscando alunos por rota', { rotaId: rotaId });

    // Usar DataService se disponível
    if (typeof DataService !== 'undefined' && DataService.getEntityData) {
      var alunos = DataService.getEntityData('alunos');
      if (alunos.success) {
        var alunosDaRota = alunos.data.filter(function(aluno) {
          return aluno.rota === rotaId;
        });
        
        return {
          success: true,
          data: alunosDaRota.map(function(aluno) {
            return {
              id: aluno.id,
              nome: aluno.nome,
              presente: true // Por padrão, todos marcados como presentes
            };
          })
        };
      }
    }

    // Fallback para acesso direto à planilha
    const SPREADSHEET_ID = CONFIG.SPREADSHEET_ID;
    var spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    var alunosSheet = spreadsheet.getSheetByName('ALUNOS');
    
    if (!alunosSheet) {
      return {
        success: false,
        message: 'Aba ALUNOS não encontrada na planilha',
        error: 'SHEET_NOT_FOUND'
      };
    }

    var data = alunosSheet.getDataRange().getValues();
    var headers = data[0];
    var alunosDaRota = [];

    // Encontrar índice da coluna rota
    var rotaIndex = headers.indexOf('Rota');
    var nomeIndex = headers.indexOf('Nome');
    var idIndex = headers.indexOf('ID_Aluno');

    if (rotaIndex === -1 || nomeIndex === -1 || idIndex === -1) {
      return {
        success: false,
        message: 'Colunas necessárias não encontradas na planilha',
        error: 'MISSING_COLUMNS'
      };
    }

    // Filtrar alunos da rota
    for (var i = 1; i < data.length; i++) {
      if (data[i][rotaIndex] === rotaId) {
        alunosDaRota.push({
          id: data[i][idIndex],
          nome: data[i][nomeIndex],
          presente: true // Por padrão, todos marcados como presentes
        });
      }
    }

    return {
      success: true,
      data: alunosDaRota
    };

  } catch (error) {
    _safeWebAppLog('error', 'Erro ao buscar alunos por rota: ' + error.message);
    return {
      success: false,
      message: 'Erro ao buscar alunos: ' + error.message,
      error: 'GET_ALUNOS_ERROR'
    };
  }
}

/**
 * Obtém dados do dashboard
 * @returns {Object} Dados do dashboard
 */
// include(filename) definido mais abaixo com logging seguro (_safeWebAppLog).
// Removida a definição simples duplicada para evitar conflitos de função.

function getDashboardData() {
  try {
    _safeWebAppLog('info', 'Buscando dados do dashboard');

    // Usar DataService se disponível
    if (typeof DataService !== 'undefined' && DataService.getDashboardData) {
      return DataService.getDashboardData();
    }

    // Fallback básico
    return {
      success: true,
      data: {
        totalAlunos: 0,
        totalRotas: 0,
        totalVeiculos: 0,
        totalMonitores: 0,
        frequenciaHoje: 0
      }
    };

  } catch (error) {
    _safeWebAppLog('error', 'Erro ao buscar dados do dashboard: ' + error.message);
    return {
      success: false,
      message: 'Erro ao buscar dados do dashboard: ' + error.message,
      error: 'DASHBOARD_ERROR'
    };
  }
}

/**
 * Processa uma consulta do chatbot vinda do frontend.
 * @param {string} query A consulta do usuário.
 * @returns {{success: boolean, response: string, tool: string|null}}
 */
function query(query) {
  try {
    // Adiciona log para a chamada da função global
    _safeWebAppLog('info', 'Função global query() chamada.', { query: query });

    // Validação para garantir que o ChatbotService está disponível
    if (typeof ChatbotService === 'undefined' || !ChatbotService.processQuery) {
      _safeWebAppLog('error', 'ChatbotService não está disponível ou processQuery não foi encontrado.');
      return { success: false, response: 'O serviço de chatbot não está disponível no momento.', tool: null };
    }

    // Chama o método processQuery do ChatbotService
    const result = ChatbotService.processQuery(query);
    return result;

  } catch (e) {
    // Log de erro centralizado
    _safeWebAppLog('error', 'Erro na função global query()', { error: e.message, stack: e.stack });
    return { success: false, response: 'Ocorreu um erro inesperado ao processar sua pergunta.', tool: null };
  }
}

/**
 * Carrega aplicação com serviços limitados quando inicialização parcial
 * @param {Object} initResult - Resultado da inicialização parcial
 * @returns {HtmlOutput} Interface com funcionalidade limitada
 */
function _loadApplicationWithLimitedServices(initResult) {
  try {
    var htmlFile = HtmlService.createHtmlOutputFromFile('index');
    htmlFile.setTitle('SIG-TE - Modo Limitado');
    
    // Adicionar aviso sobre modo limitado
    var limitedModeScript = '<script>' +
      'window.SIGTE_LIMITED_MODE = true;' +
      'window.SIGTE_INIT_RESULT = ' + JSON.stringify(initResult) + ';' +
      "console.warn('SIG-TE rodando em modo limitado - algumas funcionalidades podem não estar disponíveis');" +
      '</script>';
    
    // Injetar script no HTML (método alternativo)
    var originalContent = htmlFile.getContent();
    var modifiedContent = originalContent.replace('</head>', limitedModeScript + '</head>');
    
    return HtmlService.createHtmlOutput(modifiedContent)
      .setTitle('SIG-TE - Modo Limitado');
      
  } catch (error) {
    _safeWebAppLog('error', 'Erro ao carregar modo limitado: ' + (error && error.message ? error.message : error));
    return _createFallbackErrorPage('Erro no Modo de Recuperação', 
      'Nem mesmo o modo limitado pôde ser carregado.', error && error.message ? error.message : String(error));
  }
}

/**
 * Cria página de erro de fallback quando tudo mais falha
 * @param {string} title - Título do erro
 * @param {string} message - Mensagem principal
 * @param {string} details - Detalhes técnicos
 * @returns {HtmlOutput} Página de erro
 */
function _createFallbackErrorPage(title, message, details) {
  const errorHtml = `
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>SIG-TE - ${title}</title>
      <style>
        body { font-family: Arial, sans-serif; margin: 40px; background: #f5f5f5; }
        .error-container { background: white; padding: 30px; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); max-width: 600px; margin: 0 auto; }
        .error-icon { font-size: 48px; color: #e74c3c; text-align: center; margin-bottom: 20px; }
        .error-title { color: #2c3e50; font-size: 24px; margin-bottom: 15px; text-align: center; }
        .error-message { color: #34495e; font-size: 16px; line-height: 1.6; margin-bottom: 20px; }
        .error-details { background: #ecf0f1; padding: 15px; border-radius: 4px; font-family: monospace; font-size: 12px; color: #7f8c8d; word-break: break-all; }
        .retry-button { background: #3498db; color: white; padding: 12px 24px; border: none; border-radius: 4px; cursor: pointer; font-size: 16px; margin-top: 20px; width: 100%; }
        .retry-button:hover { background: #2980b9; }
      </style>
    </head>
    <body>
      <div class="error-container">
        <div class="error-icon">⚠️</div>
        <h1 class="error-title">${title}</h1>
        <p class="error-message">${message}</p>
        <button class="retry-button" onclick="window.location.reload()">🔄 Tentar Novamente</button>
        <details style="margin-top: 20px;">
          <summary style="cursor: pointer; color: #7f8c8d;">Detalhes Técnicos</summary>
          <div class="error-details">${details}</div>
        </details>
        <p style="text-align: center; color: #95a5a6; font-size: 12px; margin-top: 30px;">
          SIG-TE v2.1 - Sistema de Transporte Escolar<br>
          Timestamp: ${new Date().toISOString()}
        </p>
      </div>
    </body>
    </html>
  `;
  
  return HtmlService.createHtmlOutput(errorHtml).setTitle(`SIG-TE - ${title}`);
}

/**
 * Log seguro que funciona mesmo antes da inicialização completa
 * @param {string} level - Nível do log
 * @param {string} message - Mensagem
 * @param {Object} metadata - Metadados opcionais
 */
function _safeWebAppLog(level, message, metadata = {}) {
  try {
    if (typeof LoggerService !== 'undefined' && LoggerService && LoggerService.logEvent) {
      LoggerService.logEvent(level, 'WebApp', message, metadata);
    }
  } catch (error) {
    // Silencioso em produção
  }
}

/**
 * Helper de template para incluir arquivos HTML parciais em templates GAS.
 * Uso no HTML: <?= include('styles'); ?> irá injetar o conteúdo de `styles.html`.
 * @param {string} filename Nome do arquivo (sem extensão .html)
 * @returns {string} Conteúdo HTML do arquivo solicitado
 */
function include(filename) {
  try {
    _safeWebAppLog('info', 'Include template solicitado', { filename: filename });
    return HtmlService.createHtmlOutputFromFile(filename).getContent();
  } catch (e) {
    _safeWebAppLog('error', 'Erro no include: ' + (e && e.message ? e.message : e), { filename: filename });
    return '<!-- include error: ' + (e && e.message ? e.message : e) + ' -->';
  }
}

/**
 * Exposed API: Retorna notificações filtradas (CRE-PP)
 * Usado pelo frontend via google.script.run.getCreppNotifications(options)
 * @param {{category?: string, type?: string, sinceMinutes?: number}} options
 * @returns {{success: boolean, data?: any[], message?: string}}
 */
function getCreppNotifications(options) {
  try {
    _safeWebAppLog('info', 'getCreppNotifications chamado', { options: options || {} });
    if (typeof NotificationService !== 'undefined' && NotificationService.getNotifications) {
      return NotificationService.getNotifications(options || {});
    }
    return { success: false, message: 'NotificationService não disponível', error: 'NO_NOTIFICATION_SERVICE' };
  } catch (e) {
    _safeWebAppLog('error', 'Erro em getCreppNotifications: ' + (e && e.message ? e.message : e));
    return { success: false, message: 'Falha ao obter notificações', error: 'GET_NOTIFICATIONS_ERROR' };
  }
}

/**
 * Exposed API: Executa verificação de risco de evasão e retorna alertas
 * Usado pelo frontend via google.script.run.runCreppDropoutRiskCheck()
 * @returns {{success: boolean, data?: any[], message?: string}}
 */
function runCreppDropoutRiskCheck() {
  try {
    _safeWebAppLog('info', 'runCreppDropoutRiskCheck chamado');
    if (typeof NotificationService !== 'undefined' && NotificationService.runDropoutRiskCheck) {
      return NotificationService.runDropoutRiskCheck();
    }
    return { success: false, message: 'NotificationService não disponível', error: 'NO_NOTIFICATION_SERVICE' };
  } catch (e) {
    _safeWebAppLog('error', 'Erro em runCreppDropoutRiskCheck: ' + (e && e.message ? e.message : e));
    return { success: false, message: 'Falha ao executar verificação de evasão', error: 'RUN_DROPOUT_CHECK_ERROR' };
  }
}
