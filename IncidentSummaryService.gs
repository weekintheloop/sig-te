/**
 * IncidentSummaryService - Resumos de Incidentes por Tipo, Gravidade e Horário
 * Adaptado dos padrões do TE.txt para análise de incidentes da última semana
 * 
 * Funcionalidades:
 * - Gera resumos por tipo, gravidade e horário dos incidentes
 * - Análise temporal dos últimos 7 dias
 * - Estatísticas detalhadas e padrões comportamentais
 * - Integração com IA para insights avançados
 */

if (typeof globalThis.IncidentSummaryService === 'undefined') {
  globalThis.IncidentSummaryService = (() => {
  
  // Cache para análises de incidentes (5 minutos)
  const incidentAnalysisCache = new Map();
  
  // Configurações adaptadas do TE.txt
  const INCIDENT_CONFIG = {
    ANALYSIS_CACHE_DURATION: 5 * 60 * 1000, // 5 minutos
    DEFAULT_PERIOD_DAYS: 7, // Última semana
    TIME_PERIODS: {
      'MADRUGADA (00-06h)': { start: 0, end: 6 },
      'MANHÃ (06-12h)': { start: 6, end: 12 },
      'TARDE (12-18h)': { start: 12, end: 18 },
      'NOITE (18-24h)': { start: 18, end: 24 }
    },
    SEVERITY_LEVELS: ['CRÍTICA', 'ALTA', 'MÉDIA', 'BAIXA', 'NÃO_DEFINIDA'],
    INCIDENT_TYPES: ['ATRASO', 'QUEBRA_VEICULO', 'FALTA_MONITOR', 'COMPORTAMENTO', 'ACIDENTE', 'OUTROS', 'NÃO_ESPECIFICADO']
  };

  /**
   * Analisa padrões de recorrência de incidentes por rotas e horários
   * Adaptado dos padrões do TE.txt para identificar rotas críticas
   * @param {Object} options - Opções de análise
   * @returns {Object} Análise de padrões de recorrência
   */
  function analyzeIncidentPatterns(options = {}) {
    try {
      const startTime = Date.now();
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('INFO', 'IncidentSummaryService.analyzeIncidentPatterns', 'Iniciando análise de padrões de incidentes');
      } else {
        console.log('INFO: IncidentSummaryService.analyzeIncidentPatterns - Iniciando análise de padrões de incidentes');
      }
      
      const cacheKey = `incident_patterns_${JSON.stringify(options)}`;
      if (incidentAnalysisCache.has(cacheKey)) {
        const cached = incidentAnalysisCache.get(cacheKey);
        if (Date.now() - cached.timestamp < INCIDENT_CONFIG.ANALYSIS_CACHE_DURATION) {
          if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
            LoggerService.logEvent('INFO', 'IncidentSummaryService.analyzeIncidentPatterns', 'Retornando dados do cache');
          } else {
            console.log('INFO: IncidentSummaryService.analyzeIncidentPatterns - Retornando dados do cache');
          }
          return Utils.addTimestamp({ success: true, data: cached.data, cached: true });
        }
      }

      // Obter dados necessários
      const incidentsData = DataService.getByEntity('incidentes');
      const routesData = DataService.getByEntity('rotas');
      
      if (!incidentsData.success || !routesData.success) {
        return Utils.handleError('Erro ao obter dados para análise de padrões', 'analyzeIncidentPatterns');
      }

      const incidentes = incidentsData.data;
      const rotas = routesData.data;
      const periodDays = options.periodDays || INCIDENT_CONFIG.SEVERITY_THRESHOLDS_DAYS;
      
      // Filtrar incidentes do período
      const hoje = new Date();
      const dataLimite = new Date(hoje.getTime() - periodDays * 24 * 60 * 60 * 1000);
      
      const incidentesRecentes = incidentes.filter(inc => {
        const dataIncidente = new Date(inc.Data_Incidente || inc.Timestamp);
        return dataIncidente >= dataLimite;
      });

      // Análise de padrões de recorrência
      const patternsData = {
        periodo: `${periodDays} dias`,
        dataInicio: dataLimite,
        dataFim: hoje,
        total: incidentesRecentes.length,
        rotasCriticas: _analyzeRoutePatterns(incidentesRecentes, rotas),
        horariosCriticos: _analyzeTimePatterns(incidentesRecentes),
        recorrenciaTipos: _analyzeTypeRecurrence(incidentesRecentes),
        correlacaoRotaHorario: _analyzeRouteTimeCorrelation(incidentesRecentes),
        tendenciasRecorrencia: _analyzeRecurrenceTrends(incidentesRecentes, periodDays),
        alertasRecorrencia: _generateRecurrenceAlerts(incidentesRecentes),
        recomendacoesPrevencao: _generatePreventionRecommendations(incidentesRecentes, rotas),
        geradoEm: new Date(),
        executionTime: Date.now() - startTime
      };

      // Cache do resultado
      incidentAnalysisCache.set(cacheKey, {
        data: patternsData,
        timestamp: Date.now()
      });

      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('INFO', 'IncidentSummaryService.analyzeIncidentPatterns', 
          `Análise de padrões concluída em ${Date.now() - startTime}ms`, {
            totalIncidentes: incidentesRecentes.length,
            horariosPico: patternsData.horariosPico.length
          });
      } else {
        console.log(`INFO: IncidentSummaryService.analyzeIncidentPatterns - Análise de padrões concluída em ${Date.now() - startTime}ms`);
      }

      return Utils.addTimestamp({ success: true, data: patternsData });

    } catch (error) {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('ERROR', 'IncidentSummaryService.analyzeIncidentPatterns', 
          `Erro na análise de padrões: ${error.message}`, { stack: error.stack });
      } else {
        console.log(`ERROR: IncidentSummaryService.analyzeIncidentPatterns - Erro na análise de padrões: ${error.message}`);
      }
      return Utils.handleError(error.message, 'analyzeIncidentPatterns');
    }
  }

  /**
   * Gera resumos completos de incidentes por tipo, gravidade e horário
   * Adaptado da função generateIncidentSummaries do TE.txt
   * @param {Object} options - Opções de análise
   * @returns {Object} Resumos organizados de incidentes
   */
  function generateIncidentSummaries(options = {}) {
    try {
      const startTime = Date.now();
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('INFO', 'IncidentSummaryService.generateIncidentSummaries', 'Iniciando geração de resumos de incidentes');
      } else {
        console.log('INFO: IncidentSummaryService.generateIncidentSummaries - Iniciando geração de resumos de incidentes');
      }
      
      const cacheKey = `incident_summaries_${JSON.stringify(options)}`;
      if (incidentAnalysisCache.has(cacheKey)) {
        const cached = incidentAnalysisCache.get(cacheKey);
        if (Date.now() - cached.timestamp < INCIDENT_CONFIG.ANALYSIS_CACHE_DURATION) {
          if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
            LoggerService.logEvent('INFO', 'IncidentSummaryService.generateIncidentSummaries', 'Retornando dados do cache');
          } else {
            console.log('INFO: IncidentSummaryService.generateIncidentSummaries - Retornando dados do cache');
          }
          return Utils.addTimestamp({ success: true, data: cached.data, cached: true });
        }
      }

      // Obter dados de incidentes
      const incidentsData = DataService.getByEntity('incidentes');
      if (!incidentsData.success) {
        return Utils.handleError('Erro ao obter dados de incidentes', 'generateIncidentSummaries');
      }

      const incidentes = incidentsData.data;
      const periodDays = options.periodDays || INCIDENT_CONFIG.SEVERITY_THRESHOLDS_DAYS;
      
      // Filtrar incidentes do período especificado
      const hoje = new Date();
      const dataLimite = new Date(hoje.getTime() - periodDays * 24 * 60 * 60 * 1000);
      
      const incidentesRecentes = incidentes.filter(inc => {
        const dataIncidente = new Date(inc.Data_Incidente || inc.Timestamp);
        return dataIncidente >= dataLimite;
      });

      // Gerar análises detalhadas
      const summaryData = {
        periodo: `${periodDays} dias`,
        dataInicio: dataLimite,
        dataFim: hoje,
        total: incidentesRecentes.length,
        porTipo: _analyzeByType(incidentesRecentes),
        porHorario: _analyzeByTimeOfDay(incidentesRecentes),
        porGravidade: _analyzeBySeverity(incidentesRecentes),
        porDiaSemana: _analyzeByDayOfWeek(incidentesRecentes),
        topUsuarios: _analyzeTopReporters(incidentesRecentes),
        tendenciasTempo: _analyzeTrends(incidentesRecentes, periodDays),
        estatisticas: _calculateStatistics(incidentesRecentes),
        recomendacoes: _generateRecommendations(incidentesRecentes),
        alertas: _generateAlerts(incidentesRecentes),
        geradoEm: new Date(),
        executionTime: Date.now() - startTime
      };

      // Cache do resultado
      incidentAnalysisCache.set(cacheKey, {
        data: summaryData,
        timestamp: Date.now()
      });

      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('INFO', 'IncidentSummaryService.generateIncidentSummaries', 
          `Resumos gerados em ${Date.now() - startTime}ms`, {
            totalIncidentes: incidentesRecentes.length,
            periodo: periodDays,
            resumosGerados: summaryData.resumos.length
          });
      } else {
        console.log(`INFO: IncidentSummaryService.generateIncidentSummaries - Resumos gerados em ${Date.now() - startTime}ms`);
      }

      return Utils.addTimestamp({ success: true, data: summaryData });

    } catch (error) {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('ERROR', 'IncidentSummaryService.generateIncidentSummaries', 
          `Erro na geração de resumos: ${error.message}`, { stack: error.stack });
      } else {
        console.log(`ERROR: IncidentSummaryService.generateIncidentSummaries - Erro na geração de resumos: ${error.message}`);
      }
      return Utils.handleError(error.message, 'generateIncidentSummaries');
    }
  }

  /**
   * Analisa incidentes por tipo
   * Adaptado do padrão do TE.txt
   * @param {Array} incidentes - Lista de incidentes
   * @returns {Object} Análise por tipo
   * @private
   */
  function _analyzeByType(incidentes) {
    const porTipo = {};
    
    incidentes.forEach(inc => {
      const tipo = inc.Tipo_Incidente || 'NÃO_ESPECIFICADO';
      if (!porTipo[tipo]) {
        porTipo[tipo] = { 
          count: 0, 
          gravidades: {}, 
          usuarios: new Set(),
          rotas: new Set(),
          horarios: [],
          resolucoes: { resolvido: 0, pendente: 0 }
        };
      }
      
      porTipo[tipo].count++;
      
      // Análise de gravidade por tipo
      const gravidade = inc.Gravidade || 'NÃO_DEFINIDA';
      porTipo[tipo].gravidades[gravidade] = (porTipo[tipo].gravidades[gravidade] || 0) + 1;
      
      // Usuários que mais reportam por tipo
      if (inc.Nome_Usuario) {
        porTipo[tipo].usuarios.add(inc.Nome_Usuario);
      }
      
      // Rotas mais afetadas por tipo
      if (inc.Rota_Afetada) {
        porTipo[tipo].rotas.add(inc.Rota_Afetada);
      }
      
      // Horários de ocorrência
      if (inc.Timestamp) {
        porTipo[tipo].horarios.push(new Date(inc.Timestamp).getHours());
      }
      
      // Status de resolução
      if (inc.Status_Resolucao === 'RESOLVIDO') {
        porTipo[tipo].resolucoes.resolvido++;
      } else {
        porTipo[tipo].resolucoes.pendente++;
      }
    });

    // Converter Sets para Arrays e calcular estatísticas
    Object.keys(porTipo).forEach(tipo => {
      porTipo[tipo].usuarios = Array.from(porTipo[tipo].usuarios);
      porTipo[tipo].rotas = Array.from(porTipo[tipo].rotas);
      porTipo[tipo].percentualResolucao = porTipo[tipo].count > 0 ? 
        (porTipo[tipo].resolucoes.resolvido / porTipo[tipo].count * 100).toFixed(1) : 0;
      
      // Horário médio de ocorrência
      if (porTipo[tipo].horarios.length > 0) {
        const somaHoras = porTipo[tipo].horarios.reduce((sum, h) => sum + h, 0);
        porTipo[tipo].horarioMedio = Math.round(somaHoras / porTipo[tipo].horarios.length);
      }
    });

    return porTipo;
  }

  /**
   * Analisa incidentes por horário do dia
   * Baseado no padrão do TE.txt
   * @param {Array} incidentes - Lista de incidentes
   * @returns {Object} Análise por período do dia
   * @private
   */
  function _analyzeByTimeOfDay(incidentes) {
    const porHorario = {};
    
    // Inicializar períodos
    Object.keys(INCIDENT_CONFIG.TIME_PERIODS).forEach(periodo => {
      porHorario[periodo] = {
        count: 0,
        tipos: {},
        gravidades: {},
        percentual: 0
      };
    });

    incidentes.forEach(inc => {
      if (!inc.Timestamp) return;
      
      const hora = new Date(inc.Timestamp).getHours();
      const tipo = inc.Tipo_Incidente || 'NÃO_ESPECIFICADO';
      const gravidade = inc.Gravidade || 'NÃO_DEFINIDA';
      
      // Determinar período do dia
      let periodoEncontrado = null;
      for (const [periodo, config] of Object.entries(INCIDENT_CONFIG.TIME_PERIODS)) {
        if (hora >= config.start && hora < config.end) {
          periodoEncontrado = periodo;
          break;
        }
      }
      
      if (periodoEncontrado) {
        porHorario[periodoEncontrado].count++;
        porHorario[periodoEncontrado].tipos[tipo] = (porHorario[periodoEncontrado].tipos[tipo] || 0) + 1;
        porHorario[periodoEncontrado].gravidades[gravidade] = (porHorario[periodoEncontrado].gravidades[gravidade] || 0) + 1;
      }
    });

    // Calcular percentuais
    const total = incidentes.length;
    Object.keys(porHorario).forEach(periodo => {
      porHorario[periodo].percentual = total > 0 ? 
        (porHorario[periodo].count / total * 100).toFixed(1) : 0;
    });

    return porHorario;
  }

  /**
   * Analisa incidentes por gravidade
   * @param {Array} incidentes - Lista de incidentes
   * @returns {Object} Análise por gravidade
   * @private
   */
  function _analyzeBySeverity(incidentes) {
    const porGravidade = {};
    
    incidentes.forEach(inc => {
      const gravidade = inc.Gravidade || 'NÃO_DEFINIDA';
      if (!porGravidade[gravidade]) {
        porGravidade[gravidade] = {
          count: 0,
          tipos: {},
          tempoMedioResolucao: 0,
          percentual: 0
        };
      }
      
      porGravidade[gravidade].count++;
      
      const tipo = inc.Tipo_Incidente || 'NÃO_ESPECIFICADO';
      porGravidade[gravidade].tipos[tipo] = (porGravidade[gravidade].tipos[tipo] || 0) + 1;
    });

    // Calcular percentuais
    const total = incidentes.length;
    Object.keys(porGravidade).forEach(gravidade => {
      porGravidade[gravidade].percentual = total > 0 ? 
        (porGravidade[gravidade].count / total * 100).toFixed(1) : 0;
    });

    return porGravidade;
  }

  /**
   * Analisa incidentes por dia da semana
   * @param {Array} incidentes - Lista de incidentes
   * @returns {Object} Análise por dia da semana
   * @private
   */
  function _analyzeByDayOfWeek(incidentes) {
    const diasSemana = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
    const porDia = {};
    
    diasSemana.forEach(dia => {
      porDia[dia] = { count: 0, tipos: {}, percentual: 0 };
    });

    incidentes.forEach(inc => {
      if (!inc.Timestamp) return;
      
      const diaSemana = diasSemana[new Date(inc.Timestamp).getDay()];
      const tipo = inc.Tipo_Incidente || 'NÃO_ESPECIFICADO';
      
      porDia[diaSemana].count++;
      porDia[diaSemana].tipos[tipo] = (porDia[diaSemana].tipos[tipo] || 0) + 1;
    });

    // Calcular percentuais
    const total = incidentes.length;
    Object.keys(porDia).forEach(dia => {
      porDia[dia].percentual = total > 0 ? 
        (porDia[dia].count / total * 100).toFixed(1) : 0;
    });

    return porDia;
  }

  /**
   * Analisa usuários que mais reportam incidentes
   * Baseado no padrão do TE.txt
   * @param {Array} incidentes - Lista de incidentes
   * @returns {Array} Top usuários
   * @private
   */
  function _analyzeTopReporters(incidentes) {
    const porUsuario = {};
    
    incidentes.forEach(inc => {
      if (inc.Nome_Usuario) {
        const key = `${inc.Nome_Usuario} (${inc.Role_Usuario || 'N/A'})`;
        if (!porUsuario[key]) {
          porUsuario[key] = {
            count: 0,
            tipos: {},
            gravidades: {},
            usuario: inc.Nome_Usuario,
            role: inc.Role_Usuario || 'N/A'
          };
        }
        
        porUsuario[key].count++;
        
        const tipo = inc.Tipo_Incidente || 'NÃO_ESPECIFICADO';
        const gravidade = inc.Gravidade || 'NÃO_DEFINIDA';
        
        porUsuario[key].tipos[tipo] = (porUsuario[key].tipos[tipo] || 0) + 1;
        porUsuario[key].gravidades[gravidade] = (porUsuario[key].gravidades[gravidade] || 0) + 1;
      }
    });

    return Object.entries(porUsuario)
      .sort(([,a], [,b]) => b.count - a.count)
      .slice(0, 10)
      .map(([key, data]) => ({
        usuario: data.usuario,
        role: data.role,
        count: data.count,
        tipos: data.tipos,
        gravidades: data.gravidades,
        tipoMaisComum: Object.entries(data.tipos).sort(([,a], [,b]) => b - a)[0]?.[0] || 'N/A'
      }));
  }

  /**
   * Analisa tendências temporais
   * @param {Array} incidentes - Lista de incidentes
   * @param {number} periodDays - Período em dias
   * @returns {Object} Análise de tendências
   * @private
   */
  function _analyzeTrends(incidentes, periodDays) {
    const porDia = {};
    const hoje = new Date();
    
    // Inicializar dias do período
    for (let i = 0; i < periodDays; i++) {
      const data = new Date(hoje.getTime() - i * 24 * 60 * 60 * 1000);
      const dataKey = data.toISOString().split('T')[0];
      porDia[dataKey] = { count: 0, tipos: {} };
    }

    incidentes.forEach(inc => {
      if (!inc.Timestamp) return;
      
      const dataIncidente = new Date(inc.Timestamp);
      const dataKey = dataIncidente.toISOString().split('T')[0];
      const tipo = inc.Tipo_Incidente || 'NÃO_ESPECIFICADO';
      
      if (porDia[dataKey]) {
        porDia[dataKey].count++;
        porDia[dataKey].tipos[tipo] = (porDia[dataKey].tipos[tipo] || 0) + 1;
      }
    });

    // Calcular tendência (regressão linear simples)
    const dias = Object.keys(porDia).sort();
    const valores = dias.map(dia => porDia[dia].count);
    const tendencia = _calculateTrend(valores);

    return {
      porDia: porDia,
      tendencia: tendencia,
      mediaDiaria: valores.reduce((sum, val) => sum + val, 0) / valores.length,
      maiorPico: Math.max(...valores),
      menorValor: Math.min(...valores)
    };
  }

  /**
   * Calcula tendência usando regressão linear simples
   * @param {Array} valores - Valores para análise
   * @returns {Object} Dados da tendência
   * @private
   */
  function _calculateTrend(valores) {
    const n = valores.length;
    if (n < 2) return { slope: 0, direction: 'ESTÁVEL', confidence: 0 };
    
    const x = Array.from({length: n}, (_, i) => i);
    const sumX = x.reduce((sum, val) => sum + val, 0);
    const sumY = valores.reduce((sum, val) => sum + val, 0);
    const sumXY = x.reduce((sum, val, i) => sum + val * valores[i], 0);
    const sumX2 = x.reduce((sum, val) => sum + val * val, 0);
    
    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    
    let direction = 'ESTÁVEL';
    if (slope > 0.1) direction = 'CRESCENTE';
    else if (slope < -0.1) direction = 'DECRESCENTE';
    
    const confidence = Math.min(Math.abs(slope) * 100, 100);
    
    return { slope: slope.toFixed(3), direction, confidence: confidence.toFixed(1) };
  }

  /**
   * Calcula estatísticas gerais
   * @param {Array} incidentes - Lista de incidentes
   * @returns {Object} Estatísticas
   * @private
   */
  function _calculateStatistics(incidentes) {
    const total = incidentes.length;
    const resolvidos = incidentes.filter(inc => inc.Status_Resolucao === 'RESOLVIDO').length;
    const criticos = incidentes.filter(inc => inc.Gravidade === 'CRÍTICA').length;
    
    const tiposUnicos = new Set(incidentes.map(inc => inc.Tipo_Incidente || 'NÃO_ESPECIFICADO')).size;
    const usuariosUnicos = new Set(incidentes.map(inc => inc.Nome_Usuario).filter(Boolean)).size;
    const rotasAfetadas = new Set(incidentes.map(inc => inc.Rota_Afetada).filter(Boolean)).size;

    return {
      total,
      resolvidos,
      pendentes: total - resolvidos,
      criticos,
      percentualResolucao: total > 0 ? (resolvidos / total * 100).toFixed(1) : 0,
      percentualCriticos: total > 0 ? (criticos / total * 100).toFixed(1) : 0,
      tiposUnicos,
      usuariosUnicos,
      rotasAfetadas,
      mediaDiaria: (total / INCIDENT_CONFIG.SEVERITY_THRESHOLDS_DAYS).toFixed(1)
    };
  }

  /**
   * Gera recomendações baseadas na análise
   * @param {Array} incidentes - Lista de incidentes
   * @returns {Array} Recomendações
   * @private
   */
  function _generateRecommendations(incidentes) {
    const recommendations = [];
    const stats = _calculateStatistics(incidentes);
    
    // Recomendação para alta taxa de incidentes críticos
    if (parseFloat(stats.percentualCriticos) > 20) {
      recommendations.push({
        priority: 'CRÍTICA',
        type: 'CRITICAL_INCIDENTS',
        title: 'Alta Incidência de Casos Críticos',
        description: `${stats.percentualCriticos}% dos incidentes são críticos`,
        action: 'Implementar protocolo de resposta rápida para incidentes críticos',
        timeline: 'Imediato',
        responsible: 'Coordenação Operacional'
      });
    }

    // Recomendação para baixa taxa de resolução
    if (parseFloat(stats.percentualResolucao) < 70) {
      recommendations.push({
        priority: 'ALTA',
        type: 'RESOLUTION_RATE',
        title: 'Baixa Taxa de Resolução',
        description: `Apenas ${stats.percentualResolucao}% dos incidentes foram resolvidos`,
        action: 'Revisar processo de acompanhamento e resolução de incidentes',
        timeline: '1 semana',
        responsible: 'Gestão de Incidentes'
      });
    }

    // Recomendação para muitos tipos diferentes
    if (stats.tiposUnicos > 8) {
      recommendations.push({
        priority: 'MÉDIA',
        type: 'INCIDENT_CATEGORIZATION',
        title: 'Muitos Tipos de Incidentes',
        description: `${stats.tiposUnicos} tipos diferentes identificados`,
        action: 'Revisar e consolidar categorização de incidentes',
        timeline: '2 semanas',
        responsible: 'Análise de Processos'
      });
    }

    return recommendations.sort((a, b) => {
      const priorities = { 'CRÍTICA': 4, 'ALTA': 3, 'MÉDIA': 2, 'BAIXA': 1 };
      return priorities[b.priority] - priorities[a.priority];
    });
  }

  /**
   * Gera alertas baseados na análise
   * @param {Array} incidentes - Lista de incidentes
   * @returns {Array} Alertas
   * @private
   */
  function _generateAlerts(incidentes) {
    const alerts = [];
    const hoje = new Date();
    const ontem = new Date(hoje.getTime() - 24 * 60 * 60 * 1000);
    
    // Incidentes críticos recentes
    const criticosRecentes = incidentes.filter(inc => 
      inc.Gravidade === 'CRÍTICA' && 
      new Date(inc.Timestamp) >= ontem
    );
    
    if (criticosRecentes.length > 0) {
      alerts.push({
        type: 'CRITICAL',
        title: 'Incidentes Críticos nas Últimas 24h',
        message: `${criticosRecentes.length} incidente(s) crítico(s) registrado(s)`,
        urgency: 'IMEDIATA',
        count: criticosRecentes.length,
        actions: ['Verificar status de resolução', 'Contatar responsáveis', 'Escalar se necessário']
      });
    }

    // Incidentes pendentes há muito tempo
    const pendentesAntigos = incidentes.filter(inc => {
      const dataIncidente = new Date(inc.Timestamp);
      const diasPendente = (hoje - dataIncidente) / (24 * 60 * 60 * 1000);
      return inc.Status_Resolucao !== 'RESOLVIDO' && diasPendente > 3;
    });
    
    if (pendentesAntigos.length > 0) {
      alerts.push({
        type: 'WARNING',
        title: 'Incidentes Pendentes Há Mais de 3 Dias',
        message: `${pendentesAntigos.length} incidente(s) sem resolução`,
        urgency: 'ALTA',
        count: pendentesAntigos.length,
        actions: ['Revisar casos pendentes', 'Definir prazos de resolução', 'Atualizar status']
      });
    }

    return alerts;
  }

  /**
   * Testa o serviço de resumos de incidentes
   * @returns {Object} Resultado dos testes
   */
  function testIncidentSummaryService() {
    try {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('INFO', 'IncidentSummaryService.testIncidentSummaryService', 'Iniciando testes do serviço');
      } else {
        console.log('INFO: IncidentSummaryService.testIncidentSummaryService - Iniciando testes do serviço');
      }
      
      const testResult = {
        timestamp: new Date(),
        tests: [],
        summary: { passed: 0, failed: 0, total: 0 }
      };

      // Teste básico de geração de resumos
      try {
        const summaries = generateIncidentSummaries();
        testResult.tests.push({
          name: 'Geração básica de resumos',
          status: summaries.success ? 'PASSED' : 'FAILED',
          message: summaries.success ? 'Resumos gerados com sucesso' : summaries.message
        });
        if (summaries.success) testResult.summary.passed++;
        else testResult.summary.failed++;
      } catch (error) {
        testResult.tests.push({
          name: 'Geração básica de resumos',
          status: 'FAILED',
          message: error.message
        });
        testResult.summary.failed++;
      }

      // Teste com período personalizado
      try {
        const customSummaries = generateIncidentSummaries({ periodDays: 14 });
        testResult.tests.push({
          name: 'Resumos com período personalizado',
          status: customSummaries.success ? 'PASSED' : 'FAILED',
          message: customSummaries.success ? 'Período personalizado funcionando' : customSummaries.message
        });
        if (customSummaries.success) testResult.summary.passed++;
        else testResult.summary.failed++;
      } catch (error) {
        testResult.tests.push({
          name: 'Resumos com período personalizado',
          status: 'FAILED',
          message: error.message
        });
        testResult.summary.failed++;
      }

      testResult.summary.total = testResult.tests.length;
      testResult.success = testResult.summary.failed === 0;

      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('INFO', 'IncidentSummaryService.testIncidentSummaryService', 
          `Testes concluídos: ${testResult.summary.passed}/${testResult.summary.total} passaram`);
      } else {
        console.log(`INFO: IncidentSummaryService.testIncidentSummaryService - Testes concluídos: ${testResult.summary.passed}/${testResult.summary.total} passaram`);
      }

      return Utils.addTimestamp(testResult);

    } catch (error) {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('ERROR', 'IncidentSummaryService.testIncidentSummaryService', 
          `Erro nos testes: ${error.message}`, { stack: error.stack });
      } else {
        console.log(`ERROR: IncidentSummaryService.testIncidentSummaryService - Erro nos testes: ${error.message}`);
      }
      return Utils.handleError(error.message, 'testIncidentSummaryService');
    }
  }

  /**
   * Analisa padrões de rotas com maior recorrência de incidentes
   * Baseado nos padrões do TE.txt para análise crítica
   * @param {Array} incidentes - Lista de incidentes
   * @param {Array} rotas - Lista de rotas
   * @returns {Array} Rotas críticas ordenadas por recorrência
   * @private
   */
  function _analyzeRoutePatterns(incidentes, rotas) {
    const rotaPadrao = {};
    
    // Mapear rotas para facilitar lookup
    const rotasMap = {};
    rotas.forEach(rota => {
      rotasMap[rota.ID_Rota] = rota;
    });
    
    // Analisar incidentes por rota
    incidentes.forEach(inc => {
      const rotaId = inc.Rota_Afetada || inc.ID_Rota;
      if (!rotaId) return;
      
      if (!rotaPadrao[rotaId]) {
        const rotaInfo = rotasMap[rotaId] || {};
        rotaPadrao[rotaId] = {
          id: rotaId,
          nome: rotaInfo.Nome_Escola || 'Rota Desconhecida',
          turno: rotaInfo.Turno || 'N/A',
          monitor: rotaInfo.Monitor || 'N/A',
          veiculo: rotaInfo.ID_Onibus || 'N/A',
          totalIncidentes: 0,
          tiposIncidentes: {},
          gravidadeDistribuicao: {},
          horariosFrequentes: [],
          diasSemanaAfetados: {},
          recorrenciaScore: 0,
          ultimoIncidente: null,
          mediaIncidentesDia: 0,
          tendencia: 'ESTÁVEL'
        };
      }
      
      rotaPadrao[rotaId].totalIncidentes++;
      
      // Análise por tipo
      const tipo = inc.Tipo_Incidente || 'NÃO_ESPECIFICADO';
      rotaPadrao[rotaId].tiposIncidentes[tipo] = (rotaPadrao[rotaId].tiposIncidentes[tipo] || 0) + 1;
      
      // Análise por gravidade
      const gravidade = inc.Gravidade || 'NÃO_DEFINIDA';
      rotaPadrao[rotaId].gravidadeDistribuicao[gravidade] = (rotaPadrao[rotaId].gravidadeDistribuicao[gravidade] || 0) + 1;
      
      // Análise temporal
      if (inc.Timestamp) {
        const dataIncidente = new Date(inc.Timestamp);
        rotaPadrao[rotaId].horariosFrequentes.push(dataIncidente.getHours());
        
        const diaSemana = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'][dataIncidente.getDay()];
        rotaPadrao[rotaId].diasSemanaAfetados[diaSemana] = (rotaPadrao[rotaId].diasSemanaAfetados[diaSemana] || 0) + 1;
        
        // Último incidente
        if (!rotaPadrao[rotaId].ultimoIncidente || dataIncidente > new Date(rotaPadrao[rotaId].ultimoIncidente)) {
          rotaPadrao[rotaId].ultimoIncidente = inc.Timestamp;
        }
      }
    });
    
    // Calcular métricas de recorrência
    Object.keys(rotaPadrao).forEach(rotaId => {
      const rota = rotaPadrao[rotaId];
      
      // Score de recorrência baseado em frequência e gravidade
      const criticosCount = rota.gravidadeDistribuicao['CRÍTICA'] || 0;
      const altosCount = rota.gravidadeDistribuicao['ALTA'] || 0;
      
      rota.recorrenciaScore = (rota.totalIncidentes * 10) + (criticosCount * 50) + (altosCount * 25);
      rota.mediaIncidentesDia = (rota.totalIncidentes / INCIDENT_CONFIG.SEVERITY_THRESHOLDS_DAYS).toFixed(2);
      
      // Horário mais frequente
      if (rota.horariosFrequentes.length > 0) {
        const horariosCount = {};
        rota.horariosFrequentes.forEach(h => {
          horariosCount[h] = (horariosCount[h] || 0) + 1;
        });
        rota.horarioMaisFrequente = Object.entries(horariosCount)
          .sort(([,a], [,b]) => b - a)[0]?.[0] || 'N/A';
      }
      
      // Tipo mais comum
      rota.tipoMaisComum = Object.entries(rota.tiposIncidentes)
        .sort(([,a], [,b]) => b - a)[0]?.[0] || 'N/A';
      
      // Dia da semana mais afetado
      rota.diaMaisAfetado = Object.entries(rota.diasSemanaAfetados)
        .sort(([,a], [,b]) => b - a)[0]?.[0] || 'N/A';
    });
    
    // Retornar rotas ordenadas por score de recorrência
    return Object.values(rotaPadrao)
      .sort((a, b) => b.recorrenciaScore - a.recorrenciaScore)
      .slice(0, 10); // Top 10 rotas críticas
  }

  /**
   * Analisa padrões temporais de incidentes
   * @param {Array} incidentes - Lista de incidentes
   * @returns {Object} Análise de horários críticos
   * @private
   */
  function _analyzeTimePatterns(incidentes) {
    const horariosPadrao = {};
    
    // Inicializar estrutura de horários
    for (let hora = 0; hora < 24; hora++) {
      horariosPadrao[`${hora.toString().padStart(2, '0')}:00`] = {
        hora: hora,
        totalIncidentes: 0,
        tiposFrequentes: {},
        rotasAfetadas: new Set(),
        gravidadeMedia: 0,
        recorrenciaScore: 0
      };
    }
    
    incidentes.forEach(inc => {
      if (!inc.Timestamp) return;
      
      const hora = new Date(inc.Timestamp).getHours();
      const chaveHora = `${hora.toString().padStart(2, '0')}:00`;
      
      horariosPadrao[chaveHora].totalIncidentes++;
      
      const tipo = inc.Tipo_Incidente || 'NÃO_ESPECIFICADO';
      horariosPadrao[chaveHora].tiposFrequentes[tipo] = (horariosPadrao[chaveHora].tiposFrequentes[tipo] || 0) + 1;
      
      if (inc.Rota_Afetada) {
        horariosPadrao[chaveHora].rotasAfetadas.add(inc.Rota_Afetada);
      }
    });
    
    // Calcular métricas e scores
    Object.keys(horariosPadrao).forEach(chaveHora => {
      const horario = horariosPadrao[chaveHora];
      
      horario.rotasAfetadas = Array.from(horario.rotasAfetadas);
      horario.recorrenciaScore = horario.totalIncidentes * horario.rotasAfetadas.length;
      
      // Tipo mais frequente no horário
      horario.tipoMaisFrequente = Object.entries(horario.tiposFrequentes)
        .sort(([,a], [,b]) => b - a)[0]?.[0] || 'N/A';
      
      // Classificar período
      const hora = horario.hora;
      if (hora >= 0 && hora < 6) horario.periodo = 'MADRUGADA';
      else if (hora >= 6 && hora < 12) horario.periodo = 'MANHÃ';
      else if (hora >= 12 && hora < 18) horario.periodo = 'TARDE';
      else horario.periodo = 'NOITE';
    });
    
    return horariosPadrao;
  }

  /**
   * Analisa recorrência por tipo de incidente
   * @param {Array} incidentes - Lista de incidentes
   * @returns {Object} Análise de recorrência por tipo
   * @private
   */
  function _analyzeTypeRecurrence(incidentes) {
    const tipoRecorrencia = {};
    
    incidentes.forEach(inc => {
      const tipo = inc.Tipo_Incidente || 'NÃO_ESPECIFICADO';
      
      if (!tipoRecorrencia[tipo]) {
        tipoRecorrencia[tipo] = {
          tipo: tipo,
          totalOcorrencias: 0,
          rotasAfetadas: new Set(),
          horariosFrequentes: [],
          gravidadeDistribuicao: {},
          frequenciaDiaria: 0,
          tendenciaRecorrencia: 'ESTÁVEL',
          ultimaOcorrencia: null
        };
      }
      
      tipoRecorrencia[tipo].totalOcorrencias++;
      
      if (inc.Rota_Afetada) {
        tipoRecorrencia[tipo].rotasAfetadas.add(inc.Rota_Afetada);
      }
      
      if (inc.Timestamp) {
        const dataIncidente = new Date(inc.Timestamp);
        tipoRecorrencia[tipo].horariosFrequentes.push(dataIncidente.getHours());
        
        if (!tipoRecorrencia[tipo].ultimaOcorrencia || dataIncidente > new Date(tipoRecorrencia[tipo].ultimaOcorrencia)) {
          tipoRecorrencia[tipo].ultimaOcorrencia = inc.Timestamp;
        }
      }
      
      const gravidade = inc.Gravidade || 'NÃO_DEFINIDA';
      tipoRecorrencia[tipo].gravidadeDistribuicao[gravidade] = (tipoRecorrencia[tipo].gravidadeDistribuicao[gravidade] || 0) + 1;
    });
    
    // Calcular métricas finais
    Object.keys(tipoRecorrencia).forEach(tipo => {
      const recorrencia = tipoRecorrencia[tipo];
      
      recorrencia.rotasAfetadas = Array.from(recorrencia.rotasAfetadas);
      recorrencia.frequenciaDiaria = (recorrencia.totalOcorrencias / INCIDENT_CONFIG.SEVERITY_THRESHOLDS_DAYS).toFixed(2);
      
      // Horário mais frequente
      if (recorrencia.horariosFrequentes.length > 0) {
        const horariosCount = {};
        recorrencia.horariosFrequentes.forEach(h => {
          horariosCount[h] = (horariosCount[h] || 0) + 1;
        });
        recorrencia.horarioMaisFrequente = Object.entries(horariosCount)
          .sort(([,a], [,b]) => b - a)[0]?.[0] || 'N/A';
      }
      
      // Gravidade mais comum
      recorrencia.gravidadeMaisComum = Object.entries(recorrencia.gravidadeDistribuicao)
        .sort(([,a], [,b]) => b - a)[0]?.[0] || 'N/A';
    });
    
    return Object.values(tipoRecorrencia)
      .sort((a, b) => b.totalOcorrencias - a.totalOcorrencias);
  }

  /**
   * Analisa correlação entre rotas e horários
   * @param {Array} incidentes - Lista de incidentes
   * @returns {Array} Correlações rota-horário
   * @private
   */
  function _analyzeRouteTimeCorrelation(incidentes) {
    const correlacoes = {};
    
    incidentes.forEach(inc => {
      if (!inc.Timestamp || !inc.Rota_Afetada) return;
      
      const hora = new Date(inc.Timestamp).getHours();
      const rota = inc.Rota_Afetada;
      const chave = `${rota}_${hora}`;
      
      if (!correlacoes[chave]) {
        correlacoes[chave] = {
          rota: rota,
          hora: hora,
          periodo: hora >= 6 && hora < 12 ? 'MANHÃ' : hora >= 12 && hora < 18 ? 'TARDE' : hora >= 18 && hora < 24 ? 'NOITE' : 'MADRUGADA',
          totalIncidentes: 0,
          tiposIncidentes: {},
          gravidadeDistribuicao: {},
          correlationScore: 0
        };
      }
      
      correlacoes[chave].totalIncidentes++;
      
      const tipo = inc.Tipo_Incidente || 'NÃO_ESPECIFICADO';
      correlacoes[chave].tiposIncidentes[tipo] = (correlacoes[chave].tiposIncidentes[tipo] || 0) + 1;
      
      const gravidade = inc.Gravidade || 'NÃO_DEFINIDA';
      correlacoes[chave].gravidadeDistribuicao[gravidade] = (correlacoes[chave].gravidadeDistribuicao[gravidade] || 0) + 1;
    });
    
    // Calcular scores de correlação
    Object.keys(correlacoes).forEach(chave => {
      const corr = correlacoes[chave];
      const criticosCount = corr.gravidadeDistribuicao['CRÍTICA'] || 0;
      corr.correlationScore = corr.totalIncidentes + (criticosCount * 5);
      
      corr.tipoMaisComum = Object.entries(corr.tiposIncidentes)
        .sort(([,a], [,b]) => b - a)[0]?.[0] || 'N/A';
    });
    
    return Object.values(correlacoes)
      .filter(corr => corr.totalIncidentes >= 2) // Apenas correlações significativas
      .sort((a, b) => b.correlationScore - a.correlationScore)
      .slice(0, 15); // Top 15 correlações
  }

  /**
   * Analisa tendências de recorrência
   * @param {Array} incidentes - Lista de incidentes
   * @param {number} periodDays - Período em dias
   * @returns {Object} Análise de tendências
   * @private
   */
  function _analyzeRecurrenceTrends(incidentes, periodDays) {
    const porDia = {};
    const hoje = new Date();
    
    // Inicializar dias
    for (let i = 0; i < periodDays; i++) {
      const data = new Date(hoje.getTime() - i * 24 * 60 * 60 * 1000);
      const dataKey = data.toISOString().split('T')[0];
      porDia[dataKey] = { count: 0, tipos: {}, rotas: new Set() };
    }
    
    incidentes.forEach(inc => {
      if (!inc.Timestamp) return;
      
      const dataIncidente = new Date(inc.Timestamp);
      const dataKey = dataIncidente.toISOString().split('T')[0];
      
      if (porDia[dataKey]) {
        porDia[dataKey].count++;
        
        const tipo = inc.Tipo_Incidente || 'NÃO_ESPECIFICADO';
        porDia[dataKey].tipos[tipo] = (porDia[dataKey].tipos[tipo] || 0) + 1;
        
        if (inc.Rota_Afetada) {
          porDia[dataKey].rotas.add(inc.Rota_Afetada);
        }
      }
    });
    
    // Converter Sets para Arrays
    Object.keys(porDia).forEach(dia => {
      porDia[dia].rotas = Array.from(porDia[dia].rotas);
    });
    
    const dias = Object.keys(porDia).sort();
    const valores = dias.map(dia => porDia[dia].count);
    const tendencia = _calculateTrend(valores);
    
    return {
      porDia: porDia,
      tendencia: tendencia,
      mediaDiaria: valores.reduce((sum, val) => sum + val, 0) / valores.length,
      maiorPico: Math.max(...valores),
      menorValor: Math.min(...valores),
      diasSemIncidentes: valores.filter(v => v === 0).length,
      consistenciaRecorrencia: valores.filter(v => v > 0).length / valores.length * 100
    };
  }

  /**
   * Gera alertas específicos de recorrência
   * @param {Array} incidentes - Lista de incidentes
   * @returns {Array} Alertas de recorrência
   * @private
   */
  function _generateRecurrenceAlerts(incidentes) {
    const alerts = [];
    const hoje = new Date();
    const ultimasSemanas = new Date(hoje.getTime() - 14 * 24 * 60 * 60 * 1000);
    
    // Analisar recorrência por rota
    const rotaIncidentes = {};
    incidentes.forEach(inc => {
      if (!inc.Rota_Afetada) return;
      
      const rota = inc.Rota_Afetada;
      if (!rotaIncidentes[rota]) {
        rotaIncidentes[rota] = [];
      }
      rotaIncidentes[rota].push(inc);
    });
    
    // Alertas para rotas com alta recorrência
    Object.entries(rotaIncidentes).forEach(([rota, incidentesRota]) => {
      if (incidentesRota.length >= 3) {
        const recentes = incidentesRota.filter(inc => 
          new Date(inc.Timestamp) >= ultimasSemanas
        );
        
        if (recentes.length >= 2) {
          alerts.push({
            type: 'RECURRENCE_ROUTE',
            priority: 'ALTA',
            title: `Recorrência Alta na Rota ${rota}`,
            message: `${incidentesRota.length} incidentes no período, ${recentes.length} nas últimas 2 semanas`,
            rota: rota,
            count: incidentesRota.length,
            recentCount: recentes.length,
            actions: ['Investigar causas recorrentes', 'Revisar monitor/veículo', 'Implementar medidas preventivas']
          });
        }
      }
    });
    
    // Alertas para tipos recorrentes
    const tipoIncidentes = {};
    incidentes.forEach(inc => {
      const tipo = inc.Tipo_Incidente || 'NÃO_ESPECIFICADO';
      if (!tipoIncidentes[tipo]) {
        tipoIncidentes[tipo] = [];
      }
      tipoIncidentes[tipo].push(inc);
    });
    
    Object.entries(tipoIncidentes).forEach(([tipo, incidentesTipo]) => {
      if (incidentesTipo.length >= 4) {
        alerts.push({
          type: 'RECURRENCE_TYPE',
          priority: 'MÉDIA',
          title: `Recorrência do Tipo: ${tipo}`,
          message: `${incidentesTipo.length} ocorrências do mesmo tipo`,
          incidentType: tipo,
          count: incidentesTipo.length,
          actions: ['Analisar causa raiz', 'Implementar protocolo específico', 'Treinar equipe']
        });
      }
    });
    
    return alerts.sort((a, b) => {
      const priorities = { 'CRÍTICA': 4, 'ALTA': 3, 'MÉDIA': 2, 'BAIXA': 1 };
      return priorities[b.priority] - priorities[a.priority];
    });
  }

  /**
   * Gera recomendações de prevenção baseadas em padrões
   * @param {Array} incidentes - Lista de incidentes
   * @param {Array} rotas - Lista de rotas
   * @returns {Array} Recomendações de prevenção
   * @private
   */
  function _generatePreventionRecommendations(incidentes, rotas) {
    const recommendations = [];
    
    // Analisar padrões para gerar recomendações específicas
    const rotaPadroes = _analyzeRoutePatterns(incidentes, rotas);
    const horariosPadroes = _analyzeTimePatterns(incidentes);
    
    // Recomendações para rotas críticas
    rotaPadroes.slice(0, 3).forEach(rota => {
      if (rota.totalIncidentes >= 3) {
        recommendations.push({
          priority: 'ALTA',
          type: 'ROUTE_PREVENTION',
          title: `Prevenção para Rota ${rota.nome}`,
          description: `${rota.totalIncidentes} incidentes, tipo mais comum: ${rota.tipoMaisComum}`,
          actions: [
            `Revisar ${rota.tipoMaisComum.toLowerCase()} na rota`,
            `Monitoramento especial no horário ${rota.horarioMaisFrequente || 'N/A'}h`,
            `Avaliar desempenho do monitor: ${rota.monitor}`,
            `Verificar condições do veículo: ${rota.veiculo}`
          ],
          timeline: 'Imediato',
          responsible: 'Coordenação de Rotas',
          rota: rota.id
        });
      }
    });
    
    // Recomendações para horários críticos
    const horariosCriticos = Object.values(horariosPadroes)
      .filter(h => h.totalIncidentes >= 2)
      .sort((a, b) => b.totalIncidentes - a.totalIncidentes)
      .slice(0, 2);
    
    horariosCriticos.forEach(horario => {
      recommendations.push({
        priority: 'MÉDIA',
        type: 'TIME_PREVENTION',
        title: `Prevenção no Horário ${horario.hora}h`,
        description: `${horario.totalIncidentes} incidentes no período ${horario.periodo}`,
        actions: [
          `Reforçar supervisão às ${horario.hora}h`,
          `Verificar ${horario.tipoMaisFrequente.toLowerCase()} neste horário`,
          `Monitorar ${horario.rotasAfetadas.length} rotas afetadas`
        ],
        timeline: '1 semana',
        responsible: 'Supervisão Operacional',
        horario: horario.hora
      });
    });
    
    return recommendations.sort((a, b) => {
      const priorities = { 'CRÍTICA': 4, 'ALTA': 3, 'MÉDIA': 2, 'BAIXA': 1 };
      return priorities[b.priority] - priorities[a.priority];
    });
  }

  // Interface pública
  return {
    generateIncidentSummaries: generateIncidentSummaries,
    analyzeIncidentPatterns: analyzeIncidentPatterns,
    testIncidentSummaryService: testIncidentSummaryService
  };

})();
  // Se já existir, apenas registra que não redeclaramos
} else {
  Logger.log('IncidentSummaryService já definida - pulando redeclaração');
}

// Log de inicialização
if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
  LoggerService.logEvent('INFO', 'IncidentSummaryService', 'Serviço de resumos de incidentes carregado com sucesso');
} else {
  console.log('INFO: IncidentSummaryService - Serviço de resumos de incidentes carregado com sucesso');
}
console.log('📊 IncidentSummaryService carregado - Sistema de análise de incidentes disponível');
