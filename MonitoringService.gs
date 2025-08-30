/**
 * @fileoverview Serviço de Monitoramento e Alertas para SIG-TE
 * Implementa monitoramento proativo e sistema de alertas inteligentes
 * @version 2.0.0
 */

/**
 * Serviço de Monitoramento
 * Monitora sistema em tempo real e gera alertas proativos
 */
globalThis.MonitoringService = globalThis.MonitoringService || {

  // Configurações de monitoramento
  CONFIG: {
    ALERT_THRESHOLDS: {
      ERROR_RATE: 5, // % de erros por hora
      RESPONSE_TIME: 5000, // ms
      MEMORY_USAGE: 80, // %
      DISK_USAGE: 90, // %
      FAILED_LOGINS: 5, // tentativas por hora
      ATTENDANCE_DROP: 20, // % queda na frequência
      ROUTE_CAPACITY: 95 // % capacidade da rota
    },
    MONITORING_INTERVALS: {
      SYSTEM_HEALTH: 60000, // 1 minuto
      PERFORMANCE: 300000, // 5 minutos
      BUSINESS_METRICS: 900000, // 15 minutos
      SECURITY: 180000 // 3 minutos
    },
    ALERT_CHANNELS: ['EMAIL', 'LOG', 'DASHBOARD'],
    RETENTION_DAYS: 30
  },

  // Estado do monitoramento
  state: {
    isActive: false,
    monitors: new Map(),
    alerts: [],
    metrics: new Map(),
    lastCheck: new Map()
  },

  /**
   * Inicializa o serviço de monitoramento
   */
  initialize() {
    try {
      this.logEvent('INFO', 'Inicializando Serviço de Monitoramento', { version: '2.0.0' });
      
      // Configurar monitores
      this.setupMonitors();
      
      // Iniciar monitoramento
      this.startMonitoring();
      
      this.state.isActive = true;
      this.logEvent('INFO', 'Serviço de Monitoramento ativo');
      
      return { success: true, message: 'Monitoramento iniciado com sucesso' };
      
    } catch (error) {
      this.logEvent('ERROR', 'Falha na inicialização do Monitoramento', { error: error.message });
      return { success: false, message: 'Falha na inicialização: ' + error.message };
    }
  },

  /**
   * Configura monitores do sistema
   */
  setupMonitors() {
    const monitors = [
      {
        id: 'system_health',
        name: 'Saúde do Sistema',
        type: 'SYSTEM',
        interval: this.CONFIG.MONITORING_INTERVALS.SYSTEM_HEALTH,
        handler: () => this.checkSystemHealth()
      },
      {
        id: 'performance_metrics',
        name: 'Métricas de Performance',
        type: 'PERFORMANCE',
        interval: this.CONFIG.MONITORING_INTERVALS.PERFORMANCE,
        handler: () => this.checkPerformanceMetrics()
      },
      {
        id: 'business_metrics',
        name: 'Métricas de Negócio',
        type: 'BUSINESS',
        interval: this.CONFIG.MONITORING_INTERVALS.BUSINESS_METRICS,
        handler: () => this.checkBusinessMetrics()
      },
      {
        id: 'security_monitoring',
        name: 'Monitoramento de Segurança',
        type: 'SECURITY',
        interval: this.CONFIG.MONITORING_INTERVALS.SECURITY,
        handler: () => this.checkSecurityMetrics()
      },
      {
        id: 'data_integrity',
        name: 'Integridade de Dados',
        type: 'DATA',
        interval: this.CONFIG.MONITORING_INTERVALS.BUSINESS_METRICS,
        handler: () => this.checkDataIntegrity()
      }
    ];

    monitors.forEach(monitor => {
      this.state.monitors.set(monitor.id, {
        ...monitor,
        isActive: false,
        lastRun: null,
        errors: 0,
        successCount: 0
      });
    });
  },

  /**
   * Inicia monitoramento automático
   */
  startMonitoring() {
    this.state.monitors.forEach((monitor, id) => {
      if (!monitor.isActive) {
        this.startMonitor(id);
      }
    });
  },

  /**
   * Inicia um monitor específico
   */
  startMonitor(monitorId) {
    try {
      const monitor = this.state.monitors.get(monitorId);
      if (!monitor) {
        throw new Error(`Monitor ${monitorId} não encontrado`);
      }

      // Executar primeira verificação
      this.executeMonitor(monitorId);

      // Agendar execuções periódicas
      if (typeof ScriptApp !== 'undefined') {
        try {
          // Limpar triggers existentes para este monitor
          ScriptApp.getProjectTriggers().forEach(trigger => {
            if (trigger.getHandlerFunction() === `executeMonitor_${monitorId}`) {
              ScriptApp.deleteTrigger(trigger);
            }
          });

          // Criar novo trigger
          ScriptApp.newTrigger(`executeMonitor_${monitorId}`)
            .timeBased()
            .everyMinutes(Math.max(1, Math.floor(monitor.interval / 60000)))
            .create();

        } catch (error) {
          this.logEvent('WARN', `Falha ao configurar trigger para ${monitorId}`, { error: error.message });
        }
      }

      monitor.isActive = true;
      this.logEvent('INFO', `Monitor ${monitor.name} iniciado`);

    } catch (error) {
      this.logEvent('ERROR', `Falha ao iniciar monitor ${monitorId}`, { error: error.message });
    }
  },

  /**
   * Executa um monitor específico
   */
  async executeMonitor(monitorId) {
    const monitor = this.state.monitors.get(monitorId);
    if (!monitor) return;

    const startTime = Date.now();
    
    try {
      this.logEvent('DEBUG', `Executando monitor ${monitor.name}`);
      
      const result = await monitor.handler();
      
      monitor.lastRun = Date.now();
      monitor.successCount++;
      
      // Processar resultado
      if (result && result.alerts && result.alerts.length > 0) {
        result.alerts.forEach(alert => this.processAlert(alert, monitorId));
      }

      // Armazenar métricas
      if (result && result.metrics) {
        this.storeMetrics(monitorId, result.metrics);
      }

      this.logEvent('DEBUG', `Monitor ${monitor.name} executado com sucesso`, {
        duration: Date.now() - startTime,
        alertsGenerated: result?.alerts?.length || 0
      });

    } catch (error) {
      monitor.errors++;
      this.logEvent('ERROR', `Falha na execução do monitor ${monitor.name}`, {
        error: error.message,
        duration: Date.now() - startTime
      });

      // Gerar alerta para falha do monitor
      this.processAlert({
        type: 'MONITOR_FAILURE',
        severity: 'HIGH',
        title: `Falha no Monitor ${monitor.name}`,
        message: `Monitor ${monitor.name} falhou: ${error.message}`,
        source: monitorId
      }, 'system');
    }
  },

  /**
   * Verifica saúde do sistema
   */
  async checkSystemHealth() {
    try {
      const health = {
        timestamp: new Date().toISOString(),
        services: {},
        overall: 'HEALTHY',
        alerts: [],
        metrics: {}
      };

      // Verificar serviços críticos
      const criticalServices = ['DataService', 'LoggerService', 'AuthService', 'ActionProcessor'];
      
      for (const serviceName of criticalServices) {
        const serviceHealth = await this.checkServiceHealth(serviceName);
        health.services[serviceName] = serviceHealth;
        
        if (serviceHealth.status !== 'HEALTHY') {
          health.overall = 'DEGRADED';
          health.alerts.push({
            type: 'SERVICE_UNHEALTHY',
            severity: 'HIGH',
            title: `Serviço ${serviceName} não saudável`,
            message: serviceHealth.message || 'Serviço apresentando problemas',
            source: serviceName
          });
        }
      }

      // Verificar recursos do sistema
      const systemResources = this.checkSystemResources();
      health.metrics.systemResources = systemResources;

      if (systemResources.memoryUsage > this.CONFIG.ALERT_THRESHOLDS.MEMORY_USAGE) {
        health.alerts.push({
          type: 'HIGH_MEMORY_USAGE',
          severity: 'MEDIUM',
          title: 'Uso alto de memória',
          message: `Uso de memória em ${systemResources.memoryUsage}%`,
          value: systemResources.memoryUsage
        });
      }

      return health;

    } catch (error) {
      return {
        timestamp: new Date().toISOString(),
        overall: 'CRITICAL',
        error: error.message,
        alerts: [{
          type: 'HEALTH_CHECK_FAILURE',
          severity: 'CRITICAL',
          title: 'Falha na verificação de saúde',
          message: error.message
        }]
      };
    }
  },

  /**
   * Verifica saúde de um serviço específico
   */
  async checkServiceHealth(serviceName) {
    try {
      // Verificar se o serviço existe
      const serviceExists = this.checkServiceExists(serviceName);
      if (!serviceExists) {
        return {
          status: 'UNHEALTHY',
          message: 'Serviço não encontrado',
          lastCheck: Date.now()
        };
      }

      // Tentar executar operação básica do serviço
      const testResult = await this.testServiceOperation(serviceName);
      
      return {
        status: testResult.success ? 'HEALTHY' : 'UNHEALTHY',
        message: testResult.message,
        responseTime: testResult.responseTime,
        lastCheck: Date.now()
      };

    } catch (error) {
      return {
        status: 'UNHEALTHY',
        message: 'Erro na verificação: ' + error.message,
        lastCheck: Date.now()
      };
    }
  },

  /**
   * Testa operação básica de um serviço
   */
  async testServiceOperation(serviceName) {
    const startTime = Date.now();
    
    try {
      switch (serviceName) {
        case 'DataService':
          if (typeof DataService !== 'undefined' && DataService.getByEntity) {
            await DataService.getByEntity('alunos');
          } else if (typeof EnhancedDataService !== 'undefined' && EnhancedDataService.getByEntity) {
            await EnhancedDataService.getByEntity('alunos');
          } else {
            throw new Error('DataService não disponível');
          }
          break;
          
        case 'LoggerService':
          if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
            LoggerService.logEvent('DEBUG', 'MonitoringService', 'Health check test');
          } else {
            throw new Error('LoggerService não disponível');
          }
          break;
          
        case 'AuthService':
          if (typeof AuthService !== 'undefined' && AuthService.getCurrentUser) {
            AuthService.getCurrentUser();
          } else {
            throw new Error('AuthService não disponível');
          }
          break;
          
        default:
          // Teste genérico - verificar se objeto existe
          if (typeof eval(serviceName) === 'undefined') {
            throw new Error(`Serviço ${serviceName} não encontrado`);
          }
      }

      return {
        success: true,
        message: 'Operação bem-sucedida',
        responseTime: Date.now() - startTime
      };

    } catch (error) {
      return {
        success: false,
        message: error.message,
        responseTime: Date.now() - startTime
      };
    }
  },

  /**
   * Verifica se serviço existe
   */
  checkServiceExists(serviceName) {
    try {
      switch (serviceName) {
        case 'DataService':
          return typeof DataService !== 'undefined' || typeof EnhancedDataService !== 'undefined';
        default:
          return typeof eval(serviceName) !== 'undefined';
      }
    } catch (error) {
      return false;
    }
  },

  /**
   * Verifica recursos do sistema
   */
  checkSystemResources() {
    try {
      // Simulação de verificação de recursos (Google Apps Script tem limitações)
      const memoryUsage = Math.random() * 50 + 20; // Simular 20-70%
      const executionTime = Date.now() % 100000; // Tempo de execução simulado
      
      return {
        memoryUsage: Math.round(memoryUsage),
        executionTime,
        timestamp: Date.now()
      };
    } catch (error) {
      return {
        memoryUsage: 0,
        executionTime: 0,
        error: error.message,
        timestamp: Date.now()
      };
    }
  },

  /**
   * Verifica métricas de performance
   */
  async checkPerformanceMetrics() {
    try {
      const metrics = {
        timestamp: new Date().toISOString(),
        responseTime: {},
        errorRates: {},
        throughput: {},
        alerts: []
      };

      // Verificar tempos de resposta dos serviços principais
      const services = ['DataService', 'ActionProcessor', 'DropdownService'];
      
      for (const service of services) {
        const perfData = await this.measureServicePerformance(service);
        metrics.responseTime[service] = perfData.responseTime;
        metrics.errorRates[service] = perfData.errorRate;
        
        if (perfData.responseTime > this.CONFIG.ALERT_THRESHOLDS.RESPONSE_TIME) {
          metrics.alerts.push({
            type: 'SLOW_RESPONSE',
            severity: 'MEDIUM',
            title: `${service} com resposta lenta`,
            message: `Tempo de resposta: ${perfData.responseTime}ms`,
            value: perfData.responseTime,
            threshold: this.CONFIG.ALERT_THRESHOLDS.RESPONSE_TIME
          });
        }
      }

      return metrics;

    } catch (error) {
      return {
        timestamp: new Date().toISOString(),
        error: error.message,
        alerts: [{
          type: 'PERFORMANCE_CHECK_FAILURE',
          severity: 'MEDIUM',
          title: 'Falha na verificação de performance',
          message: error.message
        }]
      };
    }
  },

  /**
   * Mede performance de um serviço
   */
  async measureServicePerformance(serviceName) {
    const startTime = Date.now();
    let success = false;
    
    try {
      await this.testServiceOperation(serviceName);
      success = true;
    } catch (error) {
      // Falha registrada
    }
    
    return {
      responseTime: Date.now() - startTime,
      errorRate: success ? 0 : 100,
      timestamp: Date.now()
    };
  },

  /**
   * Verifica métricas de negócio
   */
  async checkBusinessMetrics() {
    try {
      const metrics = {
        timestamp: new Date().toISOString(),
        attendance: {},
        routes: {},
        capacity: {},
        alerts: []
      };

      // Verificar frequência escolar
      const attendanceData = await this.getAttendanceMetrics();

      // Simular métricas de rota/capacidade
      const routeMetrics = await this.getRouteMetrics();
      metrics.attendance = attendanceData;
      metrics.routes = routeMetrics;
      metrics.capacity = {
        totalCapacity: routeMetrics.totalCapacity || 0,
        utilization: routeMetrics.utilization || 0
      };

      // Detectar alertas simples
      if (attendanceData.presentRate !== undefined && attendanceData.presentRate < (100 - this.CONFIG.ALERT_THRESHOLDS.ATTENDANCE_DROP)) {
        metrics.alerts.push({
          type: 'ATTENDANCE_DROP',
          severity: 'HIGH',
          title: 'Queda na frequência',
          message: `Queda detectada na frequência: ${attendanceData.presentRate}%`,
          value: attendanceData.presentRate
        });
      }

      return metrics;

    } catch (error) {
      return {
        timestamp: new Date().toISOString(),
        error: error.message,
        alerts: [{
          type: 'BUSINESS_METRICS_FAILURE',
          severity: 'MEDIUM',
          title: 'Falha na verificação de métricas de negócio',
          message: error.message
        }]
      };
    }
  },

  // Helpers mínimos para compatibilidade

  async getAttendanceMetrics() {
    try {
      // Placeholder: tenta usar DataService ou retorna simulado
      if (typeof DataService !== 'undefined' && DataService.getAttendanceMetrics) {
        return DataService.getAttendanceMetrics();
      }
      return { presentRate: 95, records: 0 };
    } catch (e) {
      return { presentRate: 0, records: 0 };
    }
  },

  async getRouteMetrics() {
    try {
      if (typeof DataService !== 'undefined' && DataService.getRouteMetrics) {
        return DataService.getRouteMetrics();
      }
      return { totalCapacity: 0, utilization: 0 };
    } catch (e) {
      return { totalCapacity: 0, utilization: 0 };
    }
  },

  async checkSecurityMetrics() {
    // basic placeholder
    return { timestamp: Date.now(), alerts: [] };
  },

  async checkDataIntegrity() {
    return { timestamp: Date.now(), issues: [] };
  },

  processAlert(alert, source) {
    try {
      this.state.alerts.push(Object.assign({ source: source || 'monitor' }, alert));
      // Optionally forward to LoggerService
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('ALERT', 'MonitoringService', alert);
      }
    } catch (e) {}
  },

  storeMetrics(monitorId, metrics) {
    try {
      if (!this.state.metrics.has(monitorId)) this.state.metrics.set(monitorId, []);
      this.state.metrics.get(monitorId).push(Object.assign({ timestamp: Date.now() }, metrics));
    } catch (e) {}
  },

  logEvent(level, message, meta = {}) {
    try {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent(level, 'MonitoringService', message, meta);
        return;
      }
      if (typeof Logger !== 'undefined' && Logger.log) {
        Logger.log(`${level}: ${message} ${JSON.stringify(meta)}`);
      } else if (typeof console !== 'undefined' && console.log) {
        console.log(`${level}: ${message}`, meta);
      }
    } catch (e) {}
  }

}; // end MonitoringService
