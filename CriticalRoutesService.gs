/**
 * @file CriticalRoutesService.gs
 * @description Serviço para identificação de rotas críticas (>90% capacidade) e sugestão de alternativas
 * @version 1.0.0
 */

var CriticalRoutesService = (function() {
  
  /**
   * Configurações do serviço de rotas críticas
   */
  const CRITICAL_ROUTES_CONFIG = {
    CRITICAL_THRESHOLD: 0.90, // 90% de capacidade
    WARNING_THRESHOLD: 0.80,  // 80% de capacidade
    UNDERUTILIZED_THRESHOLD: 0.50, // 50% de capacidade
    MAX_TRANSFER_DISTANCE: 10, // km máximos para transferência
    ANALYSIS_CACHE_DURATION: 300000, // 5 minutos
    PRIORITY_LEVELS: {
      CRITICAL: 'CRÍTICA',
      HIGH: 'ALTA',
      MEDIUM: 'MÉDIA',
      LOW: 'BAIXA'
    }
  };

  /**
   * Cache para análises de rotas
   */
  let routeAnalysisCache = new Map();

  /**
   * =================================================================
   * ================ ANÁLISE DE ROTAS CRÍTICAS =====================
   * =================================================================
   */

  /**
   * Identifica rotas críticas e gera sugestões de alternativas
   * @param {Object} options - Opções de análise
   * @returns {Object} Análise completa das rotas críticas
   */
  function analyzeCriticalRoutes(options = {}) {
    try {
      const startTime = Date.now();
      LoggerService.logEvent('INFO', 'CriticalRoutesService.analyzeCriticalRoutes', 'Iniciando análise de rotas críticas');

      // Verificar cache
      const cacheKey = `critical_routes_${JSON.stringify(options)}`;
      if (routeAnalysisCache.has(cacheKey)) {
        const cached = routeAnalysisCache.get(cacheKey);
        if (Date.now() - cached.timestamp < CONFIG.ANALYSIS_CACHE_DURATION) {
          LoggerService.logEvent('INFO', 'CriticalRoutesService.analyzeCriticalRoutes', 'Retornando dados do cache');
          return Utils.addTimestamp({ success: true, data: cached.data, cached: true });
        }
      }

      // Obter dados das rotas
      const routesData = DataService.getByEntity('rotas');
      const studentsData = DataService.getByEntity('alunos');
      const vehiclesData = DataService.getByEntity('onibus');

      if (!routesData.success || !studentsData.success || !vehiclesData.success) {
        return Utils.handleError('Erro ao obter dados das entidades', 'CriticalRoutesService.analyzeCriticalRoutes');
      }

      // Analisar cada rota
      const routeAnalysis = analyzeRouteCapacities(routesData.data, studentsData.data, vehiclesData.data);
      
      // Identificar rotas críticas
      const criticalRoutes = identifyCriticalRoutes(routeAnalysis);
      
      // Gerar sugestões de alternativas
      const alternatives = generateAlternativeSuggestions(criticalRoutes, routeAnalysis);
      
      // Calcular estatísticas gerais
      const statistics = calculateRouteStatistics(routeAnalysis);
      
      // Gerar recomendações prioritárias
      const recommendations = generatePriorityRecommendations(criticalRoutes, alternatives);

      const result = {
        timestamp: new Date(),
        executionTime: Date.now() - startTime,
        statistics: statistics,
        criticalRoutes: criticalRoutes,
        alternatives: alternatives,
        recommendations: recommendations,
        allRoutes: routeAnalysis
      };

      // Cache resultado
      routeAnalysisCache.set(cacheKey, {
        data: result,
        timestamp: Date.now()
      });

      LoggerService.logEvent('INFO', 'CriticalRoutesService.analyzeCriticalRoutes', 
        `Análise concluída em ${Date.now() - startTime}ms`, {
          totalRoutes: routeAnalysis.length,
          criticalRoutes: criticalRoutes.length,
          alternativesGenerated: alternatives.length
        });

      return Utils.addTimestamp({ success: true, data: result });

    } catch (error) {
      LoggerService.logEvent('ERROR', 'CriticalRoutesService.analyzeCriticalRoutes', 
        `Erro na análise: ${error.message}`, { stack: error.stack });
      return Utils.handleError(error.message, 'CriticalRoutesService.analyzeCriticalRoutes');
    }
  }

  /**
   * Analisa a capacidade de cada rota
   * @param {Array} routes - Dados das rotas
   * @param {Array} students - Dados dos alunos
   * @param {Array} vehicles - Dados dos veículos
   * @returns {Array} Análise de capacidade por rota
   */
  function analyzeRouteCapacities(routes, students, vehicles) {
    const routeAnalysis = [];

    routes.forEach(route => {
      try {
        // Encontrar veículo associado
        const vehicle = vehicles.find(v => v.ID_Onibus === route.ID_Onibus || v.Placa === route.Placa_Veiculo);
        const vehicleCapacity = vehicle ? (vehicle.Capacidade || vehicle.Vagas_Totais_no_Veiculo || 40) : 40;

        // Contar alunos na rota
        const routeStudents = students.filter(s => 
          s.ID_Rota === route.ID_Rota && 
          (s.Status_Frequencia === 'MATRICULADO' || s.Status_Frequencia === 'ATIVO')
        );

        // Considerar acompanhantes
        let totalOccupancy = 0;
        routeStudents.forEach(student => {
          totalOccupancy += 1; // O aluno
          if (student.Necessita_Acompanhante === 'SIM' || student.Necessita_Acompanhante === 'Sim') {
            totalOccupancy += 1; // O acompanhante
          }
        });

        const capacityUtilization = vehicleCapacity > 0 ? totalOccupancy / vehicleCapacity : 0;
        
        // Classificar criticidade
        let criticality = 'NORMAL';
        let priority = CONFIG.PRIORITY_LEVELS.LOW;
        
        if (capacityUtilization >= CRITICAL_ROUTES_CONFIG.CRITICAL_THRESHOLD) {
          criticality = 'CRÍTICA';
          priority = CONFIG.PRIORITY_LEVELS.CRITICAL;
        } else if (capacityUtilization >= CRITICAL_ROUTES_CONFIG.WARNING_THRESHOLD) {
          criticality = 'ALERTA';
          priority = CONFIG.PRIORITY_LEVELS.HIGH;
        } else if (capacityUtilization <= CRITICAL_ROUTES_CONFIG.UNDERUTILIZED_THRESHOLD) {
          criticality = 'SUBUTILIZADA';
          priority = CONFIG.PRIORITY_LEVELS.MEDIUM;
        }

        const analysis = {
          routeId: route.ID_Rota,
          routeName: route.Nome_Rota || `Rota ${route.ID_Rota}`,
          school: route.Nome_Escola || route.Escola_Atribuida,
          shift: route.Turno || 'NÃO DEFINIDO',
          vehicleId: route.ID_Onibus,
          vehiclePlate: vehicle ? vehicle.Placa : 'N/A',
          vehicleCapacity: vehicleCapacity,
          studentsCount: routeStudents.length,
          totalOccupancy: totalOccupancy,
          capacityUtilization: capacityUtilization,
          utilizationPercentage: Math.round(capacityUtilization * 100),
          criticality: criticality,
          priority: priority,
          availableSeats: Math.max(0, vehicleCapacity - totalOccupancy),
          excessStudents: Math.max(0, totalOccupancy - vehicleCapacity),
          students: routeStudents.map(s => ({
            id: s.ID_Aluno,
            name: s.Nome_Completo || s.Nome_Aluno,
            ra: s.RA,
            needsCompanion: s.Necessita_Acompanhante === 'SIM' || s.Necessita_Acompanhante === 'Sim',
            address: s.Endereco_Residencial || s.Endereco
          })),
          vehicle: vehicle,
          route: route
        };

        routeAnalysis.push(analysis);

      } catch (error) {
        LoggerService.logEvent('ERROR', 'CriticalRoutesService.analyzeRouteCapacities', 
          `Erro ao analisar rota ${route.ID_Rota}: ${error.message}`);
      }
    });

    return routeAnalysis.sort((a, b) => b.capacityUtilization - a.capacityUtilization);
  }

  /**
   * Identifica rotas críticas baseado no threshold
   * @param {Array} routeAnalysis - Análise das rotas
   * @returns {Array} Rotas críticas
   */
  function identifyCriticalRoutes(routeAnalysis) {
    return routeAnalysis.filter(route => 
      route.capacityUtilization >= CRITICAL_ROUTES_CONFIG.CRITICAL_THRESHOLD ||
      route.excessStudents > 0
    );
  }

  /**
   * Gera sugestões de alternativas para rotas críticas
   * @param {Array} criticalRoutes - Rotas críticas
   * @param {Array} allRoutes - Todas as rotas analisadas
   * @returns {Array} Sugestões de alternativas
   */
  function generateAlternativeSuggestions(criticalRoutes, allRoutes) {
    const alternatives = [];

    criticalRoutes.forEach(criticalRoute => {
      const routeAlternatives = [];

      // 1. Encontrar rotas com capacidade disponível na mesma escola/turno
      const sameSchoolRoutes = allRoutes.filter(route => 
        route.routeId !== criticalRoute.routeId &&
        route.school === criticalRoute.school &&
        route.shift === criticalRoute.shift &&
        route.availableSeats >= 5 // Pelo menos 5 vagas disponíveis
      );

      sameSchoolRoutes.forEach(route => {
        routeAlternatives.push({
          type: 'REDISTRIBUIÇÃO_MESMA_ESCOLA',
          targetRoute: route,
          availableCapacity: route.availableSeats,
          suggestedTransfers: Math.min(criticalRoute.excessStudents, route.availableSeats),
          priority: CONFIG.PRIORITY_LEVELS.HIGH,
          feasibility: 'ALTA',
          description: `Transferir ${Math.min(criticalRoute.excessStudents, route.availableSeats)} alunos para ${route.routeName}`,
          benefits: [
            'Mesma escola e turno',
            'Redução imediata da sobrecarga',
            'Mínimo impacto nos alunos'
          ]
        });
      });

      // 2. Sugerir criação de nova rota se necessário
      if (criticalRoute.excessStudents > 10) {
        routeAlternatives.push({
          type: 'NOVA_ROTA',
          suggestedCapacity: Math.ceil(criticalRoute.excessStudents * 1.2), // 20% de margem
          priority: CONFIG.PRIORITY_LEVELS.CRITICAL,
          feasibility: 'MÉDIA',
          description: `Criar nova rota para ${criticalRoute.school} - ${criticalRoute.shift}`,
          benefits: [
            'Solução definitiva para sobrecarga',
            'Melhoria na qualidade do serviço',
            'Redução de riscos de segurança'
          ],
          requirements: [
            'Veículo adicional necessário',
            'Monitor adicional',
            'Aprovação orçamentária'
          ]
        });
      }

      // 3. Sugerir upgrade de veículo
      const largerVehicles = allRoutes
        .filter(route => route.vehicleCapacity > criticalRoute.vehicleCapacity)
        .map(route => route.vehicle)
        .filter((vehicle, index, self) => 
          vehicle && self.findIndex(v => v.ID_Onibus === vehicle.ID_Onibus) === index
        );

      if (largerVehicles.length > 0) {
        const bestVehicle = largerVehicles.reduce((prev, current) => 
          (current.Capacidade || 0) > (prev.Capacidade || 0) ? current : prev
        );

        routeAlternatives.push({
          type: 'UPGRADE_VEICULO',
          currentVehicle: criticalRoute.vehicle,
          suggestedVehicle: bestVehicle,
          additionalCapacity: (bestVehicle.Capacidade || 0) - criticalRoute.vehicleCapacity,
          priority: CONFIG.PRIORITY_LEVELS.MEDIUM,
          feasibility: 'MÉDIA',
          description: `Substituir veículo por um de maior capacidade (${bestVehicle.Capacidade} lugares)`,
          benefits: [
            `+${(bestVehicle.Capacidade || 0) - criticalRoute.vehicleCapacity} lugares adicionais`,
            'Solução sem impacto nos alunos',
            'Aproveitamento da rota existente'
          ]
        });
      }

      // 4. Sugerir divisão por turnos se aplicável
      if (criticalRoute.students.length > 20) {
        routeAlternatives.push({
          type: 'DIVISAO_TURNOS',
          priority: CONFIG.PRIORITY_LEVELS.MEDIUM,
          feasibility: 'BAIXA',
          description: 'Dividir rota em dois horários diferentes',
          benefits: [
            'Redução da capacidade necessária',
            'Maior flexibilidade de horários',
            'Melhor distribuição de carga'
          ],
          requirements: [
            'Aprovação da escola',
            'Ajuste de horários escolares',
            'Comunicação com famílias'
          ]
        });
      }

      if (routeAlternatives.length > 0) {
        alternatives.push({
          criticalRoute: criticalRoute,
          alternatives: routeAlternatives.sort((a, b) => {
            const priorityOrder = { 'CRÍTICA': 4, 'ALTA': 3, 'MÉDIA': 2, 'BAIXA': 1 };
            return priorityOrder[b.priority] - priorityOrder[a.priority];
          })
        });
      }
    });

    return alternatives;
  }

  /**
   * Calcula estatísticas gerais das rotas
   * @param {Array} routeAnalysis - Análise das rotas
   * @returns {Object} Estatísticas
   */
  function calculateRouteStatistics(routeAnalysis) {
    const totalRoutes = routeAnalysis.length;
    const criticalCount = routeAnalysis.filter(r => r.criticality === 'CRÍTICA').length;
    const warningCount = routeAnalysis.filter(r => r.criticality === 'ALERTA').length;
    const underutilizedCount = routeAnalysis.filter(r => r.criticality === 'SUBUTILIZADA').length;
    const normalCount = totalRoutes - criticalCount - warningCount - underutilizedCount;

    const totalCapacity = routeAnalysis.reduce((sum, route) => sum + route.vehicleCapacity, 0);
    const totalOccupancy = routeAnalysis.reduce((sum, route) => sum + route.totalOccupancy, 0);
    const overallUtilization = totalCapacity > 0 ? totalOccupancy / totalCapacity : 0;

    const excessStudents = routeAnalysis.reduce((sum, route) => sum + route.excessStudents, 0);
    const availableSeats = routeAnalysis.reduce((sum, route) => sum + route.availableSeats, 0);

    return {
      totalRoutes: totalRoutes,
      criticalRoutes: criticalCount,
      warningRoutes: warningCount,
      underutilizedRoutes: underutilizedCount,
      normalRoutes: normalCount,
      overallUtilization: Math.round(overallUtilization * 100),
      totalCapacity: totalCapacity,
      totalOccupancy: totalOccupancy,
      excessStudents: excessStudents,
      availableSeats: availableSeats,
      criticalPercentage: Math.round((criticalCount / totalRoutes) * 100),
      efficiencyScore: Math.round((1 - (excessStudents / Math.max(totalOccupancy, 1))) * 100)
    };
  }

  /**
   * Gera recomendações prioritárias
   * @param {Array} criticalRoutes - Rotas críticas
   * @param {Array} alternatives - Alternativas sugeridas
   * @returns {Array} Recomendações prioritárias
   */
  function generatePriorityRecommendations(criticalRoutes, alternatives) {
    const recommendations = [];

    // Recomendações imediatas (críticas)
    criticalRoutes.forEach(route => {
      if (route.excessStudents > 0) {
        recommendations.push({
          priority: CONFIG.PRIORITY_LEVELS.CRITICAL,
          type: 'AÇÃO_IMEDIATA',
          title: `Rota ${route.routeName} - Sobrecarga Crítica`,
          description: `${route.excessStudents} alunos excedendo capacidade do veículo`,
          action: 'Redistribuir alunos imediatamente ou suspender embarques',
          impact: 'ALTO',
          urgency: 'IMEDIATA',
          route: route
        });
      }
    });

    // Recomendações de otimização
    alternatives.forEach(alt => {
      const bestAlternative = alt.alternatives[0];
      if (bestAlternative && bestAlternative.feasibility === 'ALTA') {
        recommendations.push({
          priority: bestAlternative.priority,
          type: 'OTIMIZAÇÃO',
          title: `Otimizar ${alt.criticalRoute.routeName}`,
          description: bestAlternative.description,
          action: bestAlternative.type,
          impact: 'MÉDIO',
          urgency: 'CURTO_PRAZO',
          benefits: bestAlternative.benefits,
          route: alt.criticalRoute
        });
      }
    });

    // Recomendações estratégicas
    if (criticalRoutes.length > 3) {
      recommendations.push({
        priority: CONFIG.PRIORITY_LEVELS.HIGH,
        type: 'ESTRATÉGICA',
        title: 'Revisão Geral do Sistema de Rotas',
        description: `${criticalRoutes.length} rotas críticas identificadas`,
        action: 'Realizar planejamento estratégico da frota',
        impact: 'MUITO_ALTO',
        urgency: 'MÉDIO_PRAZO',
        benefits: [
          'Otimização global do sistema',
          'Redução de custos operacionais',
          'Melhoria da qualidade do serviço'
        ]
      });
    }

    return recommendations.sort((a, b) => {
      const priorityOrder = { 'CRÍTICA': 4, 'ALTA': 3, 'MÉDIA': 2, 'BAIXA': 1 };
      const urgencyOrder = { 'IMEDIATA': 4, 'CURTO_PRAZO': 3, 'MÉDIO_PRAZO': 2, 'LONGO_PRAZO': 1 };
      
      const priorityDiff = priorityOrder[b.priority] - priorityOrder[a.priority];
      if (priorityDiff !== 0) return priorityDiff;
      
      return urgencyOrder[b.urgency] - urgencyOrder[a.urgency];
    });
  }

  /**
   * =================================================================
   * ================ FUNÇÕES DE SIMULAÇÃO E TESTE ==================
   * =================================================================
   */

  /**
   * Simula redistribuição de alunos entre rotas
   * @param {string} sourceRouteId - ID da rota origem
   * @param {string} targetRouteId - ID da rota destino
   * @param {number} studentCount - Número de alunos a transferir
   * @returns {Object} Resultado da simulação
   */
  function simulateStudentTransfer(sourceRouteId, targetRouteId, studentCount) {
    try {
      LoggerService.logEvent('INFO', 'CriticalRoutesService.simulateStudentTransfer', 
        `Simulando transferência de ${studentCount} alunos`);

      // Obter dados atuais
      const analysis = analyzeCriticalRoutes();
      if (!analysis.success) {
        return Utils.handleError('Erro ao obter análise das rotas', 'simulateStudentTransfer');
      }

      const sourceRoute = analysis.data.allRoutes.find(r => r.routeId === sourceRouteId);
      const targetRoute = analysis.data.allRoutes.find(r => r.routeId === targetRouteId);

      if (!sourceRoute || !targetRoute) {
        return Utils.handleError('Rota não encontrada', 'simulateStudentTransfer');
      }

      // Calcular impacto
      const newSourceOccupancy = sourceRoute.totalOccupancy - studentCount;
      const newTargetOccupancy = targetRoute.totalOccupancy + studentCount;
      
      const newSourceUtilization = newSourceOccupancy / sourceRoute.vehicleCapacity;
      const newTargetUtilization = newTargetOccupancy / targetRoute.vehicleCapacity;

      const simulation = {
        feasible: newTargetOccupancy <= targetRoute.vehicleCapacity,
        sourceRoute: {
          before: {
            occupancy: sourceRoute.totalOccupancy,
            utilization: sourceRoute.utilizationPercentage
          },
          after: {
            occupancy: newSourceOccupancy,
            utilization: Math.round(newSourceUtilization * 100)
          },
          improvement: sourceRoute.utilizationPercentage - Math.round(newSourceUtilization * 100)
        },
        targetRoute: {
          before: {
            occupancy: targetRoute.totalOccupancy,
            utilization: targetRoute.utilizationPercentage
          },
          after: {
            occupancy: newTargetOccupancy,
            utilization: Math.round(newTargetUtilization * 100)
          },
          impact: Math.round(newTargetUtilization * 100) - targetRoute.utilizationPercentage
        },
        overallImprovement: newTargetUtilization <= 1.0 && newSourceUtilization < sourceRoute.capacityUtilization
      };

      return Utils.addTimestamp({ success: true, data: simulation });

    } catch (error) {
      LoggerService.logEvent('ERROR', 'CriticalRoutesService.simulateStudentTransfer', 
        `Erro na simulação: ${error.message}`);
      return Utils.handleError(error.message, 'simulateStudentTransfer');
    }
  }

  /**
   * Função de teste do serviço
   * @returns {Object} Resultado dos testes
   */
  function testCriticalRoutesService() {
    try {
      LoggerService.logEvent('INFO', 'CriticalRoutesService.testCriticalRoutesService', 'Iniciando testes');

      const tests = [];
      const startTime = Date.now();

      // Teste 1: Análise básica
      const analysisTest = analyzeCriticalRoutes();
      tests.push({
        name: 'Análise de Rotas Críticas',
        success: analysisTest.success,
        duration: analysisTest.data ? analysisTest.data.executionTime : 0,
        details: analysisTest.success ? 
          `${analysisTest.data.statistics.totalRoutes} rotas analisadas, ${analysisTest.data.statistics.criticalRoutes} críticas` :
          analysisTest.message
      });

      // Teste 2: Cache
      const cacheTest = analyzeCriticalRoutes();
      tests.push({
        name: 'Sistema de Cache',
        success: cacheTest.success && cacheTest.data.cached === true,
        duration: 0,
        details: cacheTest.data && cacheTest.data.cached ? 'Cache funcionando' : 'Cache não utilizado'
      });

      const totalDuration = Date.now() - startTime;
      const successCount = tests.filter(t => t.success).length;

      const result = {
        timestamp: new Date(),
        totalTests: tests.length,
        successCount: successCount,
        failureCount: tests.length - successCount,
        successRate: Math.round((successCount / tests.length) * 100),
        totalDuration: totalDuration,
        tests: tests,
        status: successCount === tests.length ? 'SUCESSO' : 'FALHAS_DETECTADAS'
      };

      LoggerService.logEvent('INFO', 'CriticalRoutesService.testCriticalRoutesService', 
        `Testes concluídos: ${successCount}/${tests.length} sucessos`);

      return Utils.addTimestamp({ success: true, data: result });

    } catch (error) {
      LoggerService.logEvent('ERROR', 'CriticalRoutesService.testCriticalRoutesService', 
        `Erro nos testes: ${error.message}`);
      return Utils.handleError(error.message, 'testCriticalRoutesService');
    }
  }

  /**
   * =================================================================
   * ======================= API PÚBLICA ============================
   * =================================================================
   */

  return {
    // Funções principais
    analyzeCriticalRoutes: analyzeCriticalRoutes,
    simulateStudentTransfer: simulateStudentTransfer,
    
    // Funções de teste
    testCriticalRoutesService: testCriticalRoutesService,
    
    // Configurações
    CONFIG: CONFIG
  };

})();
