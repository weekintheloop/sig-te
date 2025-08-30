/**
 * LegacyCompatibilityService.gs
 * Backwards-compatibility shims for legacy global names (e.g., CrudService)
 * If CrudService is referenced by older code, delegate to AdvancedCrudService when present.
 */

(function() {
  try {
    if (typeof globalThis === 'undefined') {
      this.globalThis = this;
    }
  } catch (e) {}

  if (typeof globalThis.CrudService === 'undefined') {
    globalThis.CrudService = {
      create(entity, data, userInfo) {
        try {
          if (typeof AdvancedCrudService !== 'undefined' && typeof AdvancedCrudService.createOrUpdate === 'function') {
            // create -> createOrUpdate with create semantics
            return AdvancedCrudService.createOrUpdate(entity, data, userInfo);
          }
          return { success: false, message: 'AdvancedCrudService not available' };
        } catch (e) {
          return { success: false, message: String(e) };
        }
      },

      read(entity, id, options) {
        try {
          if (typeof DataService !== 'undefined' && typeof DataService.getEntityData === 'function') {
            // attempt to fetch entity list and find by id
            const res = DataService.getEntityData(entity, options || {});
            if (res && res.success && Array.isArray(res.data)) {
              const idField = (AdvancedCrudService && typeof AdvancedCrudService._getIdFieldForEntity === 'function')
                ? AdvancedCrudService._getIdFieldForEntity(entity)
                : null;
              if (idField) {
                const found = res.data.find(item => item[idField] === id);
                return { success: !!found, data: found || null };
              }
            }
            return { success: false, message: 'Unable to locate record' };
          }
          return { success: false, message: 'DataService not available' };
        } catch (e) {
          return { success: false, message: String(e) };
        }
      },

      update(entity, id, data, userInfo) {
        try {
          if (typeof AdvancedCrudService !== 'undefined') {
            // ensure the id is included in data using id field detection when possible
            if (AdvancedCrudService._getIdFieldForEntity && !data) data = {};
            if (AdvancedCrudService._getIdFieldForEntity) {
              const idField = AdvancedCrudService._getIdFieldForEntity(entity);
              if (idField && !data[idField]) data[idField] = id;
            }
            if (typeof AdvancedCrudService.createOrUpdate === 'function') {
              return AdvancedCrudService.createOrUpdate(entity, data, userInfo);
            }
          }
          return { success: false, message: 'AdvancedCrudService not available' };
        } catch (e) {
          return { success: false, message: String(e) };
        }
      },

      delete(entity, id, userInfo) {
        try {
          if (typeof AdvancedCrudService !== 'undefined' && typeof AdvancedCrudService.devareWithValidation === 'function') {
            return AdvancedCrudService.devareWithValidation(entity, id, userInfo);
          }
          // fallback: attempt a soft delete via createOrUpdate if available
          if (typeof AdvancedCrudService !== 'undefined' && typeof AdvancedCrudService.createOrUpdate === 'function') {
            const idField = AdvancedCrudService._getIdFieldForEntity ? AdvancedCrudService._getIdFieldForEntity(entity) : null;
            const payload = idField ? { [idField]: id, Status: 'INATIVO' } : { id: id, Status: 'INATIVO' };
            return AdvancedCrudService.createOrUpdate(entity, payload, userInfo);
          }
          return { success: false, message: 'Delete not available' };
        } catch (e) {
          return { success: false, message: String(e) };
        }
      },

      bulkOperation(entity, dataArray, options) {
        try {
          if (typeof AdvancedCrudService !== 'undefined' && typeof AdvancedCrudService.bulkOperation === 'function') {
            // AdvancedCrudService.bulkOperation signature differs; attempt to call with sensible defaults
            // If options.operation provided use it; else assume 'create' or 'update' based on content
            const operation = (options && options.operation) || 'create';
            return AdvancedCrudService.bulkOperation(entity, dataArray, operation, options && options.userInfo);
          }
          return { success: false, message: 'AdvancedCrudService.bulkOperation not available' };
        } catch (e) {
          return { success: false, message: String(e) };
        }
      }
    };

    // Expose also as plain global for older environments
    try {
      if (typeof this !== 'undefined' && typeof this.CrudService === 'undefined') {
        this.CrudService = globalThis.CrudService;
      }
    } catch (e) {}
  }
})();
