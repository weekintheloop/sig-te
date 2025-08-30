      }
    }
    
    return {
      success: false,
      message: `Operação falhou após ${maxRetries} tentativas: ${lastError.message}`
    };
  }

  function checkDependencies() {
    const required = ['SpreadsheetApp', 'LoggerService'];
    const missing = [];
    
    required.forEach(dep => {
      try {
        if (typeof eval(dep) === 'undefined') {
          missing.push(dep);
        }
      } catch (error) {
        missing.push(dep);
      }
    });
    
    return {
      success: missing.length === 0,
      missing: missing
    };
  }

  function performHealthCheck() {
    try {
      const health = {
        timestamp: new Date().toISOString(),
        status: 'HEALTHY',
        checks: {}
      };

      // Verificar acesso à planilha
      try {
        const ss = SpreadsheetApp.getActiveSpreadsheet();
        health.checks.spreadsheet = {
          status: 'HEALTHY',
          name: ss.getName()
        };
      } catch (error) {
        health.checks.spreadsheet = {
          status: 'UNHEALTHY',
          error: error.message
        };
        health.status = 'UNHEALTHY';
      }

      // Verificar cache
      health.checks.cache = {
        status: 'HEALTHY',
        stats: CacheManager.getStats()
      };

      // Verificar performance
      health.checks.performance = {
        status: 'HEALTHY',
        metrics: PerformanceMonitor.getMetrics()
      };

      return health;

    } catch (error) {
      return {
        timestamp: new Date().toISOString(),
        status: 'CRITICAL',
        error: error.message
      };
    }
  }

  // Interface pública
  return {
    initialize,
    getEntityData,
    saveEntityData,
    getDashboardData,
    
    // Utilitários
    clearCache: () => CacheManager.clear(),
    getStats: () => ({
      cache: CacheManager.getStats(),
      performance: PerformanceMonitor.getMetrics()
    }),
    healthCheck: performHealthCheck,
    
    // Validação
    validateEntity: DataValidator.validateEntity,
    
    // Compatibilidade com DataService original
    getByEntity: getEntityData,
    saveByEntity: saveEntityData
  };
})();

// Alias para compatibilidade
var DataService = EnhancedDataService;

