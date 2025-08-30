/**
 * @fileoverview Sistema de Resiliência para SIG-TE
 * Implementa padrões robustos de recuperação, monitoramento e fallback
 * @version 2.0.0
 */

/**
 * Serviço de Resiliência do Sistema
 * Implementa padrões enterprise para robustez e recuperação
 */
if (typeof globalThis.SystemResilienceService === 'undefined') {
  globalThis.SystemResilienceService = {
  
  // Configurações de resiliência
  CONFIG: {
    MAX_RETRIES: 3,
    RETRY_DELAYS: [1000, 2000, 4000], // Exponential backoff
    CIRCUIT_BREAKER_THRESHOLD: 5,
    CIRCUIT_BREAKER_TIMEOUT: 30000,
    HEALTH_CHECK_INTERVAL: 60000,
    CRITICAL_SERVICES: ['DataService', 'LoggerService', 'AuthService'],
    PERFORMANCE_THRESHOLDS: {
      RESPONSE_TIME: 5000,
      MEMORY_USAGE: 80,
      ERROR_RATE: 5
    }
  },

  // Estado do sistema
  state: {
    circuitBreakers: new Map(),
    serviceHealth: new Map(),
    performanceMetrics: new Map(),
    lastHealthCheck: null,
    systemStatus: 'HEALTHY'
  },

  /**
   * Inicializa o serviço de resiliência
   */
  initialize() {
    try {
      this.logEvent('INFO', 'Inicializando Sistema de Resiliência', { version: '2.0.0' });
      
      // Inicializar circuit breakers para serviços críticos
      this.CONFIG.CRITICAL_SERVICES.forEach(service => {
        this.state.circuitBreakers.set(service, {
          failures: 0,
          lastFailure: null,
          state: 'CLOSED', // CLOSED, OPEN, HALF_OPEN
          nextAttempt: null
        });
      });

      // Inicializar monitoramento de saúde
      this.initializeHealthMonitoring();
      
      // Configurar handlers globais de erro
      this.setupGlobalErrorHandlers();
      
      this.logEvent('INFO', 'Sistema de Resiliência inicializado com sucesso');
      return { success: true, message: 'Sistema de resiliência ativo' };
      
    } catch (error) {
      this.logEvent('ERROR', 'Falha na inicialização do Sistema de Resiliência', { error: error.message });
      return { success: false, message: 'Falha na inicialização: ' + error.message };
    }
  },

  /**
   * Executa operação com padrão de resiliência completo
   * @param {Function} operation - Operação a ser executada
   * @param {Object} options - Opções de configuração
   * @returns {Promise<Object>} Resultado da operação
   */
  async executeWithResilience(operation, options = {}) {
    const {
      serviceName = 'UnknownService',
      maxRetries = this.CONFIG.MAX_RETRIES,
      enableCircuitBreaker = true,
      enableMetrics = true,
      timeout = this.CONFIG.PERFORMANCE_THRESHOLDS.RESPONSE_TIME
    } = options;

    const startTime = Date.now();
    let lastError = null;

    try {
      // Verificar circuit breaker
      if (enableCircuitBreaker && !this.isServiceAvailable(serviceName)) {
        throw new Error(`Serviço ${serviceName} indisponível (Circuit Breaker OPEN)`);
      }

      // Executar com retry e timeout
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          // Aplicar timeout
          const result = await this.executeWithTimeout(operation, timeout);
          
          // Registrar sucesso
          this.recordSuccess(serviceName, Date.now() - startTime);
          
          if (enableMetrics) {
            this.updatePerformanceMetrics(serviceName, {
              responseTime: Date.now() - startTime,
              success: true,
              attempt: attempt + 1
            });
          }

          return {
            success: true,
            data: result,
            metadata: {
              serviceName,
              responseTime: Date.now() - startTime,
              attempts: attempt + 1
            }
          };

        } catch (error) {
          lastError = error;
          
          // Registrar falha
          this.recordFailure(serviceName, error);
          
          // Se não é a última tentativa, aguardar antes de retry
          if (attempt < maxRetries) {
            const delay = this.CONFIG.RETRY_DELAYS[Math.min(attempt, this.CONFIG.RETRY_DELAYS.length - 1)];
            this.logEvent('WARN', `Tentativa ${attempt + 1} falhou, retry em ${delay}ms`, {
              serviceName,
              error: error.message
            });
            await this.sleep(delay);
          }
        }
      }

      // Todas as tentativas falharam
      throw lastError;

    } catch (error) {
      if (enableMetrics) {
        this.updatePerformanceMetrics(serviceName, {
          responseTime: Date.now() - startTime,
          success: false,
          error: error.message
        });
      }

      return {
        success: false,
        message: `Falha após ${maxRetries + 1} tentativas: ${error.message}`,
        error: error.message,
        metadata: {
          serviceName,
          responseTime: Date.now() - startTime,
          attempts: maxRetries + 1
        }
      };
    }
  },

  /**
   * Executa operação com timeout
   */
  executeWithTimeout(operation, timeout) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Operação excedeu timeout de ${timeout}ms`));
      }, timeout);

      Promise.resolve(operation())
        .then(result => {
          clearTimeout(timer);
          resolve(result);
        })
        .catch(error => {
          clearTimeout(timer);
          reject(error);
        });
    });
  },

  /**
   * Verifica se serviço está disponível (Circuit Breaker)
   */
  isServiceAvailable(serviceName) {
    const breaker = this.state.circuitBreakers.get(serviceName);
    if (!breaker) return true;

    const now = Date.now();

    switch (breaker.state) {
      case 'CLOSED':
        return true;
      
      case 'OPEN':
        if (now >= breaker.nextAttempt) {
          breaker.state = 'HALF_OPEN';
          this.logEvent('INFO', `Circuit Breaker ${serviceName}: OPEN -> HALF_OPEN`);
          return true;
        }
        return false;
      
      case 'HALF_OPEN':
        return true;
      
      default:
        return true;
    }
  },

  /**
   * Registra sucesso de operação
   */
  recordSuccess(serviceName, responseTime) {
    const breaker = this.state.circuitBreakers.get(serviceName);
    if (breaker) {
      if (breaker.state === 'HALF_OPEN') {
        breaker.state = 'CLOSED';
        breaker.failures = 0;
        this.logEvent('INFO', `Circuit Breaker ${serviceName}: HALF_OPEN -> CLOSED`);
      }
    }

    // Atualizar saúde do serviço
    this.state.serviceHealth.set(serviceName, {
      status: 'HEALTHY',
      lastSuccess: Date.now(),
      responseTime
    });
  },

  /**
   * Registra falha de operação
   */
  recordFailure(serviceName, error) {
    const breaker = this.state.circuitBreakers.get(serviceName);
    if (breaker) {
      breaker.failures++;
      breaker.lastFailure = Date.now();

      if (breaker.failures >= this.CONFIG.CIRCUIT_BREAKER_THRESHOLD) {
        breaker.state = 'OPEN';
        breaker.nextAttempt = Date.now() + this.CONFIG.CIRCUIT_BREAKER_TIMEOUT;
        this.logEvent('WARN', `Circuit Breaker ${serviceName}: CLOSED -> OPEN`, {
          failures: breaker.failures,
          error: error.message
        });
      }
    }

    // Atualizar saúde do serviço
    this.state.serviceHealth.set(serviceName, {
      status: 'UNHEALTHY',
      lastFailure: Date.now(),
      lastError: error.message
    });
  },

  /**
   * Inicializa monitoramento de saúde
   */
  initializeHealthMonitoring() {
    // Executar health check inicial
    this.performHealthCheck();
    
    // Agendar health checks periódicos
    if (typeof ScriptApp !== 'undefined') {
      try {
        // Limpar triggers existentes
        ScriptApp.getProjectTriggers().forEach(trigger => {
          if (trigger.getHandlerFunction() === 'performSystemHealthCheck') {
            ScriptApp.deleteTrigger(trigger);
          }
        });

        // Criar novo trigger para health check
        ScriptApp.newTrigger('performSystemHealthCheck')
          .timeBased()
          .everyMinutes(1)
          .create();

      } catch (error) {
        this.logEvent('WARN', 'Falha ao configurar triggers de health check', { error: error.message });
      }
    }
  },

  /**
   * Executa verificação de saúde do sistema
   */
  performHealthCheck() {
    try {
      const healthReport = {
        timestamp: new Date().toISOString(),
        services: {},
        systemStatus: 'HEALTHY',
        issues: []
      };

      // Verificar serviços críticos
      this.CONFIG.CRITICAL_SERVICES.forEach(serviceName => {
        const health = this.checkServiceHealth(serviceName);
        healthReport.services[serviceName] = health;
        
        if (health.status !== 'HEALTHY') {
          healthReport.systemStatus = 'DEGRADED';
          healthReport.issues.push({
            service: serviceName,
            issue: health.issue || 'Serviço não saudável'
          });
        }
      });

      // Verificar métricas de performance
      const perfIssues = this.checkPerformanceMetrics();
      if (perfIssues.length > 0) {
        healthReport.systemStatus = healthReport.systemStatus === 'HEALTHY' ? 'DEGRADED' : 'CRITICAL';
        healthReport.issues.push(...perfIssues);
      }

      this.state.lastHealthCheck = healthReport;
      this.state.systemStatus = healthReport.systemStatus;

      // Log apenas se houver mudança de status ou problemas
      if (healthReport.systemStatus !== 'HEALTHY' || healthReport.issues.length > 0) {
        this.logEvent('WARN', 'Health Check detectou problemas', healthReport);
      }

      return healthReport;

    } catch (error) {
      this.logEvent('ERROR', 'Falha no Health Check', { error: error.message });
      return {
        timestamp: new Date().toISOString(),
        systemStatus: 'CRITICAL',
        error: error.message
      };
    }
  },

  /**
   * Verifica saúde de um serviço específico
   */
  checkServiceHealth(serviceName) {
    try {
      // Verificar se o serviço existe
      const serviceExists = this.checkServiceExists(serviceName);
      if (!serviceExists) {
        return {
          status: 'UNHEALTHY',
          issue: 'Serviço não encontrado',
          lastCheck: Date.now()
        };
      }

      // Verificar circuit breaker
      const breaker = this.state.circuitBreakers.get(serviceName);
      if (breaker && breaker.state === 'OPEN') {
        return {
          status: 'UNHEALTHY',
          issue: 'Circuit Breaker OPEN',
          failures: breaker.failures,
          lastCheck: Date.now()
        };
      }

      // Verificar histórico recente
      const health = this.state.serviceHealth.get(serviceName);
      if (health) {
        const timeSinceLastSuccess = Date.now() - (health.lastSuccess || 0);
        if (timeSinceLastSuccess > 300000) { // 5 minutos
          return {
            status: 'UNHEALTHY',
            issue: 'Sem sucessos recentes',
            timeSinceLastSuccess,
            lastCheck: Date.now()
          };
        }
      }

      return {
        status: 'HEALTHY',
        lastCheck: Date.now()
      };

    } catch (error) {
      return {
        status: 'UNHEALTHY',
        issue: 'Erro na verificação: ' + error.message,
        lastCheck: Date.now()
      };
    }
  },

  /**
   * Verifica se um serviço existe
   */
  checkServiceExists(serviceName) {
    try {
      switch (serviceName) {
        case 'DataService':
          return typeof DataService !== 'undefined' || typeof EnhancedDataService !== 'undefined';
        case 'LoggerService':
          return typeof LoggerService !== 'undefined';
        case 'AuthService':
          return typeof AuthService !== 'undefined';
        default:
          return typeof eval(serviceName) !== 'undefined';
      }
    } catch (error) {
      return false;
    }
  },

  /**
   * Verifica métricas de performance
   */
  checkPerformanceMetrics() {
    const issues = [];
    
    this.state.performanceMetrics.forEach((metrics, serviceName) => {
      if (metrics.avgResponseTime > this.CONFIG.PERFORMANCE_THRESHOLDS.RESPONSE_TIME) {
        issues.push({
          service: serviceName,
          issue: `Tempo de resposta alto: ${metrics.avgResponseTime}ms`,
          type: 'PERFORMANCE'
        });
      }
      
      if (metrics.errorRate > this.CONFIG.PERFORMANCE_THRESHOLDS.ERROR_RATE) {
        issues.push({
          service: serviceName,
          issue: `Taxa de erro alta: ${metrics.errorRate}%`,
          type: 'RELIABILITY'
        });
      }
    });

    return issues;
  },

  /**
   * Atualiza métricas de performance
   */
  updatePerformanceMetrics(serviceName, data) {
    let metrics = this.state.performanceMetrics.get(serviceName) || {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      totalResponseTime: 0,
      avgResponseTime: 0,
      errorRate: 0
    };

    metrics.totalRequests++;
    
    if (data.success) {
      metrics.successfulRequests++;
    } else {
      metrics.failedRequests++;
    }

    if (data.responseTime) {
      metrics.totalResponseTime += data.responseTime;
      metrics.avgResponseTime = metrics.totalResponseTime / metrics.totalRequests;
    }

    metrics.errorRate = (metrics.failedRequests / metrics.totalRequests) * 100;

    this.state.performanceMetrics.set(serviceName, metrics);
  },

  /**
   * Configura handlers globais de erro
   */
  setupGlobalErrorHandlers() {
    // Handler para erros não capturados
    if (typeof window !== 'undefined') {
      window.addEventListener('error', (event) => {
        this.logEvent('ERROR', 'Erro JavaScript não capturado', {
          message: event.message,
          filename: event.filename,
          lineno: event.lineno,
          colno: event.colno,
          stack: event.error ? event.error.stack : 'N/A'
        });
      });

      window.addEventListener('unhandledrejection', (event) => {
        this.logEvent('ERROR', 'Promise rejeitada não capturada', {
          reason: event.reason,
          stack: event.reason ? event.reason.stack : 'N/A'
        });
      });
    }
  },

  /**
   * Utilitário para sleep/delay
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  },

  /**
   * Log de eventos com fallback seguro
   */
  logEvent(level, message, data = {}) {
    try {
      if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
        LoggerService.logEvent(level, message, data);
      } else {
        console.log(`[${level}] SystemResilienceService: ${message}`, data);
      }
    } catch (error) {
      console.log(`[${level}] SystemResilienceService: ${message}`, data);
    }
  }
};
  // Se já existir, apenas registra que não redeclaramos
} else {
  Logger.log('SystemResilienceService já definida - pulando redeclaração');
}
