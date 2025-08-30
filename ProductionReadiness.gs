/**
 * @file ProductionReadiness.gs
 * @description Validação final e teste de prontidão para produção do SIG-TE
 * @version 1.0.0
 */

/**
 * Executa validação completa de prontidão para produção
 * @returns {Object} Resultado da validação
 */
function runProductionReadinessCheck() {
  const startTime = new Date();
  const results = {
    timestamp: startTime,
    environment: 'production',
    checks: {},
    summary: {},
    recommendations: []
  };

  try {
    // 1. Verificar configurações de produção
    results.checks.config = validateProductionConfig();
    
    // 2. Verificar serviços críticos
    results.checks.services = validateCriticalServices();
    
    // 3. Verificar segurança
    results.checks.security = validateSecuritySettings();
    
    // 4. Verificar performance
    results.checks.performance = validatePerformanceSettings();
    
    // 5. Verificar integridade dos dados
    results.checks.dataIntegrity = validateDataIntegrity();
    
    // 6. Verificar responsividade mobile
    results.checks.mobile = validateMobileReadiness();
    
    // 7. Calcular score final
    results.summary = calculateProductionScore(results.checks);
    
    const endTime = new Date();
    results.executionTime = endTime - startTime;
    
    if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
      LoggerService.logEvent('info', 'ProductionReadiness', 
        `🚀 VALIDAÇÃO DE PRODUÇÃO CONCLUÍDA - Score: ${results.summary.score}/100 - Status: ${results.summary.status}`);
    }
    
    return results;
    
  } catch (error) {
    if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
      LoggerService.logEvent('error', 'ProductionReadiness', `❌ FALHA NA VALIDAÇÃO: ${error.message}`);
    }
    return {
      success: false,
      error: error.message,
      timestamp: startTime,
      executionTime: new Date() - startTime
    };
  }
}

/**
 * Valida configurações de produção
 */
function validateProductionConfig() {
  const checks = [];
  let passed = 0;
  
  try {
    // Verificar CONFIG
    if (typeof CONFIG !== 'undefined') {
      checks.push({ name: 'CONFIG definido', status: 'PASS' });
      passed++;
      
      // Verificar environment
      if (CONFIG.SYSTEM && CONFIG.SYSTEM.ENVIRONMENT === 'production') {
        checks.push({ name: 'Environment = production', status: 'PASS' });
        passed++;
      } else {
        checks.push({ name: 'Environment = production', status: 'FAIL', message: 'Environment não está definido como production' });
      }
      
      // Verificar logging
      if (CONFIG.LOGGING && CONFIG.LOGGING.ENABLE_CONSOLE === false) {
        checks.push({ name: 'Console logging desabilitado', status: 'PASS' });
        passed++;
      } else {
        checks.push({ name: 'Console logging desabilitado', status: 'WARN', message: 'Console logging ainda habilitado' });
      }
      
      // Verificar SPREADSHEET_ID
      if (CONFIG.SPREADSHEET_ID && CONFIG.SPREADSHEET_ID.length > 20) {
        checks.push({ name: 'SPREADSHEET_ID válido', status: 'PASS' });
        passed++;
      } else {
        checks.push({ name: 'SPREADSHEET_ID válido', status: 'FAIL', message: 'SPREADSHEET_ID inválido' });
      }
      
    } else {
      checks.push({ name: 'CONFIG definido', status: 'FAIL', message: 'CONFIG não encontrado' });
    }
    
  } catch (error) {
    checks.push({ name: 'Validação de CONFIG', status: 'ERROR', message: error.message });
  }
  
  return {
    category: 'Configuração',
    total: 4,
    passed: passed,
    checks: checks,
    score: Math.round((passed / 4) * 100)
  };
}

/**
 * Valida serviços críticos
 */
function validateCriticalServices() {
  const criticalServices = ['DataService', 'LoggerService', 'AuthService', 'DropdownService'];
  const checks = [];
  let passed = 0;
  
  for (const serviceName of criticalServices) {
    try {
      if (typeof globalThis[serviceName] !== 'undefined') {
        checks.push({ name: `${serviceName} disponível`, status: 'PASS' });
        passed++;
      } else {
        checks.push({ name: `${serviceName} disponível`, status: 'FAIL', message: `${serviceName} não encontrado` });
      }
    } catch (error) {
      checks.push({ name: `${serviceName} disponível`, status: 'ERROR', message: error.message });
    }
  }
  
  return {
    category: 'Serviços Críticos',
    total: criticalServices.length,
    passed: passed,
    checks: checks,
    score: Math.round((passed / criticalServices.length) * 100)
  };
}

