/**
 * ============================================================================
 * EXECUTOR DE VALIDAÇÃO DA INTERFACE - SIG-TE
 * ============================================================================
 * 
 * Sistema para executar validações em tempo real da interface e gerar
 * relatórios de status dos componentes UI e funcionalidades de IA.
 * 
 * @version 1.0.0
 * @author SIG-TE Team
 * @created 2024
 */

/**
 * Executa validação completa da interface e retorna relatório
 * @returns {Object} Relatório completo de validação
 */
function executeUIValidation() {
  try {
    if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
      LoggerService.logEvent('UI_VALIDATION', 'Iniciando validação completa da interface', 'INFO');
    }
    
    var startTime = new Date();
    var validationReport = UITestingService.runCompleteUITestSuite();
    
    if (validationReport.success) {
      // Salvar relatório no cache para consulta posterior
      var cacheKey = 'ui_validation_' + Utilities.formatDate(new Date(), 'GMT', 'yyyyMMdd_HHmm');
      CacheService.getScriptCache().put(cacheKey, JSON.stringify(validationReport.results), 3600); // 1 hora
      
      if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
        LoggerService.logEvent('UI_VALIDATION', 'Validação concluída com sucesso', 'INFO', {
          total_tests: validationReport.results.summary.total,
          passed: validationReport.results.summary.passed,
          failed: validationReport.results.summary.failed,
          duration: validationReport.duration + 'ms'
        });
      }
      
      return {
        success: true,
        message: 'Validação da interface executada com sucesso',
        report: validationReport.results,
        timestamp: new Date().toISOString(),
        cache_key: cacheKey
      };
    } else {
      if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
        LoggerService.logEvent('UI_VALIDATION', 'Falha na validação: ' + validationReport.error, 'ERROR');
      }
      return {
        success: false,
        message: 'Erro durante a validação da interface',
        error: validationReport.error,
        timestamp: new Date().toISOString()
      };
    }
    
  } catch (error) {
    if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
      LoggerService.logEvent('UI_VALIDATION', 'Erro crítico na validação: ' + error.message, 'ERROR');
    }
    return {
      success: false,
      message: 'Erro crítico durante a validação',
      error: error.message,
      timestamp: new Date().toISOString()
    };
  }
}

/**
 * Executa teste rápido da interface
 * @returns {Object} Resultado do teste rápido
 */
function executeQuickUITest() {
  try {
    if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
      LoggerService.logEvent('UI_VALIDATION', 'Executando teste rápido da interface', 'INFO');
    }
    
    var quickTest = UITestingService.runQuickUITest();
    
    if (quickTest.success) {
      var successRate = (quickTest.results.summary.passed / quickTest.results.summary.total) * 100;
      
      if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
        LoggerService.logEvent('UI_VALIDATION', 'Teste rápido concluído', 'INFO', {
          success_rate: successRate.toFixed(1) + '%',
          passed: quickTest.results.summary.passed,
            failed: quickTest.results.summary.failed
        });
      }
      
      return {
        success: true,
        message: 'Teste rápido executado com sucesso',
        results: quickTest.results,
        success_rate: successRate,
        status: successRate >= 75 ? 'HEALTHY' : (successRate >= 50 ? 'WARNING' : 'CRITICAL'),
        timestamp: new Date().toISOString()
      };
    } else {
      return {
        success: false,
        message: 'Erro no teste rápido',
        error: quickTest.error,
        timestamp: new Date().toISOString()
      };
    }
    
  } catch (error) {
    if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
      LoggerService.logEvent('UI_VALIDATION', 'Erro no teste rápido: ' + error.message, 'ERROR');
    }
    return {
      success: false,
      message: 'Erro durante o teste rápido',
      error: error.message,
      timestamp: new Date().toISOString()
    };
  }
}

/**
 * Valida funcionalidades específicas de IA
 * @returns {Object} Resultado da validação de IA
 */
function validateAIFunctionalities() {
  try {
    if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
      LoggerService.logEvent('AI_VALIDATION', 'Validando funcionalidades de IA', 'INFO');
    }
    
    var aiTests = UITestingService.testAIFeatures();
    var criticalAIFunctions = [
      'intelligentChatResponse',
      'generateSmartInsights', 
      'detectAnomalies',
      'advancedPredictiveAnalysis'
    ];
    
    var criticalFailures = [];
    var warnings = [];
    
    aiTests.tests.forEach(function(test) {
      if (test.status === 'FAILED') {
        var functionName = test.function ? test.function.split('.').pop() : test.name;
        if (criticalAIFunctions.some(func => functionName.includes(func))) {
          criticalFailures.push(test);
        } else {
          warnings.push(test);
        }
      }
    });
    
    var status = criticalFailures.length > 0 ? 'CRITICAL' : 
                 (warnings.length > 0 ? 'WARNING' : 'HEALTHY');
    
    if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
      LoggerService.logEvent('AI_VALIDATION', 'Validação de IA concluída', 'INFO', {
        status: status,
        critical_failures: criticalFailures.length,
        warnings: warnings.length,
        total_tests: aiTests.tests.length
      });
    }
    
    return {
      success: true,
      status: status,
      summary: aiTests.summary,
      critical_failures: criticalFailures,
      warnings: warnings,
      recommendations: _generateAIRecommendations(criticalFailures, warnings),
      timestamp: new Date().toISOString()
    };
    
  } catch (error) {
    LoggerService.logEvent('AI_VALIDATION', 'Erro na validação de IA: ' + error.message, 'ERROR');
    return {
      success: false,
      error: error.message,
      timestamp: new Date().toISOString()
    };
  }
}

