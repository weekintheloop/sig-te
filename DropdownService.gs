/**
 * @file DropdownService_enhanced.gs
 * @description Serviço de dropdowns aprimorado para o SIG-TE
 * Versão otimizada com carregamento lazy, cache inteligente e performance melhorada
 * @version 2.0.0
 */

var EnhancedDropdownService = (function() {
  'use strict';

  // Configurações avançadas
  const DROPDOWN_CONFIG = {
    CACHE_DURATION: {
      STATIC: 30 * 60 * 1000,    // 30 minutos para dados estáticos
      DYNAMIC: 5 * 60 * 1000,    // 5 minutos para dados dinâmicos
      FREQUENT: 2 * 60 * 1000    // 2 minutos para dados frequentemente alterados
    },
    LAZY_LOAD_THRESHOLD: 100,    // Carregar sob demanda se mais de 100 itens
    BATCH_SIZE: 50,              // Tamanho do lote para carregamento
    MAX_CACHE_SIZE: 1000,        // Máximo de entradas no cache
    PREFETCH_POPULAR: true       // Pré-carregar dropdowns populares
  };

  // Cache inteligente
  const dropdownCache = new Map();
  const accessStats = new Map();
  const dependencyGraph = new Map();

  // Estatísticas do serviço
  const serviceStats = {
    totalRequests: 0,
    cacheHits: 0,
    lazyLoads: 0,
    avgResponseTime: 0,
    popularDropdowns: new Map()
  };

  /**
   * Cache Manager - Gerenciamento inteligente de cache
   */
  const CacheManager = {
    get(key) {
      const entry = dropdownCache.get(key);
      if (!entry) {
        return null;
      }

      // Verificar expiração
      if (Date.now() > entry.expiry) {
        dropdownCache.delete(key);
        return null;
      }

      // Atualizar estatísticas de acesso
      this.updateAccessStats(key);
      serviceStats.cacheHits++;

      return entry.data;
    },

    set(key, data, duration = DROPDOWN_CONFIG.CACHE_DURATION.DYNAMIC) {
      // Limpar cache se estiver muito grande
      if (dropdownCache.size >= DROPDOWN_CONFIG.MAX_CACHE_SIZE) {
        this.evictLeastUsed();
      }

      dropdownCache.set(key, {
        data: data,
        expiry: Date.now() + duration,
        created: Date.now(),
        accessCount: 0
      });
    },

    updateAccessStats(key) {
      const entry = dropdownCache.get(key);
      if (entry) {
        entry.accessCount++;
        entry.lastAccess = Date.now();
      }

      // Atualizar estatísticas globais
      const count = accessStats.get(key) || 0;
      accessStats.set(key, count + 1);
    },

    evictLeastUsed() {
      // Encontrar entrada menos usada
      let leastUsedKey = null;
      let leastUsedCount = Infinity;

      for (const [key, entry] of dropdownCache) {
        if (entry.accessCount < leastUsedCount) {
          leastUsedCount = entry.accessCount;
          leastUsedKey = key;
        }
      }

      if (leastUsedKey) {
        dropdownCache.delete(leastUsedKey);
        LoggerService.logEvent('info', '[DropdownService] Evicted least used cache entry', {
          key: leastUsedKey,
          accessCount: leastUsedCount
        });
      }
    },

    clear(pattern = null) {
      if (pattern) {
        const regex = new RegExp(pattern);
        for (const key of dropdownCache.keys()) {
          if (regex.test(key)) {
            dropdownCache.delete(key);
          }
        }
      } else {
        dropdownCache.clear();
      }
    },

    getStats() {
      return {
        size: dropdownCache.size,
        hitRate: serviceStats.totalRequests > 0 ? 
          (serviceStats.cacheHits / serviceStats.totalRequests) * 100 : 0,
        mostAccessed: [...accessStats.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
      };
    }
  };

  /**
   * Dependency Manager - Gerenciamento de dependências entre dropdowns
   */
  const DependencyManager = {
    registerDependency(parent, child) {
      if (!dependencyGraph.has(parent)) {
        dependencyGraph.set(parent, new Set());
      }
      dependencyGraph.get(parent).add(child);
    },

    getDependents(parent) {
      return dependencyGraph.get(parent) || new Set();
    },

    invalidateDependents(parent) {
      const dependents = this.getDependents(parent);
      dependents.forEach(dependent => {
        CacheManager.clear(`dropdown_${dependent}`);
        LoggerService.logEvent('info', '[DropdownService] Invalidated dependent dropdown', {
          parent: parent,
          dependent: dependent
        });
      });
    },

    setupCommonDependencies() {
      // Configurar dependências conhecidas
      this.registerDependency('escolas', 'rotas');
      this.registerDependency('escolas', 'secretarios');
      this.registerDependency('rotas', 'alunos');
      this.registerDependency('rotas', 'monitores');
      this.registerDependency('onibus', 'rotas');
    }
  };

  /**
   * Lazy Loader - Carregamento sob demanda
   */
  const LazyLoader = {
    async loadBatch(dropdownType, offset = 0, limit = DROPDOWN_CONFIG.BATCH_SIZE) {
      try {
        const data = await this.fetchDropdownData(dropdownType);
        const batch = data.slice(offset, offset + limit);
        
        return {
          success: true,
          data: batch,
          hasMore: offset + limit < data.length,
          total: data.length
        };

      } catch (error) {
        LoggerService.logEvent('error', '[DropdownService] Lazy load batch failed', {
          dropdownType: dropdownType,
          offset: offset,
          limit: limit,
          error: error.message
        });

        return {
          success: false,
          error: error.message,
          data: []
        };
      }
    },

    async fetchDropdownData(dropdownType) {
      // Mapear tipo de dropdown para fonte de dados
      const dataSourceMap = {
        'escolas': () => this.getEscolas(),
        'rotas': () => this.getRotas(),
        'alunos': () => this.getAlunos(),
        'monitores': () => this.getMonitores(),
        'secretarios': () => this.getSecretarios(),
        'onibus': () => this.getOnibus(),
        'status': () => this.getStatusOptions(),
        'turnos': () => this.getTurnos(),
        'series': () => this.getSeries()
      };

      const dataSource = dataSourceMap[dropdownType];
      if (!dataSource) {
        throw new Error(`Tipo de dropdown não suportado: ${dropdownType}`);
      }

      return await dataSource();
    },

    // Implementações específicas de fonte de dados
    async getEscolas() {
      if (typeof DataService !== 'undefined') {
        const result = DataService.getEntityData('escolas');
        if (result.success) {
          return result.data.map(escola => ({
            value: escola.Nome_Escola,
            text: escola.Nome_Escola,
            metadata: {
              endereco: escola.Endereco,
              telefone: escola.Telefone
            }
          }));
        }
      }
      return this.getDefaultEscolas();
    },

    async getRotas() {
      if (typeof DataService !== 'undefined') {
        const result = DataService.getEntityData('rotas');
        if (result.success) {
          return result.data.map(rota => ({
            value: rota.ID_Rota,
            text: `${rota.ID_Rota} - ${rota.Nome_Rota}`,
            metadata: {
              escola: rota.Nome_Escola,
              capacidade: rota.Capacidade_Maxima,
              status: rota.Status
            }
          }));
        }
      }
      return this.getDefaultRotas();
    },

    async getAlunos() {
      if (typeof DataService !== 'undefined') {
        const result = DataService.getEntityData('alunos');
        if (result.success) {
          return result.data
            .filter(aluno => aluno.Status === 'ATIVO')
            .map(aluno => ({
              value: aluno.RA_Aluno,
              text: `${aluno.RA_Aluno} - ${aluno.Nome_Completo}`,
              metadata: {
                escola: aluno.Nome_Escola,
                rota: aluno.ID_Rota,
                serie: aluno.Serie,
                turno: aluno.Turno
              }
            }));
        }
      }
      return [];
    },

    async getMonitores() {
      if (typeof DataService !== 'undefined') {
        const result = DataService.getEntityData('monitores');
        if (result.success) {
          return result.data
            .filter(monitor => monitor.Status === 'ATIVO')
            .map(monitor => ({
              value: monitor.ID_Monitor,
              text: `${monitor.ID_Monitor} - ${monitor.Nome_Completo}`,
              metadata: {
                telefone: monitor.Telefone_Monitor,
                email: monitor.Email,
                rota: monitor.ID_Rota
              }
            }));
        }
      }
      return [];
    },

    async getSecretarios() {
      if (typeof DataService !== 'undefined') {
        const result = DataService.getEntityData('secretarios');
        if (result.success) {
          return result.data
            .filter(secretario => secretario.Status === 'ATIVO')
            .map(secretario => ({
              value: secretario.ID_Secretario,
              text: `${secretario.ID_Secretario} - ${secretario.Nome_Completo}`,
              metadata: {
                escola: secretario.Nome_Escola_Atribuida,
                telefone: secretario.Telefone,
                email: secretario.Email
              }
            }));
        }
      }
      return [];
    },

    async getOnibus() {
      if (typeof DataService !== 'undefined') {
        const result = DataService.getEntityData('onibus');
        if (result.success) {
          return result.data
            .filter(onibus => onibus.Status === 'ATIVO')
            .map(onibus => ({
              value: onibus.ID_Onibus,
              text: `${onibus.ID_Onibus} - ${onibus.Placa} (${onibus.Modelo})`,
              metadata: {
                placa: onibus.Placa,
                modelo: onibus.Modelo,
                capacidade: onibus.Capacidade,
                ano: onibus.Ano
              }
            }));
        }
      }
      return [];
    },

    getStatusOptions() {
      return [
        { value: 'ATIVO', text: 'Ativo' },
        { value: 'INATIVO', text: 'Inativo' },
        { value: 'MATRICULADO', text: 'Matriculado' },
        { value: 'AFASTADO', text: 'Afastado' },
        { value: 'TRANSFERIDO', text: 'Transferido' }
      ];
    },

    getTurnos() {
      return [
        { value: 'MATUTINO', text: 'Matutino' },
        { value: 'VESPERTINO', text: 'Vespertino' },
        { value: 'NOTURNO', text: 'Noturno' },
        { value: 'INTEGRAL', text: 'Integral' }
      ];
    },

    getSeries() {
      return [
        { value: '1_ANO', text: '1º Ano' },
        { value: '2_ANO', text: '2º Ano' },
        { value: '3_ANO', text: '3º Ano' },
        { value: '4_ANO', text: '4º Ano' },
        { value: '5_ANO', text: '5º Ano' },
        { value: '6_ANO', text: '6º Ano' },
        { value: '7_ANO', text: '7º Ano' },
        { value: '8_ANO', text: '8º Ano' },
        { value: '9_ANO', text: '9º Ano' },
        { value: '1_EM', text: '1º Ensino Médio' },
        { value: '2_EM', text: '2º Ensino Médio' },
        { value: '3_EM', text: '3º Ensino Médio' }
      ];
    },

    // Dados padrão para fallback
    getDefaultEscolas() {
      return [
        { value: 'ESCOLA_CENTRAL', text: 'Escola Central' },
        { value: 'ESCOLA_NORTE', text: 'Escola Norte' },
        { value: 'ESCOLA_SUL', text: 'Escola Sul' }
      ];
    },

    getDefaultRotas() {
      return [
        { value: 'ROTA_001', text: 'ROTA_001 - Centro' },
        { value: 'ROTA_002', text: 'ROTA_002 - Bairro Norte' },
        { value: 'ROTA_003', text: 'ROTA_003 - Bairro Sul' }
      ];
    }
  };

  /**
   * Inicialização do serviço
   */
  function initialize() {
    try {
      LoggerService.logEvent('info', '[DropdownService] Initializing Enhanced Dropdown Service v2.0.0');

      // Limpar cache
      CacheManager.clear();

      // Configurar dependências
      DependencyManager.setupCommonDependencies();

      // Pré-carregar dropdowns populares se habilitado
      if (DROPDOWN_CONFIG.PREFETCH_POPULAR) {
        prefetchPopularDropdowns();
      }

      LoggerService.logEvent('info', '[DropdownService] Enhanced Dropdown Service initialized successfully');

      return {
        success: true,
        message: 'Enhanced Dropdown Service v2.0.0 initialized',
        config: {
          lazyLoadThreshold: DROPDOWN_CONFIG.LAZY_LOAD_THRESHOLD,
          cacheEnabled: true,
          prefetchEnabled: DROPDOWN_CONFIG.PREFETCH_POPULAR
        }
      };

    } catch (error) {
      LoggerService.logEvent('error', '[DropdownService] Initialization failed', {
        error: error.message,
        stack: error.stack
      });

      return {
        success: false,
        message: 'Dropdown Service initialization failed: ' + error.message
      };
    }
  }

  /**
   * Obter dados de dropdown com carregamento inteligente
   */
  async function getDropdownData(dropdownType, options = {}) {
    const startTime = Date.now();
    serviceStats.totalRequests++;

    try {
      // Validar tipo de dropdown
      if (!dropdownType || typeof dropdownType !== 'string') {
        throw new Error('Tipo de dropdown inválido');
      }

      const normalizedType = dropdownType.toLowerCase();

      // Verificar cache primeiro
      const cacheKey = `dropdown_${normalizedType}_${JSON.stringify(options)}`;
      const cached = CacheManager.get(cacheKey);
      if (cached && !options.forceRefresh) {
        const responseTime = Date.now() - startTime;
        LoggerService.logEvent('info', '[DropdownService] Cache hit for dropdown', {
          type: normalizedType,
          responseTime: responseTime + 'ms'
        });

        return {
          success: true,
          data: cached,
          fromCache: true,
          responseTime: responseTime
        };
      }

      // Determinar estratégia de carregamento
      const loadStrategy = determineLoadStrategy(normalizedType, options);

      let dropdownData;
      if (loadStrategy === 'lazy') {
        serviceStats.lazyLoads++;
        const batchResult = await LazyLoader.loadBatch(
          normalizedType, 
          options.offset || 0, 
          options.limit || DROPDOWN_CONFIG.BATCH_SIZE
        );
        
        if (!batchResult.success) {
          throw new Error(batchResult.error);
        }
        
        dropdownData = batchResult.data;
      } else {
        // Carregamento completo
        dropdownData = await LazyLoader.fetchDropdownData(normalizedType);
      }

      // Aplicar filtros se especificados
      if (options.filters) {
        dropdownData = applyFilters(dropdownData, options.filters);
      }

      // Aplicar ordenação se especificada
      if (options.sort) {
        dropdownData = applySorting(dropdownData, options.sort);
      }

      // Aplicar busca se especificada
      if (options.search) {
        dropdownData = applySearch(dropdownData, options.search);
      }

      // Cache do resultado
      const cacheDuration = getCacheDuration(normalizedType);
      CacheManager.set(cacheKey, dropdownData, cacheDuration);

      // Atualizar estatísticas
      const responseTime = Date.now() - startTime;
      serviceStats.avgResponseTime = (serviceStats.avgResponseTime + responseTime) / 2;
      updatePopularityStats(normalizedType);

      LoggerService.logEvent('info', '[DropdownService] Dropdown data loaded', {
        type: normalizedType,
        itemCount: dropdownData.length,
        responseTime: responseTime + 'ms',
        strategy: loadStrategy,
        fromCache: false
      });

      return {
        success: true,
        data: dropdownData,
        fromCache: false,
        responseTime: responseTime,
        metadata: {
          strategy: loadStrategy,
          itemCount: dropdownData.length,
          hasMore: loadStrategy === 'lazy' && dropdownData.length === (options.limit || DROPDOWN_CONFIG.BATCH_SIZE)
        }
      };

    } catch (error) {
      const responseTime = Date.now() - startTime;
      LoggerService.logEvent('error', '[DropdownService] Failed to get dropdown data', {
        type: dropdownType,
        error: error.message,
        stack: error.stack,
        responseTime: responseTime + 'ms'
      });

      return {
        success: false,
        message: `Erro ao carregar dropdown '${dropdownType}': ${error.message}`,
        data: [],
        responseTime: responseTime
      };
    }
  }

  /**
   * Obter todos os dados de dropdown (compatibilidade)
   */
  async function getAllDropdownData() {
    const startTime = Date.now();

    try {
      LoggerService.logEvent('info', '[DropdownService] Loading all dropdown data');

      const dropdownTypes = [
        'escolas', 'rotas', 'alunos', 'monitores', 
        'secretarios', 'onibus', 'status', 'turnos', 'series'
      ];

      const allData = {};
      const loadPromises = dropdownTypes.map(async (type) => {
        try {
          const result = await getDropdownData(type);
          allData[type] = result.success ? result.data : [];
        } catch (error) {
          LoggerService.logEvent('warn', `[DropdownService] Failed to load ${type}`, {
            error: error.message
          });
          allData[type] = [];
        }
      });

      await Promise.all(loadPromises);

      const responseTime = Date.now() - startTime;
      LoggerService.logEvent('info', '[DropdownService] All dropdown data loaded', {
        responseTime: responseTime + 'ms',
        dropdownCount: Object.keys(allData).length
      });

      return {
        success: true,
        data: allData,
        responseTime: responseTime
      };

    } catch (error) {
      const responseTime = Date.now() - startTime;
      LoggerService.logEvent('error', '[DropdownService] Failed to load all dropdown data', {
        error: error.message,
        stack: error.stack,
        responseTime: responseTime + 'ms'
      });

      return {
        success: false,
        message: 'Erro ao carregar todos os dropdowns: ' + error.message,
        data: {}
      };
    }
  }

  /**
   * Obter rotas por escola (funcionalidade específica)
   */
  async function getRotasByEscola(nomeEscola) {
    try {
      if (!nomeEscola) {
        return {
          success: false,
          message: 'Nome da escola é obrigatório',
          data: []
        };
      }

      const cacheKey = `rotas_by_escola_${nomeEscola}`;
      const cached = CacheManager.get(cacheKey);
      if (cached) {
        return {
          success: true,
          data: cached,
          fromCache: true
        };
      }

      // Carregar todas as rotas e filtrar por escola
      const rotasResult = await getDropdownData('rotas');
      if (!rotasResult.success) {
        throw new Error(rotasResult.message);
      }

      const rotasFiltradas = rotasResult.data.filter(rota => 
        rota.metadata && rota.metadata.escola === nomeEscola
      );

      // Cache por 5 minutos
      CacheManager.set(cacheKey, rotasFiltradas, DROPDOWN_CONFIG.CACHE_DURATION.DYNAMIC);

      LoggerService.logEvent('info', '[DropdownService] Routes filtered by school', {
        escola: nomeEscola,
        routeCount: rotasFiltradas.length
      });

      return {
        success: true,
        data: rotasFiltradas,
        fromCache: false
      };

    } catch (error) {
      LoggerService.logEvent('error', '[DropdownService] Failed to get routes by school', {
        escola: nomeEscola,
        error: error.message
      });

      return {
        success: false,
        message: `Erro ao buscar rotas da escola '${nomeEscola}': ${error.message}`,
        data: []
      };
    }
  }

  /**
   * Funções auxiliares
   */
  function determineLoadStrategy(dropdownType, options) {
    // Usar lazy loading para tipos com muitos dados
    const lazyTypes = ['alunos', 'rotas'];
    
    if (lazyTypes.includes(dropdownType) && !options.loadAll) {
      return 'lazy';
    }
    
    return 'full';
  }

  function applyFilters(data, filters) {
    return data.filter(item => {
      return Object.entries(filters).every(([key, value]) => {
        if (item.metadata && item.metadata[key] !== undefined) {
          return item.metadata[key] === value;
        }
        return item[key] === value;
      });
    });
  }

  function applySorting(data, sort) {
    const { field = 'text', direction = 'asc' } = sort;
    
    return data.sort((a, b) => {
      const aVal = a[field] || '';
      const bVal = b[field] || '';
      
      if (direction === 'desc') {
        return bVal.localeCompare(aVal);
      }
      return aVal.localeCompare(bVal);
    });
  }

  function applySearch(data, searchTerm) {
    const term = searchTerm.toLowerCase();
    
    return data.filter(item => {
      return item.text.toLowerCase().includes(term) ||
             item.value.toString().toLowerCase().includes(term);
    });
  }

  function getCacheDuration(dropdownType) {
    // Durações específicas por tipo
    const durations = {
      'status': DROPDOWN_CONFIG.CACHE_DURATION.STATIC,
      'turnos': DROPDOWN_CONFIG.CACHE_DURATION.STATIC,
      'series': DROPDOWN_CONFIG.CACHE_DURATION.STATIC,
      'escolas': DROPDOWN_CONFIG.CACHE_DURATION.STATIC,
      'alunos': DROPDOWN_CONFIG.CACHE_DURATION.FREQUENT,
      'rotas': DROPDOWN_CONFIG.CACHE_DURATION.DYNAMIC,
      'monitores': DROPDOWN_CONFIG.CACHE_DURATION.DYNAMIC,
      'secretarios': DROPDOWN_CONFIG.CACHE_DURATION.DYNAMIC,
      'onibus': DROPDOWN_CONFIG.CACHE_DURATION.DYNAMIC
    };
    
    return durations[dropdownType] || DROPDOWN_CONFIG.CACHE_DURATION.DYNAMIC;
  }

  function updatePopularityStats(dropdownType) {
    const count = serviceStats.popularDropdowns.get(dropdownType) || 0;
    serviceStats.popularDropdowns.set(dropdownType, count + 1);
  }

  async function prefetchPopularDropdowns() {
    try {
      LoggerService.logEvent('info', '[DropdownService] Prefetching popular dropdowns');
      
      const popularTypes = ['escolas', 'status', 'turnos', 'series'];
      
      const prefetchPromises = popularTypes.map(async (type) => {
        try {
          await getDropdownData(type);
        } catch (error) {
          LoggerService.logEvent('warn', `[DropdownService] Prefetch failed for ${type}`, {
            error: error.message
          });
        }
      });

      await Promise.all(prefetchPromises);
      LoggerService.logEvent('info', '[DropdownService] Prefetch completed');

    } catch (error) {
      LoggerService.logEvent('error', '[DropdownService] Prefetch failed', {
        error: error.message
      });
    }
  }

  /**
   * Invalidar cache quando dados são atualizados
   */
  function invalidateCache(entityType) {
    try {
      // Invalidar cache direto
      CacheManager.clear(`dropdown_${entityType}`);
      
      // Invalidar dependentes
      DependencyManager.invalidateDependents(entityType);
      
      LoggerService.logEvent('info', '[DropdownService] Cache invalidated', {
        entityType: entityType
      });

    } catch (error) {
      LoggerService.logEvent('error', '[DropdownService] Cache invalidation failed', {
        entityType: entityType,
        error: error.message
      });
    }
  }

  /**
   * Obter estatísticas do serviço
   */
  function getServiceStats() {
    return {
      ...serviceStats,
      cache: CacheManager.getStats(),
      popularDropdowns: [...serviceStats.popularDropdowns.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
    };
  }

  // Interface pública
  return {
    initialize,
    getDropdownData,
    getAllDropdownData,
    getRotasByEscola,
    
    // Utilitários
    invalidateCache,
    clearCache: () => CacheManager.clear(),
    getStats: getServiceStats,
    
    // Compatibilidade com DropdownService original
    loadDropdownData: getDropdownData,
    refreshDropdowns: () => CacheManager.clear()
  };
})();

// Alias para compatibilidade
var DropdownService = EnhancedDropdownService;

