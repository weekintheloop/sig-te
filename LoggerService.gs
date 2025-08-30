/**
 * @file LoggerService.gs
 * @description Servico de logging centralizado para o SIG-TE - implementacao robusta com suporte a varias assinaturas.
 * @version 1.1.0
 *
 * Compatibilidade:
 * - Chamadas existentes podem usar qualquer uma das assinaturas abaixo:
 *   1) LoggerService.logEvent(level, message, metadata)
 *   2) LoggerService.logEvent(service, level, message, metadata)
 *   3) LoggerService.logEvent(level, service, message, metadata)
 *   4) LoggerService.logEvent(service, level, message)
 *   5) LoggerService.logEvent(service, message)
 *   6) LoggerService.logEvent(message)
 *
 * - Funcoes de atalho (info, warn, error, debug) aceitam (service, message, metadata) ou (message, metadata)
 */

var LoggerConfig = {
  // Niveis de log (numericos para comparacao)
  levels: {
    ERROR: 0,
    WARN: 1,
    INFO: 2,
    DEBUG: 3
  },

  // Nivel atual de log (ERROR = 0, WARN = 1, INFO = 2, DEBUG = 3)
  currentLevel: 2, // INFO por padrao

  // Configuracoes de destino
  destinations: {
    console: true,
    sheet: false,
    properties: false
  },

  // Cache de logs para performance
  logCache: [],
  maxCacheSize: 100,

  // Nome da aba de logs
  logSheetName: 'Logs',

  // Protecao contra loop infinito / rate limiting
  isLogging: false,
  maxLogRate: 10, // maximo 10 logs por segundo
  lastLogTime: 0,
  logCount: 0
};

/**
 * LoggerService - implementacao principal
 */
