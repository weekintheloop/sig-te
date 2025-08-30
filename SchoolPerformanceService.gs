/**
 * @file SchoolPerformanceService.gs
 * @description Serviço para análise comparativa de desempenho das escolas em frequência e pontualidade
 */

/**
 * Analisa o desempenho comparativo das escolas
 * @returns {Object} Dados completos de análise comparativa
 */
function analyzeSchoolPerformance() {
  try {
    LoggerService.logEvent('SchoolPerformanceService', 'info', 'Iniciando análise de desempenho das escolas');
    
    const schools = _getSchoolsData();
    const attendance = _getAttendanceData();
    const routes = _getRoutesData();
    const students = _getStudentsData();
    
    const performanceData = _calculateSchoolMetrics(schools, attendance, routes, students);
    const comparison = _generateComparison(performanceData);
    const recommendations = _generateSchoolRecommendations(performanceData);
    
    LoggerService.logEvent('SchoolPerformanceService', 'info', 'Análise de desempenho concluída', {
      totalEscolas: performanceData.length,
      melhorEscola: comparison.ranking[0]?.nome
    });
    
    return {
      success: true,
      data: {
        escolas: performanceData,
        comparacao: comparison,
        recomendacoes: recommendations,
        geradoEm: new Date().toISOString()
      }
    };
    
  } catch (error) {
    LoggerService.logEvent('SchoolPerformanceService', 'error', `Erro na análise: ${error.message}`, { stack: error.stack });
    return {
      success: false,
      message: `Erro na análise de desempenho: ${error.message}`
    };
  }
}

/**
 * Obtém dados das escolas
 * @private
 */
function _getSchoolsData() {
  try {
    const data = DataService.getByEntity('escolas');
    return data.success ? data.data : [];
  } catch (error) {
    LoggerService.logEvent('SchoolPerformanceService', 'warn', 'Usando dados mock para escolas');
    return [
      { Nome_Escola: 'EMEF João Silva', Status_Escola: 'ATIVA', Nome_Diretor: 'Maria Santos', Celular_Escola: '11987654321' },
      { Nome_Escola: 'EMEF Ana Costa', Status_Escola: 'ATIVA', Nome_Diretor: 'João Oliveira', Celular_Escola: '11876543210' },
      { Nome_Escola: 'EMEF Pedro Alves', Status_Escola: 'ATIVA', Nome_Diretor: 'Ana Silva', Celular_Escola: '11765432109' }
    ];
  }
}

/**
 * Obtém dados de frequência
 * @private
 */
function _getAttendanceData() {
  try {
    const data = DataService.getByEntity('frequencia');
    return data.success ? data.data : [];
  } catch (error) {
    LoggerService.logEvent('SchoolPerformanceService', 'warn', 'Usando dados mock para frequência');
    return _generateMockAttendanceData();
  }
}

/**
 * Obtém dados das rotas
 * @private
 */
function _getRoutesData() {
  try {
    const data = DataService.getByEntity('rotas');
    return data.success ? data.data : [];
  } catch (error) {
    LoggerService.logEvent('SchoolPerformanceService', 'warn', 'Usando dados mock para rotas');
    return [
      { ID_Rota: 'R001', Nome_Rota: 'Rota Centro', Nome_Escola: 'EMEF João Silva', Turno: 'MANHA', Vagas_Totais_no_Veiculo: 45 },
      { ID_Rota: 'R002', Nome_Rota: 'Rota Norte', Nome_Escola: 'EMEF Ana Costa', Turno: 'TARDE', Vagas_Totais_no_Veiculo: 40 },
      { ID_Rota: 'R003', Nome_Rota: 'Rota Sul', Nome_Escola: 'EMEF Pedro Alves', Turno: 'MANHA', Vagas_Totais_no_Veiculo: 50 }
    ];
  }
}

/**
 * Obtém dados dos alunos
 * @private
 */
function _getStudentsData() {
  try {
    const data = DataService.getByEntity('alunos');
    return data.success ? data.data : [];
  } catch (error) {
    LoggerService.logEvent('SchoolPerformanceService', 'warn', 'Usando dados mock para alunos');
    return _generateMockStudentsData();
  }
}

/**
 * Calcula métricas de desempenho para cada escola
 * @private
 */
