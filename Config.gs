/**
 * @file Config.gs
 * @description Configuração centralizada avançada para o sistema SIG-TE
 * @version 2.0.0
 * @author SIG-TE Team
 */

const CONFIG = {
  // Identificação do sistema
  SYSTEM: {
    NAME: 'SIG-TE',
    VERSION: '2.0.0',
    DESCRIPTION: 'Sistema Integrado de Gestão de Transporte Escolar',
    AUTHOR: 'SIG-TE Team',
    BUILD_DATE: '2025-01-28',
    ENVIRONMENT: 'production' // production, development, testing
  },

  // Configuração da planilha principal
  SPREADSHEET_ID: '1MUicvHE1UAw3Q7W5d0YOLHLM5_6MOfM8w3Rq2fkHYl0',
  
  // Configurações de inicialização
  INITIALIZATION: {
    MAX_RETRY_ATTEMPTS: 3,
    RETRY_DELAY_MS: 1000,
    TIMEOUT_MS: 30000,
    HEALTH_CHECK_INTERVAL_MS: 300000, // 5 minutos
    CRITICAL_SERVICES_REQUIRED: true,
    ENABLE_FALLBACK_MODE: true,
    LOG_INITIALIZATION_DETAILS: false
  },

  // Configurações de performance
  PERFORMANCE: {
    MAX_BATCH_SIZE: 100,
    CACHE_DURATION_MS: 300000, // 5 minutos
    MAX_EXECUTION_TIME_MS: 30000,
    ENABLE_CACHING: true,
    ENABLE_COMPRESSION: false,
    MAX_MEMORY_USAGE_MB: 100
  },

  // Configurações de segurança
  SECURITY: {
    ENABLE_AUTHENTICATION: true,
    SESSION_TIMEOUT_MS: 3600000, // 1 hora
    MAX_LOGIN_ATTEMPTS: 5,
    LOCKOUT_DURATION_MS: 900000, // 15 minutos
    ENABLE_AUDIT_LOG: true,
    REQUIRE_HTTPS: true
  },

  // Configurações de UI/UX
  UI: {
    THEME: {
      PRIMARY_COLOR: '#3498db',
      SECONDARY_COLOR: '#2ecc71',
      DANGER_COLOR: '#e74c3c',
      WARNING_COLOR: '#f39c12',
      SUCCESS_COLOR: '#27ae60',
      DARK_COLOR: '#34495e'
    },
    MOBILE: {
      BREAKPOINT: 480,
      TOUCH_TARGET_SIZE: 44,
      FONT_SIZE_MIN: 16
    },
    NOTIFICATIONS: {
      DURATION_SUCCESS: 3000,
      DURATION_ERROR: 5000,
      DURATION_WARNING: 4000,
      POSITION: 'top-right'
    }
  },

  // Configurações de API e integrações
  API: {
    GEMINI: {
      ENABLED: true,
      MAX_TOKENS: 1000,
      TEMPERATURE: 0.7,
      TIMEOUT_MS: 10000
    },
    MAPS: {
      ENABLED: false,
      API_KEY: null // Configurar se necessário
    }
  },

  // Mensagens de erro padronizadas
  ERROR_MESSAGES: {
    INITIALIZATION_FAILED: 'Falha na inicialização do sistema',
    SERVICE_UNAVAILABLE: 'Serviço temporariamente indisponível',
    AUTHENTICATION_FAILED: 'Falha na autenticação',
    VALIDATION_ERROR: 'Erro de validação de dados',
    PERMISSION_DENIED: 'Permissão negada',
    DATA_NOT_FOUND: 'Dados não encontrados',
    NETWORK_ERROR: 'Erro de conexão',
    TIMEOUT_ERROR: 'Tempo limite excedido',
    UNKNOWN_ERROR: 'Erro desconhecido'
  },

  // Configurações de logging
  LOGGING: {
    LEVELS: ['DEBUG', 'INFO', 'WARN', 'ERROR'],
    DEFAULT_LEVEL: 'INFO',
    MAX_LOG_SIZE: 1000,
    ENABLE_CONSOLE: false,
    ENABLE_SPREADSHEET: true,
    ROTATION_DAYS: 30
  },

  // Configurações de backup
  BACKUP: {
    ENABLED: true,
    FREQUENCY_HOURS: 24,
    RETENTION_DAYS: 30,
    INCLUDE_LOGS: false,
    COMPRESS: true
  }
};

/**
 * Função para validar a configuração do sistema
 * @returns {Object} Resultado da validação
 */
function validateConfig() {
  const validation = {
    valid: true,
    errors: [],
    warnings: []
  };

  const addError = (message) => {
    validation.errors.push(message);
    validation.valid = false;
  };

  const addWarning = (message) => {
    validation.warnings.push(message);
  };

  try {
    // 1. Validação do Core
    if (!CONFIG.SPREADSHEET_ID || CONFIG.SPREADSHEET_ID.length < 20) {
      addError('SPREADSHEET_ID inválido ou ausente.');
    }
    if (!CONFIG.SYSTEM.NAME || !CONFIG.SYSTEM.VERSION) {
      addError('Informações do sistema (SYSTEM) incompletas.');
    }
    if (!['production', 'development', 'testing'].includes(CONFIG.SYSTEM.ENVIRONMENT)) {
      addWarning(`ENVIRONMENT ('${CONFIG.SYSTEM.ENVIRONMENT}') não é um valor padrão.`);
    }

    // 2. Validação de Segurança
    if (CONFIG.SECURITY.ENABLE_AUTHENTICATION && CONFIG.SECURITY.SESSION_TIMEOUT_MS < 60000) {
      addWarning('SESSION_TIMEOUT_MS de segurança está muito baixo.');
    }

    // 3. Validação de APIs
    if (CONFIG.API.GEMINI.ENABLED && CONFIG.API.GEMINI.MAX_TOKENS < 100) {
      addWarning('API.GEMINI.MAX_TOKENS parece muito baixo.');
    }
    if (CONFIG.API.MAPS.ENABLED && !CONFIG.API.MAPS.API_KEY) {
      addError('API de Mapas está habilitada, mas a API_KEY não foi fornecida.');
    }

    // 4. Validação de Logging
    if (!CONFIG.LOGGING.LEVELS.includes(CONFIG.LOGGING.DEFAULT_LEVEL)) {
      addError(`DEFAULT_LEVEL ('${CONFIG.LOGGING.DEFAULT_LEVEL}') de logging não é um nível válido.`);
    }
    // Note: A validação de LOGS sheet foi removida daqui pois a responsabilidade agora é do SchemaService

  } catch (error) {
    addError(`Erro fatal durante a validação da configuração: ${error.message}`);
  }

  return validation;
}

/**
 * Obtém configuração específica com fallback
 * @param {string} path - Caminho da configuração (ex: 'PERFORMANCE.MAX_BATCH_SIZE')
 * @param {*} defaultValue - Valor padrão se não encontrado
 * @returns {*} Valor da configuração
 */
function getConfig(path, defaultValue = null) {
  try {
    const keys = path.split('.');
    let value = CONFIG;
    
    for (const key of keys) {
      if (value && typeof value === 'object' && key in value) {
        value = value[key];
      } else {
        return defaultValue;
      }
    }
    
    return value;
  } catch (error) {
    return defaultValue;
  }
}

/**
 * Obtém informações do sistema
 * @returns {Object} Informações do sistema
 */
function getSystemInfo() {
  return {
    ...CONFIG.SYSTEM,
    configValid: validateConfig().valid,
    timestamp: new Date().toISOString(),
  };
}
