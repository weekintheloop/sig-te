/**
 * @file FormInitializationService.gs
 * @description Serviço responsável por inicializar formulários com aderência ao SchemaService
 * e robustez adicional na inicialização (retries, validações, fallback).
 * Compatível com entradas de dropdowns em formato curto (['escolas']) ou detalhado
 * ([{ type, elementId, options, dependsOn }]).
 */

const FORM_CONFIGS = {
  aluno: {
    entity: 'Aluno',
    title: 'Formulário de Aluno',
    // dropdowns aceita array de strings (tipo) ou objetos detalhados
    dropdowns: ['escolas', 'rotas']
  },
  rota: {
    entity: 'Rota',
    title: 'Formulário de Rota',
    dropdowns: ['escolas', 'monitores', 'onibus']
  },
  monitor: {
    entity: 'Monitor',
    title: 'Formulário de Monitor',
    dropdowns: []
  },
  onibus: {
    entity: 'Onibus',
    title: 'Formulário de Ônibus',
    dropdowns: []
  }
  // Adicionar outras configurações conforme necessário
};

var FormInitializationService = {

  /**
   * Utility: resolve value that can be synchronous or a Promise.
   * Returns a Promise that always resolves to the underlying value.
   */
  _resolveMaybePromise: function(valueOrPromise) {
    try {
      if (valueOrPromise && typeof valueOrPromise.then === 'function') {
        return valueOrPromise;
      }
      return Promise.resolve(valueOrPromise);
    } catch (e) {
      return Promise.reject(e);
    }
  },

  /**
   * Utility: generic retry wrapper for functions that return value or Promise.
   * @param {Function} fn - function to call
   * @param {Array} args - arguments to pass to fn
   * @returns {Promise<any>}
   */
  _callWithRetries: function(fn, args) {
    const maxAttempts = (getConfig && typeof getConfig === 'function') ? getConfig('INITIALIZATION.MAX_RETRY_ATTEMPTS', CONFIG.INITIALIZATION.MAX_RETRY_ATTEMPTS) : CONFIG.INITIALIZATION.MAX_RETRY_ATTEMPTS;
    const delayMs = (getConfig && typeof getConfig === 'function') ? getConfig('INITIALIZATION.RETRY_DELAY_MS', CONFIG.INITIALIZATION.RETRY_DELAY_MS) : CONFIG.INITIALIZATION.RETRY_DELAY_MS;

    const attempt = (attemptNo) => {
      try {
        var result = fn.apply(null, args || []);
        return this._resolveMaybePromise(result).catch(err => {
          if (attemptNo < maxAttempts) {
            LoggerService.logEvent('warn', `[FormInitializationService] Attempt ${attemptNo} failed, retrying in ${delayMs}ms`, { error: err.message });
            // Delay then retry
            return new Promise((resolve) => {
              Utilities.sleep(delayMs);
              resolve(attempt(attemptNo + 1));
            });
          }
          throw err;
        });
      } catch (e) {
        if (attemptNo < maxAttempts) {
          LoggerService.logEvent('warn', `[FormInitializationService] Attempt ${attemptNo} threw, retrying in ${delayMs}ms`, { error: e.message });
          Utilities.sleep(delayMs);
          return attempt(attemptNo + 1);
        }
        return Promise.reject(e);
      }
    };

    return attempt(1);
  },

  /**
   * Primary method to get a form configuration object (schema + dropdowns) ready for frontend rendering.
   * Returns either an object synchronously or a Promise that resolves to the object depending on dropdown service behavior.
   *
   * @param {string} formName - key from FORM_CONFIGS
   * @returns {{success:boolean, config?:object, message?:string} | Promise}
   */
  getFormConfiguration: function(formName) {
    try {
      const formConfig = FORM_CONFIGS[formName];
      if (!formConfig) {
        const errorMessage = `Configuration for form '${formName}' not found.`;
        LoggerService.logEvent('error', `[FormInitializationService] ${errorMessage}`);
        return { success: false, message: errorMessage };
      }

      // 0. Optional: run a quick alignment check and attempt automated remediation if enabled
      try {
        const alignment = SchemaService.validateAlignment();
        if (!alignment.success) {
          LoggerService.logEvent('warn', `[FormInitializationService] Schema alignment issues detected`, { details: alignment.details });
          if (getConfig('INITIALIZATION.ENABLE_FALLBACK_MODE', CONFIG.INITIALIZATION.ENABLE_FALLBACK_MODE)) {
            LoggerService.logEvent('info', `[FormInitializationService] Attempting to create missing sheets using CreateMissingSheets...`);
            try {
              // createAllMissingSheets is synchronous in this codebase and logs results
              if (typeof createAllMissingSheets === 'function') {
                createAllMissingSheets();
              } else {
                LoggerService.logEvent('warn', '[FormInitializationService] createAllMissingSheets function not available.');
              }
            } catch (e) {
              LoggerService.logEvent('error', '[FormInitializationService] Error running createAllMissingSheets', { error: e.message });
            }
          }
        }
      } catch (e) {
        LoggerService.logEvent('warn', '[FormInitializationService] Failed to run schema alignment check before initialization', { error: e.message });
      }

      // 1. Get the entity schema
      const schemaResult = SchemaService.getSchema(formConfig.entity);
      if (!schemaResult) {
        const msg = `Failed to get schema for entity '${formConfig.entity}'.`;
        LoggerService.logEvent('error', `[FormInitializationService] ${msg}`);
        return { success: false, message: msg };
      }

      // 2. Build dropdown data with retries and fallbacks
      const dropdownData = {};
      const dropdownsList = Array.isArray(formConfig.dropdowns) ? formConfig.dropdowns : [];

      // Helper to standardize dropdown descriptor
      const normalizeDescriptor = (d) => {
        if (typeof d === 'string') return { type: d, elementId: d, options: {} };
        return Object.assign({ elementId: d.type, options: {} }, d);
      };

      // Try bulk fetch first, with retries
      if (dropdownsList.length > 0) {
        const bulkCall = () => DropdownService.getAllDropdownData();
        return this._callWithRetries(bulkCall, []).then(allDropdownsResult => {
          if (allDropdownsResult && allDropdownsResult.success) {
            Object.assign(dropdownData, allDropdownsResult.data);
          } else {
            // bulk failed - fall back to individual requests
            LoggerService.logEvent('warn', `[FormInitializationService] Bulk dropdown fetch failed, falling back to individual fetches.`, { message: allDropdownsResult && allDropdownsResult.message });
          }

          // For each dropdown ensure we have data (if not present from bulk)
          const fetchPromises = dropdownsList.map(raw => {
            const desc = normalizeDescriptor(raw);
            if (dropdownData.hasOwnProperty(desc.type) && dropdownData[desc.type] && dropdownData[desc.type].length !== 0) {
              return Promise.resolve();
            }
            // individual fetch with retries
            const individualCall = () => DropdownService.getDropdownData ? DropdownService.getDropdownData(desc.type, desc.options) : DropdownService.getDropdownData(desc.type, desc.options);
            return this._callWithRetries(individualCall, []).then(result => {
              if (result && result.success) {
                dropdownData[desc.type] = result.data || result.options || result;
              } else {
                LoggerService.logEvent('warn', `[FormInitializationService] Dropdown '${desc.type}' returned no data or failed.`, { message: result && result.message });
                dropdownData[desc.type] = result && result.data ? result.data : [];
              }
            }).catch(err => {
              LoggerService.logEvent('error', `[FormInitializationService] Error fetching dropdown '${desc.type}'`, { error: err.message });
              dropdownData[desc.type] = [];
            });
          });

          return Promise.all(fetchPromises).then(() => {
            const finalConfig = {
              title: formConfig.title,
              entity: formConfig.entity,
              schema: schemaResult,
              dropdowns: dropdownData,
              sheetName: SchemaService.getSheetName ? SchemaService.getSheetName(formConfig.entity) : null
            };
            LoggerService.logEvent('info', `[FormInitializationService] Successfully generated form configuration for '${formName}'.`);
            return { success: true, config: finalConfig };
          });
        }).catch(err => {
          LoggerService.logEvent('error', `[FormInitializationService] Failed to fetch dropdowns for form '${formName}'.`, { error: err.message });
          // Even if dropdowns fail, still return schema so frontend can render in degraded mode
          return {
            success: true,
            config: {
              title: formConfig.title,
              entity: formConfig.entity,
              schema: schemaResult,
              dropdowns: dropdownData,
              sheetName: SchemaService.getSheetName ? SchemaService.getSheetName(formConfig.entity) : null
            },
            message: 'Form configuration returned in degraded mode: dropdowns could not be fully fetched.'
          };
        });
      }

      // No dropdowns required - return immediately
      const finalConfigNoDropdowns = {
        title: formConfig.title,
        entity: formConfig.entity,
        schema: schemaResult,
        dropdowns: {},
        sheetName: SchemaService.getSheetName ? SchemaService.getSheetName(formConfig.entity) : null
      };

      LoggerService.logEvent('info', `[FormInitializationService] Generated form configuration (no dropdowns) for '${formName}'.`);
      return { success: true, config: finalConfigNoDropdowns };

    } catch (e) {
      LoggerService.logEvent('error', `[FormInitializationService] Error in getFormConfiguration for '${formName}'.`, { error: e.message, stack: e.stack });
      return { success: false, message: `Internal error generating form configuration: ${e.message}` };
    }
  },

  /**
   * Backwards-compatible initializeForm - kept for places that still call it.
   * Improves robustness by using SchemaService headers and validating the sheet.
   */
  initializeForm: function(formType, options = {}) {
    try {
      var formConfig = FORM_CONFIGS[formType];
      if (!formConfig) {
        return { success: false, message: `Tipo de formulário '${formType}' não reconhecido.` };
      }

      // Determine target sheet name using SchemaService alignment
      var sheetName = SchemaService.getSheetName ? SchemaService.getSheetName(formConfig.entity) : null;
      if (!sheetName) {
        LoggerService.logEvent('warn', `[FormInitializationService] Sheet name for entity '${formConfig.entity}' not found.`);
      }

      // Initialize record using SchemaService headers
      var initialRecord = this._initializeRecord(sheetName || formType);

      // Populate dropdowns (non-blocking - log any failures)
      var dropdownResult = this._populateFormDropdowns(formType, formConfig);
      if (dropdownResult && typeof dropdownResult.then === 'function') {
        // returns a promise; attempt and log
        dropdownResult.then(res => {
          if (!res.success) {
            LoggerService.logEvent('warn', `[FormInitializationService] Failed to load dropdowns for ${formType}.`, { error: res.message });
          }
        }).catch(err => {
          LoggerService.logEvent('error', `[FormInitializationService] Exception while loading dropdowns for ${formType}.`, { error: err.message });
        });
      } else if (dropdownResult && !dropdownResult.success) {
        LoggerService.logEvent('warn', `[FormInitializationService] Failed to load dropdowns for ${formType}.`, { error: dropdownResult.message });
      }

      // Set up field validation (non-blocking)
      try {
        this._setupFieldValidation(formType, formConfig);
      } catch (e) {
        LoggerService.logEvent('warn', `[FormInitializationService] _setupFieldValidation failed for ${formType}`, { error: e.message });
      }

      // Apply business rules and workflow
      this._applyBusinessRules(formType, formConfig, options);
      this._initUXWorkflow(formType, formConfig);

      LoggerService.logEvent('info', `[FormInitializationService] Form '${formType}' initialized successfully.`, { formType });

      return {
        success: true,
        message: `Formulário ${formType} inicializado com sucesso.`,
        initialRecord: initialRecord
      };

    } catch (e) {
      LoggerService.logEvent('error', `[FormInitializationService] Error initializing form '${formType}'.`, { error: e.message, stack: e.stack });
      return { success: false, message: 'Erro interno na inicialização do formulário.' };
    }
  },

  /**
   * Populate dropdowns with support for both string and object descriptors.
   * Returns an object or a Promise that resolves to that object.
   */
  _populateFormDropdowns: function(formType, formConfig) {
    try {
      const dropdowns = Array.isArray(formConfig.dropdowns) ? formConfig.dropdowns : [];
      if (dropdowns.length === 0) return { success: true, message: 'No dropdowns required.', data: {} };

      const normalize = (d) => (typeof d === 'string') ? { type: d, elementId: d, options: {} } : Object.assign({ elementId: d.type, options: {} }, d);

      const results = {};
      const fetchers = dropdowns.map(raw => {
        const desc = normalize(raw);
        const fetchFn = () => {
          if (DropdownService.getDropdownData) return DropdownService.getDropdownData(desc.type, desc.options);
          if (DropdownService.getDropdownData === undefined && DropdownService.getAllDropdownData) {
            // fallback: get all and pick
            return DropdownService.getAllDropdownData().then(all => ({ success: true, data: (all && all.data && all.data[desc.type]) || [] }));
          }
          throw new Error('DropdownService API incompatible');
        };
        return this._callWithRetries(fetchFn, []).then(res => {
          if (res && res.success) {
            results[desc.type] = res.data || res.options || res;
            // register dependencies if present
            if (desc.dependsOn && DropdownService.invalidateCache) {
              DropdownService.invalidateCache(desc.type);
            }
            return { type: desc.type, success: true };
          } else {
            results[desc.type] = [];
            return { type: desc.type, success: false, message: res && res.message };
          }
        }).catch(err => {
          LoggerService.logEvent('error', `[FormInitializationService] Failed to load dropdown ${desc.type}`, { error: err.message });
          results[desc.type] = [];
          return { type: desc.type, success: false, message: err.message };
        });
      });

      // Wait for all fetches if any are promises; if DropdownService is synchronous this resolves immediately.
      return Promise.all(fetchers).then(summary => {
        const failed = summary.filter(s => !s.success);
        if (failed.length > 0) {
          const message = `${failed.length} dropdown(s) falharam: ${failed.map(f => `${f.type}${f.message ? ' - ' + f.message : ''}`).join('; ')}`;
          LoggerService.logEvent('warn', `[FormInitializationService] Some dropdowns failed for form '${formType}'.`, { failed });
          return { success: false, message: message, data: results };
        }
        return { success: true, message: 'Todos os dropdowns carregados.', data: results };
      }).catch(err => {
        LoggerService.logEvent('error', `[FormInitializationService] Error populating dropdowns for '${formType}'.`, { error: err.message });
        return { success: false, message: err.message, data: results };
      });

    } catch (e) {
      LoggerService.logEvent('error', `[FormInitializationService] Exception in _populateFormDropdowns for '${formType}'.`, { error: e.message, stack: e.stack });
      return { success: false, message: e.message, data: {} };
    }
  },

  /**
   * Populate individual dropdown (compat layer)
   */
  _populateDropdown: function(dropdownType, elementId, options = {}) {
    try {
      // Keep compatibility with older call sites but do not duplicate logic; prefer DropdownService
      const call = () => {
        if (DropdownService.getDropdownData) return DropdownService.getDropdownData(dropdownType, options);
        if (DropdownService.getAllDropdownData) {
          return DropdownService.getAllDropdownData().then(all => ({ success: true, data: (all && all.data && all.data[dropdownType]) || [] }));
        }
        return { success: false, message: 'DropdownService not available' };
      };

      return this._callWithRetries(call, []).then(res => {
        if (res && res.success) {
          return { success: true, data: res.data || res.options || [], message: `${(res.data||res.options||[]).length} items` };
        }
        return { success: false, message: res && res.message ? res.message : 'No data' };
      }).catch(err => {
        LoggerService.logEvent('error', `[FormInitializationService] Error populating dropdown '${dropdownType}'.`, { error: err.message });
        return { success: false, message: err.message };
      });

    } catch (e) {
      LoggerService.logEvent('error', `[FormInitializationService] Exception in _populateDropdown '${dropdownType}'.`, { error: e.message });
      return Promise.resolve({ success: false, message: e.message });
    }
  },

  /**
   * Initialize record using SchemaService headers. Returns a logical-keyed object with defaults applied.
   */
  _initializeRecord: function(sheetNameOrFormKey) {
    try {
      var headers = null;
      try {
        // If sheetNameOrFormKey is an entity sheet name, try to get headers directly
        headers = SchemaService.getSheetHeaders(sheetNameOrFormKey) || [];
      } catch (e) {
        headers = [];
      }

      // If not found, try to resolve by entity->sheet mapping (sheetName may be null)
      if (!headers || headers.length === 0) {
        try {
          // sheetNameOrFormKey may be form key like 'aluno'
          var cfg = FORM_CONFIGS[sheetNameOrFormKey];
          if (cfg && cfg.entity && SchemaService.getSheetName) {
            var resolved = SchemaService.getSheetName(cfg.entity);
            headers = SchemaService.getSheetHeaders(resolved) || [];
          }
        } catch (e) {
          headers = [];
        }
      }

      var record = {};
      if (headers && headers.length > 0) {
        headers.forEach(h => {
          record[h] = '';
        });
        return record;
      }

      // Last resort: use schema logical keys
      try {
        var entity = FORM_CONFIGS[sheetNameOrFormKey] && FORM_CONFIGS[sheetNameOrFormKey].entity;
        if (entity) {
          var schema = SchemaService.getSchema(entity) || {};
          Object.keys(schema).forEach(k => {
            record[k] = schema[k] && schema[k].hasOwnProperty('defaultValue') ? schema[k].defaultValue : '';
          });
        }
      } catch (e) {
        // ignore
      }

      return record;

    } catch (e) {
      LoggerService.logEvent('error', `[FormInitializationService] Error in _initializeRecord`, { error: e.message });
      return {};
    }
  },

  /**
   * Setup field validation (no DOM operations here - just returns validation rules)
   */
  _setupFieldValidation: function(formType, formConfig) {
    try {
      var entity = formConfig && formConfig.entity;
      var schema = entity ? (SchemaService.getSchema(entity) || {}) : {};
      var requiredFields = [];
      var phoneFields = [];
      var emailFields = [];

      Object.keys(schema).forEach(k => {
        var def = schema[k];
        if (def && def.required) requiredFields.push(k);
        if (def && def.type === 'phone') phoneFields.push(k);
        if (def && def.type === 'string' && def.label && /email/i.test(def.label)) emailFields.push(k);
      });

      LoggerService.logEvent('info', `[FormInitializationService] Field validation configured for form '${formType}'.`, { requiredFields: requiredFields.length, phoneFields: phoneFields.length, emailFields: emailFields.length });

      return { requiredFields, phoneFields, emailFields };

    } catch (e) {
      LoggerService.logEvent('error', `[FormInitializationService] Error setting up field validation for form '${formType}'.`, { error: e.message, stack: e.stack });
      return { requiredFields: [], phoneFields: [], emailFields: [] };
    }
  },

  _applyBusinessRules: function(formType, formConfig, options) {
    try {
      switch (formType) {
        case 'frequencia':
          if (this._applyAttendanceRules) this._applyAttendanceRules(options);
          break;
        case 'alunos':
          if (this._applyStudentRules) this._applyStudentRules(options);
          break;
        case 'rotas':
          if (this._applyRouteRules) this._applyRouteRules(options);
          break;
        case 'monitores':
          if (this._applyMonitorRules) this._applyMonitorRules(options);
          break;
      }
      LoggerService.logEvent('info', `[FormInitializationService] Business rules applied for form '${formType}'.`, { formType });
    } catch (e) {
      LoggerService.logEvent('error', `[FormInitializationService] Error applying business rules for form '${formType}'.`, { error: e.message, stack: e.stack });
    }
  },

  _initUXWorkflow: function(formType, formConfig) {
    try {
      var workflowConfig = (typeof SIGTEWorkflows !== 'undefined' && SIGTEWorkflows[formType]) ? SIGTEWorkflows[formType] : null;
      if (!workflowConfig) {
        LoggerService.logEvent('warn', `[FormInitializationService] Workflow not configured for form '${formType}'.`, { formType });
        return;
      }
      if (UXWorkflowService && UXWorkflowService.initProgressiveWorkflow) {
        UXWorkflowService.initProgressiveWorkflow(formType, workflowConfig.steps);
      }
      LoggerService.logEvent('info', `[FormInitializationService] UX workflow initialized for form '${formType}'.`, { formType });
    } catch (e) {
      LoggerService.logEvent('error', `[FormInitializationService] Error initializing UX workflow for form '${formType}'.`, { error: e.message, stack: e.stack });
    }
  }
};