/**
 * Monitora saúde da interface em tempo real
 * @returns {Object} Status de saúde da interface
 */
function monitorUIHealth() {
  try {
    var healthCheck = {
      timestamp: new Date().toISOString(),
      components: {},
      overall_status: 'HEALTHY',
      alerts: []
    };
    
    // Verificar componentes críticos
    var criticalComponents = [
      { name: 'search', test: 'testSearchFunctionality' },
      { name: 'ai_features', test: 'testAIFeatures' },
      { name: 'buttons', test: 'testButtonFunctionality' },
      { name: 'modals', test: 'testModalFunctionality' }
    ];
    
    criticalComponents.forEach(function(component) {
      try {
        var result = UITestingService[component.test]();
        var failureRate = result.summary.failed / result.summary.total;
        
        healthCheck.components[component.name] = {
          status: failureRate === 0 ? 'HEALTHY' : (failureRate < 0.3 ? 'WARNING' : 'CRITICAL'),
          failure_rate: (failureRate * 100).toFixed(1) + '%',
          last_check: new Date().toISOString()
        };
        
        if (failureRate > 0.3) {
          healthCheck.overall_status = 'CRITICAL';
          healthCheck.alerts.push({
            component: component.name,
            severity: 'HIGH',
            message: `Componente ${component.name} com alta taxa de falhas: ${(failureRate * 100).toFixed(1)}%`
          });
        } else if (failureRate > 0 && healthCheck.overall_status === 'HEALTHY') {
          healthCheck.overall_status = 'WARNING';
          healthCheck.alerts.push({
            component: component.name,
            severity: 'MEDIUM',
            message: `Componente ${component.name} com algumas falhas: ${(failureRate * 100).toFixed(1)}%`
          });
        }
        
      } catch (error) {
        healthCheck.components[component.name] = {
          status: 'ERROR',
          error: error.message,
          last_check: new Date().toISOString()
        };
        healthCheck.overall_status = 'CRITICAL';
        healthCheck.alerts.push({
          component: component.name,
          severity: 'CRITICAL',
          message: `Erro ao verificar ${component.name}: ${error.message}`
        });
      }
    });
    
    // Salvar status no cache
    CacheService.getScriptCache().put('ui_health_status', JSON.stringify(healthCheck), 300); // 5 minutos
    
    LoggerService.logEvent('UI_HEALTH', 'Monitoramento de saúde concluído', 'INFO', {
      overall_status: healthCheck.overall_status,
      alerts_count: healthCheck.alerts.length
    });
    
    return {
      success: true,
      health: healthCheck
    };
    
  } catch (error) {
    LoggerService.logEvent('UI_HEALTH', 'Erro no monitoramento: ' + error.message, 'ERROR');
    return {
      success: false,
      error: error.message,
      timestamp: new Date().toISOString()
    };
  }
}

/**
 * Gera relatório de status da interface para o usuário
 * @returns {Object} Relatório formatado para exibição
 */
function generateUIStatusReport() {
  try {
    var quickTest = executeQuickUITest();
    var aiValidation = validateAIFunctionalities();
    var healthStatus = monitorUIHealth();
    
    var report = {
      timestamp: new Date().toISOString(),
      summary: {
        overall_status: 'UNKNOWN',
        quick_test_success_rate: 0,
        ai_status: 'UNKNOWN',
        health_status: 'UNKNOWN'
      },
      details: {
        quick_test: quickTest.success ? quickTest.results : { error: quickTest.error },
        ai_validation: aiValidation.success ? aiValidation : { error: aiValidation.error },
        health_monitor: healthStatus.success ? healthStatus.health : { error: healthStatus.error }
      },
      recommendations: [],
      next_actions: []
    };
    
    // Calcular status geral
    if (quickTest.success) {
      report.summary.quick_test_success_rate = quickTest.success_rate;
    }
    
    if (aiValidation.success) {
      report.summary.ai_status = aiValidation.status;
    }
    
    if (healthStatus.success) {
      report.summary.health_status = healthStatus.health.overall_status;
    }
    
    // Determinar status geral
    var statuses = [
      quickTest.success ? quickTest.status : 'CRITICAL',
      aiValidation.success ? aiValidation.status : 'CRITICAL',
      healthStatus.success ? healthStatus.health.overall_status : 'CRITICAL'
    ];
    
    if (statuses.includes('CRITICAL')) {
      report.summary.overall_status = 'CRITICAL';
    } else if (statuses.includes('WARNING')) {
      report.summary.overall_status = 'WARNING';
    } else {
      report.summary.overall_status = 'HEALTHY';
    }
    
    // Gerar recomendações
    report.recommendations = _generateStatusRecommendations(report);
    
    // Gerar próximas ações
    report.next_actions = _generateNextActions(report);
    
    LoggerService.logEvent('UI_REPORT', 'Relatório de status gerado', 'INFO', {
      overall_status: report.summary.overall_status,
      recommendations_count: report.recommendations.length
    });
    
    return {
      success: true,
      report: report
    };
    
  } catch (error) {
    LoggerService.logEvent('UI_REPORT', 'Erro ao gerar relatório: ' + error.message, 'ERROR');
    return {
      success: false,
      error: error.message,
      timestamp: new Date().toISOString()
    };
  }
}