var LoggerService = (function() {

  // Expor niveis para compatibilidade com codigo que chama LoggerService.LEVELS
  var LEVELS = LoggerConfig.levels;

  /**
   * Helper: detecta se um valor representa um nivel conhecido (string ou numero).
   */
  function isLevel(val) {
    try {
      if (typeof val === 'number') {
        return Object.values(LEVELS).indexOf(val) !== -1;
      }
      if (!val) return false;
      return LEVELS[String(val).toUpperCase()] !== undefined;
    } catch (e) {
      return false;
    }
  }

  /**
   * Parser flexivel de argumentos para suportar multiplas assinaturas.
   * Retorna: { service: string|null, level: 'ERROR'|'WARN'|'INFO'|'DEBUG', message: string, metadata: object }
   */
  function parseLogArgs(argsArray) {
    var args = Array.prototype.slice.call(argsArray || []);
    var service = null;
    var level = 'INFO';
    var message = '';
    var metadata = {};

    // Shortcut: empty call
    if (args.length === 0) return { service, level, message, metadata };

    // If first arg is a recognized level -> treat as (level, ...)
    if (isLevel(args[0])) {
      level = String(args[0]).toUpperCase();
      // Possibilities:
      // (level, message)
      // (level, message, metadata)
      // (level, service, message)
      // (level, service, message, metadata)
      if (args.length === 2) {
        message = String(args[1] || '');
      } else if (args.length === 3) {
        // If third param is object => (level, message, metadata)
        if (typeof args[2] === 'object' && args[2] !== null && !Array.isArray(args[2])) {
          message = String(args[1] || '');
          metadata = args[2] || {};
        } else {
          // (level, service, message)
          service = String(args[1] || null);
          message = String(args[2] || '');
        }
      } else if (args.length >= 4) {
        service = String(args[1] || null);
        message = String(args[2] || '');
        metadata = args[3] || {};
      } else {
        message = String(args[1] || '');
      }
      return { service, level, message, metadata };
    }

    // If second arg is a recognized level -> treat as (service, level, message, metadata)
    if (args.length >= 2 && isLevel(args[1])) {
      service = String(args[0]);
      level = String(args[1]).toUpperCase();
      message = String(args[2] || '');
      metadata = args[3] || {};
      return { service, level, message, metadata };
    }

    // If third arg is object and first is service -> (service, message, metadata)
    if (args.length === 3 && typeof args[2] === 'object' && args[2] !== null) {
      service = String(args[0]);
      message = String(args[1] || '');
      metadata = args[2] || {};
      return { service, level, message, metadata };
    }

    // If first arg is service and second argument is string -> (service, message)
    if (args.length === 2 && typeof args[1] === 'string') {
      service = String(args[0]);
      message = String(args[1]);
      return { service, level, message, metadata };
    }

    // Fallback: treat first arg as message
    message = String(args[0] || '');
    metadata = args[1] || {};
    return { service, level, message, metadata };
  }

  /**
   * Internal: should we log given the nivel atual?
   * Aceita level como string (e.g., 'INFO') ou numero.
   */
  function _shouldLog(level) {
    try {
      if (typeof level === 'number') {
        return level <= LoggerConfig.currentLevel;
      }
      var lv = String(level || '').toUpperCase();
      var val = LEVELS[lv];
      return val !== undefined && val <= LoggerConfig.currentLevel;
    } catch (e) {
      return false;
    }
  }

  /**
   * Log para console com formatacao
   */
  function _logToConsole(logEntry) {
    try {
      var timestamp = logEntry.timestamp.toISOString();
      var prefix = `[${timestamp}] [${logEntry.level}]${logEntry.metadata && logEntry.metadata.service ? ' [' + logEntry.metadata.service + ']' : ''}`;

      switch (logEntry.level) {
        case 'ERROR':
          console.error(prefix + ' ' + logEntry.message, logEntry.metadata);
          break;
        case 'WARN':
          console.warn(prefix + ' ' + logEntry.message, logEntry.metadata);
          break;
        case 'DEBUG':
          console.log(prefix + ' 🐛 ' + logEntry.message, logEntry.metadata);
          break;
        default:
          console.log(prefix + ' ' + logEntry.message, logEntry.metadata);
      }
    } catch (e) {
      // never throw from logger
      try { console.error('Logger console failure', e); } catch (n) {}
    }
  }

  /**
   * Adicionar ao cache de logs local
   */
  function _addToCache(logEntry) {
    try {
      LoggerConfig.logCache.push(logEntry);
      if (LoggerConfig.logCache.length > LoggerConfig.maxCacheSize) {
        LoggerConfig.logCache.shift();
      }
    } catch (e) {}
  }

  /**
   * Grava direto na planilha (fallback)
   */
  function _logToSheetDirect(logEntry) {
    try {
      var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
      if (!spreadsheet) return;
      var logSheet = spreadsheet.getSheetByName(LoggerConfig.logSheetName);
      if (!logSheet) {
        logSheet = spreadsheet.insertSheet(LoggerConfig.logSheetName);
        logSheet.getRange(1, 1, 1, 5).setValues([[
          'Timestamp', 'Nivel', 'Mensagem', 'Metadados', 'Session ID'
        ]]);
        var headerRange = logSheet.getRange(1, 1, 1, 5);
        headerRange.setFontWeight('bold');
        headerRange.setBackground('#4a90e2');
        headerRange.setFontColor('white');
      }
      logSheet.appendRow([
        logEntry.timestamp,
        logEntry.level,
        logEntry.message,
        JSON.stringify(logEntry.metadata),
        logEntry.sessionId
      ]);
    } catch (e) {
      try { console.error('❌ Erro ao logar na planilha:', e && e.message ? e.message : e); } catch (n) {}
    }
  }

  function _logToProperties(logEntry) {
    try {
      var properties = PropertiesService.getScriptProperties();
      var logKey = 'LOG_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
      properties.setProperty(logKey, JSON.stringify({
        timestamp: logEntry.timestamp.toISOString(),
        level: logEntry.level,
        message: logEntry.message,
        metadata: logEntry.metadata
      }));
    } catch (e) {
      try { console.error('❌ Erro ao logar nas propriedades:', e && e.message ? e.message : e); } catch (n) {}
    }
  }

  function _getSessionId() {
    try {
      var tempProperties = PropertiesService.getScriptProperties();
      var sessionId = tempProperties.getProperty('CURRENT_SESSION_ID');
      if (!sessionId) {
        sessionId = 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        tempProperties.setProperty('CURRENT_SESSION_ID', sessionId);
      }
      return sessionId;
    } catch (e) {
      return 'session_' + Date.now();
    }
  }

  /**
   * logEvent flexivel - aceita multiplas assinaturas.
   */
  function logEvent() {
    var parsed = parseLogArgs(arguments);
    var level = parsed.level || 'INFO';
    var message = parsed.message || '';
    var metadata = parsed.metadata || {};
    if (parsed.service) metadata.service = metadata.service || parsed.service;

    try {
      // loop protection
      if (LoggerConfig.isLogging) {
        try { console.log('[LOOP PROTECTION] Evitando loop de logs:', level, message); } catch (n) {}
        return;
      }

      // rate limiting
      var now = Date.now();
      if (now - LoggerConfig.lastLogTime < 1000) {
        LoggerConfig.logCount++;
        if (LoggerConfig.logCount > LoggerConfig.maxLogRate) {
          try { console.log('[RATE LIMIT] Ignorando log por alta taxa:', level, message); } catch (n) {}
          return;
        }
      } else {
        LoggerConfig.lastLogTime = now;
        LoggerConfig.logCount = 1;
      }

      // verificar nivel configurado
      if (!_shouldLog(level)) return;

      // marcar que estamos logando
      LoggerConfig.isLogging = true;

      var logEntry = {
        timestamp: new Date(),
        level: String(level).toUpperCase(),
        message: message,
        metadata: metadata,
        sessionId: _getSessionId()
      };

      if (LoggerConfig.destinations.console) _logToConsole(logEntry);
      _addToCache(logEntry);
      if (LoggerConfig.destinations.sheet) {
        try { _logToSheetDirect(logEntry); } catch (e) { /* silent */ }
      }
      if (LoggerConfig.destinations.properties) {
        try { _logToProperties(logEntry); } catch (e) { /* silent */ }
      }

    } catch (e) {
      try { console.error('❌ Erro no LoggerService:', e); } catch (n) {}
    } finally {
      LoggerConfig.isLogging = false;
    }
  }

  /**
   * Atalhos: error, warn, info, debug
   * Esses metodos aceitam as mesmas assinaturas que parseLogArgs, com o nivel pre-definido.
   * Implementacao simples: prefixa o nivel e delega para logEvent.
   */
  function levelShortcut(level) {
    return function() {
      var args = Array.prototype.slice.call(arguments);
      // Garantir que o nivel seja o primeiro argumento para parseLogArgs
      args.unshift(level);
      logEvent.apply(null, args);
    };
  }

  /**
   * API publica
   */
  return {
    LEVELS: LEVELS,
    setLevel: function(level) {
      try {
        var lv = level;
        if (typeof lv === 'string') lv = lv.toUpperCase();
        if (isLevel(lv)) {
          LoggerConfig.currentLevel = typeof lv === 'string' ? LEVELS[lv] : lv;
          // Registrar mudanca de nivel
          logEvent('LoggerService', 'INFO', 'Nivel de log alterado para: ' + (typeof lv === 'string' ? lv : Object.keys(LEVELS).find(k => LEVELS[k] === lv)), {});
          return true;
        } else {
          logEvent('LoggerService', 'WARN', 'Tentativa de setLevel com valor invalido: ' + String(level));
          return false;
        }
      } catch (e) {
        try { console.error('Erro em LoggerService.setLevel', e); } catch (n) {}
        return false;
      }
    },
    logEvent: logEvent,
    error: levelShortcut('ERROR'),
    warn: levelShortcut('WARN'),
    info: levelShortcut('INFO'),
    debug: levelShortcut('DEBUG'),
    getCachedLogs: function(limit) {
      var logs = LoggerConfig.logCache.slice();
      return limit ? logs.slice(-limit) : logs;
    },
    clearCache: function() {
      var removed = LoggerConfig.logCache.length;
      LoggerConfig.logCache = [];
      logEvent('LoggerService', 'INFO', 'Cache de logs limpo: ' + removed + ' entradas', {});
      return removed;
    },
    getStats: function() {
      var logs = LoggerConfig.logCache;
      var stats = {
        total: logs.length,
        byLevel: {},
        oldestLog: null,
        newestLog: null
      };
      Object.keys(LEVELS).forEach(function(l) {
        stats.byLevel[l] = logs.filter(function(x){ return x.level === l; }).length;
      });
      if (logs.length > 0) {
        stats.oldestLog = logs[0].timestamp;
        stats.newestLog = logs[logs.length - 1].timestamp;
      }
      return stats;
    },
    setDestinations: function(dest) {
      try {
        Object.assign(LoggerConfig.destinations, dest || {});
        logEvent('LoggerService', 'INFO', 'Destinos de log atualizados', { destinations: LoggerConfig.destinations });
        return true;
      } catch (e) {
        try { console.error('Erro em setDestinations', e); } catch (n) {}
        return false;
      }
    },

    // Compatibilidade: initialize para integracao com initializeAllServices
    initialize: function(options) {
      try {
        logEvent('LoggerService', 'INFO', 'Inicializando LoggerService', options || {});
        return { success: true, message: 'LoggerService inicializado' };
      } catch (e) {
        try { console.error('LoggerService.initialize falhou', e); } catch (n) {}
        return { success: false, message: e && e.message ? e.message : String(e) };
      }
    }
  };

})();

// Inicializacao (log direto no console para evitar loop inicial)
try { console.log('[INFO] LoggerService inicializado e pronto para uso'); } catch (e) {}
try { console.log('📝 LoggerService carregado com sucesso'); } catch (e) {}
