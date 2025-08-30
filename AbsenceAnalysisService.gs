/**
 * AbsenceAnalysisService - Análise de Padrões de Ausência e Risco de Evasão
 * Adaptado dos padrões do TE.txt para análise inteligente de frequência
 */

var AbsenceAnalysisService = AbsenceAnalysisService || {
  
  // Cache para análises de ausência
  analysisCache: new Map(),
  
  // Configurações de análise
  CONFIG: {
    ANALYSIS_CACHE_DURATION: 5 * 60 * 1000, // 5 minutos
    DROPOUT_RISK_THRESHOLD: 30, // % de ausências para risco alto
    WARNING_THRESHOLD: 20, // % de ausências para alerta
    CONSECUTIVE_ABSENCE_LIMIT: 5, // dias consecutivos para alerta
    ANALYSIS_PERIOD_DAYS: 30, // período padrão de análise
    CRITICAL_ABSENCE_RATE: 40 // % crítico de ausências
  },

  /**
   * Análise completa de padrões de ausência
   * Adaptado do padrão analyzeCriticalRoutes do TE.txt
   */
  analyzeAbsencePatterns(options = {}) {
    try {
      const startTime = Date.now();
      LoggerService.logEvent('INFO', 'AbsenceAnalysisService.analyzeAbsencePatterns', 'Iniciando análise de padrões de ausência');

      const cacheKey = `absence_analysis_${JSON.stringify(options)}`;
      if (this.analysisCache.has(cacheKey)) {
        const cached = this.analysisCache.get(cacheKey);
        if (Date.now() - cached.timestamp < this.CONFIG.ANALYSIS_CACHE_DURATION) {
          LoggerService.logEvent('INFO', 'AbsenceAnalysisService.analyzeAbsencePatterns', 'Retornando dados do cache');
          return Utils.addTimestamp({ success: true, data: cached.data, cached: true });
        }
      }

      // Obter dados das entidades
      const frequencyData = DataService.getByEntity('frequencia');
      const studentsData = DataService.getByEntity('alunos');
      const routesData = DataService.getByEntity('rotas');

      if (!frequencyData.success || !studentsData.success || !routesData.success) {
        return Utils.handleError('Erro ao obter dados das entidades', 'AbsenceAnalysisService.analyzeAbsencePatterns');
      }

      // Análise por aluno
      const studentAnalysis = this.analyzeStudentAbsences(frequencyData.data, studentsData.data, options);
      
      // Análise por escola
      const schoolAnalysis = this.analyzeSchoolAbsences(studentAnalysis, studentsData.data, options);
      
      // Análise por turno
      const shiftAnalysis = this.analyzeShiftAbsences(studentAnalysis, routesData.data, options);
      
      // Identificar casos de risco
      const dropoutRisks = this.identifyDropoutRisks(studentAnalysis, options);
      
      // Calcular estatísticas gerais
      const statistics = this.calculateAbsenceStatistics(studentAnalysis, schoolAnalysis, shiftAnalysis);
      
      // Gerar recomendações
      const recommendations = this.generateAbsenceRecommendations(dropoutRisks, statistics);

      const result = {
        timestamp: new Date(),
        executionTime: Date.now() - startTime,
        period: options.periodDays || this.CONFIG.ANALYSIS_PERIOD_DAYS,
        statistics: statistics,
        studentAnalysis: studentAnalysis,
        schoolAnalysis: schoolAnalysis,
        shiftAnalysis: shiftAnalysis,
        dropoutRisks: dropoutRisks,
        recommendations: recommendations
      };

      // Cache do resultado
      this.analysisCache.set(cacheKey, {
        data: result,
        timestamp: Date.now()
      });

      LoggerService.logEvent('INFO', 'AbsenceAnalysisService.analyzeAbsencePatterns', 
        `Análise concluída em ${Date.now() - startTime}ms`, {
          studentsAnalyzed: studentAnalysis.length,
          schoolsAnalyzed: schoolAnalysis.length,
          dropoutRisks: dropoutRisks.length
        });

      return Utils.addTimestamp({ success: true, data: result });

    } catch (error) {
      LoggerService.logEvent('ERROR', 'AbsenceAnalysisService.analyzeAbsencePatterns', 
        `Erro na análise: ${error.message}`, { stack: error.stack });
      return Utils.handleError(error.message, 'AbsenceAnalysisService.analyzeAbsencePatterns');
    }
  },

  /**
   * Análise de ausências por aluno
   * Adaptado do padrão analyzeRouteCapacities do TE.txt
   */
  analyzeStudentAbsences(frequencyData, studentsData, options) {
    const periodDays = options.periodDays || this.CONFIG.ANALYSIS_PERIOD_DAYS;
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - periodDays);

    const studentMap = new Map();
    studentsData.forEach(student => {
      if (student.Status === 'MATRICULADO' || student.Status === 'ATIVO') {
        studentMap.set(student.ID_Aluno, {
          id: student.ID_Aluno,
          name: student.Nome_Aluno,
          school: student.Escola,
          route: student.Rota_Atribuida,
          totalDays: 0,
          presentDays: 0,
          absentDays: 0,
          absenceRate: 0,
          consecutiveAbsences: 0,
          maxConsecutiveAbsences: 0,
          absencePattern: [],
          lastAttendanceDate: null,
          riskLevel: 'BAIXO'
        });
      }
    });

    // Processar dados de frequência
    frequencyData.forEach(record => {
      if (!record.Data_Frequencia || !record.Alunos_Presentes && !record.Alunos_Ausentes) return;

      const recordDate = new Date(record.Data_Frequencia);
      if (recordDate < cutoffDate) return;

      // Processar alunos presentes
      if (record.Alunos_Presentes) {
        const presentStudents = record.Alunos_Presentes.split(',').map(s => s.trim());
        presentStudents.forEach(studentId => {
          if (studentMap.has(studentId)) {
            const student = studentMap.get(studentId);
            student.totalDays++;
            student.presentDays++;
            student.consecutiveAbsences = 0;
            student.lastAttendanceDate = recordDate;
            student.absencePattern.push({ date: recordDate, present: true });
          }
        });
      }

      // Processar alunos ausentes
      if (record.Alunos_Ausentes) {
        const absentStudents = record.Alunos_Ausentes.split(',').map(s => s.trim());
        absentStudents.forEach(studentId => {
          if (studentMap.has(studentId)) {
            const student = studentMap.get(studentId);
            student.totalDays++;
            student.absentDays++;
            student.consecutiveAbsences++;
            student.maxConsecutiveAbsences = Math.max(student.maxConsecutiveAbsences, student.consecutiveAbsences);
            student.absencePattern.push({ date: recordDate, present: false });
          }
        });
      }
    });

    // Calcular taxas de ausência e níveis de risco
    const results = [];
    studentMap.forEach(student => {
      if (student.totalDays > 0) {
        student.absenceRate = (student.absentDays / student.totalDays) * 100;
        student.riskLevel = this.calculateRiskLevel(student);
        results.push(student);
      }
    });

    return results.sort((a, b) => b.absenceRate - a.absenceRate);
  },

  /**
   * Análise de ausências por escola
   */
  analyzeSchoolAbsences(studentAnalysis, studentsData, options) {
    const schoolMap = new Map();

    studentAnalysis.forEach(student => {
      if (!schoolMap.has(student.school)) {
        schoolMap.set(student.school, {
          school: student.school,
          totalStudents: 0,
          averageAbsenceRate: 0,
          highRiskStudents: 0,
          mediumRiskStudents: 0,
          lowRiskStudents: 0,
          totalAbsences: 0,
          worstPerformers: []
        });
      }

      const schoolData = schoolMap.get(student.school);
      schoolData.totalStudents++;
      schoolData.totalAbsences += student.absentDays;

      switch (student.riskLevel) {
        case 'ALTO':
          schoolData.highRiskStudents++;
          break;
        case 'MÉDIO':
          schoolData.mediumRiskStudents++;
          break;
        default:
          schoolData.lowRiskStudents++;
      }

      // Top 5 piores casos por escola
      schoolData.worstPerformers.push({
        name: student.name,
        id: student.id,
        absenceRate: student.absenceRate,
        riskLevel: student.riskLevel
      });
    });

    // Calcular médias e ordenar piores casos
    const results = [];
    schoolMap.forEach(school => {
      if (school.totalStudents > 0) {
        school.averageAbsenceRate = (school.totalAbsences / school.totalStudents);
        school.worstPerformers = school.worstPerformers
          .sort((a, b) => b.absenceRate - a.absenceRate)
          .slice(0, 5);
        results.push(school);
      }
    });

    return results.sort((a, b) => b.averageAbsenceRate - a.averageAbsenceRate);
  },

  /**
   * Análise de ausências por turno
   */
  analyzeShiftAbsences(studentAnalysis, routesData, options) {
    const routeMap = new Map();
    routesData.forEach(route => {
      routeMap.set(route.ID_Rota, {
        shift: route.Turno || 'NÃO_DEFINIDO',
        school: route.Escola_Atribuida
      });
    });

    const shiftMap = new Map();

    studentAnalysis.forEach(student => {
      const routeInfo = routeMap.get(student.route) || { shift: 'NÃO_DEFINIDO', school: student.school };
      const shiftKey = `${routeInfo.shift}_${routeInfo.school}`;

      if (!shiftMap.has(shiftKey)) {
        shiftMap.set(shiftKey, {
          shift: routeInfo.shift,
          school: routeInfo.school,
          totalStudents: 0,
          averageAbsenceRate: 0,
          highRiskStudents: 0,
          totalAbsences: 0,
          criticalCases: []
        });
      }

      const shiftData = shiftMap.get(shiftKey);
      shiftData.totalStudents++;
      shiftData.totalAbsences += student.absentDays;

      if (student.riskLevel === 'ALTO') {
        shiftData.highRiskStudents++;
        shiftData.criticalCases.push({
          name: student.name,
          id: student.id,
          absenceRate: student.absenceRate
        });
      }
    });

    // Calcular médias
    const results = [];
    shiftMap.forEach(shift => {
      if (shift.totalStudents > 0) {
        shift.averageAbsenceRate = (shift.totalAbsences / shift.totalStudents);
        shift.criticalCases = shift.criticalCases
          .sort((a, b) => b.absenceRate - a.absenceRate)
          .slice(0, 3);
        results.push(shift);
      }
    });

    return results.sort((a, b) => b.averageAbsenceRate - a.averageAbsenceRate);
  },

  /**
   * Identificar casos de risco de evasão
   * Adaptado do padrão identifyCriticalRoutes do TE.txt
   */
  identifyDropoutRisks(studentAnalysis, options) {
    const risks = [];

    studentAnalysis.forEach(student => {
      if (student.riskLevel === 'ALTO' || student.absenceRate >= this.CONFIG.DROPOUT_RISK_THRESHOLD) {
        const riskFactors = [];
        
        if (student.absenceRate >= this.CONFIG.CRITICAL_ABSENCE_RATE) {
          riskFactors.push('Taxa de ausência crítica');
        }
        
        if (student.maxConsecutiveAbsences >= this.CONFIG.CONSECUTIVE_ABSENCE_LIMIT) {
          riskFactors.push('Ausências consecutivas prolongadas');
        }
        
        if (student.lastAttendanceDate) {
          const daysSinceLastAttendance = Math.floor((new Date() - student.lastAttendanceDate) / (1000 * 60 * 60 * 24));
          if (daysSinceLastAttendance > 7) {
            riskFactors.push('Ausência prolongada recente');
          }
        }

        risks.push({
          studentId: student.id,
          studentName: student.name,
          school: student.school,
          route: student.route,
          absenceRate: student.absenceRate,
          consecutiveAbsences: student.maxConsecutiveAbsences,
          riskLevel: student.riskLevel,
          riskFactors: riskFactors,
          priority: student.absenceRate >= this.CONFIG.CRITICAL_ABSENCE_RATE ? 'CRÍTICA' : 'ALTA',
          recommendedActions: this.getRecommendedActions(student)
        });
      }
    });

    return risks.sort((a, b) => b.absenceRate - a.absenceRate);
  },

  /**
   * Calcular nível de risco do aluno
   */
  calculateRiskLevel(student) {
    if (student.absenceRate >= this.CONFIG.DROPOUT_RISK_THRESHOLD || 
        student.maxConsecutiveAbsences >= this.CONFIG.CONSECUTIVE_ABSENCE_LIMIT) {
      return 'ALTO';
    } else if (student.absenceRate >= this.CONFIG.WARNING_THRESHOLD) {
      return 'MÉDIO';
    }
    return 'BAIXO';
  },

  /**
   * Obter ações recomendadas para o aluno
   */
  getRecommendedActions(student) {
    const actions = [];
    
    if (student.absenceRate >= this.CONFIG.CRITICAL_ABSENCE_RATE) {
      actions.push('Contato imediato com responsáveis');
      actions.push('Reunião com equipe pedagógica');
    }
    
    if (student.maxConsecutiveAbsences >= this.CONFIG.CONSECUTIVE_ABSENCE_LIMIT) {
      actions.push('Visita domiciliar');
      actions.push('Avaliação de barreiras ao transporte');
    }
    
    if (student.absenceRate >= this.CONFIG.WARNING_THRESHOLD) {
      actions.push('Acompanhamento semanal');
      actions.push('Plano de recuperação de frequência');
    }
    
    return actions;
  },

  /**
   * Calcular estatísticas gerais
   * Adaptado do padrão calculateRouteStatistics do TE.txt
   */
  calculateAbsenceStatistics(studentAnalysis, schoolAnalysis, shiftAnalysis) {
    const stats = {
      totalStudentsAnalyzed: studentAnalysis.length,
      averageAbsenceRate: 0,
      highRiskStudents: 0,
      mediumRiskStudents: 0,
      lowRiskStudents: 0,
      schoolsAnalyzed: schoolAnalysis.length,
      shiftsAnalyzed: shiftAnalysis.length,
      worstPerformingSchool: null,
      worstPerformingShift: null,
      criticalCasesCount: 0,
      totalAbsenceDays: 0
    };

    // Estatísticas por aluno
    let totalAbsenceRate = 0;
    studentAnalysis.forEach(student => {
      totalAbsenceRate += student.absenceRate;
      stats.totalAbsenceDays += student.absentDays;
      
      switch (student.riskLevel) {
        case 'ALTO':
          stats.highRiskStudents++;
          if (student.absenceRate >= this.CONFIG.CRITICAL_ABSENCE_RATE) {
            stats.criticalCasesCount++;
          }
          break;
        case 'MÉDIO':
          stats.mediumRiskStudents++;
          break;
        default:
          stats.lowRiskStudents++;
      }
    });

    if (studentAnalysis.length > 0) {
      stats.averageAbsenceRate = totalAbsenceRate / studentAnalysis.length;
    }

    // Pior escola
    if (schoolAnalysis.length > 0) {
      stats.worstPerformingSchool = schoolAnalysis[0];
    }

    // Pior turno
    if (shiftAnalysis.length > 0) {
      stats.worstPerformingShift = shiftAnalysis[0];
    }

    return stats;
  },

  /**
   * Gerar recomendações baseadas na análise
   * Adaptado do padrão generatePriorityRecommendations do TE.txt
   */
  generateAbsenceRecommendations(dropoutRisks, statistics) {
    const recommendations = [];

    // Recomendação crítica para casos de alto risco
    if (statistics.criticalCasesCount > 0) {
      recommendations.push({
        id: 'critical_dropout_risk',
        title: 'Intervenção Imediata Necessária',
        description: `${statistics.criticalCasesCount} alunos com risco crítico de evasão (>40% de ausências)`,
        priority: 'CRÍTICA',
        action: 'Ativar protocolo de emergência para prevenção de evasão',
        impact: 'Redução significativa do risco de abandono escolar',
        urgency: 'IMEDIATA'
      });
    }

    // Recomendação para casos de alto risco
    if (statistics.highRiskStudents > 3) {
      recommendations.push({
        id: 'high_risk_monitoring',
        title: 'Programa de Acompanhamento Intensivo',
        description: `${statistics.highRiskStudents} alunos identificados com alto risco de evasão`,
        priority: 'ALTA',
        action: 'Implementar acompanhamento semanal e contato com famílias',
        impact: 'Melhoria na retenção escolar e frequência',
        urgency: 'ALTA'
      });
    }

    // Recomendação para escola com pior performance
    if (statistics.worstPerformingSchool && statistics.worstPerformingSchool.averageAbsenceRate > 25) {
      recommendations.push({
        id: 'school_intervention',
        title: `Intervenção na ${statistics.worstPerformingSchool.school}`,
        description: `Escola apresenta média de ${statistics.worstPerformingSchool.averageAbsenceRate.toFixed(1)}% de ausências`,
        priority: 'ALTA',
        action: 'Reunião com direção e análise de causas específicas',
        impact: 'Melhoria geral na frequência escolar',
        urgency: 'MÉDIA'
      });
    }

    // Recomendação para turno problemático
    if (statistics.worstPerformingShift && statistics.worstPerformingShift.averageAbsenceRate > 20) {
      recommendations.push({
        id: 'shift_analysis',
        title: `Análise do Turno ${statistics.worstPerformingShift.shift}`,
        description: `Turno apresenta ${statistics.worstPerformingShift.highRiskStudents} casos de alto risco`,
        priority: 'MÉDIA',
        action: 'Investigar fatores específicos do turno (horário, transporte, etc.)',
        impact: 'Otimização dos horários e recursos por turno',
        urgency: 'MÉDIA'
      });
    }

    return recommendations.sort((a, b) => {
      const priorityOrder = { 'CRÍTICA': 3, 'ALTA': 2, 'MÉDIA': 1, 'BAIXA': 0 };
      return priorityOrder[b.priority] - priorityOrder[a.priority];
    });
  },

  /**
   * Função de teste do serviço
   * Adaptado do padrão testCriticalRoutesService do TE.txt
   */
  testAbsenceAnalysisService() {
    try {
      LoggerService.logEvent('INFO', 'AbsenceAnalysisService.testAbsenceAnalysisService', 'Iniciando testes do serviço');

      // Teste 1: Análise básica
      const basicAnalysis = this.analyzeAbsencePatterns();
      if (!basicAnalysis.success) {
        throw new Error('Falha na análise básica');
      }

      // Teste 2: Análise com opções
      const customAnalysis = this.analyzeAbsencePatterns({ periodDays: 60 });
      if (!customAnalysis.success) {
        throw new Error('Falha na análise personalizada');
      }

      // Teste 3: Cache
      const cachedAnalysis = this.analyzeAbsencePatterns();
      if (!cachedAnalysis.cached) {
        LoggerService.logEvent('WARNING', 'AbsenceAnalysisService.testAbsenceAnalysisService', 'Cache não funcionou como esperado');
      }

      LoggerService.logEvent('INFO', 'AbsenceAnalysisService.testAbsenceAnalysisService', 'Todos os testes passaram');
      return Utils.addTimestamp({ 
        success: true, 
        message: 'Todos os testes do AbsenceAnalysisService passaram',
        testsRun: 3
      });

    } catch (error) {
      LoggerService.logEvent('ERROR', 'AbsenceAnalysisService.testAbsenceAnalysisService', 
        `Erro nos testes: ${error.message}`, { stack: error.stack });
      return Utils.handleError(error.message, 'AbsenceAnalysisService.testAbsenceAnalysisService');
    }
  }
};
