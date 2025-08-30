/**
 * RouteImportService
 * Importação e upsert de dados na planilha "Rotas" com validação e logging seguro.
 *
 * Entradas suportadas:
 *  - importRotasCSV(csvString, options)
 *  - importRotasJSON(arrayOfObjects, options)
 *
 * Opções:
 *  - delimiter: string (default ',')
 *  - computeMetrics: boolean (default true) => calcula Vagas_Ocupadas e Capacidade_Atual
 *  - dryRun: boolean (default false) => valida e reporta sem gravar
 */
var RouteImportService = (function() {
  // =============================
  // Helpers de Log Seguro
  // =============================
  function safeLog(level, context, message, meta) {
    try {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent(level || 'INFO', context || 'RouteImportService', message || '', meta || {});
      } else {
        // Fallback simples
        if (level === 'ERROR') {
          console.error('[RouteImportService]', context, message, meta || {});
        } else if (level === 'WARN') {
          console.warn('[RouteImportService]', context, message, meta || {});
        } else {
          console.log('[RouteImportService]', context, message, meta || {});
        }
      }
    } catch (e) {
      // Evita loop de logging
      console.log('[RouteImportService:fallback]', context, message, (meta || {}), 'logError:', e && e.message);
    }
  }

  // =============================
  // Helpers de Planilha
  // =============================
  function getSheet(name) {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName(name);
    if (!sh) throw new Error('Sheet não encontrada: ' + name);
    return sh;
  }

  function getSheetDataAsObjects(sheetName) {
    var sh = getSheet(sheetName);
    var values = sh.getDataRange().getValues();
    if (!values || values.length < 2) return [];
    var headers = values[0].map(function(h) { return (h || '').toString().trim(); });
    var rows = [];
    for (var i = 1; i < values.length; i++) {
      var row = {};
      for (var j = 0; j < headers.length; j++) {
        row[headers[j]] = values[i][j];
      }
      rows.push(row);
    }
    return rows;
  }

  function upsertRowsByKey(sheetName, keyField, records, headersOrder) {
    var sh = getSheet(sheetName);
    var data = sh.getDataRange().getValues();
    var headers = data.length ? data[0].map(function(h){ return (h || '').toString().trim(); }) : headersOrder;
    if (!headers || !headers.length) throw new Error('Headers não definidos em ' + sheetName);

    // Mapa de índice por chave
    var keyIdx = headers.indexOf(keyField);
    if (keyIdx === -1) throw new Error('Campo chave não encontrado em headers: ' + keyField);

    var indexByKey = {};
    for (var r = 1; r < data.length; r++) {
      var k = data[r][keyIdx];
      if (k !== '' && k !== null) indexByKey[String(k)] = r; // linha existente
    }

    // Garante headers na ordem desejada quando planilha vazia
    if (data.length === 0 && headersOrder && headersOrder.length) {
      sh.getRange(1, 1, 1, headersOrder.length).setValues([headersOrder]);
      headers = headersOrder.slice();
      keyIdx = headers.indexOf(keyField);
    }

    var writes = [];
    records.forEach(function(rec) {
      var row = headers.map(function(h) { return rec[h] !== undefined ? rec[h] : ''; });
      var key = String(rec[keyField] || '');
      if (!key) return; // ignora

      if (indexByKey.hasOwnProperty(key)) {
        // Update
        var rIdx = indexByKey[key] + 1; // 1-based
        writes.push({ type: 'update', rIdx: rIdx, row: row });
      } else {
        // Append
        writes.push({ type: 'append', row: row });
      }
    });

    // Execução em lote simples
    var lastRow = sh.getLastRow();
    writes.forEach(function(w) {
      if (w.type === 'update') {
        sh.getRange(w.rIdx, 1, 1, headers.length).setValues([w.row]);
      } else {
        sh.appendRow(w.row);
      }
    });

    return { updated: writes.filter(function(w){return w.type==='update';}).length,
             inserted: writes.filter(function(w){return w.type==='append';}).length };
  }

  // =============================
  // Esquema Rotas + Validação
  // =============================
  var ROTAS_SHEET = 'Rotas';
  var ROTAS_HEADERS = [
    'ID_Rota',
    'Nome_Rota',
    'Nome_Escola',
    'Turno',
    'ID_Monitor',
    'ID_Onibus',
    'Vagas_Totais_no_Veiculo',
    'Horario_Ida',
    'Horario_Volta',
    'Distancia_KM',
    'Status_Rota',
    'Vagas_Ocupadas',
    'Capacidade_Atual'
  ];

  function normalizeRecord(r) {
    // Trimming + tipos básicos
    var out = {};
    ROTAS_HEADERS.forEach(function(h){ out[h] = r[h] !== undefined ? r[h] : ''; });
    out.ID_Rota = String(out.ID_Rota || '').trim();
    out.Nome_Rota = String(out.Nome_Rota || '').trim();
    out.Nome_Escola = String(out.Nome_Escola || '').trim();
    out.Turno = String(out.Turno || '').trim(); // MANHA/TARDE/NOITE
    out.ID_Monitor = String(out.ID_Monitor || '').trim();
    out.ID_Onibus = String(out.ID_Onibus || '').trim();
    out.Vagas_Totais_no_Veiculo = Number(out.Vagas_Totais_no_Veiculo || 0);
    out.Horario_Ida = out.Horario_Ida || '';
    out.Horario_Volta = out.Horario_Volta || '';
    out.Distancia_KM = Number(out.Distancia_KM || 0);
    out.Status_Rota = String(out.Status_Rota || 'ATIVA').trim();
    out.Vagas_Ocupadas = Number(out.Vagas_Ocupadas || 0);
    out.Capacidade_Atual = Number(out.Capacidade_Atual || 0);
    return out;
  }

  function validateFKs(records) {
    var escolas = new Set(getSheetDataAsObjects('Escolas').map(function(e){ return String(e.Nome_Escola || '').trim(); }));
    var monitores = new Set(getSheetDataAsObjects('Monitores').map(function(m){ return String(m.ID_Monitor || '').trim(); }));
    var onibus = new Set(getSheetDataAsObjects('Onibus').map(function(o){ return String(o.ID_Onibus || '').trim(); }));

    var errors = [];
    records.forEach(function(r, idx){
      if (!r.ID_Rota) errors.push({ index: idx, field: 'ID_Rota', message: 'ID_Rota obrigatório' });
      if (!r.Nome_Rota) errors.push({ index: idx, field: 'Nome_Rota', message: 'Nome_Rota obrigatório' });
      if (!r.Nome_Escola || !escolas.has(r.Nome_Escola)) errors.push({ index: idx, field: 'Nome_Escola', message: 'Escola inexistente: ' + r.Nome_Escola });
      if (r.ID_Monitor && !monitores.has(r.ID_Monitor)) errors.push({ index: idx, field: 'ID_Monitor', message: 'Monitor inexistente: ' + r.ID_Monitor });
      if (r.ID_Onibus && !onibus.has(r.ID_Onibus)) errors.push({ index: idx, field: 'ID_Onibus', message: 'Ônibus inexistente: ' + r.ID_Onibus });
      if (r.Status_Rota && ['ATIVA','INATIVA','MANUTENCAO'].indexOf(r.Status_Rota.toUpperCase()) === -1) {
        errors.push({ index: idx, field: 'Status_Rota', message: 'Status_Rota inválido: ' + r.Status_Rota });
      }
    });
    return errors;
  }

  function computeMetricsForRecords(records) {
    // Vagas_Ocupadas: número de alunos ativos na rota, contando acompanhante como 2
    var alunos = getSheetDataAsObjects('Alunos');
    var byRota = alunos.reduce(function(acc, a){
      var rota = String(a.ID_Rota || '').trim();
      if (!rota) return acc;
      var ativo = String(a.Status_Frequencia || '').toUpperCase();
      if (ativo !== 'ATIVO' && ativo !== 'MATRICULADO') return acc;
      var peso = (String(a.Necessita_Acompanhante || '').toUpperCase() === 'SIM') ? 2 : 1;
      acc[rota] = (acc[rota] || 0) + peso;
      return acc;
    }, {});

    records.forEach(function(r){
      var ocupadas = byRota[r.ID_Rota] || 0;
      r.Vagas_Ocupadas = ocupadas;
      var tot = Number(r.Vagas_Totais_no_Veiculo || 0);
      r.Capacidade_Atual = tot > 0 ? Math.round((ocupadas / tot) * 100) : 0;
    });
  }

  // =============================
  // Importadores públicos
  // =============================
  function importRotasCSV(csvString, options) {
    options = options || {};
    var delimiter = options.delimiter || ',';
    var computeMetrics = options.computeMetrics !== false; // default true
    var dryRun = options.dryRun || false;

    safeLog('INFO', 'RouteImportService', 'Iniciando importRotasCSV');

    // Parse simples CSV
    var lines = (csvString || '').split(/\r?\n/).filter(function(l){ return l.trim().length>0; });
    if (!lines.length) throw new Error('CSV vazio');

    var header = lines[0].split(delimiter).map(function(h){ return h.trim(); });
    var records = [];
    for (var i = 1; i < lines.length; i++) {
      var cols = lines[i].split(delimiter);
      var obj = {};
      for (var j = 0; j < header.length; j++) {
        obj[header[j]] = (cols[j] !== undefined ? cols[j] : '').trim();
      }
      records.push(normalizeRecord(obj));
    }

    if (computeMetrics) computeMetricsForRecords(records);
    var errors = validateFKs(records);
    if (errors.length) {
      safeLog('WARN', 'RouteImportService', 'Validação falhou', { errorsCount: errors.length });
      return { success: false, message: 'Erros de validação', errors: errors, preview: records };
    }

    if (dryRun) {
      return { success: true, message: 'Dry-run OK', inserted: 0, updated: 0, preview: records };
    }

    var res = upsertRowsByKey(ROTAS_SHEET, 'ID_Rota', records, ROTAS_HEADERS);
    safeLog('INFO', 'RouteImportService', 'Import concluído', { inserted: res.inserted, updated: res.updated });
    return { success: true, message: 'Importação concluída', inserted: res.inserted, updated: res.updated };
  }

  function importRotasJSON(arrayOfObjects, options) {
    options = options || {};
    var computeMetrics = options.computeMetrics !== false; // default true
    var dryRun = options.dryRun || false;

    safeLog('INFO', 'RouteImportService', 'Iniciando importRotasJSON', { count: (arrayOfObjects||[]).length });

    var records = (arrayOfObjects || []).map(function(o){ return normalizeRecord(o || {}); });
    if (computeMetrics) computeMetricsForRecords(records);

    var errors = validateFKs(records);
    if (errors.length) {
      safeLog('WARN', 'RouteImportService', 'Validação falhou', { errorsCount: errors.length });
      return { success: false, message: 'Erros de validação', errors: errors, preview: records };
    }

    if (dryRun) {
      return { success: true, message: 'Dry-run OK', inserted: 0, updated: 0, preview: records };
    }

    var res = upsertRowsByKey(ROTAS_SHEET, 'ID_Rota', records, ROTAS_HEADERS);
    safeLog('INFO', 'RouteImportService', 'Import concluído', { inserted: res.inserted, updated: res.updated });
    return { success: true, message: 'Importação concluída', inserted: res.inserted, updated: res.updated };
  }

  // =============================
  // Funções utilitárias públicas
  // =============================
  function getRotasHeaders() {
    return ROTAS_HEADERS.slice();
  }

  function quickRotasImportTest() {
    var sample = 'ID_Rota,Nome_Rota,Nome_Escola,Turno,ID_Monitor,ID_Onibus,Vagas_Totais_no_Veiculo,Horario_Ida,Horario_Volta,Distancia_KM,Status_Rota\n' +
                 'R001,Rota Central,Escola Municipal A,MANHA,M001,ONB01,40,07:00,12:00,12.5,ATIVA\n' +
                 'R002,Rota Norte,Escola Municipal B,TARDE,M002,ONB02,36,12:30,18:00,18.0,ATIVA';
    return importRotasCSV(sample, { computeMetrics: true, dryRun: true });
  }

  // Exposição pública
  return {
    importRotasCSV: importRotasCSV,
    importRotasJSON: importRotasJSON,
    getRotasHeaders: getRotasHeaders,
    quickRotasImportTest: quickRotasImportTest
  };
})();
