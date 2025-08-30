/**
 * @file PromptService.gs
 * @description Serviço para gerenciar e fornecer acesso aos prompts do Prompt Framework.
 * @version 1.0.0
 */

/**
 * @namespace PromptService
 * @description Encapsula a lógica para interagir com o PROMPT_FRAMEWORK.
 */
if (typeof globalThis.PromptService === 'undefined') {
  globalThis.PromptService = (function() {

  /**
   * Retorna todos os prompts disponíveis no framework.
   * Útil para funcionalidades como a paleta de comandos.
   *
   * @returns {Array<Object>} Uma lista de todos os objetos de prompt.
   */
  function getAllPrompts() {
    try {
      if (!PROMPT_FRAMEWORK || !PROMPT_FRAMEWORK.prompts) {
        throw new Error('PROMPT_FRAMEWORK não está definido ou está malformado.');
      }
      return PROMPT_FRAMEWORK.prompts;
    } catch (error) {
      LoggerService.logEvent('error', `[PromptService] Falha ao buscar todos os prompts: ${error.message}`);
      return [];
    }
  }

  /**
   * Retorna prompts contextuais com base em uma categoria (seção do sistema).
   * Mapeia categorias mais genéricas para as categorias do framework.
   *
   * @param {string} category - A categoria ou seção atual (ex: 'Rotas', 'Alunos').
   * @returns {Array<Object>} Uma lista de prompts filtrados pela categoria.
   */
  function getContextualPrompts(category) {
    try {
      const allPrompts = getAllPrompts();
      if (!category) {
        // Retorna prompts genéricos ou de 'Boas-vindas' se nenhuma categoria for fornecida
        return allPrompts.filter(p => p.category === 'Geral' || !p.category);
      }

      // O frontend pode enviar nomes de seção como 'gerenciamento-rotas'. Normalizamos para 'Rotas'.
      const normalizedCategory = _normalizeCategory(category);

      const filteredPrompts = allPrompts.filter(p => _normalizeCategory(p.category) === normalizedCategory);
      
      LoggerService.logEvent('info', `[PromptService] Fornecendo ${filteredPrompts.length} prompts para a categoria '${normalizedCategory}'.`);
      return filteredPrompts;

    } catch (error) {
      LoggerService.logEvent('error', `[PromptService] Falha ao buscar prompts para a categoria '${category}': ${error.message}`);
      return [];
    }
  }

  /**
   * Normaliza o nome da categoria para correspondência.
   * Converte 'gerenciamento-rotas' para 'Rotas', por exemplo.
   * @private
   */
  function _normalizeCategory(categoryName) {
    if (!categoryName) return '';
    const lowerCaseName = categoryName.toLowerCase();
    if (lowerCaseName.includes('rota')) return 'rotas';
    if (lowerCaseName.includes('aluno')) return 'alunos';
    if (lowerCaseName.includes('escola')) return 'escolas';
    if (lowerCaseName.includes('incidente')) return 'incidentes';
    if (lowerCaseName.includes('comunicacao')) return 'comunicação';
    // Capitaliza a primeira letra para correspondência exata se não houver regra
    return categoryName.charAt(0).toUpperCase() + categoryName.slice(1).toLowerCase();
  }


  // Expor as funções públicas
  return {
    getAllPrompts: getAllPrompts,
    getContextualPrompts: getContextualPrompts
  };

})();
  // Se já existir, apenas registra que não redeclaramos
} else {
  Logger.log('PromptService já definida - pulando redeclaração');
}

// --- Funções Expostas para o Frontend --- //

/**
 * Função global para ser chamada pelo `google.script.run` a partir do frontend.
 * @param {string} category A seção do sistema para a qual obter prompts.
 * @returns {Array<Object>} A lista de prompts contextuais.
 */
function getContextualPrompts(category) {
  return PromptService.getContextualPrompts(category);
}

/**
 * Função global para obter todos os prompts, para a paleta de comandos.
 * @returns {Array<Object>} A lista completa de prompts.
 */
function getAllPrompts() {
  return PromptService.getAllPrompts();
}
