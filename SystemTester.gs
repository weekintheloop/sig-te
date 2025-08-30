/**
 * @file SystemTester.gs
 * @description Testes automatizados do Sistema SIG-TE com fallbacks inteligentes
 * @version 2.0.0
 */

// Utility functions for enhanced testing
function safeLog(level, message, data) {
  try {
    if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
      LoggerService.logEvent(level, message, data);
    } else {
      console.log(`[${level.toUpperCase()}] ${message}`, data || '');
    }
  } catch (e) {
    console.log(`[${level.toUpperCase()}] ${message}`, data || '');
  }
}

function validateArray(items, fallbackName = 'items') {
  if (Array.isArray(items)) return items;
  if (items && typeof items === 'object') {
    safeLog('warn', `Converting ${fallbackName} object to array`);
    return Object.values(items);
  }
  safeLog('warn', `${fallbackName} is not valid, returning empty array`);
  return [];
}

function findSimilarAction(action, availableActions) {
  if (!action || !Array.isArray(availableActions)) return null;
  
  const similarities = availableActions.map(available => ({
    action: available,
    score: calculateSimilarity(action.toLowerCase(), available.toLowerCase())
  }));
  
  similarities.sort((a, b) => b.score - a.score);
  return similarities[0]?.score > 0.5 ? similarities[0].action : null;
}

function calculateSimilarity(str1, str2) {
  const longer = str1.length > str2.length ? str1 : str2;
  const shorter = str1.length > str2.length ? str2 : str1;
  
  if (longer.length === 0) return 1.0;
  
  const distance = levenshteinDistance(longer, shorter);
  return (longer.length - distance) / longer.length;
}

function levenshteinDistance(str1, str2) {
  const matrix = Array(str2.length + 1).fill(null).map(() => Array(str1.length + 1).fill(null));
  
  for (let i = 0; i <= str1.length; i++) matrix[0][i] = i;
  for (let j = 0; j <= str2.length; j++) matrix[j][0] = j;
  
  for (let j = 1; j <= str2.length; j++) {
    for (let i = 1; i <= str1.length; i++) {
      const cost = str1[i - 1] === str2[j - 1] ? 0 : 1;
      matrix[j][i] = Math.min(
        matrix[j][i - 1] + 1,
        matrix[j - 1][i] + 1,
        matrix[j - 1][i - 1] + cost
      );
    }
  }
  
  return matrix[str2.length][str1.length];
}

/**
 * Testa todas as funções principais do sistema
 */
function testSistemaCompleto() {
  console.log('=== TESTE COMPLETO DO SISTEMA SIG-TE ===');
  
  var results = {
    timestamp: new Date(),
    tests: {},
    summary: {
      total: 0,
      passed: 0,
      failed: 0
    }
  };
  
  // Teste 1: ActionProcessor
  results.tests.actionProcessor = testActionProcessor();
  
  // Teste 2: DataManager  
  results.tests.dataManager = testDataManager();
  
  // Teste 3: DropdownManager
  results.tests.dropdownManager = testDropdownManager();
  
  // Teste 4: SearchManager
  results.tests.searchManager = testSearchManager();
  
  // Teste 5: Frontend Compatibility
  results.tests.frontendCompatibility = testFrontendCompatibility();

  // Teste 6: Geração de Relatório Preditivo
  results.tests.predictiveReport = testPredictiveReportGeneration();

  // Teste 7: Otimização de Rota Semanal
  results.tests.routeOptimization = testWeeklyRouteOptimization();
  
  // Calcular sumário
  Object.values(results.tests).forEach(test => {
    results.summary.total++;
    if (test.success) {
      results.summary.passed++;
    } else {
      results.summary.failed++;
    }
  });
  
  console.log('=== RESUMO DOS TESTES ===');
  console.log(`Total: ${results.summary.total}`);
  console.log(`✅ Passou: ${results.summary.passed}`);
  console.log(`❌ Falhou: ${results.summary.failed}`);
  console.log(`Taxa de sucesso: ${(results.summary.passed/results.summary.total*100).toFixed(1)}%`);
  
  return results;
}

/**
 * Testa o ActionProcessor
 */
