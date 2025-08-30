/**
 * @file StudentEngagementService.gs
 * @description Serviço de engajamento para alunos com frequência <75%
 * Adaptado dos padrões do NotificationService e AIIntegrationService do TE.txt
 * @version 1.0.0
 */

var StudentEngagementService = (function() {
  
  /**
   * Configurações do serviço de engajamento
   * Adaptado do padrão CONFIG do TE.txt
   */
  const ENGAGEMENT_CONFIG = {
    LOW_ATTENDANCE_THRESHOLD: 75,
    CRITICAL_ATTENDANCE_THRESHOLD: 50,
    ENGAGEMENT_CACHE_DURATION: 300000, // 5 minutos
    MAX_ENGAGEMENT_ACTIONS: 10,
    NOTIFICATION_INTERVALS: {
      DAILY: 24 * 60 * 60 * 1000,
      WEEKLY: 7 * 24 * 60 * 60 * 1000,
      MONTHLY: 30 * 24 * 60 * 60 * 1000
    }
  };

  /**
   * Cache para estratégias de engajamento
   * Adaptado do padrão de cache do AIIntegrationService
   */
  let engagementCache = new Map();

  /**
   * =================================================================
   * ================ ANÁLISE DE ENGAJAMENTO ========================
   * =================================================================
   */

  /**
   * Identifica alunos com baixa frequência e gera estratégias de engajamento
   * Adaptado do padrão generateSmartInsights do TE.txt
   */
  function analyzeStudentEngagement(options = {}) {
    try {
      const startTime = Date.now();
      LoggerService.logEvent('INFO', 'StudentEngagementService.analyzeStudentEngagement', 'Iniciando análise de engajamento');

      const cacheKey = `engagement_${JSON.stringify(options)}`;
      if (engagementCache.has(cacheKey)) {
        const cached = engagementCache.get(cacheKey);
        if (Date.now() - cached.timestamp < ENGAGEMENT_CONFIG.ENGAGEMENT_CACHE_DURATION) {
          LoggerService.logEvent('INFO', 'StudentEngagementService.analyzeStudentEngagement', 'Retornando dados do cache');
          return Utils.addTimestamp({ success: true, data: cached.data, cached: true });
        }
      }

      // Obter dados de frequência e alunos
      const attendanceData = DataService.getByEntity('frequencia');
      const studentsData = DataService.getByEntity('alunos');
      const routesData = DataService.getByEntity('rotas');

      if (!attendanceData.success || !studentsData.success || !routesData.success) {
        return Utils.handleError('Erro ao obter dados das entidades', 'StudentEngagementService.analyzeStudentEngagement');
      }

      // Calcular frequência por aluno
      const studentAttendance = calculateStudentAttendanceRates(
        attendanceData.data, 
        studentsData.data, 
        options.period || 30
      );

      // Identificar alunos com baixa frequência
      const lowAttendanceStudents = identifyLowAttendanceStudents(studentAttendance);

      // Gerar estratégias de engajamento
      const engagementStrategies = generateEngagementStrategies(lowAttendanceStudents, routesData.data);

      // Calcular estatísticas
      const statistics = calculateEngagementStatistics(lowAttendanceStudents, studentAttendance);

      // Gerar recomendações prioritárias
      const recommendations = generateEngagementRecommendations(lowAttendanceStudents, engagementStrategies);

      const result = {
        timestamp: new Date(),
        executionTime: Date.now() - startTime,
        statistics: statistics,
        lowAttendanceStudents: lowAttendanceStudents,
        engagementStrategies: engagementStrategies,
        recommendations: recommendations,
        totalStudentsAnalyzed: studentAttendance.length
      };

      // Cache resultado
      engagementCache.set(cacheKey, {
        data: result,
        timestamp: Date.now()
      });

      LoggerService.logEvent('INFO', 'StudentEngagementService.analyzeStudentEngagement', 
        `Análise concluída em ${Date.now() - startTime}ms`, {
          totalStudents: studentAttendance.length,
          lowAttendanceCount: lowAttendanceStudents.length,
          strategiesGenerated: engagementStrategies.length
        });

      return Utils.addTimestamp({ success: true, data: result });

    } catch (error) {
      LoggerService.logEvent('ERROR', 'StudentEngagementService.analyzeStudentEngagement', `Erro na análise: ${error.message}`, { stack: error.stack });
      return Utils.handleError(error.message, 'StudentEngagementService.analyzeStudentEngagement');
    }
  }

  /**
   * Calcula taxa de frequência por aluno
   * Adaptado dos padrões de cálculo do TE.txt
   */
  function calculateStudentAttendanceRates(attendanceData, studentsData, periodDays) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - periodDays);

    const studentAttendanceMap = new Map();

    // Inicializar mapa de alunos
    studentsData.forEach(student => {
      studentAttendanceMap.set(student.ID_Aluno, {
        studentId: student.ID_Aluno,
        studentName: student.Nome_Aluno || student.Nome_Completo,
        school: student.Escola,
        route: student.Rota_Atribuida,
        totalDays: 0,
        presentDays: 0,
        absentDays: 0,
        attendanceRate: 0,
        lastAttendanceDate: null
      });
    });

    // Processar dados de frequência
    attendanceData.forEach(record => {
      const recordDate = new Date(record.Data);
      if (recordDate < cutoffDate) return;

      const presentStudents = record.Alunos_Presentes ? record.Alunos_Presentes.split(',').map(s => s.trim()) : [];
      const absentStudents = record.Alunos_Ausentes ? record.Alunos_Ausentes.split(',').map(s => s.trim()) : [];

      // Atualizar presenças
      presentStudents.forEach(studentId => {
        if (studentAttendanceMap.has(studentId)) {
          const student = studentAttendanceMap.get(studentId);
          student.totalDays++;
          student.presentDays++;
          student.lastAttendanceDate = recordDate;
          studentAttendanceMap.set(studentId, student);
        }
      });

      // Atualizar ausências
      absentStudents.forEach(studentId => {
        if (studentAttendanceMap.has(studentId)) {
          const student = studentAttendanceMap.get(studentId);
          student.totalDays++;
          student.absentDays++;
          studentAttendanceMap.set(studentId, student);
        }
      });
    });

    // Calcular taxa de frequência
    const result = Array.from(studentAttendanceMap.values()).map(student => {
      student.attendanceRate = student.totalDays > 0 ? (student.presentDays / student.totalDays) * 100 : 0;
      return student;
    });

    return result.filter(student => student.totalDays > 0);
  }

  /**
   * Identifica alunos com baixa frequência
   * Adaptado dos padrões de identificação do AbsenceAnalysisService
   */
  function identifyLowAttendanceStudents(studentAttendance) {
    return studentAttendance
      .filter(student => student.attendanceRate < ENGAGEMENT_CONFIG.LOW_ATTENDANCE_THRESHOLD)
      .map(student => ({
        ...student,
        riskLevel: student.attendanceRate < ENGAGEMENT_CONFIG.CRITICAL_ATTENDANCE_THRESHOLD ? 'CRÍTICO' : 'BAIXO',
        priority: student.attendanceRate < ENGAGEMENT_CONFIG.CRITICAL_ATTENDANCE_THRESHOLD ? 'ALTA' : 'MÉDIA',
        daysSinceLastAttendance: student.lastAttendanceDate ? 
          Math.floor((Date.now() - student.lastAttendanceDate.getTime()) / (1000 * 60 * 60 * 24)) : null
      }))
      .sort((a, b) => a.attendanceRate - b.attendanceRate);
  }

  /**
   * Gera estratégias de engajamento personalizadas
   * Adaptado dos padrões de geração de insights do AIIntegrationService
   */
  function generateEngagementStrategies(lowAttendanceStudents, routesData) {
    const strategies = [];

    lowAttendanceStudents.forEach(student => {
      const route = routesData.find(r => r.ID_Rota === student.route);
      const studentStrategies = [];

      // Estratégias baseadas no nível de risco
      if (student.riskLevel === 'CRÍTICO') {
        studentStrategies.push({
          type: 'CONTATO_IMEDIATO',
          title: 'Contato Imediato com Responsáveis',
          description: 'Ligar para os responsáveis para entender os motivos das ausências',
          priority: 'CRÍTICA',
          timeframe: '24 horas',
          responsible: 'Coordenação',
          impact: 'ALTO'
        });

        studentStrategies.push({
          type: 'VISITA_DOMICILIAR',
          title: 'Visita Domiciliar',
          description: 'Agendar visita domiciliar para verificar situação familiar',
          priority: 'ALTA',
          timeframe: '3 dias',
          responsible: 'Assistente Social',
          impact: 'ALTO'
        });
      }

      // Estratégias baseadas na frequência
      if (student.attendanceRate < 60) {
        studentStrategies.push({
          type: 'PLANO_RECUPERACAO',
          title: 'Plano de Recuperação Personalizado',
          description: 'Criar plano individual de recuperação da frequência',
          priority: 'ALTA',
          timeframe: '1 semana',
          responsible: 'Coordenação Pedagógica',
          impact: 'MÉDIO'
        });
      }

      // Estratégias baseadas na rota
      if (route) {
        studentStrategies.push({
          type: 'OTIMIZACAO_ROTA',
          title: 'Otimização do Transporte',
          description: `Verificar se a rota ${route.Nome_Rota} atende adequadamente às necessidades do aluno`,
          priority: 'MÉDIA',
          timeframe: '1 semana',
          responsible: 'Coordenação de Transporte',
          impact: 'MÉDIO'
        });
      }

      // Estratégias motivacionais
      studentStrategies.push({
        type: 'INCENTIVOS',
        title: 'Programa de Incentivos',
        description: 'Implementar sistema de recompensas por melhoria na frequência',
        priority: 'MÉDIA',
        timeframe: '2 semanas',
        responsible: 'Coordenação',
        impact: 'MÉDIO'
      });

      // Estratégias de acompanhamento
      studentStrategies.push({
        type: 'MONITORAMENTO',
        title: 'Monitoramento Diário',
        description: 'Acompanhamento diário da frequência com feedback imediato',
        priority: 'MÉDIA',
        timeframe: 'Contínuo',
        responsible: 'Monitor',
        impact: 'MÉDIO'
      });

      strategies.push({
        studentId: student.studentId,
        studentName: student.studentName,
        attendanceRate: student.attendanceRate,
        riskLevel: student.riskLevel,
        strategies: studentStrategies
      });
    });

    return strategies;
  }

  /**
   * Calcula estatísticas de engajamento
   */
  function calculateEngagementStatistics(lowAttendanceStudents, allStudents) {
    const criticalStudents = lowAttendanceStudents.filter(s => s.riskLevel === 'CRÍTICO').length;
    const lowAttendanceCount = lowAttendanceStudents.length;
    const totalStudents = allStudents.length;
    
    const averageAttendanceRate = allStudents.reduce((sum, s) => sum + s.attendanceRate, 0) / totalStudents;
    const lowAttendanceRate = (lowAttendanceCount / totalStudents) * 100;

    return {
      totalStudentsAnalyzed: totalStudents,
      lowAttendanceStudents: lowAttendanceCount,
      criticalStudents: criticalStudents,
      averageAttendanceRate: averageAttendanceRate,
      lowAttendanceRate: lowAttendanceRate,
      studentsNeedingIntervention: criticalStudents + Math.floor(lowAttendanceCount * 0.5)
    };
  }

  /**
   * Gera recomendações prioritárias de engajamento
   * Adaptado do padrão de recomendações do CriticalRoutesService
   */
  function generateEngagementRecommendations(lowAttendanceStudents, strategies) {
    const recommendations = [];

    // Recomendação para casos críticos
    const criticalCount = lowAttendanceStudents.filter(s => s.riskLevel === 'CRÍTICO').length;
    if (criticalCount > 0) {
      recommendations.push({
        priority: 'CRÍTICA',
        title: `${criticalCount} Alunos em Risco Crítico de Evasão`,
        action: 'Acionar protocolo de emergência para contato imediato com responsáveis e visitas domiciliares',
        impact: 'Prevenção imediata de evasão escolar',
        timeframe: '24-48 horas',
        responsible: 'Coordenação + Assistente Social'
      });
    }

    // Recomendação para programa de recuperação
    const recoveryNeeded = lowAttendanceStudents.filter(s => s.attendanceRate < 60).length;
    if (recoveryNeeded > 0) {
      recommendations.push({
        priority: 'ALTA',
        title: `${recoveryNeeded} Alunos Precisam de Plano de Recuperação`,
        action: 'Desenvolver planos individualizados de recuperação da frequência com metas específicas',
        impact: 'Melhoria gradual da frequência escolar',
        timeframe: '1 semana',
        responsible: 'Coordenação Pedagógica'
      });
    }

    // Recomendação para otimização de transporte
    const routeOptimization = strategies.filter(s => 
      s.strategies.some(st => st.type === 'OTIMIZACAO_ROTA')
    ).length;
    if (routeOptimization > 0) {
      recommendations.push({
        priority: 'MÉDIA',
        title: `${routeOptimization} Casos Requerem Análise de Transporte`,
        action: 'Revisar rotas e horários para melhor atender alunos com baixa frequência',
        impact: 'Remoção de barreiras logísticas à frequência',
        timeframe: '1-2 semanas',
        responsible: 'Coordenação de Transporte'
      });
    }

    // Recomendação para programa de incentivos
    if (lowAttendanceStudents.length > 5) {
      recommendations.push({
        priority: 'MÉDIA',
        title: 'Implementar Programa de Incentivos à Frequência',
        action: 'Criar sistema de recompensas e reconhecimento para melhoria na frequência',
        impact: 'Motivação adicional para comparecimento regular',
        timeframe: '2-3 semanas',
        responsible: 'Coordenação + Professores'
      });
    }

    return recommendations;
  }

  /**
   * Executa ação de engajamento específica
   * Adaptado do padrão de execução do NotificationService
   */
  function executeEngagementAction(studentId, actionType, actionData = {}) {
    try {
      LoggerService.logEvent('INFO', 'StudentEngagementService.executeEngagementAction', 
        `Executando ação ${actionType} para aluno ${studentId}`);

      const timestamp = new Date();
      const actionRecord = {
        studentId: studentId,
        actionType: actionType,
        actionData: actionData,
        timestamp: timestamp,
        status: 'EXECUTADA',
        executedBy: actionData.executedBy || 'Sistema'
      };

      // Registrar ação no log de engajamento
      const logResult = logEngagementAction(actionRecord);
      
      if (!logResult.success) {
        return Utils.handleError('Erro ao registrar ação de engajamento', 'executeEngagementAction');
      }

      // Gerar notificação se necessário
      if (actionData.generateNotification) {
        createEngagementNotification(studentId, actionType, actionData);
      }

      LoggerService.logEvent('INFO', 'StudentEngagementService.executeEngagementAction', 
        `Ação ${actionType} executada com sucesso para aluno ${studentId}`);

      return Utils.addTimestamp({ 
        success: true, 
        data: actionRecord,
        message: 'Ação de engajamento executada com sucesso'
      });

    } catch (error) {
      LoggerService.logEvent('ERROR', 'StudentEngagementService.executeEngagementAction', 
        `Erro ao executar ação: ${error.message}`, { studentId, actionType, stack: error.stack });
      return Utils.handleError(error.message, 'executeEngagementAction');
    }
  }

  /**
   * Registra ação de engajamento no sistema
   */
  function logEngagementAction(actionRecord) {
    try {
      // Aqui seria implementada a persistência da ação
      // Por enquanto, apenas log
      LoggerService.logEvent('INFO', 'StudentEngagementService.logEngagementAction', 
        'Ação de engajamento registrada', actionRecord);
      
      return { success: true, data: actionRecord };
    } catch (error) {
      return Utils.handleError(error.message, 'logEngagementAction');
    }
  }

  /**
   * Cria notificação de engajamento
   * Adaptado do padrão createNotification do NotificationService
   */
  function createEngagementNotification(studentId, actionType, actionData) {
    try {
      const notificationData = {
        type: 'ENGAGEMENT',
        studentId: studentId,
        actionType: actionType,
        message: generateNotificationMessage(actionType, actionData),
        priority: actionData.priority || 'MÉDIA',
        timestamp: new Date()
      };

      LoggerService.logEvent('INFO', 'StudentEngagementService.createEngagementNotification', 
        'Notificação de engajamento criada', notificationData);

      return { success: true, data: notificationData };
    } catch (error) {
      LoggerService.logEvent('ERROR', 'StudentEngagementService.createEngagementNotification', 
        `Erro ao criar notificação: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  /**
   * Gera mensagem de notificação baseada no tipo de ação
   */
  function generateNotificationMessage(actionType, actionData) {
    const messages = {
      'CONTATO_IMEDIATO': `Contato imediato necessário com responsáveis do aluno ${actionData.studentName}`,
      'VISITA_DOMICILIAR': `Visita domiciliar agendada para ${actionData.studentName}`,
      'PLANO_RECUPERACAO': `Plano de recuperação criado para ${actionData.studentName}`,
      'OTIMIZACAO_ROTA': `Análise de rota solicitada para ${actionData.studentName}`,
      'INCENTIVOS': `Aluno ${actionData.studentName} incluído no programa de incentivos`,
      'MONITORAMENTO': `Monitoramento diário ativado para ${actionData.studentName}`
    };

    return messages[actionType] || `Ação de engajamento executada para ${actionData.studentName}`;
  }

  /**
   * Função de teste do serviço
   * Adaptado do padrão de teste do TE.txt
   */
  function testEngagementService() {
    try {
      LoggerService.logEvent('INFO', 'StudentEngagementService.testEngagementService', 'Iniciando teste do serviço');

      const testResult = {
        timestamp: new Date(),
        tests: [],
        success: true
      };

      // Teste 1: Análise de engajamento
      try {
        const analysisResult = analyzeStudentEngagement({ period: 30 });
        testResult.tests.push({
          name: 'Análise de Engajamento',
          success: analysisResult.success,
          details: analysisResult.success ? 'Análise executada com sucesso' : analysisResult.message
        });
      } catch (error) {
        testResult.tests.push({
          name: 'Análise de Engajamento',
          success: false,
          details: error.message
        });
        testResult.success = false;
      }

      // Teste 2: Execução de ação
      try {
        const actionResult = executeEngagementAction('TEST_STUDENT', 'MONITORAMENTO', {
          studentName: 'Aluno Teste',
          executedBy: 'Sistema de Teste'
        });
        testResult.tests.push({
          name: 'Execução de Ação',
          success: actionResult.success,
          details: actionResult.success ? 'Ação executada com sucesso' : actionResult.message
        });
      } catch (error) {
        testResult.tests.push({
          name: 'Execução de Ação',
          success: false,
          details: error.message
        });
        testResult.success = false;
      }

      LoggerService.logEvent('INFO', 'StudentEngagementService.testEngagementService', 
        `Teste concluído: ${testResult.success ? 'SUCESSO' : 'FALHA'}`, testResult);

      return Utils.addTimestamp({ success: true, data: testResult });

    } catch (error) {
      LoggerService.logEvent('ERROR', 'StudentEngagementService.testEngagementService', 
        `Erro no teste: ${error.message}`, { stack: error.stack });
      return Utils.handleError(error.message, 'testEngagementService');
    }
  }

  /**
   * Analisa tendências de frequência nos últimos 30 dias
   * Adaptado dos padrões de monitoramento do TE.txt
   * @param {Object} options - Opções de análise
   * @returns {Object} Resultado da análise de tendências
   */
  function analyzeAttendanceTrends(options = {}) {
    try {
      const startTime = Date.now();
      LoggerService.logEvent('INFO', 'StudentEngagementService.analyzeAttendanceTrends', 'Iniciando análise de tendências de frequência');
      
      const cacheKey = `attendance_trends_${JSON.stringify(options)}`;
      if (engagementCache.has(cacheKey)) {
        const cached = engagementCache.get(cacheKey);
        if (Date.now() - cached.timestamp < ENGAGEMENT_CONFIG.ANALYSIS_PERIODSCACHE_DURATION) {
          LoggerService.logEvent('INFO', 'StudentEngagementService.analyzeAttendanceTrends', 'Retornando dados do cache');
          return Utils.addTimestamp({ success: true, data: cached.data, cached: true });
        }
      }

      const period = options.period || 30;
      const threshold = options.threshold || 75;
      const endDate = options.endDate || new Date();
      const startDate = new Date(endDate);
      startDate.setDate(startDate.getDate() - period);

      // Obter dados de frequência do período
      const attendanceData = DataService.getByEntity('frequencia');
      const studentsData = DataService.getByEntity('alunos');
      
      if (!attendanceData.success || !studentsData.success) {
        return Utils.handleError('Erro ao obter dados para análise de tendências', 'analyzeAttendanceTrends');
      }

      // Filtrar dados do período
      const periodAttendance = attendanceData.data.filter(record => {
        const recordDate = new Date(record.Data);
        return recordDate >= startDate && recordDate <= endDate;
      });

      // Analisar tendências por aluno
      const studentTrends = _analyzeStudentTrends(periodAttendance, studentsData.data, period);
      
      // Identificar alunos com tendência de queda
      const decliningStudents = studentTrends.filter(student => 
        student.trend === 'DECLINING' && student.currentRate < threshold
      );

      // Classificar por severidade da queda
      const criticalDeclines = decliningStudents.filter(s => s.trendSeverity === 'CRITICAL');
      const moderateDeclines = decliningStudents.filter(s => s.trendSeverity === 'MODERATE');
      const mildDeclines = decliningStudents.filter(s => s.trendSeverity === 'MILD');

      // Gerar recomendações baseadas em tendências
      const recommendations = _generateTrendRecommendations(decliningStudents);

      // Calcular estatísticas de tendências
      const statistics = _calculateTrendStatistics(studentTrends, decliningStudents);

      const result = {
        timestamp: new Date(),
        executionTime: Date.now() - startTime,
        period: period,
        analysisRange: { startDate, endDate },
        totalStudents: studentTrends.length,
        decliningStudents: {
          total: decliningStudents.length,
          critical: criticalDeclines.length,
          moderate: moderateDeclines.length,
          mild: mildDeclines.length
        },
        students: decliningStudents,
        allTrends: studentTrends,
        statistics: statistics,
        recommendations: recommendations,
        alerts: _generateTrendAlerts(criticalDeclines, moderateDeclines)
      };

      // Cache do resultado
      engagementCache.set(cacheKey, {
        data: result,
        timestamp: Date.now()
      });

      LoggerService.logEvent('INFO', 'StudentEngagementService.analyzeAttendanceTrends', 
        `Análise de tendências concluída em ${Date.now() - startTime}ms`, {
          totalStudents: studentTrends.length,
          decliningStudents: decliningStudents.length,
          criticalCases: criticalDeclines.length
        });

      return Utils.addTimestamp({ success: true, data: result });

    } catch (error) {
      LoggerService.logEvent('ERROR', 'StudentEngagementService.analyzeAttendanceTrends', 
        `Erro na análise de tendências: ${error.message}`, { stack: error.stack });
      return Utils.handleError(error.message, 'analyzeAttendanceTrends');
    }
  }

  /**
   * Analisa tendências individuais por aluno
   * @param {Array} attendanceData - Dados de frequência
   * @param {Array} studentsData - Dados dos alunos
   * @param {number} period - Período de análise
   * @returns {Array} Tendências por aluno
   * @private
   */
  function _analyzeStudentTrends(attendanceData, studentsData, period) {
    const studentTrends = [];
    
    studentsData.forEach(student => {
      if (student.Status !== 'ATIVO') return;

      // Obter registros do aluno
      const studentAttendance = attendanceData.filter(record => 
        record.Alunos_Presentes && record.Alunos_Presentes.includes(student.Nome_Aluno)
      );

      if (studentAttendance.length === 0) {
        studentTrends.push({
          studentId: student.ID_Aluno,
          studentName: student.Nome_Aluno,
          school: student.Escola,
          route: student.Rota_Atribuida,
          currentRate: 0,
          trend: 'NO_DATA',
          trendSeverity: 'UNKNOWN',
          weeklyRates: [],
          trendSlope: 0,
          daysAnalyzed: 0,
          lastAttendance: null
        });
        return;
      }

      // Dividir período em semanas para análise de tendência
      const weeklyRates = _calculateWeeklyAttendanceRates(studentAttendance, period);
      const currentRate = weeklyRates.length > 0 ? weeklyRates[weeklyRates.length - 1] : 0;
      
      // Calcular tendência usando regressão linear simples
      const trendAnalysis = _calculateTrendSlope(weeklyRates);
      
      // Determinar severidade da tendência
      const trendSeverity = _determineTrendSeverity(trendAnalysis.slope, currentRate);
      
      // Última data de presença
      const lastAttendance = studentAttendance.length > 0 ? 
        new Date(Math.max(...studentAttendance.map(r => new Date(r.Data)))) : null;

      studentTrends.push({
        studentId: student.ID_Aluno,
        studentName: student.Nome_Aluno,
        school: student.Escola,
        route: student.Rota_Atribuida,
        currentRate: currentRate,
        trend: trendAnalysis.trend,
        trendSeverity: trendSeverity,
        weeklyRates: weeklyRates,
        trendSlope: trendAnalysis.slope,
        daysAnalyzed: studentAttendance.length,
        lastAttendance: lastAttendance,
        rSquared: trendAnalysis.rSquared
      });
    });

    return studentTrends;
  }

  /**
   * Calcula taxas de frequência semanais
   * @param {Array} attendanceRecords - Registros de frequência
   * @param {number} period - Período total
   * @returns {Array} Taxas semanais
   * @private
   */
  function _calculateWeeklyAttendanceRates(attendanceRecords, period) {
    const weeklyRates = [];
    const weeksCount = Math.ceil(period / 7);
    
    for (let week = 0; week < weeksCount; week++) {
      const weekStart = new Date();
      weekStart.setDate(weekStart.getDate() - ((weeksCount - week) * 7));
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 7);

      const weekRecords = attendanceRecords.filter(record => {
        const recordDate = new Date(record.Data);
        return recordDate >= weekStart && recordDate < weekEnd;
      });

      // Assumir 5 dias úteis por semana
      const expectedDays = 5;
      const attendedDays = weekRecords.length;
      const weekRate = (attendedDays / expectedDays) * 100;
      
      weeklyRates.push(Math.min(weekRate, 100)); // Cap at 100%
    }

    return weeklyRates;
  }

  /**
   * Calcula inclinação da tendência usando regressão linear
   * @param {Array} weeklyRates - Taxas semanais
   * @returns {Object} Análise de tendência
   * @private
   */
  function _calculateTrendSlope(weeklyRates) {
    if (weeklyRates.length < 2) {
      return { slope: 0, trend: 'STABLE', rSquared: 0 };
    }

    const n = weeklyRates.length;
    const x = Array.from({ length: n }, (_, i) => i + 1);
    const y = weeklyRates;

    // Cálculo de regressão linear
    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = y.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
    const sumXX = x.reduce((sum, xi) => sum + xi * xi, 0);

    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    
    // Determinar tendência
    let trend = 'STABLE';
    if (slope > 2) trend = 'IMPROVING';
    else if (slope < -2) trend = 'DECLINING';

    // Calcular R²
    const yMean = sumY / n;
    const ssTotal = y.reduce((sum, yi) => sum + Math.pow(yi - yMean, 2), 0);
    const ssResidual = y.reduce((sum, yi, i) => {
      const predicted = (sumY - slope * sumX) / n + slope * x[i];
      return sum + Math.pow(yi - predicted, 2);
    }, 0);
    const rSquared = 1 - (ssResidual / ssTotal);

    return { slope, trend, rSquared };
  }

  /**
   * Determina severidade da tendência
   * @param {number} slope - Inclinação da tendência
   * @param {number} currentRate - Taxa atual
   * @returns {string} Severidade
   * @private
   */
  function _determineTrendSeverity(slope, currentRate) {
    if (slope >= 0) return 'STABLE';
    
    const slopeAbs = Math.abs(slope);
    if (slopeAbs > 10 || currentRate < 50) return 'CRITICAL';
    if (slopeAbs > 5 || currentRate < 65) return 'MODERATE';
    return 'MILD';
  }

  /**
   * Gera recomendações baseadas em tendências
   * @param {Array} decliningStudents - Alunos com tendência de queda
   * @returns {Array} Recomendações
   * @private
   */
  function _generateTrendRecommendations(decliningStudents) {
    const recommendations = [];

    // Recomendações por severidade
    const critical = decliningStudents.filter(s => s.trendSeverity === 'CRITICAL');
    const moderate = decliningStudents.filter(s => s.trendSeverity === 'MODERATE');

    if (critical.length > 0) {
      recommendations.push({
        priority: 'CRÍTICA',
        action: 'Intervenção Imediata',
        description: `${critical.length} aluno(s) com queda crítica de frequência`,
        students: critical.map(s => s.studentName),
        timeline: '24-48 horas',
        responsible: 'Coordenação + Assistente Social'
      });
    }

    if (moderate.length > 0) {
      recommendations.push({
        priority: 'ALTA',
        action: 'Monitoramento Intensivo',
        description: `${moderate.length} aluno(s) com tendência moderada de queda`,
        students: moderate.map(s => s.studentName),
        timeline: '1 semana',
        responsible: 'Monitor + Secretaria'
      });
    }

    // Recomendações por escola
    const schoolGroups = _groupBySchool(decliningStudents);
    Object.entries(schoolGroups).forEach(([school, students]) => {
      if (students.length >= 3) {
        recommendations.push({
          priority: 'MÉDIA',
          action: 'Análise Escolar',
          description: `Investigar fatores específicos na ${school}`,
          students: students.map(s => s.studentName),
          timeline: '2 semanas',
          responsible: 'Direção Escolar'
        });
      }
    });

    return recommendations.sort((a, b) => {
      const priorities = { 'CRÍTICA': 3, 'ALTA': 2, 'MÉDIA': 1 };
      return priorities[b.priority] - priorities[a.priority];
    });
  }

  /**
   * Calcula estatísticas de tendências
   * @param {Array} allTrends - Todas as tendências
   * @param {Array} decliningStudents - Alunos em declínio
   * @returns {Object} Estatísticas
   * @private
   */
  function _calculateTrendStatistics(allTrends, decliningStudents) {
    const totalStudents = allTrends.length;
    const improving = allTrends.filter(s => s.trend === 'IMPROVING').length;
    const stable = allTrends.filter(s => s.trend === 'STABLE').length;
    const declining = allTrends.filter(s => s.trend === 'DECLINING').length;

    const averageRate = allTrends.reduce((sum, s) => sum + s.currentRate, 0) / totalStudents;
    const criticalCount = decliningStudents.filter(s => s.trendSeverity === 'CRITICAL').length;

    return {
      totalAnalyzed: totalStudents,
      trendDistribution: {
        improving: improving,
        stable: stable,
        declining: declining,
        improvingPercent: (improving / totalStudents * 100).toFixed(1),
        stablePercent: (stable / totalStudents * 100).toFixed(1),
        decliningPercent: (declining / totalStudents * 100).toFixed(1)
      },
      averageAttendanceRate: averageRate.toFixed(1),
      criticalCases: criticalCount,
      riskLevel: criticalCount > 5 ? 'ALTO' : criticalCount > 2 ? 'MÉDIO' : 'BAIXO'
    };
  }

  /**
   * Gera alertas baseados em tendências críticas
   * @param {Array} criticalDeclines - Declínios críticos
   * @param {Array} moderateDeclines - Declínios moderados
   * @returns {Array} Alertas
   * @private
   */
  function _generateTrendAlerts(criticalDeclines, moderateDeclines) {
    const alerts = [];

    if (criticalDeclines.length > 0) {
      alerts.push({
        type: 'CRITICAL',
        title: 'Alerta Crítico de Frequência',
        message: `${criticalDeclines.length} aluno(s) com queda crítica de frequência detectada`,
        students: criticalDeclines.map(s => ({
          name: s.studentName,
          school: s.school,
          currentRate: s.currentRate,
          trendSlope: s.trendSlope
        })),
        urgency: 'IMEDIATA',
        actions: ['Contato com família', 'Visita domiciliar', 'Reunião emergencial']
      });
    }

    if (moderateDeclines.length >= 5) {
      alerts.push({
        type: 'WARNING',
        title: 'Padrão de Queda Detectado',
        message: `${moderateDeclines.length} alunos apresentam tendência de queda na frequência`,
        urgency: 'ALTA',
        actions: ['Monitoramento intensivo', 'Análise de causas', 'Plano preventivo']
      });
    }

    return alerts;
  }

  /**
   * Agrupa alunos por escola
   * @param {Array} students - Lista de alunos
   * @returns {Object} Agrupamento por escola
   * @private
   */
  function _groupBySchool(students) {
    return students.reduce((groups, student) => {
      const school = student.school || 'Não informado';
      if (!groups[school]) groups[school] = [];
      groups[school].push(student);
      return groups;
    }, {});
  }

  /**
   * Executa monitoramento ativo com alertas em tempo real
   * Adaptado dos padrões de monitoramento do TE.txt
   * @param {Object} options - Opções de monitoramento
   * @returns {Object} Status do monitoramento
   */
  function executeActiveMonitoring(options = {}) {
    try {
      LoggerService.logEvent('INFO', 'StudentEngagementService.executeActiveMonitoring', 'Iniciando monitoramento ativo');
      
      const monitoringResults = {
        timestamp: new Date(),
        status: 'ACTIVE',
        checks: [],
        alerts: [],
        recommendations: []
      };

      // 1. Análise de tendências dos últimos 30 dias
      const trendsAnalysis = analyzeAttendanceTrends({ period: 30 });
      if (trendsAnalysis.success) {
        monitoringResults.checks.push({
          type: 'TRENDS_ANALYSIS',
          status: 'COMPLETED',
          result: trendsAnalysis.data
        });
        
        // Adicionar alertas de tendências
        if (trendsAnalysis.data.alerts) {
          monitoringResults.alerts.push(...trendsAnalysis.data.alerts);
        }
      }

      // 2. Verificação de ausências consecutivas
      const consecutiveAbsences = _checkConsecutiveAbsences();
      monitoringResults.checks.push({
        type: 'CONSECUTIVE_ABSENCES',
        status: 'COMPLETED',
        result: consecutiveAbsences
      });

      // 3. Análise de padrões por escola/rota
      const patternAnalysis = _analyzeAttendancePatterns();
      monitoringResults.checks.push({
        type: 'PATTERN_ANALYSIS',
        status: 'COMPLETED',
        result: patternAnalysis
      });

      // 4. Gerar recomendações consolidadas
      monitoringResults.recommendations = _generateConsolidatedRecommendations(
        trendsAnalysis.data?.recommendations || [],
        consecutiveAbsences.alerts || [],
        patternAnalysis.insights || []
      );

      // 5. Determinar nível de risco geral
      const riskLevel = _calculateOverallRiskLevel(monitoringResults.alerts);
      monitoringResults.overallRisk = riskLevel;

      LoggerService.logEvent('INFO', 'StudentEngagementService.executeActiveMonitoring', 
        'Monitoramento ativo concluído', {
          checksCompleted: monitoringResults.checks.length,
          alertsGenerated: monitoringResults.alerts.length,
          overallRisk: riskLevel
        });

      return Utils.addTimestamp({ success: true, data: monitoringResults });

    } catch (error) {
      LoggerService.logEvent('ERROR', 'StudentEngagementService.executeActiveMonitoring', 
        `Erro no monitoramento ativo: ${error.message}`, { stack: error.stack });
      return Utils.handleError(error.message, 'executeActiveMonitoring');
    }
  }

  /**
   * Verifica ausências consecutivas
   * @returns {Object} Resultado da verificação
   * @private
   */
  function _checkConsecutiveAbsences() {
    try {
      const attendanceData = DataService.getByEntity('frequencia');
      const studentsData = DataService.getByEntity('alunos');
      
      if (!attendanceData.success || !studentsData.success) {
        return { alerts: [], students: [] };
      }

      const consecutiveAlerts = [];
      const last7Days = Array.from({ length: 7 }, (_, i) => {
        const date = new Date();
        date.setDate(date.getDate() - i);
        return date.toISOString().split('T')[0];
      });

      studentsData.data.forEach(student => {
        if (student.Status !== 'ATIVO') return;

        const recentAttendance = attendanceData.data.filter(record => {
          const recordDate = record.Data;
          return last7Days.includes(recordDate) && 
                 record.Alunos_Presentes && 
                 record.Alunos_Presentes.includes(student.Nome_Aluno);
        });

        const consecutiveDays = 7 - recentAttendance.length;
        
        if (consecutiveDays >= 3) {
          consecutiveAlerts.push({
            type: consecutiveDays >= 5 ? 'CRITICAL' : 'WARNING',
            studentName: student.Nome_Aluno,
            studentId: student.ID_Aluno,
            school: student.Escola,
            route: student.Rota_Atribuida,
            consecutiveDays: consecutiveDays,
            lastAttendance: recentAttendance.length > 0 ? 
              Math.max(...recentAttendance.map(r => new Date(r.Data))) : null
          });
        }
      });

      return {
        alerts: consecutiveAlerts,
        totalChecked: studentsData.data.filter(s => s.Status === 'ATIVO').length,
        criticalCases: consecutiveAlerts.filter(a => a.type === 'CRITICAL').length
      };

    } catch (error) {
      LoggerService.logEvent('ERROR', 'StudentEngagementService._checkConsecutiveAbsences', 
        `Erro na verificação de ausências: ${error.message}`);
      return { alerts: [], students: [] };
    }
  }

  /**
   * Analisa padrões de frequência por escola/rota
   * @returns {Object} Análise de padrões
   * @private
   */
  function _analyzeAttendancePatterns() {
    try {
      const attendanceData = DataService.getByEntity('frequencia');
      const studentsData = DataService.getByEntity('alunos');
      
      if (!attendanceData.success || !studentsData.success) {
        return { insights: [], patterns: [] };
      }

      const patterns = [];
      const insights = [];

      // Análise por escola
      const schoolGroups = _groupBySchool(studentsData.data.filter(s => s.Status === 'ATIVO'));
      
      Object.entries(schoolGroups).forEach(([school, students]) => {
        const schoolAttendance = _calculateSchoolAttendanceRate(school, attendanceData.data, students);
        
        if (schoolAttendance.rate < 70) {
          insights.push({
            type: 'SCHOOL_LOW_ATTENDANCE',
            school: school,
            rate: schoolAttendance.rate,
            studentsAffected: schoolAttendance.studentsCount,
            severity: schoolAttendance.rate < 50 ? 'CRITICAL' : 'HIGH'
          });
        }
      });

      return { insights, patterns };

    } catch (error) {
      LoggerService.logEvent('ERROR', 'StudentEngagementService._analyzeAttendancePatterns', 
        `Erro na análise de padrões: ${error.message}`);
      return { insights: [], patterns: [] };
    }
  }

  /**
   * Calcula taxa de frequência por escola
   * @param {string} school - Nome da escola
   * @param {Array} attendanceData - Dados de frequência
   * @param {Array} students - Alunos da escola
   * @returns {Object} Taxa de frequência da escola
   * @private
   */
  function _calculateSchoolAttendanceRate(school, attendanceData, students) {
    const last30Days = Array.from({ length: 30 }, (_, i) => {
      const date = new Date();
      date.setDate(date.getDate() - i);
      return date.toISOString().split('T')[0];
    });

    let totalExpected = 0;
    let totalPresent = 0;

    students.forEach(student => {
      last30Days.forEach(date => {
        totalExpected++;
        const attendance = attendanceData.find(record => 
          record.Data === date && 
          record.Alunos_Presentes && 
          record.Alunos_Presentes.includes(student.Nome_Aluno)
        );
        if (attendance) totalPresent++;
      });
    });

    return {
      rate: totalExpected > 0 ? (totalPresent / totalExpected * 100) : 0,
      studentsCount: students.length,
      totalExpected,
      totalPresent
    };
  }

  /**
   * Gera recomendações consolidadas
   * @param {Array} trendRecommendations - Recomendações de tendências
   * @param {Array} absenceAlerts - Alertas de ausências
   * @param {Array} patternInsights - Insights de padrões
   * @returns {Array} Recomendações consolidadas
   * @private
   */
  function _generateConsolidatedRecommendations(trendRecommendations, absenceAlerts, patternInsights) {
    const consolidated = [...trendRecommendations];

    // Adicionar recomendações baseadas em ausências consecutivas
    const criticalAbsences = absenceAlerts.filter(a => a.type === 'CRITICAL');
    if (criticalAbsences.length > 0) {
      consolidated.push({
        priority: 'CRÍTICA',
        action: 'Ausências Consecutivas Críticas',
        description: `${criticalAbsences.length} aluno(s) com 5+ dias consecutivos de ausência`,
        students: criticalAbsences.map(a => a.studentName),
        timeline: 'Imediato',
        responsible: 'Coordenação'
      });
    }

    // Adicionar recomendações baseadas em padrões escolares
    const schoolIssues = patternInsights.filter(i => i.type === 'SCHOOL_LOW_ATTENDANCE');
    schoolIssues.forEach(issue => {
      consolidated.push({
        priority: issue.severity === 'CRITICAL' ? 'CRÍTICA' : 'ALTA',
        action: 'Intervenção Escolar',
        description: `${issue.school} com taxa de frequência de ${issue.rate.toFixed(1)}%`,
        timeline: '1 semana',
        responsible: 'Direção + Coordenação'
      });
    });

    return consolidated.sort((a, b) => {
      const priorities = { 'CRÍTICA': 3, 'ALTA': 2, 'MÉDIA': 1 };
      return priorities[b.priority] - priorities[a.priority];
    });
  }

  /**
   * Calcula nível de risco geral
   * @param {Array} alerts - Lista de alertas
   * @returns {string} Nível de risco
   * @private
   */
  function _calculateOverallRiskLevel(alerts) {
    const criticalAlerts = alerts.filter(a => a.type === 'CRITICAL').length;
    const warningAlerts = alerts.filter(a => a.type === 'WARNING').length;

    if (criticalAlerts > 3) return 'CRÍTICO';
    if (criticalAlerts > 0 || warningAlerts > 5) return 'ALTO';
    if (warningAlerts > 0) return 'MÉDIO';
    return 'BAIXO';
  }

  // Interface pública
  return {
    analyzeStudentEngagement: analyzeStudentEngagement,
    executeEngagementAction: executeEngagementAction,
    analyzeAttendanceTrends: analyzeAttendanceTrends,
    executeActiveMonitoring: executeActiveMonitoring,
    testEngagementService: testEngagementService
  };

})();

// Log de inicialização
LoggerService.logEvent('INFO', 'StudentEngagementService', 'Serviço de engajamento carregado com sucesso');
console.log('🎯 StudentEngagementService carregado - Sistema de engajamento para baixa frequência disponível');
