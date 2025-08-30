/**
 * ============================================================================
 * INTEGRAÇÃO DE TESTES DE UI COM WEBAPP - SIG-TE
 * ============================================================================
 * 
 * Funções para integrar o sistema de testes de UI com a interface web,
 * permitindo execução de validações via botões e exibição de resultados.
 * 
 * @version 1.0.0
 * @author SIG-TE Team
 * @created 2024
 */

/**
 * Executa teste rápido da UI via WebApp
 * @returns {string} HTML formatado com resultados
 */
function doGet_runQuickUITest() {
  try {
    var result = executeQuickUITest();
    
    if (result.success) {
      return HtmlService.createHtmlOutput(_formatQuickTestResults(result))
        .setTitle('Teste Rápido da Interface - SIG-TE');
    } else {
      return HtmlService.createHtmlOutput(_formatErrorResult(result))
        .setTitle('Erro no Teste - SIG-TE');
    }
    
  } catch (error) {
    return HtmlService.createHtmlOutput(_formatErrorResult({
      error: error.message,
      timestamp: new Date().toISOString()
    })).setTitle('Erro Crítico - SIG-TE');
  }
}

/**
 * Executa validação completa da UI via WebApp
 * @returns {string} HTML formatado com resultados detalhados
 */
function doGet_runCompleteUIValidation() {
  try {
    var result = executeUIValidation();
    
    if (result.success) {
      return HtmlService.createHtmlOutput(_formatCompleteValidationResults(result))
        .setTitle('Validação Completa da Interface - SIG-TE');
    } else {
      return HtmlService.createHtmlOutput(_formatErrorResult(result))
        .setTitle('Erro na Validação - SIG-TE');
    }
    
  } catch (error) {
    return HtmlService.createHtmlOutput(_formatErrorResult({
      error: error.message,
      timestamp: new Date().toISOString()
    })).setTitle('Erro Crítico - SIG-TE');
  }
}

/**
 * Gera relatório de status da UI via WebApp
 * @returns {string} HTML formatado com relatório de status
 */
function doGet_getUIStatusReport() {
  try {
    var result = generateUIStatusReport();
    
    if (result.success) {
      return HtmlService.createHtmlOutput(_formatStatusReport(result.report))
        .setTitle('Relatório de Status da Interface - SIG-TE');
    } else {
      return HtmlService.createHtmlOutput(_formatErrorResult(result))
        .setTitle('Erro no Relatório - SIG-TE');
    }
    
  } catch (error) {
    return HtmlService.createHtmlOutput(_formatErrorResult({
      error: error.message,
      timestamp: new Date().toISOString()
    })).setTitle('Erro Crítico - SIG-TE');
  }
}

/**
 * Endpoint para AJAX - Teste rápido da UI
 * @returns {Object} Resultado em JSON
 */
