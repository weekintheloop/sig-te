/**
 * =================================================================
 * ================ ASSISTENTE INTELIGENTE SIG-TE =================
 * =================================================================
 * 
 * Sistema de Assistente Inteligente para responder perguntas do usuário
 * de forma objetiva, com dados do SIG-TE e sugestões práticas.
 * 
 * Funcionalidades:
 * - Resposta objetiva a consultas específicas
 * - Integração com dados do sistema SIG-TE
 * - Sugestões práticas baseadas no contexto
 * - Análise de padrões e tendências
 * - Recomendações automatizadas
 * 
 * @author Sistema SIG-TE
 * @version 1.0.0
 * @created 2025-08-29
 */

globalThis.IntelligentAssistantService = globalThis.IntelligentAssistantService || {
  
  /**
   * Sistema de prompts para diferentes tipos de consulta
   */
  SYSTEM_PROMPTS: {
    GENERAL: `Você é um assistente especialista no SIG-TE (Sistema Integrado de Gestão de Transporte Escolar).
    
INSTRUÇÕES PRINCIPAIS:
- Responda perguntas do usuário de forma objetiva, com dados do SIG-TE e sugestões práticas
- Ao receber uma pergunta, retorne dados relevantes e uma sugestão de ação
- Use dados reais do sistema para embasar suas respostas
- Forneça insights práticos e acionáveis
- Mantenha respostas concisas e diretas`,

    DATA_ANALYSIS: `Analise os dados do SIG-TE e forneça insights objetivos:
- Identifique padrões e tendências
- Destaque problemas ou oportunidades
- Sugira ações específicas baseadas nos dados
- Priorize informações mais relevantes`,

    OPERATIONAL: `Forneça orientações operacionais para o SIG-TE:
- Baseie-se em dados atuais do sistema
- Sugira ações práticas e implementáveis
- Considere impacto e viabilidade das recomendações
- Foque em melhorias operacionais concretas`
  },

  /**
   * Categorias de consultas suportadas
   */
  QUERY_CATEGORIES: {
    STUDENTS: ['aluno', 'estudante', 'matrícula', 'frequência', 'presença'],
    ROUTES: ['rota', 'trajeto', 'itinerário', 'percurso'],
    MONITORS: ['monitor', 'acompanhante', 'responsável'],
    BUSES: ['ônibus', 'veículo', 'transporte', 'frota'],
    ATTENDANCE: ['frequência', 'presença', 'ausência', 'falta'],
    PERFORMANCE: ['desempenho', 'estatística', 'relatório', 'análise'],
    OPERATIONS: ['operação', 'gestão', 'administração', 'controle']
  },

  /**
   * Processa consulta do usuário e retorna resposta objetiva com feedback imediato
   */
  processUserQuery: function(userQuery, context = {}) {
    try {
      LoggerService.logEvent('INFO', `✅ Processando consulta: ${userQuery}`);
      
      // Normalizar entrada
      const normalizedQuery = this._normalizeQuery(userQuery);
      LoggerService.logEvent('INFO', '✅ Consulta normalizada');
      
      // Identificar categoria da consulta
      const category = this._identifyQueryCategory(normalizedQuery);
      LoggerService.logEvent('INFO', `✅ Categoria identificada: ${category}`);
      
      // Coletar dados relevantes do sistema
      const systemData = this._collectRelevantData(category);
      if (!systemData || Object.keys(systemData).length === 0) {
        LoggerService.logEvent('WARNING', '⚠️ Dados do sistema não disponíveis');
        return {
          success: false,
          error: 'Dados não disponíveis',
          response: '⚠️ **Sistema Temporariamente Indisponível**\n\nOs dados não estão acessíveis no momento. Tente novamente em alguns instantes.',
          uiMessage: {
            type: 'warning',
            title: '⚠️ Dados Indisponíveis',
            message: 'Sistema temporariamente sem acesso aos dados'
          }
        };
      }
      LoggerService.logEvent('INFO', '✅ Dados coletados');
      
      // Analisar dados e gerar insights
      const analysis = this._analyzeData(systemData, category, normalizedQuery);
      LoggerService.logEvent('INFO', '✅ Análise concluída');
      
      // Gerar sugestões práticas
      const suggestions = this._generatePracticalSuggestions(analysis, category);
      LoggerService.logEvent('INFO', `✅ ${suggestions.length} sugestões geradas`);
      
      // Formatar resposta final
      const response = this._formatResponse(analysis, suggestions, category);
      
      LoggerService.logEvent('SUCCESS', '✅ Consulta processada com sucesso');
      return { 
        success: true, 
        response: response, 
        category: category,
        uiMessage: {
          type: 'success',
          title: '✅ Consulta Processada',
          message: `Resposta gerada para categoria: ${category}`
        }
      };
      
    } catch (error) {
      LoggerService.logEvent('ERROR', `🚫 Erro ao processar consulta: ${error.message}`);
      return { 
        success: false, 
        error: error.message,
        response: this._generateFallbackResponse(userQuery),
        uiMessage: {
          type: 'error',
          title: '🚫 Erro no Processamento',
          message: 'Erro ao processar consulta. Usando resposta padrão.',
          suggestions: ['Reformular pergunta', 'Tentar novamente', 'Usar termos mais específicos']
        }
      };
    }
  },

  /**
   * Normaliza consulta do usuário
   */
  _normalizeQuery: function(query) {
    return query.toLowerCase()
      .replace(/[áàâãä]/g, 'a')
      .replace(/[éèêë]/g, 'e')
      .replace(/[íìîï]/g, 'i')
      .replace(/[óòôõö]/g, 'o')
      .replace(/[úùûü]/g, 'u')
      .replace(/[ç]/g, 'c')
      .trim();
  },

  /**
   * Identifica categoria da consulta
   */
  _identifyQueryCategory: function(normalizedQuery) {
    for (const [category, keywords] of Object.entries(this.QUERY_CATEGORIES)) {
      if (keywords.some(keyword => normalizedQuery.includes(keyword))) {
        return category;
      }
    }
    return 'GENERAL';
  },

  /**
   * Coleta dados do sistema baseado na categoria
   */
  _collectSystemData: function(category) {
    const data = {};
    
    try {
      // Usa DataService se disponível
      if (typeof DataService !== 'undefined') {
        switch (category) {
          case 'STUDENTS':
            data.alunos = DataService.getByEntity ? DataService.getByEntity('Alunos') : [];
            data.frequencia = DataService.getByEntity ? DataService.getByEntity('Frequencia') : [];
            break;
            
          case 'ROUTES':
            data.rotas = DataService.getByEntity ? DataService.getByEntity('Rotas') : [];
            data.alunos = DataService.getByEntity ? DataService.getByEntity('Alunos') : [];
            break;
            
          case 'MONITORS':
            data.monitores = DataService.getByEntity ? DataService.getByEntity('Monitores') : [];
            data.rotas = DataService.getByEntity ? DataService.getByEntity('Rotas') : [];
            break;
            
          case 'BUSES':
            data.onibus = DataService.getByEntity ? DataService.getByEntity('Onibus') : [];
            data.rotas = DataService.getByEntity ? DataService.getByEntity('Rotas') : [];
            break;
            
          case 'ATTENDANCE':
            data.frequencia = DataService.getByEntity ? DataService.getByEntity('Frequencia') : [];
            data.alunos = DataService.getByEntity ? DataService.getByEntity('Alunos') : [];
            break;
            
          default:
            // Dados gerais do sistema
            data.alunos = DataService.getByEntity ? DataService.getByEntity('Alunos') : [];
            data.rotas = DataService.getByEntity ? DataService.getByEntity('Rotas') : [];
            data.monitores = DataService.getByEntity ? DataService.getByEntity('Monitores') : [];
            data.frequencia = DataService.getByEntity ? DataService.getByEntity('Frequencia') : [];
        }
      }
      
      return data;
      
    } catch (error) {
      console.log('Erro ao coletar dados do sistema:', error);
      return {};
    }
  },

  /**
   * Gera resposta baseada na categoria e dados
   */
  _generateResponse: function(query, category, systemData, context) {
    const analysisResult = this._analyzeData(systemData, category);
    const suggestions = this._generateSuggestions(analysisResult, category);
    
    return this._formatResponse(query, analysisResult, suggestions, category);
  },

  /**
   * Analisa dados do sistema
   */
  _analyzeData: function(systemData, category) {
    const analysis = {
      summary: {},
      insights: [],
      issues: [],
      trends: []
    };

    try {
      switch (category) {
        case 'STUDENTS':
          analysis.summary = this._analyzeStudents(systemData);
          break;
          
        case 'ROUTES':
          analysis.summary = this._analyzeRoutes(systemData);
          break;
          
        case 'MONITORS':
          analysis.summary = this._analyzeMonitors(systemData);
          break;
          
        case 'BUSES':
          analysis.summary = this._analyzeBuses(systemData);
          break;
          
        case 'ATTENDANCE':
          analysis.summary = this._analyzeAttendance(systemData);
          break;
          
        default:
          analysis.summary = this._analyzeGeneral(systemData);
      }
      
    } catch (error) {
      console.log('Erro na análise de dados:', error);
      analysis.summary = { error: 'Dados indisponíveis no momento' };
    }

    return analysis;
  },

  /**
   * Análise específica de alunos
   */
  _analyzeStudents: function(data) {
    const alunos = data.alunos || [];
    const frequencia = data.frequencia || [];
    
    const totalAlunos = alunos.length;
    const alunosAtivos = alunos.filter(a => a.Status === 'MATRICULADO' || a.Status === 'ATIVO').length;
    const alunosComAcompanhante = alunos.filter(a => a.Necessita_Acompanhante === 'SIM' || a.Possui_Acompanhante === 'SIM').length;
    
    // Análise de frequência recente
    const hoje = new Date();
    const seteDiasAtras = new Date(hoje.getTime() - 7 * 24 * 60 * 60 * 1000);
    const frequenciaRecente = frequencia.filter(f => {
      const dataFreq = new Date(f.Data_Frequencia || f.Data);
      return dataFreq >= seteDiasAtras;
    });

    return {
      totalAlunos,
      alunosAtivos,
      alunosComAcompanhante,
      frequenciaRecente: frequenciaRecente.length,
      percentualAtivos: totalAlunos > 0 ? ((alunosAtivos / totalAlunos) * 100).toFixed(1) : 0
    };
  },

  /**
   * Análise específica de rotas
   */
  _analyzeRoutes: function(data) {
    const rotas = data.rotas || [];
    const alunos = data.alunos || [];
    
    const totalRotas = rotas.length;
    const rotasAtivas = rotas.filter(r => r.Status === 'ATIVA' || r.Status === 'ATIVO').length;
    
    // Análise de capacidade
    let capacidadeTotal = 0;
    let ocupacaoTotal = 0;
    
    rotas.forEach(rota => {
      const capacidade = parseInt(rota.Capacidade_Maxima) || 0;
      const alunosRota = alunos.filter(a => a.Rota_Atribuida === rota.ID_Rota || a.ID_Rota === rota.ID_Rota).length;
      
      capacidadeTotal += capacidade;
      ocupacaoTotal += alunosRota;
    });

    return {
      totalRotas,
      rotasAtivas,
      capacidadeTotal,
      ocupacaoTotal,
      percentualOcupacao: capacidadeTotal > 0 ? ((ocupacaoTotal / capacidadeTotal) * 100).toFixed(1) : 0
    };
  },

  /**
   * Análise específica de monitores
   */
  _analyzeMonitors: function(data) {
    const monitores = data.monitores || [];
    const rotas = data.rotas || [];
    
    const totalMonitores = monitores.length;
    const monitoresAtivos = monitores.filter(m => m.Status === 'ATIVO').length;
    const monitoresComRota = monitores.filter(m => m.Rota_Atribuida || m.ID_Rota_Atribuida).length;

    return {
      totalMonitores,
      monitoresAtivos,
      monitoresComRota,
      monitoresSemRota: monitoresAtivos - monitoresComRota,
      percentualAlocacao: monitoresAtivos > 0 ? ((monitoresComRota / monitoresAtivos) * 100).toFixed(1) : 0
    };
  },

  /**
   * Análise específica de ônibus
   */
  _analyzeBuses: function(data) {
    const onibus = data.onibus || [];
    const rotas = data.rotas || [];
    
    const totalOnibus = onibus.length;
    const onibusAtivos = onibus.filter(o => o.Status === 'ATIVO' || o.Status_Veiculo === 'ATIVO').length;
    const onibusManutencao = onibus.filter(o => o.Status === 'MANUTENCAO' || o.Status_Veiculo === 'MANUTENCAO').length;

    return {
      totalOnibus,
      onibusAtivos,
      onibusManutencao,
      onibusDisponiveis: onibusAtivos,
      percentualDisponibilidade: totalOnibus > 0 ? ((onibusAtivos / totalOnibus) * 100).toFixed(1) : 0
    };
  },

  /**
   * Análise específica de frequência
   */
  _analyzeAttendance: function(data) {
    const frequencia = data.frequencia || [];
    const alunos = data.alunos || [];
    
    // Análise dos últimos 7 dias
    const hoje = new Date();
    const seteDiasAtras = new Date(hoje.getTime() - 7 * 24 * 60 * 60 * 1000);
    const frequenciaRecente = frequencia.filter(f => {
      const dataFreq = new Date(f.Data_Frequencia || f.Data);
      return dataFreq >= seteDiasAtras;
    });

    let totalPresencas = 0;
    let totalAusencias = 0;
    
    frequenciaRecente.forEach(f => {
      totalPresencas += parseInt(f.Qtd_Presentes) || 0;
      totalAusencias += parseInt(f.Qtd_Ausentes) || 0;
    });

    const totalRegistros = totalPresencas + totalAusencias;
    const percentualPresenca = totalRegistros > 0 ? ((totalPresencas / totalRegistros) * 100).toFixed(1) : 0;

    return {
      registrosRecentes: frequenciaRecente.length,
      totalPresencas,
      totalAusencias,
      percentualPresenca,
      mediaPresencasDiaria: frequenciaRecente.length > 0 ? (totalPresencas / 7).toFixed(1) : 0
    };
  },

  /**
   * Análise geral do sistema
   */
  _analyzeGeneral: function(data) {
    const alunos = data.alunos || [];
    const rotas = data.rotas || [];
    const monitores = data.monitores || [];
    const frequencia = data.frequencia || [];

    return {
      totalAlunos: alunos.length,
      totalRotas: rotas.length,
      totalMonitores: monitores.length,
      registrosFrequencia: frequencia.length,
      statusSistema: 'Operacional'
    };
  },

  /**
   * Gera sugestões baseadas na análise
   */
  _generateSuggestions: function(analysis, category) {
    const suggestions = [];
    const summary = analysis.summary;

    try {
      switch (category) {
        case 'STUDENTS':
          if (summary.percentualAtivos < 90) {
            suggestions.push({
              priority: 'ALTA',
              action: 'Revisar status dos alunos inativos',
              description: `${100 - summary.percentualAtivos}% dos alunos estão inativos. Verifique se há necessidade de reativação.`
            });
          }
          if (summary.alunosComAcompanhante > 0) {
            suggestions.push({
              priority: 'MÉDIA',
              action: 'Verificar capacidade das rotas',
              description: `${summary.alunosComAcompanhante} alunos necessitam acompanhante (ocupam 2 vagas cada).`
            });
          }
          break;

        case 'ROUTES':
          if (summary.percentualOcupacao > 85) {
            suggestions.push({
              priority: 'ALTA',
              action: 'Analisar sobrecarga das rotas',
              description: `Ocupação de ${summary.percentualOcupacao}% indica possível sobrecarga. Considere redistribuir alunos.`
            });
          }
          if (summary.percentualOcupacao < 60) {
            suggestions.push({
              priority: 'MÉDIA',
              action: 'Otimizar utilização das rotas',
              description: `Ocupação de ${summary.percentualOcupacao}% indica subutilização. Considere consolidar rotas.`
            });
          }
          break;

        case 'MONITORS':
          if (summary.monitoresSemRota > 0) {
            suggestions.push({
              priority: 'MÉDIA',
              action: 'Alocar monitores disponíveis',
              description: `${summary.monitoresSemRota} monitores ativos sem rota atribuída.`
            });
          }
          break;

        case 'ATTENDANCE':
          if (summary.percentualPresenca < 80) {
            suggestions.push({
              priority: 'ALTA',
              action: 'Investigar baixa frequência',
              description: `Frequência de ${summary.percentualPresenca}% está abaixo do esperado. Verifique causas das ausências.`
            });
          }
          break;
      }

      // Sugestões gerais sempre aplicáveis
      if (suggestions.length === 0) {
        suggestions.push({
          priority: 'BAIXA',
          action: 'Sistema funcionando adequadamente',
          description: 'Continue monitorando os indicadores regularmente.'
        });
      }

    } catch (error) {
      console.log('Erro ao gerar sugestões:', error);
      suggestions.push({
        priority: 'BAIXA',
        action: 'Verificar dados do sistema',
        description: 'Alguns dados podem estar indisponíveis. Verifique a conectividade.'
      });
    }

    return suggestions;
  },

  /**
   * Formata resposta final
   */
  _formatResponse: function(query, analysis, suggestions, category) {
    const summary = analysis.summary;
    let response = `🤖 **Assistente SIG-TE** - Análise Objetiva\n\n`;

    // Dados relevantes baseados na categoria
    switch (category) {
      case 'STUDENTS':
        response += `📊 **Dados dos Alunos:**\n`;
        response += `• Total: ${summary.totalAlunos} alunos\n`;
        response += `• Ativos: ${summary.alunosAtivos} (${summary.percentualAtivos}%)\n`;
        if (summary.alunosComAcompanhante > 0) {
          response += `• Com acompanhante: ${summary.alunosComAcompanhante}\n`;
        }
        if (summary.frequenciaRecente > 0) {
          response += `• Registros recentes: ${summary.frequenciaRecente}\n`;
        }
        break;

      case 'ROUTES':
        response += `🚌 **Dados das Rotas:**\n`;
        response += `• Total: ${summary.totalRotas} rotas\n`;
        response += `• Ativas: ${summary.rotasAtivas}\n`;
        response += `• Capacidade total: ${summary.capacidadeTotal} vagas\n`;
        response += `• Ocupação atual: ${summary.ocupacaoTotal} (${summary.percentualOcupacao}%)\n`;
        break;

      case 'MONITORS':
        response += `👥 **Dados dos Monitores:**\n`;
        response += `• Total: ${summary.totalMonitores} monitores\n`;
        response += `• Ativos: ${summary.monitoresAtivos}\n`;
        response += `• Com rota: ${summary.monitoresComRota} (${summary.percentualAlocacao}%)\n`;
        if (summary.monitoresSemRota > 0) {
          response += `• Disponíveis: ${summary.monitoresSemRota}\n`;
        }
        break;

      case 'BUSES':
        response += `🚐 **Dados da Frota:**\n`;
        response += `• Total: ${summary.totalOnibus} veículos\n`;
        response += `• Ativos: ${summary.onibusAtivos} (${summary.percentualDisponibilidade}%)\n`;
        if (summary.onibusManutencao > 0) {
          response += `• Em manutenção: ${summary.onibusManutencao}\n`;
        }
        break;

      case 'ATTENDANCE':
        response += `📋 **Dados de Frequência (7 dias):**\n`;
        response += `• Registros: ${summary.registrosRecentes}\n`;
        response += `• Presenças: ${summary.totalPresencas}\n`;
        response += `• Ausências: ${summary.totalAusencias}\n`;
        response += `• Taxa de presença: ${summary.percentualPresenca}%\n`;
        response += `• Média diária: ${summary.mediaPresencasDiaria} presenças\n`;
        break;

      default:
        response += `📈 **Resumo do Sistema:**\n`;
        response += `• Alunos: ${summary.totalAlunos}\n`;
        response += `• Rotas: ${summary.totalRotas}\n`;
        response += `• Monitores: ${summary.totalMonitores}\n`;
        response += `• Status: ${summary.statusSistema}\n`;
    }

    // Sugestões práticas
    if (suggestions.length > 0) {
      response += `\n💡 **Sugestões de Ação:**\n`;
      suggestions.forEach((suggestion, index) => {
        const priorityIcon = suggestion.priority === 'ALTA' ? '🔴' : 
                           suggestion.priority === 'MÉDIA' ? '🟡' : '🟢';
        response += `${priorityIcon} **${suggestion.action}**\n`;
        response += `   ${suggestion.description}\n`;
        if (index < suggestions.length - 1) response += `\n`;
      });
    }

    return response;
  },

  /**
   * Resposta de fallback quando há erro
   */
  _generateFallbackResponse: function(query) {
    return `🤖 **Assistente SIG-TE** - Modo Básico

❗ Não foi possível acessar todos os dados do sistema no momento.

💡 **Comandos disponíveis:**
• "total de alunos" - Estatísticas de alunos
• "status das rotas" - Informações das rotas
• "frequência" - Dados de presença
• "monitores" - Status dos monitores
• "relatório geral" - Resumo do sistema

🔄 Tente reformular sua pergunta ou use um dos comandos acima.`;
  },

  /**
   * Função de teste do sistema
   */
  testIntelligentAssistant: function() {
    console.log('🧪 Testando Sistema de Assistente Inteligente...');
    
    const testQueries = [
      'Quantos alunos temos cadastrados?',
      'Como está a ocupação das rotas?',
      'Qual a frequência dos alunos esta semana?',
      'Temos monitores disponíveis?',
      'Status geral do sistema'
    ];

    const results = [];
    
    testQueries.forEach((query, index) => {
      try {
        const result = this.processUserQuery(query);
        results.push({
          query: query,
          success: result.success,
          category: result.category,
          hasResponse: !!result.response
        });
        
        console.log(`✅ Teste ${index + 1}: ${query} - ${result.success ? 'SUCESSO' : 'FALHA'}`);
        
      } catch (error) {
        results.push({
          query: query,
          success: false,
          error: error.message
        });
        
        console.log(`❌ Teste ${index + 1}: ${query} - ERRO: ${error.message}`);
      }
    });

    const successRate = (results.filter(r => r.success).length / results.length * 100).toFixed(1);
    
    console.log(`\n📊 Resultado dos Testes:`);
    console.log(`• Total de testes: ${results.length}`);
    console.log(`• Sucessos: ${results.filter(r => r.success).length}`);
    console.log(`• Taxa de sucesso: ${successRate}%`);
    console.log(`• Status: ${successRate >= 80 ? '🟢 APROVADO' : '🔴 REQUER ATENÇÃO'}`);

    return {
      success: successRate >= 80,
      successRate: parseFloat(successRate),
      results: results,
      timestamp: new Date().toISOString()
    };
  }
};

/**
 * Função global para processar consultas do usuário
 */
function processIntelligentQuery(userQuery, context = {}) {
  return IntelligentAssistantService.processUserQuery(userQuery, context);
}

/**
 * Função global para testar o sistema
 */
function testIntelligentAssistantSystem() {
  return IntelligentAssistantService.testIntelligentAssistant();
}
