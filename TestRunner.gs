/**
 * TestRunner.gs
 * Wrapper helper to execute the system test suite from the Apps Script editor.
 * Usage:
 *  - In the Apps Script editor, select function `runSystemTests` and click Run.
 *  - Or call `processAction('system.runTests')` from client code (SigTE.makeRequest).
 */

function runSystemTests() {
  try {
    if (typeof processAction !== 'function') {
      var msg = 'processAction não está disponível no contexto atual.';
      try { LoggerService.logEvent('warn', 'TestRunner', msg); } catch(e){ console.log(msg); }
      return { success: false, message: msg };
    }

    try {
      var response = processAction('system.runTests', {});
      // Normalize and persist a brief report to Logs sheet if possible
      try {
        if (response && response.data) {
          var summary = {
            timestamp: new Date().toISOString(),
            totalTests: (response.data.summary && response.data.summary.total) || null,
            passed: (response.data.summary && response.data.summary.passed) || null,
            failed: (response.data.summary && response.data.summary.failed) || null
          };
          LoggerService.logEvent('info', '[TestRunner] Test suite executed', summary);
        } else {
          LoggerService.logEvent('info', '[TestRunner] Test suite executed (no detailed data returned)', { raw: response });
        }
      } catch (logErr) {
        // best-effort logging
        console.log('TestRunner log error:', logErr);
      }

      return response;
    } catch (err) {
      try { LoggerService.logEvent('error', '[TestRunner] Falha ao executar system.runTests', { error: err && err.message ? err.message : String(err) }); } catch(e){ console.error(err); }
      return { success: false, message: 'Erro ao executar testes: ' + (err && err.message ? err.message : String(err)) };
    }

  } catch (e) {
    try { LoggerService.logEvent('error', '[TestRunner] Erro inesperado', { error: e && e.message ? e.message : String(e) }); } catch(n){ console.error(e); }
    return { success: false, message: 'Erro inesperado no TestRunner: ' + (e && e.message ? e.message : String(e)) };
  }
}
