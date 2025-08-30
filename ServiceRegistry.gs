/**
 * @file ServiceRegistry.gs
 * @description Registro centralizado de serviços para a inicialização do sistema.
 *              Fornece uma única fonte de verdade com referências, validadores e meta
 *              informações sobre os serviços que compõem a aplicação SIG-TE.
 * @version 1.0.0
 *
 * Uso:
 *   - InitializationService agora tenta obter a configuração de inicialização
 *     chamando `getServiceRegistry()`. Se presente, essa configuração substitui
 *     o bloco embutido em InitializationService.
 *
 * Benefícios:
 *   - Unifica todos os serviços associados à inicialização em um único componente.
 *   - Permite extender/registrar serviços adicionais dinamicamente (via registerService).
 *   - Facilita testes e manutenção.
 */

/* global LoggerService, CONFIG, DataService, EnhancedDataService,
   DropdownService, ValidationService, AuthService, NotificationService,
   AIIntegrationService, GeminiService, ChatbotService */
var ServiceRegistry = ServiceRegistry || (function () {

  // Registro interno (pode ser extendido em tempo de execução por registerService)
  var _registry = {
    CRITICAL_SERVICES: [],
    IMPORTANT_SERVICES: [],
    OPTIONAL_SERVICES: [],
    MAX_TOTAL_INIT_TIME: 30000,
    HEALTH_CHECK_INTERVAL: 300000,
    RETRY_DELAY: 1000
  };

  /**
   * Monta a configuração padrão baseada nos serviços conhecidos no projeto.
   * Usamos closures para avaliar a existência do serviço em tempo de execução,
   * mantendo compatibilidade com o ambiente GAS.
   */
  function _buildDefaultRegistry() {
    return {
      CRITICAL_SERVICES: [
        {
          name: 'CONFIG',
          service: function () { return (typeof CONFIG !== 'undefined' ? CONFIG : null); },
          validator: function (service) { return service && service.SPREADSHEET_ID; },
          timeout: 2000,
          retries: 2
        },
        {
          name: 'LoggerService',
          service: function () { return (typeof LoggerService !== 'undefined' ? LoggerService : null); },
          validator: function (s) { return s && typeof s.logEvent === 'function'; },
          timeout: 3000,
          retries: 2
        },
        {
          name: 'DataService',
          service: function () {
            return (typeof DataService !== 'undefined' ? DataService :
                    (typeof EnhancedDataService !== 'undefined' ? EnhancedDataService : null));
          },
          validator: function (s) { return s && (typeof s.getEntityData === 'function' || typeof s.getByEntity === 'function' || typeof s.initialize === 'function'); },
          timeout: 5000,
          retries: 3
        }
      ],

      IMPORTANT_SERVICES: [
        {
          name: 'DropdownService',
          service: function () { return (typeof DropdownService !== 'undefined' ? DropdownService : null); },
          validator: function (s) { return s && typeof s.getDropdownData === 'function'; },
          timeout: 4000,
          retries: 2
        },
        {
          name: 'ValidationService',
          service: function () { return (typeof ValidationService !== 'undefined' ? ValidationService : null); },
          validator: function (s) { return s && typeof s.validateEntityData === 'function'; },
          timeout: 3000,
          retries: 2
        },
        {
          name: 'AuthService',
          service: function () { return (typeof AuthService !== 'undefined' ? AuthService : null); },
          validator: function (s) { return s && typeof s.authenticate === 'function'; },
          timeout: 3000,
          retries: 2
        }
      ],

      OPTIONAL_SERVICES: [
        {
          name: 'NotificationService',
          service: function () { return (typeof NotificationService !== 'undefined' ? NotificationService : null); },
          validator: function (s) { return s && typeof s.showNotification === 'function'; },
          timeout: 2000,
          retries: 1
        },
        {
          name: 'AIIntegrationService',
          service: function () { return (typeof AIIntegrationService !== 'undefined' ? AIIntegrationService : null); },
          validator: function (s) { return s && typeof s.processQuery === 'function'; },
          timeout: 5000,
          retries: 1
        },
        {
          name: 'GeminiService',
          service: function () { return (typeof GeminiService !== 'undefined' ? GeminiService : null); },
          validator: function (s) { return s && typeof s.generateResponse === 'function'; },
          timeout: 4000,
          retries: 1
        },
        {
          name: 'ChatbotService',
          service: function () { return (typeof ChatbotService !== 'undefined' ? ChatbotService : null); },
          validator: function (s) { return s && typeof s.processQuery === 'function'; },
          timeout: 3000,
          retries: 1
        }
      ],

      // Defaults for timing / policy (podem ser sobrescritos por CONFIG ou registerService)
      MAX_TOTAL_INIT_TIME: 30000,
      HEALTH_CHECK_INTERVAL: 300000,
      RETRY_DELAY: 1000
    };
  }

  /**
   * Retorna a configuração consolidada para a inicialização.
   * Se foi feita alguma alteração via registerService, _registry prevalece.
   */
  function getServiceRegistry() {
    // Se já tiver sido customizado, merge com defaults para garantir chaves faltantes
    var defaults = _buildDefaultRegistry();
    var merged = {
      CRITICAL_SERVICES: (_registry.CRITICAL_SERVICES && _registry.CRITICAL_SERVICES.length) ? _registry.CRITICAL_SERVICES : defaults.CRITICAL_SERVICES,
      IMPORTANT_SERVICES: (_registry.IMPORTANT_SERVICES && _registry.IMPORTANT_SERVICES.length) ? _registry.IMPORTANT_SERVICES : defaults.IMPORTANT_SERVICES,
      OPTIONAL_SERVICES: (_registry.OPTIONAL_SERVICES && _registry.OPTIONAL_SERVICES.length) ? _registry.OPTIONAL_SERVICES : defaults.OPTIONAL_SERVICES,
      MAX_TOTAL_INIT_TIME: typeof _registry.MAX_TOTAL_INIT_TIME === 'number' ? _registry.MAX_TOTAL_INIT_TIME : defaults.MAX_TOTAL_INIT_TIME,
      HEALTH_CHECK_INTERVAL: typeof _registry.HEALTH_CHECK_INTERVAL === 'number' ? _registry.HEALTH_CHECK_INTERVAL : defaults.HEALTH_CHECK_INTERVAL,
      RETRY_DELAY: typeof _registry.RETRY_DELAY === 'number' ? _registry.RETRY_DELAY : defaults.RETRY_DELAY
    };
    return merged;
  }

  /**
   * Permite registrar (ou sobrescrever) serviços na registry em tempo de execução.
   * Chamadas típicas:
   *   registerService({ group: 'CRITICAL_SERVICES', config: {...} })
   *   registerService({ group: 'OPTIONAL_SERVICES', configs: [ {...}, {...} ] })
   */
  function registerService(options) {
    try {
      if (!options || !options.group || !options.config) {
        throw new Error('Opções inválidas para registerService');
      }
      var group = options.group;
      if (!Array.isArray(_registry[group])) {
        _registry[group] = [];
      }
      if (options.prepend) {
        _registry[group].unshift(options.config);
      } else {
        _registry[group].push(options.config);
      }
      return { success: true };
    } catch (e) {
      _safeLog('warn', 'registerService falhou: ' + (e && e.message ? e.message : e));
      return { success: false, error: e && e.message ? e.message : String(e) };
    }
  }

  function _safeLog(level, message) {
    try {
      if (typeof LoggerService !== 'undefined' && LoggerService && LoggerService.logEvent) {
        LoggerService.logEvent('ServiceRegistry', level, message);
      } else {
        console.log('[' + (level || 'info').toUpperCase() + '] ServiceRegistry: ' + message);
      }
    } catch (e) {
      console.log('[WARN] ServiceRegistry: ' + message);
    }
  }

  return {
    getServiceRegistry: getServiceRegistry,
    registerService: registerService
  };
})();
