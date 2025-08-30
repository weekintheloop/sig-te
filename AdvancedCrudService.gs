/**
 * @file AdvancedCrudService.gs
 * @description Enhanced CRUD service based on dropdowns.txt patterns with robust validation and error handling
 */

var AdvancedCrudService = {

  /**
   * Enhanced record initialization with header validation
   * @param {string} sheetName The name of the sheet
   * @returns {object} Initialized record with all headers
   */
  _initializeRecord: function(sheetName) {
    var record = {};
    var headers = (CONFIG.HEADERS[sheetName.toUpperCase()] || []).map(h => h);
    if (headers) {
      headers.forEach(header => {
        record[header] = '';
      });
    }
    return record;
  },

  /**
   * Enhanced create or update with comprehensive validation
   * @param {string} entityType The type of entity (alunos, monitores, etc.)
   * @param {object} data The data to create or update
   * @param {string} userInfo User information for audit
   * @returns {{success: boolean, message: string, operation?: string}}
   */
  createOrUpdate: function(entityType, data, userInfo = {}) {
    try {
      var sheetName = this._getSheetNameForEntity(entityType);
      if (!sheetName) {
        return { success: false, message: `Tipo de entidade '${entityType}' não reconhecido.` };
      }

      // Validate required fields
      var requiredFields = this._getRequiredFields(entityType);
      var validation = ValidationService.validateRequiredFields(data, requiredFields);
      if (!validation.success) {
        return validation;
      }

      // Clean and validate phone numbers
      var phoneFields = this._getPhoneFields(entityType);
      for (var phoneField of phoneFields) {
        if (data[phoneField]) {
          var phoneValidation = ValidationService.validateAndCleanPhone(data[phoneField]);
          if (!phoneValidation.success) {
            return { success: false, message: `${phoneField}: ${phoneValidation.message}` };
          }
          data[phoneField] = phoneValidation.cleanPhone;
        }
      }

      // Check for duplicates
      var idField = this._getIdFieldForEntity(entityType);
      var entityId = data[idField];
      
      const existingResult = DataService.getEntityData(entityType);
      const existingData = (existingResult && existingResult.success) ? existingResult.data : [];
      var existingRecord = existingData.find(item => item[idField] === entityId);

      var operation;
      var finalRecord;

      if (existingRecord) {
        // Update existing record
        finalRecord = { ...this._initializeRecord(sheetName), ...existingRecord, ...data };
        finalRecord.Data_Atualizacao = new Date();
        finalRecord.Atualizado_Por = userInfo.nome || userInfo.celular || 'Sistema';

        // Schema-based validation before save (non-destructive)
        if (DataService && typeof DataService.validateEntity === 'function') {
          var vResU = DataService.validateEntity(entityType, finalRecord);
          if (!vResU || vResU.success === false) {
            LoggerService.logEvent('warn', '[AdvancedCrudService] Validação falhou antes da atualização.', {
              entityType: entityType,
              entityId: entityId,
              errors: vResU && (vResU.errors || vResU.fieldErrors) || 'unknown'
            });
            return {
              success: false,
              message: 'Falha na validação dos dados. Correções necessárias antes de salvar.',
              errors: vResU && vResU.errors,
              fieldErrors: vResU && vResU.fieldErrors
            };
          }
        }

        var updateResult = DataService.saveEntityData(entityType, finalRecord);
        if (!updateResult.success) {
          return updateResult;
        }
        operation = 'atualização';
      } else {
        // Create new record
        finalRecord = { ...this._initializeRecord(sheetName), ...data };
        finalRecord.Data_Cadastro = new Date();
        finalRecord.Cadastrado_Por = userInfo.nome || userInfo.celular || 'Sistema';
        finalRecord.Status = finalRecord.Status || 'ATIVO';

        // Schema-based validation before save (non-destructive)
        if (DataService && typeof DataService.validateEntity === 'function') {
          var vResC = DataService.validateEntity(entityType, finalRecord);
          if (!vResC || vResC.success === false) {
            LoggerService.logEvent('warn', '[AdvancedCrudService] Validação falhou antes do cadastro.', {
              entityType: entityType,
              entityId: entityId,
              errors: vResC && (vResC.errors || vResC.fieldErrors) || 'unknown'
            });
            return {
              success: false,
              message: 'Falha na validação dos dados. Correções necessárias antes de salvar.',
              errors: vResC && vResC.errors,
              fieldErrors: vResC && vResC.fieldErrors
            };
          }
        }

        var createResult = DataService.saveEntityData(entityType, finalRecord);
        if (!createResult.success) {
          return createResult;
        }
        operation = 'cadastro';
      }

      LoggerService.logEvent('info', 
        `[AdvancedCrudService] ${entityType} ${operation} realizado com sucesso.`, {
          entityId: entityId,
          operation: operation,
          user: userInfo.nome || userInfo.celular
        });

      return { 
        success: true, 
        message: `${entityType.charAt(0).toUpperCase() + entityType.slice(1)} ${operation === 'cadastro' ? 'cadastrado' : 'atualizado'} com sucesso!`,
        operation: operation
      };

    } catch (e) {
      LoggerService.logEvent('error', 
        '[AdvancedCrudService] Erro no createOrUpdate.', { 
          error: e.message, 
          stack: e.stack, 
          entityType, 
          entityId: data[this._getIdFieldForEntity(entityType)] 
        });
      return { success: false, message: 'Erro interno ao processar dados.' };
    }
  },

  /**
   * Enhanced devare with relationship validation
   * @param {string} entityType The type of entity
   * @param {string} entityId The ID of the entity to devare
   * @param {object} userInfo User information for audit
   * @returns {{success: boolean, message: string}}
   */
  devareWithValidation: function(entityType, entityId, userInfo = {}) {
    try {
      var sheetName = this._getSheetNameForEntity(entityType);
      if (!sheetName) {
        return { success: false, message: `Tipo de entidade '${entityType}' não reconhecido.` };
      }

      var idField = this._getIdFieldForEntity(entityType);
      
      // Check if entity exists
      const existingResult = DataService.getEntityData(entityType);
      const existingData = (existingResult && existingResult.success) ? existingResult.data : [];
      var existingRecord = existingData.find(item => item[idField] === entityId);
      
      if (!existingRecord) {
        return { success: false, message: `${entityType} com ID '${entityId}' não encontrado.` };
      }

      // Check for relationships before devarion
      var relationshipCheck = this._checkRelationships(entityType, entityId);
      if (!relationshipCheck.canDevare) {
        return { 
          success: false, 
          message: `Não é possível excluir: ${relationshipCheck.reason}` 
        };
      }

      // Perform soft devare by updating status
      var softDevareResult = this.createOrUpdate(entityType, {
        [idField]: entityId,
        Status: 'INATIVO',
        Data_Inativacao: new Date(),
        Inativado_Por: userInfo.nome || userInfo.celular || 'Sistema'
      }, userInfo);

      if (softDevareResult.success) {
        LoggerService.logEvent('info', 
          `[AdvancedCrudService] ${entityType} inativado com sucesso.`, {
            entityId: entityId,
            user: userInfo.nome || userInfo.celular
          });
        
        return { 
          success: true, 
          message: `${entityType.charAt(0).toUpperCase() + entityType.slice(1)} inativado com sucesso!` 
        };
      }

      return softDevareResult;

    } catch (e) {
      LoggerService.logEvent('error', 
        '[AdvancedCrudService] Erro no devareWithValidation.', { 
          error: e.message, 
          stack: e.stack, 
          entityType, 
          entityId 
        });
      return { success: false, message: 'Erro interno ao inativar registro.' };
    }
  },

  /**
   * Bulk operation with transaction-like behavior
   * @param {string} entityType The type of entity
   * @param {object[]} dataArray Array of data objects to process
   * @param {string} operation The operation type ('create', 'update', 'devare')
   * @param {object} userInfo User information for audit
   * @returns {{success: boolean, message: string, results: object[]}}
   */
  bulkOperation: function(entityType, dataArray, operation, userInfo = {}) {
    try {
      if (!Array.isArray(dataArray)) {
        LoggerService.logEvent('error', '[AdvancedCrudService] Operação em lote falhou: dataArray não é um array.', {
          entityType: entityType,
          operation: operation,
          receivedType: typeof dataArray
        });
        return { success: false, message: 'Erro: Os dados fornecidos para a operação em lote são inválidos.' };
      }

      var results = [];
      var successCount = 0;
      var errorCount = 0;

      for (var i = 0; i < dataArray.length; i++) {
        var data = dataArray[i];
        var result;

        switch (operation) {
          case 'create':
          case 'update':
            result = this.createOrUpdateRecord(entityType, data, null, userInfo);
            break;
            result = this.createOrUpdateRecord(entityType, data, null, userInfo);
            break;
          case 'devare':
            var idField = this._getIdFieldForEntity(entityType);
            result = this.devareWithValidation(entityType, data[idField], userInfo);
            break;
          default:
            result = { success: false, message: `Operação '${operation}' não reconhecida.` };
        }

        results.push({
          index: i,
          data: data,
          result: result
        });

        if (result.success) {
          successCount++;
        } else {
          errorCount++;
        }
      }

      LoggerService.logEvent('info', 
        `[AdvancedCrudService] Operação em lote concluída.`, {
          entityType,
          operation,
          total: dataArray.length,
          success: successCount,
          errors: errorCount,
          user: userInfo.nome || userInfo.celular
        });

      return {
        success: errorCount === 0,
        message: `Operação em lote: ${successCount} sucessos, ${errorCount} erros.`,
        results: results
      };

    } catch (e) {
      LoggerService.logEvent('error', 
        '[AdvancedCrudService] Erro na operação em lote.', { 
          error: e.message, 
          stack: e.stack, 
          entityType, 
          operation 
        });
      return { 
        success: false, 
        message: 'Erro interno na operação em lote.',
        results: []
      };
    }
  },

  /**
   * @private
   * Gets sheet name for entity type
   */
  _getSheetNameForEntity: function(entityType) {
    try {
      var logical = this._resolveLogicalEntity(entityType);
      if (typeof SchemaService !== 'undefined' && SchemaService.getSheetName) {
        var sheet = SchemaService.getSheetName(logical);
        if (sheet) return sheet;
      }
    } catch (e) {}
    // Fallback to legacy static mapping
    var mapping = {
      'alunos': 'Alunos',
      'monitores': 'Monitores',
      'rotas': 'Rotas',
      'secretarios': 'Secretarios',
      'escolas': 'Escolas',
      'eventos': 'Eventos',
      'incidentes': 'Incidentes',
      'alunos_cpf': 'Alunos_CPF',
      'frequencia': 'Frequencia',
      'frequencia_detalhada': 'Frequencia_Detalhada',
      'viagens': 'Viagens',
      'onibus': 'Onibus',
      'logs': 'Logs'
    };
    return mapping[entityType.toLowerCase()];
  },

  /**
   * @private
   * Gets ID field name for entity type
   */
  _getIdFieldForEntity: function(entityType) {
    try {
      var logical = this._resolveLogicalEntity(entityType);
      if (typeof SchemaService !== 'undefined' && SchemaService.getSchema) {
        var schema = SchemaService.getSchema(logical) || {};
        // Prefer required ID_* fields
        var keys = Object.keys(schema);
        for (var i = 0; i < keys.length; i++) {
          var k = keys[i];
          var def = schema[k] || {};
          if (/^ID_/i.test(k) && def.required) return k;
        }
        // Fallback to first ID_* field
        for (var j = 0; j < keys.length; j++) {
          var kk = keys[j];
          if (/^ID_/i.test(kk)) return kk;
        }
      }
    } catch (e) {}
    // Fallback legacy mapping
    var mapping = {
      'alunos': 'RA_Aluno',
      'monitores': 'ID_Monitor',
      'rotas': 'ID_Rota',
      'secretarios': 'ID_Secretario',
      'escolas': 'Nome_Escola',
      'eventos': 'ID_Evento',
      'incidentes': 'ID_Incidente',
      'alunos_cpf': 'ID_Aluno_CPF',
      'frequencia': 'ID_Frequencia',
      'frequencia_detalhada': 'ID_Frequencia_Detalhada',
      'viagens': 'ID_Viagem',
      'onibus': 'ID_Onibus',
      'logs': 'ID_Log'
    };
    return mapping[entityType.toLowerCase()];
  },

  /**
   * @private
   * Gets required fields for entity type
   */
  _getRequiredFields: function(entityType) {
    try {
      var logical = this._resolveLogicalEntity(entityType);
      if (typeof SchemaService !== 'undefined' && SchemaService.getSchema) {
        var schema = SchemaService.getSchema(logical) || {};
        return Object.keys(schema).filter(function(k){ return schema[k] && schema[k].required; });
      }
    } catch (e) {}
    // Fallback legacy mapping (best-effort)
    var mapping = {
      'alunos': ['RA_Aluno', 'Nome_Completo', 'CPF', 'ID_Rota', 'Nome_Escola'],
      'monitores': ['ID_Monitor', 'Nome_Completo', 'Celular_Monitor'],
      'rotas': ['ID_Rota', 'Nome_Rota', 'Nome_Escola', 'Turno', 'ID_Onibus', 'ID_Monitor', 'Celular_Monitor', 'Descricao_Rota', 'Link_Google_Maps', 'Vagas_Totais_no_Veiculo', 'Celular_Secretario'],
      'secretarios': ['ID_Secretario', 'Nome_Completo', 'Telefone_Secretario', 'Email_Secretario', 'Nome_Escola_Atribuida'],
      'escolas': ['Nome_Escola', 'Nome_Secretario', 'Celular_Secretario', 'Email_Secretario', 'Endereco_Escola', 'Status'],
      'eventos': ['ID_Evento', 'Nome_Evento', 'Data_Evento', 'Nome_Escola', 'Descricao_Evento', 'ID_Rota', 'RA_Aluno', 'Celular_Monitor', 'Nome_Escola_Evento'],
      'incidentes': ['ID_Incidente', 'Data_Incidente', 'Tipo_Incidente', 'Descricao_Incidente', 'Envolvidos'],
      'alunos_cpf': ['ID_Aluno_CPF', 'CPF', 'RA_Aluno'],
      'frequencia': ['ID_Frequencia', 'Data_Registro', 'ID_Monitor', 'Nome_Monitor', 'ID_Rota', 'Email_Registro', 'Alunos_Presentes', 'Alunos_Ausentes', 'Lista_Alunos_Presentes', 'Lista_Alunos_Ausentes', 'Tipo_Registro', 'Turno'],
      'frequencia_detalhada': ['ID_Frequencia_Detalhada', 'ID_Frequencia', 'RA_Aluno', 'Status_Frequencia', 'Observacao'],
      'viagens': ['ID_Viagem', 'Data_Viagem', 'ID_Rota', 'ID_Onibus', 'ID_Monitor', 'Hora_Saida', 'Hora_Chegada', 'Distancia_Percorrida', 'Combustivel_Consumido', 'Observacoes'],
      'onibus': ['ID_Onibus', 'Placa', 'Modelo', 'Capacidade_Total'],
      'logs': ['ID_Log', 'Timestamp', 'Nivel', 'Mensagem', 'Contexto']
    };
    return mapping[entityType.toLowerCase()] || [];
  },

  /**
   * @private
   * Gets phone fields for entity type
   */
  _getPhoneFields: function(entityType) {
    try {
      var logical = this._resolveLogicalEntity(entityType);
      if (typeof SchemaService !== 'undefined' && SchemaService.getSchema) {
        var schema = SchemaService.getSchema(logical) || {};
        return Object.keys(schema).filter(function(k){ return schema[k] && schema[k].type === 'phone'; });
      }
    } catch (e) {}
    // Fallback legacy mapping
    var mapping = {
      'alunos': ['Celular_Responsavel'],
      'monitores': ['Celular_Monitor'],
      'rotas': ['Celular_Monitor', 'Celular_Secretario'],
      'secretarios': ['Telefone_Secretario'],
      'escolas': ['Celular_Secretario'],
      'eventos': ['Celular_Monitor'],
      'viagens': ['Celular_Monitor']
    };
    return mapping[entityType.toLowerCase()] || [];
  },

  /**
   * @private
   * Resolve plural/lowercase entityType to logical
(Content truncated due to size limit. Use page ranges or line ranges to read remaining content)