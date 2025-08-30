/**
 * @file IntelligentSearchService.gs
 * @description Serviço de pesquisa inteligente com cache e formatação HTML
 * @version 1.0.0
 */

/**
 * Serviço de Pesquisa Inteligente
 */
var IntelligentSearchService = {
  
  // Configurações do cache
  cacheConfig: {
    defaultDuration: 300, // 5 minutos em segundos
    searchPrefix: 'search_',
    maxResults: 100
  },
  
  /**
   * Renderizar resultados de busca em HTML
   * @param {Array} results - Array de resultados
   * @param {string} searchType - Tipo de busca (alunos, rotas, etc.)
   * @returns {string} HTML formatado
   */
  renderSearchResults: function(results, searchType = 'geral') {
    try {
      if (!results || results.length === 0) {
        return this.renderEmptyResults(searchType);
      }
      
      LoggerService.safeLog("info",`🔍 Renderizando ${results.length} resultados de busca...`);
      
      var html = `
        <div class="search-results-container">
          <div class="search-header">
            <h5><i class="fas fa-search"></i> Resultados da Busca</h5>
            <span class="badge badge-primary">${results.length} resultado(s)</span>
          </div>
          <div class="search-list">
      `;
      
      results.forEach((result, index) => {
        html += this.renderSingleResult(result, index, searchType);
      });
      
      html += `
          </div>
          <div class="search-footer">
            <small class="text-muted">
              <i class="fas fa-clock"></i> Resultados atualizados em ${new Date().toLocaleString('pt-BR')}
            </small>
          </div>
        </div>
      `;
      
      return html;
      
    } catch (error) {
      LoggerService.safeLog("error",'❌ Erro ao renderizar resultados:', error);
      return this.renderErrorResults(error.message);
    }
  },
  
  /**
   * Renderizar um único resultado
   * @param {Object} result - Objeto do resultado
   * @param {number} index - Índice do resultado
   * @param {string} searchType - Tipo de busca
   * @returns {string} HTML do resultado
   */
  renderSingleResult: function(result, index, searchType) {
    try {
      var resultId = `result-${index}`;
      var html = '';
      
      if (searchType === 'alunos' || result.Nome_Compvaro) {
        html = this.renderAlunoResult(result, resultId);
      } else if (searchType === 'rotas' || result.ID_Rota) {
        html = this.renderRotaResult(result, resultId);
      } else if (searchType === 'monitores' || result.ID_Monitor) {
        html = this.renderMonitorResult(result, resultId);
      } else {
        html = this.renderGenericResult(result, resultId);
      }
      
      return html;
      
    } catch (error) {
      LoggerService.safeLog("error",`❌ Erro ao renderizar resultado individual:
`, error);
      return `<div class="alert alert-warning">Erro ao exibir resultado</div>`;
    }
  },
  
  /**
   * Renderizar resultado de aluno
   * @param {Object} aluno - Dados do aluno
   * @param {string} resultId - ID do elemento
   * @returns {string} HTML do aluno
   */
  renderAlunoResult: function(aluno, resultId) {
    var status = (aluno.Status_Frequencia || aluno.Status || 'N/A').toUpperCase();
    var statusClass = status === 'ATIVO' ? 'success' : status === 'INATIVO' ? 'danger' : 'secondary';
    var statusIcon = status === 'ATIVO' ? 'check-circle' : status === 'INATIVO' ? 'times-circle' : 'question-circle';
    
    return `
      <div class="search-result-item" id="${resultId}">
        <div class="result-header">
          <h6 class="result-title">
            <i class="fas fa-user"></i>
            ${aluno.Nome_Compvaro || 'Nome não informado'}
          </h6>
          <span class="badge badge-${statusClass}">
            <i class="fas fa-${statusIcon}"></i> ${status}
          </span>
        </div>
        <div class="result-body">
          <div class="row">
            <div class="col-md-4">
              <strong>RA:</strong> ${aluno.RA || 'N/A'}
            </div>
            <div class="col-md-4">
              <strong>Rota:</strong> ${aluno.ID_Rota || 'Não atribuída'}
            </div>
            <div class="col-md-4">
              <strong>Escola:</strong> ${aluno.Nome_Escola || 'N/A'}
            </div>
          </div>
          <div class="row mt-2">
            <div class="col-md-6">
              <strong>Contato:</strong> ${aluno.Celular_Responsavel || 'Não informado'}
            </div>
            <div class="col-md-6">
              <strong>Necessita Acompanhante:</strong> ${aluno.Necessita_Acompanhante || 'Não'}
            </div>
          </div>
        </div>
        <div class="result-actions">
          <button class="btn btn-sm btn-outline-primary" onclick="viewDetails('aluno', '${aluno.ID_Aluno || aluno.RA}')">
            <i class="fas fa-eye"></i> Ver Detalhes
          </button>
          <button class="btn btn-sm btn-outline-success" onclick="editRecord('aluno', '${aluno.ID_Aluno || aluno.RA}')">
            <i class="fas fa-edit"></i> Editar
          </button>
        </div>
      </div>
    `;
  },
  
  /**
   * Renderizar resultado de rota
   * @param {Object} rota - Dados da rota
   * @param {string} resultId - ID do elemento
   * @returns {string} HTML da rota
   */
  renderRotaResult: function(rota, resultId) {
    var status = (rota.Status || 'ATIVA').toUpperCase();
    var statusClass = status === 'ATIVA' ? 'success' : 'danger';
    
    return `
      <div class="search-result-item" id="${resultId}">
        <div class="result-header">
          <h6 class="result-title">
            <i class="fas fa-route"></i>
            Rota ${rota.ID_Rota || 'N/A'}
          </h6>
          <span class="badge badge-${statusClass}">${status}</span>
        </div>
        <div class="result-body">
          <div class="row">
            <div class="col-md-6">
              <strong>Escola:</strong> ${rota.Nome_Escola || 'N/A'}
            </div>
            <div class="col-md-3">
              <strong>Turno:</strong> ${rota.Turno || 'N/A'}
            </div>
            <div class="col-md-3">
              <strong>Vagas:</strong> ${rota.Vagas_Totais_no_Veiculo || 'N/A'}
            </div>
          </div>
          <div class="row mt-2">
            <div class="col-md-6">
              <strong>Monitor:</strong> ${rota.Celular_Monitor || 'Não atribuído'}
            </div>
            <div class="col-md-6">
              <strong>Veículo:</strong> ${rota.ID_Onibus || 'Não atribuído'}
            </div>
          </div>
        </div>
        <div class="result-actions">
          <button class="btn btn-sm btn-outline-primary" onclick="viewRoute('${rota.ID_Rota}')">
            <i class="fas fa-map"></i> Ver Rota
          </button>
          <button class="btn btn-sm btn-outline-success" onclick="editRecord('rota', '${rota.ID_Rota}')">
            <i class="fas fa-edit"></i> Editar
          </button>
        </div>
      </div>
    `;
  },
  
  /**
   * Renderizar resultado de monitor
   * @param {Object} monitor - Dados do monitor
   * @param {string} resultId - ID do elemento
   * @returns {string} HTML do monitor
   */
  renderMonitorResult: function(monitor, resultId) {
    var status = (monitor.Status || 'ATIVO').toUpperCase();
    var statusClass = status === 'ATIVO' ? 'success' : 'danger';
    
    return `
      <div class="search-result-item" id="${resultId}">
        <div class="result-header">
          <h6 class="result-title">
            <i class="fas fa-user-tie"></i>
            ${monitor.Nome_Compvaro || 'Nome não informado'}
          </h6>
          <span class="badge badge-${statusClass}">${status}</span>
        </div>
        <div class="result-body">
          <div class="row">
            <div class="col-md-4">
              <strong>ID:</strong> ${monitor.ID_Monitor || 'N/A'}
            </div>
            <div class="col-md-4">
              <strong>Celular:</strong> ${monitor.Celular_Monitor || 'N/A'}
            </div>
            <div class="col-md-4">
              <strong>Rota:</strong> ${monitor.ID_Rota || monitor.Rota_Atribuida || 'Não atribuída'}
            </div>
          </div>
        </div>
        <div class="result-actions">
          <button class="btn btn-sm btn-outline-primary" onclick="viewDetails('monitor', '${monitor.ID_Monitor}')">
            <i class="fas fa-eye"></i> Ver Detalhes
          </button>
          <button class="btn btn-sm btn-outline-success" onclick="editRecord('monitor', '${monitor.ID_Monitor}')">
            <i class="fas fa-edit"></i> Editar
          </button>
        </div>
      </div>
    `;
  },
  
  /**
   * Renderizar resultado genérico
   * @param {Object} result - Dados do resultado
   * @param {string} resultId - ID do elemento
   * @returns {string} HTML genérico
   */
  renderGenericResult: function(result, resultId) {
    var keys = Object.keys(result);
    var fieldsHtml = '';
    
    keys.slice(0, 6).forEach(key => {
      if (result[key]) {
        fieldsHtml += `
          <div class="col-md-6 mb-1">
            <strong>${key}:</strong> ${result[key]}
          </div>
        `;
      }
    });
    
    return `
      <div class="search-result-item" id="${resultId}">
        <div class="result-header">
          <h6 class="result-title">
            <i class="fas fa-file-alt"></i>
            Resultado ${resultId.replace('result-', '')}
          </h6>
        </div>
        <div class="result-body">
          <div class="row">
            ${fieldsHtml}
          </div>
        </div>
      </div>
    `;
  },
  
  /**
   * Renderizar resultados vazios
   * @param {string} searchType - Tipo de busca
   * @returns {string} HTML para resultados vazios
   */
  renderEmptyResults: function(searchType) {
    return `
      <div class="search-results-empty">
        <div class="text-center py-4">
          <i class="fas fa-search fa-3x text-muted mb-3"></i>
          <h5 class="text-muted">Nenhum resultado encontrado</h5>
          <p class="text-muted">Tente ajustar os termos de busca ou usar filtros diferentes.</p>
          <button class="btn btn-outline-primary" onclick="clearSearch()">
            <i class="fas fa-times"></i> Limpar Busca
          </button>
        </div>
      </div>
    `;
  },
  
  /**
   * Renderizar erro nos resultados
   * @param {string} errorMessage - Mensagem de erro
   * @returns {string} HTML de erro
   */
  renderErrorResults: function(errorMessage) {
    return `
      <div class="search-results-error">
        <div class="alert alert-danger">
          <h5><i class="fas fa-exclamation-triangle"></i> Erro na Busca</h5>
          <p>${errorMessage}</p>
          <button class="btn btn-outline-danger" onclick="retrySearch()">
            <i class="fas fa-redo"></i> Tentar Novamente
          </button>
        </div>
      </div>
    `;
  },
  
  /**
   * Atualizar status da busca
   * @param {string} message - Mensagem de status
   * @param {string} type - Tipo de status (success, error, info, warning)
   */
  updateSearchStatus: function(message, type = 'info') {
    try {
      var statusConfig = {
        success: {
          icon: 'check-circle',
          class: 'alert-success',
          title: 'Sucesso'
        },
        error: {
          icon: 'exclamation-triangle',
          class: 'alert-danger',
          title: 'Erro'
        },
        warning: {
          icon: 'exclamation-circle',
          class: 'alert-warning',
          title: 'Atenção'
        },
        info: {
          icon: 'info-circle',
          class: 'alert-info',
          title: 'Informação'
        },
        loading: {
          icon: 'spinner fa-spin',
          class: 'alert-primary',
          title: 'Carregando'
        }
      };
      
      var config = statusConfig[type] || statusConfig.info;
      
      var statusHtml = `
        <div class="search-status ${config.class}" role="alert">
          <div class="d-flex align-items-center">
            <i class="fas fa-${config.icon} mr-2"></i>
            <div>
              <strong>${config.title}:</strong> ${message}
            </div>
          </div>
        </div>
      `;
      
      LoggerService.safeLog("info",`📊 Status da busca: [${type.toUpperCase()}] ${message}`);
      
      return {
        success: true,
        html: statusHtml,
        type: type,
        message: message,
        timestamp: new Date()
      };
      
    } catch (error) {
      LoggerService.safeLog("error",'❌ Erro ao atualizar status da busca:', error);
      return {
        success: false,
        error: error.message
      };
    }
  },
  
  /**
   * Implementar cache para resultados de busca
   * @param {string} key - Chave do cache
   * @param {*} value - Valor a ser cacheado (opcional)
   * @param {number} duration - Duração em segundos (opcional)
   * @returns {*} Valor do cache ou null
   */
  searchCache: function(key, value = null, duration = null) {
    try {
      var cache = CacheService.getScriptCache();
      var cacheKey = this.cacheConfig.searchPrefix + key;
      
      if (value !== null) {
        // Armazenar no cache
        var cacheDuration = duration || this.cacheConfig.defaultDuration;
        var cacheData = {
          data: value,
          timestamp: Date.now(),
          duration: cacheDuration
        };
        
        cache.put(cacheKey, JSON.stringify(cacheData), cacheDuration);
        LoggerService.safeLog("info",`💾 Cache salvo: ${cacheKey} (${cacheDuration}s)`);
        
        return {
          success: true,
          key: key,
          cached: true,
          duration: cacheDuration
        };
      } else {
        // Recuperar do cache
        var cachedValue = cache.get(cacheKey);
        
        if (cachedValue) {
          try {
            var cacheData = JSON.parse(cachedValue);
            var age = (Date.now() - cacheData.timestamp) / 1000;
            
            LoggerService.safeLog("info",`📋 Cache recuperado: ${cacheKey} (idade: ${age.toFixed(1)}s)`);
            
            return {
              success: true,
              data: cacheData.data,
              fromCache: true,
              age: age,
              key: key
            };
          } catch (parseError) {
            console.warn('⚠️ Erro ao fazer parse do cache:', parseError);
            cache.remove(cacheKey);
          }
        }
        
        return {
          success: false,
          fromCache: false,
          key: key,
          message: 'Cache não encontrado ou expirado'
        };
      }
      
    } catch (error) {
      LoggerService.safeLog("error",'❌ Erro no cache de busca:', error);
      return {
        success: false,
        error: error.message
      };
    }
  },
  
  /**
   * Buscar frequência com cache
   * @param {string} query - Termo de busca
   * @param {Object} filters - Filtros adicionais
   * @returns {Object} Resultados da busca
   */
  searchFrequenciaWithCache: function(query, filters = {}) {
    try {
      var cacheKey = `frequencia_${query}_${JSON.stringify(filters)}`;
      
      // Tentar recuperar do cache
      var cachedResult = this.searchCache(cacheKey);
      if (cachedResult.success) {
        return {
          success: true,
          results: cachedResult.data,
          fromCache: true,
          age: cachedResult.age,
          message: `Resultados do cache (${cachedResult.age.toFixed(1)}s atrás)`
        };
      }
      
      // Buscar dados frescos
      var frequencia = DataService.getByEntity(CONFIG.SHEET_NAMES[5]); // Frequencia
      
      if (!frequencia) {
        throw new Error("Dados de frequência não disponíveis");
      }
      
      // Aplicar filtros e busca
      var filteredFrequencia = frequencia;
      
      if (query && query.trim()) {
        var searchTerm = query.toLowerCase();
        filteredFrequencia = frequencia.filter(rec => 
          (rec.ID_Aluno || "").toLowerCase().includes(searchTerm) ||
          (rec.Data || "").toLowerCase().includes(searchTerm)
        );
      }
      
      // Armazenar no cache