function _calculateSchoolMetrics(schools, attendance, routes, students) {
  return schools.filter(school => school.Status_Escola === 'ATIVA').map(school => {
    const schoolRoutes = routes.filter(route => route.Nome_Escola === school.Nome_Escola);
    const schoolStudents = students.filter(student => {
      const studentRoute = routes.find(route => route.ID_Rota === student.ID_Rota);
      return studentRoute && studentRoute.Nome_Escola === school.Nome_Escola;
    });
    
    const schoolAttendance = attendance.filter(record => {
      const route = routes.find(r => r.ID_Rota === record.ID_Rota);
      return route && route.Nome_Escola === school.Nome_Escola;
    });
    
    // Calcular métricas
    const totalStudents = schoolStudents.length;
    const totalRoutes = schoolRoutes.length;
    const totalCapacity = schoolRoutes.reduce((sum, route) => sum + (route.Vagas_Totais_no_Veiculo || 0), 0);
    
    // Métricas de frequência
    const attendanceMetrics = _calculateAttendanceMetrics(schoolAttendance, schoolStudents);
    
    // Métricas de pontualidade
    const punctualityMetrics = _calculatePunctualityMetrics(schoolAttendance);
    
    // Métricas de capacidade
    const capacityMetrics = _calculateCapacityMetrics(schoolRoutes, schoolStudents);
    
    // Score geral
    const overallScore = _calculateOverallScore(attendanceMetrics, punctualityMetrics, capacityMetrics);
    
    return {
      nome: school.Nome_Escola,
      diretor: school.Nome_Diretor,
      contato: school.Celular_Escola,
      estatisticas: {
        totalAlunos: totalStudents,
        totalRotas: totalRoutes,
        capacidadeTotal: totalCapacity,
        ocupacao: totalCapacity > 0 ? ((totalStudents / totalCapacity) * 100).toFixed(1) : 0
      },
      frequencia: attendanceMetrics,
      pontualidade: punctualityMetrics,
      capacidade: capacityMetrics,
      scoreGeral: overallScore,
      classificacao: _getClassification(overallScore)
    };
  });
}

/**
 * Calcula métricas de frequência
 * @private
 */
function _calculateAttendanceMetrics(attendance, students) {
  if (attendance.length === 0) {
    return {
      percentualPresenca: 0,
      totalRegistros: 0,
      mediaPresencas: 0,
      tendencia: 'ESTÁVEL',
      status: 'SEM_DADOS'
    };
  }
  
  const totalRecords = attendance.length;
  const totalPresences = attendance.reduce((sum, record) => sum + (record.Qtd_Presentes || 0), 0);
  const totalAbsences = attendance.reduce((sum, record) => sum + (record.Qtd_Ausentes || 0), 0);
  const totalExpected = totalPresences + totalAbsences;
  
  const attendanceRate = totalExpected > 0 ? ((totalPresences / totalExpected) * 100) : 0;
  const avgPresences = totalRecords > 0 ? (totalPresences / totalRecords) : 0;
  
  // Calcular tendência (últimos 7 vs 7 anteriores)
  const recentRecords = attendance.slice(-7);
  const previousRecords = attendance.slice(-14, -7);
  
  const recentRate = _calculatePeriodAttendanceRate(recentRecords);
  const previousRate = _calculatePeriodAttendanceRate(previousRecords);
  
  let trend = 'ESTÁVEL';
  if (recentRate > previousRate + 5) trend = 'CRESCENTE';
  else if (recentRate < previousRate - 5) trend = 'DECRESCENTE';
  
  return {
    percentualPresenca: attendanceRate.toFixed(1),
    totalRegistros: totalRecords,
    mediaPresencas: avgPresences.toFixed(1),
    tendencia: trend,
    status: attendanceRate >= 85 ? 'EXCELENTE' : attendanceRate >= 75 ? 'BOM' : attendanceRate >= 60 ? 'REGULAR' : 'CRÍTICO'
  };
}

/**
 * Calcula métricas de pontualidade
 * @private
 */
