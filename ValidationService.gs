/**
 * @file ValidationService_enhanced.gs
 * @description Serviço de validação aprimorado para o SIG-TE
 * Versão otimizada com validação em tempo real, regras customizáveis e feedback melhorado
 * @version 2.0.0
 */

var EnhancedValidationService = (function() {
  'use strict';

  // Configurações avançadas
  const VALIDATION_CONFIG = {
    VALIDATION_MODES: {
      STRICT: 'strict',      // Validação rigorosa
      NORMAL: 'normal',      // Validação padrão
      LENIENT: 'lenient'     // Validação permissiva
    },
    CACHE_DURATION: 5 * 60 * 1000, // 5 minutos
    MAX_VALIDATION_TIME: 5000,      // 5 segundos máximo
    ASYNC_VALIDATION_DELAY: 300,    // 300ms para validação assíncrona
    BATCH_SIZE: 100                 // Tamanho do lote para validação em massa
  };

  // Cache de validações e regras
  const validationCache = new Map();
  const customRules = new Map();
  const validationStats = {
    totalValidations: 0,
    successfulValidations: 0,
    failedValidations: 0,
    avgValidationTime: 0,
    cacheHits: 0
  };

  /**
   * Rule Engine - Motor de regras de validação
   */
  const RuleEngine = {
    // Regras básicas
    basicRules: {
      required: (value, params) => {
        const isEmpty = value === null || value === undefined || 
                       (typeof value === 'string' && value.trim() === '') ||
                       (Array.isArray(value) && value.length === 0);
        return {
          valid: !isEmpty,
          message: params.message || 'Este campo é obrigatório'
        };
      },

      minLength: (value, params) => {
        const length = value ? String(value).length : 0;
        return {
          valid: length >= params.min,
          message: params.message || `Mínimo de ${params.min} caracteres`
        };
      },

      maxLength: (value, params) => {
        const length = value ? String(value).length : 0;
        return {
          valid: length <= params.max,
          message: params.message || `Máximo de ${params.max} caracteres`
        };
      },

      pattern: (value, params) => {
        if (!value) return { valid: true };
        const regex = new RegExp(params.pattern);
        return {
          valid: regex.test(String(value)),
          message: params.message || 'Formato inválido'
        };
      },

      email: (value, params) => {
        if (!value) return { valid: true };
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return {
          valid: emailRegex.test(String(value)),
          message: params.message || 'Email inválido'
        };
      },

      phone: (value, params) => {
        if (!value) return { valid: true };
        const cleanPhone = String(value).replace(/\D/g, '');
        const isValid = cleanPhone.length >= 10 && cleanPhone.length <= 11;
        return {
          valid: isValid,
          message: params.message || 'Telefone inválido'
        };
      },

      cpf: (value, params) => {
        if (!value) return { valid: true };
        return {
          valid: this.validateCPF(String(value)),
          message: params.message || 'CPF inválido'
        };
      },

      numeric: (value, params) => {
        if (!value) return { valid: true };
        const num = Number(value);
        return {
          valid: !isNaN(num) && isFinite(num),
          message: params.message || 'Deve ser um número válido'
        };
      },

      range: (value, params) => {
        if (!value) return { valid: true };
        const num = Number(value);
        if (isNaN(num)) return { valid: false, message: 'Deve ser um número' };
        
        const min = params.min !== undefined ? params.min : -Infinity;
        const max = params.max !== undefined ? params.max : Infinity;
        
        return {
          valid: num >= min && num <= max,
          message: params.message || `Deve estar entre ${min} e ${max}`
        };
      },

      date: (value, params) => {
        if (!value) return { valid: true };
        const date = new Date(value);
        return {
          valid: !isNaN(date.getTime()),
          message: params.message || 'Data inválida'
        };
      },

      custom: (value, params) => {
        if (typeof params.validator !== 'function') {
          return { valid: false, message: 'Validador customizado inválido' };
        }
        
        try {
          const result = params.validator(value, params);
          return typeof result === 'boolean' ? 
            { valid: result, message: params.message || 'Valor inválido' } : 
            result;
        } catch (error) {
          return { valid: false, message: 'Erro na validação customizada' };
        }
      }
    },

    // Validação de CPF
    validateCPF(cpf) {
      const cleanCPF = cpf.replace(/\D/g, '');
      
      if (cleanCPF.length !== 11 || /^(\d)\1{10}$/.test(cleanCPF)) {
        return false;
      }

      let sum = 0;
      for (let i = 1; i <= 9; i++) {
        sum += parseInt(cleanCPF.substring(i - 1, i)) * (11 - i);
      }
      
      let remainder = (sum * 10) % 11;
      if (remainder === 10 || remainder === 11) remainder = 0;
      if (remainder !== parseInt(cleanCPF.substring(9, 10))) return false;

      sum = 0;
      for (let i = 1; i <= 10; i++) {
        sum += parseInt(cleanCPF.substring(i - 1, i)) * (12 - i);
      }
      
      remainder = (sum * 10) % 11;
      if (remainder === 10 || remainder === 11) remainder = 0;
      
      return remainder === parseInt(cleanCPF.substring(10, 11));
    },

    // Executar regra de validação
    executeRule(ruleName, value, params = {}) {
      const rule = this.basicRules[ruleName] || customRules.get(ruleName);
      
      if (!rule) {
        throw new Error(`Regra de validação '${ruleName}' não encontrada`);
      }

      return rule(value, params);
    },

    // Registrar regra customizada
    registerRule(name, validator) {
      if (typeof validator !== 'function') {
        throw new Error('Validador deve ser uma função');
      }
      
      customRules.set(name, validator);
      if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
        LoggerService.logEvent('info', '[ValidationService] Custom rule registered', {
          ruleName: name
        });
      }
    }
  };

  /**
   * Schema Validator - Validador de esquemas
   */
  const SchemaValidator = {
    // Esquemas predefinidos para entidades
    entitySchemas: {
      alunos: {
        RA_Aluno: [
          { rule: 'required' },
          { rule: 'pattern', pattern: '^[A-Z0-9]+$', message: 'RA deve conter apenas letras maiúsculas e números' }
        ],
        Nome_Completo: [
          { rule: 'required' },
          { rule: 'minLength', min: 3, message: 'Nome deve ter pelo menos 3 caracteres' },
          { rule: 'maxLength', max: 100 }
        ],
        CPF_Responsavel: [
          { rule: 'cpf' }
        ],
        Telefone_Responsavel: [
          { rule: 'phone' }
        ],
        Email_Responsavel: [
          { rule: 'email' }
        ],
        Status: [
          { rule: 'required' },
          { rule: 'custom', validator: (value) => ['ATIVO', 'INATIVO', 'MATRICULADO', 'AFASTADO'].includes(value) }
        ]
      },

      rotas: {
        ID_Rota: [
          { rule: 'required' },
          { rule: 'pattern', pattern: '^ROTA_\\d{3}$', message: 'ID da rota deve seguir o padrão ROTA_XXX' }
        ],
        Nome_Rota: [
          { rule: 'required' },
          { rule: 'minLength', min: 3 }
        ],
        Capacidade_Maxima: [
          { rule: 'required' },
          { rule: 'numeric' },
          { rule: 'range', min: 1, max: 100 }
        ]
      },

      monitores: {
        ID_Monitor: [
          { rule: 'required' }
        ],
        Nome_Completo: [
          { rule: 'required' },
          { rule: 'minLength', min: 3 }
        ],
        CPF: [
          { rule: 'cpf' }
        ],
        Telefone_Monitor: [
          { rule: 'required' },
          { rule: 'phone' }
        ],
        Email: [
          { rule: 'email' }
        ]
      },

      onibus: {
        ID_Onibus: [
          { rule: 'required' }
        ],
        Placa: [
          { rule: 'required' },
          { rule: 'pattern', pattern: '^[A-Z]{3}\\d{4}$|^[A-Z]{3}\\d[A-Z]\\d{2}$', message: 'Placa inválida' }
        ],
        Capacidade: [
          { rule: 'required' },
          { rule: 'numeric' },
          { rule: 'range', min: 10, max: 80 }
        ]
      }
    },

    // Validar objeto contra esquema
    validateSchema(data, schemaName, options = {}) {
      const schema = this.entitySchemas[schemaName];
      if (!schema) {
        throw new Error(`Esquema '${schemaName}' não encontrado`);
      }

      const results = {
        valid: true,
        errors: {},
        warnings: {},
        fieldResults: {}
      };

      Object.entries(schema).forEach(([fieldName, rules]) => {
        const fieldValue = data[fieldName];
        const fieldResult = this.validateField(fieldValue, rules, options);
        
        results.fieldResults[fieldName] = fieldResult;
        
        if (!fieldResult.valid) {
          results.valid = false;
          results.errors[fieldName] = fieldResult.errors;
        }
        
        if (fieldResult.warnings.length > 0) {
          results.warnings[fieldName] = fieldResult.warnings;
        }
      });

      return results;
    },

    // Validar campo individual
    validateField(value, rules, options = {}) {
      const result = {
        valid: true,
        errors: [],
        warnings: [],
        value: value
      };

      rules.forEach(ruleConfig => {
        try {
          const ruleResult = RuleEngine.executeRule(ruleConfig.rule, value, ruleConfig);
          
          if (!ruleResult.valid) {
            result.valid = false;
            result.errors.push(ruleResult.message);
          }
          
          if (ruleResult.warning) {
            result.warnings.push(ruleResult.warning);
          }
        } catch (error) {
          result.valid = false;
          result.errors.push(`Erro na validação: ${error.message}`);
        }
      });

      return result;
    }
  };

  /**
   * Real-time Validator - Validador em tempo real
   */
  const RealTimeValidator = {
    // Validação assíncrona com debounce
    async validateAsync(fieldName, value, rules, callback) {
      const validationId = `${fieldName}_${Date.now()}`;
      
      // Debounce
      setTimeout(async () => {
        try {
          const result = SchemaValidator.validateField(value, rules);
          callback(fieldName, result);
        } catch (error) {
          callback(fieldName, {
            valid: false,
            errors: [error.message],
            warnings: []
          });
        }
      }, VALIDATION_CONFIG.ASYNC_VALIDATION_DELAY);
    },

    // Validação de formulário completo
    validateForm(formData, schemaName, options = {}) {
      const startTime = Date.now();
      
      try {
        const result = SchemaValidator.validateSchema(formData, schemaName, options);
        
        // Adicionar métricas
        result.metadata = {
          validationTime: Date.now() - startTime,
          schemaName: schemaName,
          fieldCount: Object.keys(formData).length
        };

        // Atualizar estatísticas
        this.updateStats(result, Date.now() - startTime);

        return result;

      } catch (error) {
        if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
          LoggerService.logEvent('error', '[ValidationService] Form validation failed', {
            schemaName: schemaName,
            error: error.message
          });
        }

        return {
          valid: false,
          errors: { general: [error.message] },
          warnings: {},
          fieldResults: {}
        };
      }
    },

    updateStats(result, validationTime) {
      validationStats.totalValidations++;
      
      if (result.valid) {
        validationStats.successfulValidations++;
      } else {
        validationStats.failedValidations++;
      }
      
      validationStats.avgValidationTime = 
        (validationStats.avgValidationTime + validationTime) / 2;
    }
  };

  /**
   * Batch Validator - Validador em lote
   */
  const BatchValidator = {
    // Validar múltiplos registros
    async validateBatch(records, schemaName, options = {}) {
      const startTime = Date.now();
      
      try {
        if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
          LoggerService.logEvent('info', '[ValidationService] Starting batch validation', {
            recordCount: records.length,
            schemaName: schemaName
          });
        }

        const results = {
          totalRecords: records.length,
          validRecords: 0,
          invalidRecords: 0,
          results: [],
          summary: {
            commonErrors: new Map(),
            fieldErrorCounts: new Map()
          }
        };

        // Processar em lotes
        for (let i = 0; i < records.length; i += CONFIG.BATCH_SIZE) {
          const batch = records.slice(i, i + CONFIG.BATCH_SIZE);
          const batchResults = await this.processBatch(batch, schemaName, options);
          
          results.results.push(...batchResults);
          
          // Atualizar contadores
          batchResults.forEach(result => {
            if (result.valid) {
              results.validRecords++;
            } else {
              results.invalidRecords++;
              this.updateErrorSummary(result, results.summary);
            }
          });
        }

        const validationTime = Date.now() - startTime;
        if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
          LoggerService.logEvent('info', '[ValidationService] Batch validation completed', {
            totalRecords: results.totalRecords,
            validRecords: results.validRecords,
            invalidRecords: results.invalidRecords,
            validationTime: validationTime + 'ms'
          });
        }

        return {
          success: true,
          data: results,
          validationTime: validationTime + 'ms'
        };

      } catch (error) {
        if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
          LoggerService.logEvent('error', '[ValidationService] Batch validation failed', {
            error: error.message,
            stack: error.stack
          });
        }

        return {
          success: false,
          error: error.message,
          data: null
        };
      }
    },

    async processBatch(batch, schemaName, options) {
      return batch.map((record, index) => {
        try {
          const validationResult = SchemaValidator.validateSchema(record, schemaName, options);
          return {
            index: index,
            record: record,
            ...validationResult
          };
        } catch (error) {
          return {
            index: index,
            record: record,
            valid: false,
            errors: { general: [error.message] },
            warnings: {},
            fieldResults: {}
          };
        }
      });
    },

    updateErrorSummary(result, summary) {
      Object.entries(result.errors).forEach(([field, errors]) => {
        // Contar erros por campo
        const count = summary.fieldErrorCounts.get(field) || 0;
        summary.fieldErrorCounts.set(field, count + 1);

        // Contar erros comuns
        errors.forEach(error => {
          const count = summary.commonErrors.get(error) || 0;
          summary.commonErrors.set(error, count + 1);
        });
      });
    }
  };

  /**
   * Inicialização do serviço
   */
  function initialize() {
    try {
      if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
        LoggerService.logEvent('info', '[ValidationService] Initializing Enhanced Validation Service v2.0.0');
      }

      // Limpar cache
      validationCache.clear();

      // Registrar regras customizadas específicas do SIG-TE
      registerSigteRules();

      // Reset das estatísticas
      Object.assign(validationStats, {
        totalValidations: 0,
        successfulValidations: 0,
        failedValidations: 0,
        avgValidationTime: 0,
        cacheHits: 0
      });

      if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
        LoggerService.logEvent('info', '[ValidationService] Enhanced Validation Service initialized successfully');
      }

      return {
        success: true,
        message: 'Enhanced Validation Service v2.0.0 initialized',
        availableSchemas: Object.keys(SchemaValidator.entitySchemas),
        customRules: [...customRules.keys()]
      };

    } catch (error) {
      if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
        LoggerService.logEvent('error', '[ValidationService] Initialization failed', {
          error: error.message,
          stack: error.stack
        });
      }

      return {
        success: false,
        message: 'Validation Service initialization failed: ' + error.message
      };
    }
  }

  /**
   * Validar dados de entidade
   */
  function validateEntityData(entityType, data, options = {}) {
    const startTime = Date.now();
    validationStats.totalValidations++;

    try {
      // Verificar cache
      const cacheKey = `validation_${entityType}_${JSON.stringify(data)}`;
      const cached = validationCache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < CONFIG.CACHE_DURATION) {
        validationStats.cacheHits++;
        return {
          success: true,
          ...cached.result,
          fromCache: true,
          responseTime: Date.now() - startTime
        };
      }

      // Executar validação
      const validationResult = RealTimeValidator.validateForm(data, entityType, options);

      // Cache do resultado
      validationCache.set(cacheKey, {
        result: validationResult,
        timestamp: Date.now()
      });

      const responseTime = Date.now() - startTime;
      if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
        LoggerService.logEvent('info', '[ValidationService] Entity validation completed', {
          entityType: entityType,
          valid: validationResult.valid,
          errorCount: Object.keys(validationResult.errors).length,
          responseTime: responseTime + 'ms'
        });
      }

      return {
        success: true,
        ...validationResult,
        fromCache: false,
        responseTime: responseTime
      };

    } catch (error) {
      const responseTime = Date.now() - startTime;
      if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
        LoggerService.logEvent('error', '[ValidationService] Entity validation failed', {
          entityType: entityType,
          error: error.message,
          stack: error.stack,
          responseTime: responseTime + 'ms'
        });
      }

      return {
        success: false,
        valid: false,
        errors: { general: [error.message] },
        warnings: {},
        fieldResults: {},
        responseTime: responseTime
      };
    }
  }

  /**
   * Validar campo individual
   */
  function validateField(fieldName, value, rules, options = {}) {
    try {
      const result = SchemaValidator.validateField(value, rules, options);
      
      if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
        LoggerService.logEvent('info', '[ValidationService] Field validation completed', {
          fieldName: fieldName,
          valid: result.valid,
          errorCount: result.errors.length
        });
      }

      return {
        success: true,
        fieldName: fieldName,
        ...result
      };

    } catch (error) {
      if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
        LoggerService.logEvent('error', '[ValidationService] Field validation failed', {
          fieldName: fieldName,
          error: error.message
        });
      }

      return {
        success: false,
        fieldName: fieldName,
        valid: false,
        errors: [error.message],
        warnings: []
      };
    }
  }

  /**
   * Registrar regras customizadas específicas do SIG-TE
   */
  function registerSigteRules() {
    // Regra para validar ID de rota
    RuleEngine.registerRule('rotaId', (value, params) => {
      if (!value) return { valid: true };
      const pattern = /^ROTA_\d{3}$/;
      return {
        valid: pattern.test(value),
        message: 'ID da rota deve seguir o padrão ROTA_XXX (ex: ROTA_001)'
      };
    });

    // Regra para validar RA de aluno
    RuleEngine.registerRule('raAluno', (value, params) => {
      if (!value) return { valid: true };
      const pattern = /^[A-Z0-9]{6,12}$/;
      return {
        valid: pattern.test(value),
        message: 'RA deve conter 6-12 caracteres alfanuméricos maiúsculos'
      };
    });

    // Regra para validar placa de veículo
    RuleEngine.registerRule('placa', (value, params) => {
      if (!value) return { valid: true };
      const oldPattern = /^[A-Z]{3}\d{4}$/;
      const newPattern = /^[A-Z]{3}\d[A-Z]\d{2}$/;
      return {
        valid: oldPattern.test(value) || newPattern.test(value),
        message: 'Placa deve seguir o formato ABC1234 ou ABC1D23'
      };
    });

    // Regra para validar capacidade de veículo
    RuleEngine.registerRule('capacidadeVeiculo', (value, params) => {
      if (!value) return { valid: true };
      const num = Number(value);
      const isValid = !isNaN(num) && num >= 10 && num <= 80;
      return {
        valid: isValid,
        message: 'Capacidade deve estar entre 10 e 80 passageiros'
      };
    });

    // Regra para validar status do sistema
    RuleEngine.registerRule('statusSistema', (value, params) => {
      if (!value) return { valid: true };
      const validStatuses = ['ATIVO', 'INATIVO', 'MATRICULADO', 'AFASTADO', 'TRANSFERIDO'];
      return {
        valid: validStatuses.includes(value.toUpperCase()),
        message: `Status deve ser um dos seguintes: ${validStatuses.join(', ')}`
      };
    });

    if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
      LoggerService.logEvent('info', '[ValidationService] SIG-TE custom rules registered');
    }
  }

  /**
   * Obter estatísticas do serviço
   */
  function getValidationStats() {
    return {
      ...validationStats,
      cache: {
        size: validationCache.size,
        hitRate: validationStats.totalValidations > 0 ? 
          (validationStats.cacheHits / validationStats.totalValidations) * 100 : 0
      },
      customRules: [...customRules.keys()],
      availableSchemas: Object.keys(SchemaValidator.entitySchemas)
    };
  }

  /**
   * Limpar cache de validação
   */
  function clearValidationCache() {
    validationCache.clear();
    if (typeof LoggerService !== 'undefined' && LoggerService && typeof LoggerService.logEvent === 'function') {
      LoggerService.logEvent('info', '[ValidationService] Validation cache cleared');
    }
  }

  // Interface pública
  return {
    initialize,
    validateEntityData,
    validateField,
    
    // Validação em lote
    validateBatch: BatchValidator.validateBatch,
    
    // Validação em tempo real
    validateAsync: RealTimeValidator.validateAsync,
    
    // Gerenciamento de regras
    registerRule: RuleEngine.registerRule,
    
    // Utilitários
    clearCache: clearValidationCache,
    getStats: getValidationStats,
    
    // Compatibilidade com ValidationService original
    validateRequiredFields: (data, fields) => {
      const rules = fields.map(field => ({ [field]: [{ rule: 'required' }] }));
      const schema = Object.assign({}, ...rules);
      return SchemaValidator.validateSchema(data, schema);
    },
    
    validateAndCleanPhone: (phone) => {
      const result = RuleEngine.executeRule('phone', phone);
      return {
        success: result.valid,
        cleanPhone: result.valid ? phone.replace(/\D/g, '') : null,
        message: result.message
      };
    },
    
    validateCPF: (cpf) => {
      const result = RuleEngine.executeRule('cpf', cpf);
      return {
        success: result.valid,
        message: result.message
      };
    }
  };
})();

// Alias para compatibilidade
var ValidationService = EnhancedValidationService;

