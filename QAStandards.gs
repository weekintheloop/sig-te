/**
 * @file QAStandards.gs
 * @description Padrões de Qualidade e Padronização para todos os serviços SIG-TE
 * @version 1.0.0
 * @author SIG-TE Development Team
 */

/**
 * Padrões de QA e Desenvolvimento para SIG-TE
 * Implementa princípios de qualidade baseados nas melhores práticas identificadas
 */
var QAStandards = {

  /**
   * Padrão de tratamento de erro consistente
   * @param {Error} error - Objeto de erro
   * @param {string} service - Nome do serviço
   * @param {string} operation - Operação sendo executada
   * @param {Object} context - Contexto adicional
   * @returns {Object} Resposta padronizada de erro
   */
  handleError: function(error, service, operation, context = {}) {
    var errorResponse = {
      success: false,
      error: {
        message: error.message || 'Erro desconhecido',
        service: service,
        operation: operation,
        timestamp: new Date().toISOString(),
        context: context
      },
      data: null
    };

    // Log centralizado do erro
    LoggerService.error(service, `Erro em ${operation}: ${error.message}`, {
      error: error.message,
      stack: error.stack,
      context: context
    });

    return errorResponse;
  },

  /**
   * Cria uma página de erro HTML padronizada e informativa.
   * @param {string} title - O título da página de erro.
   * @param {string} message - A mensagem principal para o usuário.
   * @param {Object} errorDetails - O objeto de erro detalhado de handleError.
   * @returns {HtmlOutput} - O objeto HtmlOutput para ser retornado pelo servidor.
   */
  createErrorPage: function(title, message, errorDetails) {
    const errorJson = JSON.stringify(errorDetails, null, 2);
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>SIG-TE - ${title}</title>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <style>
          body { font-family: 'Inter', sans-serif; background-color: #f8fafc; color: #1e293b; margin: 0; padding: 2rem; }
          .container { max-width: 800px; margin: auto; background: white; padding: 2rem; border-radius: 0.5rem; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }
          h1 { color: #dc2626; font-size: 1.875rem; margin-bottom: 0.5rem; }
          p { font-size: 1.125rem; color: #475569; margin-bottom: 1.5rem; }
          details { background: #f1f5f9; border: 1px solid #e2e8f0; border-radius: 0.5rem; padding: 1rem; margin-top: 1.5rem; }
          summary { font-weight: 600; cursor: pointer; color: #334155; }
          pre { background: #1e293b; color: #f8fafc; padding: 1rem; border-radius: 0.5rem; white-space: pre-wrap; word-break: break-all; font-family: 'Courier New', monospace; font-size: 0.875rem; }
        </style>
      </head>
      <body>
        <div class="container">
          <h1>⚠️ ${title}</h1>
          <p>${message}</p>
          <details>
            <summary>Detalhes Técnicos (para administradores)</summary>
            <pre><code>${errorJson}</code></pre>
          </details>
        </div>
      </body>
      </html>
    `;
    return HtmlService.createHtmlOutput(html).setTitle(`SIG-TE - ${title}`);
  },

  /**
   * Padrão de resposta de sucesso consistente
   * @param {*} data - Dados de retorno
   * @param {string} message - Mensagem de sucesso
   * @param {Object} metadata - Metadados adicionais
   * @returns {Object} Resposta padronizada de sucesso
   */
  successResponse: function(data, message = 'Operação realizada com sucesso', metadata = {}) {
    return {
      success: true,
      message: message,
      data: data,
      metadata: {
        timestamp: new Date().toISOString(),
        ...metadata
      },
      error: null
    };
  },

  /**
   * Validação de parâmetros de entrada
   * @param {Object} params - Parâmetros a validar
   * @param {Array} required - Campos obrigatórios
   * @param {string} service - Nome do serviço
   * @returns {Object} Resultado da validação
   */
  validateInput: function(params, required = [], service = 'Unknown') {
    var validation = {
      isValid: true,
      errors: [],
      sanitized: {}
    };

    // Verificar se params existe
    if (!params || typeof params !== 'object') {
      validation.isValid = false;
      validation.errors.push('Parâmetros inválidos ou ausentes');
      return validation;
    }

    // Validar campos obrigatórios
    for (var field of required) {
      if (!params[field] || (typeof params[field] === 'string' && params[field].trim() === '')) {
        validation.isValid = false;
        validation.errors.push(`Campo obrigatório '${field}' não fornecido`);
      } else {
        // Sanitizar dados básicos
        validation.sanitized[field] = typeof params[field] === 'string' 
          ? params[field].trim() 
          : params[field];
      }
    }

    // Log de validação se houver erros
    if (!validation.isValid) {
      LoggerService.warn(service, 'Falha na validação de entrada', {
        errors: validation.errors,
        providedFields: Object.keys(params),
        requiredFields: required
      });
    }

    return validation;
  },

  /**
   * Wrapper para execução segura de funções
   * @param {Function} fn - Função a executar
   * @param {string} service - Nome do serviço
   * @param {string} operation - Nome da operação
   * @param {Object} context - Contexto adicional
   * @returns {Object} Resultado da execução
   */
  safeExecute: function(fn, service, operation, context = {}) {
    try {
      var startTime = Date.now();
      var result = fn();
      var executionTime = Date.now() - startTime;

      // Log de sucesso com tempo de execução
      LoggerService.logEvent('info', service, `${operation} executada com sucesso`, {
        executionTime: `${executionTime}ms`,
        context: context
      });

      return result;
    } catch (error) {
      return this.handleError(error, service, operation, context);
    }
  },

  /**
   * Padrão de documentação JSDoc
   */
  jsdocTemplate: {
    function: `/**
 * [Descrição da função]
 * @param {type} paramName - Descrição do parâmetro
 * @returns {Object} Descrição do retorno
 * @throws {Error} Condições de erro
 * @example
 * // Exemplo de uso
 * var result = functionName(param);
 */`,
    
    service: `/**
 * @file ServiceName.gs
 * @description Descrição do serviço
 * @version 1.0.0
 * @author SIG-TE Development Team
 */`
  },

  /**
   * Padrões de nomenclatura
   */
  namingConventions: {
    // Funções: camelCase
    functions: 'camelCase',
    // Variáveis: camelCase
    variables: 'camelCase',
    // Constantes: UPPER_SNAKE_CASE
    varants: 'UPPER_SNAKE_CASE',
    // Serviços: PascalCase
    services: 'PascalCase',
    // Arquivos: PascalCase.gs
    files: 'PascalCase.gs'
  },

  /**
   * Padrões de estrutura de retorno para diferentes tipos de operação
   */
  returnPatterns: {
    // CRUD Operations
    crud: {
      create: { success: true, data: {}, message: 'Registro criado com sucesso', id: null },
      read: { success: true, data: [], total: 0, message: 'Dados recuperados com sucesso' },
      update: { success: true, data: {}, message: 'Registro atualizado com sucesso' },
      delete: { success: true, message: 'Registro excluído com sucesso' }
    },
    
    // Dropdown Operations
    dropdown: { success: true, options: [], total: 0, message: 'Opções carregadas com sucesso' },
    
    // Validation Operations
    validation: { isValid: true, errors: [], warnings: [], sanitized: {} },
    
    // Search Operations
    search: { success: true, results: [], total: 0, query: '', filters: {} }
  },

  /**
   * Configurações de performance e limites
   */
  performance: {
    maxExecutionTime: 30000, // 30 segundos
    maxCacheSize: 100,
    cacheDuration: 300000, // 5 minutos
    maxRetries: 3,
    retryDelay: 1000 // 1 segundo
  },

  /**
   * Padrões de logging
   */
  loggingPatterns: {
    // Início de operação
    start: (service, operation, params) => 
      LoggerService.info(service, `Iniciando ${operation}`, { params }),
    
    // Fim de operação
    end: (service, operation, result, duration) => 
      LoggerService.info(service, `${operation} concluída`, { 
        success: result.success, 
        duration: `${duration}ms` 
      }),
    
    // Operação de validação
    validation: (service, field, isValid, errors) =>
      LoggerService.logEvent(isValid ? 'info' : 'warn', service, 
        `Validação de ${field}: ${isValid ? 'SUCESSO' : 'FALHA'}`, { errors }),
    
    // Cache hit/miss
    cache: (service, operation, hit) =>
      LoggerService.logEvent('debug', service, `Cache ${hit ? 'HIT' : 'MISS'} para ${operation}`)
  }
};

/**
 * Utilitários para aplicação dos padrões QA
 */
var QAUtils = {
  
  /**
   * Aplica padrões QA a uma função existente
   * @param {Function} originalFunction - Função original
   * @param {string} service - Nome do serviço
   * @param {string} operation - Nome da operação
   * @param {Array} requiredParams - Parâmetros obrigatórios
   * @returns {Function} Função com padrões QA aplicados
   */
  wrapWithQA: function(originalFunction, service, operation, requiredParams = []) {
    return function(...args) {
      var startTime = Date.now();
      
      try {
        // Validar entrada se parâmetros obrigatórios foram especificados
        if (requiredParams.length > 0 && args.length > 0) {
          var validation = QAStandards.validateInput(args[0], requiredParams, service);
          if (!validation.isValid) {
            return QAStandards.handleError(
              new Error(`Validação falhou: ${validation.errors.join(', ')}`),
              service,
              operation,
              { validationErrors: validation.errors }
            );
          }
        }

        // Log início
        QAStandards.loggingPatterns.start(service, operation, args[0] || {});

        // Executar função original
        var result = originalFunction.apply(this, args);
        
        // Log fim
        var duration = Date.now() - startTime;
        QAStandards.loggingPatterns.end(service, operation, result, duration);

        return result;

      } catch (error) {
        return QAStandards.handleError(error, service, operation, { args });
      }
    };
  },

  /**
   * Valida estrutura de serviço
   * @param {Object} service - Objeto do serviço
   * @param {string} serviceName - Nome do serviço
   * @returns {Object} Resultado da validação
   */
  validateServiceStructure: function(service, serviceName) {
    var validation = {
      isValid: true,
      issues: [],
      recommendations: []
    };

    // Verificar se é um objeto
    if (!service || typeof service !== 'object') {
      validation.isValid = false;
      validation.issues.push('Serviço deve ser um objeto');
      return validation;
    }

    // Verificar funções públicas têm documentação
    for (var [key, value] of Object.entries(service)) {
      if (typeof value === 'function') {
        // Verificar se função tem documentação JSDoc (aproximação)
        var funcString = value.toString();
        if (!funcString.includes('/**') || !funcString.includes('*/')) {
          validation.recommendations.push(`Função '${key}' deveria ter documentação JSDoc`);
        }
      }
    }

    return validation;
  },

  /**
   * Gera relatório de qualidade do código
   * @param {string} serviceName - Nome do serviço
   * @returns {Object} Relatório de qualidade
   */
  generateQualityReport: function(serviceName) {
    return {
      service: serviceName,
      timestamp: new Date().toISOString(),
      standards: {
        errorHandling: 'Implementado',
        logging: 'Implementado', 
        validation: 'Implementado',
        documentation: 'Em progresso',
        testing: 'Pendente'
      },
      recommendations: [
        'Implementar testes unitários',
        'Adicionar mais documentação JSDoc',
        'Implementar cache inteligente',
        'Adicionar métricas de performance'
      ]
    };
  }
};

// Exportar padrões para uso global
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { QAStandards, QAUtils };
}

// Evitar chamadas a LoggerService durante o carregamento do script
// para não anteceder o retorno do index.html no doGet().
try {
  if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
    LoggerService.logEvent('info', 'QAStandards', 'Padrões de QA carregados e disponíveis para uso');
  } else if (typeof console !== 'undefined' && typeof console.log === 'function') {
    console.log('[INFO] QAStandards: Padrões de QA carregados e disponíveis para uso');
  }
} catch (e) {
  if (typeof console !== 'undefined' && typeof console.log === 'function') {
    console.log('[INFO] QAStandards: Padrões de QA prontos (fallback log).');
  }
}
