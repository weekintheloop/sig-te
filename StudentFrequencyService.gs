/**
 * Serviço para registro e gerenciamento da frequência dos alunos.
 *
 * Adições:
 * - Verificação de id_token usando CLIENT_ID definido em Script Properties
 * - Verificação da lista de Monitores (planilha indicada) para permitir registro
 * - Função pública `authorizeAndRecordAttendance` que valida o token, verifica
 *   permissão do usuário e registra a frequência
 */

var frequencyRecords = [];
var frequencyReports = [];
var attestations = [];

// CLIENT_ID para validação de id_token (definido nas Script Properties)
const CLIENT_ID = PropertiesService.getScriptProperties().getProperty('GOOGLE_AUTH_CLIENT_ID');

// ID da planilha onde está a aba "Monitores"
const MONITORES_SPREADSHEET_ID = '1eS0XnLG5SY-KgkSrsdeyaY7-IbQfUJBPo8XOsU_YB4U';
const MONITORES_SHEET_NAME = 'Monitores';
const MONITORES_EMAIL_COLUMN_INDEX = 5; // Coluna E

// ------------------------- Autenticação / Autorização -------------------------

/**
 * Verifica um id_token enviado pelo cliente usando o endpoint tokeninfo do Google.
 * Retorna o e-mail do usuário se válido, ou lança erro em caso de falha.
 */
function verifyIdToken(idToken) {
  if (!idToken) {
    throw new Error('id_token ausente.');
  }

  try {
    var url = 'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken);
    var response = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    var code = response.getResponseCode();
    if (code !== 200) {
      throw new Error('Falha na verificação do id_token. Código: ' + code);
    }

    var info = JSON.parse(response.getContentText());

    // Verifica se o token foi emitido para o CLIENT_ID esperado
    if (!CLIENT_ID) {
      throw new Error('CLIENT_ID não configurado nas Script Properties.');
    }
    if (info.aud !== CLIENT_ID) {
      throw new Error('id_token inválido para este CLIENT_ID.');
    }

    // Retorna o e-mail verificado
    return info.email;
  } catch (e) {
    throw new Error('Erro ao verificar id_token: ' + e.message);
  }
}

/**
 * Verifica se o e-mail informado consta na coluna E da aba "Monitores"
 * da planilha MONITORES_SPREADSHEET_ID.
 * Retorna true se encontrado, false caso contrário.
 */
function isEmailInMonitores(email) {
  if (!email) return false;
  try {
    var ss = SpreadsheetApp.openById(MONITORES_SPREADSHEET_ID);
    var sheet = ss.getSheetByName(MONITORES_SHEET_NAME);
    if (!sheet) return false;

    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return false; // sem dados além do cabeçalho

    var startRow = 2; // assumindo cabeçalho na primeira linha
    var numRows = lastRow - startRow + 1;
    var range = sheet.getRange(startRow, MONITORES_EMAIL_COLUMN_INDEX, numRows, 1);
    var values = range.getValues();

    var lowerEmail = String(email).trim().toLowerCase();
    for (var i = 0; i < values.length; i++) {
      var cell = values[i][0];
      if (cell && String(cell).trim().toLowerCase() === lowerEmail) {
        return true;
      }
    }
    return false;
  } catch (e) {
    // Em caso de erro ao acessar a planilha, não permitir ação por segurança
    throw new Error('Erro ao verificar Monitores: ' + e.message);
  }
}

/**
 * Função pública que recebe um id_token (do cliente), valida o token,
 * verifica se o e-mail está autorizado (consta na aba Monitores) e,
 * se autorizado, registra a frequência chamando recordDailyAttendance.
 *
 * Parâmetros:
 * - idToken: string (id_token do Google Sign-In)
 * - studentId, routeId, date, status, educationalLevel: mesmos da função original
 *
 * Lança erro em caso de não-autorização ou problemas.
 */
function authorizeAndRecordAttendance(idToken, studentId, routeId, date, status, educationalLevel) {
  // 1) Verifica token e obtém o e-mail
  var userEmail = verifyIdToken(idToken);
  if (!userEmail) {
    throw new Error('Usuário não autenticado.');
  }

  // 2) Autoriza se o e-mail estiver na lista de Monitores
  var authorized = false;
  try {
    authorized = isEmailInMonitores(userEmail);
  } catch (e) {
    throw new Error('Erro durante verificação de permissão: ' + e.message);
  }

  if (!authorized) {
    // Permitir explicitamente o e-mail solicitado (caso queira tratar como exceção)
    var fallbackEmail = 'emodiversa@gmail.com';
    if (userEmail.trim().toLowerCase() === fallbackEmail) {
      authorized = true;
    }
  }

  if (!authorized) {
    throw new Error('Usuário (' + userEmail + ') não autorizado para registrar frequência.');
  }

  // 3) Se autorizado, registrar frequência
  return recordDailyAttendance(studentId, routeId, date, status, educationalLevel, userEmail);
}

// ------------------------- Funções existentes (mantidas / ajustadas) -------------------------

/**
 * 6. Registrar frequência diária
 * Agora retorna o registro criado (inclui email do registrador quando disponível).
 * Esta função pode ser chamada internamente por authorizeAndRecordAttendance.
 */
function recordDailyAttendance(studentId, routeId, date, status, educationalLevel, registrarEmail) {
  var record = {
    studentId: studentId,
    routeId: routeId,
    date: date,
    status: status,
    educationalLevel: educationalLevel,
    registrarEmail: registrarEmail || null,
    createdAt: new Date()
  };

  frequencyRecords.push(record);
  return record;
}

// 7. Gerar relatório mensal de frequência
function generateMonthlyFrequencyReport(month, year, contractId, routeId) {
  frequencyReports.push({
    id: frequencyReports.length + 1,
    month: month,
    year: year,
    contractId: contractId,
    routeId: routeId,
    status: 'Gerado'
  });
}

// 8. Submeter relatório para atesto
function submitForAttestation(reportId, submitterId) {
  attestations.push({
    reportId: reportId,
    submitterId: submitterId,
    status: 'Pendente',
    submittedAt: new Date()
  });
}

// 9. Realizar atesto de frequência
function attestFrequency(reportId, attesterId, entityType, attestationDate) {
  var attestation = attestations.find(function(a) { return a.reportId === reportId; });
  if (attestation) {
    attestation.status = 'Atestado';
    attestation.attesterId = attesterId;
    attestation.entityType = entityType;
    attestation.attestationDate = attestationDate;
  }
}

// 10. Consultar status de atesto
function getAttestationStatus(reportId) {
  var attestation = attestations.find(function(a) { return a.reportId === reportId; });
  return attestation ? attestation.status : 'Não encontrado';
}
