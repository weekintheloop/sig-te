/**
 * @file WebAppServicesRegistration.gs
 * @description Registro de definições de serviços a partir de WebApp.
 *             Permitirá que WebApp registre serviços no ServiceRegistry antes
 *             de chamar InitializationService.initialize().
 * @version 1.0.0
 */

function registerServiceDefinitions() {
  try {
    if (typeof ServiceRegistry === 'undefined' || !ServiceRegistry.registerService) {
      _safeWebAppLog('info', 'ServiceRegistry não disponível; pulando registro de serviços a partir de WebApp.');
      return;
    }

    // Serviços críticos
    ServiceRegistry.registerService({
      group: 'CRITICAL_SERVICES',
      config: {
        name: 'CONFIG',
        service: function () { return (typeof CONFIG !== 'undefined' ? CONFIG : null); },
        validator: function (s) { return s && s.SPREADSHEET_ID; },
        timeout: 2000,
        retries: 2
      }
    });
    ServiceRegistry.registerService({
      group: 'CRITICAL_SERVICES',
      config: {
        name: 'LoggerService',
        service: function () { return (typeof LoggerService !== 'undefined' ? LoggerService : null); },
        validator: function (s) { return s && typeof s.logEvent === 'function'; },
        timeout: 3000,
        retries: 2
      }
    });
    ServiceRegistry.registerService({
      group: 'CRITICAL_SERVICES',
      config: {
        name: 'DataService',
        service: function () {
          return (typeof DataService !== 'undefined' ? DataService :
                  (typeof EnhancedDataService !== 'undefined' ? EnhancedDataService : null));
        },
        validator: function (s) { return s && (typeof s.getEntityData === 'function' || typeof s.getByEntity === 'function' || typeof s.initialize === 'function'); },
        timeout: 5000,
        retries: 3
      }
    });

    // Serviços importantes
    ServiceRegistry.registerService({
      group: 'IMPORTANT_SERVICES',
      config: {
        name: 'DropdownService',
        service: function () { return (typeof DropdownService !== 'undefined' ? DropdownService : null); },
        validator: function (s) { return s && typeof s.getDropdownData === 'function'; },
        timeout: 4000,
        retries: 2
      }
    });
    ServiceRegistry.registerService({
      group: 'IMPORTANT_SERVICES',
      config: {
        name: 'ValidationService',
        service: function () { return (typeof ValidationService !== 'undefined' ? ValidationService : null); },
        validator: function (s) { return s && typeof s.validateEntityData === 'function'; },
        timeout: 3000,
        retries: 2
      }
    });
    ServiceRegistry.registerService({
      group: 'IMPORTANT_SERVICES',
      config: {
        name: 'AuthService',
        service: function () { return (typeof AuthService !== 'undefined' ? AuthService : null); },
        validator: function (s) { return s && typeof s.authenticate === 'function'; },
        timeout: 3000,
        retries: 2
      }
    });

    // Serviços opcionais
    ServiceRegistry.registerService({
      group: 'OPTIONAL_SERVICES',
      config: {
        name: 'NotificationService',
        service: function () { return (typeof NotificationService !== 'undefined' ? NotificationService : null); },
        validator: function (s) { return s && typeof s.showNotification === 'function'; },
        timeout: 2000,
        retries: 1
      }
    });
    ServiceRegistry.registerService({
      group: 'OPTIONAL_SERVICES',
      config: {
        name: 'AIIntegrationService',
        service: function () { return (typeof AIIntegrationService !== 'undefined' ? AIIntegrationService : null); },
        validator: function (s) { return s && typeof s.processQuery === 'function'; },
        timeout: 5000,
        retries: 1
      }
    });
    ServiceRegistry.registerService({
      group: 'OPTIONAL_SERVICES',
      config: {
        name: 'GeminiService',
        service: function () { return (typeof GeminiService !== 'undefined' ? GeminiService : null); },
        validator: function (s) { return s && typeof s.generateResponse === 'function'; },
        timeout: 4000,
        retries: 1
      }
    });
    ServiceRegistry.registerService({
      group: 'OPTIONAL_SERVICES',
      config: {
        name: 'ChatbotService',
        service: function () { return (typeof ChatbotService !== 'undefined' ? ChatbotService : null); },
        validator: function (s) { return s && typeof s.processQuery === 'function'; },
        timeout: 3000,
        retries: 1
      }
    });

    _safeWebAppLog('info', 'Definições de serviços registradas no ServiceRegistry a partir de WebApp.');
  } catch (e) {
    _safeWebAppLog('warn', 'Falha ao registrar definições de serviços: ' + (e && e.message ? e.message : e));
  }
}
