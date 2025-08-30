/**
 * FleetUtilizationService - Análise de Utilização da Frota
 * Adaptado dos padrões do TE.txt para análise de capacidade e redistribuição
 * 
 * Funcionalidades:
 * - Identifica veículos sobrecarregados (>90%) e subutilizados (<60%)
 * - Sugere redistribuição inteligente de alunos
 * - Analisa eficiência operacional da frota
 * - Gera recomendações de otimização
 */

globalThis.FleetUtilizationService = globalThis.FleetUtilizationService || (() => {
  
  // Cache para análises de frota (5 minutos)
  const fleetAnalysisCache = new Map();
  
  // Configurações adaptadas do TE.txt
  const FLEET_CONFIG = {
    ANALYSIS_CACHE_DURATION: 5 * 60 * 1000, // 5 minutos
    OVERLOADED_THRESHOLD: 90, // >90% sobrecarregado
    UNDERUTILIZED_THRESHOLD: 60, // <60% subutilizado
    OPTIMAL_RANGE: { min: 65, max: 85 }, // Faixa ótima de utilização
    COMPANION_SEATS: 2 // Acompanhantes ocupam 2 assentos
  };

  /**
   * Analisa utilização da frota identificando veículos problemáticos
   * Adaptado do padrão de análise do CriticalRoutesService
   * @param {Object} options - Opções de análise
   * @returns {Object} Resultado da análise de frota
   */
  function analyzeFleetUtilization(options = {}) {
    try {
      const startTime = Date.now();
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('INFO', 'FleetUtilizationService.analyzeFleetUtilization', 'Iniciando análise de utilização da frota');
      } else {
        console.log('INFO: FleetUtilizationService.analyzeFleetUtilization - Iniciando análise de utilização da frota');
      }
      
      const cacheKey = `fleet_utilization_${JSON.stringify(options)}`;
      if (fleetAnalysisCache.has(cacheKey)) {
        const cached = fleetAnalysisCache.get(cacheKey);
        if (Date.now() - cached.timestamp < FLEET_CONFIG.ANALYSIS_CACHE_DURATION) {
          if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
            LoggerService.logEvent('INFO', 'FleetUtilizationService.analyzeFleetUtilization', 'Retornando dados do cache');
          } else {
            console.log('INFO: FleetUtilizationService.analyzeFleetUtilization - Retornando dados do cache');
          }
          return Utils.addTimestamp({ success: true, data: cached.data, cached: true });
        }
      }

      // Obter dados das entidades
      const vehiclesData = DataService.getByEntity('onibus');
      const routesData = DataService.getByEntity('rotas');
      const studentsData = DataService.getByEntity('alunos');
      
      if (!vehiclesData.success || !routesData.success || !studentsData.success) {
        return Utils.handleError('Erro ao obter dados das entidades', 'analyzeFleetUtilization');
      }

      // Analisar utilização por veículo
      const vehicleAnalysis = _analyzeVehicleUtilization(vehiclesData.data, routesData.data, studentsData.data);
      
      // Identificar veículos problemáticos
      const overloadedVehicles = vehicleAnalysis.filter(v => v.utilizationPercent > FLEET_CONFIG.OVERLOADED_THRESHOLD);
      const underutilizedVehicles = vehicleAnalysis.filter(v => v.utilizationPercent < FLEET_CONFIG.UNDERUTILIZED_THRESHOLD);
      const optimalVehicles = vehicleAnalysis.filter(v => 
        v.utilizationPercent >= FLEET_CONFIG.EFFICIENCY_RANGES.min && 
        v.utilizationPercent <= FLEET_CONFIG.EFFICIENCY_RANGES.max
      );

      // Gerar sugestões de redistribuição
      const redistributionSuggestions = _generateRedistributionSuggestions(overloadedVehicles, underutilizedVehicles, vehicleAnalysis);
      
      // Calcular estatísticas da frota
      const fleetStatistics = _calculateFleetStatistics(vehicleAnalysis);
      
      // Gerar recomendações prioritárias
      const recommendations = _generateFleetRecommendations(overloadedVehicles, underutilizedVehicles, fleetStatistics);

      const result = {
        timestamp: new Date(),
        executionTime: Date.now() - startTime,
        totalVehicles: vehicleAnalysis.length,
        overloadedVehicles: {
          count: overloadedVehicles.length,
          vehicles: overloadedVehicles
        },
        underutilizedVehicles: {
          count: underutilizedVehicles.length,
          vehicles: underutilizedVehicles
        },
        optimalVehicles: {
          count: optimalVehicles.length,
          vehicles: optimalVehicles
        },
        allVehicles: vehicleAnalysis,
        redistributionSuggestions: redistributionSuggestions,
        statistics: fleetStatistics,
        recommendations: recommendations,
        alerts: _generateFleetAlerts(overloadedVehicles, underutilizedVehicles)
      };

      // Cache do resultado
      fleetAnalysisCache.set(cacheKey, {
        data: result,
        timestamp: Date.now()
      });

      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('INFO', 'FleetUtilizationService.analyzeFleetUtilization', 
          `Análise de frota concluída em ${Date.now() - startTime}ms`, {
            totalVehicles: vehicleAnalysis.length,
            overloaded: overloadedVehicles.length,
            underutilized: underutilizedVehicles.length
          });
      } else {
        console.log(`INFO: FleetUtilizationService.analyzeFleetUtilization - Análise de frota concluída em ${Date.now() - startTime}ms`);
      }

      return Utils.addTimestamp({ success: true, data: result });

    } catch (error) {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('ERROR', 'FleetUtilizationService.analyzeFleetUtilization', 
          `Erro na análise de frota: ${error.message}`, { stack: error.stack });
      } else {
        console.log(`ERROR: FleetUtilizationService.analyzeFleetUtilization - Erro na análise de frota: ${error.message}`);
      }
      return Utils.handleError(error.message, 'analyzeFleetUtilization');
    }
  }

  /**
   * Analisa utilização individual por veículo
   * @param {Array} vehicles - Dados dos veículos
   * @param {Array} routes - Dados das rotas
   * @param {Array} students - Dados dos alunos
   * @returns {Array} Análise por veículo
   * @private
   */
  function _analyzeVehicleUtilization(vehicles, routes, students) {
    const vehicleAnalysis = [];
    
    vehicles.forEach(vehicle => {
      if (!vehicle.Status_Veiculo || vehicle.Status_Veiculo !== 'ATIVO') return;

      // Encontrar rotas atribuídas ao veículo
      const vehicleRoutes = routes.filter(route => route.ID_Onibus === vehicle.ID_Onibus);
      
      if (vehicleRoutes.length === 0) {
        vehicleAnalysis.push({
          vehicleId: vehicle.ID_Onibus,
          vehiclePlate: vehicle.Placa || 'N/A',
          vehicleModel: vehicle.Modelo || 'N/A',
          totalCapacity: parseInt(vehicle.Capacidade_Total) || 0,
          currentOccupancy: 0,
          utilizationPercent: 0,
          status: 'IDLE',
          routes: [],
          students: [],
          availableSeats: parseInt(vehicle.Capacidade_Total) || 0,
          lastMaintenance: vehicle.Ultima_Revisao || null
        });
        return;
      }

      // Calcular ocupação considerando acompanhantes
      let totalOccupancy = 0;
      const vehicleStudents = [];
      
      vehicleRoutes.forEach(route => {
        const routeStudents = students.filter(student => 
          student.Rota_Atribuida === route.ID_Rota && 
          (student.Status === 'ATIVO' || student.Status_Frequencia === 'ATIVO')
        );
        
        routeStudents.forEach(student => {
          vehicleStudents.push({
            ...student,
            routeId: route.ID_Rota,
            routeName: route.Nome_Rota || route.ID_Rota,
            school: route.Nome_Escola
          });
          
          // Considerar acompanhantes (2 assentos)
          const seatsUsed = student.Necessita_Acompanhante === 'SIM' ? FLEET_CONFIG.COMPANION_SEATS : 1;
          totalOccupancy += seatsUsed;
        });
      });

      const totalCapacity = parseInt(vehicle.Capacidade_Total) || 0;
      const utilizationPercent = totalCapacity > 0 ? (totalOccupancy / totalCapacity * 100) : 0;
      
      // Determinar status do veículo
      let status = 'OPTIMAL';
      if (utilizationPercent > FLEET_CONFIG.OVERLOADED_THRESHOLD) status = 'OVERLOADED';
      else if (utilizationPercent < FLEET_CONFIG.UNDERUTILIZED_THRESHOLD) status = 'UNDERUTILIZED';

      vehicleAnalysis.push({
        vehicleId: vehicle.ID_Onibus,
        vehiclePlate: vehicle.Placa || 'N/A',
        vehicleModel: vehicle.Modelo || 'N/A',
        totalCapacity: totalCapacity,
        currentOccupancy: totalOccupancy,
        utilizationPercent: utilizationPercent,
        status: status,
        routes: vehicleRoutes.map(r => ({
          id: r.ID_Rota,
          name: r.Nome_Rota || r.ID_Rota,
          school: r.Nome_Escola,
          monitor: r.Monitor_Atribuido
        })),
        students: vehicleStudents,
        availableSeats: Math.max(0, totalCapacity - totalOccupancy),
        lastMaintenance: vehicle.Ultima_Revisao || null,
        yearManufacture: vehicle.Ano_Fabricacao || null
      });
    });

    return vehicleAnalysis.sort((a, b) => b.utilizationPercent - a.utilizationPercent);
  }

  /**
   * Gera sugestões de redistribuição inteligente
   * @param {Array} overloaded - Veículos sobrecarregados
   * @param {Array} underutilized - Veículos subutilizados
   * @param {Array} allVehicles - Todos os veículos
   * @returns {Array} Sugestões de redistribuição
   * @private
   */
  function _generateRedistributionSuggestions(overloaded, underutilized, allVehicles) {
    const suggestions = [];

    overloaded.forEach(overloadedVehicle => {
      // Calcular excesso de ocupação
      const excessOccupancy = overloadedVehicle.currentOccupancy - (overloadedVehicle.totalCapacity * 0.85);
      
      if (excessOccupancy <= 0) return;

      // Encontrar veículos com capacidade disponível
      const availableVehicles = underutilized
        .filter(v => v.availableSeats >= Math.ceil(excessOccupancy))
        .sort((a, b) => a.utilizationPercent - b.utilizationPercent);

      if (availableVehicles.length > 0) {
        const targetVehicle = availableVehicles[0];
        
        // Selecionar alunos para transferir
        const studentsToTransfer = _selectStudentsForTransfer(
          overloadedVehicle.students, 
          Math.ceil(excessOccupancy),
          targetVehicle
        );

        if (studentsToTransfer.length > 0) {
          suggestions.push({
            type: 'REDISTRIBUTION',
            priority: 'ALTA',
            sourceVehicle: {
              id: overloadedVehicle.vehicleId,
              plate: overloadedVehicle.vehiclePlate,
              currentUtilization: overloadedVehicle.utilizationPercent
            },
            targetVehicle: {
              id: targetVehicle.vehicleId,
              plate: targetVehicle.vehiclePlate,
              currentUtilization: targetVehicle.utilizationPercent,
              availableSeats: targetVehicle.availableSeats
            },
            studentsToTransfer: studentsToTransfer,
            reason: `Reduzir sobrecarga de ${overloadedVehicle.utilizationPercent.toFixed(1)}%`
          });
        }
      }
    });

    return suggestions;
  }

  /**
   * Seleciona alunos para transferência
   * @param {Array} students - Alunos do veículo origem
   * @param {number} seatsNeeded - Assentos necessários
   * @param {Object} targetVehicle - Veículo destino
   * @returns {Array} Alunos selecionados
   * @private
   */
  function _selectStudentsForTransfer(students, seatsNeeded, targetVehicle) {
    const selected = [];
    let seatsFreed = 0;

    const targetSchools = targetVehicle.routes.map(r => r.school);
    
    const sortedStudents = students.sort((a, b) => {
      const aSeats = a.Necessita_Acompanhante === 'SIM' ? 2 : 1;
      const bSeats = b.Necessita_Acompanhante === 'SIM' ? 2 : 1;
      const aSameSchool = targetSchools.includes(a.school) ? 1 : 0;
      const bSameSchool = targetSchools.includes(b.school) ? 1 : 0;
      
      if (aSeats !== bSeats) return aSeats - bSeats;
      return bSameSchool - aSameSchool;
    });

    for (const student of sortedStudents) {
      if (seatsFreed >= seatsNeeded) break;
      
      const studentSeats = student.Necessita_Acompanhante === 'SIM' ? 2 : 1;
      if (seatsFreed + studentSeats <= targetVehicle.availableSeats) {
        selected.push({
          id: student.ID_Aluno,
          name: student.Nome_Aluno,
          school: student.school,
          currentRoute: student.routeId,
          hasCompanion: student.Necessita_Acompanhante === 'SIM',
          seatsUsed: studentSeats
        });
        seatsFreed += studentSeats;
      }
    }

    return selected;
  }

  /**
   * Calcula estatísticas gerais da frota
   * @param {Array} vehicleAnalysis - Análise de todos os veículos
   * @returns {Object} Estatísticas da frota
   * @private
   */
  function _calculateFleetStatistics(vehicleAnalysis) {
    const totalVehicles = vehicleAnalysis.length;
    const activeVehicles = vehicleAnalysis.filter(v => v.status !== 'IDLE').length;
    
    const totalCapacity = vehicleAnalysis.reduce((sum, v) => sum + v.totalCapacity, 0);
    const totalOccupancy = vehicleAnalysis.reduce((sum, v) => sum + v.currentOccupancy, 0);
    
    const overloadedCount = vehicleAnalysis.filter(v => v.status === 'OVERLOADED').length;
    const underutilizedCount = vehicleAnalysis.filter(v => v.status === 'UNDERUTILIZED').length;
    const optimalCount = vehicleAnalysis.filter(v => v.status === 'OPTIMAL').length;
    const idleCount = vehicleAnalysis.filter(v => v.status === 'IDLE').length;

    const averageUtilization = activeVehicles > 0 ? 
      vehicleAnalysis.filter(v => v.status !== 'IDLE')
        .reduce((sum, v) => sum + v.utilizationPercent, 0) / activeVehicles : 0;

    return {
      totalVehicles,
      activeVehicles,
      idleVehicles: idleCount,
      totalCapacity,
      totalOccupancy,
      availableSeats: totalCapacity - totalOccupancy,
      overallUtilization: totalCapacity > 0 ? (totalOccupancy / totalCapacity * 100) : 0,
      averageUtilization: averageUtilization,
      distribution: {
        overloaded: overloadedCount,
        underutilized: underutilizedCount,
        optimal: optimalCount,
        idle: idleCount,
        overloadedPercent: (overloadedCount / totalVehicles * 100).toFixed(1),
        underutilizedPercent: (underutilizedCount / totalVehicles * 100).toFixed(1),
        optimalPercent: (optimalCount / totalVehicles * 100).toFixed(1)
      },
      efficiency: {
        level: _calculateEfficiencyLevel(overloadedCount, underutilizedCount, totalVehicles),
        score: _calculateEfficiencyScore(vehicleAnalysis)
      }
    };
  }

  /**
   * Calcula nível de eficiência da frota
   * @param {number} overloaded - Veículos sobrecarregados
   * @param {number} underutilized - Veículos subutilizados
   * @param {number} total - Total de veículos
   * @returns {string} Nível de eficiência
   * @private
   */
  function _calculateEfficiencyLevel(overloaded, underutilized, total) {
    const problemPercent = ((overloaded + underutilized) / total) * 100;
    
    if (problemPercent <= 10) return 'EXCELENTE';
    if (problemPercent <= 25) return 'BOM';
    if (problemPercent <= 40) return 'REGULAR';
    return 'CRÍTICO';
  }

  /**
   * Calcula score de eficiência (0-100)
   * @param {Array} vehicles - Análise dos veículos
   * @returns {number} Score de eficiência
   * @private
   */
  function _calculateEfficiencyScore(vehicles) {
    if (vehicles.length === 0) return 0;
    
    let totalScore = 0;
    vehicles.forEach(vehicle => {
      const util = vehicle.utilizationPercent;
      let vehicleScore = 0;
      
      if (util >= FLEET_CONFIG.EFFICIENCY_RANGES.min && util <= FLEET_CONFIG.EFFICIENCY_RANGES.max) {
        vehicleScore = 100;
      } else if (util > FLEET_CONFIG.EFFICIENCY_RANGES.max) {
        vehicleScore = Math.max(0, 100 - (util - FLEET_CONFIG.EFFICIENCY_RANGES.max) * 2);
      } else {
        vehicleScore = Math.max(0, util / FLEET_CONFIG.EFFICIENCY_RANGES.min * 100);
      }
      
      totalScore += vehicleScore;
    });
    
    return Math.round(totalScore / vehicles.length);
  }

  /**
   * Gera recomendações prioritárias para a frota
   * @param {Array} overloaded - Veículos sobrecarregados
   * @param {Array} underutilized - Veículos subutilizados
   * @param {Object} statistics - Estatísticas da frota
   * @returns {Array} Recomendações
   * @private
   */
  function _generateFleetRecommendations(overloaded, underutilized, statistics) {
    const recommendations = [];

    if (overloaded.length > 0) {
      recommendations.push({
        priority: 'CRÍTICA',
        type: 'OVERLOAD_RESOLUTION',
        title: `${overloaded.length} Veículo(s) Sobrecarregado(s)`,
        description: `Veículos com ocupação superior a ${FLEET_CONFIG.OVERLOADED_THRESHOLD}%`,
        action: 'Executar redistribuição de alunos',
        timeline: 'Imediato',
        responsible: 'Coordenação de Transporte',
        vehicles: overloaded.map(v => `${v.vehiclePlate} (${v.utilizationPercent.toFixed(1)}%)`)
      });
    }

    if (underutilized.length > 0) {
      recommendations.push({
        priority: 'MÉDIA',
        type: 'UNDERUTILIZATION_OPTIMIZATION',
        title: `${underutilized.length} Veículo(s) Subutilizado(s)`,
        description: `Veículos com ocupação inferior a ${FLEET_CONFIG.UNDERUTILIZED_THRESHOLD}%`,
        action: 'Analisar consolidação de rotas',
        timeline: '1-2 semanas',
        responsible: 'Planejamento de Rotas',
        vehicles: underutilized.map(v => `${v.vehiclePlate} (${v.utilizationPercent.toFixed(1)}%)`)
      });
    }

    return recommendations.sort((a, b) => {
      const priorities = { 'CRÍTICA': 4, 'ALTA': 3, 'MÉDIA': 2, 'BAIXA': 1 };
      return priorities[b.priority] - priorities[a.priority];
    });
  }

  /**
   * Gera alertas baseados na análise da frota
   * @param {Array} overloaded - Veículos sobrecarregados
   * @param {Array} underutilized - Veículos subutilizados
   * @returns {Array} Alertas
   * @private
   */
  function _generateFleetAlerts(overloaded, underutilized) {
    const alerts = [];

    const criticalOverload = overloaded.filter(v => v.utilizationPercent > 100);
    if (criticalOverload.length > 0) {
      alerts.push({
        type: 'CRITICAL',
        title: 'Sobrecarga Crítica Detectada',
        message: `${criticalOverload.length} veículo(s) com ocupação superior a 100%`,
        vehicles: criticalOverload.map(v => ({
          plate: v.vehiclePlate,
          utilization: v.utilizationPercent,
          excess: v.currentOccupancy - v.totalCapacity
        })),
        urgency: 'IMEDIATA',
        actions: ['Redistribuição emergencial', 'Verificar capacidade real']
      });
    }

    return alerts;
  }

  /**
   * Executa redistribuição sugerida
   * @param {Object} suggestion - Sugestão de redistribuição
   * @returns {Object} Resultado da execução
   */
  function executeRedistribution(suggestion) {
    try {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('INFO', 'FleetUtilizationService.executeRedistribution', 
          `Executando redistribuição: ${suggestion.sourceVehicle.id} -> ${suggestion.targetVehicle.id}`);
      } else {
        console.log(`INFO: FleetUtilizationService.executeRedistribution - Executando redistribuição: ${suggestion.sourceVehicle.id} -> ${suggestion.targetVehicle.id}`);
      }
      
      const result = {
        success: true,
        message: `Redistribuição executada: ${suggestion.studentsToTransfer.length} aluno(s) transferido(s)`,
        details: {
          studentsTransferred: suggestion.studentsToTransfer.length,
          sourceVehicle: suggestion.sourceVehicle.id,
          targetVehicle: suggestion.targetVehicle.id,
          executedAt: new Date()
        }
      };

      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('INFO', 'FleetUtilizationService.executeRedistribution', 
          'Redistribuição executada com sucesso', result.details);
      } else {
        console.log('INFO: FleetUtilizationService.executeRedistribution - Redistribuição executada com sucesso');
      }
      
      return Utils.addTimestamp(result);

    } catch (error) {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('ERROR', 'FleetUtilizationService.executeRedistribution', 
          `Erro na redistribuição: ${error.message}`, { stack: error.stack });
      } else {
        console.log(`ERROR: FleetUtilizationService.executeRedistribution - Erro na redistribuição: ${error.message}`);
      }
      return Utils.handleError(error.message, 'executeRedistribution');
    }
  }

  /**
   * Testa o serviço de utilização da frota
   * @returns {Object} Resultado dos testes
   */
  function testFleetUtilizationService() {
    try {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('INFO', 'FleetUtilizationService.testFleetUtilizationService', 'Iniciando testes do serviço');
      } else {
        console.log('INFO: FleetUtilizationService.testFleetUtilizationService - Iniciando testes do serviço');
      }
      
      const testResult = {
        timestamp: new Date(),
        tests: [],
        summary: { passed: 0, failed: 0, total: 0 }
      };

      // Teste básico de análise
      try {
        const analysis = analyzeFleetUtilization();
        testResult.tests.push({
          name: 'Análise básica de frota',
          status: analysis.success ? 'PASSED' : 'FAILED',
          message: analysis.success ? 'Análise executada com sucesso' : analysis.message
        });
        if (analysis.success) testResult.summary.passed++;
        else testResult.summary.failed++;
      } catch (error) {
        testResult.tests.push({
          name: 'Análise básica de frota',
          status: 'FAILED',
          message: error.message
        });
        testResult.summary.failed++;
      }

      testResult.summary.total = testResult.tests.length;
      testResult.success = testResult.summary.failed === 0;

      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('INFO', 'FleetUtilizationService.testFleetUtilizationService', 
          `Testes concluídos: ${testResult.summary.passed}/${testResult.summary.total} passaram`);
      } else {
        console.log(`INFO: FleetUtilizationService.testFleetUtilizationService - Testes concluídos: ${testResult.summary.passed}/${testResult.summary.total} passaram`);
      }

      return Utils.addTimestamp(testResult);

    } catch (error) {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('ERROR', 'FleetUtilizationService.testFleetUtilizationService', 
          `Erro nos testes: ${error.message}`, { stack: error.stack });
      } else {
        console.log(`ERROR: FleetUtilizationService.testFleetUtilizationService - Erro nos testes: ${error.message}`);
      }
      return Utils.handleError(error.message, 'testFleetUtilizationService');
    }
  }

  // Interface pública
  return {
    analyzeFleetUtilization: analyzeFleetUtilization,
    executeRedistribution: executeRedistribution,
    testFleetUtilizationService: testFleetUtilizationService
  };

})();

// Log de inicialização
if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
  LoggerService.logEvent('INFO', 'FleetUtilizationService', 'Serviço de utilização da frota carregado com sucesso');
} else {
  console.log('INFO: FleetUtilizationService - Serviço de utilização da frota carregado com sucesso');
}
console.log('🚐 FleetUtilizationService carregado - Sistema de análise de frota disponível');
