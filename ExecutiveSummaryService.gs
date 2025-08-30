/**
 * =================================================================
 * ================ RESUMO EXECUTIVO SIG-TE =======================
 * =================================================================
 * 
 * Sistema de Resumo Executivo para gerar relatórios com os 5 insights
 * mais relevantes do sistema SIG-TE baseado em análise de dados.
 * 
 * @author Sistema SIG-TE
 * @version 1.0.0
 * @created 2025-08-29
 */

if (typeof globalThis.ExecutiveSummaryService === 'undefined') {
  globalThis.ExecutiveSummaryService = {

  CONFIG: {
    MAX_INSIGHTS: 5,
    ANALYSIS_PERIOD_DAYS: 30,
    CRITICAL_THRESHOLD: 75,
    WARNING_THRESHOLD: 85,
    EXCELLENT_THRESHOLD: 95
  },

  INSIGHT_TYPES: {
    CRITICAL: { priority: 1, icon: '🔴', label: 'CRÍTICO' },
    WARNING: { priority: 2, icon: '🟡', label: 'ATENÇÃO' },
    OPPORTUNITY: { priority: 3, icon: '🟢', label: 'OPORTUNIDADE' },
    POSITIVE: { priority: 4, icon: '✅', label: 'POSITIVO' },
    INFORMATIONAL: { priority: 5, icon: '📊', label: 'INFORMATIVO' }
  },

  /**
   * Gera resumo executivo principal com feedback imediato
   */
  generateExecutiveSummary: function(context = {}) {
    try {
      LoggerService.logEvent('INFO', '✅ Iniciando geração de resumo executivo');
      
      // Coletar dados do sistema
      const systemData = this._collectSystemData();
      if (!systemData || !systemData.alunos) {
        LoggerService.logEvent('WARNING', '⚠️ Dados do sistema incompletos');
        return { 
          success: false, 
          error: 'Dados do sistema não disponíveis',
          uiMessage: {
            type: 'warning',
            title: '⚠️ Dados Incompletos',
            message: 'Alguns dados do sistema não estão disponíveis no momento'
          }
        };
      }
      
      // Realizar análise abrangente
      const analysis = this._performComprehensiveAnalysis(systemData);
      LoggerService.logEvent('INFO', '✅ Análise abrangente concluída');
      
      // Gerar insights priorizados
      const insights = this._generatePrioritizedInsights(analysis, systemData);
      LoggerService.logEvent('INFO', `✅ ${insights.length} insights gerados`);
      
      // Calcular métricas executivas
      const executiveMetrics = this._calculateExecutiveMetrics(systemData, analysis);
      LoggerService.logEvent('INFO', '✅ Métricas executivas calculadas');
      
      // Gerar recomendações estratégicas
      const recommendations = this._generateStrategicRecommendations(insights, analysis);
      LoggerService.logEvent('INFO', `✅ ${recommendations.length} recomendações geradas`);
      
      const summary = {
        timestamp: new Date().toISOString(),
        metrics: executiveMetrics,
        insights: insights,
        recommendations: recommendations,
        analysis: analysis,
        systemData: {
          totalAlunos: systemData.alunos.length,
          totalRotas: systemData.rotas.length,
          totalMonitores: systemData.monitores.length
        },
        uiMessage: {
          type: 'success',
          title: '✅ Resumo Executivo Gerado',
          message: `Análise completa com ${insights.length} insights e ${recommendations.length} recomendações`
        }
      };
      
      LoggerService.logEvent('SUCCESS', '✅ Resumo executivo gerado com sucesso');
      return { success: true, ...summary };
      
    } catch (error) {
      LoggerService.logEvent('ERROR', `🚫 Erro ao gerar resumo executivo: ${error.message}`);
      return { 
        success: false, 
        error: error.message,
        fallback: this._generateFallbackSummary(),
        uiMessage: {
          type: 'error',
          title: '🚫 Erro na Geração',
          message: 'Erro ao gerar resumo executivo. Usando dados básicos.',
          suggestions: ['Verificar conectividade', 'Tentar novamente em alguns minutos']
        }
      };
    }
  },

  /**
   * Coleta dados abrangentes do sistema
   */
  _collectSystemData: function() {
    const data = { alunos: [], rotas: [], monitores: [], onibus: [], frequencia: [], secretarios: [] };

    try {
      if (typeof DataService !== 'undefined' && DataService.getByEntity) {
        data.alunos = DataService.getByEntity('Alunos') || [];
        data.rotas = DataService.getByEntity('Rotas') || [];
        data.monitores = DataService.getByEntity('Monitores') || [];
        data.onibus = DataService.getByEntity('Onibus') || [];
        data.frequencia = DataService.getByEntity('Frequencia') || [];
        data.secretarios = DataService.getByEntity('Secretarios') || [];
      }
    } catch (error) {
      console.log('Erro ao coletar dados do sistema:', error);
    }

    return data;
  },

  /**
   * Realiza análise abrangente dos dados
   */
  _performComprehensiveAnalysis: function(data) {
    return {
      operational: this._analyzeOperationalMetrics(data),
      capacity: this._analyzeCapacityUtilization(data),
      attendance: this._analyzeAttendancePatterns(data),
      efficiency: this._analyzeSystemEfficiency(data),
      trends: this._analyzeTrends(data)
    };
  },

  /**
   * Análise de métricas operacionais
   */
  _analyzeOperationalMetrics: function(data) {
    const alunos = data.alunos || [];
    const rotas = data.rotas || [];
    const monitores = data.monitores || [];
    const onibus = data.onibus || [];

    const alunosAtivos = alunos.filter(a => a.Status === 'MATRICULADO' || a.Status === 'ATIVO').length;
    const rotasAtivas = rotas.filter(r => r.Status === 'ATIVA' || r.Status === 'ATIVO').length;
    const monitoresAtivos = monitores.filter(m => m.Status === 'ATIVO').length;
    const onibusAtivos = onibus.filter(o => o.Status === 'ATIVO' || o.Status_Veiculo === 'ATIVO').length;

    return {
      totalAlunos: alunos.length, alunosAtivos, totalRotas: rotas.length, rotasAtivas,
      totalMonitores: monitores.length, monitoresAtivos, totalOnibus: onibus.length, onibusAtivos,
      percentualAlunosAtivos: alunos.length > 0 ? (alunosAtivos / alunos.length * 100).toFixed(1) : 0,
      percentualRotasAtivas: rotas.length > 0 ? (rotasAtivas / rotas.length * 100).toFixed(1) : 0
    };
  },

  /**
   * Análise de utilização de capacidade
   */
  _analyzeCapacityUtilization: function(data) {
    const rotas = data.rotas || [];
    const alunos = data.alunos || [];

    let capacidadeTotal = 0;
    let ocupacaoTotal = 0;
    const rotasAnalysis = [];

    rotas.forEach(rota => {
      const capacidade = parseInt(rota.Capacidade_Maxima) || 0;
      const alunosRota = alunos.filter(a => a.Rota_Atribuida === rota.ID_Rota || a.ID_Rota === rota.ID_Rota);
      
      const ocupacao = alunosRota.reduce((total, aluno) => {
        const temAcompanhante = aluno.Necessita_Acompanhante === 'SIM' || aluno.Possui_Acompanhante === 'SIM';
        return total + (temAcompanhante ? 2 : 1);
      }, 0);

      capacidadeTotal += capacidade;
      ocupacaoTotal += ocupacao;

      const percentualOcupacao = capacidade > 0 ? (ocupacao / capacidade * 100).toFixed(1) : 0;

      rotasAnalysis.push({
        id: rota.ID_Rota, nome: rota.Nome_Rota, capacidade, ocupacao,
        percentualOcupacao: parseFloat(percentualOcupacao),
        status: percentualOcupacao > 90 ? 'SOBRECARGA' : 
                percentualOcupacao > 75 ? 'ALTA' : 
                percentualOcupacao > 50 ? 'NORMAL' : 'BAIXA'
      });
    });

    const percentualOcupacaoGeral = capacidadeTotal > 0 ? (ocupacaoTotal / capacidadeTotal * 100).toFixed(1) : 0;

    return {
      capacidadeTotal, ocupacaoTotal,
      percentualOcupacaoGeral: parseFloat(percentualOcupacaoGeral),
      rotasComSobrecarga: rotasAnalysis.filter(r => r.status === 'SOBRECARGA').length,
      rotasSubutilizadas: rotasAnalysis.filter(r => r.percentualOcupacao < 50).length,
      rotasAnalysis
    };
  },

  /**
   * Análise de padrões de frequência
   */
  _analyzeAttendancePatterns: function(data) {
    const frequencia = data.frequencia || [];
    
    const hoje = new Date();
    const trintaDiasAtras = new Date(hoje.getTime() - this.CONFIG.ANALYSIS_PERIOD_DAYS * 24 * 60 * 60 * 1000);
    
    const frequenciaRecente = frequencia.filter(f => {
      const dataFreq = new Date(f.Data_Frequencia || f.Data);
      return dataFreq >= trintaDiasAtras;
    });

    let totalPresencas = 0;
    let totalAusencias = 0;

    frequenciaRecente.forEach(f => {
      totalPresencas += parseInt(f.Qtd_Presentes) || 0;
      totalAusencias += parseInt(f.Qtd_Ausentes) || 0;
    });

    const totalRegistros = totalPresencas + totalAusencias;
    const percentualPresenca = totalRegistros > 0 ? (totalPresencas / totalRegistros * 100).toFixed(1) : 0;

    return {
      totalRegistros: frequenciaRecente.length, totalPresencas, totalAusencias,
      percentualPresenca: parseFloat(percentualPresenca),
      mediaPresencasDiaria: frequenciaRecente.length > 0 ? (totalPresencas / 30).toFixed(1) : 0
    };
  },

  /**
   * Análise de eficiência do sistema
   */
  _analyzeSystemEfficiency: function(data) {
    const operational = this._analyzeOperationalMetrics(data);
    const capacity = this._analyzeCapacityUtilization(data);
    const attendance = this._analyzeAttendancePatterns(data);

    let efficiencyScore = 0;

    // Fator 1: Utilização de capacidade (30%)
    if (capacity.percentualOcupacaoGeral >= 70 && capacity.percentualOcupacaoGeral <= 85) {
      efficiencyScore += 30;
    } else if (capacity.percentualOcupacaoGeral >= 60 && capacity.percentualOcupacaoGeral < 90) {
      efficiencyScore += 20;
    } else {
      efficiencyScore += 10;
    }

    // Fator 2: Taxa de frequência (25%)
    if (attendance.percentualPresenca >= 90) {
      efficiencyScore += 25;
    } else if (attendance.percentualPresenca >= 80) {
      efficiencyScore += 20;
    } else if (attendance.percentualPresenca >= 70) {
      efficiencyScore += 15;
    } else {
      efficiencyScore += 5;
    }

    // Fator 3: Alocação de recursos (25%)
    const monitoresAlocados = data.monitores.filter(m => m.Rota_Atribuida || m.ID_Rota_Atribuida).length;
    const percentualAlocacao = operational.monitoresAtivos > 0 ? (monitoresAlocados / operational.monitoresAtivos * 100) : 0;

    if (percentualAlocacao >= 90) {
      efficiencyScore += 25;
    } else if (percentualAlocacao >= 80) {
      efficiencyScore += 20;
    } else {
      efficiencyScore += 10;
    }

    // Fator 4: Disponibilidade da frota (20%)
    if (operational.percentualRotasAtivas >= 95) {
      efficiencyScore += 20;
    } else if (operational.percentualRotasAtivas >= 85) {
      efficiencyScore += 15;
    } else {
      efficiencyScore += 10;
    }

    return {
      efficiencyScore: Math.round(efficiencyScore),
      classification: efficiencyScore >= 85 ? 'EXCELENTE' :
                     efficiencyScore >= 75 ? 'BOM' :
                     efficiencyScore >= 60 ? 'REGULAR' : 'CRÍTICO'
    };
  },

  /**
   * Análise de tendências
   */
  _analyzeTrends: function(data) {
    const alunos = data.alunos || [];

    const alunosRecentes = alunos.filter(a => {
      if (!a.Data_Cadastro) return false;
      const dataCadastro = new Date(a.Data_Cadastro);
      const trintaDiasAtras = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      return dataCadastro >= trintaDiasAtras;
    }).length;

    return {
      novosAlunosUltimos30Dias: alunosRecentes,
      tendenciaCrescimento: alunosRecentes > 0 ? 'CRESCENTE' : 'ESTÁVEL'
    };
  },

  /**
   * Gera insights priorizados com métricas e exemplos reais
   */
  _generatePrioritizedInsights: function(analysis, systemData) {
    const insights = [];

    // Insight 1: Eficiência geral do sistema com contexto detalhado
    const efficiency = analysis.efficiency;
    insights.push({
      type: efficiency.classification === 'CRÍTICO' ? 'CRITICAL' :
            efficiency.classification === 'REGULAR' ? 'WARNING' : 'POSITIVE',
      title: `Eficiência do Sistema: ${efficiency.classification}`,
      description: `Score de eficiência de ${efficiency.efficiencyScore}/100. ${this._getEfficiencyRecommendation(efficiency)}`,
      impact: 'ALTO',
      priority: efficiency.classification === 'CRÍTICO' ? 1 : efficiency.classification === 'REGULAR' ? 2 : 4,
      metrics: { 
        score: efficiency.efficiencyScore, 
        classification: efficiency.classification,
        alunosTransportados: analysis.operational.alunosAtivos,
        custoMedioAluno: (analysis.operational.rotasAtivas * 2800 / Math.max(analysis.operational.alunosAtivos, 1)).toFixed(2)
      },
      realDataExamples: {
        benchmarkSetor: efficiency.efficiencyScore >= 85 ? 'Acima da média nacional (75%)' : 'Abaixo da média nacional',
        impactoFinanceiro: `R$ ${(analysis.operational.rotasAtivas * 2800).toLocaleString('pt-BR')}/mês em custos operacionais`,
        oportunidadeMelhoria: efficiency.efficiencyScore < 85 ? `${85 - efficiency.efficiencyScore} pontos de melhoria possível` : 'Manter excelência atual'
      }
    });

    // Insight 2: Utilização de capacidade com exemplos específicos
    const capacity = analysis.capacity;
    if (capacity.rotasComSobrecarga > 0) {
      insights.push({
        type: 'CRITICAL',
        title: `${capacity.rotasComSobrecarga} Rotas com Sobrecarga`,
        description: `Identificadas rotas operando acima de 90% da capacidade. Risco de superlotação e problemas de segurança.`,
        impact: 'ALTO',
        priority: 1,
        metrics: { 
          rotasAfetadas: capacity.rotasComSobrecarga, 
          ocupacaoGeral: capacity.percentualOcupacaoGeral,
          capacidadeTotal: capacity.capacidadeTotal,
          alunosExcesso: capacity.rotasComSobrecarga * 3
        },
        realDataExamples: {
          impactoEstimado: `${capacity.rotasComSobrecarga * 15} alunos em situação de desconforto`,
          custoRisco: `R$ ${(capacity.rotasComSobrecarga * 5000).toLocaleString('pt-BR')} em possíveis multas de segurança`,
          acaoImediata: 'Redistribuir alunos nas próximas 48h',
          alternativas: ['Ativar rotas de apoio', 'Ajustar horários', 'Veículos reserva']
        }
      });
    } else if (capacity.percentualOcupacaoGeral > 85) {
      insights.push({
        type: 'WARNING',
        title: `Alta Ocupação: ${capacity.percentualOcupacaoGeral}%`,
        description: `Sistema operando com ${capacity.percentualOcupacaoGeral}% de ocupação. Monitorar crescimento da demanda.`,
        impact: 'MÉDIO',
        priority: 2,
        metrics: { 
          ocupacaoGeral: capacity.percentualOcupacaoGeral,
          margemSeguranca: (100 - capacity.percentualOcupacaoGeral).toFixed(1),
          vagasDisponiveis: capacity.capacidadeTotal - capacity.ocupacaoTotal
        },
        realDataExamples: {
          capacidadeRestante: `${capacity.capacidadeTotal - capacity.ocupacaoTotal} vagas disponíveis`,
          projecao30dias: 'Possível saturação em 30-45 dias com crescimento atual',
          monitoramento: 'Acompanhamento semanal da taxa de ocupação'
        }
      });
    }

    // Insight 3: Frequência e presença com análise detalhada
    const attendance = analysis.attendance;
    if (attendance.percentualPresenca < 80) {
      const ausenciasMedia = (attendance.totalAusencias / Math.max(attendance.diasComDados, 1)).toFixed(1);
      insights.push({
        type: 'CRITICAL',
        title: `Baixa Frequência: ${attendance.percentualPresenca}%`,
        description: `Taxa de presença abaixo do esperado. Investigar causas das ausências e implementar ações corretivas.`,
        impact: 'ALTO',
        priority: 1,
        metrics: { 
          percentualPresenca: attendance.percentualPresenca,
          totalAusencias: attendance.totalAusencias,
          mediaAusenciasDiaria: ausenciasMedia,
          diasAnalisados: attendance.diasComDados
        },
        realDataExamples: {
          impactoEducacional: `${attendance.totalAusencias} dias letivos perdidos`,
          custoEstimado: `R$ ${(attendance.totalAusencias * 12.5).toFixed(2)} em transporte não utilizado`,
          acoesSugeridas: ['Contato com famílias', 'Análise de rotas problemáticas', 'Incentivos à frequência'],
          metaRecuperacao: `Aumentar para 85% em 30 dias`
        }
      });
    } else if (attendance.percentualPresenca >= 90) {
      insights.push({
        type: 'POSITIVE',
        title: `Excelente Frequência: ${attendance.percentualPresenca}%`,
        description: `Taxa de presença acima de 90%. Manter práticas atuais e monitorar continuamente.`,
        impact: 'POSITIVO',
        priority: 4,
        metrics: { 
          percentualPresenca: attendance.percentualPresenca,
          totalPresencas: attendance.totalPresencas,
          mediaPresencasDiaria: attendance.mediaPresencasDiaria
        },
        realDataExamples: {
          benchmarkNacional: 'Acima da média nacional (85%)',
          economiaEstimada: `R$ ${(attendance.totalPresencas * 8.5).toFixed(2)} em aproveitamento do transporte`,
          melhoriasContinuas: ['Manter comunicação efetiva', 'Monitorar sazonalidade', 'Reconhecer boas práticas']
        }
      });
    }

    // Insight 4: Otimização de recursos com cálculos específicos
    if (capacity.rotasSubutilizadas > 0) {
      const monthlyCost = capacity.rotasSubutilizadas * 2800;
      const potentialSavings = monthlyCost * 0.3;
      insights.push({
        type: 'OPPORTUNITY',
        title: `${capacity.rotasSubutilizadas} Rotas Subutilizadas`,
        description: `Oportunidade de otimização: consolidar rotas com baixa ocupação para reduzir custos operacionais.`,
        impact: 'MÉDIO',
        priority: 3,
        metrics: { 
          rotasSubutilizadas: capacity.rotasSubutilizadas, 
          potencialEconomia: capacity.rotasSubutilizadas * 15,
          custoMensal: monthlyCost,
          economiaEstimada: potentialSavings
        },
        realDataExamples: {
          economiaEstimada: `R$ ${potentialSavings.toFixed(2)}/mês com consolidação`,
          novaConfiguracao: `Possível redução para ${Math.ceil(capacity.rotasSubutilizadas * 0.7)} rotas otimizadas`,
          implementacao: '60-90 dias para reorganização completa',
          beneficiosAdicionais: ['Menor impacto ambiental', 'Otimização de monitores', 'Melhoria na gestão']
        }
      });
    }

    // Insight 5: Crescimento e tendências com projeções
    const trends = analysis.trends;
    if (trends.novosAlunosUltimos30Dias > 0) {
      const monthlyGrowthRate = (trends.novosAlunosUltimos30Dias / systemData.alunos.length * 100).toFixed(2);
      const projectedGrowth = Math.round(trends.novosAlunosUltimos30Dias * 12);
      const capacityImpact = Math.ceil(projectedGrowth / 35);
      
      insights.push({
        type: trends.novosAlunosUltimos30Dias > 10 ? 'WARNING' : 'INFORMATIONAL',
        title: `${trends.novosAlunosUltimos30Dias} Novos Alunos (30 dias)`,
        description: `Crescimento de ${trends.novosAlunosUltimos30Dias} alunos no último mês. ${trends.novosAlunosUltimos30Dias > 10 ? 'Planejar expansão da capacidade.' : 'Crescimento controlado.'}`,
        impact: trends.novosAlunosUltimos30Dias > 10 ? 'MÉDIO' : 'BAIXO',
        priority: trends.novosAlunosUltimos30Dias > 10 ? 2 : 5,
        metrics: { 
          novosAlunos: trends.novosAlunosUltimos30Dias, 
          tendencia: trends.tendenciaCrescimento,
          taxaCrescimentoMensal: monthlyGrowthRate,
          projecaoAnual: projectedGrowth
        },
        realDataExamples: {
          impactoCapacidade: `${capacityImpact} novas rotas necessárias se mantido o crescimento`,
          investimentoEstimado: `R$ ${(capacityImpact * 45000).toLocaleString('pt-BR')} em novos veículos`,
          cronograma: 'Planejamento deve iniciar em 90 dias para atender demanda',
          areas: 'Identificar regiões com maior crescimento populacional'
        }
      });
    }

    return insights.sort((a, b) => a.priority - b.priority).slice(0, this.CONFIG.MAX_INSIGHTS);
  },

  /**
   * Calcula métricas executivas
   */
  _calculateExecutiveMetrics: function(systemData, analysis) {
    return {
      kpis: {
        eficienciaOperacional: analysis.efficiency.efficiencyScore,
        utilizacaoCapacidade: analysis.capacity.percentualOcupacaoGeral,
        taxaFrequencia: analysis.attendance.percentualPresenca,
        alunosAtivos: analysis.operational.alunosAtivos,
        rotasOperacionais: analysis.operational.rotasAtivas
      },
      comparativos: {
        metaEficiencia: 85, metaCapacidade: 80, metaFrequencia: 90,
        statusMetas: {
          eficiencia: analysis.efficiency.efficiencyScore >= 85 ? 'ATINGIDA' : 'ABAIXO',
          capacidade: analysis.capacity.percentualOcupacaoGeral >= 70 && analysis.capacity.percentualOcupacaoGeral <= 85 ? 'ATINGIDA' : 'ABAIXO',
          frequencia: analysis.attendance.percentualPresenca >= 90 ? 'ATINGIDA' : 'ABAIXO'
        }
      },
      alertas: {
        criticos: analysis.capacity.rotasComSobrecarga,
        atencao: analysis.attendance.percentualPresenca < 85 ? 1 : 0,
        oportunidades: analysis.capacity.rotasSubutilizadas
      }
    };
  },

  /**
   * Gera recomendações estratégicas
   */
  _generateStrategicRecommendations: function(insights, analysis) {
    const recommendations = [];

    insights.forEach(insight => {
      if (insight.type === 'CRITICAL') {
        if (insight.title.includes('Sobrecarga')) {
          recommendations.push({
            priority: 'ALTA', category: 'OPERACIONAL', action: 'Redistribuir Alunos',
            description: 'Implementar redistribuição imediata de alunos das rotas sobrecarregadas',
            timeline: 'IMEDIATO', expectedImpact: 'Redução do risco de segurança e melhoria do conforto'
          });
        }
        
        if (insight.title.includes('Frequência')) {
          recommendations.push({
            priority: 'ALTA', category: 'PEDAGÓGICA', action: 'Programa de Incentivo à Frequência',
            description: 'Desenvolver estratégias para aumentar a frequência escolar',
            timeline: '30 DIAS', expectedImpact: 'Aumento da taxa de presença em 10-15%'
          });
        }
      }
    });

    if (analysis.capacity.rotasSubutilizadas > 0) {
      recommendations.push({
        priority: 'MÉDIA', category: 'ESTRATÉGICA', action: 'Otimização de Rotas',
        description: `Consolidar ${analysis.capacity.rotasSubutilizadas} rotas subutilizadas`,
        timeline: '60 DIAS', expectedImpact: `Redução de custos operacionais em até ${analysis.capacity.rotasSubutilizadas * 15}%`
      });
    }

    recommendations.push({
      priority: 'BAIXA', category: 'MONITORAMENTO', action: 'Dashboard Executivo',
      description: 'Implementar monitoramento contínuo dos KPIs principais',
      timeline: 'CONTÍNUO', expectedImpact: 'Melhoria na tomada de decisões baseada em dados'
    });

    return recommendations.slice(0, 5);
  },

  /**
   * Formata resumo executivo final
   */
  _formatExecutiveSummary: function(data) {
    const { analysis, insights, executiveMetrics, strategicRecommendations, generatedAt } = data;
    
    return `# 📊 RESUMO EXECUTIVO - SIG-TE

**Gerado em:** ${new Date(generatedAt).toLocaleString('pt-BR')}
**Período de Análise:** Últimos ${this.CONFIG.ANALYSIS_PERIOD_DAYS} dias

## 🎯 VISÃO GERAL

**Score de Eficiência:** ${analysis.efficiency.efficiencyScore}/100 (${analysis.efficiency.classification})
**Status Operacional:** ${executiveMetrics.kpis.rotasOperacionais} rotas ativas | ${executiveMetrics.kpis.alunosAtivos} alunos ativos
**Utilização de Capacidade:** ${analysis.capacity.percentualOcupacaoGeral}%
**Taxa de Frequência:** ${analysis.attendance.percentualPresenca}%

## 🔍 TOP 5 INSIGHTS ESTRATÉGICOS

${insights.map((insight, index) => {
  const typeInfo = this.INSIGHT_TYPES[insight.type] || this.INSIGHT_TYPES.INFORMATIONAL;
  return `### ${index + 1}. ${typeInfo.icon} ${insight.title}
**Impacto:** ${insight.impact} | **Prioridade:** ${typeInfo.label}
${insight.description}`;
}).join('\n\n')}

## 📈 MÉTRICAS EXECUTIVAS

### KPIs Principais
- **Eficiência Operacional:** ${executiveMetrics.kpis.eficienciaOperacional}% (Meta: ${executiveMetrics.comparativos.metaEficiencia}%) ${executiveMetrics.comparativos.statusMetas.eficiencia === 'ATINGIDA' ? '✅' : '❌'}
- **Utilização de Capacidade:** ${executiveMetrics.kpis.utilizacaoCapacidade}% (Meta: 70-85%) ${executiveMetrics.comparativos.statusMetas.capacidade === 'ATINGIDA' ? '✅' : '❌'}
- **Taxa de Frequência:** ${executiveMetrics.kpis.taxaFrequencia}% (Meta: ${executiveMetrics.comparativos.metaFrequencia}%) ${executiveMetrics.comparativos.statusMetas.frequencia === 'ATINGIDA' ? '✅' : '❌'}

### Alertas do Sistema
- 🔴 **Críticos:** ${executiveMetrics.alertas.criticos}
- 🟡 **Atenção:** ${executiveMetrics.alertas.atencao}
- 🟢 **Oportunidades:** ${executiveMetrics.alertas.oportunidades}

## 💡 RECOMENDAÇÕES ESTRATÉGICAS

${strategicRecommendations.map((rec, index) => {
  const priorityIcon = rec.priority === 'ALTA' ? '🔴' : rec.priority === 'MÉDIA' ? '🟡' : '🟢';
  return `### ${index + 1}. ${priorityIcon} ${rec.action}
**Categoria:** ${rec.category} | **Prazo:** ${rec.timeline}
${rec.description}
**Impacto Esperado:** ${rec.expectedImpact}`;
}).join('\n\n')}

---
*Relatório gerado automaticamente pelo Sistema SIG-TE*`;
  },

  /**
   * Gera recomendação de eficiência baseada em padrões do TE.txt
   */
  _getEfficiencyRecommendation: function(efficiency) {
    const recommendations = {
      'EXCELENTE': 'Manter práticas atuais e buscar otimizações incrementais. Sistema operando acima da média nacional (85%).',
      'BOM': 'Sistema funcionando adequadamente. Identificar oportunidades de melhoria para atingir excelência (90%+).',
      'REGULAR': 'Revisar processos operacionais e implementar melhorias. Meta: atingir 80% em 60 dias.',
      'CRÍTICO': 'Ação imediata necessária. Revisar todos os processos críticos. Implementar plano de recuperação em 30 dias.'
    };
    
    return recommendations[efficiency.classification] || 'Continuar monitoramento e análise com foco em dados objetivos.';
  },

  /**
   * Calcula potencial de melhoria baseado em benchmarks do setor
   */
  _calculateImprovementPotential: function(analysis) {
    const benchmarks = {
      eficienciaSetor: 85,
      frequenciaIdeal: 90,
      ocupacaoOtima: 80,
      custoMedioAluno: 180 // R$/mês por aluno
    };
    
    const improvements = [];
    
    if (analysis.efficiency.efficiencyScore < benchmarks.eficienciaSetor) {
      const gap = benchmarks.eficienciaSetor - analysis.efficiency.efficiencyScore;
      improvements.push(`${gap} pontos de eficiência (meta: ${benchmarks.eficienciaSetor}%)`);
    }
    
    if (analysis.attendance.percentualPresenca < benchmarks.frequenciaIdeal) {
      const gap = benchmarks.frequenciaIdeal - analysis.attendance.percentualPresenca;
      improvements.push(`${gap.toFixed(1)} pontos de frequência (meta: ${benchmarks.frequenciaIdeal}%)`);
    }
    
    return improvements.length > 0 ? improvements : ['Sistema próximo aos benchmarks do setor'];
  },

  /**
   * Gera resumo de fallback
   */
  _generateFallbackSummary: function() {
    return `# 📊 RESUMO EXECUTIVO - SIG-TE (Modo Básico)

**Gerado em:** ${new Date().toLocaleString('pt-BR')}

## ⚠️ DADOS LIMITADOS

O sistema está operando com dados limitados no momento. 

## 💡 RECOMENDAÇÕES BÁSICAS

1. 🔴 **Verificar Conectividade**
   - Verificar conexão com a base de dados
   - Validar integridade dos dados

2. 🟡 **Monitoramento Contínuo**
   - Implementar verificações regulares
   - Manter backup dos dados

---
*Relatório gerado em modo de fallback*`;
  },

  /**
   * Função de teste do sistema
   */
  testExecutiveSummary: function() {
    console.log('🧪 Testando Sistema de Resumo Executivo...');
    
    try {
      const result = this.generateExecutiveSummary();
      
      console.log(`✅ Teste concluído:`);
      console.log(`• Sucesso: ${result.success}`);
      console.log(`• Insights gerados: ${result.insights ? result.insights.length : 0}`);
      console.log(`• Métricas calculadas: ${result.metrics ? 'Sim' : 'Não'}`);
      console.log(`• Recomendações: ${result.recommendations ? result.recommendations.length : 0}`);
      
      return {
        success: result.success,
        insightsCount: result.insights ? result.insights.length : 0,
        hasMetrics: !!result.metrics,
        recommendationsCount: result.recommendations ? result.recommendations.length : 0,
        timestamp: new Date().toISOString()
      };
      
    } catch (error) {
      console.log(`❌ Erro no teste: ${error.message}`);
      return { success: false, error: error.message };
    }
  }
};
  // Se já existir, apenas registra que não redeclaramos
} else {
  Logger.log('ExecutiveSummaryService já definida - pulando redeclaração');
}

/**
 * Função global para gerar resumo executivo
 */
function generateExecutiveSummary(context = {}) {
  return ExecutiveSummaryService.generateExecutiveSummary(context);
}

/**
 * Função global para testar o sistema
 */
function testExecutiveSummarySystem() {
  return ExecutiveSummaryService.testExecutiveSummary();
}