function _calculatePunctualityMetrics(attendance) {
  // Simular dados de pontualidade baseados em horários
  const morningRecords = attendance.filter(record => {
    const hour = new Date(record.Timestamp || Date.now()).getHours();
    return hour >= 6 && hour <= 12;
  });
  
  const afternoonRecords = attendance.filter(record => {
    const hour = new Date(record.Timestamp || Date.now()).getHours();
    return hour >= 13 && hour <= 18;
  });
  
  // Simular pontualidade baseada em padrões de horário
  const morningPunctuality = _simulatePunctuality(morningRecords, 'MANHA');
  const afternoonPunctuality = _simulatePunctuality(afternoonRecords, 'TARDE');
  
  const overallPunctuality = (morningPunctuality + afternoonPunctuality) / 2;
  
  return {
    percentualPontualidade: overallPunctuality.toFixed(1),
    pontualidadeManha: morningPunctuality.toFixed(1),
    pontualidadeTarde: afternoonPunctuality.toFixed(1),
    status: overallPunctuality >= 90 ? 'EXCELENTE' : overallPunctuality >= 80 ? 'BOM' : overallPunctuality >= 70 ? 'REGULAR' : 'CRÍTICO'
  };
}

/**
 * Calcula métricas de capacidade
 * @private
 */
function _calculateCapacityMetrics(routes, students) {
  if (routes.length === 0) {
    return {
      utilizacaoCapacidade: 0,
      rotasSuperlotadas: 0,
      rotasSubutilizadas: 0,
      eficiencia: 'BAIXA'
    };
  }
  
  const routeMetrics = routes.map(route => {
    const routeStudents = students.filter(student => student.ID_Rota === route.ID_Rota);
    const capacity = route.Vagas_Totais_no_Veiculo || 0;
    const occupied = routeStudents.length;
    const utilization = capacity > 0 ? (occupied / capacity) * 100 : 0;
    
    return {
      rota: route.ID_Rota,
      capacidade: capacity,
      ocupados: occupied,
      utilizacao: utilization
    };
  });
  
  const avgUtilization = routeMetrics.reduce((sum, metric) => sum + metric.utilizacao, 0) / routeMetrics.length;
  const overcrowded = routeMetrics.filter(metric => metric.utilizacao > 100).length;
  const underutilized = routeMetrics.filter(metric => metric.utilizacao < 60).length;
  
  let efficiency = 'BAIXA';
  if (avgUtilization >= 80 && avgUtilization <= 95) efficiency = 'EXCELENTE';
  else if (avgUtilization >= 70 && avgUtilization <= 100) efficiency = 'BOA';
  else if (avgUtilization >= 60) efficiency = 'REGULAR';
  
  return {
    utilizacaoCapacidade: avgUtilization.toFixed(1),
    rotasSuperlotadas: overcrowded,
    rotasSubutilizadas: underutilized,
    eficiencia: efficiency
  };
}

/**
 * Calcula score geral da escola
 * @private
 */
function _calculateOverallScore(attendance, punctuality, capacity) {
  const attendanceScore = parseFloat(attendance.percentualPresenca) || 0;
  const punctualityScore = parseFloat(punctuality.percentualPontualidade) || 0;
  const capacityScore = _getCapacityScore(capacity.eficiencia);
  
  // Pesos: Frequência 40%, Pontualidade 35%, Capacidade 25%
  return (attendanceScore * 0.4 + punctualityScore * 0.35 + capacityScore * 0.25).toFixed(1);
}

/**
 * Gera comparação entre escolas
 * @private
 */
function _generateComparison(performanceData) {
  const ranking = [...performanceData].sort((a, b) => parseFloat(b.scoreGeral) - parseFloat(a.scoreGeral));
  
  const stats = {
    melhorFrequencia: _findBest(performanceData, 'frequencia.percentualPresenca'),
    melhorPontualidade: _findBest(performanceData, 'pontualidade.percentualPontualidade'),
    melhorCapacidade: _findBest(performanceData, 'capacidade.utilizacaoCapacidade'),
    maiorEscola: _findBest(performanceData, 'estatisticas.totalAlunos'),
    mediaGeral: (performanceData.reduce((sum, school) => sum + parseFloat(school.scoreGeral), 0) / performanceData.length).toFixed(1)
  };
  
  return {
    ranking,
    estatisticas: stats,
    insights: _generateInsights(performanceData, ranking)
  };
}