/**
 * Valida configurações de segurança
 */
function validateSecuritySettings() {
  const checks = [];
  let passed = 0;
  
  try {
    // Verificar autenticação
    if (typeof AuthService !== 'undefined') {
      checks.push({ name: 'AuthService disponível', status: 'PASS' });
      passed++;
    } else {
      checks.push({ name: 'AuthService disponível', status: 'FAIL', message: 'AuthService não encontrado' });
    }
    
    // Verificar configurações de segurança
    if (typeof CONFIG !== 'undefined' && CONFIG.SECURITY) {
      if (CONFIG.SECURITY.ENABLE_AUTHENTICATION === true) {
        checks.push({ name: 'Autenticação habilitada', status: 'PASS' });
        passed++;
      } else {
        checks.push({ name: 'Autenticação habilitada', status: 'WARN', message: 'Autenticação desabilitada' });
      }
      
      if (CONFIG.SECURITY.REQUIRE_HTTPS === true) {
        checks.push({ name: 'HTTPS obrigatório', status: 'PASS' });
        passed++;
      } else {
        checks.push({ name: 'HTTPS obrigatório', status: 'WARN', message: 'HTTPS não obrigatório' });
      }
    }
    
  } catch (error) {
    checks.push({ name: 'Validação de segurança', status: 'ERROR', message: error.message });
  }
  
  return {
    category: 'Segurança',
    total: 3,
    passed: passed,
    checks: checks,
    score: Math.round((passed / 3) * 100)
  };
}

/**
 * Valida configurações de performance
 */
function validatePerformanceSettings() {
  const checks = [];
  let passed = 0;
  
  try {
    if (typeof CONFIG !== 'undefined' && CONFIG.PERFORMANCE) {
      // Verificar cache
      if (CONFIG.PERFORMANCE.ENABLE_CACHING === true) {
        checks.push({ name: 'Cache habilitado', status: 'PASS' });
        passed++;
      } else {
        checks.push({ name: 'Cache habilitado', status: 'WARN', message: 'Cache desabilitado' });
      }
      
      // Verificar batch size
      if (CONFIG.PERFORMANCE.MAX_BATCH_SIZE && CONFIG.PERFORMANCE.MAX_BATCH_SIZE <= 100) {
        checks.push({ name: 'Batch size adequado', status: 'PASS' });
        passed++;
      } else {
        checks.push({ name: 'Batch size adequado', status: 'WARN', message: 'Batch size muito alto' });
      }
      
      // Verificar timeout
      if (CONFIG.PERFORMANCE.MAX_EXECUTION_TIME_MS && CONFIG.PERFORMANCE.MAX_EXECUTION_TIME_MS <= 30000) {
        checks.push({ name: 'Timeout adequado', status: 'PASS' });
        passed++;
      } else {
        checks.push({ name: 'Timeout adequado', status: 'WARN', message: 'Timeout muito alto' });
      }
    }
    
  } catch (error) {
    checks.push({ name: 'Validação de performance', status: 'ERROR', message: error.message });
  }
  
  return {
    category: 'Performance',
    total: 3,
    passed: passed,
    checks: checks,
    score: Math.round((passed / 3) * 100)
  };
}

/**
 * Valida integridade dos dados
 */
