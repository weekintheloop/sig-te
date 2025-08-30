/**
 * @fileoverview Serviço de Validação e Sanitização de Entrada para SIG-TE
 * Implementa validação robusta baseada nos padrões identificados
 * @version 2.0.0
 */

/**
 * Serviço de Validação de Entrada
 * Implementa validação e sanitização robusta para todos os inputs do sistema
 */
globalThis.InputValidationService = globalThis.InputValidationService || {

  // Padrões de validação baseados na análise do sistema
  VALIDATION_PATTERNS: {
    CPF: /^\d{3}\.\d{3}\.\d{3}-\d{2}$|^\d{11}$/,
    PHONE: /^(?:\+55\s?)?(?:\(\d{2}\)\s?|\d{2}\s?)(?:9\s?)?\d{4}[-\s]?\d{4}$/,
    EMAIL: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
    RA: /^[A-Z0-9]{6,12}$/,
    PLATE: /^[A-Z]{3}[-\s]?\d{4}$|^[A-Z]{3}[-\s]?\d[A-Z]\d{2}$/,
    NAME: /^[A-Za-zÀ-ÿ\s]{2,50}$/,
    ID_PATTERN: /^[A-Z0-9_-]{3,20}$/,
    GOOGLE_MAPS: /^https:\/\/(www\.)?google\.com\/maps/
  },

  // Configurações de validação
  CONFIG: {
    MAX_STRING_LENGTH: 500,
    MAX_TEXTAREA_LENGTH: 2000,
    MIN_PASSWORD_LENGTH: 8,
    MAX_FILE_SIZE: 10485760, // 10MB
    ALLOWED_FILE_TYPES: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'jpg', 'jpeg', 'png'],
    XSS_PATTERNS: [
      /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
      /javascript:/gi,
      /on\w+\s*=/gi,
      /<iframe/gi,
      /<object/gi,
      /<embed/gi
    ],
    SQL_INJECTION_PATTERNS: [
      /(\b(SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|EXEC)\b)/gi,
      /(UNION|OR|AND)\s+\d+\s*=\s*\d+/gi,
      /['";]/g
    ]
  },

  /**
   * Valida e sanitiza dados de entrada
   * @param {Object} data - Dados para validação
   * @param {Object} schema - Schema de validação
   * @returns {Object} Resultado da validação
   */
  validateAndSanitize(data, schema) {
    try {
      const result = {
        success: true,
        sanitizedData: {},
        errors: [],
        warnings: []
      };

      if (!data || typeof data !== 'object') {
        return {
          success: false,
          errors: ['Dados inválidos fornecidos'],
          sanitizedData: {}
        };
      }

      // Validar cada campo conforme schema
      for (const [fieldName, fieldSchema] of Object.entries(schema)) {
        const fieldValue = data[fieldName];
        const fieldResult = this.validateField(fieldName, fieldValue, fieldSchema);
        
        if (!fieldResult.success) {
          result.success = false;
          result.errors.push(...fieldResult.errors);
        } else {
          result.sanitizedData[fieldName] = fieldResult.sanitizedValue;
          if (fieldResult.warnings.length > 0) {
            result.warnings.push(...fieldResult.warnings);
          }
        }
      }

      // Verificar campos obrigatórios não fornecidos
      const requiredFields = Object.entries(schema)
        .filter(([_, fieldSchema]) => fieldSchema.required)
        .map(([fieldName, _]) => fieldName);

      const missingFields = requiredFields.filter(field => 
        !(field in data) || data[field] === null || data[field] === undefined || data[field] === ''
      );

      if (missingFields.length > 0) {
        result.success = false;
        result.errors.push(`Campos obrigatórios ausentes: ${missingFields.join(', ')}`);
      }

      this.logValidation(result, schema);
      return result;

    } catch (error) {
      this.logEvent('ERROR', 'Falha na validação de dados', { error: error.message });
      return {
        success: false,
        errors: ['Erro interno na validação'],
        sanitizedData: {}
      };
    }
  },

  /**
   * Valida um campo individual
   * @param {string} fieldName - Nome do campo
   * @param {any} value - Valor do campo
   * @param {Object} schema - Schema do campo
   * @returns {Object} Resultado da validação do campo
   */
  validateField(fieldName, value, schema) {
    const result = {
      success: true,
      sanitizedValue: value,
      errors: [],
      warnings: []
    };

    try {
      // Verificar se é obrigatório e está vazio
      if (schema.required && (value === null || value === undefined || value === '')) {
        result.success = false;
        result.errors.push(`Campo ${fieldName} é obrigatório`);
        return result;
      }

      // Se valor está vazio e não é obrigatório, retornar vazio
      if (value === null || value === undefined || value === '') {
        result.sanitizedValue = schema.type === 'string' ? '' : null;
        return result;
      }

      // Sanitização básica
      if (typeof value === 'string') {
        result.sanitizedValue = this.sanitizeString(value);
      }

      // Validação por tipo
      switch (schema.type) {
        case 'string':
          return this.validateString(fieldName, result.sanitizedValue, schema, result);
        case 'number':
          return this.validateNumber(fieldName, value, schema, result);
        case 'email':
          return this.validateEmail(fieldName, result.sanitizedValue, schema, result);
        case 'phone':
          return this.validatePhone(fieldName, result.sanitizedValue, schema, result);
        case 'cpf':
          return this.validateCPF(fieldName, result.sanitizedValue, schema, result);
        case 'date':
          return this.validateDate(fieldName, value, schema, result);
        case 'select':
          return this.validateSelect(fieldName, value, schema, result);
        case 'boolean':
          return this.validateBoolean(fieldName, value, schema, result);
        default:
          result.warnings.push(`Tipo de validação não reconhecido para ${fieldName}: ${schema.type}`);
          return result;
      }

    } catch (error) {
      result.success = false;
      result.errors.push(`Erro na validação do campo ${fieldName}: ${error.message}`);
      return result;
    }
  },

  /**
   * Valida campo string
   */
  validateString(fieldName, value, schema, result) {
    // Verificar comprimento
    if (schema.minLength && value.length < schema.minLength) {
      result.success = false;
      result.errors.push(`${fieldName} deve ter pelo menos ${schema.minLength} caracteres`);
    }

    const maxLength = schema.maxLength || this.CONFIG.MAX_STRING_LENGTH;
    if (value.length > maxLength) {
      result.success = false;
      result.errors.push(`${fieldName} não pode exceder ${maxLength} caracteres`);
    }

    // Verificar padrão
    if (schema.pattern) {
      const pattern = typeof schema.pattern === 'string' ? new RegExp(schema.pattern) : schema.pattern;
      if (!pattern.test(value)) {
        result.success = false;
        result.errors.push(`${fieldName} não atende ao formato esperado`);
      }
    }

    // Verificar XSS
    if (this.containsXSS(value)) {
      result.success = false;
      result.errors.push(`${fieldName} contém conteúdo potencialmente perigoso`);
    }

    // Verificar SQL Injection
    if (this.containsSQLInjection(value)) {
      result.success = false;
      result.errors.push(`${fieldName} contém padrões suspeitos`);
    }

    return result;
  },

  /**
   * Valida campo numérico
   */
  validateNumber(fieldName, value, schema, result) {
    const numValue = Number(value);
    
    if (isNaN(numValue)) {
      result.success = false;
      result.errors.push(`${fieldName} deve ser um número válido`);
      return result;
    }

    result.sanitizedValue = numValue;

    if (schema.min !== undefined && numValue < schema.min) {
      result.success = false;
      result.errors.push(`${fieldName} deve ser maior ou igual a ${schema.min}`);
    }

    if (schema.max !== undefined && numValue > schema.max) {
      result.success = false;
      result.errors.push(`${fieldName} deve ser menor ou igual a ${schema.max}`);
    }

    if (schema.integer && !Number.isInteger(numValue)) {
      result.success = false;
      result.errors.push(`${fieldName} deve ser um número inteiro`);
    }

    return result;
  },

  /**
   * Valida email
   */
  validateEmail(fieldName, value, schema, result) {
    if (!this.VALIDATION_PATTERNS.EMAIL.test(value)) {
      result.success = false;
      result.errors.push(`${fieldName} deve ser um email válido`);
    }

    result.sanitizedValue = value.toLowerCase().trim();
    return result;
  },

  /**
   * Valida telefone
   */
  validatePhone(fieldName, value, schema, result) {
    const cleanPhone = this.cleanPhone(value);
    
    if (!this.VALIDATION_PATTERNS.PHONE.test(value)) {
      result.success = false;
      result.errors.push(`${fieldName} deve ser um telefone válido`);
    }

    result.sanitizedValue = cleanPhone;
    return result;
  },

  /**
   * Valida CPF
   */
  validateCPF(fieldName, value, schema, result) {
    const cleanCPF = value.replace(/[^\d]/g, '');
    
    if (!this.isValidCPF(cleanCPF)) {
      result.success = false;
      result.errors.push(`${fieldName} deve ser um CPF válido`);
    }

    result.sanitizedValue = this.formatCPF(cleanCPF);
    return result;
  },

  /**
   * Valida data
   */
  validateDate(fieldName, value, schema, result) {
    const date = new Date(value);
    
    if (isNaN(date.getTime())) {
      result.success = false;
      result.errors.push(`${fieldName} deve ser uma data válida`);
      return result;
    }

    if (schema.minDate) {
      const minDate = new Date(schema.minDate);
      if (date < minDate) {
        result.success = false;
        result.errors.push(`${fieldName} deve ser posterior a ${minDate.toLocaleDateString()}`);
      }
    }

    if (schema.maxDate) {
      const maxDate = new Date(schema.maxDate);
      if (date > maxDate) {
        result.success = false;
        result.errors.push(`${fieldName} deve ser anterior a ${maxDate.toLocaleDateString()}`);
      }
    }

    result.sanitizedValue = date.toISOString().split('T')[0];
    return result;
  },

  /**
   * Valida campo select
   */
  validateSelect(fieldName, value, schema, result) {
    if (schema.options && !schema.options.includes(value)) {
      result.success = false;
      result.errors.push(`${fieldName} deve ser uma das opções válidas: ${schema.options.join(', ')}`);
    }

    return result;
  },

  /**
   * Valida campo boolean
   */
  validateBoolean(fieldName, value, schema, result) {
    if (typeof value === 'string') {
      const lowerValue = value.toLowerCase();
      if (['true', '1', 'sim', 'yes'].includes(lowerValue)) {
        result.sanitizedValue = true;
      } else if (['false', '0', 'não', 'nao', 'no'].includes(lowerValue)) {
        result.sanitizedValue = false;
      } else {
        result.success = false;
        result.errors.push(`${fieldName} deve ser um valor booleano válido`);
      }
    } else if (typeof value !== 'boolean') {
      result.success = false;
      result.errors.push(`${fieldName} deve ser um valor booleano`);
    }

    return result;
  },

  /**
   * Sanitiza string removendo caracteres perigosos
   */
  sanitizeString(value) {
    if (typeof value !== 'string') return value;
    
    return value
      .trim()
      .replace(/[\x00-\x1F\x7F]/g, '') // Remove caracteres de controle
      .replace(/\s+/g, ' ') // Normaliza espaços
      .substring(0, this.CONFIG.MAX_STRING_LENGTH); // Limita tamanho
  },

  /**
   * Verifica se string contém XSS
   */
  containsXSS(value) {
    return this.CONFIG.XSS_PATTERNS.some(pattern => pattern.test(value));
  },

  /**
   * Verifica se string contém SQL Injection
   */
  containsSQLInjection(value) {
    return this.CONFIG.SQL_INJECTION_PATTERNS.some(pattern => pattern.test(value));
  },

  /**
   * Limpa número de telefone
   */
  cleanPhone(phone) {
    return phone.replace(/[^\d]/g, '');
  },

  /**
   * Valida CPF usando algoritmo brasileiro
   */
  isValidCPF(cpf) {
    if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
    
    let sum = 0;
    for (let i = 0; i < 9; i++) {
      sum += parseInt(cpf.charAt(i)) * (10 - i);
    }
    let remainder = (sum * 10) % 11;
    if (remainder === 10 || remainder === 11) remainder = 0;
    if (remainder !== parseInt(cpf.charAt(9))) return false;
    
    sum = 0;
    for (let i = 0; i < 10; i++) {
      sum += parseInt(cpf.charAt(i)) * (11 - i);
    }
    remainder = (sum * 10) % 11;
    if (remainder === 10 || remainder === 11) remainder = 0;
    return remainder === parseInt(cpf.charAt(10));
  },

  /**
   * Formata CPF
   */
  formatCPF(cpf) {
    return cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  },

  /**
   * Schemas de validação para entidades do SIG-TE
   */
  getEntitySchema(entityType) {
    const schemas = {
      aluno: {
        Nome_Completo: { type: 'string', required: true, minLength: 2, maxLength: 100, pattern: this.VALIDATION_PATTERNS.NAME },
        RA: { type: 'string', required: true, pattern: this.VALIDATION_PATTERNS.RA },
        CPF: { type: 'cpf', required: true },
        Data_Nascimento: { type: 'date', required: true, maxDate: new Date().toISOString() },
        ID_Rota: { type: 'string', required: true },
        Status_Frequencia: { type: 'select', required: true, options: ['ATIVO', 'INATIVO', 'MATRICULADO', 'AFASTADO'] },
        Necessita_Acompanhante: { type: 'select', required: false, options: ['SIM', 'NAO'] },
        Endereco_Residencial: { type: 'string', required: false, maxLength: 200 }
      },
      
      monitor: {
        Nome_Completo: { type: 'string', required: true, minLength: 2, maxLength: 100, pattern: this.VALIDATION_PATTERNS.NAME },
        Celular_Monitor: { type: 'phone', required: true },
        ID_Rota_Atribuida: { type: 'string', required: false },
        Status: { type: 'select', required: true, options: ['ATIVO', 'INATIVO', 'LICENCA'] },
        Data_Contratacao: { type: 'date', required: false }
      },
      
      rota: {
        Nome_Rota: { type: 'string', required: true, minLength: 2, maxLength: 50 },
        Nome_Escola: { type: 'string', required: true },
        Turno: { type: 'select', required: true, options: ['MANHA', 'TARDE', 'NOITE'] },
        ID_Monitor: { type: 'string', required: false },
        ID_Onibus: { type: 'string', required: false },
        Capacidade_Maxima: { type: 'number', required: true, min: 1, max: 100, integer: true },
        Status_Rota: { type: 'select', required: true, options: ['ATIVA', 'INATIVA', 'MANUTENCAO'] }
      },
      
      secretario: {
        Nome_Secretario: { type: 'string', required: true, minLength: 2, maxLength: 100, pattern: this.VALIDATION_PATTERNS.NAME },
        Celular_Secretario: { type: 'phone', required: true },
        Email_Secretario: { type: 'email', required: false },
        Nome_Escola: { type: 'string', required: true },
        Status: { type: 'select', required: true, options: ['ATIVO', 'INATIVO', 'LICENCA'] }
      },
      
      frequencia: {
        Data_Frequencia: { type: 'date', required: true },
        ID_Rota: { type: 'string', required: true },
        ID_Monitor: { type: 'string', required: true },
        Periodo: { type: 'select', required: true, options: ['IDA', 'VOLTA'] },
        Status_Frequencia: { type: 'select', required: true, options: ['PRESENTE', 'AUSENTE', 'JUSTIFICADO'] }
      }
    };

    return schemas[entityType] || {};
  },

  /**
   * Log de validação
   */
  logValidation(result, schema) {
    try {
      if (!result.success) {
        this.logEvent('WARN', 'Validação falhou', {
          errors: result.errors,
          warnings: result.warnings,
          fieldsValidated: Object.keys(schema).length
        });
      }
    } catch (error) {
      // Falha silenciosa no log
    }
  },

  /**
   * Log de eventos com fallback
   */
  logEvent(level, message, metadata = {}) {
    try {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent(level, 'InputValidationService', message, metadata);
      } else {
        if (typeof Logger !== 'undefined' && Logger.log) {
          Logger.log(`${level}: InputValidationService: ${message} ${JSON.stringify(metadata)}`);
        } else if (typeof console !== 'undefined' && console.log) {
          console.log(`${level}: InputValidationService: ${message}`, metadata);
        }
      }
    } catch (e) {
      // silenciar erros de logging
    }
  }
  
}; // end InputValidationService
