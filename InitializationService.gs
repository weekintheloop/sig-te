/**
 * @file InitializationService.gs
 * @description Servico avancado de inicializacao com monitoramento de saude e dependencias
 * @version 2.0.0
 * @author SIG-TE Team
 */

globalThis.InitializationService = globalThis.InitializationService || (function() {

  // Estado da inicializacao
  let _isInitialized = false;
  let _initializationStartTime = null;
  let _lastHealthCheck = null;
  let _criticalServices = new Set();
  let _optionalServices = new Set();
  let _systemState = 'UNKNOWN'; // HEALTHY | DEGRADED | FAILED | UNKNOWN
  let _lastConfigValidation = null;

  // Configuracao de servicos com prioridades e dependencias
  let INITIALIZATION_CONFIG = {
    // Servicos criticos - sistema nao funciona sem eles
    CRITICAL_SERVICES: [
      { 
        name: 'CONFIG', 
        service: () => (typeof CONFIG !== 'undefined' ? CONFIG : null),
        validator: (service) => service && service.SPREADSHEET_ID,
        timeout: 2000,
        retries: 2
      },
      { 
        name: 'LoggerService', 
        service: () => (typeof LoggerService !== 'undefined' ? LoggerService : null),
        validator: (service) => service && typeof service.logEvent === 'function',
        timeout: 3000,
        retries: 2
      },
      { 
        name: 'DataService', 
        service: () => (typeof DataService !== 'undefined' ? DataService : (typeof EnhancedDataService !== 'undefined' ? EnhancedDataService : null)),
        validator: (service) => service && (typeof service.getEntityData === 'function' || typeof service.getByEntity === 'function' || typeof service.initialize === 'function'),
        timeout: 5000,
        retries: 3
      }
    ],
    
    // Servicos importantes - funcionalidade reduzida sem eles
    IMPORTANT_SERVICES: [
      { 
        name: 'DropdownService', 
        service: () => (typeof DropdownService !== 'undefined' ? DropdownService : null),
        validator: (service) => service && typeof service.getDropdownData === 'function',
        timeout: 4000,
        retries: 2
      },
      { 
        name: 'ValidationService', 
        service: () => (typeof ValidationService !== 'undefined' ? ValidationService : null),
        validator: (service) => service && typeof service.validateEntityData === 'function',
        timeout: 3000,
        retries: 2
      },
      { 
        name: 'AuthService', 
        service: () => (typeof AuthService !== 'undefined' ? AuthService : null),
        validator: (service) => service && typeof service.authenticate === 'function',
        timeout: 3000,
        retries: 2
      }
    ],
    
    // Servicos opcionais - melhoram a experiencia mas nao sao essenciais
    OPTIONAL_SERVICES: [
      { 
        name: 'NotificationService', 
        service: () => (typeof NotificationService !== 'undefined' ? NotificationService : null),
        validator: (service) => service && typeof service.showNotification === 'function',
        timeout: 2000,
        retries: 1
      },
      { 
        name: 'AIIntegrationService', 
        service: () => (typeof AIIntegrationService !== 'undefined' ? AIIntegrationService : null),
        validator: (service) => service && typeof service.processQuery === 'function',
        timeout: 5000,
        retries: 1
      },
      { 
        name: 'GeminiService', 
        service: () => (typeof GeminiService !== 'undefined' ? GeminiService : null),
        validator: (service) => service && typeof service.generateResponse === 'function',
        timeout: 4000,
        retries: 1
      },
      { 
        name: 'ChatbotService', 
        service: () => (typeof ChatbotService !== 'undefined' ? ChatbotService : null),
        validator: (service) => service && typeof service.processQuery === 'function',
        timeout: 3000,
        retries: 1
      }
    ],
    
    // Configuracoes gerais
    MAX_TOTAL_INIT_TIME: 30000, // 30 segundos maximo para inicializacao completa
    HEALTH_CHECK_INTERVAL: 300000, // 5 minutos
    RETRY_DELAY: 1000 // 1 segundo entre tentativas
  };

  /**
   * Se disponível, mescla a configuração de inicialização a partir do ServiceRegistry.
   * Mantém o formato {name, service, validator, timeout, retries} e preserva defaults quando ausentes.
   */
  function _mergeWithServiceRegistry() {
    try {
      if (typeof ServiceRegistry !== 'undefined' && ServiceRegistry && typeof ServiceRegistry.getServiceRegistry === 'function') {
        var reg = ServiceRegistry.getServiceRegistry();
        if (reg) {
          // Somente substitui grupos se vierem definidos; caso contrário mantém os atuais
          if (reg.CRITICAL_SERVICES && reg.CRITICAL_SERVICES.length) INITIALIZATION_CONFIG.CRITICAL_SERVICES = reg.CRITICAL_SERVICES;
          if (reg.IMPORTANT_SERVICES && reg.IMPORTANT_SERVICES.length) INITIALIZATION_CONFIG.IMPORTANT_SERVICES = reg.IMPORTANT_SERVICES;
          if (reg.OPTIONAL_SERVICES && reg.OPTIONAL_SERVICES.length) INITIALIZATION_CONFIG.OPTIONAL_SERVICES = reg.OPTIONAL_SERVICES;
          if (typeof reg.MAX_TOTAL_INIT_TIME === 'number') INITIALIZATION_CONFIG.MAX_TOTAL_INIT_TIME = reg.MAX_TOTAL_INIT_TIME;
          if (typeof reg.HEALTH_CHECK_INTERVAL === 'number') INITIALIZATION_CONFIG.HEALTH_CHECK_INTERVAL = reg.HEALTH_CHECK_INTERVAL;
          if (typeof reg.RETRY_DELAY === 'number') INITIALIZATION_CONFIG.RETRY_DELAY = reg.RETRY_DELAY;
        }
      }
    } catch (e) {
      _safeLog('warn', 'Falha ao mesclar ServiceRegistry: ' + (e && e.message ? e.message : e));
    }
  }

  /**
   * Aplica politica de inicializacao derivada de CONFIG, se disponivel
   */
  function _applyConfigPolicy() {
    try {
      const policy = (typeof getConfig === 'function') ? getConfig('INITIALIZATION', null) : null;
      if (!policy) return;
      INITIALIZATION_CONFIG.MAX_TOTAL_INIT_TIME = policy.TIMEOUT_MS || INITIALIZATION_CONFIG.MAX_TOTAL_INIT_TIME;
      INITIALIZATION_CONFIG.RETRY_DELAY = typeof policy.RETRY_DELAY_MS === 'number' ? policy.RETRY_DELAY_MS : INITIALIZATION_CONFIG.RETRY_DELAY;
      INITIALIZATION_CONFIG.HEALTH_CHECK_INTERVAL = policy.HEALTH_CHECK_INTERVAL_MS || INITIALIZATION_CONFIG.HEALTH_CHECK_INTERVAL;

      // Ajustar parametros por servico conforme MAX_RETRY_ATTEMPTS se definido
      const maxRetries = typeof policy.MAX_RETRY_ATTEMPTS === 'number' ? policy.MAX_RETRY_ATTEMPTS : null;
      const perServiceTimeout = typeof policy.SERVICE_TIMEOUT_MS === 'number' ? policy.SERVICE_TIMEOUT_MS : null;
      ['CRITICAL_SERVICES','IMPORTANT_SERVICES','OPTIONAL_SERVICES'].forEach(group => {
        INITIALIZATION_CONFIG[group] = INITIALIZATION_CONFIG[group].map(s => ({
          ...s,
          retries: maxRetries !== null ? Math.max(0, Math.min(maxRetries, s.retries)) : s.retries,
          timeout: perServiceTimeout !== null ? perServiceTimeout : s.timeout
        }));
      });
    } catch (e) {
      _safeLog('warn', `Nao foi possivel aplicar politica de CONFIG: ${e.message}`);
    }
  }

  /**
   * Inicializa um servico individual com retry e timeout
   * Implementacao sincrona (compativel com Google Apps Script handlers).
   * @param {Object} serviceConfig - Configuracao do servico
   * @returns {Object} Resultado da inicializacao
   */
  function _initializeService(serviceConfig) {
    var name = serviceConfig.name;
    var service = serviceConfig.service;
    var validator = serviceConfig.validator;
    var timeout = serviceConfig.timeout;
    var retries = serviceConfig.retries;
    var lastError = null;
  
    for (var attempt = 0; attempt <= retries; attempt++) {
      try {
        // Tentativa de obter e validar a instancia de servico
        var serviceInstance = service();
        
        if (!serviceInstance) {
          throw new Error('Servico ' + name + ' nao esta definido');
        }
        
        if (validator && !validator(serviceInstance)) {
          throw new Error('Servico ' + name + ' nao passou na validacao');
        }
        
        // Tentar inicializar se o metodo existe (assumindo comportamento sincrono)
        if (typeof serviceInstance.initialize === 'function') {
          var initResult = serviceInstance.initialize();
          if (initResult && initResult.success === false) {
            throw new Error(initResult.message || 'Falha na inicializacao');
          }
        }
  
        return {
          name: name,
          status: 'success',
          message: name + ' inicializado com sucesso',
          attempt: attempt + 1
        };
      } catch (error) {
        lastError = error;
  
        if (attempt < retries) {
          // Aguardar antes da proxima tentativa (sincrono)
          try {
            Utilities.sleep(INITIALIZATION_CONFIG.RETRY_DELAY);
          } catch (sleepErr) {
            // Ignore sleep errors in GAS environment
          }
        }
      }
    }
  
    return {
      name: name,
      status: 'failure',
      message: 'Falha ao inicializar ' + name + ': ' + (lastError && lastError.message ? lastError.message : String(lastError)),
      error: lastError && lastError.message ? lastError.message : String(lastError),
      attempts: retries + 1
    };
  }

/**
   * Inicializacao completa do sistema com prioridades
   * Implementacao sincrona (compativel com handlers do GAS)
   * @returns {Object} Resultado da inicializacao
   */
  function initialize() {
    if (_isInitialized) {
      return {
        success: true,
        message: 'Sistema ja foi inicializado',
        fromCache: true,
        timestamp: _initializationStartTime
      };
    }
  
    _initializationStartTime = new Date();
    _systemState = 'UNKNOWN';
    _lastConfigValidation = null;
    // Primeiro, mesclar configurações fornecidas pelo ServiceRegistry (se houver)
    _mergeWithServiceRegistry();
    // Em seguida, aplicar políticas vindas de CONFIG
    _applyConfigPolicy();
  
    // 0. Validar CONFIG antes de tudo
    if (typeof validateConfig === 'function') {
      try {
        _lastConfigValidation = validateConfig();
        if (!_lastConfigValidation.valid) {
          _safeLog('error', 'Validacao de configuracao falhou: ' + _lastConfigValidation.errors.join('; '));
          _systemState = 'FAILED';
          return {
            success: false,
            state: _systemState,
            message: 'Configuracao invalida. Verifique CONFIG.',
            configValidation: _lastConfigValidation,
            timestamp: _initializationStartTime,
            duration: 0
          };
        }
      } catch (e) {
        _safeLog('error', 'Erro ao validar configuracao: ' + (e && e.message ? e.message : e));
      }
    }
  
    var results = {
      critical: [],
      important: [],
      optional: [],
      summary: {
        totalServices: 0,
        successfulServices: 0,
        failedServices: 0,
        criticalFailures: 0
      }
    };
  
    try {
      // Fase 1: Servicos Criticos (sequencial)
      _safeLog('info', 'Inicializando servicos criticos...');
      for (var i = 0; i < INITIALIZATION_CONFIG.CRITICAL_SERVICES.length; i++) {
        var serviceConfig = INITIALIZATION_CONFIG.CRITICAL_SERVICES[i];
        var result = _initializeService(serviceConfig);
        results.critical.push(result);
        results.summary.totalServices++;
        if (result.status === 'success') {
          results.summary.successfulServices++;
          _criticalServices.add(serviceConfig.name);
        } else {
          results.summary.failedServices++;
          results.summary.criticalFailures++;
          _safeLog('error', 'Falha critica: ' + (result.message || 'sem detalhes'));
        }
      }
  
      if (results.summary.criticalFailures > 0) {
        _systemState = 'FAILED';
        var durationFailed = Date.now() - _initializationStartTime.getTime();
        return {
          success: false,
          state: _systemState,
          message: results.summary.criticalFailures + ' servico(s) critico(s) falharam.',
          results: results,
          timestamp: _initializationStartTime,
          duration: durationFailed
        };
      }
  
      // Fase 2: Servicos Importantes e Opcionais (sequencial)
      _safeLog('info', 'Inicializando servicos importantes e opcionais...');
      var otherServiceConfigs = [].concat(INITIALIZATION_CONFIG.IMPORTANT_SERVICES, INITIALIZATION_CONFIG.OPTIONAL_SERVICES);
      for (var j = 0; j < otherServiceConfigs.length; j++) {
        var svcConfig = otherServiceConfigs[j];
        var svcResult = _initializeService(svcConfig);
        var isImportant = INITIALIZATION_CONFIG.IMPORTANT_SERVICES.some(function(s) { return s.name === svcResult.name; });
        var category = isImportant ? 'important' : 'optional';
        results[category].push(svcResult);
        results.summary.totalServices++;
        if (svcResult.status === 'success') {
          results.summary.successfulServices++;
          if (!isImportant) _optionalServices.add(svcResult.name);
        } else {
          results.summary.failedServices++;
          _safeLog('warn', 'Falha em servico nao-critico: ' + (svcResult.message || 'sem detalhes'));
        }
      }
  
      // Avaliacao final e conclusao
      _systemState = _evaluateSystemState(results);
      _isInitialized = true;
      var duration = Date.now() - _initializationStartTime.getTime();
      _safeLog('info', 'Inicializacao concluida em ' + duration + 'ms. Estado: ' + _systemState);
  
      return {
        success: _systemState !== 'FAILED',
        state: _systemState,
        message: 'Inicializacao concluida. Sucesso: ' + results.summary.successfulServices + '/' + results.summary.totalServices + '.',
        results: results,
        timestamp: _initializationStartTime,
        duration: duration
      };
  
    } catch (e) {
      _safeLog('error', 'Erro inesperado durante a inicializacao: ' + (e && e.message ? e.message : e));
      _systemState = 'FAILED';
      var durationErr = Date.now() - _initializationStartTime.getTime();
      return {
        success: false,
        state: _systemState,
        message: 'Erro fatal durante a inicializacao: ' + (e && e.message ? e.message : e),
        results: results,
        timestamp: _initializationStartTime,
        duration: durationErr
      };
    }
  }

  /**
   * Verifica a saude dos servicos inicializados
   * @returns {Object} Status de saude do sistema
   */
  function healthCheck() {
    if (!_isInitialized) {
      return {
        healthy: false,
        message: 'Sistema nao foi inicializado',
        timestamp: new Date()
      };
    }
    
    const healthStatus = {
      healthy: true,
      services: {
        critical: [],
        important: [],
        optional: []
      },
      summary: {
        totalChecked: 0,
        healthyServices: 0,
        unhealthyServices: 0
      },
      timestamp: new Date()
    };
    
    // Verificar servicos criticos
    for (const serviceConfig of INITIALIZATION_CONFIG.CRITICAL_SERVICES) {
      const isHealthy = _checkServiceHealth(serviceConfig);
      healthStatus.services.critical.push({
        name: serviceConfig.name,
        healthy: isHealthy,
        required: true
      });
      
      healthStatus.summary.totalChecked++;
      if (isHealthy) {
        healthStatus.summary.healthyServices++;
      } else {
        healthStatus.summary.unhealthyServices++;
        healthStatus.healthy = false; // Serviço crítico não saudável = sistema não saudável
      }
    }
    
    // Verificar serviços importantes e opcionais
    [...INITIALIZATION_CONFIG.IMPORTANT_SERVICES, ...INITIALIZATION_CONFIG.OPTIONAL_SERVICES].forEach(serviceConfig => {
      const isHealthy = _checkServiceHealth(serviceConfig);
      const category = INITIALIZATION_CONFIG.IMPORTANT_SERVICES.includes(serviceConfig) ? 'important' : 'optional';
      
      healthStatus.services[category].push({
        name: serviceConfig.name,
        healthy: isHealthy,
        required: false
      });
      
      healthStatus.summary.totalChecked++;
      if (isHealthy) {
        healthStatus.summary.healthyServices++;
      } else {
        healthStatus.summary.unhealthyServices++;
      }
    });
    
    _lastHealthCheck = healthStatus.timestamp;
    return healthStatus;
  }
  
  /**
   * Verifica se um servico especifico esta saudavel
   * @param {Object} serviceConfig - Configuracao do servico
   * @returns {boolean} Se o servico esta saudavel
   */
  function _checkServiceHealth(serviceConfig) {
    try {
      const serviceInstance = serviceConfig.service();
      return serviceInstance && (!serviceConfig.validator || serviceConfig.validator(serviceInstance));
    } catch (error) {
      return false;
    }
  }
  
  /**
   * Reinicializa o sistema
   * @returns {Object} Resultado da reinicializacao
   */
  function reinitialize() {
    _safeLog('info', 'Iniciando reinicializacao do sistema');
    _isInitialized = false;
    _criticalServices.clear();
    _optionalServices.clear();
    return initialize();
  }
  
  /**
   * Obtem estatisticas de inicializacao
   * @returns {Object} Estatisticas do sistema
   */
  function getStats() {
    return {
      isInitialized: _isInitialized,
      initializationTime: _initializationStartTime,
      lastHealthCheck: _lastHealthCheck,
      criticalServices: Array.from(_criticalServices),
      optionalServices: Array.from(_optionalServices),
      uptime: _initializationStartTime ? Date.now() - _initializationStartTime.getTime() : 0,
      state: _systemState,
      configValidation: _lastConfigValidation
    };
  }
  
  /**
   * Log seguro que funciona mesmo se LoggerService falhar
   * @param {string} level - Nivel do log
   * @param {string} message - Mensagem
   */
  function _safeLog(level, message) {
    try {
      if (typeof LoggerService !== 'undefined' && LoggerService && LoggerService.logEvent) {
        LoggerService.logEvent('InitializationService', level, message);
      } else {
        console.log(`[${level.toUpperCase()}] InitializationService: ${message}`);
      }
    } catch (error) {
      console.log(`[${level.toUpperCase()}] InitializationService: ${message}`);
    }
  }
  
  /**
   * Executa teste completo de inicializacao
   * @returns {Object} Resultado do teste de inicializacao
   */
  function runInitializationTest() {
    _safeLog('info', 'Executando teste de inicializacao');
    
    const testResult = {
      timestamp: new Date(),
      phases: {
        configValidation: null,
        criticalServices: [],
        importantServices: [],
        optionalServices: []
      },
      summary: {
        totalTests: 0,
        passedTests: 0,
        failedTests: 0,
        warnings: []
      }
    };

    try {
      // Fase 1: Testar validacao de CONFIG
      if (typeof validateConfig === 'function') {
        try {
          const configTest = validateConfig();
          testResult.phases.configValidation = {
            passed: configTest.valid,
            message: configTest.valid ? 'CONFIG valido' : 'CONFIG invalido: ' + configTest.errors.join('; ')
          };
          testResult.summary.totalTests++;
          if (configTest.valid) {
            testResult.summary.passedTests++;
          } else {
            testResult.summary.failedTests++;
          }
        } catch (e) {
          testResult.phases.configValidation = {
            passed: false,
            message: 'Erro ao testar CONFIG: ' + e.message
          };
          testResult.summary.totalTests++;
          testResult.summary.failedTests++;
        }
      }

      // Fase 2: Testar servicos criticos
      INITIALIZATION_CONFIG.CRITICAL_SERVICES.forEach(serviceConfig => {
        const serviceTest = _testService(serviceConfig, true);
        testResult.phases.criticalServices.push(serviceTest);
        testResult.summary.totalTests++;
        if (serviceTest.passed) {
          testResult.summary.passedTests++;
        } else {
          testResult.summary.failedTests++;
        }
      });

      // Fase 3: Testar servicos importantes
      INITIALIZATION_CONFIG.IMPORTANT_SERVICES.forEach(serviceConfig => {
        const serviceTest = _testService(serviceConfig, false);
        testResult.phases.importantServices.push(serviceTest);
        testResult.summary.totalTests++;
        if (serviceTest.passed) {
          testResult.summary.passedTests++;
        } else {
          testResult.summary.failedTests++;
          testResult.summary.warnings.push(`Servico importante ${serviceConfig.name} falhou`);
        }
      });

      // Fase 4: Testar servicos opcionais
      INITIALIZATION_CONFIG.OPTIONAL_SERVICES.forEach(serviceConfig => {
        const serviceTest = _testService(serviceConfig, false);
        testResult.phases.optionalServices.push(serviceTest);
        testResult.summary.totalTests++;
        if (serviceTest.passed) {
          testResult.summary.passedTests++;
        } else {
          testResult.summary.failedTests++;
          testResult.summary.warnings.push(`Servico opcional ${serviceConfig.name} falhou`);
        }
      });

      testResult.success = testResult.summary.failedTests === 0 || 
                          testResult.phases.criticalServices.every(s => s.passed);
      testResult.message = `Teste concluido: ${testResult.summary.passedTests}/${testResult.summary.totalTests} passaram`;

      _safeLog('info', testResult.message);
      return testResult;

    } catch (error) {
      testResult.success = false;
      testResult.message = 'Erro durante teste de inicializacao: ' + error.message;
      _safeLog('error', testResult.message);
      return testResult;
    }
  }

  /**
   * Testa um servico individual
   * @param {Object} serviceConfig - Configuracao do servico
   * @param {boolean} critical - Se o servico e critico
   * @returns {Object} Resultado do teste
   */
  function _testService(serviceConfig, critical = false) {
    try {
      const serviceInstance = serviceConfig.service();
      
      if (!serviceInstance) {
        return {
          name: serviceConfig.name,
          passed: false,
          message: 'Servico nao encontrado',
          critical: critical
        };
      }

      if (serviceConfig.validator && !serviceConfig.validator(serviceInstance)) {
        return {
          name: serviceConfig.name,
          passed: false,
          message: 'Validacao do servico falhou',
          critical: critical
        };
      }

      return {
        name: serviceConfig.name,
        passed: true,
        message: 'Servico disponivel e valido',
        critical: critical
      };

    } catch (error) {
      return {
        name: serviceConfig.name,
        passed: false,
        message: 'Erro ao testar servico: ' + error.message,
        critical: critical
      };
    }
  }

  /**
   * Avalia o estado geral do sistema baseado nos resultados
   * @param {Object} results - Resultados da inicializacao
   * @returns {string} Estado do sistema
   */
  function _evaluateSystemState(results) {
    if (results.summary.criticalFailures > 0) {
      return 'FAILED';
    }
    
    const importantFailures = results.important.filter(r => r.status === 'failure').length;
    if (importantFailures > 0) {
      return 'DEGRADED';
    }
    
    return 'HEALTHY';
  }

  // Interface publica
  return {
    initialize: initialize,
    healthCheck: healthCheck,
    reinitialize: reinitialize,
    getStats: getStats,
    runInitializationTest: runInitializationTest,
    isInitialized: () => _isInitialized,
    getSystemState: () => _systemState
  };

})();