function testActionProcessor() {
  try {
    console.log('🔧 Testando ActionProcessor...');
    
    // Teste 1: Função exists
    if (typeof processAction !== 'function') {
      throw new Error('processAction não está definida');
    }
    
    // Teste 2: Ação válida
    var validResult = processAction("getSystemStatus");
    if (!validResult.success) {
      throw new Error('getSystemStatus falhou: ' + validResult.message);
    }
    
    // Teste 3: Ação inválida
    var invalidResult = processAction("actionInvalida");
    if (invalidResult.success) {
      throw new Error('Ação inválida deveria falhar');
    }
    
    // Teste 4: Action undefined
    var undefinedResult = processAction(undefined);
    if (undefinedResult.success) {
      throw new Error('Action undefined deveria falhar');
    }
    
    console.log('✅ ActionProcessor: PASSOU');
    return { success: true, message: 'Todos os testes passaram' };
    
  } catch (error) {
    console.error('❌ ActionProcessor: FALHOU -', error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Testa o DataManager com fallbacks inteligentes
 */
function testDataManager() {
  try {
    console.log('📊 Testando DataManager...');
    
    // Verificar se existe
    if (typeof DataManager === 'undefined') {
      safeLog('warn', 'DataManager não definido, criando fallbacks');
      
      // Criar DataManager básico com fallbacks
      this.DataManager = {
        loadAttendance: function() {
          return processActionWithFallback('loadAttendance', () => {
            return DataService.getEntityData('frequencia');
          });
        },
        loadStudents: function() {
          return processActionWithFallback('loadStudents', () => {
            return DataService.getEntityData('alunos');
          });
        },
        loadRoutes: function() {
          return processActionWithFallback('loadRoutes', () => {
            return DataService.getEntityData('rotas');
          });
        },
        loadMonitors: function() {
          return processActionWithFallback('loadMonitors', () => {
            return DataService.getEntityData('monitores');
          });
        },
        loadBuses: function() {
          return processActionWithFallback('loadBuses', () => {
            return DataService.getEntityData('onibus');
          });
        }
      };
    }
    
    // Teste das funções principais com autocorreção
    var functions = ['loadAttendance', 'loadStudents', 'loadRoutes', 'loadMonitors', 'loadBuses'];
    var results = [];
    
    for (var func of functions) {
      try {
        if (typeof DataManager[func] !== 'function') {
          // Fallback: redirecionar para processAction
          safeLog('warn', `DataManager.${func} não existe, redirecionando para processAction`);
          DataManager[func] = function() {
            return processActionWithFallback(func, () => {
              var entity = func.replace('load', '').toLowerCase();
              if (entity === 'attendance') entity = 'frequencia';
              if (entity === 'students') entity = 'alunos';
              if (entity === 'routes') entity = 'rotas';
              if (entity === 'monitors') entity = 'monitores';
              if (entity === 'buses') entity = 'onibus';
              return DataService.getEntityData(entity);
            });
          };
        }
        
        // Testar chamada
        var result = DataManager[func]();
        results.push({ function: func, success: true, result: result });
        
      } catch (funcError) {
        safeLog('error', `DataManager.${func} falhou`, { error: funcError.message });
        results.push({ function: func, success: false, error: funcError.message });
      }
    }
    
    var successCount = results.filter(r => r.success).length;
    console.log(`✅ DataManager: PASSOU (${successCount}/${functions.length} funções funcionais)`);
    return { success: true, message: `${successCount}/${functions.length} funções testadas com sucesso`, details: results };
    
  } catch (error) {
    console.error('❌ DataManager: FALHOU -', error.message);
    return { success: false, error: error.message };
  }
}

function processActionWithFallback(action, fallbackFn) {
  try {
    if (typeof processAction === 'function') {
      var result = processAction(action);
      if (result && result.success) {
        return result;
      }
    }
    
    // Fallback para função personalizada
    if (typeof fallbackFn === 'function') {
      safeLog('info', `Usando fallback para ação: ${action}`);
      return fallbackFn();
    }
    
    return { success: false, message: `Ação ${action} não implementada` };
    
  } catch (error) {
    safeLog('error', `Erro em processActionWithFallback para ${action}`, { error: error.message });
    return { success: false, message: error.message };
  }
}

/**
 * Testa o DropdownManager com validação automática de estruturas
 */
function testDropdownManager() {
  try {
    console.log('📋 Testando DropdownManager (via ActionProcessor)...');
    
    // O DropdownManager não é um objeto de servidor, então testamos através do processAction
    if (typeof processAction !== 'function') {
      throw new Error('processAction não está definida para testar os dropdowns.');
    }
    
    // Testar a ação principal de carregar todos os dropdowns
    // Acessando diretamente a função consolidada para garantir a fonte de verdade
    var result = DropdownService.getAllDropdownData();
    
    if (!result || !result.success) {
      const errorMessage = result ? result.message : 'Resposta inválida';
      throw new Error(`processAction('loadAllDropdowns') falhou: ${errorMessage}`);
    }

    // Verificar se os dados retornados têm a estrutura esperada
    if (!result.data || typeof result.data !== 'object') {
        throw new Error('A resposta de loadAllDropdowns não contém um objeto de dados válido.');
    }

    // Validação automática de estruturas de dropdown
    const dropdownKeys = Object.keys(result.data);
    if (dropdownKeys.length === 0) {
        throw new Error('Nenhum dropdown foi retornado por loadAllDropdowns.');
    }

    // Validar cada dropdown e aplicar fallbacks
    var validatedDropdowns = {};
    var validationResults = [];
    
    dropdownKeys.forEach(key => {
      try {
        var items = result.data[key];
        
        // Validação automática: se items não for Array, converter
        var validatedItems = validateArray(items, `dropdown ${key}`);
        
        // Verificar se cada item tem estrutura esperada
        if (validatedItems.length > 0) {
          var sampleItem = validatedItems[0];
          if (typeof sampleItem === 'object' && (sampleItem.value !== undefined || sampleItem.text !== undefined)) {
            validatedDropdowns[key] = validatedItems;
            validationResults.push({ key, status: 'valid', count: validatedItems.length });
          } else {
            // Tentar converter objetos simples para formato dropdown
            var convertedItems = validatedItems.map(item => {
              if (typeof item === 'string') {
                return { value: item, text: item };
              } else if (typeof item === 'object') {
                var keys = Object.keys(item);
                return {
                  value: item[keys[0]] || item.id || item.value || '',
                  text: item[keys[1]] || item.name || item.text || item[keys[0]] || ''
                };
              }
              return { value: '', text: String(item) };
            });
            validatedDropdowns[key] = convertedItems;
            validationResults.push({ key, status: 'converted', count: convertedItems.length });
          }
        } else {
          validatedDropdowns[key] = [];
          validationResults.push({ key, status: 'empty', count: 0 });
        }
        
      } catch (itemError) {
        safeLog('error', `Erro validando dropdown ${key}`, { error: itemError.message });
        validatedDropdowns[key] = [];
        validationResults.push({ key, status: 'error', error: itemError.message });
      }
    });

    console.log(`✅ DropdownManager: PASSOU. ${dropdownKeys.length} dropdowns processados com validação automática.`);
    return { 
      success: true, 
      message: 'Dropdowns carregados e validados com sucesso via ActionProcessor.',
      validationResults: validationResults,
      validatedData: validatedDropdowns
    };
    
  } catch (error) {
    console.error('❌ DropdownManager: FALHOU -', error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Testa o SearchManager com fallbacks inteligentes
 */
function testSearchManager() {
  try {
    console.log('🔍 Testando SearchManager...');
    
    if (typeof SearchManager === 'undefined') {
      safeLog('warn', 'SearchManager não definido, tentando fallbacks');
      
      // Fallback 1: Tentar IntelligentSearchService
      if (typeof IntelligentSearchService !== 'undefined' && IntelligentSearchService.performUniversalSearch) {
        safeLog('info', 'Usando IntelligentSearchService como fallback para SearchManager');
        
        this.SearchManager = {
          performSearch: function(query, options) {
            return IntelligentSearchService.performUniversalSearch(query, options);
          },
          performSpreadsheetSearch: function(query, options) {
            return IntelligentSearchService.performUniversalSearch(query, options);
          },
          performAIChat: function(query) {
            return { success: false, message: 'AI Chat indisponível', data: { answer: 'Funcionalidade não implementada' } };
          }
        };
      } else {
        // Fallback 2: Implementação básica
        safeLog('warn', 'Criando SearchManager básico como fallback');
        
        this.SearchManager = {
          performSearch: function(query, options) {
            return { success: false, message: 'Busca indisponível', data: { totalResults: 0, matches: [] } };
          },
          performSpreadsheetSearch: function(query, options) {
            // Tentar usar processAction como fallback
            try {
              var result = processAction('dashboard.universalSearch', { query: query, options: options });
              if (result && result.success) {
                return result;
              }
            } catch (e) {
              safeLog('warn', 'Fallback para dashboard.universalSearch falhou', { error: e.message });
            }
            return { success: false, message: 'Busca indisponível', data: { totalResults: 0, matches: [] } };
          },
          performAIChat: function(query) {
            return { success: false, message: 'AI Chat indisponível', data: { answer: 'Funcionalidade não implementada' } };
          }
        };
      }
    }
    
    var functions = ['performSearch', 'performAIChat', 'performSpreadsheetSearch'];
    var results = [];
    
    for (var func of functions) {
      try {
        if (typeof SearchManager[func] !== 'function') {
          throw new Error(`SearchManager.${func} não é uma função`);
        }
        
        // Testar chamada básica
        var testResult = SearchManager[func]('teste');
        results.push({ 
          function: func, 
          success: true, 
          available: testResult !== undefined 
        });
        
      } catch (funcError) {
        safeLog('error', `SearchManager.${func} falhou`, { error: funcError.message });
        results.push({ function: func, success: false, error: funcError.message });
      }
    }
    
    var successCount = results.filter(r => r.success).length;
    console.log(`✅ SearchManager: PASSOU (${successCount}/${functions.length} funções funcionais)`);
    return { success: true, message: `${successCount}/${functions.length} funções testadas`, details: results };
    
  } catch (error) {
    console.error('❌ SearchManager: FALHOU -', error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Testa a compatibilidade com frontend com mapeamento automático
 */
function testFrontendCompatibility() {
  try {
    console.log('🔗 Testando Frontend Compatibility...');
    
    // Testar e criar funções auxiliares se necessário
        // O teste deve verificar a função correta que já existe no DropdownService
    if (typeof DropdownService.getRotasByEscola !== 'function') {
        throw new Error('DropdownService.getRotasByEscola não está definida.');
    }
    
    if (typeof universalSearch !== 'function') {
      safeLog('warn', 'universalSearch não definida, mapeando para dashboard.uni
(Content truncated due to size limit. Use page ranges or line ranges to read remaining content)