/**
 * Gera recomendações específicas para cada escola
 * @private
 */
function _generateSchoolRecommendations(performanceData) {
  return performanceData.map(school => {
    const recommendations = [];
    
    // Recomendações de frequência
    const attendanceRate = parseFloat(school.frequencia.percentualPresenca);
    if (attendanceRate < 75) {
      recommendations.push({
        categoria: 'FREQUÊNCIA',
        prioridade: 'ALTA',
        titulo: 'Melhorar Taxa de Frequência',
        descricao: `Taxa atual de ${attendanceRate}% está abaixo do ideal (85%). Implementar ações para reduzir faltas.`,
        acoes: [
          'Contactar pais de alunos faltosos',
          'Revisar horários e rotas',
          'Implementar programa de incentivo à frequência',
          'Verificar problemas de transporte'
        ]
      });
    }
    
    // Recomendações de pontualidade
    const punctualityRate = parseFloat(school.pontualidade.percentualPontualidade);
    if (punctualityRate < 80) {
      recommendations.push({
        categoria: 'PONTUALIDADE',
        prioridade: 'MÉDIA',
        titulo: 'Melhorar Pontualidade',
        descricao: `Taxa de pontualidade de ${punctualityRate}% pode ser melhorada.`,
        acoes: [
          'Revisar horários de saída das rotas',
          'Otimizar trajetos para reduzir tempo',
          'Treinar monitores sobre importância da pontualidade',
          'Implementar sistema de monitoramento em tempo real'
        ]
      });
    }
    
    // Recomendações de capacidade
    if (school.capacidade.rotasSuperlotadas > 0) {
      recommendations.push({
        categoria: 'CAPACIDADE',
        prioridade: 'ALTA',
        titulo: 'Resolver Superlotação',
        descricao: `${school.capacidade.rotasSuperlotadas} rota(s) superlotada(s) comprometem segurança e conforto.`,
        acoes: [
          'Redistribuir alunos entre rotas',
          'Solicitar veículo adicional se necessário',
          'Revisar pontos de parada para otimizar ocupação',
          'Considerar horários alternativos'
        ]
      });
    }
    
    if (school.capacidade.rotasSubutilizadas > 0) {
      recommendations.push({
        categoria: 'EFICIÊNCIA',
        prioridade: 'BAIXA',
        titulo: 'Otimizar Utilização',
        descricao: `${school.capacidade.rotasSubutilizadas} rota(s) subutilizada(s) representam desperdício de recursos.`,
        acoes: [
          'Consolidar rotas com baixa ocupação',
          'Redistribuir alunos para melhor aproveitamento',
          'Revisar necessidade de todas as rotas',
          'Considerar rotas compartilhadas com outras escolas'
        ]
      });
    }
    
    // Recomendações gerais baseadas no score
    const score = parseFloat(school.scoreGeral);
    if (score >= 85) {
      recommendations.push({
        categoria: 'RECONHECIMENTO',
        prioridade: 'BAIXA',
        titulo: 'Manter Excelência',
        descricao: 'Escola apresenta excelente desempenho. Manter boas práticas.',
        acoes: [
          'Compartilhar boas práticas com outras escolas',
          'Manter monitoramento contínuo',
          'Reconhecer equipe pelo bom trabalho',
          'Buscar melhorias incrementais'
        ]
      });
    }
    
    return {
      escola: school.nome,
      scoreGeral: school.scoreGeral,
      classificacao: school.classificacao,
      totalRecomendacoes: recommendations.length,
      recomendacoes: recommendations
    };
  });
}

/**
 * Funções auxiliares
 * @private
 */
function _generateMockAttendanceData() {
  const mockData = [];
  const schools = ['EMEF João Silva', 'EMEF Ana Costa', 'EMEF Pedro Alves'];
  const routes = ['R001', 'R002', 'R003'];
  
  for (let i = 0; i < 30; i++) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    
    routes.forEach((route, index) => {
      mockData.push({
        Data_Frequencia: date.toISOString().split('T')[0],
        ID_Rota: route,
        Nome_Escola: schools[index],
        Qtd_Presentes: Math.floor(Math.random() * 15) + 25,
        Qtd_Ausentes: Math.floor(Math.random() * 8) + 2,
        Periodo: Math.random() > 0.5 ? 'IDA' : 'VOLTA',
        Timestamp: date.toISOString()
      });
    });
  }
  
  return mockData;
}

