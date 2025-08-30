/**
 * @file CodeReviewChecklist.gs
 * @description Lista de verificação para revisão de código SIG-TE
 * @version 1.0.0
 * @author SIG-TE Development Team
 */

/**
 * Lista de verificação para revisão de código
 * Baseada nos padrões QA implementados no SIG-TE
 */
var CodeReviewChecklist = {

  /**
   * Executa verificação compvara de qualidade de código
   * @param {string} serviceName - Nome do serviço a ser verificado
   * @param {Object} serviceObject - Objeto do serviço
   * @returns {Object} Relatório de verificação
   */
  runFullReview: function(serviceName, serviceObject) {
    var review = {
      serviceName: serviceName,
      timestamp: new Date().toISOString(),
      categories: [],
      overallScore: 0,
      passed: false,
      issues: [],
      recommendations: []
    };

    // Verificações por categoria
    var categories = [
      this.checkDocumentation(serviceObject),
      this.checkErrorHandling(serviceObject),
      this.checkLogging(serviceObject),
      this.checkValidation(serviceObject),
      this.checkNamingConventions(serviceObject),
      this.checkCodeStructure(serviceObject)
    ];

    categories.forEach(category => {
      review.categories.push(category);
      review.overallScore += category.score;
      review.issues.push(...category.issues);
      review.recommendations.push(...category.recommendations);
    });

    review.overallScore = Math.round(review.overallScore / categories.length);
    review.passed = review.overallScore >= 70;

    // Safe logging with fallback
    try {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('info', `[CodeReviewChecklist] Code review completed for ${serviceName}`, {
          score: review.overallScore,
          passed: review.passed,
          issuesCount: review.issues.length
        });
      } else {
        console.log(`[CodeReviewChecklist] Code review completed for ${serviceName}. LoggerService not available.`, {
          score: review.overallScore,
          passed: review.passed,
          issuesCount: review.issues.length
        });
      }
    } catch (error) {
      console.warn('[CodeReviewChecklist] Failed to log code review result.', { error: error.message });
    }

    return review;
  },

  /**
   * Verifica qualidade da documentação
   * @param {Object} serviceObject - Objeto do serviço
   * @returns {Object} Resultado da verificação de documentação
   */
  checkDocumentation: function(serviceObject) {
    var check = {
      category: 'Documentação',
      score: 0,
      issues: [],
      recommendations: [],
      details: {}
    };

    var functionsWithDocs = 0;
    var totalFunctions = 0;

    // Verificar funções do serviço
    for (var [key, value] of Object.entries(serviceObject)) {
      if (typeof value === 'function') {
        totalFunctions++;
        var funcString = value.toString();
        
        // Verificar JSDoc
        if (funcString.includes('/**') && funcString.includes('*/')) {
          functionsWithDocs++;
          
          // Verificar qualidade da documentação
          if (!funcString.includes('@param') && funcString.includes('function(')) {
            check.issues.push(`Função '${key}' não documenta parâmetros`);
          }
          if (!funcString.includes('@returns')) {
            check.issues.push(`Função '${key}' não documenta retorno`);
          }
        } else {
          check.issues.push(`Função '${key}' não possui documentação JSDoc`);
        }
      }
    }

    // Calcular pontuação
    var docCoverage = totalFunctions > 0 ? (functionsWithDocs / totalFunctions) * 100 : 100;
    check.score = Math.round(docCoverage);
    check.details.coverage = `${functionsWithDocs}/${totalFunctions} funções documentadas`;

    // Recomendações
    if (check.score < 80) {
      check.recommendations.push('Adicionar documentação JSDoc para todas as funções públicas');
    }
    if (check.score < 50) {
      check.recommendations.push('Prioridade ALTA: Documentação crítica ausente');
    }

    return check;
  },

  /**
   * Verifica tratamento de erros
   * @param {Object} serviceObject - Objeto do serviço
   * @returns {Object} Resultado da verificação de tratamento de erros
   */
  checkErrorHandling: function(serviceObject) {
    var check = {
      category: 'Tratamento de Erros',
      score: 0,
      issues: [],
      recommendations: [],
      details: {}
    };

    var functionsWithTryCatch = 0;
    var totalFunctions = 0;
    var usesQAStandards = false;

    for (var [key, value] of Object.entries(serviceObject)) {
      if (typeof value === 'function') {
        totalFunctions++;
        var funcString = value.toString();
        
        // Verificar try-catch
        if (funcString.includes('try') && funcString.includes('catch')) {
          functionsWithTryCatch++;
          
          // Verificar uso de QAStandards
          if (funcString.includes('QAStandards.handleError')) {
            usesQAStandards = true;
          } else {
            check.issues.push(`Função '${key}' não usa QAStandards.handleError`);
          }
        } else {
          check.issues.push(`Função '${key}' não possui tratamento de erro`);
        }
      }
    }

    // Calcular pontuação
    var errorHandlingCoverage = totalFunctions > 0 ? (functionsWithTryCatch / totalFunctions) * 100 : 100;
    var score = Math.round(errorHandlingCoverage);
    
    // Bonus por usar QAStandards
    if (usesQAStandards && score > 0) {
      score = Math.min(100, score + 10);
    }
    
    check.score = score;
    check.details.coverage = `${functionsWithTryCatch}/${totalFunctions} funções com tratamento de erro`;
    check.details.usesQAStandards = usesQAStandards;

    // Recomendações
    if (!usesQAStandards) {
      check.recommendations.push('Usar QAStandards.handleError para tratamento consistente de erros');
    }
    if (check.score < 70) {
      check.recommendations.push('Implementar tratamento de erro em todas as funções críticas');
    }

    return check;
  },

  /**
   * Verifica padrões de logging
   * @param {Object} serviceObject - Objeto do serviço
   * @returns {Object} Resultado da verificação de logging
   */
  checkLogging: function(serviceObject) {
    var check = {
      category: 'Logging',
      score: 0,
      issues: [],
      recommendations: [],
      details: {}
    };

    var functionsWithLogging = 0;
    var totalFunctions = 0;
    var usesLoggerService = false;
    var hasSafeLog = false;

    for (var [key, value] of Object.entries(serviceObject)) {
      if (typeof value === 'function') {
        totalFunctions++;
        var funcString = value.toString();
        
        // Verificar logging
        if (funcString.includes('LoggerService.logEvent')) {
          functionsWithLogging++;
          usesLoggerService = true;
        } else if (funcString.includes('console.log') || funcString.includes('Logger.log')) {
          functionsWithLogging++;
          check.issues.push(`Função '${key}' usa logging não padronizado`);
        }
        
        // Verificar safeLog depreciado
        if (funcString.includes('safeLog')) {
          hasSafeLog = true;
          check.issues.push(`Função '${key}' usa safeLog depreciado`);
        }
      }
    }

    // Calcular pontuação
    var loggingCoverage = totalFunctions > 0 ? (functionsWithLogging / totalFunctions) * 100 : 100;
    var score = Math.round(loggingCoverage * 0.8); // Base score
    
    if (usesLoggerService) score += 15;
    if (hasSafeLog) score -= 25;
    
    check.score = Math.max(0, Math.min(100, score));
    check.details.coverage = `${functionsWithLogging}/${totalFunctions} funções com logging`;
    check.details.usesLoggerService = usesLoggerService;
    check.details.hasSafeLog = hasSafeLog;

    // Recomendações
    if (hasSafeLog) {
      check.recommendations.push('CRÍTICO: Substituir todas as chamadas safeLog por LoggerService.logEvent');
    }
    if (!usesLoggerService) {
      check.recommendations.push('Usar LoggerService.logEvent para logging consistente');
    }

    return check;
  },

  /**
   * Verifica validação de entrada
   * @param {Object} serviceObject - Objeto do serviço
   * @returns {Object} Resultado da verificação de validação
   */
  checkValidation: function(serviceObject) {
    var check = {
      category: 'Validação',
      score: 0,
      issues: [],
      recommendations: [],
      details: {}
    };

    var functionsWithValidation = 0;
    var totalPublicFunctions = 0;
    var usesQAValidation = false;

    for (var [key, value] of Object.entries(serviceObject)) {
      if (typeof value === 'function' && !key.startsWith('_')) { // Funções públicas
        totalPublicFunctions++;
        var funcString = value.toString();
        
        // Verificar validação
        if (funcString.includes('QAStandards.validateInput')) {
          functionsWithValidation++;
          usesQAValidation = true;
        } else if (funcString.includes('validate') || funcString.includes('!params') || funcString.includes('typeof')) {
          functionsWithValidation++;
        } else {
          check.issues.push(`Função pública '${key}' não valida entrada`);
        }
      }
    }

    // Calcular pontuação
    var validationCoverage = totalPublicFunctions > 0 ? (functionsWithValidation / totalPublicFunctions) * 100 : 100;
    var score = Math.round(validationCoverage);
    
    if (usesQAValidation && score > 0) {
      score = Math.min(100, score + 10);
    }
    
    check.score = score;
    check.details.coverage = `${functionsWithValidation}/${totalPublicFunctions} funções públicas com validação`;
    check.details.usesQAValidation = usesQAValidation;

    // Recomendações
    if (!usesQAValidation) {
      check.recommendations.push('Usar QAStandards.validateInput para validação consistente');
    }
    if (check.score < 60) {
      check.recommendations.push('Implementar validação de entrada em funções públicas');
    }

    return check;
  },

  /**
   * Verifica convenções de nomenclatura
   * @param {Object} serviceObject - Objeto do serviço
   * @returns {Object} Resultado da verificação de nomenclatura
   */
  checkNamingConventions: function(serviceObject) {
    var check = {
      category: 'Nomenclatura',
      score: 85, // Score base alto, deduzir por problemas
      issues: [],
      recommendations: [],
      details: {}
    };

    var camelCaseRegex = /^[a-z][a-zA-Z0-9]*$/;
    var pascalCaseRegex = /^[A-Z][a-zA-Z0-9]*$/;

    for (var [key, value] of Object.entries(serviceObject)) {
      if (typeof value === 'function') {
        // Funções devem ser camelCase
        if (!camelCaseRegex.test(key) && !key.startsWith('_')) {
          check.issues.push(`Função '${key}' não segue padrão camelCase`);
          check.score -= 5;
        }
        
        // Funções privadas devem começar com _
        if (key.startsWith('_') && !camelCaseRegex.test(key.substring(1))) {
          check.issues.push(`Função privada '${key}' não segue padrão _camelCase`);
          check.score -= 3;
        }
      }
    }

    check.score = Math.max(0, check.score);
    check.details.functionsChecked = Object.keys(serviceObject).filter(k => typeof serviceObject[k] === 'function').length;

    // Recomendações
    if (check.issues.length > 0) {
      check.recommendations.push('Seguir convenções de nomenclatura: camelCase para funções, _camelCase para privadas');
    }

    return check;
  },

  /**
   * Verifica estrutura do código
   * @param {Object} serviceObject - Objeto do serviço
   * @returns {Object} Resultado da verificação de estrutura
   */
  checkCodeStructure: function(serviceObject) {
    var check = {
      category: 'Estrutura',
      score: 0,
      issues: [],
      recommendations: [],
      details: {}
    };

    var functionCount = Object.keys(serviceObject).filter(k => typeof serviceObject[k] === 'function').length;
    var publicFunctions = Object.keys(serviceObject).filter(k => typeof serviceObject[k] === 'function' && !k.startsWith('_')).length;
    var privateFunctions = functionCount - publicFunctions;

    // Pontuação baseada na estrutura
    var score = 70; // Base score

    // Bonus por ter funções privadas (boa separação)
    if (privateFunctions > 0) score += 10;
    
    // Bonus por não ter muitas funções públicas (boa encapsulação)
    if (publicFunctions <= 10) score += 10;
    else if (publicFunctions > 20) score -= 10;

    // Penalidade por ter poucas funções (pode indicar falta de modularização)
    if (functionCount < 3) score -= 15;

    check.score = Math.max(0, Math.min(100, score));
    check.details.totalFunctions = functionCount;
    check.details.publicFunctions = publicFunctions;
    check.details.privateFunctions = privateFunctions;

    // Recomendações
    if (publicFunctions > 15) {
      check.recommendations.push('Considerar quebrar o serviço em módulos menores');
    }
    if (privateFunctions === 0 && functionCount > 5) {
      check.recommendations.push('Considerar criar funções privadas para melhor encapsulamento');
    }

    return check;
  },

  /**
   * Gera relatório resumido de qualidade
   * @param {Object} review - Resultado da revisão compvara
   * @returns {string} Relatório formatado
   */
  generateSummaryReport: function(review) {
    var statusIcon = review.passed ? '✅' : '❌';
    var scoreColor = review.overallScore >= 80 ? '🟢' : review.overallScore >= 60 ? '🟡' : '🔴';
    
    var report = `\n${statusIcon} RELATÓRIO DE QUALIDADE - ${review.serviceName}\n`;
    report += `${scoreColor} Pontuação Geral: ${review.overallScore}/100\n`;
    report += `📅 Data: ${new Date(review.timestamp).toLocaleString('pt-BR')}\n\n`;
    
    report += `📊 CATEGORIAS:\n`;
    review.categories.forEach(category => {
      var icon = category.score >= 70 ? '✅' : category.score >= 50 ? '⚠️' : '❌';
      report += `  ${icon} ${category.category}: ${category.score}/100\n`;
    });
    
    if (review.issues.length > 0) {
      report += `\n🚨 ISSUES (${review.issues.length}):\n`;
      review.issues.slice(0, 10).forEach((issue, index) => {
        report += `  ${index + 1}. ${issue}\n`;
      });
      if (review.issues.length > 10) {
        report += `  ... e mais ${review.issues.length - 10} issues\n`;
      }
    }
    
    if (review.recommendations.length > 0) {
      report += `\n💡 RECOMENDAÇÕES (${review.recommendations.length}):\n`;
      review.recommendations.slice(0, 5).forEach((rec, index) => {
        report += `  ${index + 1}. ${rec}\n`;
      });
    }
    
    return report;
  }
};

