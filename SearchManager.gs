/**
 * @file SearchManager_enhanced.gs
 * @description Gerenciador de busca aprimorado para o SIG-TE
 * Versão otimizada com busca semântica, indexação e performance melhorada
 * @version 2.0.0
 */

var EnhancedSearchManager = (function() {
  'use strict';

  // Configurações avançadas
  const SEARCH_CONFIG = {
    CACHE_DURATION: 5 * 60 * 1000, // 5 minutos
    MAX_RESULTS: 100,
    MIN_QUERY_LENGTH: 2,
    FUZZY_THRESHOLD: 0.6,
    SEMANTIC_THRESHOLD: 0.7,
    INDEX_REFRESH_INTERVAL: 10 * 60 * 1000 // 10 minutos
  };

  // Cache e índices
  const searchCache = new Map();
  const searchIndex = new Map();
  const semanticIndex = new Map();
  let lastIndexUpdate = 0;

  // Estatísticas de busca
  const searchStats = {
    totalSearches: 0,
    cacheHits: 0,
    avgResponseTime: 0,
    popularQueries: new Map()
  };

  /**
   * Search Index Manager - Gerenciamento de índices de busca
   */
  const IndexManager = {
    buildIndex(entities) {
      try {
        LoggerService.logEvent('info', '[SearchManager] Building search index');
        
        searchIndex.clear();
        semanticIndex.clear();

        entities.forEach(entityType => {
          try {
            const data = this.getEntityData(entityType);
            if (data && data.length > 0) {
              this.indexEntity(entityType, data);
            }
          } catch (error) {
            LoggerService.logEvent('warn', `[SearchManager] Failed to index ${entityType}`, {
              error: error.message
            });
          }
        });

        lastIndexUpdate = Date.now();
        LoggerService.logEvent('info', '[SearchManager] Search index built successfully');

      } catch (error) {
        LoggerService.logEvent('error', '[SearchManager] Failed to build search index', {
          error: error.message,
          stack: error.stack
        });
      }
    },

    indexEntity(entityType, data) {
      const entityIndex = {
        records: [],
        fields: this.getSearchFields(entityType),
        keywords: new Set(),
        ngrams: new Map()
      };

      data.forEach((record, index) => {
        const indexedRecord = {
          id: index,
          entity: entityType,
          record: record,
          searchText: this.buildSearchText(record, entityIndex.fields),
          keywords: this.extractKeywords(record, entityIndex.fields),
          score: 0
        };

        // Adicionar n-gramas para busca fuzzy
        this.addNgrams(indexedRecord.searchText, entityIndex.ngrams);
        
        // Adicionar palavras-chave
        indexedRecord.keywords.forEach(keyword => {
          entityIndex.keywords.add(keyword.toLowerCase());
        });

        entityIndex.records.push(indexedRecord);
      });

      searchIndex.set(entityType, entityIndex);
    },

    buildSearchText(record, fields) {
      return fields
        .map(field => String(record[field] || ''))
        .join(' ')
        .toLowerCase()
        .trim();
    },

    extractKeywords(record, fields) {
      const keywords = [];
      fields.forEach(field => {
        const value = String(record[field] || '');
        if (value) {
          // Dividir por espaços e caracteres especiais
          const words = value.split(/[\s\-_.,;:!?()[\]{}]+/)
            .filter(word => word.length >= 2)
            .map(word => word.toLowerCase());
          keywords.push(...words);
        }
      });
      return [...new Set(keywords)]; // Remover duplicatas
    },

    addNgrams(text, ngramMap) {
      const n = 3; // Trigramas
      for (let i = 0; i <= text.length - n; i++) {
        const ngram = text.substring(i, i + n);
        if (!ngramMap.has(ngram)) {
          ngramMap.set(ngram, []);
        }
        ngramMap.get(ngram).push(i);
      }
    },

    getSearchFields(entityType) {
      const fieldMap = {
        'alunos': ['Nome_Completo', 'RA_Aluno', 'Nome_Escola', 'ID_Rota', 'Nome_Responsavel'],
        'rotas': ['ID_Rota', 'Nome_Rota', 'Nome_Escola', 'Descricao'],
        'monitores': ['Nome_Completo', 'ID_Monitor', 'Telefone_Monitor', 'Email'],
        'secretarios': ['Nome_Completo', 'ID_Secretario', 'Nome_Escola_Atribuida', 'Email'],
        'onibus': ['ID_Onibus', 'Placa', 'Modelo', 'Marca'],
        'eventos': ['Titulo', 'Descricao', 'Local', 'Responsavel'],
        'incidentes': ['Titulo', 'Descricao', 'Local', 'Gravidade']
      };
      return fieldMap[entityType] || Object.keys(searchIndex.get(entityType)?.records[0]?.record || {});
    },

    getEntityData(entityType) {
      try {
        if (typeof DataService !== 'undefined' && DataService.getEntityData) {
          const result = DataService.getEntityData(entityType);
          return result.success ? result.data : [];
        }
        return [];
      } catch (error) {
        LoggerService.logEvent('warn', `[SearchManager] Failed to get data for ${entityType}`, {
          error: error.message
        });
        return [];
      }
    },

    shouldRefreshIndex() {
      return Date.now() - lastIndexUpdate > CONFIG.INDEX_REFRESH_INTERVAL;
    }
  };

  /**
   * Semantic Search Engine - Motor de busca semântica
   */
  const SemanticEngine = {
    findSimilar(query, records, threshold = CONFIG.SEMANTIC_THRESHOLD) {
      const queryWords = this.tokenize(query);
      const results = [];

      records.forEach(record => {
        const similarity = this.calculateSimilarity(queryWords, record.keywords);
        if (similarity >= threshold) {
          results.push({
            ...record,
            semanticScore: similarity,
            matchType: 'semantic'
          });
        }
      });

      return results.sort((a, b) => b.semanticScore - a.semanticScore);
    },

    calculateSimilarity(queryWords, recordKeywords) {
      if (queryWords.length === 0 || recordKeywords.length === 0) return 0;

      const intersection = queryWords.filter(word => 
        recordKeywords.some(keyword => this.wordsAreSimilar(word, keyword))
      );

      const union = [...new Set([...queryWords, ...recordKeywords])];
      
      // Jaccard similarity com boost para matches exatos
      const jaccardSimilarity = intersection.length / union.length;
      const exactMatches = queryWords.filter(word => recordKeywords.includes(word)).length;
      const exactBoost = exactMatches / queryWords.length * 0.3;

      return Math.min(1, jaccardSimilarity + exactBoost);
    },

    wordsAreSimilar(word1, word2) {
      if (word1 === word2) return true;
      if (Math.abs(word1.length - word2.length) > 2) return false;
      
      return this.levenshteinDistance(word1, word2) <= 2;
    },

    levenshteinDistance(str1, str2) {
      const matrix = Array(str2.length + 1).fill(null).map(() => Array(str1.length + 1).fill(null));
      
      for (let i = 0; i <= str1.length; i++) matrix[0][i] = i;
      for (let j = 0; j <= str2.length; j++) matrix[j][0] = j;
      
      for (let j = 1; j <= str2.length; j++) {
        for (let i = 1; i <= str1.length; i++) {
          const cost = str1[i - 1] === str2[j - 1] ? 0 : 1;
          matrix[j][i] = Math.min(
            matrix[j][i - 1] + 1,
            matrix[j - 1][i] + 1,
            matrix[j - 1][i - 1] + cost
          );
        }
      }
      
      return matrix[str2.length][str1.length];
    },

    tokenize(text) {
      return text.toLowerCase()
        .split(/[\s\-_.,;:!?()[\]{}]+/)
        .filter(word => word.length >= 2)
        .map(word => word.trim());
    }
  };

  /**
   * Fuzzy Search Engine - Motor de busca fuzzy
   */
  const FuzzyEngine = {
    search(query, records, threshold = SEARCH_CONFIG.FUZZY_THRESHOLD) {
      const results = [];
      const queryLower = query.toLowerCase();

      records.forEach(record => {
        const fuzzyScore = this.calculateFuzzyScore(queryLower, record.searchText);
        if (fuzzyScore >= threshold) {
          results.push({
            ...record,
            fuzzyScore: fuzzyScore,
            matchType: 'fuzzy'
          });
        }
      });

      return results.sort((a, b) => b.fuzzyScore - a.fuzzyScore);
    },

    calculateFuzzyScore(query, text) {
      // Busca por subsequência comum mais longa
      const lcs = this.longestCommonSubsequence(query, text);
      const lcsScore = lcs.length / Math.max(query.length, text.length);

      // Busca por n-gramas comuns
      const ngramScore = this.ngramSimilarity(query, text);

      // Busca por palavras parciais
      const partialScore = this.partialWordMatch(query, text);

      // Combinar scores com pesos
      return (lcsScore * 0.4) + (ngramScore * 0.3) + (partialScore * 0.3);
    },

    longestCommonSubsequence(str1, str2) {
      const m = str1.length;
      const n = str2.length;
      const dp = Array(m + 1).fill(null).map(() => Array(n + 1).fill(0));

      for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
          if (str1[i - 1] === str2[j - 1]) {
            dp[i][j] = dp[i - 1][j - 1] + 1;
          } else {
            dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
          }
        }
      }

      // Reconstruir a subsequência
      let lcs = '';
      let i = m, j = n;
      while (i > 0 && j > 0) {
        if (str1[i - 1] === str2[j - 1]) {
          lcs = str1[i - 1] + lcs;
          i--;
          j--;
        } else if (dp[i - 1][j] > dp[i][j - 1]) {
          i--;
        } else {
          j--;
        }
      }

      return lcs;
    },

    ngramSimilarity(str1, str2, n = 3) {
      const ngrams1 = this.getNgrams(str1, n);
      const ngrams2 = this.getNgrams(str2, n);
      
      const intersection = ngrams1.filter(ngram => ngrams2.includes(ngram));
      const union = [...new Set([...ngrams1, ...ngrams2])];
      
      return union.length > 0 ? intersection.length / union.length : 0;
    },

    getNgrams(str, n) {
      const ngrams = [];
      for (let i = 0; i <= str.length - n; i++) {
        ngrams.push(str.substring(i, i + n));
      }
      return ngrams;
    },

    partialWordMatch(query, text) {
      const queryWords = query.split(/\s+/);
      const textWords = text.split(/\s+/);
      
      let matches = 0;
      queryWords.forEach(queryWord => {
        const hasPartialMatch = textWords.some(textWord => 
          textWord.includes(queryWord) || queryWord.includes(textWord)
        );
        if (hasPartialMatch) matches++;
      });
      
      return queryWords.length > 0 ? matches / queryWords.length : 0;
    }
  };

  /**
   * Inicialização do SearchManager
   */
  function initialize() {
    try {
      LoggerService.logEvent('info', '[SearchManager] Initializing Enhanced Search Manager v2.0.0');

      // Limpar caches
      searchCache.clear();
      
      // Construir índice inicial
      const entities = ['alunos', 'rotas', 'monitores', 'secretarios', 'onibus', 'eventos', 'incidentes'];
      IndexManager.buildIndex(entities);

      LoggerService.logEvent('info', '[SearchManager] Enhanced Search Manager initialized successfully');
      
      return {
        success: true,
        message: 'Enhanced Search Manager v2.0.0 initialized',
        indexedEntities: entities.length
      };

    } catch (error) {
      LoggerService.logEvent('error', '[SearchManager] Initialization failed', {
        error: error.message,
        stack: error.stack
      });
      
      return {
        success: false,
        message: 'Search Manager initialization failed: ' + error.message
      };
    }
  }

  /**
   * Busca universal aprimorada
   */
  function universalSearch(query, options = {}) {
    const startTime = Date.now();
    
    try {
      // Validar entrada
      if (!query || typeof query !== 'string' || query.trim().length < SEARCH_CONFIG.MIN_QUERY_LENGTH) {
        return {
          success: false,
          message: `Query deve ter pelo menos ${SEARCH_CONFIG.MIN_QUERY_LENGTH} caracteres`,
          data: { totalResults: 0, matches: [] }
        };
      }

      const normalizedQuery = query.trim().toLowerCase();
      
      // Verificar cache
      const cacheKey = `search_${normalizedQuery}_${JSON.stringify(options)}`;
      const cached = searchCache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < SEARCH_CONFIG.CACHE_DURATION) {
        searchStats.cacheHits++;
        return {
          success: true,
          data: cached.data,
          fromCache: true,
          responseTime: Date.now() - startTime
        };
      }

      // Atualizar índice se necessário
      if (IndexManager.shouldRefreshIndex()) {
        const entities = ['alunos', 'rotas', 'monitores', 'secretarios', 'onibus', 'eventos', 'incidentes'];
        IndexManager.buildIndex(entities);
      }

      // Executar busca multi-modal
      const results = performMultiModalSearch(normalizedQuery, options);

      // Processar e ranquear resultados
      const processedResults = processSearchResults(results, normalizedQuery, options);

      // Cache do resultado
      searchCache.set(cacheKey, {
        data: processedResults,
        timestamp: Date.now()
      });

      // Atualizar estatísticas
      updateSearchStats(normalizedQuery, Date.now() - startTime);

      const responseTime = Date.now() - startTime;
      LoggerService.logEvent('info', '[SearchManager] Universal search completed', {
        query: query,
        totalResults: processedResults.totalResults,
        responseTime: responseTime + 'ms',
        fromCache: false
      });

      return {
        success: true,
        data: processedResults,
        fromCache: false,
        responseTime: responseTime
      };

    } catch (error) {
      const responseTime = Date.now() - startTime;
      LoggerService.logEvent('error', '[SearchManager] Universal search failed', {
        query: query,
        error: error.message,
        stack: error.stack,
        responseTime: responseTime + 'ms'
      });

      return {
        success: false,
        message: 'Erro na busca universal: ' + error.message,
        data: { totalResults: 0, matches: [] },
        responseTime: responseTime
      };
    }
  }

  /**
   * Busca multi-modal (exata, fuzzy, semântica)
   */
  function performMultiModalSearch(query, options) {
    const allResults = [];
    const searchModes = options.modes || ['exact', 'fuzzy', 'semantic'];

    for (const [entityType, entityIndex] of searchIndex) {
      if (options.entities && !options.entities.includes(entityType)) {
        continue; // Pular entidades não solicitadas
      }

      const entityResults = [];

      // Busca exata
      if (searchModes.includes('exact')) {
        const exactResults = performExactSearch(query, entityIndex.records);
        entityResults.push(...exactResults.map(r => ({ ...r, searchMode: 'exact' })));
      }

      // Busca fuzzy
      if (searchModes.includes('fuzzy')) {
        const fuzzyResults = FuzzyEngine.search(query, entityIndex.records);
        entityResults.push(...fuzzyResults.map(r => ({ ...r, searchMode: 'fuzzy' })));
      }

      // Busca semântica
      if (searchModes.includes('semantic')) {
        const semanticResults = SemanticEngine.findSimilar(query, entityIndex.records);
        entityResults.push(...semanticResults.map(r => ({ ...r, searchMode: 'semantic' })));
      }

      allResults.push(...entityResults);
    }

    return allResults;
  }

  /**
   * Busca exata
   */
  function performExactSearch(query, records) {
    const results = [];
    const queryLower = query.toLowerCase();

    records.forEach(record => {
      const searchText = record.searchText;
      let score = 0;
      let matches = [];

      // Busca por match exato
      if (searchText.includes(queryLower)) {
        score += 10;
        matches.push({
          type: 'exact',
          text: queryLower,
          context: this.getMatchContext(searchText, queryLower)
        });
      }

      // Busca por palavras individuais
      const queryWords = queryLower.split(/\s+/);
      queryWords.forEach(word => {
        if (searchText.includes(word)) {
          score += 5;
          matches.push({
            type: 'word',
            text: word,
            context: this.getMatchContext(searchText, word)
          });
        }
      });

      if (score > 0) {
        results.push({
          ...record,
          exactScore: score,
          matches: matches,
          matchType: 'exact'
        });
      }
    });

    return results.sort((a, b) => b.exactScore - a.exactScore);
  }

  /**
   * Processar e ranquear resultados finais
   */
  function processSearchResults(results, query, options) {
    // Remover duplicatas
    const uniqueResults = removeDuplicates(results);

    // Calcular score final
    const scoredResults = uniqueResults.map(result => {
      const finalScore = calculateFinalScore(result, query);
      return {
        ...result,
        finalScore: finalScore,
        highlighted: highlightMatches(result, query)
      };
    });

    // Ordenar por score final
    scoredResults.sort((a, b) => b.finalScore - a.finalScore);

    // Aplicar limite de resultados
    const maxResults = options.maxResults || SEARCH_CONFIG.SEARCH_WEIGHTS;
    const limitedResults = scoredResults.slice(0, maxResults);

    // Agrupar por entidade
    const groupedResults = groupResultsByEntity(limitedResults);

    return {
      totalResults: limitedResults.length,
      matches: limitedResults,
      groupedByEntity: groupedResults,
      query: query,
      searchModes: options.modes || ['exact', 'fuzzy', 'semantic'],
      stats: {
        exactMatches: limitedResults.filter(r => r.searchMode === 'exact').length,
        fuzzyMatches: limitedResults.filter(r => r.searchMode === 'fuzzy').length,
        semanticMatches: limitedResults.filter(r => r.searchMode === 'semantic').length
      }
    };
  }

  /**
   * Calcular score final combinando diferentes tipos de busca
   */
  function calculateFinalScore(result, query) {
    let score = 0;

    // Score base por tipo de busca
    switch (result.searchMode) {
      case 'exact':
        score = (result.exactScore || 0) * 1.0;
        break;
      case 'fuzzy':
        score = (result.fuzzyScore || 0) * 0.8;
        break;
      case 'semantic':
        score = (result.semanticScore || 0) * 0.6;
        break;
    }

    // Boost para matches em campos importantes
    const importantFields = ['Nome_Completo', 'ID_Rota', 'RA_Aluno', 'ID_Monitor'];
    if (result.matches) {
      result.matches.forEach(match => {
        if (importantFields.some(field => result.record[field] && 
            String(result.record[field]).toLowerCase().includes(match.text))) {
          score *= 1.2;
        }
      });
    }

    // Penalidade para resultados muito antigos (se houver timestamp)
    if (result.record.Data_Criacao || result.record.Timestamp) {
      const recordDate = new Date(result.record.Data_Criacao || result.record.Timestamp);
      const daysSinceCreation = (Date.now() - recordDate.getTime()) / (1000 * 60 * 60 * 24);
      if (daysSinceCreation > 365) {
        score *= 0.9; // Reduzir score para registros muito antigos
      }
    }

    return Math.round(score * 100) / 100; // Arredondar para 2 casas decimais
  }

  /**
   * Remover resultados duplicados
   */
  function removeDuplicates(results) {
    const seen = new Set();
    return results.filter(result => {
      const key = `${result.entity}_${result.id}`;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
  }

  /**
   * Destacar matches no texto
   */
  function highlightMatches(result, query) {
    const highlighted = { ...result.record };
    const queryWords = query.toLowerCase().split(/\s+/);

    Object.keys(highlighted).forEach(field => {
      if (typeof highlighted[field] === 'string') {
        let text = highlighted[field];
        queryWords.forEach(word => {
          const regex = new RegExp(`(${word})`, 'gi');
          text = text.replace(regex, '<mark>$1</mark>');
        });
        highlighted[field] = text;
      }
    });

    return highlighted;
  }

  /**
   * Agrupar resultados por entidade
   */
  function groupResultsByEntity(results) {
    const grouped = {};
    results.forEach(result => {
      if (!grouped[result.entity]) {
        grouped[result.entity] = [];
      }
      grouped[result.entity].push(result);
    });
    return grouped;
  }

  /**
   * Obter contexto do match
   */
  function getMatchContext(text, match, contextLength = 50) {
    const index = text.indexOf(match);
    if (index === -1) return '';

    const start = Math.max(0, index - contextLength);
    const end = Math.min(text.length, index + match.length + contextLength);
    
    let context = text.substring(start, end);
    if (start > 0) context = '...' + context;
    if (end < text.length) context = context + '...';
    
    return context;
  }

  /**
   * Atualizar estatísticas de busca
   */
  function updateSearchStats(query, responseTime) {
    searchStats.totalSearches++;
    searchStats.avgResponseTime = (searchStats.avgResponseTime + responseTime) / 2;
    
    // Rastrear queries populares
    const count = searchStats.popularQueries.get(query) || 0;
    searchStats.popularQueries.set(query, count + 1);
    
    // Manter apenas as top 100 queries
    if (searchStats.popularQueries.size > 100) {
      const sorted = [...searchStats.popularQueries.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 100);
      searchStats.popularQueries.clear();
      sorted.forEach(([query, count]) => {
        searchStats.popularQueries.set(query, count);
      });
    }
  }

  /**
   * Busca inteligente com IA (placeholder para integração futura)
   */
  function intelligentSearch(query) {
    try {
      // Por enquanto, usar busca universal com configurações otimizadas
      const result = universalSearch(query, {
        modes: ['exact', 'semantic', 'fuzzy'],
        maxResults: 20
      });

      if (result.success) {
        return {
          success: true,
          data: {
            answer: `Encontrei ${result.data.totalResults} resultado(s) para "${query}".`,
            results: result.data.matches.slice(0, 5), // Top 5 resultados
            confidence: result.data.totalResults > 0 ? 0.8 : 0.2,
            suggestions: generateSearchSuggestions(query, result.data.matches)
          }
        };
      }

      return {
        success: false,
        data: {
          answer: `Não foi possível processar a busca para "${query}".`,
          confidence: 0,
          suggestions: []
        }
      };

    } catch (error) {
      LoggerService.logEvent('error', '[SearchManager] Intelligent search failed', {
        query: query,
        error: error.message
      });

      return {
        success: false,
        data: {
          answer: 'Erro na busca inteligente.',
          confidence: 0,
          suggestions: []
        }
      };
    }
  }

  /**
   * Gerar sugestões de busca
   */
  function generateSearchSuggestions(query, results) {
    const suggestions = [];
    
    // Sugestões baseadas em resultados encontrados
    if (results.length > 0) {
      const entities = [...new Set(results.map(r => r.entity))];
      entities.forEach(entity => {
        suggestions.push(`Buscar apenas em ${entity}`);
      });
    }

    // Sugestões baseadas em queries populares
    const popularQueries = [...searchStats.popularQueries.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([q]) => q);
    
    popularQueries.forEach(popularQuery => {
      if (popularQuery !== query && popularQuery.includes(query.split(' ')[0])) {
        suggestions.push(popularQuery);
      }
    });

    return suggestions.slice(0, 5); // Máximo 5 sugestões
  }

  /**
   * Obter estatísticas do sistema de busca
   */
  function getSearchStats() {
    return {
      ...searchStats,
      indexStats: {
        entitiesIndexed: searchIndex.size,
        totalRecords: Array.from(searchIndex.values())
          .reduce((sum, index) => sum + index.records.length, 0),
        lastIndexUpdate: new Date(lastIndexUpdate).toISOString()
      },
      cacheStats: {
        size: searchCache.size,
        hitRate: searchStats.totalSearches > 0 ? 
          (searchStats.cacheHits / searchStats.totalSearches) * 100 : 0
      }
    };
  }

  // Interface pública
  return {
    initialize,
    universalSearch,
    intelligentSearch,
    getSearchStats,
    
    // Utilitários
    clearCache: () => searchCache.clear(),
    refreshIndex: () => {
      const entities = ['alunos', 'rotas', 'monitores', 'secretarios', 'onibus', 'eventos', 'incidentes'];
      IndexManager.buildIndex(entities);
    },
    
    // Compatibilidade com SearchManager original
    searchInEntity: (entity, searchTerm, options) => {
      return universalSearch(searchTerm, { ...options, entities: [entity] });
    }
  };
})();

// Alias para compatibilidade
var SearchManager = EnhancedSearchManager;

