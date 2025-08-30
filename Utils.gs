/**
 * @file Utils.gs
 * @description Funções utilitárias comuns para o SIG-TE
 * @version 1.0.0
 */

var Utils = (function() {

  /**
   * Função auxiliar para logging seguro, centralizada para evitar duplicação.
   * @param {string} level - Nível do log (e.g., 'info', 'warn', 'error').
   * @param {string} message - Mensagem do log.
   * @param {Object} metadata - Metadados adicionais (opcional).
   */
  function safeLog(level, message, metadata = {}) {
    try {
      // Tenta usar LoggerService se disponível e inicializado
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        // Mapeia níveis para o LoggerService, se necessário
        var loggerLevel = LoggerService.LEVELS[level.toUpperCase()] || LoggerService.LEVELS.INFO;
        LoggerService.logEvent(loggerLevel, 'Utils', message, metadata);
      } else {
        // Fallback para console.log se LoggerService não estiver disponível
        if (typeof console !== 'undefined' && typeof console[level] === 'function') {
          console[level](`[${level.toUpperCase()}] ${message}`, metadata);
        } else if (typeof console !== 'undefined' && typeof console.log === 'function') {
          console.log(`[${level.toUpperCase()}] ${message}`, metadata);
        }
      }
    } catch (error) {
      // Último recurso para logar erros no próprio logger
      if (typeof console !== 'undefined' && typeof console.error === 'function') {
        console.error(`[ERROR] Erro no safeLog: ${error.message} - Original: [${level}] ${message}`, metadata);
      }
    }
  }

  return {
    safeLog: safeLog
  };
})();


