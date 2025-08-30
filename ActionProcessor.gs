  /**
 * ActionProcessor - implementação mínima e estável
 * Repara arquivo corrompido e fornece funções utilitárias seguras.
 */

// Helper central de erro (mantém compatibilidade com padrões anteriores)
function createErrorResponse(message, code) {
  try {
    if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
      LoggerService.logEvent('ERROR', 'ActionProcessor.createErrorResponse', message, { code: code || 'ERROR' });
    }
  } catch (e) {
    // fallback silencioso
  }
  return { success: false, message: String(message), error: code || 'ERROR' };
}

// Carregar dados de uma entidade pelo DataService com checagens seguras
function getEntityData(entity) {
  try {
    if (!entity) return createErrorResponse('Parâmetro entity é obrigatório', 'VALIDATION_ERROR');

    if (typeof DataService !== 'undefined' && DataService.getByEntity) {
      const res = DataService.getByEntity(entity);
      if (res && res.success) return res;
      return createErrorResponse(`Falha ao obter dados da entidade '${entity}'`, 'ENTITY_ERROR');
    }
    return createErrorResponse(`Carregamento da entidade '${entity}' não disponível`, 'LOAD_UNAVAILABLE');
  } catch (error) {
    return createErrorResponse(`Erro ao carregar entidade '${entity}': ${error && error.message ? error.message : error}`, 'ENTITY_ERROR');
  }
}

// Salvar dados de uma entidade com checagens seguras
function saveEntityData(entity, data) {
  try {
    if (!entity) return createErrorResponse('Parâmetro entity é obrigatório', 'VALIDATION_ERROR');
    if (typeof DataService !== 'undefined' && DataService.saveEntityData) {
      return DataService.saveEntityData(entity, data);
    }
    return createErrorResponse(`Salvamento da entidade '${entity}' não disponível`, 'SAVE_UNAVAILABLE');
  } catch (error) {
    return createErrorResponse(`Erro ao salvar entidade '${entity}': ${error && error.message ? error.message : error}`, 'SAVE_ERROR');
  }
}

// Status básico do sistema para diagnóstico rápido
function getSystemStatus() {
  try {
    const status = {
      timestamp: new Date().toISOString(),
      version: '2.0.0',
      services: {},
      overall: 'HEALTHY'
    };

    const services = ['DataService', 'LoggerService', 'DropdownService', 'SearchManager', 'GeminiService', 'ValidationService'];
    services.forEach(name => {
      try {
        // evitar ReferenceError sem usar eval direto
        const available = (function () { try { return typeof this[name] !== 'undefined'; } catch (e) { return false; } }).call(this);
        status.services[name] = { available: available, status: available ? 'HEALTHY' : 'UNAVAILABLE' };
        if (!available) status.overall = 'DEGRADED';
      } catch (e) {
        status.services[name] = { available: false, status: 'UNAVAILABLE', error: e && e.message };
        status.overall = 'DEGRADED';
      }
    });

    return { success: true, data: status };
  } catch (error) {
    return createErrorResponse('Erro ao verificar status do sistema', 'STATUS_ERROR');
  }
}

// Inicialização simples (opcional) para compatibilidade
function initializeActionProcessor() {
  try {
    if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
      LoggerService.logEvent('INFO', 'ActionProcessor.initialize', 'ActionProcessor inicializado');
    }
    return { success: true, initialized: true };
  } catch (error) {
    return createErrorResponse('Falha ao inicializar ActionProcessor', 'INIT_ERROR');
  }
}