function validateDataIntegrity() {
  const checks = [];
  let passed = 0;
  
  try {
    // Verificar DataService
    if (typeof DataService !== 'undefined') {
      checks.push({ name: 'DataService disponível', status: 'PASS' });
      passed++;
      
      // Testar acesso à planilha
      try {
        if (typeof CONFIG !== 'undefined' && CONFIG.SPREADSHEET_ID) {
          const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
          if (ss) {
            checks.push({ name: 'Acesso à planilha', status: 'PASS' });
            passed++;
          }
        }
      } catch (error) {
        checks.push({ name: 'Acesso à planilha', status: 'FAIL', message: 'Erro ao acessar planilha' });
      }
    } else {
      checks.push({ name: 'DataService disponível', status: 'FAIL', message: 'DataService não encontrado' });
    }
    
    // Verificar ValidationService
    if (typeof ValidationService !== 'undefined') {
      checks.push({ name: 'ValidationService disponível', status: 'PASS' });
      passed++;
    } else {
      checks.push({ name: 'ValidationService disponível', status: 'WARN', message: 'ValidationService não encontrado' });
    }
    
  } catch (error) {
    checks.push({ name: 'Validação de integridade', status: 'ERROR', message: error.message });
  }
  
  return {
    category: 'Integridade de Dados',
    total: 3,
    passed: passed,
    checks: checks,
    score: Math.round((passed / 3) * 100)
  };
}

/**
 * Valida prontidão mobile
 */
function validateMobileReadiness() {
  const checks = [];
  let passed = 0;
  
  try {
    // Verificar configurações mobile
    if (typeof CONFIG !== 'undefined' && CONFIG.UI && CONFIG.UI.MOBILE) {
      if (CONFIG.UI.MOBILE.BREAKPOINT === 480) {
        checks.push({ name: 'Breakpoint mobile configurado', status: 'PASS' });
        passed++;
      } else {
        checks.push({ name: 'Breakpoint mobile configurado', status: 'WARN', message: 'Breakpoint não padrão' });
      }
      
      if (CONFIG.UI.MOBILE.TOUCH_TARGET_SIZE >= 44) {
        checks.push({ name: 'Touch targets adequados', status: 'PASS' });
        passed++;
      } else {
        checks.push({ name: 'Touch targets adequados', status: 'WARN', message: 'Touch targets muito pequenos' });
      }
      
      if (CONFIG.UI.MOBILE.FONT_SIZE_MIN >= 16) {
        checks.push({ name: 'Font size mínimo adequado', status: 'PASS' });
        passed++;
      } else {
        checks.push({ name: 'Font size mínimo adequado', status: 'WARN', message: 'Font size muito pequeno' });
      }
    }
    
  } catch (error) {
    checks.push({ name: 'Validação mobile', status: 'ERROR', message: error.message });
  }
  
  return {
    category: 'Mobile',
    total: 3,
    passed: passed,
    checks: checks,
    score: Math.round((passed / 3) * 100)
  };
}

/**
 * Calcula score final de produção
 */
function calculateProductionScore(checks) {
  const categories = Object.values(checks);
  const totalScore = categories.reduce((sum, cat) => sum + cat.score, 0);
  const averageScore = Math.round(totalScore / categories.length);
  
  let status = 'READY';
  const recommendations = [];
  
  if (averageScore >= 90) {
    status = 'EXCELLENT';
  } else if (averageScore >= 75) {
    status = 'GOOD';
  } else if (averageScore >= 60) {
    status = 'ACCEPTABLE';
    recommendations.push('Revisar configurações com score baixo antes do deploy');
  } else {
    status = 'NOT_READY';
    recommendations.push('Sistema não está pronto para produção - corrigir falhas críticas');
  }
  
  // Verificar falhas críticas
  const criticalFailures = categories.filter(cat => 
    cat.checks.some(check => check.status === 'FAIL' && cat.category === 'Serviços Críticos')
  );
  
  if (criticalFailures.length > 0) {
    status = 'NOT_READY';
    recommendations.push('Corrigir falhas em serviços críticos antes do deploy');
  }
  
  return {
    score: averageScore,
    status: status,
    recommendations: recommendations,
    breakdown: categories.map(cat => ({
      category: cat.category,
      score: cat.score,
      passed: cat.passed,
      total: cat.total
    }))
  };
}

/**
 * Teste rápido de produção
 */
function quickProductionTest() {
  try {
    const result = runProductionReadinessCheck();
    
    if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
      LoggerService.logEvent('info', 'ProductionReadiness', 
        `🎯 TESTE RÁPIDO - Score: ${result.summary.score}/100 - Status: ${result.summary.status}`);
    }
    
    return {
      success: true,
      score: result.summary.score,
      status: result.summary.status,
      ready: result.summary.status !== 'NOT_READY',
      recommendations: result.summary.recommendations
    };
    
  } catch (error) {
    return {
      success: false,
      error: error.message,
      ready: false
    };
  }
}