// ============================================================================
// FUNÇÕES AUXILIARES
// ============================================================================

/**
 * Gera recomendações específicas para IA
 * @param {Array} criticalFailures - Falhas críticas
 * @param {Array} warnings - Avisos
 * @returns {Array} Lista de recomendações
 */
function _generateAIRecommendations(criticalFailures, warnings) {
  var recommendations = [];
  
  if (criticalFailures.length > 0) {
    recommendations.push({
      priority: 'CRÍTICA',
      category: 'IA',
      title: 'Corrigir funcionalidades críticas de IA',
      description: `${criticalFailures.length} funcionalidades críticas de IA estão falhando`,
      actions: [
        'Verificar conectividade com Gemini API',
        'Validar chaves de API e configurações',
        'Revisar logs de erro das funções de IA'
      ]
    });
  }
  
  if (warnings.length > 0) {
    recommendations.push({
      priority: 'MÉDIA',
      category: 'IA',
      title: 'Otimizar funcionalidades de IA',
      description: `${warnings.length} funcionalidades de IA precisam de atenção`,
      actions: [
        'Revisar prompts e parâmetros de IA',
        'Otimizar cache e performance',
        'Implementar fallbacks mais robustos'
      ]
    });
  }
  
  return recommendations;
}

/**
 * Gera recomendações baseadas no status geral
 * @param {Object} report - Relatório de status
 * @returns {Array} Lista de recomendações
 */
function _generateStatusRecommendations(report) {
  var recommendations = [];
  
  if (report.summary.overall_status === 'CRITICAL') {
    recommendations.push({
      priority: 'CRÍTICA',
      title: 'Sistema em estado crítico',
      description: 'Múltiplos componentes apresentam falhas graves',
      action: 'Executar validação completa e corrigir problemas imediatamente'
    });
  }
  
  if (report.summary.quick_test_success_rate < 75) {
    recommendations.push({
      priority: 'ALTA',
      title: 'Taxa de sucesso baixa nos testes',
      description: `Taxa de sucesso: ${report.summary.quick_test_success_rate.toFixed(1)}%`,
      action: 'Investigar e corrigir componentes com falhas'
    });
  }
  
  return recommendations;
}

/**
 * Gera próximas ações recomendadas
 * @param {Object} report - Relatório de status
 * @returns {Array} Lista de próximas ações
 */
function _generateNextActions(report) {
  var actions = [];
  
  if (report.summary.overall_status !== 'HEALTHY') {
    actions.push({
      priority: 1,
      action: 'Executar validação completa da interface',
      function: 'executeUIValidation()',
      description: 'Obter diagnóstico detalhado de todos os componentes'
    });
  }
  
  if (report.summary.ai_status === 'CRITICAL') {
    actions.push({
      priority: 2,
      action: 'Verificar configurações de IA',
      function: 'validateAIFunctionalities()',
      description: 'Diagnosticar problemas específicos nas funcionalidades de IA'
    });
  }
  
  actions.push({
    priority: 3,
    action: 'Agendar monitoramento contínuo',
    function: 'monitorUIHealth()',
    description: 'Configurar verificações automáticas de saúde'
  });
  
  return actions;
}

/**
 * Função para ser chamada via trigger ou manualmente
 * Executa validação e envia notificações se necessário
 */
function scheduledUIValidation() {
  try {
    var report = generateUIStatusReport();
    
    if (report.success && report.report.summary.overall_status === 'CRITICAL') {
      // Enviar notificação crítica
      NotificationService.sendCriticalAlert({
        title: 'Sistema SIG-TE em Estado Crítico',
        message: 'Múltiplos componentes da interface apresentam falhas graves',
        details: report.report,
        timestamp: new Date().toISOString()
      });
    }
    
    return report;
    
  } catch (error) {
    LoggerService.logEvent('SCHEDULED_VALIDATION', 'Erro na validação agendada: ' + error.message, 'ERROR');
    return {
      success: false,
      error: error.message
    };
  }
}