function ajaxQuickUITest() {
  try {
    var result = executeQuickUITest();
    return ContentService
      .createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);
      
  } catch (error) {
    return ContentService
      .createTextOutput(JSON.stringify({
        success: false,
        error: error.message,
        timestamp: new Date().toISOString()
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * Endpoint para AJAX - Status de saúde da UI
 * @returns {Object} Status em JSON
 */
function ajaxUIHealthStatus() {
  try {
    var result = monitorUIHealth();
    return ContentService
      .createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);
      
  } catch (error) {
    return ContentService
      .createTextOutput(JSON.stringify({
        success: false,
        error: error.message,
        timestamp: new Date().toISOString()
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * Endpoint para AJAX - Validação de funcionalidades de IA
 * @returns {Object} Resultado da validação de IA em JSON
 */
function ajaxValidateAI() {
  try {
    var result = validateAIFunctionalities();
    return ContentService
      .createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);
      
  } catch (error) {
    return ContentService
      .createTextOutput(JSON.stringify({
        success: false,
        error: error.message,
        timestamp: new Date().toISOString()
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

// ============================================================================
// FUNÇÕES DE FORMATAÇÃO HTML
// ============================================================================

/**
 * Formata resultados do teste rápido em HTML
 * @param {Object} result - Resultado do teste rápido
 * @returns {string} HTML formatado
 */
function _formatQuickTestResults(result) {
  var statusClass = result.status === 'HEALTHY' ? 'success' : 
                   (result.status === 'WARNING' ? 'warning' : 'danger');
  
  var html = `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Teste Rápido da Interface - SIG-TE</title>
      <link href="https://cdn.jsdelivr.net/npm/bootstrap@4.5.2/dist/css/bootstrap.min.css" rel="stylesheet">
      <style>
        .status-badge { font-size: 1.2em; padding: 0.5em 1em; }
        .test-item { margin: 0.5em 0; padding: 0.5em; border-left: 4px solid #dee2e6; }
        .test-passed { border-left-color: #28a745; }
        .test-failed { border-left-color: #dc3545; }
      </style>
    </head>
    <body class="container mt-4">
      <div class="row">
        <div class="col-12">
          <h2>🔍 Teste Rápido da Interface</h2>
          <p class="text-muted">Executado em: ${new Date(result.timestamp).toLocaleString('pt-BR')}</p>
          
          <div class="alert alert-${statusClass}">
            <h4>Status Geral: <span class="badge badge-${statusClass} status-badge">${result.status}</span></h4>
            <p>Taxa de Sucesso: <strong>${result.success_rate.toFixed(1)}%</strong></p>
            <p>Testes: ${result.results.summary.passed} aprovados, ${result.results.summary.failed} falharam</p>
          </div>
          
          <div class="card">
            <div class="card-header">
              <h5>Resultados Detalhados</h5>
            </div>
            <div class="card-body">`;
  
  result.results.tests.forEach(function(test) {
    var testClass = test.status === 'PASSED' ? 'test-passed' : 'test-failed';
    var icon = test.status === 'PASSED' ? '✅' : '❌';
    
    html += `
      <div class="test-item ${testClass}">
        <strong>${icon} ${test.name}</strong>
        <span class="badge badge-${test.status === 'PASSED' ? 'success' : 'danger'} ml-2">${test.status}</span>
      </div>`;
  });
  
  html += `
            </div>
          </div>
          
          <div class="mt-3">
            <button class="btn btn-primary" onclick="window.location.reload()">🔄 Executar Novamente</button>
            <button class="btn btn-secondary" onclick="window.close()">❌ Fechar</button>
          </div>
        </div>
      </div>
    </body>
    </html>`;
  
  return html;
}

/**
 * Formata resultados da validação completa em HTML
 * @param {Object} result - Resultado da validação completa
 * @returns {string} HTML formatado
 */
function _formatCompleteValidationResults(result) {
  var html = `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Validação Completa da Interface - SIG-TE</title>
      <link href="https://cdn.jsdelivr.net/npm/bootstrap@4.5.2/dist/css/bootstrap.min.css" rel="stylesheet">
      <style>
        .category-card { margin-bottom: 1rem; }
        .test-detail { font-size: 0.9em; margin: 0.25em 0; }
        .recommendation { margin: 0.5em 0; padding: 0.75em; border-radius: 0.25rem; }
        .rec-critical { background-color: #f8d7da; border: 1px solid #f5c6cb; }
        .rec-high { background-color: #fff3cd; border: 1px solid #ffeaa7; }
        .rec-medium { background-color: #d1ecf1; border: 1px solid #bee5eb; }
      </style>
    </head>
    <body class="container-fluid mt-4">
      <div class="row">
        <div class="col-12">
          <h2>🔍 Validação Completa da Interface</h2>
          <p class="text-muted">Executado em: ${new Date(result.report.timestamp).toLocaleString('pt-BR')}</p>
          
          <div class="row mb-4">
            <div class="col-md-3">
              <div class="card text-center">
                <div class="card-body">
                  <h5 class="card-title">Total de Testes</h5>
                  <h3 class="text-primary">${result.report.summary.total}</h3>
                </div>
              </div>
            </div>
            <div class="col-md-3">
              <div class="card text-center">
                <div class="card-body">
                  <h5 class="card-title">Aprovados</h5>
                  <h3 class="text-success">${result.report.summary.passed}</h3>
                </div>
              </div>
            </div>
            <div class="col-md-3">
              <div class="card text-center">
                <div class="card-body">
                  <h5 class="card-title">Falharam</h5>
                  <h3 class="text-danger">${result.report.summary.failed}</h3>
                </div>
              </div>
            </div>
            <div class="col-md-3">
              <div class="card text-center">
                <div class="card-body">
                  <h5 class="card-title">Ignorados</h5>
                  <h3 class="text-warning">${result.report.summary.skipped}</h3>
                </div>
              </div>
            </div>
          </div>`;
  
  // Adicionar categorias de teste
  Object.keys(result.report.categories).forEach(function(categoryKey) {
    var category = result.report.categories[categoryKey];
    html += `
      <div class="card category-card">
        <div class="card-header">
          <h5>${category.category}</h5>
          <small>Aprovados: ${category.summary.passed} | Falharam: ${category.summary.failed} | Total: ${category.summary.total}</small>
        </div>
        <div class="card-body">`;
    
    category.tests.forEach(function(test) {
      var statusBadge = test.status === 'PASSED' ? 'success' : 
                       (test.status === 'FAILED' ? 'danger' : 'warning');
      var icon = test.status === 'PASSED' ? '✅' : 
                (test.status === 'FAILED' ? '❌' : '⚠️');
      
      html += `
        <div class="test-detail">
          ${icon} <strong>${test.name}</strong>
          <span class="badge badge-${statusBadge} ml-2">${test.status}</span>
          <br><small class="text-muted">${test.message}</small>
        </div>`;
    });
    
    html += `
        </div>
      </div>`;
  });
  
  // Adicionar recomendações
  if (result.report.recommendations && result.report.recommendations.length > 0) {
    html += `
      <div class="card">
        <div class="card-header">
          <h5>🎯 Recomendações</h5>
        </div>
        <div class="card-body">`;
    
    result.report.recommendations.forEach(function(rec) {
      var recClass = rec.priority === 'CRÍTICA' ? 'rec-critical' : 
                    (rec.priority === 'ALTA' ? 'rec-high' : 'rec-medium');
      
      html += `
        <div class="recommendation ${recClass}">
          <strong>[${rec.priority}] ${rec.title}</strong>
          <p>${rec.description}</p>
          <small><strong>Ação:</strong> ${rec.action}</small>
        </div>`;
    });
    
    html += `
        </div>
      </div>`;
  }
  
  html += `
          <div class="mt-3">
            <button class="btn btn-primary" onclick="window.location.reload()">🔄 Executar Novamente</button>
            <button class="btn btn-secondary" onclick="window.close()">❌ Fechar</button>
          </div>
        </div>
      </div>
    </body>
    </html>`;
  
  return html;
}

/**
 * Formata relatório de status em HTML
 * @param {Object} report - Relatório de status
 * @returns {string} HTML formatado
 */
function _formatStatusReport(report) {
  var statusClass = report.summary.overall_status === 'HEALTHY' ? 'success' : 
                   (report.summary.overall_status === 'WARNING' ? 'warning' : 'danger');
  
  var html = `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Relatório de Status da Interface - SIG-TE</title>
      <link href="https://cdn.jsdelivr.net/npm/bootstrap@4.5.2/dist/css/bootstrap.min.css" rel="stylesheet">
      <style>
        .status-card { margin-bottom: 1rem; }
        .metric-card { text-align: center; }
        .action-item { margin: 0.5em 0; padding: 0.5em; background-color: #f8f9fa; border-radius: 0.25rem; }
      </style>
    </head>
    <body class="container mt-4">
      <div class="row">
        <div class="col-12">
          <h2>📊 Relatório de Status da Interface</h2>
          <p class="text-muted">Gerado em: ${new Date(report.timestamp).toLocaleString('pt-BR')}</p>
          
          <div class="alert alert-${statusClass}">
            <h4>Status Geral: <span class="badge badge-${statusClass}">${report.summary.overall_status}</span></h4>
          </div>
          
          <div class="row mb-4">
            <div class="col-md-4">
              <div class="card metric-card">
                <div class="card-body">
                  <h5>Teste Rápido</h5>
                  <h3>${report.summary.quick_test_success_rate.toFixed(1)}%</h3>
                  <small>Taxa de Sucesso</small>
                </div>
              </div>
            </div>
            <div class="col-md-4">
              <div class="card metric-card">
                <div class="card-body">
                  <h5>Status de IA</h5>
                  <h3 class="text-${report.summary.ai_status === 'HEALTHY' ? 'success' : 'danger'}">${report.summary.ai_status}</h3>
                  <small>Funcionalidades de IA</small>
                </div>
              </div>
            </div>
            <div class="col-md-4">
              <div class="card metric-card">
                <div class="card-body">
                  <h5>Saúde Geral</h5>
                  <h3 class="text-${report.summary.health_status === 'HEALTHY' ? 'success' : 'danger'}">${report.summary.health_status}</h3>
                  <small>Monitoramento Contínuo</small>
                </div>
              </div>
            </div>
          </div>`;
  
  // Adicionar próximas ações
  if (report.next_actions && report.next_actions.length > 0) {
    html += `
      <div class="card">
        <div class="card-header">
          <h5>🎯 Próximas Ações Recomendadas</h5>
        </div>
        <div class="card-body">`;
    
    report.next_actions.forEach(function(action, index) {
      html += `
        <div class="action-item">
          <strong>${index + 1}. ${action.action}</strong>
          <p>${action.description}</p>
          <small><code>${action.function}</code></small>
        </div>`;
    });
    
    html += `
        </div>
      </div>`;
  }
  
  html += `
          <div class="mt-3">
            <button class="btn btn-primary" onclick="window.location.reload()">🔄 Atualizar Relatório</button>
            <button class="btn btn-secondary" onclick="window.close()">❌ Fechar</button>
          </div>
        </div>
      </div>
    </body>
    </html>`;
  
  return html;
}

/**
 * Formata resultado de erro em HTML
 * @param {Object} result - Resultado com erro
 * @returns {string} HTML formatado
 */
function _formatErrorResult(result) {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Erro - SIG-TE</title>
      <link href="https://cdn.jsdelivr.net/npm/bootstrap@4.5.2/dist/css/bootstrap.min.css" rel="stylesheet">
    </head>
    <body class="container mt-4">
      <div class="row">
        <div class="col-12">
          <div class="alert alert-danger">
            <h4>❌ Erro na Execução</h4>
            <p><strong>Mensagem:</strong> ${result.message || 'Erro desconhecido'}</p>
            <p><strong>Detalhes:</strong> ${result.error || 'Nenhum detalhe disponível'}</p>
            <p><strong>Timestamp:</strong> ${new Date(result.timestamp).toLocaleString('pt-BR')}</p>
          </div>
          
          <div class="mt-3">
            <button class="btn btn-primary" onclick="window.location.reload()">🔄 Tentar Novamente</button>
            <button class="btn btn-secondary" onclick="window.close()">❌ Fechar</button>
          </div>
        </div>
      </div>
    </body>
    </html>`;
}
