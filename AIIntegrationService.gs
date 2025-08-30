/**
 * @file AIIntegrationService.gs
 * @description Serviço avançado de integração com IA para o SIG-TE
 * Funcionalidades generativas aprimoradas para análise inteligente e automação
 * @version 2.0.0
 */

var AIIntegrationService = (function() {
  var _initialized = false;
  
  /**
   * Configurações do serviço de IA
   */
var AI_CONFIG = {
    MAX_RETRIES: 3,
    RETRY_DELAY: 1000,
    CACHE_DURATION: 300000, // 5 minutos
    TEMPERATURE: 0.1,
    MAX_TOKENS: 8192
  };

  /**
   * Cache para respostas de IA
   */
var aiCache = new Map();

  function initialize() {
    if (_initialized) {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('info', '[AIIntegrationService] Já inicializado.');
      } else {
        console.log('INFO: AIIntegrationService - Já inicializado.');
      }
      return { success: true, message: 'Já inicializado' };
    }
    try {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('info', '[AIIntegrationService] Inicializando...');
      } else {
        console.log('INFO: AIIntegrationService - Inicializando...');
      }
      // Validações de dependências
      if (typeof GeminiService === 'undefined' || typeof LoggerService === 'undefined') {
        throw new Error('Dependências (GeminiService, LoggerService) não estão disponíveis.');
      }
      aiCache.clear();
      _initialized = true;
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('info', '[AIIntegrationService] Inicializado com sucesso.');
      } else {
        console.log('INFO: AIIntegrationService - Inicializado com sucesso.');
      }
      return { success: true, message: 'Serviço de IA pronto.' };
    } catch (error) {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('error', '[AIIntegrationService] Falha na inicialização.', { error: error.message, stack: error.stack });
      } else {
        console.log('ERROR: AIIntegrationService - Falha na inicialização:', error.message);
      }
      _initialized = false;
      return { success: false, error: error.message };
    }
  }


  /**
   * =================================================================
   * ================ ANÁLISE INTELIGENTE DE DADOS ==================
   * =================================================================
   */

  /**
   * Analisa dados em tempo real e gera insights automáticos
   * @param {Object} data - Dados para análise
   * @param {string} context - Contexto da análise
   * @returns {Object} Insights gerados pela IA
   */
  function generateSmartInsights(data, context = 'dashboard') {
    try {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('info', '[AIIntegrationService] Gerando insights inteligentes', { context, dataKeys: Object.keys(data) });
      } else {
        console.log('INFO: AIIntegrationService - Gerando insights inteligentes para contexto:', context);
      }
      
      var cacheKey = `insights_${context}_${JSON.stringify(data).length}`;
      
      // Verificar cache primeiro
      if (aiCache.has(cacheKey)) {
        var cached = aiCache.get(cacheKey);
        if (Date.now() - cached.timestamp < AI_CONFIG.CACHE_DURATION) {
          return { success: true, insights: cached.data, cached: true };
        }
      }

      var prompt = _buildInsightsPrompt(data, context);
      var result = _callGeminiWithRetry(prompt);
      
      if (result.success) {
        var insights = _parseInsightsResponse(result.response);
        
        // Cache resultado
        aiCache.set(cacheKey, {
          data: insights,
          timestamp: Date.now()
        });
        
        if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
          LoggerService.logEvent('info', '[AIIntegrationService] Insights gerados com sucesso', { 
            context, 
            insightsCount: insights.length,
            cached: false 
          });
        } else {
          console.log('INFO: AIIntegrationService - Insights gerados com sucesso para contexto:', context);
        }
        
        return { success: true, insights: insights, cached: false };
      }
      
      // Fallback para insights locais
      var fallbackInsights = _generateLocalInsights(data, context);
      return { success: true, insights: fallbackInsights, fallback: true };
      
    } catch (error) {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('error', '[AIIntegrationService] Erro na geração de insights', { error: error.message, stack: error.stack, context });
      } else {
        console.log('ERROR: AIIntegrationService - Erro na geração de insights:', error.message);
      }
      return { success: false, error: error.message };
    }
  }

  /**
   * Constrói prompt para geração de insights
   * @param {Object} data - Dados para análise
   * @param {string} context - Contexto da análise
   * @returns {string} Prompt formatado
   */
  function _buildInsightsPrompt(data, context) {
    var prompts = {
        dashboard: `Como especialista em gestão de transporte escolar, analise os dados do dashboard SIG-TE e forneça insights estratégicos sobre:

📊 **ANÁLISE OPERACIONAL:**
- Distribuição de alunos por rota e escola
- Taxa de ocupação dos veículos (considere que alunos com acompanhantes ocupam 2 vagas)
- Eficiência operacional por turno (manhã/tarde/noite)
- Performance dos monitores por rota

📈 **INDICADORES DE PERFORMANCE:**
- Frequência média por escola/rota
- Tempo de percurso vs capacidade
- Incidentes reportados vs total de viagens
- Satisfação estimada baseada em dados

🎯 **SUGESTÕES ESTRATÉGICAS:**
- Otimizações de rota para reduzir custos
- Redistribuição de alunos para melhor aproveitamento
- Identificação de rotas subutilizadas ou sobrecarregadas
- Recomendações para melhoria da qualidade do serviço

Dados atuais: ${JSON.stringify(data)}

Forneça uma análise estruturada com prioridades (ALTA/MÉDIA/BAIXA) e ações específicas.`,

        rotas: `Como especialista em logística e otimização de transporte escolar, analise as rotas do SIG-TE considerando:

🚌 **ANÁLISE DE EFICIÊNCIA:**
- Capacidade atual vs demanda real por rota
- Tempo estimado de percurso vs distância
- Distribuição geográfica dos pontos de coleta
- Aproveitamento da capacidade dos veículos

⚡ **OTIMIZAÇÃO OPERACIONAL:**
- Identificação de rotas com baixa ocupação (<70%)
- Rotas com sobrecarga (>90% da capacidade)
- Possibilidades de fusão ou divisão de rotas
- Ajustes de horários para melhor fluxo

🎯 **RECOMENDAÇÕES ESPECÍFICAS:**
- Redistribuição de alunos entre rotas próximas
- Alterações de itinerário para maior eficiência
- Sugestões de novos pontos de coleta estratégicos
- Otimização de turnos para reduzir custos

Dados das rotas: ${JSON.stringify(data)}

Priorize recomendações que impactem diretamente na redução de custos e melhoria do serviço.`,

        frequencia: `Como especialista em análise comportamental e educacional, examine os dados de frequência do SIG-TE:

📋 **ANÁLISE DE PADRÕES:**
- Identificação de alunos com frequência crítica (<75%)
- Padrões de ausência por dia da semana/período
- Correlação entre rota e índices de frequência
- Tendências sazonais ou temporais

🚨 **ALERTAS E RISCOS:**
- Alunos em risco de evasão (frequência decrescente)
- Rotas com maior índice de faltas
- Escolas com padrões preocupantes
- Monitores que precisam de atenção especial

💡 **INTERVENÇÕES SUGERIDAS:**
- Ações específicas para alunos em risco
- Melhorias no acompanhamento por rota
- Estratégias de engajamento por escola
- Otimização de horários baseada em padrões

Dados de frequência: ${JSON.stringify(data)}

Foque em ações preventivas e intervenções que possam ser implementadas imediatamente.`,

        capacidade: `Como especialista em planejamento de capacidade e recursos, analise o sistema de transporte:

📊 **ANÁLISE DE UTILIZAÇÃO:**
- Capacidade atual vs demanda por período
- Identificação de gargalos operacionais
- Distribuição de carga por veículo/rota
- Eficiência da alocação de recursos

📈 **PROJEÇÕES E TENDÊNCIAS:**
- Crescimento esperado da demanda
- Sazonalidade no uso do transporte
- Impacto de novos alunos/escolas
- Necessidades futuras de expansão

🎯 **OTIMIZAÇÃO DE RECURSOS:**
- Redistribuição inteligente de alunos
- Aproveitamento máximo da frota existente
- Identificação de necessidades de novos veículos
- Sugestões de rotas mais eficientes

Dados de capacidade: ${JSON.stringify(data)}

Priorize soluções que maximizem o uso dos recursos existentes antes de sugerir expansões.`,

      root_cause_analysis: `Você é um especialista em análise de causa raiz para transporte escolar.
Com base nos dados de Frequência Detalhada e Incidentes, investigue as causas para problemas em uma rota específica.

OBJETIVO: Identificar por que a rota apresenta problemas (ex: ausências, atrasos, incidentes) e sugerir soluções.

PASSOS DA ANÁLISE:
1. **Correlação de Dados**: Cruze os dados de 'frequencia_detalhada' com 'incidentes' usando 'ID_Rota' e 'Data'.
2. **Identificação de Padrões**: Procure por padrões como:
   - Incidentes (ex: 'VEÍCULO QUEBRADO', 'ATRASO DO MOTORISTA') em dias de muitas ausências.
   - Alunos específicos com ausências recorrentes após um incidente.
   - Concentração de ausências em dias específicos da semana ou em determinados horários (manhã/tarde).
3. **Análise de Causa Raiz**: Determine as causas mais prováveis para os problemas observados.
4. **Geração de Soluções**: Proponha ações concretas e direcionadas para resolver as causas identificadas.

FOCO DA ANÁLISE: A rota em questão é a que está presente nos dados fornecidos.`,

      monitor_performance: `Você é um analista de RH e operações para uma empresa de transporte escolar.
Sua tarefa é analisar o desempenho de um monitor específico em comparação com a média da equipe.

DADOS FORNECIDOS:
- 'frequencia': Registros de frequência de todos os monitores.
- 'incidentes': Registros de incidentes em todas as rotas.
- 'monitores': Lista de todos os monitores.

ANÁLISE SOLICITADA:
1. **Pontualidade**: Analise os registros de frequência do monitor alvo para identificar padrões de pontualidade ou atrasos.
2. **Gestão de Incidentes**: Verifique a frequência e a natureza dos incidentes registrados nas rotas operadas pelo monitor alvo.
3. **Benchmarking**: Compare as métricas de desempenho do monitor alvo (taxa de pontualidade, número de incidentes) com a média de todos os outros monitores.
4. **Insights Acionáveis**: Gere insights que ajudem a gestão a entender o desempenho do monitor, destacando pontos fortes e áreas para desenvolvimento. Retorne no formato JSON especificado.`,

      route_efficiency: `Você é um especialista em otimização logística e análise de dados de transporte.
Sua tarefa é calcular e analisar um KPI customizado, o "Índice de Eficiência da Rota".

DADOS FORNECIDOS:
- 'frequencia_detalhada': Registros de presença de alunos.
- 'alunos': Dados dos alunos, incluindo a necessidade de acompanhante.
- 'rotas': Dados das rotas, incluindo o veículo associado.
- 'onibus': Dados dos veículos, incluindo a capacidade total.

ANÁLISE SOLICITADA:
1. **Cálculo do KPI**: Para a rota especificada, calcule o "Índice de Eficiência" para cada dia no último mês. A fórmula é: (Número de alunos presentes / Capacidade total do veículo) * 100.
2. **Regra de Acompanhante**: Ao calcular o número de "presentes" para a capacidade, lembre-se que um aluno com 'Necessita_Acompanhante: SIM' conta como 2 passageiros para fins de ocupação.
3. **Análise de Tendência**: Analise a tendência do "Índice de Eficiência" ao longo do período.
4. **Geração de Insight**: Forneça um insight claro sobre a utilização da rota (subutilizada, otimizada, sobrecarregada) com base na tendência do índice. Retorne no formato JSON especificado.`
    };

    var basePrompt = prompts[context] || prompts.dashboard;
    
    return `Você é um especialista em análise de dados de transporte escolar.\n\nDADOS PARA ANÁLISE:\n${JSON.stringify(data, null, 2)}\n\n${basePrompt}\n\nFORMATO DE RESPOSTA:\nRetorne uma lista de insights em JSON no formato:\n{\n  "insights": [\n    {\n      "tipo": "POSITIVO|ALERTA|CRITICO|SUGESTAO",\n      "titulo": "Título curto do insight",\n      "descricao": "Descrição detalhada",\n      "impacto": "ALTO|MEDIO|BAIXO",\n      "acao": "Ação recomendada",\n      "metricas": ["métrica1", "métrica2"],
      "prioridade": 1-5\n    }\n  ]\n}\n\nGere apenas insights específicos, acionáveis e baseados nos dados fornecidos.`;
  }

  /**
   * Analisa padrões comportamentais dos usuários
   * @param {Array} interactionData - Dados de interação do usuário
   * @returns {Object} Análise comportamental
   */
  function analyzeBehavioralPatterns(interactionData) {
    try {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('info', '[AIIntegrationService] Analisando padrões comportamentais', { 
          dataCount: interactionData.length 
        });
      } else {
        console.log('INFO: AIIntegrationService - Analisando padrões comportamentais');
      }

      var prompt = `Analise os padrões de uso do sistema SIG-TE:\n\nDADOS DE INTERAÇÃO:\n${JSON.stringify(interactionData.slice(-100), null, 2)}\n\nIdentifique:\n1. Horários de maior uso\n2. Funcionalidades mais acessadas\n3. Padrões de navegação\n4. Possíveis pontos de fricção\n5. Oportunidades de melhoria UX\n\nRetorne em formato JSON com insights comportamentais.`;

      var result = _callGeminiWithRetry(prompt);
      
      if (result.success) {
        var analysis = _parseBehavioralResponse(result.response);
        return { success: true, analysis: analysis };
      }
      
      return _generateLocalBehavioralAnalysis(interactionData);
      
    } catch (error) {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('error', '[AIIntegrationService] Erro na análise comportamental', { error: error.message, stack: error.stack });
      } else {
        console.log('ERROR: AIIntegrationService - Erro na análise comportamental:', error.message);
      }
      return { success: false, error: error.message };
    }
  }

  /**
   * =================================================================
   * ================ PREVISÕES E ANÁLISE PREDITIVA =================
    }
    
    var prompt = `Como especialista em análise preditiva e planejamento de transporte escolar, examine os dados históricos do SIG-TE:

📊 **ANÁLISE DE TENDÊNCIAS HISTÓRICAS:**
- Padrões de crescimento/declínio por rota nos últimos 6 meses
- Sazonalidade (início/fim de semestre, feriados, férias)
- Correlação entre eventos externos e demanda
- Variações por turno e escola
   * @param {Object} currentData - Dados atuais
   * @param {Object} baselineData - Dados de referência
   * @returns {Object} Anomalias detectadas
   */
  function detectAnomalies(currentData, baselineData) {
    try {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('info', '[AIIntegrationService] Detectando anomalias nos dados');
      } else {
        console.log('INFO: AIIntegrationService - Detectando anomalias nos dados');
      }

      var prompt = `Compare os dados atuais com o baseline e identifique anomalias:\n\nDADOS ATUAIS:\n${JSON.stringify(currentData, null, 2)}\n\nBASELINE (REFERÊNCIA):\n${JSON.stringify(baselineData, null, 2)}\n\nREGRAS IMPORTANTES:\n- **REGRA DE ACOMPANHANTE**: Ao calcular a ocupação, considere que cada aluno com \"Necessita_Acompanhante\": \"SIM\" ocupa 2 vagas.\n\nTAREFA:\nIdentifique qualquer rota cuja ocupação real hoje (considerando a regra de acompanhantes) exceda a média histórica em mais de 20%. Para cada anomalia, retorne um objeto JSON com severidade e recomendação.\n\nIdentifique também:\n1. Variações significativas (>20%) em outras métricas.\n2. Padrões anômalos.\n3. Possíveis problemas operacionais.\n4. Alertas de capacidade.\n5. Inconsistências nos dados.\n\nRetorne anomalias em JSON com severidade e recomendações.`;

      var result = _callGeminiWithRetry(prompt);
      
      if (result.success) {
        var anomalies = _parseAnomaliesResponse(result.response);
        return { success: true, anomalies: anomalies };
      }
      
      return _detectLocalAnomalies(currentData, baselineData);
      
    } catch (error) {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('error', '[AIIntegrationService] Erro na detecção de anomalias', { error: error.message, stack: error.stack });
      } else {
        console.log('ERROR: AIIntegrationService - Erro na detecção de anomalias:', error.message);
      }
      return { success: false, error: error.message };
    }
  }

  /**
   * =================================================================
   * ================ OTIMIZAÇÃO INTELIGENTE ========================
   * =================================================================
   */

  /**
   * Sugere otimizações inteligentes para rotas
   * @param {Object} routeData - Dados das rotas
   * @param {Object} varraints - Restrições e objetivos
   * @returns {Object} Sugestões de otimização
   */
  function suggestRouteOptimizations(routeData, varraints = {}) {
    try {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('info', '[AIIntegrationService] Gerando sugestões de otimização de rotas');
      } else {
        console.log('INFO: AIIntegrationService - Gerando sugestões de otimização de rotas');
      }

      var prompt = `Analise as rotas do SIG-TE e sugira otimizações:\n\nDADOS DAS ROTAS:\n${JSON.stringify(routeData, null, 2)}\n\nRESTRIÇÕES E OBJETIVOS:\n${JSON.stringify(varraints, null, 2)}\n\nConsidere:\n- Capacidade real com acompanhantes\n- Distribuição geográfica eficiente\n- Balanceamento de carga entre monitores\n- Minimização de custos operacionais\n- Melhoria da experiência do usuário\n\nRetorne sugestões específicas e implementáveis em JSON.`;

      var result = _callGeminiWithRetry(prompt);
      
      if (result.success) {
        var optimizations = _parseOptimizationResponse(result.response);
        return { success: true, optimizations: optimizations };
      }
      
      return _generateLocalOptimizations(routeData, varraints);
      
    } catch (error) {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('error', '[AIIntegrationService] Erro nas sugestões de otimização', { error: error.message, stack: error.stack });
      } else {
        console.log('ERROR: AIIntegrationService - Erro nas sugestões de otimização:', error.message);
      }
      return { success: false, error: error.message };
    }
  }

  /**
   * =================================================================
   * ================ FUNÇÕES AUXILIARES PRIVADAS ==================
   * =================================================================
   */

  // Retorna interface pública
  return {
    initialize: initialize,
    generateSmartInsights: generateSmartInsights,
    analyzeBehavioralPatterns: analyzeBehavioralPatterns,
    detectAnomalies: detectAnomalies,
    suggestRouteOptimizations: suggestRouteOptimizations
  };

})();