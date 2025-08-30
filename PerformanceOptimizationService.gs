/**
 * @fileoverview Serviço de Otimização de Performance para SIG-TE
 * Implementa otimizações automáticas e monitoramento de performance
 * @version 2.0.0
 */

/**
 * Serviço de Otimização de Performance
 * Monitora e otimiza automaticamente a performance do sistema
 */
globalThis.PerformanceOptimizationService = globalThis.PerformanceOptimizationService || {

  // Configurações de performance
  CONFIG: {
    CACHE_TTL: {
      DROPDOWN_DATA: 300000, // 5 minutos
      USER_SESSION: 3600000, // 1 hora
      SYSTEM_CONFIG: 1800000, // 30 minutos
      REPORTS: 900000 // 15 minutos
    },
    PERFORMANCE_THRESHOLDS: {
      RESPONSE_TIME_WARNING: 3000, // ms
      RESPONSE_TIME_CRITICAL: 5000, // ms
      MEMORY_WARNING: 70, // %
      MEMORY_CRITICAL: 85, // %
      BATCH_SIZE_OPTIMAL: 50,
      BATCH_SIZE_MAX: 100
    },
    OPTIMIZATION_STRATEGIES: {
      ENABLE_CACHING: true,
      ENABLE_BATCH_PROCESSING: true,
      ENABLE_LAZY_LOADING: true,
      ENABLE_COMPRESSION: true,
      ENABLE_PREFETCHING: true
    }
  },

  // Estado do serviço
  state: {
    caches: new Map(),
    performanceMetrics: new Map(),
    optimizationHistory: [],
    isOptimizing: false,
    lastOptimization: null
  },

  /**
   * Inicializa o serviço de otimização
   */
  initialize() {
    try {
      this.logEvent('INFO', 'Inicializando Serviço de Otimização de Performance', { version: '2.0.0' });
      
      // Configurar caches
      this.initializeCaches();
      
      // Configurar monitoramento de performance
      this.setupPerformanceMonitoring();
      
      // Aplicar otimizações iniciais
      this.applyInitialOptimizations();
      
      this.logEvent('INFO', 'Serviço de Otimização ativo');
      return { success: true, message: 'Otimização de performance ativa' };
      
    } catch (error) {
      this.logEvent('ERROR', 'Falha na inicialização da Otimização', { error: error.message });
      return { success: false, message: 'Falha na inicialização: ' + error.message };
    }
  },

  /**
   * Inicializa sistema de cache
   */
  initializeCaches() {
    const cacheTypes = [
      'dropdownData',
      'userSessions',
      'systemConfig',
      'reports',
      'validationResults',
      'queryResults'
    ];

    cacheTypes.forEach(type => {
      this.state.caches.set(type, new Map());
    });

    this.logEvent('INFO', 'Sistema de cache inicializado', { cacheTypes: cacheTypes.length });
  },

  /**
   * Configura monitoramento de performance
   */
  setupPerformanceMonitoring() {
    // Interceptar chamadas principais para medir performance
    this.wrapServiceMethods();
    
    // Configurar coleta de métricas
    this.startMetricsCollection();
  },

  /**
   * Aplica otimizações iniciais
   */
  applyInitialOptimizations() {
    const optimizations = [];

    if (this.CONFIG.OPTIMIZATION_STRATEGIES.ENABLE_CACHING) {
      this.enableSmartCaching();
      optimizations.push('Smart Caching');
    }

    if (this.CONFIG.OPTIMIZATION_STRATEGIES.ENABLE_BATCH_PROCESSING) {
      this.enableBatchProcessing();
      optimizations.push('Batch Processing');
    }

    if (this.CONFIG.OPTIMIZATION_STRATEGIES.ENABLE_LAZY_LOADING) {
      this.enableLazyLoading();
      optimizations.push('Lazy Loading');
    }

    this.logEvent('INFO', 'Otimizações aplicadas', { optimizations });
  },

  /**
   * Executa operação com cache inteligente
   * @param {string} cacheType - Tipo de cache
   * @param {string} key - Chave do cache
   * @param {Function} operation - Operação a ser executada
   * @param {number} ttl - Time to live (opcional)
   * @returns {Promise<any>} Resultado da operação
   */
  async executeWithCache(cacheType, key, operation, ttl = null) {
    try {
      const cache = this.state.caches.get(cacheType);
      if (!cache) {
        throw new Error(`Cache type ${cacheType} não encontrado`);
      }

      // Verificar se existe no cache e não expirou
      const cached = cache.get(key);
      if (cached && !this.isCacheExpired(cached, ttl)) {
        this.logEvent('DEBUG', `Cache hit para ${cacheType}:${key}`);
        return cached.data;
      }

      // Executar operação e cachear resultado
      const startTime = Date.now();
      const result = await operation();
      const executionTime = Date.now() - startTime;

      // Armazenar no cache
      cache.set(key, {
        data: result,
        timestamp: Date.now(),
        ttl: ttl || this.CONFIG.CACHE_TTL[cacheType.toUpperCase()] || 300000
      });

      this.logEvent('DEBUG', `Cache miss para ${cacheType}:${key}`, { executionTime });
      
      // Registrar métrica de performance
      this.recordPerformanceMetric(`${cacheType}_${key}`, executionTime, true);

      return result;

    } catch (error) {
      this.logEvent('ERROR', `Falha na operação com cache ${cacheType}:${key}`, { error: error.message });
      throw error;
    }
  },

  /**
   * Verifica se cache expirou
   */
  isCacheExpired(cached, customTtl = null) {
    const ttl = customTtl || cached.ttl;
    return (Date.now() - cached.timestamp) > ttl;
  },

  /**
   * Limpa cache expirado
   */
  cleanExpiredCache() {
    let totalCleaned = 0;

    this.state.caches.forEach((cache, cacheType) => {
      const sizeBefore = cache.size;
      
      for (const [key, cached] of cache.entries()) {
        if (this.isCacheExpired(cached)) {
          cache.delete(key);
          totalCleaned++;
        }
      }

      const sizeAfter = cache.size;
      if (sizeBefore !== sizeAfter) {
        this.logEvent('DEBUG', `Cache ${cacheType} limpo`, { 
          before: sizeBefore, 
          after: sizeAfter, 
          cleaned: sizeBefore - sizeAfter 
        });
      }
    });

    if (totalCleaned > 0) {
      this.logEvent('INFO', `Cache limpo: ${totalCleaned} entradas removidas`);
    }

    return totalCleaned;
  },

  /**
   * Executa processamento em lote otimizado
   * @param {Array} items - Itens para processar
   * @param {Function} processor - Função de processamento
   * @param {Object} options - Opções de configuração
   * @returns {Promise<Object>} Resultado do processamento
   */
  async executeBatchProcessing(items, processor, options = {}) {
    const {
      batchSize = this.CONFIG.PERFORMANCE_THRESHOLDS.BATCH_SIZE_OPTIMAL,
      maxConcurrency = 3,
      onProgress = null,
      enableRetry = true
    } = options;

    try {
      this.logEvent('INFO', `Iniciando processamento em lote`, { 
        totalItems: items.length, 
        batchSize, 
        maxConcurrency 
      });

      const startTime = Date.now();
      const results = [];
      const errors = [];
      let processed = 0;

      // Dividir em lotes
      const batches = this.createBatches(items, batchSize);
      
      // Processar lotes com controle de concorrência
      for (let i = 0; i < batches.length; i += maxConcurrency) {
        const currentBatches = batches.slice(i, i + maxConcurrency);
        
        const batchPromises = currentBatches.map(async (batch, batchIndex) => {
          try {
            const batchResult = await this.processBatch(batch, processor, enableRetry);
            processed += batch.length;
            
            if (onProgress) {
              onProgress(processed, items.length);
            }
            
            return batchResult;
          } catch (error) {
            errors.push({
              batchIndex: i + batchIndex,
              error: error.message,
              items: batch.length
            });
            return { success: false, error: error.message };
          }
        });

        const batchResults = await Promise.all(batchPromises);
        results.push(...batchResults);
      }

      const executionTime = Date.now() - startTime;
      
      this.logEvent('INFO', `Processamento em lote concluído`, {
        totalItems: items.length,
        processed,
        errors: errors.length,
        executionTime,
        throughput: Math.round(items.length / (executionTime / 1000))
      });

      return {
        success: errors.length === 0,
        results,
        errors,
        metrics: {
          totalItems: items.length,
          processed,
          executionTime,
          throughput: Math.round(items.length / (executionTime / 1000))
        }
      };

    } catch (error) {
      this.logEvent('ERROR', 'Falha no processamento em lote', { error: error.message });
      throw error;
    }
  },

  /**
   * Cria lotes de itens
   */
  createBatches(items, batchSize) {
    const batches = [];
    for (let i = 0; i < items.length; i += batchSize) {
      batches.push(items.slice(i, i + batchSize));
    }
    return batches;
  },

  /**
   * Processa um lote individual
   */
  async processBatch(batch, processor, enableRetry) {
    let attempt = 0;
    const maxAttempts = enableRetry ? 3 : 1;

    while (attempt < maxAttempts) {
      try {
        const results = await Promise.all(batch.map(item => processor(item)));
        return { success: true, results };
      } catch (error) {
        attempt++;
        if (attempt >= maxAttempts) {
          throw error;
        }
        
        // Aguardar antes de retry
        await this.sleep(1000 * attempt);
      }
    }
  },

  /**
   * Habilita cache inteligente
   */
  enableSmartCaching() {
    // Interceptar funções de dropdown para cache automático
    this.wrapDropdownFunctions();
    
    // Configurar limpeza automática de cache
    this.scheduleAutomaticCacheCleanup();
  },

  /**
   * Intercepta funções de dropdown para cache
   */
  wrapDropdownFunctions() {
    try {
      if (typeof DropdownService !== 'undefined') {
        const originalGetDropdownData = DropdownService.getDropdownData;
        
        if (originalGetDropdownData) {
          DropdownService.getDropdownData = async (type) => {
            return this.executeWithCache(
              'dropdownData',
              type,
              () => originalGetDropdownData.call(DropdownService, type),
              this.CONFIG.CACHE_TTL.DROPDOWN_DATA
            );
          };
        }
      }
    } catch (error) {
      this.logEvent('WARN', 'Falha ao interceptar funções de dropdown', { error: error.message });
    }
  },

  /**
   * Agenda limpeza automática de cache
   */
  scheduleAutomaticCacheCleanup() {
    if (typeof ScriptApp !== 'undefined') {
      try {
        // Limpar triggers existentes
        ScriptApp.getProjectTriggers().forEach(trigger => {
          if (trigger.getHandlerFunction() === 'performAutomaticCacheCleanup') {
            ScriptApp.deleteTrigger(trigger);
          }
        });

        // Criar trigger para limpeza a cada 15 minutos
        ScriptApp.newTrigger('performAutomaticCacheCleanup')
          .timeBased()
          .everyMinutes(15)
          .create();

      } catch (error) {
        this.logEvent('WARN', 'Falha ao agendar limpeza de cache', { error: error.message });
      }
    }
  },

  /**
   * Habilita processamento em lote
   */
  enableBatchProcessing() {
    // Interceptar operações CRUD para processamento em lote
    this.wrapCrudOperations();
  },

  /**
   * Intercepta operações CRUD
   */
  wrapCrudOperations() {
    try {
      if (typeof AdvancedCrudService !== 'undefined') {
        const originalBulkOperation = AdvancedCrudService.bulkOperation;
        
        if (originalBulkOperation) {
          AdvancedCrudService.bulkOperation = async (operations, options = {}) => {
            const optimizedOptions = {
              ...options,
              batchSize: Math.min(
                options.batchSize || this.CONFIG.PERFORMANCE_THRESHOLDS.BATCH_SIZE_OPTIMAL,
                this.CONFIG.PERFORMANCE_THRESHOLDS.BATCH_SIZE_MAX
              )
            };
            
            return originalBulkOperation.call(AdvancedCrudService, operations, optimizedOptions);
          };
        }
      }
    } catch (error) {
      this.logEvent('WARN', 'Falha ao interceptar operações CRUD', { error: error.message });
    }
  },

  /**
   * Habilita carregamento lazy
   */
  enableLazyLoading() {
    // Implementar carregamento sob demanda para dados grandes
    this.setupLazyDataLoading();
  },

  /**
   * Configura carregamento lazy de dados
   */
  setupLazyDataLoading() {
    // Implementação de carregamento paginado
    this.createPaginatedDataLoader();
  },

  /**
   * Cria carregador de dados paginado
   */
  createPaginatedDataLoader() {
    const PaginatedLoader = {
      loadPage: async (entity, page = 1, pageSize = 50) => {
        const cacheKey = `${entity}_page_${page}_${pageSize}`;
        
        return this.executeWithCache(
          'queryResults',
          cacheKey,
          async () => {
            // Simular carregamento paginado
            const offset = (page - 1) * pageSize;
            return {
              data: [], // Dados da página
              page,
              pageSize,
              total: 0,
              hasMore: false
            };
          }
        );
      }
    };

    // Disponibilizar globalmente
    if (typeof window !== 'undefined') {
      window.PaginatedLoader = PaginatedLoader;
    } else {
      // Em ambientes server-side, expor via globalThis
      globalThis.PaginatedLoader = PaginatedLoader;
    }
  },

  /**
   * Intercepta métodos de serviços para medição
   */
  wrapServiceMethods() {
    const servicesToWrap = [
      'DataService',
      'EnhancedDataService',
      'ActionProcessor',
      'DropdownService'
    ];

    servicesToWrap.forEach(serviceName => {
      try {
        this.wrapServiceForMetrics(serviceName);
      } catch (error) {
        this.logEvent('WARN', `Falha ao interceptar ${serviceName}`, { error: error.message });
      }
    });
  },

  /**
   * Intercepta um serviço específico para métricas
   */
  wrapServiceForMetrics(serviceName) {
    try {
      const service = (typeof globalThis !== 'undefined' && globalThis[serviceName]) ? globalThis[serviceName] : (typeof this[serviceName] !== 'undefined' ? this[serviceName] : null);
      if (!service) {
        return;
      }

      Object.keys(service).forEach(key => {
        const prop = service[key];
        if (typeof prop === 'function') {
          const original = prop;
          service[key] = async (...args) => {
            const metricKey = `${serviceName}.${key}`;
            const start = Date.now();
            try {
              const result = await original.apply(service, args);
              const duration = Date.now() - start;
              this.recordPerformanceMetric(metricKey, duration, false);
              return result;
            } catch (error) {
              const duration = Date.now() - start;
              this.recordPerformanceMetric(metricKey, duration, false);
              throw error;
            }
          };
        }
      });
    } catch (error) {
      this.logEvent('WARN', `Erro ao wrapServiceForMetrics para ${serviceName}`, { error: error.message });
    }
  },

  /**
   * Inicia coleta periódica de métricas (em memória)
   */
  startMetricsCollection() {
    try {
      // Marca o início da coleta; em Apps Script não há setInterval reliably,
      // mas manteremos um registro e uma função de flush que pode ser chamada por trigger.
      this.state.metricsCollectionStartedAt = Date.now();
      this.logEvent('INFO', 'Coleta de métricas iniciada');
    } catch (error) {
      this.logEvent('WARN', 'Falha ao iniciar coleta de métricas', { error: error.message });
    }
  },

  /**
   * Grava métrica de performance em memória
   */
  recordPerformanceMetric(name, durationMs, cached = false) {
    try {
      const now = Date.now();
      if (!this.state.performanceMetrics.has(name)) {
        this.state.performanceMetrics.set(name, []);
      }
      this.state.performanceMetrics.get(name).push({
        timestamp: now,
        durationMs,
        cached
      });

      // Limpar histórico muito antigo para não crescer indefinidamente
      const entries = this.state.performanceMetrics.get(name);
      const maxEntries = 100;
      if (entries.length > maxEntries) {
        this.state.performanceMetrics.set(name, entries.slice(entries.length - maxEntries));
      }
    } catch (error) {
      // Evitar lançar erro durante metric recording
      try { this.logEvent('WARN', 'Falha ao gravar métrica', { error: error.message }); } catch (e) {}
    }
  },

  /**
   * Utilitário sleep: usa Utilities.sleep em Apps Script se disponível
   */
  sleep(ms) {
    if (typeof Utilities !== 'undefined' && typeof Utilities.sleep === 'function') {
      // Utilities.sleep é síncrono, retornar uma Promise resolvida para compatibilidade com await
      Utilities.sleep(ms);
      return Promise.resolve();
    }
    return new Promise(resolve => {
      if (typeof setTimeout === 'function') {
        setTimeout(resolve, ms);
      } else {
        // fallback: bloqueante (pouco provável em Apps Script)
        const start = Date.now();
        while (Date.now() - start < ms) {}
        resolve();
      }
    });
  },

  /**
   * Tenta otimizar com base nas métricas coletadas
   */
  performOptimizationCycle() {
    try {
      if (this.state.isOptimizing) {
        return;
      }
      this.state.isOptimizing = true;

      // Checar métricas básicas e decidir ações simples
      const allMetrics = Array.from(this.state.performanceMetrics.values()).flat();
      if (allMetrics.length === 0) {
        this.state.isOptimizing = false;
        return;
      }

      const avgDuration = Math.round(allMetrics.reduce((s, m) => s + m.durationMs, 0) / allMetrics.length);
      if (avgDuration > this.CONFIG.PERFORMANCE_THRESHOLDS.RESPONSE_TIME_WARNING) {
        this.logEvent('INFO', 'Métricas indicam degradação de performance', { avgDuration });
        // Ações reativas simples
        if (this.CONFIG.OPTIMIZATION_STRATEGIES.ENABLE_CACHING) {
          this.cleanExpiredCache();
        }
      }

      this.state.lastOptimization = { timestamp: Date.now(), avgDuration };
      this.state.optimizationHistory.push(this.state.lastOptimization);

      // Limitar histórico
      if (this.state.optimizationHistory.length > 50) {
        this.state.optimizationHistory.shift();
      }

      this.state.isOptimizing = false;
    } catch (error) {
      this.state.isOptimizing = false;
      this.logEvent('ERROR', 'Erro durante ciclo de otimização', { error: error.message });
    }
  },

  /**
   * Função de logging centralizada
   */
  logEvent(level, message, meta = {}) {
    try {
      // Preferir um LoggerService existente
      if (typeof LoggerService !== 'undefined' && typeof LoggerService.log === 'function') {
        LoggerService.log(level, message, meta);
        return;
      }

      // Caso contrário usar Logger (Apps Script) ou console
      if (typeof Logger !== 'undefined' && typeof Logger.log === 'function') {
        Logger.log(`${level}: ${message} ${JSON.stringify(meta)}`);
      } else if (typeof console !== 'undefined' && typeof console.log === 'function') {
        console.log(`${level}: ${message}`, meta);
      }
    } catch (e) {
      // silenciar erros de logging
    }
  }

}; // end PerformanceOptimizationService

/**
 * Função exposta para trigger que limpa cache expirado.
 * Nome deve coincidir com o handler usado ao criar o trigger.
 */
function performAutomaticCacheCleanup() {
  try {
    if (globalThis.PerformanceOptimizationService && typeof globalThis.PerformanceOptimizationService.cleanExpiredCache === 'function') {
      globalThis.PerformanceOptimizationService.cleanExpiredCache();
    }
  } catch (error) {
    try {
      if (typeof Logger !== 'undefined' && typeof Logger.log === 'function') {
        Logger.log('ERROR: performAutomaticCacheCleanup falhou: ' + error.message);
      }
    } catch (e) {}
  }
}
