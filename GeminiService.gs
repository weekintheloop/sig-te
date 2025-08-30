/**
 * @file GeminiService_enhanced.gs
 * @description Serviço Gemini aprimorado para o SIG-TE
 * Versão otimizada com melhor gestão de prompts, cache e funcionalidades avançadas
 * @version 2.0.0
 */

var EnhancedGeminiService = (function() {
  'use strict';

  // Configurações avançadas
  const GEMINI_CONFIG = {
    API_ENDPOINT: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent',
    MAX_RETRIES: 3,
    RETRY_DELAY: 1000,
    CACHE_DURATION: 10 * 60 * 1000, // 10 minutos
    MAX_TOKENS: 8192,
    TEMPERATURE: 0.7,
    TOP_P: 0.8,
    TOP_K: 40,
    RATE_LIMIT_DELAY: 1000, // 1 segundo entre chamadas
    MAX_CONTEXT_LENGTH: 30000
  };

  // Cache e controle de rate limiting
  const responseCache = new Map();
  const rateLimitQueue = [];
  let lastApiCall = 0;
  let apiCallCount = 0;

  // Estatísticas do serviço
  const serviceStats = {
    totalRequests: 0,
    successfulRequests: 0,
    cachedResponses: 0,
    avgResponseTime: 0,
    errorCount: 0,
    lastError: null
  };

  /**
   * Prompt Template Manager - Gerenciamento de templates de prompts
   */
  const PromptManager = {
    templates: {
      diagnostic: {
        system: "Você é um especialista em análise de sistemas de transporte escolar. Analise os dados fornecidos e gere um relatório diagnóstico detalhado.",
        user: `Analise os seguintes dados do sistema SIG-TE e forneça um diagnóstico completo:

Dados do Sistema:
{data}

Por favor, forneça:
1. Análise geral do sistema
2. Identificação de problemas ou inconsistências
3. Recomendações de melhoria
4. Métricas de performance
5. Alertas críticos (se houver)

Formato: JSON estruturado com seções claras.`
      },

      routeOptimization: {
        system: "Você é um especialista em otimização de rotas de transporte escolar. Analise as rotas e sugira melhorias.",
        user: `Analise as seguintes rotas de transporte escolar e sugira otimizações:

Dados das Rotas:
{routeData}

Dados dos Alunos:
{studentData}

Dados dos Veículos:
{vehicleData}

Forneça:
1. Análise da eficiência atual das rotas
2. Sugestões de otimização
3. Redistribuição de alunos (se necessário)
4. Economia estimada de tempo/combustível
5. Plano de implementação

Formato: JSON estruturado com recomendações práticas.`
      },

      predictiveAnalysis: {
        system: "Você é um analista de dados especializado em previsões para sistemas educacionais.",
        user: `Com base nos dados históricos fornecidos, realize uma análise preditiva:

Dados Históricos:
{historicalData}

Contexto Atual:
{currentContext}

Forneça:
1. Tendências identificadas
2. Previsões para os próximos 3-6 meses
3. Fatores de risco
4. Recomendações preventivas
5. Métricas de confiança das previsões

Formato: JSON com análise detalhada e scores de confiança.`
      },

      chatResponse: {
        system: "Você é um assistente especializado no sistema SIG-TE de transporte escolar. Responda de forma clara, útil e contextualizada.",
        user: `Contexto do Sistema: {context}

Pergunta do Usuário: {question}

Forneça uma resposta clara e útil, incluindo:
1. Resposta direta à pergunta
2. Informações relevantes do contexto
3. Sugestões de ações (se aplicável)
4. Links ou referências úteis (se houver)

Mantenha o tom profissional mas acessível.`
      },

      anomalyDetection: {
        system: "Você é um especialista em detecção de anomalias em sistemas de transporte escolar.",
        user: `Analise os seguintes dados em busca de anomalias ou padrões suspeitos:

Dados para Análise:
{data}

Parâmetros de Referência:
{baseline}

Identifique:
1. Anomalias detectadas
2. Severidade de cada anomalia
3. Possíveis causas
4. Impacto no sistema
5. Ações recomendadas

Formato: JSON com lista de anomalias e análise detalhada.`
      }
    },

    buildPrompt(templateName, variables = {}) {
      const template = this.templates[templateName];
      if (!template) {
        throw new Error(`Template '${templateName}' não encontrado`);
      }

      let userPrompt = template.user;
      
      // Substituir variáveis no prompt
      Object.entries(variables).forEach(([key, value]) => {
        const placeholder = `{${key}}`;
        const replacement = typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);
        userPrompt = userPrompt.replace(new RegExp(placeholder, 'g'), replacement);
      });

      return {
        system: template.system,
        user: userPrompt
      };
    },

    validatePrompt(prompt) {
      if (!prompt || typeof prompt !== 'string') {
        return { valid: false, error: 'Prompt inválido ou vazio' };
      }

      if (prompt.length > CONFIG.MAX_CONTEXT_LENGTH) {
        return { 
          valid: false, 
          error: `Prompt muito longo (${prompt.length} caracteres, máximo ${CONFIG.MAX_CONTEXT_LENGTH})` 
        };
      }

      return { valid: true };
    },

    optimizePrompt(prompt) {
      // Remover espaços extras e quebras de linha desnecessárias
      let optimized = prompt.replace(/\s+/g, ' ').trim();
      
      // Truncar se necessário, mantendo contexto importante
      if (optimized.length > CONFIG.MAX_CONTEXT_LENGTH) {
        const truncateAt = CONFIG.MAX_CONTEXT_LENGTH - 100;
        optimized = optimized.substring(0, truncateAt) + '... [truncado]';
      }

      return optimized;
    }
  };

  /**
   * Rate Limiter - Controle de taxa de chamadas à API
   */
  const RateLimiter = {
    async waitForSlot() {
      const now = Date.now();
      const timeSinceLastCall = now - lastApiCall;
      
      if (timeSinceLastCall < CONFIG.RATE_LIMIT_DELAY) {
        const waitTime = CONFIG.RATE_LIMIT_DELAY - timeSinceLastCall;
        await this.sleep(waitTime);
      }
      
      lastApiCall = Date.now();
    },

    sleep(ms) {
      return new Promise(resolve => setTimeout(resolve, ms));
    }
  };

  /**
   * Response Cache Manager - Gerenciamento de cache de respostas
   */
  const CacheManager = {
    generateKey(prompt, options = {}) {
      const keyData = {
        prompt: prompt.substring(0, 500), // Primeiros 500 caracteres
        temperature: options.temperature || GEMINI_CONFIG.TIMEOUTURE,
        maxTokens: options.maxTokens || GEMINI_CONFIG.MAX_TOKENS
      };
      
      return 'gemini_' + this.hashCode(JSON.stringify(keyData));
    },

    hashCode(str) {
      let hash = 0;
      for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash; // Convert to 32-bit integer
      }
      return Math.abs(hash).toString(36);
    },

    get(key) {
      const cached = responseCache.get(key);
      if (!cached) return null;

      if (Date.now() - cached.timestamp > CONFIG.CACHE_DURATION) {
        responseCache.delete(key);
        return null;
      }

      serviceStats.cachedResponses++;
      return cached.data;
    },

    set(key, data) {
      responseCache.set(key, {
        data: data,
        timestamp: Date.now()
      });
    },

    clear() {
      responseCache.clear();
    },

    getStats() {
      return {
        size: responseCache.size,
        hitRate: serviceStats.totalRequests > 0 ? 
          (serviceStats.cachedResponses / serviceStats.totalRequests) * 100 : 0
      };
    }
  };

  /**
   * Inicialização do serviço
   */
  function initialize() {
    try {
      LoggerService.logEvent('info', '[GeminiService] Initializing Enhanced Gemini Service v2.0.0');

      // Verificar configurações necessárias
      const apiKey = getApiKey();
      if (!apiKey) {
        throw new Error('API Key do Gemini não configurada');
      }

      // Limpar cache antigo
      CacheManager.clear();

      // Reset das estatísticas
      Object.assign(serviceStats, {
        totalRequests: 0,
        successfulRequests: 0,
        cachedResponses: 0,
        avgResponseTime: 0,
        errorCount: 0,
        lastError: null
      });

      LoggerService.logEvent('info', '[GeminiService] Enhanced Gemini Service initialized successfully');

      return {
        success: true,
        message: 'Enhanced Gemini Service v2.0.0 initialized',
        config: {
          maxTokens: GEMINI_CONFIG.MAX_TOKENS,
          temperature: GEMINI_CONFIG.TIMEOUTURE,
          cacheEnabled: true
        }
      };

    } catch (error) {
      LoggerService.logEvent('error', '[GeminiService] Initialization failed', {
        error: error.message,
        stack: error.stack
      });

      return {
        success: false,
        message: 'Gemini Service initialization failed: ' + error.message
      };
    }
  }

  /**
   * Gerar resposta usando Gemini API
   */
  async function generateResponse(prompt, options = {}) {
    const startTime = Date.now();
    serviceStats.totalRequests++;

    try {
      // Validar e otimizar prompt
      const validation = PromptManager.validatePrompt(prompt);
      if (!validation.valid) {
        throw new Error(validation.error);
      }

      const optimizedPrompt = PromptManager.optimizePrompt(prompt);

      // Verificar cache
      const cacheKey = CacheManager.generateKey(optimizedPrompt, options);
      const cached = CacheManager.get(cacheKey);
      if (cached && !options.skipCache) {
        LoggerService.logEvent('info', '[GeminiService] Cache hit for prompt');
        return {
          success: true,
          response: cached.response,
          fromCache: true,
          responseTime: Date.now() - startTime
        };
      }

      // Rate limiting
      await RateLimiter.waitForSlot();

      // Preparar payload da API
      const payload = {
        contents: [{
          parts: [{
            text: optimizedPrompt
          }]
        }],
        generationConfig: {
          temperature: options.temperature || GEMINI_CONFIG.TIMEOUTURE,
          topP: options.topP || CONFIG.TOP_P,
          topK: options.topK || CONFIG.TOP_K,
          maxOutputTokens: options.maxTokens || GEMINI_CONFIG.MAX_TOKENS
        }
      };

      // Executar chamada à API com retry
      const apiResponse = await executeWithRetry(() => callGeminiAPI(payload));

      if (!apiResponse.success) {
        throw new Error(apiResponse.error);
      }

      // Processar resposta
      const processedResponse = processApiResponse(apiResponse.data);

      // Cache da resposta
      CacheManager.set(cacheKey, {
        response: processedResponse,
        metadata: {
          timestamp: Date.now(),
          tokenCount: estimateTokenCount(optimizedPrompt),
          options: options
        }
      });

      // Atualizar estatísticas
      serviceStats.successfulRequests++;
      const responseTime = Date.now() - startTime;
      serviceStats.avgResponseTime = (serviceStats.avgResponseTime + responseTime) / 2;

      LoggerService.logEvent('info', '[GeminiService] Response generated successfully', {
        responseTime: responseTime + 'ms',
        fromCache: false,
        tokenCount: estimateTokenCount(optimizedPrompt)
      });

      return {
        success: true,
        response: processedResponse,
        fromCache: false,
        responseTime: responseTime,
        metadata: {
          tokenCount: estimateTokenCount(optimizedPrompt),
          model: 'gemini-pro'
        }
      };

    } catch (error) {
      serviceStats.errorCount++;
      serviceStats.lastError = {
        message: error.message,
        timestamp: new Date().toISOString()
      };

      const responseTime = Date.now() - startTime;
      LoggerService.logEvent('error', '[GeminiService] Response generation failed', {
        error: error.message,
        stack: error.stack,
        responseTime: responseTime + 'ms'
      });

      return {
        success: false,
        error: error.message,
        responseTime: responseTime
      };
    }
  }

  /**
   * Gerar relatório diagnóstico
   */
  async function generateDiagnosticReport(systemData = {}) {
    try {
      LoggerService.logEvent('info', '[GeminiService] Generating diagnostic report');

      // Coletar dados do sistema se não fornecidos
      if (Object.keys(systemData).length === 0) {
        systemData = await collectSystemData();
      }

      // Construir prompt usando template
      const promptData = PromptManager.buildPrompt('diagnostic', {
        data: systemData
      });

      const fullPrompt = `${promptData.system}\n\n${promptData.user}`;

      // Gerar resposta
      const result = await generateResponse(fullPrompt, {
        temperature: 0.3, // Mais determinístico para relatórios
        maxTokens: 4096
      });

      if (!result.success) {
        throw new Error(result.error);
      }

      // Processar resposta como JSON se possível
      let reportData;
      try {
        reportData = JSON.parse(result.response);
      } catch (parseError) {
        // Se não for JSON válido, estruturar a resposta
        reportData = {
          summary: result.response,
          timestamp: new Date().toISOString(),
          dataAnalyzed: Object.keys(systemData)
        };
      }

      LoggerService.logEvent('info', '[GeminiService] Diagnostic report generated successfully');

      return {
        success: true,
        report: reportData,
        metadata: result.metadata
      };

    } catch (error) {
      LoggerService.logEvent('error', '[GeminiService] Diagnostic report generation failed', {
        error: error.message
      });

      return {
        success: false,
        error: error.message,
        report: null
      };
    }
  }

  /**
   * Gerar relatório de otimização de rotas
   */
  async function generateRouteOptimizationReport(routeData, vehicleData, studentData) {
    try {
      LoggerService.logEvent('info', '[GeminiService] Generating route optimization report');

      const promptData = PromptManager.buildPrompt('routeOptimization', {
        routeData: routeData,
        vehicleData: vehicleData,
        studentData: studentData
      });

      const fullPrompt = `${promptData.system}\n\n${promptData.user}`;

      const result = await generateResponse(fullPrompt, {
        temperature: 0.4,
        maxTokens: 6144
      });

      if (!result.success) {
        throw new Error(result.error);
      }

      let reportData;
      try {
        reportData = JSON.parse(result.response);
      } catch (parseError) {
        reportData = {
          analysis: result.response,
          timestamp: new Date().toISOString(),
          routesAnalyzed: routeData.length,
          studentsAnalyzed: studentData.length,
          vehiclesAnalyzed: vehicleData.length
        };
      }

      return {
        success: true,
        report: reportData,
        metadata: result.metadata
      };

    } catch (error) {
      LoggerService.logEvent('error', '[GeminiService] Route optimization report failed', {
        error: error.message
      });

      return {
        success: false,
        error: error.message,
        report: null
      };
    }
  }

  /**
   * Gerar resposta de chat contextualizada
   */
  async function generateChatResponse(message, context = {}) {
    try {
      LoggerService.logEvent('info', '[GeminiService] Generating chat response');

      const promptData = PromptManager.buildPrompt('chatResponse', {
        question: message,
        context: context
      });

      const fullPrompt = `${promptData.system}\n\n${promptData.user}`;

      const result = await generateResponse(fullPrompt, {
        temperature: 0.7,
        maxTokens: 2048
      });

      if (!result.success) {
        throw new Error(result.error);
      }

      return {
        success: true,
        response: result.response,
        confidence: calculateResponseConfidence(result.response, message),
        metadata: result.metadata
      };

    } catch (error) {
      LoggerService.logEvent('error', '[GeminiService] Chat response generation failed', {
        error: error.message,
        message: message
      });

      return {
        success: false,
        error: error.message,
        response: 'Desculpe, não foi possível processar sua pergunta no momento.'
      };
    }
  }

  /**
   * Detectar anomalias nos dados
   */
  async function detectAnomalies(data, baseline = {}) {
    try {
      LoggerService.logEvent('info', '[GeminiService] Detecting anomalies');

      const promptData = PromptManager.buildPrompt('anomalyDetection', {
        data: data,
        baseline: baseline
      });

      const fullPrompt = `${promptData.system}\n\n${promptData.user}`;

      const result = await generateResponse(fullPrompt, {
        temperature: 0.2, // Muito determinístico para detecção
        maxTokens: 3072
      });

      if (!result.success) {
        throw new Error(result.error);
      }

      let anomalies;
      try {
        anomalies = JSON.parse(result.response);
      } catch (parseError) {
        anomalies = {
          detected: false,
          analysis: result.response,
          timestamp: new Date().toISOString()
        };
      }

      return {
        success: true,
        anomalies: anomalies,
        metadata: result.metadata
      };

    } catch (error) {
      LoggerService.logEvent('error', '[GeminiService] Anomaly detection failed', {
        error: error.message
      });

      return {
        success: false,
        error: error.message,
        anomalies: null
      };
    }
  }

  /**
   * Funções auxiliares
   */
  async function callGeminiAPI(payload) {
    try {
      const apiKey = getApiKey();
      if (!apiKey) {
        throw new Error('API Key não configurada');
      }

      const response = await UrlFetchApp.fetch(`${GEMINI_CONFIG.API_ENDPOINT}?key=${apiKey}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        payload: JSON.stringify(payload)
      });

      if (response.getResponseCode() !== 200) {
        throw new Error(`API Error: ${response.getResponseCode()} - ${response.getContentText()}`);
      }

      const responseData = JSON.parse(response.getContentText());
      
      if (!responseData.candidates || responseData.candidates.length === 0) {
        throw new Error('Nenhuma resposta gerada pela API');
      }

      return {
        success: true,
        data: responseData
      };

    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  function processApiResponse(apiData) {
    try {
      const candidate = apiData.candidates[0];
      if (!candidate || !candidate.content || !candidate.content.parts) {
        throw new Error('Estrutura de resposta inválida');
      }

      const text = candidate.content.parts[0].text;
      return text.trim();

    } catch (error) {
      LoggerService.logEvent('error', '[GeminiService] Failed to process API response', {
        error: error.message
      });
      throw new Error('Falha ao processar resposta da API');
    }
  }

  async function executeWithRetry(operation, maxRetries = GEMINI_CONFIG.MAX_RETRIES) {
    let lastError;
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        lastError = error;
        
        if (attempt < maxRetries) {
          const delay = GEMINI_CONFIG.RETRY_DELAY * Math.pow(2, attempt - 1);
          LoggerService.logEvent('warn', `[GeminiService] Attempt ${attempt} failed, retrying in ${delay}ms`, {
            error: error.message
          });
          await RateLimiter.sleep(delay);
        }
      }
    }
    
    throw lastError;
  }

  function getApiKey() {
    try {
      // Tentar obter de diferentes fontes
      if (typeof PropertiesService !== 'undefined') {
        const scriptProperties = PropertiesService.getScriptProperties();
        return scriptProperties.getProperty('GEMINI_API_KEY');
      }
      
      // Fallback para configuração global
      if (typeof CONFIG !== 'undefined' && CONFIG.GEMINI_API_KEY) {
        return CONFIG.GEMINI_API_KEY;
      }
      
      return null;
    } catch (error) {
      LoggerService.logEvent('warn', '[GeminiService] Failed to get API key', {
        error: error.message
      });
      return null;
    }
  }

  async function collectSystemData() {
    try {
      const systemData = {};
      
      // Coletar dados básicos do sistema
      if (typeof DataService !== 'undefined') {
        const entities = ['alunos', 'rotas', 'monitores', 'onibus'];
        
        for (const entity of entities) {
          try {
            const result = DataService.getEntityData(entity);
            if (result.success) {
              systemData[entity] = {
                count: result.data.length,
                sample: result.data.slice(0, 3), // Apenas amostra
                lastUpdate: new Date().toISOString()
              };
            }
          } catch (error) {
            systemData[entity] = { error: error.message };
          }
        }
      }
      
      // Adicionar métricas do sistema
      systemData.systemMetrics = {
        timestamp: new Date().toISOString(),
        cacheStats: CacheManager.getStats(),
        serviceStats: serviceStats
      };
      
      return systemData;
    } catch (error) {
      LoggerService.logEvent('error', '[GeminiService] Failed to collect system data', {
        error: error.message
      });
      return {};
    }
  }

  function estimateTokenCount(text) {
    // Estimativa aproximada: 1 token ≈ 4 caracteres para português
    return Math.ceil(text.length / 4);
  }

  function calculateResponseConfidence(response, originalQuestion) {
    // Heurística simples para calcular confiança
    let confidence = 0.5; // Base
    
    // Boost para respostas mais longas e detalhadas
    if (response.length > 100) confidence += 0.2;
    if (response.length > 300) confidence += 0.1;
    
    // Boost para respostas estruturadas
    if (response.includes('1.') || response.includes('•') || response.includes('-')) {
      confidence += 0.1;
    }
    
    // Penalidade para respostas muito genéricas
    const genericPhrases = ['não sei', 'não posso', 'desculpe', 'talvez'];
    if (genericPhrases.some(phrase => response.toLowerCase().includes(phrase))) {
      confidence -= 0.2;
    }
    
    return Math.max(0, Math.min(1, confidence));
  }

  /**
   * Obter estatísticas do serviço
   */
  function getServiceStats() {
    return {
      ...serviceStats,
      cache: CacheManager.getStats(),
      uptime: Date.now() - (serviceStats.startTime || Date.now()),
      apiCallsPerMinute: apiCallCount / Math.max(1, (Date.now() - (serviceStats.startTime || Date.now())) / 60000)
    };
  }

  // Interface pública
  return {
    initialize,
    generateResponse,
    generateDiagnosticReport,
    generateRouteOptimizationReport,
    generateChatResponse,
    detectAnomalies,
    
    // Utilitários
    clearCache: CacheManager.clear,
    getStats: getServiceStats,
    
    // Compatibilidade com GeminiService original
    generateContent: generateResponse,
    analyzeData: detectAnomalies
  };
})();

// Alias para compatibilidade
var GeminiService = EnhancedGeminiService;

