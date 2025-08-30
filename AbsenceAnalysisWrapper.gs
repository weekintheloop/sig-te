/**
 * Wrapper functions for AbsenceAnalysisService
 * Provides global functions to avoid namespace conflicts
 */

/**
 * Analisa padrões de ausência - função wrapper global
 * @param {Object} options - Opções de análise
 * @returns {Object} Resultado da análise
 */
function analyzeAbsencePatterns(options = {}) {
  try {
    if (typeof AbsenceAnalysisService !== 'undefined' && AbsenceAnalysisService) {
      return AbsenceAnalysisService.analyzeAbsencePatterns(options);
    } else {
      return {
        success: false,
        message: 'AbsenceAnalysisService não está disponível',
        error: 'SERVICE_UNAVAILABLE'
      };
    }
  } catch (error) {
    return {
      success: false,
      message: 'Erro ao executar análise de ausências: ' + error.message,
      error: error.message
    };
  }
}

/**
 * Testa o serviço de análise de ausências - função wrapper global
 * @returns {Object} Resultado do teste
 */
function testAbsenceAnalysisService() {
  try {
    if (typeof AbsenceAnalysisService !== 'undefined' && AbsenceAnalysisService) {
      return AbsenceAnalysisService.testAbsenceAnalysisService();
    } else {
      return {
        success: false,
        message: 'AbsenceAnalysisService não está disponível para teste',
        error: 'SERVICE_UNAVAILABLE'
      };
    }
  } catch (error) {
    return {
      success: false,
      message: 'Erro ao testar AbsenceAnalysisService: ' + error.message,
      error: error.message
    };
  }
}
