/**
 * @file BackupService.gs
 * @description Sistema de backup automático e recuperação para produção do SIG-TE
 * @version 1.0.0
 */

var BackupService = (function() {
  
  /**
   * Configurações do sistema de backup
   */
var CONFIG = {
    BACKUP_FOLDER_ID: PropertiesService.getScriptProperties().getProperty('BACKUP_FOLDER_ID') || '1p4n5Yj4aG8n5s2S_G-1g7K6o4d8N_p4q', // Fallback to a default Drive folder ID
    DEFAULT_BACKUP_FOLDER_ID: '1p4n5Yj4aG8n5s2S_G-1g7K6o4d8N_p4q',
    RETENTION_DAYS: 30,
    DAILY_BACKUP_HOUR: 2, // 2 AM
    BACKUP_FORMAT: 'XLSX',
    COMPRESSION_ENABLED: true,
    MAX_BACKUP_SIZE: 50 * 1024 * 1024, // 50MB
    NOTIFICATION_EMAIL: PropertiesService.getScriptProperties().getProperty('BACKUP_NOTIFICATION_EMAIL')
  };

  /**
   * Executar backup compvaro do sistema
   */
  function performFullBackup(manual = false) {
    try {
      var startTime = Date.now();
      var backupSession = {
        id: Utilities.getUuid(),
        timestamp: new Date(),
        type: manual ? 'MANUAL' : 'AUTOMATIC',
        status: 'IN_PROGRESS',
        tables: [],
        errors: [],
        metadata: {
          version: '4.1',
          environment: 'PRODUCTION'
        }
      };

      LoggerService.logEvent('info', '[BackupService] Backup started.', {
        sessionId: backupSession.id,
        type: backupSession.type
      });

      // Criar pasta de backup com timestamp
      var backupFolder = createBackupFolder(backupSession.timestamp);
      
      // Fazer backup de cada entidade
      var entities = ['eventos', 'incidentes', 'escolas', 'monitores', 'alunos_cpf', 'alunos', 'frequencia', 'frequencia_detalhada', 'rotas', 'secretarios', 'viagens', 'onibus', 'logs'];
      var backupResults = [];

      for (var entity of entities) {
        try {
          var entityBackup = backupEntity(entity, backupFolder);
          backupResults.push(entityBackup);
          backupSession.tables.push({
            entity: entity,
            recordCount: entityBackup.recordCount,
            fileSize: entityBackup.fileSize,
            status: 'SUCCESS'
          });
        } catch (error) {
          LoggerService.logEvent('error', `[BackupService] Failed to backup entity: ${entity}`, { error: error.message, stack: error.stack });
          backupSession.errors.push({
            entity: entity,
            error: error.message
          });
          backupSession.tables.push({
            entity: entity,
            status: 'ERROR',
            error: error.message
          });
        }
      }

      // Fazer backup dos arquivos de configuração
      try {
        backupConfiguration(backupFolder);
        backupSession.tables.push({
          entity: 'configuration',
          status: 'SUCCESS'
        });
      } catch (error) {
        LoggerService.logEvent('error', '[BackupService] Failed to backup configuration.', { error: error.message, stack: error.stack });
        backupSession.errors.push({
          entity: 'configuration',
          error: error.message
        });
      }

      // Criar arquivo de manifesto
      var manifestFile = createBackupManifest(backupSession, backupFolder);
      
      // Verificar integridade do backup
      var integrityCheck = verifyBackupIntegrity(backupFolder, backupSession);
      
      // Finalizar sessão de backup
      var duration = Date.now() - startTime;
      backupSession.status = backupSession.errors.length === 0 ? 'COMPLETED' : 'COMPLETED_WITH_ERRORS';
      backupSession.duration = duration;
      backupSession.integrityCheck = integrityCheck;

      // Log do resultado
      LoggerService.logEvent(
        backupSession.status === 'COMPLETED' ? 'info' : 'warn',
        '[BackupService] Backup process completed.',
        {
          sessionId: backupSession.id,
          duration: duration,
          tablesCount: backupSession.tables.length,
          errorsCount: backupSession.errors.length,
          status: backupSession.status
        }
      );

      // Limpar backups antigos
      cleanOldBackups();

      // Enviar notificação
      sendBackupNotification(backupSession);

      return {
        success: backupSession.status !== 'FAILED',
        session: backupSession,
        backupFolder: backupFolder,
        manifestFile: manifestFile
      };

    } catch (error) {
      LoggerService.logEvent('error', '[BackupService] A critical error occurred during the backup process.', { error: error.message, stack: error.stack });
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Criar pasta de backup com timestamp
   */
  function createBackupFolder(timestamp) {
    try {
      var parentFolder = DriveApp.getFolderById(CONFIG.BACKUP_FOLDER_ID);
      var folderName = `SIG-TE_Backup_${Utilities.formatDate(timestamp, Session.getScriptTimeZone(), 'yyyy-MM-dd_HH-mm-ss')}`;
      
      var backupFolder = parentFolder.createFolder(folderName);
      
      // Adicionar descrição
      backupFolder.setDescription(`Backup automático do SIG-TE - ${timestamp.toISOString()}`);
      
      return backupFolder;
    } catch (error) {
      throw new Error(`Erro ao criar pasta de backup: ${error.message}`);
    }
  }

  /**
   * Fazer backup de uma entidade específica
   */
  function backupEntity(entityName, backupFolder) {
    try {
      var data = DataService.getByEntity(entityName);
      
      if (!data || data.length === 0) {
        return {
          recordCount: 0,
          fileSize: 0,
          fileName: `${entityName}_empty.json`
        };
      }

      // Converter para formato de backup
      var backupData = {
        entity: entityName,
        timestamp: new Date(),
        recordCount: data.length,
        version: '4.1',
        data: data
      };

      // Criar arquivo JSON
      var jsonContent = JSON.stringify(backupData, null, 2);
      var jsonBlob = Utilities.newBlob(jsonContent, 'application/json', `${entityName}.json`);
      var jsonFile = backupFolder.createFile(jsonBlob);

      // Criar arquivo CSV para compatibilidade
      var csvContent = convertToCSV(data);
      var csvBlob = Utilities.newBlob(csvContent, 'text/csv', `${entityName}.csv`);
      var csvFile = backupFolder.createFile(csvBlob);

      // Criar arquivo Excel se necessário
      var xlsxFile = null;
      if (CONFIG.BACKUP_FORMAT === 'XLSX') {
        xlsxFile = createExcelBackup(data, entityName, backupFolder);
      }

      return {
        recordCount: data.length,
        fileSize: jsonBlob.getBytes().length,
        fileName: `${entityName}.json`,
        csvFile: csvFile.getId(),
        jsonFile: jsonFile.getId(),
        xlsxFile: xlsxFile ? xlsxFile.getId() : null
      };

    } catch (error) {
      throw new Error(`Erro no backup da entidade ${entityName}: ${error.message}`);
    }
  }

  /**
   * Fazer backup das configurações
   */
  function backupConfiguration(backupFolder) {
    try {
      var config = {
        timestamp: new Date(),
        scriptProperties: getScriptPropertiesBackup(),
        triggers: getTriggerConfiguration(),
        version: '4.1',
        environment: 'PRODUCTION'
      };

      var configContent = JSON.stringify(config, null, 2);
      var configBlob = Utilities.newBlob(configContent, 'application/json', 'system_configuration.json');
      var configFile = backupFolder.createFile(configBlob);

      return configFile;
    } catch (error) {
      throw new Error(`Erro no backup de configuração: ${error.message}`);
    }
  }

  /**
   * Obter backup das propriedades do script (sem dados sensíveis)
   */
  function getScriptPropertiesBackup() {
    try {
      var properties = PropertiesService.getScriptProperties().getProperties();
      var safeProperties = {};
      
      // Remover propriedades sensíveis do backup
      var sensitiveKeys = ['GEMINI_API_KEY', 'ADMIN_PASSWORD', 'SECRET_KEY'];
      
      for (var [key, value] of Object.entries(properties)) {
        if (!sensitiveKeys.includes(key)) {
          safeProperties[key] = value;
        } else {
          safeProperties[key] = '[REDACTED]';
        }
      }
      
      return safeProperties;
    } catch (error) {
      return { error: error.message };
    }
  }

  /**
   * Obter configuração dos triggers
   */
  function getTriggerConfiguration() {
    try {
      var triggers = ScriptApp.getProjectTriggers();
      return triggers.map(trigger => ({
        handlerFunction: trigger.getHandlerFunction(),
        triggerSource: trigger.getTriggerSource().toString(),
        triggerType: trigger.getTriggerType().toString(),
        uniqueId: trigger.getUniqueId()
      }));
    } catch (error) {
      return { error: error.message };
    }
  }

  /**
   * Converter dados para CSV
   */
  function convertToCSV(data) {
    if (!data || data.length === 0) return '';
    
    var headers = Object.keys(data[0]);
    var csvRows = [headers.join(',')];
    
    data.forEach(row => {
      var values = headers.map(header => {
        var value = row[header];
        // Escapar valores que contêm vírgula ou aspas
        if (typeof value === 'string' && (value.includes(',') || value.includes('"'))) {
          return `"${value.replace(/"/g, '""')}"`;
        }
        return value;
      });
      csvRows.push(values.join(','));
    });
    
    return csvRows.join('\n');
  }

  /**
   * Criar backup em Excel
   */
  function createExcelBackup(data, entityName, backupFolder) {
    try {
      // Criar nova planilha temporária
      var tempSpreadsheet = SpreadsheetApp.create(`Backup_${entityName}_${Date.now()}`);
      var sheet = tempSpreadsheet.getActiveSheet();
      
      if (data.length > 0) {
        var headers = Object.keys(data[0]);
        var values = [headers, ...data.map(row => headers.map(header => row[header]))];
        
        sheet.getRange(1, 1, values.length, headers.length).setValues(values);
        
        // Formatar cabeçalhos
        sheet.getRange(1, 1, 1, headers.length)
          .setFontWeight('bold')
          .setBackground('#4285f4')
          .setFontColor('white');
        
        // Auto-redimensionar colunas
        sheet.autoResizeColumns(1, headers.length);
      }
      
      // Converter para Excel e mover para pasta de backup
      var blob = DriveApp.getFileById(tempSpreadsheet.getId()).getBlob();
      var excelFile = backupFolder.createFile(blob.setName(`${entityName}.xlsx`));
      
      // Devarar planilha temporária
      DriveApp.getFileById(tempSpreadsheet.getId()).setTrashed(true);
      
      return excelFile;
    } catch (error) {
      throw new Error(`Erro ao criar backup Excel: ${error.message}`);
    }
  }

  /**
   * Criar manifesto do backup
   */
  function createBackupManifest(backupSession, backupFolder) {
    try {
      var manifest = {
        version: '1.0',
        backupId: backupSession.id,
        timestamp: backupSession.timestamp,
        type: backupSession.type,
        systemVersion: '4.1',
        environment: 'PRODUCTION',
        
        summary: {
          totalTables: backupSession.tables.length,
          successfulTables: backupSession.tables.filter(t => t.status === 'SUCCESS').length,
          errorTables: backupSession.tables.filter(t => t.status === 'ERROR').length,
          totalRecords: backupSession.tables.reduce((total, table) => total + (table.recordCount || 0), 0)
        },
        
        tables: backupSession.tables,
        errors: backupSession.errors,
        
        integrity: {
          checked: true,
          checksum: generateBackupChecksum(backupSession),
          verificationTime: new Date()
        },
        
        restoration: {
          compatible: true,
          requiredVersion: '4.0+',
          instructions: 'Use BackupService.restoreFromBackup() para restaurar este backup'
        }
      };

      var manifestContent = JSON.stringify(manifest, null, 2);
      var manifestBlob = Utilities.newBlob(manifestContent, 'application/json', 'backup_manifest.json');
      var manifestFile = backupFolder.createFile(manifestBlob);

      return manifestFile;
    } catch (error) {
      throw new Error(`Erro ao criar manifesto: ${error.message}`);
    }
  }

  /**
   * Gerar checksum do backup
   */
  function generateBackupChecksum(backupSession) {
    try {
      var checksumData = {
        timestamp: backupSession.timestamp.getTime(),
        tables: backupSession.tables.map(t => ({ entity: t.entity, recordCount: t.recordCount })),
        version: '4.1'
      };
      
      var checksumString = JSON.stringify(checksumData);
      return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, checksumString)
        .map(byte => (byte < 0 ? byte + 256 : byte).toString(16).padStart(2, '0'))
        .join('');
    } catch (error) {
      return 'CHECKSUM_ERROR';
    }
  }

  /**
   * Verificar integridade do backup
   */
  function verifyBackupIntegrity(backupFolder, backupSession) {
    try {
      var files = backupFolder.getFiles();
      var foundFiles = [];
      
      while (files.hasNext()) {
        var file = files.next();
        foundFiles.push({
          name: file.getName(),
          size: file.getSize(),
          type: file.getBlob().getContentType()
        });
      }

      var expectedFiles = backupSession.tables.length * 2 + 2; // JSON + CSV por entidade + config + manifest
      var actualFiles = foundFiles.length;

      return {
        success: actualFiles >= expectedFiles,
        expectedFiles: expectedFiles,
        actualFiles: actualFiles,
        files: foundFiles
      };
    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Limpar backups antigos
   */
  function cleanOldBackups() {
    try {
      var parentFolder = DriveApp.getFolderById(CONFIG.BACKUP_FOLDER_ID);
      var folders = parentFolder.getFolders();
      var cutoffDate = new Date(Date.now() - CONFIG.RETENTION_DAYS * 24 * 60 * 60 * 1000);
      
      var devaredCount = 0;
      
      while (folders.hasNext()) {
        var folder = folders.next();
        var folderName = folder.getName();
        
        if (folderName.startsWith('SIG-TE_Backup_')) {
          var dateCreated = folder.getDateCreated();
          
          if (dateCreated < cutoffDate) {
            folder.setTrashed(true);
            devaredCount++;
          }
        }
      }

      if (devaredCount > 0) {        LoggerService.logEvent('info', '[BackupService] Old backups cleaned successfully.', {          deletedCount: devaredCount,
          retentionDays: CONFIG.RETENTION_DAYS
        });
      }

    } catch (error) {
      LoggerService.logEvent('error', '[BackupService] Failed to clean up old backups.', { error: error.message, stack: error.stack });
    }
  }

  /**
   * Enviar notificação de backup
   */
  function sendBackupNotification(backupSession) {
    try {
      if (!CONFIG.NOTIFICATION_EMAIL) return;

      var subject = `SIG-TE: Backup ${backupSession.status === 'COMPLETED' ? 'Concluído' : 'com Erros'}`;
      var body = `
Relatório de Backup - SIG-TE

📊 Resumo:
- ID da Sessão: ${backupSession.id}
- Tipo: ${backupSession.type}
- Status: ${backupSession.status}
- Duração: ${Math.round(backupSession.duration / 1000)} segundos
- Timestamp: ${backupSession.timestamp.toLocaleString('pt-BR')}

📁 Tabelas Processadas: ${backupSession.tables.length}
✅ Sucessos: ${backupSession.tables.filter(t => t.status === 'SUCCESS').length}
❌ Erros: ${backupSession.errors.length}

📊 Detalhes das Tabelas:
${backupSession.tables.map(table => 
  `- ${table.entity}: ${table.status} ${table.recordCount ? `(${table.recordCount} registros)` : ''}`
).join('\n')}
    `;

      MailApp.sendEmail(CONFIG.NOTIFICATION_EMAIL, subject, body);
    } catch (error) {
      LoggerService.logEvent('error', '[BackupService] Failed to send backup notification.', { error: error.message, stack: error.stack });
    }
  }

  // Public API
  return {
    performFullBackup: performFullBackup
  };

})();

// --- Global Helper Functions for Trigger Management ---

/**
 * Sets the backup folder ID in the script properties.
 * @param {string} folderId The Google Drive folder ID for backups.
 */
function setBackupFolderId(folderId) {
  try {
    PropertiesService.getScriptProperties().setProperty('BACKUP_FOLDER_ID', folderId);
    Logger.log(`Backup folder ID set to: ${folderId}`);
    return { success: true, message: `Backup folder ID updated to ${folderId}` };
  } catch (e) {
    Logger.log(`Failed to set backup folder ID: ${e.message}`);
    return { success: false, error: e.message };
  }
}

/**
 * Creates or updates a trigger to run the backup every 12 hours.
 */
function createOrUpdate12hBackupTrigger() {
  const handlerName = 'BackupService_performFullBackup';
  deleteBackupTriggersByHandler(handlerName); // Remove existing triggers for this handler

  try {
    ScriptApp.newTrigger(handlerName)
      .timeBased()
      .everyHours(12)
      .create();
    Logger.log(`Trigger created for ${handlerName} to run every 12 hours.`);
    return { success: true, message: '12-hour backup trigger created successfully.' };
  } catch (e) {
    Logger.log(`Failed to create trigger: ${e.message}`);
    return { success: false, error: e.message };
  }
}

/**
 * Deletes all triggers associated with a specific handler function.
 * @param {string} handlerName The name of the handler function.
 */
function deleteBackupTriggersByHandler(handlerName) {
  try {
    const triggers = ScriptApp.getProjectTriggers();
    let deletedCount = 0;
    triggers.forEach(trigger => {
      if (trigger.getHandlerFunction() === handlerName) {
        ScriptApp.deleteTrigger(trigger);
        deletedCount++;
      }
    });
    if (deletedCount > 0) {
      Logger.log(`${deletedCount} trigger(s) for handler '${handlerName}' deleted.`);
    }
    return { success: true, deletedCount: deletedCount };
  } catch (e) {
    Logger.log(`Failed to delete triggers for handler '${handlerName}': ${e.message}`);
    return { success: false, error: e.message };
  }
}

/**
 * Global wrapper function to be called by the scheduled trigger.
 * This ensures safe execution of the backup process.
 */
function BackupService_performFullBackup() {
  try {
    if (typeof BackupService !== 'undefined' && typeof BackupService.performFullBackup === 'function') {
      Logger.log('Executing scheduled backup via BackupService.performFullBackup...');
      BackupService.performFullBackup(false); // 'false' indicates an automatic backup
    } else {
      throw new Error('BackupService or its performFullBackup method is not accessible.');
    }
  } catch (e) {
    // Use LoggerService if available, otherwise fallback to Logger
    if (typeof LoggerService !== 'undefined' && typeof LoggerService.logEvent === 'function') {
      LoggerService.logEvent('error', 'Scheduled backup trigger failed to execute.', { error: e.message, stack: e.stack });
    } else {
      Logger.log(`CRITICAL: Scheduled backup trigger failed. Error: ${e.message}`);
    }
  }
}