/**
 * Função utilitária para revisar um serviço específico
 * @param {string} serviceName - Nome do serviço
 * @returns {Object} Resultado da revisão
 */
function reviewService(serviceName) {
  try {
    if (typeof serviceName !== 'string' || !serviceName) {
      throw new Error('Nome do serviço inválido ou não fornecido.');
    }
    var serviceObject = this[serviceName];
    if (typeof serviceObject === 'undefined') {
      throw new Error(`Serviço '${serviceName}' não encontrado ou não está no escopo global.`);
    }
    
    var review = CodeReviewChecklist.runFullReview(serviceName, serviceObject);
    var report = CodeReviewChecklist.generateSummaryReport(review);
    
    console.log(report);
    return review;
    
  } catch (error) {
    return QAStandards.handleError(error, 'CodeReviewChecklist', 'reviewService', { serviceName });
  }
}

/**
 * Revisa todos os serviços principais do SIG-TE
 * @returns {Object} Resultado da revisão de todos os serviços
 */
function reviewAllServices() {
  var services = [
    'DropdownService', 'DataService', 'LoggerService', 
    'ValidationService', 'GeminiService', 'ActionProcessor'
  ];
  
  var results = {
    timestamp: new Date().toISOString(),
    services: [],
    overallStats: {
      totalServices: services.length,
      passedServices: 0,
      averageScore: 0,
      totalIssues: 0
    }
  };

  var totalScore = 0;

  services.forEach(serviceName => {
    try {
      var serviceObject = this[serviceName]; // Use safer access method
      if (serviceObject) {
        var review = CodeReviewChecklist.runFullReview(serviceName, serviceObject);
        results.services.push(review);
        
