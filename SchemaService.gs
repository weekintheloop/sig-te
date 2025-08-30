/**
 * @fileoverview SchemaService - A single source of truth for all data entity schemas in the SIG-TE system.
 * This service provides a centralized data dictionary, ensuring consistency between frontend and backend.
 *
 * @version 2.0.0
 * @author Cascade
 */

if (typeof globalThis.SchemaService === 'undefined') {
  globalThis.SchemaService = (() => {

  /**
   * @typedef {Object} FieldDefinition
   * @property {string} type - The data type (e.g., 'string', 'number', 'date', 'boolean', 'cpf', 'phone').
   * @property {boolean} required - Whether the field is mandatory.
   * @property {string} label - The user-friendly label for UI elements.
   * @property {any} [defaultValue] - The default value for the field.
   * @property {Object} [validation] - Validation rules (e.g., { maxLength: 100 }).
   * @property {string[]} [options] - For 'select' type fields.
   */

  /**
   * @typedef {Object.<string, FieldDefinition>} EntitySchema
   */

  // --- START OF CENTRALIZED SCHEMA DEFINITION ---

  const SHEET_NAMES = {
    EVENTOS: 'Eventos',
    INCIDENTES: 'Incidentes',
    ESCOLAS: 'Escolas',
    MONITORES: 'Monitores',
    ALUNOS_CPF: 'Alunos_CPF',
    ALUNOS: 'Alunos',
    FREQUENCIA: 'Frequencia',
    FREQUENCIA_DETALHADA: 'Frequencia_Detalhada',
    ROTAS: 'Rotas',
    SECRETARIOS: 'Secretarios',
    VIAGENS: 'Viagens',
    ONIBUS: 'Onibus',
    LOGS: 'Logs',
    BACKUP: 'Backup',
    CONFIG_SISTEMA: 'ConfigSistema'
  };

  const SHEET_HEADERS = {
    EVENTOS: ["ID_Evento", "Timestamp", "Tipo_Evento", "Descricao", "Usuario_Responsavel", "Detalhes_Adicionais"],
    INCIDENTES: ["ID_Incidente", "Timestamp", "ID_Viagem", "Tipo_Incidente", "Descricao_Ocorrencia", "Gravidade", "Status_Resolucao", "Partes_Envolvidas"],
    ESCOLAS: ["ID_Escola", "Nome_Escola", "Endereco_Completo", "Telefone", "Email_Diretoria", "Coordenadas_GPS", "Status_Escola", "Data_Cadastro"],
    MONITORES: ["ID_Monitor", "Nome_Completo", "CPF", "Telefone", "Email", "Endereco", "Data_Contratacao", "Status_Atividade", "ID_Rota_Atribuida"],
    ALUNOS_CPF: ["RA", "CPF_Aluno", "CPF_Responsavel_1", "CPF_Responsavel_2"],
    ALUNOS: ["RA", "Nome_Completo", "Data_Nascimento", "Nome_Mae", "Nome_Pai", "Endereco", "Telefone_Responsavel", "Escola_Ano_Turma", "ID_Rota", "Ponto_Embarque", "Horario_Embarque", "Periodo", "Status_Cadastro", "Necessidades_Especiais", "Observacoes", "Necessita_Acompanhante"],
    FREQUENCIA: ["Timestamp", "Data_Frequencia", "ID_Rota", "ID_Monitor", "Celular_Monitor", "Nome_Aluno", "RA_Aluno", "Status_Frequencia", "Observacoes", "Nome_Escola", "Periodo", "Horario", "Qtd_Presentes", "Qtd_Ausentes"],
    FREQUENCIA_DETALHADA: ["ID_Frequencia_Detalhada", "ID_Frequencia", "RA_Aluno", "Status_Ida", "Status_Volta", "Justificativa", "Observacoes_Adicionais", "Status_Frequencia"],
    ROTAS: ["ID_Rota", "Nome_Rota", "Descricao_Itinerario", "Horario_Inicio", "Horario_Fim", "ID_Onibus", "ID_Monitor_Titular", "ID_Monitor_Suplente", "Capacidade_Maxima", "Status_Rota", "Nome_Escola", "Turno"],
    SECRETARIOS: ["ID_Secretario", "Nome_Completo", "Email", "Telefone", "Escola_Vinculada", "Nivel_Acesso", "Status", "Data_Cadastro"],
    VIAGENS: ["ID_Viagem", "ID_Rota", "ID_Onibus", "ID_Monitor", "Data_Viagem", "Periodo", "Horario_Saida_Real", "Horario_Chegada_Real", "Ocorrencias", "Status_Viagem"],
    ONIBUS: ["ID_Onibus", "Placa", "Modelo", "Ano_Fabricacao", "Capacidade_Passageiros", "Data_Ultima_Inspecao", "Status_Onibus", "Capacidade_Total"],
    LOGS: ["Timestamp", "Nivel", "Servico", "Mensagem", "Detalhes", "Usuario", "IP", "UserAgent"]
  };

  /**
   * @const {Object.<string, EntitySchema>} SCHEMAS
   * @description Central repository for all entity schemas.
   */
  const SCHEMAS = {
    Aluno: {
      ID_Aluno: { type: 'string', required: true, label: 'ID Aluno' },
      RA: { type: 'string', required: true, label: 'RA' },
      CPF: { type: 'cpf', required: true, label: 'CPF' },
      Nome_Completo: { type: 'string', required: true, label: 'Nome Completo' },
      Data_Nascimento: { type: 'date', required: true, label: 'Data de Nascimento' },
      Nome_Escola: { type: 'string', required: true, label: 'Escola' },
      ID_Rota: { type: 'string', required: true, label: 'Rota' },
      Status: { type: 'select', required: true, label: 'Status', options: ['ATIVO', 'INATIVO', 'MATRICULADO', 'AFASTADO'], defaultValue: 'MATRICULADO' },
      Necessita_Acompanhante: { type: 'boolean', required: false, label: 'Necessita Acompanhante', defaultValue: false },
      Endereco_Residencial: { type: 'string', required: false, label: 'Endereço' },
    },
    Escola: {
      ID_Escola: { type: 'string', required: true, label: 'ID Escola' },
      Nome_Escola: { type: 'string', required: true, label: 'Nome da Escola' },
      Endereco_Completo: { type: 'string', required: false, label: 'Endereço Completo' },
      Telefone: { type: 'phone', required: false, label: 'Telefone' },
      Email_Diretoria: { type: 'string', required: false, label: 'E-mail da Diretoria' },
      Coordenadas_GPS: { type: 'string', required: false, label: 'Coordenadas GPS' },
    },
    Rota: {
      ID_Rota: { type: 'string', required: true, label: 'ID Rota' },
      Nome_Rota: { type: 'string', required: true, label: 'Nome da Rota' },
      ID_Monitor: { type: 'string', required: true, label: 'Monitor' },
      ID_Onibus: { type: 'string', required: true, label: 'Ônibus' },
      Nome_Escola: { type: 'string', required: true, label: 'Escola' },
      Turno: { type: 'select', required: true, label: 'Turno', options: ['MANHA', 'TARDE', 'NOITE'] },
      Status_Rota: { type: 'select', required: true, label: 'Status', options: ['ATIVA', 'INATIVA', 'MANUTENCAO'], defaultValue: 'ATIVA' },
      Horario_Ida: { type: 'time', required: false, label: 'Horário de Ida' },
      Horario_Volta: { type: 'time', required: false, label: 'Horário de Volta' },
      Distancia_KM: { type: 'number', required: false, label: 'Distância (KM)' },
      Vagas_Ocupadas: { type: 'number', required: false, label: 'Vagas Ocupadas', validation: { readonly: true } },
    },
    Monitor: {
      ID_Monitor: { type: 'string', required: true, label: 'ID Monitor' },
      Nome_Completo: { type: 'string', required: true, label: 'Nome Completo' },
      Celular: { type: 'phone', required: true, label: 'Celular' },
      Status: { type: 'select', required: true, label: 'Status', options: ['ATIVO', 'INATIVO', 'LICENCA'], defaultValue: 'ATIVO' },
      ID_Rota_Atribuida: { type: 'string', required: false, label: 'Rota Atribuída' },
      Data_Contratacao: { type: 'date', required: false, label: 'Data de Contratação' },
    },
    Onibus: {
      ID_Onibus: { type: 'string', required: true, label: 'ID Ônibus' },
      Placa: { type: 'string', required: true, label: 'Placa' },
      Modelo: { type: 'string', required: false, label: 'Modelo' },
      Capacidade_Total: { type: 'number', required: true, label: 'Capacidade Total' },
      Status_Veiculo: { type: 'select', required: true, label: 'Status', options: ['ATIVO', 'MANUTENCAO', 'INATIVO'], defaultValue: 'ATIVO' },
      Ano_Fabricacao: { type: 'number', required: false, label: 'Ano de Fabricação' },
      Ultima_Revisao: { type: 'date', required: false, label: 'Última Revisão' },
    },
    Secretario: {
      ID_Secretario: { type: 'string', required: true, label: 'ID Secretário' },
      Nome_Secretario: { type: 'string', required: true, label: 'Nome Completo' },
      Celular: { type: 'phone', required: true, label: 'Celular' },
      Nome_Escola: { type: 'string', required: true, label: 'Escola' },
      Status: { type: 'select', required: true, label: 'Status', options: ['ATIVO', 'INATIVO', 'LICENCA'], defaultValue: 'ATIVO' },
      Data_Contratacao: { type: 'date', required: false, label: 'Data de Contratação' },
    },
    Frequencia: {
        ID_Frequencia: { type: 'string', required: true, label: 'ID Frequência' },
        ID_Aluno: { type: 'string', required: true, label: 'Aluno' },
        ID_Rota: { type: 'string', required: true, label: 'Rota' },
        Nome_Escola: { type: 'string', required: true, label: 'Escola' },
        Data: { type: 'date', required: true, label: 'Data' },
        Tipo_Viagem: { type: 'select', required: true, label: 'Período', options: ['IDA', 'VOLTA'] },
        Status_Frequencia: { type: 'select', required: true, label: 'Status', options: ['PRESENTE', 'AUSENTE', 'JUSTIFICADO'] },
        Timestamp_Registro: { type: 'datetime', required: true, label: 'Timestamp Registro', validation: { readonly: true } },
    },
    // Basic schemas for entities previously in Config.gs
    Evento: SHEET_HEADERS.EVENTOS.reduce((acc, header) => {
      acc[header] = { type: 'string', required: false, label: header.replace(/_/g, ' ') };
      return acc;
    }, {}),
    Incidente: SHEET_HEADERS.INCIDENTES.reduce((acc, header) => {
      acc[header] = { type: 'string', required: false, label: header.replace(/_/g, ' ') };
      return acc;
    }, {}),
    Viagem: SHEET_HEADERS.VIAGENS.reduce((acc, header) => {
      acc[header] = { type: 'string', required: false, label: header.replace(/_/g, ' ') };
      return acc;
    }, {}),
  };

  /**
   * @const {Object.<string, Function>} FORMATTERS
   * @description Central repository for dropdown text formatters.
   */
  const FORMATTERS = {
    Rotas: (item) => `${item.ID_Rota} - ${item.Nome_Rota} (${item.Nome_Escola} - ${item.Turno})`,
    Monitores: (item) => `${item.Nome_Completo} (${item.Celular})`,
    Alunos: (item) => `${item.Nome_Completo} (RA: ${item.RA})`,
    Onibus: (item) => `${item.Placa} - ${item.Modelo}`,
  };

  /**
   * Alignment layer between UI entities and spreadsheet headers.
   */
  const ENTITY_TO_SHEET = {
    Aluno: 'ALUNOS',
    Rota: 'ROTAS',
    Monitor: 'MONITORES',
    Secretario: 'SECRETARIOS',
    Onibus: 'ONIBUS',
    Frequencia: 'FREQUENCIA',
    Evento: 'EVENTOS',
    Incidente: 'INCIDENTES',
    Escola: 'ESCOLAS',
    Viagem: 'VIAGENS',
  };

  /**
   * FIELD_ALIASES maps logical schema field names to actual sheet header names when they differ.
   * Only specify differences; identical names are resolved directly.
   */
  const FIELD_ALIASES = {
    Aluno: {
      // UI/schema -> SHEET_HEADERS.ALUNOS
      ID_Aluno: 'RA',
      CPF: 'CPF_Aluno',
      Endereco_Residencial: 'Endereco',
      Nome_Escola: 'Escola_Ano_Turma', // consolidated field in current headers
      Status: 'Status_Cadastro',
      Necessita_Acompanhante: 'Necessidades_Especiais',
      Data_Nascimento: 'Data_Nascimento',
      ID_Rota: 'ID_Rota',
    },
    Rota: {
      Vagas_Ocupadas: 'Capacidade_Maxima', // best-effort mapping; calculated elsewhere
      Horario_Ida: 'Horario_Inicio',
      Horario_Volta: 'Horario_Fim',
      ID_Onibus: 'ID_Onibus',
      ID_Monitor: 'ID_Monitor_Titular',
      Status_Rota: 'Status_Rota',
    },
    Monitor: {
      Celular: 'Telefone',
      Status: 'Status_Atividade',
    },
    Secretario: {
      Nome_Secretario: 'Nome_Completo',
      Nome_Escola: 'Escola_Vinculada',
      Celular: 'Telefone',
    },
    Onibus: {
      Capacidade_Total: 'Capacidade_Passageiros',
      Status_Veiculo: 'Status_Onibus',
      Ultima_Revisao: 'Data_Ultima_Inspecao',
    },
    Frequencia: {
      ID_Frequencia: 'ID_Frequencia_Detalhada',
      ID_Aluno: 'RA_Aluno',
      Tipo_Viagem: 'Periodo',
      Timestamp_Registro: 'Timestamp',
      Status_Frequencia: 'Status_Frequencia',
    }
  };

  // --- END OF CENTRALIZED SCHEMA DEFINITION ---


  /**
   * Returns headers for a given sheet key.
   * @param {string} sheetKey One of keys in SHEET_NAMES/SHEET_HEADERS (e.g., 'ALUNOS').
   * @returns {string[]|null}
   */
  const getSheetHeaders = (sheetKey) => {
    try {
      return SHEET_HEADERS[sheetKey] || null;
    } catch (e) {
      return null;
    }
  };

  /**
   * Normalize a logical entity record to an array matching the spreadsheet header order.
   * Uses aliases when names differ and fills missing fields with null/default.
   * @param {string} entityName e.g., 'Aluno'
   * @param {Object} record key/value pairs using logical schema names
   * @returns {{header:string[], row:any[]}} normalized row ready to be appended
   */
  const normalizeToHeaders = (entityName, record) => {
    const sheetKey = ENTITY_TO_SHEET[entityName];
    const headers = getSheetHeaders(sheetKey) || [];
    const schema = SCHEMAS[entityName] || {};
    const alias = (FIELD_ALIASES[entityName] || {});

    const row = headers.map((header) => {
      // Try direct match by header name first
      if (record.hasOwnProperty(header)) return record[header];
      // Try reverse alias lookup
      const logicalKey = Object.keys(alias).find((k) => alias[k] === header);
      if (logicalKey && record.hasOwnProperty(logicalKey)) return record[logicalKey];
      // Try case-insensitive match
      const ciKey = Object.keys(record).find((k) => k.toLowerCase() === header.toLowerCase());
      if (ciKey) return record[ciKey];
      // Fallback to default from schema if present
      const logicalFromSchema = Object.keys(schema).find((k) => (alias[k] || k) === header);
      if (logicalFromSchema && schema[logicalFromSchema] && schema[logicalFromSchema].hasOwnProperty('defaultValue')) {
        return schema[logicalFromSchema].defaultValue;
      }
      return null;
    });

    return { header: headers, row };
  };

  /**
   * Validate alignment between SCHEMAS and SHEET_HEADERS, returning diagnostics without throwing.
   * Enhanced: provides suggestions for alias mappings, fuzzy matches and severity classification.
   * @returns {{success:boolean, details:Object}} details include per-entity missing/extraneous fields and suggestions
   */
  const validateAlignment = () => {

    // Helper: normalize header text for fuzzy comparison
    const normalize = (s) => {
      if (!s && s !== '') return '';
      return String(s).toLowerCase().replace(/[\s\-_\.]+/g, '').replace(/[^a-z0-9]/g, '');
    };

    // Helper: Levenshtein distance (iterative)
    const levenshtein = (a, b) => {
      a = a || '';
      b = b || '';
      const al = a.length;
      const bl = b.length;
      if (al === 0) return bl;
      if (bl === 0) return al;
      const matrix = Array.from({ length: al + 1 }, () => new Array(bl + 1).fill(0));
      for (let i = 0; i <= al; i++) matrix[i][0] = i;
      for (let j = 0; j <= bl; j++) matrix[0][j] = j;
      for (let i = 1; i <= al; i++) {
        for (let j = 1; j <= bl; j++) {
          const cost = a[i - 1] === b[j - 1] ? 0 : 1;
          matrix[i][j] = Math.min(
            matrix[i - 1][j] + 1,      // deletion
            matrix[i][j - 1] + 1,      // insertion
            matrix[i - 1][j - 1] + cost // substitution
          );
        }
      }
      return matrix[al][bl];
    };

    // Scoring function: lower is better (distance ratio)
    const similarityScore = (s1, s2) => {
      const n1 = normalize(s1);
      const n2 = normalize(s2);
      if (n1.length === 0 && n2.length === 0) return 0;
      const dist = levenshtein(n1, n2);
      const maxLen = Math.max(n1.length, n2.length) || 1;
      return dist / maxLen; // 0..1 where 0 means identical
    };

    const details = {};

    Object.keys(ENTITY_TO_SHEET).forEach((entity) => {
      const sheetKey = ENTITY_TO_SHEET[entity];
      const headers = getSheetHeaders(sheetKey) || [];
      const schema = SCHEMAS[entity] || {};
      const alias = FIELD_ALIASES[entity] || {};
      const logicalToHeader = (k) => alias[k] || k;
      const schemaProjected = Object.keys(schema).map(logicalToHeader);

      // direct differences
      const missingInHeaders = schemaProjected.filter(h => !headers.includes(h));
      const extraInHeaders = headers.filter(h => !schemaProjected.includes(h));

      // Build suggestion list: try to match missing schema header names to extra sheet headers
      const suggestions = [];
      missingInHeaders.forEach(missing => {
        let best = { candidate: null, score: 1.0 };
        extraInHeaders.forEach(extra => {
          const score = similarityScore(missing, extra);
          if (score < best.score) {
            best = { candidate: extra, score };
          }
        });

        // Accept suggestion if similarity is high enough (threshold)
        // threshold 0.35 is conservative; adjust if necessary
        if (best.candidate && best.score <= 0.35) {
          // Find logical key that produced the missing projection (reverse alias or direct)
          const logicalKey = Object.keys(schema).find(k => (alias[k] || k) === missing) || null;
          suggestions.push({
            missingHeader: missing,
            suggestedHeader: best.candidate,
            similarity: 1 - best.score,
            logicalKey: logicalKey
          });
        } else {
          suggestions.push({
            missingHeader: missing,
            suggestedHeader: null,
            similarity: null,
            logicalKey: Object.keys(schema).find(k => (alias[k] || k) === missing) || null
          });
        }
      });

      // Also attempt to detect likely aliases not yet declared: reverse matches where schema logical names exist
      const aliasCandidates = {};
      Object.keys(schema).forEach(logical => {
        const projected = logicalToHeader(logical);
        if (!headers.includes(projected)) {
          // Try to find a header that closely matches either logical or label
          const label = (schema[logical] && schema[logical].label) ? schema[logical].label : logical;
          let best = { candidate: null, score: 1.0, reason: null };
          headers.forEach(h => {
            const s1 = similarityScore(projected, h);
            const s2 = similarityScore(label, h);
            const chosen = s1 <= s2 ? { score: s1, reason: 'projected' } : { score: s2, reason: 'label' };
            if (chosen.score < best.score) {
              best = { candidate: h, score: chosen.score, reason: chosen.reason };
            }
          });
          if (best.candidate && best.score <= 0.35) {
            aliasCandidates[logical] = { header: best.candidate, confidence: 1 - best.score, reason: best.reason };
          }
        }
      });

      // Severity classification
      const severity = (missingInHeaders.length > 0) ? (missingInHeaders.length > 3 ? 'critical' : 'warning') : (extraInHeaders.length > 0 ? 'info' : 'ok');

      details[entity] = {
        sheetKey,
        missingInHeaders,
        extraInHeaders,
        headerCount: headers.length,
        schemaFieldCount: Object.keys(schema).length,
        suggestions,
        aliasCandidates,
        severity
      };
    });

    const success = Object.values(details).every((d) => d.missingInHeaders.length === 0 && d.extraInHeaders.length === 0);
    return { success, details };
  };

  /**
   * Returns the schema for a given entity.
   * @param {string} entityName - The name of the entity (e.g., 'Aluno', 'Rota').
   * @returns {EntitySchema | null} The schema object or null if not found.
   */
  const getSchema = (entityName) => {
    return SCHEMAS[entityName] || null;
  };

  /**
   * Resolve the actual sheet name for a logical entity.
   * @param {string} entityName One of SCHEMAS keys (e.g., 'Aluno')
   * @returns {string|null} The sheet name (e.g., 'Alunos') or null
   */
  const getSheetName = (entityName) => {
    try {
      const key = ENTITY_TO_SHEET[entityName];
      return key ? SHEET_NAMES[key] : null;
    } catch (e) {
      return null;
    }
  };

  /**
   * Map a sheet header-keyed record to logical schema keys using aliases.
   * @param {string} entityName
   * @param {Object} record header-keyed object
   * @returns {Object} logical-keyed object
   */
  const mapFromHeaders = (entityName, record) => {
    const schema = SCHEMAS[entityName] || {};
    const alias = FIELD_ALIASES[entityName] || {};
    // Build header->logical map: prefer explicit alias reverse, then direct matches
    const reverse = {};
    Object.keys(schema).forEach((logical) => {
      const header = alias[logical] || logical;
      reverse[header] = logical;
    });
    const logicalObj = {};
    Object.keys(record || {}).forEach((header) => {
      const logical = reverse[header] || Object.keys(reverse).find(k => k.toLowerCase() === header.toLowerCase() && reverse[k]) && reverse[Object.keys(reverse).find(k => k.toLowerCase() === header.toLowerCase())];
      if (logical) {
        logicalObj[logical] = record[header];
      } else {
        // keep unmapped header as-is to not lose data (optional)
        logicalObj[header] = record[header];
      }
    });
    return logicalObj;
  };

  /**
   * Returns the dropdown formatter for a given entity type.
   * @param {string} entityType - The type of the entity for the dropdown.
   * @returns {Function | null} The formatter function or null.
   */
  const getFormatter = (entityType) => {
    return FORMATTERS[entityType] || ((item) => item.text || item.value);
  };

  /**
   * Returns a comprehensive list of all sheets to be created, including their names and headers.
   * @returns {Array<{sheetKey: string, sheetName: string, headers: string[]}>}
   */
  const getAllSheetData = () => {
    return Object.keys(SHEET_NAMES).map(sheetKey => {
      const sheetName = SHEET_NAMES[sheetKey];
      const headers = SHEET_HEADERS[sheetKey] || [];
      return { sheetKey, sheetName, headers };
    }).filter(s => s.headers.length > 0); // Filter out sheets with no headers defined
  };

  return {
    getSchema,
    getFormatter,
    getSheetHeaders,
    getSheetName,
    normalizeToHeaders,
    validateAlignment,
    mapFromHeaders,
    getAllSheetData, // Expose the new function
  };
})();
  // Se já existir, apenas registra que não redeclaramos
} else {
  Logger.log('SchemaService já definida - pulando redeclaração');
}

 /**
 * Exposes SchemaService.getSchema to be callable from the frontend.
 * @param {string} entityName The name of the entity.
 * @returns {Object} The schema for the entity.
 */
function getSchema(entityName) {
  return SchemaService.getSchema(entityName);
}

/**
 * Exposes a lightweight alignment report to the frontend or for logs.
 * @returns {Object} alignment report
 */
function getSchemaAlignmentReport() {
  try {
    return SchemaService.validateAlignment();
  } catch (e) {
    return { success: false, error: String(e) };
  }
}