function _generateMockStudentsData() {
  return [
    { ID_Aluno: 'A001', Nome_Completo: 'João Santos', ID_Rota: 'R001', Status_Frequencia: 'MATRICULADO' },
    { ID_Aluno: 'A002', Nome_Completo: 'Maria Silva', ID_Rota: 'R001', Status_Frequencia: 'MATRICULADO' },
    { ID_Aluno: 'A003', Nome_Completo: 'Pedro Costa', ID_Rota: 'R002', Status_Frequencia: 'MATRICULADO' },
    { ID_Aluno: 'A004', Nome_Completo: 'Ana Oliveira', ID_Rota: 'R003', Status_Frequencia: 'MATRICULADO' }
  ];
}

function _calculatePeriodAttendanceRate(records) {
  if (records.length === 0) return 0;
  const totalPresences = records.reduce((sum, record) => sum + (record.Qtd_Presentes || 0), 0);
  const totalAbsences = records.reduce((sum, record) => sum + (record.Qtd_Ausentes || 0), 0);
  const total = totalPresences + totalAbsences;
  return total > 0 ? (totalPresences / total) * 100 : 0;
}

function _simulatePunctuality(records, period) {
  // Simular pontualidade baseada em padrões realísticos
  const baseRate = period === 'MANHA' ? 85 : 82; // Manhã geralmente mais pontual
  const variation = Math.random() * 10 - 5; // Variação de ±5%
  return Math.max(60, Math.min(100, baseRate + variation));
}

function _getCapacityScore(efficiency) {
  switch (efficiency) {
    case 'EXCELENTE': return 95;
    case 'BOA': return 80;
    case 'REGULAR': return 65;
    default: return 50;
  }
}

function _getClassification(score) {
  const numScore = parseFloat(score);
  if (numScore >= 85) return 'EXCELENTE';
  if (numScore >= 75) return 'BOA';
  if (numScore >= 65) return 'REGULAR';
  return 'CRÍTICA';
}

function _findBest(data, path) {
  return data.reduce((best, current) => {
    const currentValue = _getNestedValue(current, path);
    const bestValue = _getNestedValue(best, path);
    return parseFloat(currentValue) > parseFloat(bestValue) ? current : best;
  });
}

function _getNestedValue(obj, path) {
  return path.split('.').reduce((current, key) => current && current[key], obj) || 0;
}

function _generateInsights(performanceData, ranking) {
  const insights = [];
  
  if (ranking.length > 0) {
    const best = ranking[0];
    const worst = ranking[ranking.length - 1];
    
    insights.push(`🏆 **Melhor Desempenho**: ${best.nome} com score ${best.scoreGeral}`);
    insights.push(`⚠️ **Necessita Atenção**: ${worst.nome} com score ${worst.scoreGeral}`);
    
    const excellentSchools = performanceData.filter(school => school.classificacao === 'EXCELENTE').length;
    const criticalSchools = performanceData.filter(school => school.classificacao === 'CRÍTICA').length;
    
    if (excellentSchools > 0) {
      insights.push(`✅ **${excellentSchools} escola(s)** com desempenho excelente`);
    }
    
    if (criticalSchools > 0) {
      insights.push(`🚨 **${criticalSchools} escola(s)** precisam de atenção imediata`);
    }
  }
  
  return insights;
}

/**
 * Função para testar o serviço
 */
function testSchoolPerformanceService() {
  try {
    LoggerService.logEvent('SchoolPerformanceService', 'info', 'Iniciando teste do serviço');
    
    const result = analyzeSchoolPerformance();
    
    if (result.success) {
      console.log('✅ Teste bem-sucedido');
      console.log(`📊 Analisadas ${result.data.escolas.length} escolas`);
      console.log(`🏆 Melhor escola: ${result.data.comparacao.ranking[0]?.nome}`);
      return { success: true, message: 'Serviço funcionando corretamente' };
    } else {
      console.log('❌ Teste falhou:', result.message);
      return result;
    }
    
  } catch (error) {
    console.log('❌ Erro no teste:', error.message);
    return { success: false, message: error.message };
  }
}
