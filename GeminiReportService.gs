/**
 * @file GeminiReportService.gs
 * @description Serviço para gerar relatórios analíticos usando a API Gemini.
 */

// =======================================================================
// PRIVATE HELPER FUNCTIONS
// =======================================================================

/**
 * Constrói o prompt para o relatório de diagnóstico.
 * @param {Object} integrityData - Dados de integridade do sistema.
 * @param {Object} attendanceData - Dados de frequência.
 * @returns {string} O prompt formatado para a API Gemini.
 */
function _buildDiagnosticPrompt(codeReviewData, integrityData, attendanceData) {
  return `
    Você é um especialista em análise de dados e arquitetura de sistemas de transporte escolar.
    Sua tarefa é gerar um relatório de diagnóstico conciso e acionável com base nos seguintes dados do sistema SIG-TE.
    O relatório deve ser em português brasileiro, formatado em Markdown, e incluir seções claras com insights e recomendações.

    **Instrução Principal:** Mesmo que os dados quantitativos sejam baixos ou zerados, sua análise deve ser valiosa. 
    Foque em explicar o que cada métrica significa para a saúde e eficiência da operação de transporte escolar e como as funcionalidades do SIG-TE ajudam a gerenciar isso.

    ## Relatório de Diagnóstico e Análise Funcional

    ### 1. Análise Arquitetural e Funcional
    - Forneça uma breve visão geral sobre a arquitetura do SIG-TE, explicando como os módulos de **Integridade de Dados** e **Frequência** são cruciais para a gestão.
    - Descreva o propósito de cada métrica abaixo, explicando o que ela representa para um gestor de transporte.

    ### 2. Análise de Qualidade de Código
    - **Pontuação Média de Qualidade:** ${codeReviewData.overallStats.averageScore}/100
    - **Serviços Aprovados:** ${codeReviewData.overallStats.passedServices}/${codeReviewData.overallStats.totalServices}
    - **Total de Issues Críticas:** ${codeReviewData.overallStats.totalIssues}
    - **Análise:** Comente sobre a saúde geral do código, a importância da manutenção e como a pontuação se reflete na estabilidade do sistema.

    ### 3. Análise de Dados Operacionais

    #### a. Integridade dos Dados (Total de Problemas: ${integrityData.resumo.totalProblemas})
    - **Status Geral:** ${integrityData.resumo.status}
    - **Nível de Criticidade:** ${integrityData.resumo.criticidade}
    - **Métricas de Problemas:**
      - Estrutura: ${integrityData.estrutura.problemas.length}
      - Consistência (Ex: Lotação): ${integrityData.consistencia.problemas.length}
      - Duplicatas: ${integrityData.duplicatas.problemas.length}
      - Referências Quebradas (Ex: Alunos Órfãos): ${integrityData.referencias.problemas.length}

    #### b. Estatísticas de Frequência
    - **Total de Registros:** ${attendanceData.totalRegistros}
    - **Percentual Geral de Presença:** ${attendanceData.percentualPresenca}%
    - **Registros por Período:** Ida (${attendanceData.porPeriodo.ida || 0}), Volta (${attendanceData.porPeriodo.volta || 0})

    ### 3. Diagnóstico e Recomendações

    Com base em toda a análise (funcional e de dados), forneça:
    1.  **Diagnóstico Geral:** Um parágrafo resumindo a saúde do sistema, considerando tanto os dados quanto a importância das funcionalidades.
    2.  **Pontos Críticos:** Se houver problemas, liste os 2-3 mais urgentes. Se não houver, elogie a saúde dos dados e reforce a importância de manter as boas práticas.
    3.  **Recomendações Estratégicas:** Uma lista de ações para corrigir problemas ou, se não houver, para otimizar ainda mais o uso do SIG-TE.
    4.  **Observação Final:** Uma breve nota sobre como a manutenção da qualidade dos dados impacta a segurança e a eficiência.
  `;
}

/**
 * Gera um relatório de diagnóstico local quando a IA não está disponível.
 * @param {Object} integrityData - Dados de integridade do sistema.
 * @param {Object} attendanceData - Dados de frequência.
 * @returns {string} Relatório formatado em Markdown.
 */
function _generateLocalReport(integrityData, attendanceData) {
  const safeIntegrity = integrityData || { resumo: {}, estrutura: { problemas: [] }, consistencia: { problemas: [] }, duplicatas: { problemas: [] }, referencias: { problemas: [] } };
  const safeAttendance = attendanceData || { totalRegistros: 0, percentualPresenca: 0, porPeriodo: { ida: 0, volta: 0 } };

  const timestamp = new Date().toLocaleString('pt-BR');
  const recommendations = _generateRecommendations(safeIntegrity, safeAttendance);
  
  return `# Relatório de Diagnóstico SIG-TE
**Gerado em:** ${timestamp}  
**Tipo:** Análise Local (Fallback)

## 📊 Resumo Executivo

### Status Geral do Sistema
- **Integridade dos Dados:** ${safeIntegrity.resumo.status || 'Não disponível'}
- **Nível de Criticidade:** ${safeIntegrity.resumo.criticidade || 'Não disponível'}
- **Total de Problemas:** ${safeIntegrity.resumo.totalProblemas || 0}

### Estatísticas de Frequência
- **Alunos Ativos:** ${safeAttendance.totalAlunosAtivos || 0}
- **Total de Registros:** ${safeAttendance.totalRegistros || 0}
- **Percentual de Presença:** ${safeAttendance.percentualPresenca || 0}%

## 🔍 Análise Detalhada

### Problemas de Integridade Identificados

**Estrutura de Dados:**
- Problemas encontrados: ${safeIntegrity.estrutura.problemas.length}
${safeIntegrity.estrutura.problemas.length > 0 ? '- ⚠️ Verificar estrutura das planilhas' : '- ✅ Estrutura íntegra'}

**Consistência de Dados:**
- Problemas encontrados: ${safeIntegrity.consistencia.problemas.length}
${safeIntegrity.consistencia.problemas.length > 0 ? '- ⚠️ Verificar capacidade de rotas e dados inconsistentes' : '- ✅ Dados consistentes'}

**Duplicatas:**
- Problemas encontrados: ${safeIntegrity.duplicatas.problemas.length}
${safeIntegrity.duplicatas.problemas.length > 0 ? '- ⚠️ Remover registros duplicados' : '- ✅ Sem duplicatas'}

**Referências:**
- Problemas encontrados: ${safeIntegrity.referencias.problemas.length}
${safeIntegrity.referencias.problemas.length > 0 ? '- ⚠️ Corrigir referências quebradas (alunos órfãos, etc.)' : '- ✅ Referências íntegras'}

### Distribuição de Frequência

**Por Período:**
- Ida: ${attendanceData.porPeriodo?.ida || 0} registros
- Volta: ${attendanceData.porPeriodo?.volta || 0} registros

## 📋 Recomendações

${recommendations}

## 📈 Próximos Passos

1. **Monitoramento Contínuo:** Execute verificações de integridade semanalmente.
2. **Análise de Tendências:** Acompanhe o percentual de presença mensalmente.
3. **Manutenção Preventiva:** Corrija problemas identificados prioritariamente.
4. **Capacitação:** Treine usuários para manter a qualidade dos dados.

---
*Relatório gerado automaticamente pelo SIG-TE - Sistema Integrado de Gestão de Transporte Escolar*
*Análise local gerada sem dependência de IA externa*`;
}

/**
 * Gera recomendações com base nos dados analisados.
 * @param {Object} integrityData - Dados de integridade.
 * @param {Object} attendanceData - Dados de frequência.
 * @returns {string} Recomendações formatadas.
 */
function _generateRecommendations(integrityData, attendanceData) {
  const recommendations = [];
  
  if (integrityData.resumo.totalProblemas === 0) {
    recommendations.push('✅ **Excelente!** Sistema com integridade de dados perfeita. Mantenha as boas práticas.');
  } else if (integrityData.resumo.totalProblemas < 5) {
    recommendations.push('⚠️ **Atenção:** Poucos problemas identificados. Corrija para manter a qualidade.');
  } else {
    recommendations.push('🚨 **Crítico:** Múltiplos problemas de integridade. Priorize correções imediatamente.');
  }
  
  const presencaPercentual = attendanceData.percentualPresenca || 0;
  if (presencaPercentual >= 90) {
    recommendations.push('✅ **Frequência Excelente:** Percentual de presença acima de 90%. Continue o bom trabalho.');
  } else if (presencaPercentual >= 75) {
    recommendations.push('⚠️ **Frequência Adequada:** Percentual entre 75-90%. Monitore tendências.');
  } else if (presencaPercentual > 0) {
    recommendations.push('🚨 **Frequência Baixa:** Percentual abaixo de 75%. Investigue causas e implemente ações.');
  } else {
    recommendations.push('📊 **Dados Insuficientes:** Poucos registros de frequência. Intensifique a coleta de dados.');
  }
  
  if (integrityData.estrutura.problemas.length > 0) recommendations.push('🔧 **Estrutura:** Verifique cabeçalhos e formato das planilhas.');
  if (integrityData.consistencia.problemas.length > 0) recommendations.push('📊 **Consistência:** Revise capacidade de rotas e dados conflitantes.');
  if (integrityData.duplicatas.problemas.length > 0) recommendations.push('🔄 **Duplicatas:** Execute limpeza de registros duplicados.');
  if (integrityData.referencias.problemas.length > 0) recommendations.push('🔗 **Referências:** Corrija alunos sem rota e monitores sem escola.');
  
  return recommendations.join('\n\n');
}

/**
 * Retorna dados padrão de integridade quando o serviço falha.
 */
function _getDefaultIntegrityData() {
  return {
    resumo: { status: 'INDISPONÍVEL', criticidade: 'BAIXA', totalProblemas: 0 },
    estrutura: { problemas: [] },
    consistencia: { problemas: [] },
    duplicatas: { problemas: [] },
    referencias: { problemas: [] }
  };
}

/**
 * Retorna dados padrão de frequência quando o serviço falha.
 */
function _getDefaultAttendanceData() {
  return {
    totalAlunosAtivos: 0,
    totalRegistros: 0,
    percentualPresenca: 0,
    porPeriodo: { ida: 0, volta: 0 }
  };
}

/**
 * Constrói o prompt para o relatório de capacidade.
 */
function _buildCapacityPrompt(routeData, studentData) {
  return `Analise a capacidade das rotas do SIG-TE:

Rotas: ${JSON.stringify(routeData, null, 2)}
Alunos: ${JSON.stringify(studentData, null, 2)}

Gere um relatório em português com análise de ocupação, rotas críticas e recomendações.`;
}

/**
 * Gera um relatório local de capacidade.
 */
function _generateCapacityFallback(routeData, studentData) {
  const timestamp = new Date().toLocaleString('pt-BR');
  return `# Relatório de Capacidade de Rotas
**Gerado em:** ${timestamp}

## Resumo
- **Total de Rotas:** ${Object.keys(routeData.rotasPorEscola || {}).length}
- **Total de Alunos:** ${studentData.totalAlunosAtivos || 0}
- **Distribuição por Escola:** ${Object.keys(studentData.alunosPorEscola || {}).length} escolas

## Análise Local
*Relatório gerado sem IA - dados consolidados localmente*

### Próximos Passos
1. Revisar capacidade máxima das rotas
2. Redistribuir alunos se necessário
3. Monitorar ocupação regularmente`;
}

/**
 * Constrói o prompt para o relatório preditivo.
 */
function _buildPredictivePrompt(attendanceData, routeData, studentData) {
  return `Você é um especialista em análise preditiva para transporte escolar.
    
Analise os dados históricos e gere previsões para o SIG-TE:

**Dados de Frequência:**
${JSON.stringify(attendanceData, null, 2)}

**Dados de Rotas:**
${JSON.stringify(routeData, null, 2)}

**Dados de Alunos:**
${JSON.stringify(studentData, null, 2)}

**Instruções:**
1. Identifique padrões de frequência por período/sazonalidade
2. Preveja demanda futura por rotas
3. Sugira otimizações de capacidade
4. Identifique riscos operacionais
5. Recomende ações preventivas

Gere um relatório em português com análise preditiva, gráficos em texto e recomendações estratégicas.`;
}

/**
 * Gera um relatório preditivo local.
 */
function _generatePredictiveFallback(attendanceData, routeData, studentData) {
  const timestamp = new Date().toLocaleString('pt-BR');
  
  const totalAttendanceRecords = attendanceData ? attendanceData.totalRegistros || 0 : 0;
  const totalRoutes = routeData && routeData.rotasPorEscola ? Object.keys(routeData.rotasPorEscola).length : 0;
  const totalStudents = studentData ? studentData.totalAlunosAtivos || 0 : 0;

  return `# Relatório Preditivo (Fallback)
**Gerado em:** ${timestamp}
**Tipo:** Análise Local

## Resumo dos Dados para Análise
- **Registros de Frequência:** ${totalAttendanceRecords}
- **Total de Rotas Ativas:** ${totalRoutes}
- **Total de Alunos Ativos:** ${totalStudents}

## Análise Preditiva Local
*A análise preditiva completa requer a IA. Este relatório fornece um resumo dos dados disponíveis.*

### Recomendações Gerais
1. **Monitore a Frequência:** Analise os dados de frequência para identificar tendências de ausência.
2. **Otimize Rotas:** Verifique a ocupação das rotas para otimizar a capacidade.
3. **Planejamento Futuro:** Use os dados de alunos e rotas para planejar a demanda futura.`;
}

//==================================================================
// FUNÇÕES PÚBLICAS
//==================================================================

/**
 * Gera um relatório de diagnóstico completo do sistema, incluindo análise de código e dados.
 * @returns {object} Objeto com o resultado da operação e o relatório gerado.
 */
function generateDiagnosticReport(options = {}) {
  try {
        LoggerService.logEvent('GeminiReportService', 'info', 'Iniciando geração de relatório de diagnóstico.', { context: options });

    // 1. Coletar dados de revisão de código
    const codeReviewData = reviewAllServices();
    if (!codeReviewData || !codeReviewData.services) {
      throw new Error('Falha ao obter dados da revisão de código.');
    }

    // 2. Coletar dados de integridade e frequência
    const integrityData = DataService.getSystemIntegrityData ? DataService.getSystemIntegrityData() : _getDefaultIntegrityData();
    const attendanceData = DataService.getRecentAttendanceStats ? DataService.getRecentAttendanceStats() : _getDefaultAttendanceData();

    // 3. Construir o prompt (inclui contexto opcional passado pelo frontend: id_rota, nome_escola, range_datas)
    const basePrompt = _buildDiagnosticPrompt(codeReviewData, integrityData, attendanceData);
    const contextStrParts = [];
    if (options) {
      if (options.id_rota) contextStrParts.push(`rota ${options.id_rota}`);
      if (options.nome_escola) contextStrParts.push(`escola ${options.nome_escola}`);
      if (options.range_datas) contextStrParts.push(`período ${options.range_datas}`);
    }
    const contextPrefix = contextStrParts.length ? `Contexto: ${contextStrParts.join(', ')}\n\n` : '';
    const prompt = contextPrefix + basePrompt;

    // 4. Chamar o Gemini Service
    const geminiResult = GeminiService.generateText(prompt, 0.5, 2000);

    if (!geminiResult.success) {
      throw new Error(`Falha na API Gemini: ${geminiResult.message}`);
    }

        LoggerService.logEvent('GeminiReportService', 'info', 'Relatório de diagnóstico gerado com sucesso via API.');
    return { success: true, report: geminiResult.text, type: 'AI' };

  } catch (error) {
        LoggerService.logEvent('GeminiReportService', 'error', `Erro em generateDiagnosticReport: ${error.message}`, { stack: error.stack });
    
    // Fallback: Gerar relatório simples
    const fallbackReport = _generateLocalReport(integrityData, attendanceData);
    
    return { 
      success: false, 
      report: fallbackReport, 
      type: 'Fallback',
      message: `Falha ao gerar relatório de IA. Usando fallback. Erro: ${error.message}`
    };
  }
}

/**
 * Gera um relatório comparativo de desempenho das escolas
 * @param {Object} options - Opções para personalizar o relatório
 * @returns {Object} Resultado da geração do relatório
 */
function generateSchoolComparisonReport(options = {}) {
  try {
    LoggerService.logEvent('GeminiReportService', 'info', 'Iniciando geração de relatório comparativo de escolas', { context: options });

    // 1. Obter dados de análise das escolas
    const performanceResult = analyzeSchoolPerformance();
    if (!performanceResult.success) {
      throw new Error(`Falha ao obter dados de desempenho: ${performanceResult.message}`);
    }

    const performanceData = performanceResult.data;

    // 2. Construir prompt para IA
    const prompt = _buildSchoolComparisonPrompt(performanceData, options);

    // 3. Tentar gerar relatório com IA
    const geminiResult = GeminiService.generateText(prompt, 0.7, 3000);

    if (geminiResult.success) {
      LoggerService.logEvent('GeminiReportService', 'info', 'Relatório comparativo gerado com sucesso via IA');
      return { 
        success: true, 
        report: geminiResult.text, 
        type: 'AI',
        data: performanceData
      };
    } else {
      throw new Error(`Falha na API Gemini: ${geminiResult.message}`);
    }

  } catch (error) {
    LoggerService.logEvent('GeminiReportService', 'error', `Erro em generateSchoolComparisonReport: ${error.message}`, { stack: error.stack });
    
    // Fallback: Gerar relatório local
    const fallbackReport = _generateSchoolComparisonFallback(performanceResult?.data);
    
    return { 
      success: false, 
      report: fallbackReport, 
      type: 'Fallback',
      message: `Falha ao gerar relatório de IA. Usando fallback. Erro: ${error.message}`,
      data: performanceResult?.data
    };
  }
}

/**
 * Constrói o prompt para relatório comparativo de escolas
 * @private
 */
function _buildSchoolComparisonPrompt(performanceData, options) {
  const { escolas, comparacao, recomendacoes } = performanceData;
  
  const contextPrefix = options.periodo ? `Período de análise: ${options.periodo}\n\n` : '';
  
  return `${contextPrefix}Você é um especialista em gestão de transporte escolar e análise de dados educacionais.

Sua tarefa é gerar um relatório comparativo completo e acionável sobre o desempenho das escolas do sistema SIG-TE.

## DADOS PARA ANÁLISE:

### Escolas Analisadas (${escolas.length} escolas):
${escolas.map(escola => `
**${escola.nome}**
- Diretor: ${escola.diretor}
- Alunos: ${escola.estatisticas.totalAlunos} | Rotas: ${escola.estatisticas.totalRotas}
- Ocupação: ${escola.estatisticas.ocupacao}%
- Frequência: ${escola.frequencia.percentualPresenca}% (${escola.frequencia.status})
- Pontualidade: ${escola.pontualidade.percentualPontualidade}% (${escola.pontualidade.status})
- Capacidade: ${escola.capacidade.utilizacaoCapacidade}% (${escola.capacidade.eficiencia})
- **Score Geral: ${escola.scoreGeral} (${escola.classificacao})**
`).join('\n')}

### Ranking de Desempenho:
${comparacao.ranking.map((escola, index) => 
  `${index + 1}º ${escola.nome} - Score: ${escola.scoreGeral} (${escola.classificacao})`
).join('\n')}

### Estatísticas Gerais:
- Melhor Frequência: ${comparacao.estatisticas.melhorFrequencia.nome}
- Melhor Pontualidade: ${comparacao.estatisticas.melhorPontualidade.nome}
- Melhor Capacidade: ${comparacao.estatisticas.melhorCapacidade.nome}
- Maior Escola: ${comparacao.estatisticas.maiorEscola.nome}
- Média Geral: ${comparacao.estatisticas.mediaGeral}

## INSTRUÇÕES PARA O RELATÓRIO:

Gere um relatório em **português brasileiro**, formatado em **Markdown**, com as seguintes seções:

### 1. 📊 Resumo Executivo
- Visão geral do desempenho das escolas
- Principais destaques e preocupações
- Tendências identificadas

### 2. 🏆 Análise Comparativa Detalhada

#### a) Frequência Escolar
- Compare as taxas de frequência entre escolas
- Identifique padrões e discrepâncias
- Analise tendências (crescente/decrescente/estável)

#### b) Pontualidade do Transporte
- Compare desempenho de pontualidade
- Identifique escolas com melhores práticas
- Analise diferenças entre turnos (manhã/tarde)

#### c) Eficiência de Capacidade
- Compare utilização de recursos de transporte
- Identifique rotas superlotadas ou subutilizadas
- Analise distribuição de alunos

### 3. 🎯 Ranking e Classificações
- Apresente o ranking completo com justificativas
- Destaque escolas de excelência
- Identifique escolas que precisam de atenção

### 4. 💡 Recomendações Específicas por Escola
Para cada escola, forneça:
- Pontos fortes a serem mantidos
- Áreas de melhoria prioritárias
- Ações práticas e específicas
- Metas mensuráveis

### 5. 📈 Plano de Ação Integrado
- Ações sistêmicas para melhoria geral
- Cronograma sugerido
- Indicadores de acompanhamento
- Recursos necessários

### 6. 🔍 Insights e Oportunidades
- Boas práticas identificadas
- Oportunidades de colaboração entre escolas
- Sugestões de otimização do sistema

**IMPORTANTE:**
- Use dados específicos e números concretos
- Seja prático e acionável nas recomendações
- Considere a realidade operacional do transporte escolar
- Inclua emojis para melhor visualização
- Formate tabelas quando apropriado
- Destaque informações críticas em negrito`;
}

/**
 * Gera relatório comparativo local (fallback)
 * @private
 */
function _generateSchoolComparisonFallback(performanceData) {
  const timestamp = new Date().toLocaleString('pt-BR');
  
  if (!performanceData || !performanceData.escolas) {
    return `# Relatório Comparativo de Escolas - SIG-TE
**Gerado em:** ${timestamp}
**Tipo:** Análise Local (Fallback)

## ⚠️ Dados Indisponíveis
Não foi possível obter dados de desempenho das escolas.
Verifique a conectividade e tente novamente.

---
*Relatório gerado automaticamente pelo SIG-TE*`;
  }

  const { escolas, comparacao, recomendacoes } = performanceData;
  
  return `# Relatório Comparativo de Escolas - SIG-TE
**Gerado em:** ${timestamp}
**Tipo:** Análise Local (Fallback)

## 📊 Resumo Executivo

### Visão Geral
- **Total de Escolas Analisadas:** ${escolas.length}
- **Score Médio Geral:** ${comparacao.estatisticas.mediaGeral}
- **Melhor Desempenho:** ${comparacao.ranking[0]?.nome} (${comparacao.ranking[0]?.scoreGeral})
- **Necessita Atenção:** ${comparacao.ranking[comparacao.ranking.length - 1]?.nome}

## 🏆 Ranking de Desempenho

${comparacao.ranking.map((escola, index) => {
  const emoji = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : '📍';
  const statusEmoji = escola.classificacao === 'EXCELENTE' ? '🟢' : 
                     escola.classificacao === 'BOA' ? '🟡' : 
                     escola.classificacao === 'REGULAR' ? '🟠' : '🔴';
  
  return `${emoji} **${index + 1}º ${escola.nome}** ${statusEmoji}
   - Score: ${escola.scoreGeral} (${escola.classificacao})
   - Frequência: ${escola.frequencia.percentualPresenca}%
   - Pontualidade: ${escola.pontualidade.percentualPontualidade}%
   - Capacidade: ${escola.capacidade.utilizacaoCapacidade}%`;
}).join('\n\n')}

## 📈 Análise por Categoria

### 🎓 Frequência Escolar
${_generateCategoryAnalysis(escolas, 'frequencia', 'percentualPresenca', 'Frequência')}

### ⏰ Pontualidade
${_generateCategoryAnalysis(escolas, 'pontualidade', 'percentualPontualidade', 'Pontualidade')}

### 🚌 Eficiência de Capacidade
${_generateCapacityAnalysis(escolas)}

## 💡 Recomendações Prioritárias

${recomendacoes.map(rec => {
  const prioEmoji = rec.recomendacoes.some(r => r.prioridade === 'ALTA') ? '🚨' : 
                   rec.recomendacoes.some(r => r.prioridade === 'MÉDIA') ? '⚠️' : '💡';
  
  return `### ${prioEmoji} ${rec.escola}
**Classificação:** ${rec.classificacao} | **Score:** ${rec.scoreGeral}

${rec.recomendacoes.slice(0, 3).map(recom => 
  `- **${recom.titulo}** (${recom.prioridade})
  ${recom.descricao}
  *Ações:* ${recom.acoes.slice(0, 2).join(', ')}`
).join('\n\n')}`;
}).join('\n\n')}

## 📋 Próximos Passos

### Ações Imediatas (0-30 dias)
1. **Escolas Críticas:** Reunir com diretores das escolas com score < 65
2. **Superlotação:** Resolver rotas com ocupação > 100%
3. **Frequência Baixa:** Implementar ações para escolas com frequência < 75%

### Ações de Médio Prazo (1-3 meses)
1. **Otimização:** Redistribuir rotas subutilizadas
2. **Treinamento:** Capacitar monitores das escolas com baixa pontualidade
3. **Monitoramento:** Implementar acompanhamento semanal

### Ações de Longo Prazo (3-6 meses)
1. **Benchmarking:** Replicar boas práticas das escolas de excelência
2. **Tecnologia:** Implementar sistemas de monitoramento em tempo real
3. **Avaliação:** Revisar e ajustar métricas de desempenho

---
*Relatório gerado automaticamente pelo SIG-TE - Sistema Integrado de Gestão de Transporte Escolar*
*Para análise mais detalhada, utilize o relatório com IA quando disponível*`;
}

/**
 * Gera análise por categoria
 * @private
 */
function _generateCategoryAnalysis(escolas, categoria, metrica, nomeCategoria) {
  const sorted = [...escolas].sort((a, b) => 
    parseFloat(b[categoria][metrica]) - parseFloat(a[categoria][metrica])
  );
  
  const melhor = sorted[0];
  const pior = sorted[sorted.length - 1];
  const media = (sorted.reduce((sum, escola) => sum + parseFloat(escola[categoria][metrica]), 0) / sorted.length).toFixed(1);
  
  return `- **Melhor:** ${melhor.nome} (${melhor[categoria][metrica]}%)
- **Média Geral:** ${media}%
- **Necessita Atenção:** ${pior.nome} (${pior[categoria][metrica]}%)
- **Escolas Acima da Média:** ${sorted.filter(e => parseFloat(e[categoria][metrica]) > parseFloat(media)).length}/${escolas.length}`;
}

/**
 * Gera análise de capacidade
 * @private
 */
function _generateCapacityAnalysis(escolas) {
  const totalSuperlotadas = escolas.reduce((sum, escola) => sum + escola.capacidade.rotasSuperlotadas, 0);
  const totalSubutilizadas = escolas.reduce((sum, escola) => sum + escola.capacidade.rotasSubutilizadas, 0);
  const escolasEficientes = escolas.filter(escola => escola.capacidade.eficiencia === 'EXCELENTE' || escola.capacidade.eficiencia === 'BOA').length;
  
  return `- **Rotas Superlotadas:** ${totalSuperlotadas} (requer ação imediata)
- **Rotas Subutilizadas:** ${totalSubutilizadas} (oportunidade de otimização)
- **Escolas com Boa Eficiência:** ${escolasEficientes}/${escolas.length}
- **Status:** ${totalSuperlotadas > 0 ? '🚨 Crítico' : totalSubutilizadas > 2 ? '⚠️ Atenção' : '✅ Adequado'}`;
}

/**
 * =================================================================
 * ================ RELATÓRIOS DE ROTAS CRÍTICAS ==================
 * =================================================================
 */

/**
 * Gera relatório de rotas críticas com sugestões de alternativas
 * @param {Object} options - Opções do relatório
 * @returns {Object} Relatório de rotas críticas
 */
function generateCriticalRoutesReport(options = {}) {
  try {
    LoggerService.logEvent('INFO', 'GeminiReportService.generateCriticalRoutesReport', 'Iniciando geração de relatório de rotas críticas');

    // Obter análise de rotas críticas
    const criticalAnalysis = CriticalRoutesService.analyzeCriticalRoutes(options);
    
    if (!criticalAnalysis.success) {
      return Utils.handleError('Erro ao analisar rotas críticas', 'generateCriticalRoutesReport');
    }

    const data = criticalAnalysis.data;
    
    // Construir prompt para IA
    const prompt = _buildCriticalRoutesPrompt(data);
    
    // Tentar gerar relatório com IA
    let report = null;
    try {
      const aiResponse = GeminiService.generateText(prompt, {
        temperature: 0.1,
        maxTokens: 8192
      });
      
      if (aiResponse && aiResponse.success) {
        report = aiResponse.text;
        LoggerService.logEvent('INFO', 'GeminiReportService.generateCriticalRoutesReport', 'Relatório gerado com IA');
      }
    } catch (aiError) {
      LoggerService.logEvent('WARN', 'GeminiReportService.generateCriticalRoutesReport', 
        `Falha na IA, usando fallback: ${aiError.message}`);
    }

    // Fallback para relatório local se IA falhar
    if (!report) {
      report = _generateLocalCriticalRoutesReport(data);
      LoggerService.logEvent('INFO', 'GeminiReportService.generateCriticalRoutesReport', 'Relatório gerado localmente');
    }

    const result = {
      type: report.includes('**Análise Inteligente') ? 'AI' : 'Fallback',
      report: report,
      data: data,
      timestamp: new Date(),
      statistics: data.statistics,
      criticalCount: data.criticalRoutes.length,
      alternativesCount: data.alternatives.length
    };

    LoggerService.logEvent('INFO', 'GeminiReportService.generateCriticalRoutesReport', 
      `Relatório concluído: ${data.criticalRoutes.length} rotas críticas, ${data.alternatives.length} alternativas`);

    return Utils.addTimestamp({ success: true, data: result });

  } catch (error) {
    LoggerService.logEvent('ERROR', 'GeminiReportService.generateCriticalRoutesReport', 
      `Erro: ${error.message}`, { stack: error.stack });
    return Utils.handleError(error.message, 'generateCriticalRoutesReport');
  }
}

/**
 * Constrói prompt para análise de rotas críticas com IA
 * @param {Object} data - Dados da análise
 * @returns {string} Prompt formatado
 */
function _buildCriticalRoutesPrompt(data) {
  const { statistics, criticalRoutes, alternatives, recommendations } = data;
  
  return `**Análise Inteligente de Rotas Críticas - SIG-TE**

Você é um especialista em transporte escolar analisando dados do sistema SIG-TE. Gere um relatório detalhado em português brasileiro sobre rotas críticas (>90% capacidade).

**DADOS PARA ANÁLISE:**

**Estatísticas Gerais:**
- Total de rotas: ${statistics.totalRoutes}
- Rotas críticas: ${statistics.criticalRoutes} (${statistics.criticalPercentage}%)
- Rotas em alerta: ${statistics.warningRoutes}
- Rotas subutilizadas: ${statistics.underutilizedRoutes}
- Utilização geral: ${statistics.overallUtilization}%
- Alunos em excesso: ${statistics.excessStudents}
- Vagas disponíveis: ${statistics.availableSeats}
- Score de eficiência: ${statistics.efficiencyScore}%

**Rotas Críticas Identificadas:**
${criticalRoutes.map(route => `
- **${route.routeName}** (${route.school} - ${route.shift})
  - Capacidade: ${route.vehicleCapacity} lugares
  - Ocupação: ${route.totalOccupancy} (${route.utilizationPercentage}%)
  - Excesso: ${route.excessStudents} alunos
  - Criticidade: ${route.criticality}
  - Alunos: ${route.studentsCount} (${route.students.filter(s => s.needsCompanion).length} com acompanhante)
`).join('')}

**Alternativas Sugeridas:**
${alternatives.map(alt => `
**Para ${alt.criticalRoute.routeName}:**
${alt.alternatives.map(suggestion => `
- ${suggestion.type}: ${suggestion.description}
  - Prioridade: ${suggestion.priority}
  - Viabilidade: ${suggestion.feasibility}
  - Benefícios: ${suggestion.benefits ? suggestion.benefits.join(', ') : 'N/A'}
`).join('')}
`).join('')}

**INSTRUÇÕES PARA O RELATÓRIO:**

1. **Resumo Executivo** (2-3 parágrafos)
   - Situação geral das rotas críticas
   - Principais riscos identificados
   - Urgência das ações necessárias

2. **Análise Detalhada por Rota**
   - Para cada rota crítica, explique:
     - Nível de criticidade e riscos
     - Impacto na segurança e qualidade
     - Causas prováveis da sobrecarga

3. **Recomendações Prioritárias**
   - Ações imediatas (próximos 7 dias)
   - Ações de curto prazo (próximas 4 semanas)
   - Ações estratégicas (próximos 3 meses)

4. **Plano de Implementação**
   - Sequência recomendada de ações
   - Recursos necessários
   - Cronograma sugerido

5. **Benefícios Esperados**
   - Melhoria na segurança
   - Otimização de recursos
   - Impacto financeiro

**FORMATO:**
- Use markdown para formatação
- Inclua emojis para destacar prioridades (🚨 crítico, ⚠️ atenção, ✅ adequado)
- Seja específico e acionável
- Foque em soluções práticas e viáveis

Gere o relatório completo agora:`;
}

/**
 * Gera relatório local de rotas críticas (fallback)
 * @param {Object} data - Dados da análise
 * @returns {string} Relatório formatado
 */
function _generateLocalCriticalRoutesReport(data) {
  const { statistics, criticalRoutes, alternatives, recommendations } = data;
  
  let report = `# 🚨 Relatório de Rotas Críticas - SIG-TE

## 📊 Resumo Executivo

O sistema identificou **${statistics.criticalRoutes} rotas críticas** de um total de ${statistics.totalRoutes} rotas analisadas (${statistics.criticalPercentage}%). `;

  if (statistics.criticalRoutes > 0) {
    report += `Esta situação representa um **risco significativo** para a segurança e qualidade do transporte escolar, com ${statistics.excessStudents} alunos em excesso da capacidade dos veículos.

### 🎯 Indicadores Principais
- **Utilização Geral:** ${statistics.overallUtilization}%
- **Score de Eficiência:** ${statistics.efficiencyScore}%
- **Status Geral:** ${statistics.criticalRoutes > 3 ? '🚨 Crítico' : statistics.criticalRoutes > 0 ? '⚠️ Atenção Necessária' : '✅ Adequado'}

## 🚍 Rotas Críticas Identificadas

`;

    criticalRoutes.forEach((route, index) => {
      report += `### ${index + 1}. ${route.routeName}
- **Escola:** ${route.school}
- **Turno:** ${route.shift}
- **Capacidade:** ${route.vehicleCapacity} lugares
- **Ocupação Atual:** ${route.totalOccupancy} alunos (${route.utilizationPercentage}%)
- **Excesso:** ${route.excessStudents} alunos
- **Criticidade:** ${route.criticality === 'CRÍTICA' ? '🚨' : '⚠️'} ${route.criticality}

`;
    });

    report += `## 💡 Alternativas Recomendadas

`;

    alternatives.forEach(alt => {
      report += `### ${alt.criticalRoute.routeName}
`;
      alt.alternatives.slice(0, 3).forEach(suggestion => {
        const priorityIcon = suggestion.priority === 'CRÍTICA' ? '🚨' : 
                           suggestion.priority === 'ALTA' ? '⚠️' : '📋';
        report += `- ${priorityIcon} **${suggestion.type}:** ${suggestion.description}
  - Prioridade: ${suggestion.priority}
  - Viabilidade: ${suggestion.feasibility}
`;
      });
      report += '\n';
    });

    report += `## 🎯 Recomendações Prioritárias

### Ações Imediatas (Próximos 7 dias)
`;
    
    recommendations.filter(r => r.urgency === 'IMEDIATA').forEach(rec => {
      report += `- 🚨 **${rec.title}:** ${rec.description}
`;
    });

    report += `
### Ações de Curto Prazo (Próximas 4 semanas)
`;
    
    recommendations.filter(r => r.urgency === 'CURTO_PRAZO').forEach(rec => {
      report += `- ⚠️ **${rec.title}:** ${rec.description}
`;
    });

    report += `
## 📈 Benefícios Esperados

Com a implementação das recomendações:
- **Segurança:** Eliminação de sobrecarga em ${statistics.criticalRoutes} rotas
- **Eficiência:** Melhoria do score de eficiência para >85%
- **Capacidade:** Redistribuição de ${statistics.excessStudents} alunos
- **Qualidade:** Redução de riscos e melhoria do conforto

## 🕒 Cronograma Sugerido

1. **Semana 1:** Redistribuição emergencial de alunos
2. **Semanas 2-4:** Implementação de alternativas de alta viabilidade
3. **Meses 2-3:** Ações estratégicas e otimizações estruturais

---
*Relatório gerado automaticamente pelo SIG-TE em ${new Date().toLocaleString('pt-BR')}*`;

  } else {
    report += `Todas as rotas estão operando dentro da capacidade adequada.

## ✅ Status Atual
- **${statistics.normalRoutes} rotas normais** (utilização adequada)
- **${statistics.warningRoutes} rotas em alerta** (80-90% capacidade)
- **${statistics.underutilizedRoutes} rotas subutilizadas** (<50% capacidade)

### 🎯 Oportunidades de Otimização
`;
    
    if (statistics.underutilizedRoutes > 0) {
      report += `- Considere redistribuir alunos das ${statistics.underutilizedRoutes} rotas subutilizadas
- Potencial de otimização: ${statistics.availableSeats} vagas disponíveis
`;
    }

    report += `
---
*Sistema operando adequadamente. Próxima revisão recomendada em 30 dias.*`;
  }

  return report;
}

/**
 * Gerar relatório de análise de ausências com IA
 * Adaptado do padrão generateCriticalRoutesReport
 */
function generateAbsenceAnalysisReport(options = {}) {
  try {
    LoggerService.logEvent('INFO', 'GeminiReportService.generateAbsenceAnalysisReport', 'Iniciando geração de relatório de análise de ausências');
    
    const absenceAnalysis = AbsenceAnalysisService.analyzeAbsencePatterns(options);
    if (!absenceAnalysis.success) {
      return Utils.handleError('Erro ao analisar padrões de ausência', 'generateAbsenceAnalysisReport');
    }

    const data = absenceAnalysis.data;
    const prompt = _buildAbsenceAnalysisPrompt(data);
    let report = null;

    try {
      const aiResponse = GeminiService.generateText(prompt, { temperature: 0.1, maxTokens: 8192 });
      if (aiResponse && aiResponse.success) {
        report = aiResponse.text;
        LoggerService.logEvent('INFO', 'GeminiReportService.generateAbsenceAnalysisReport', 'Relatório gerado com IA');
      }
    } catch (aiError) {
      LoggerService.logEvent('WARN', 'GeminiReportService.generateAbsenceAnalysisReport', `Falha na IA, usando fallback: ${aiError.message}`);
    }

    if (!report) {
      report = _generateLocalAbsenceAnalysisReport(data);
      LoggerService.logEvent('INFO', 'GeminiReportService.generateAbsenceAnalysisReport', 'Relatório gerado localmente');
    }

    const result = {
      type: report.includes('**Análise Inteligente') ? 'AI' : 'Fallback',
      report: report,
      data: data,
      timestamp: new Date(),
      statistics: data.statistics,
      dropoutRisksCount: data.dropoutRisks.length,
      highRiskStudents: data.statistics.highRiskStudents,
      averageAbsenceRate: data.statistics.averageAbsenceRate
    };

    LoggerService.logEvent('INFO', 'GeminiReportService.generateAbsenceAnalysisReport', 
      `Relatório concluído: ${data.statistics.highRiskStudents} alunos de alto risco, ${data.dropoutRisks.length} casos críticos`);
    
    return Utils.addTimestamp({ success: true, data: result });

  } catch (error) {
    LoggerService.logEvent('ERROR', 'GeminiReportService.generateAbsenceAnalysisReport', `Erro: ${error.message}`, { stack: error.stack });
    return Utils.handleError(error.message, 'generateAbsenceAnalysisReport');
  }
}

/**
 * Construir prompt para análise de ausências com IA
 */
function _buildAbsenceAnalysisPrompt(data) {
  const stats = data.statistics;
  const dropoutRisks = data.dropoutRisks.slice(0, 10);
  const worstSchools = data.schoolAnalysis.slice(0, 5);

  return `
**Análise Inteligente de Padrões de Ausência - SIG-TE**

Você é um especialista em análise educacional e prevenção de evasão escolar. Analise os dados de ausência do transporte escolar.

**DADOS DA ANÁLISE:**
- Total de alunos: ${stats.totalStudentsAnalyzed}
- Taxa média de ausência: ${stats.averageAbsenceRate.toFixed(1)}%
- Alunos de alto risco: ${stats.highRiskStudents}
- Casos críticos: ${stats.criticalCasesCount}

**Casos Críticos:**
${dropoutRisks.map(risk => `
- ${risk.studentName}: ${risk.absenceRate.toFixed(1)}% ausências, ${risk.consecutiveAbsences} dias consecutivos
`).join('')}

**Escolas Problemáticas:**
${worstSchools.map(school => `
- ${school.school}: ${school.averageAbsenceRate.toFixed(1)}% média, ${school.highRiskStudents} casos de risco
`).join('')}

Gere um relatório executivo em português com:
1. Resumo da situação
2. Casos prioritários
3. Recomendações de intervenção
4. Plano de ação

Use markdown e emojis apropriados.
`;
}

/**
 * Gerar relatório local de análise de ausências
 */
function _generateLocalAbsenceAnalysisReport(data) {
  const stats = data.statistics;
  const timestamp = new Date().toLocaleString('pt-BR');

  return `
# 📊 Relatório de Análise de Ausências - SIG-TE

**Gerado em:** ${timestamp}  
**Período:** ${data.period} dias

## 🎯 Resumo Executivo

Sistema identificou **${stats.highRiskStudents} alunos com alto risco** de evasão (${((stats.highRiskStudents / stats.totalStudentsAnalyzed) * 100).toFixed(1)}% do total).

Taxa média de ausência: **${stats.averageAbsenceRate.toFixed(1)}%**  
Casos críticos: **${stats.criticalCasesCount}**

## ⚠️ Distribuição de Risco

- 🔴 **Alto Risco:** ${stats.highRiskStudents} alunos
- 🟡 **Médio Risco:** ${stats.mediumRiskStudents} alunos  
- 🟢 **Baixo Risco:** ${stats.lowRiskStudents} alunos

## 🚨 Casos Prioritários

${data.dropoutRisks.slice(0, 5).map((risk, index) => `
**${index + 1}. ${risk.studentName}** (${risk.studentId})
- Escola: ${risk.school}
- Ausências: ${risk.absenceRate.toFixed(1)}%
- Dias consecutivos: ${risk.consecutiveAbsences}
- Risco: ${risk.riskLevel}
`).join('')}

## 🏫 Escolas com Maior Risco

${data.schoolAnalysis.slice(0, 3).map((school, index) => `
**${index + 1}. ${school.school}**
- Taxa média: ${school.averageAbsenceRate.toFixed(1)}%
- Alto risco: ${school.highRiskStudents} alunos
`).join('')}

## 📋 Ações Recomendadas

${data.recommendations.map(rec => `
### ${rec.priority === 'CRÍTICA' ? '🚨' : '⚠️'} ${rec.title}
**Ação:** ${rec.action}  
**Impacto:** ${rec.impact}
`).join('')}

---
*Relatório SIG-TE - ${timestamp}*
`;
}

/**
 * Gerar relatório de estratégias de engajamento com IA
 * Adaptado do padrão generateAbsenceAnalysisReport
 */
function generateEngagementStrategiesReport(options = {}) {
  try {
    LoggerService.logEvent('INFO', 'GeminiReportService.generateEngagementStrategiesReport', 'Iniciando geração de relatório de estratégias de engajamento');
    
    const engagementAnalysis = StudentEngagementService.analyzeStudentEngagement(options);
    if (!engagementAnalysis.success) {
      return Utils.handleError('Erro ao analisar engajamento de estudantes', 'generateEngagementStrategiesReport');
    }

    const data = engagementAnalysis.data;
    const prompt = _buildEngagementStrategiesPrompt(data);
    let report = null;

    try {
      const aiResponse = GeminiService.generateText(prompt, { temperature: 0.1, maxTokens: 8192 });
      if (aiResponse && aiResponse.success) {
        report = aiResponse.text;
        LoggerService.logEvent('INFO', 'GeminiReportService.generateEngagementStrategiesReport', 'Relatório gerado com IA');
      }
    } catch (aiError) {
      LoggerService.logEvent('WARN', 'GeminiReportService.generateEngagementStrategiesReport', `Falha na IA, usando fallback: ${aiError.message}`);
    }

    if (!report) {
      report = _generateLocalEngagementStrategiesReport(data);
      LoggerService.logEvent('INFO', 'GeminiReportService.generateEngagementStrategiesReport', 'Relatório gerado localmente');
    }

    const result = {
      type: report.includes('**Análise Inteligente') ? 'AI' : 'Fallback',
      report: report,
      data: data,
      timestamp: new Date(),
      statistics: data.statistics,
      lowAttendanceCount: data.lowAttendanceStudents.length,
      strategiesCount: data.engagementStrategies.length,
      criticalStudents: data.statistics.criticalStudents
    };

    LoggerService.logEvent('INFO', 'GeminiReportService.generateEngagementStrategiesReport', 
      `Relatório concluído: ${data.statistics.lowAttendanceStudents} alunos com baixa frequência, ${data.engagementStrategies.length} estratégias geradas`);
    
    return Utils.addTimestamp({ success: true, data: result });

  } catch (error) {
    LoggerService.logEvent('ERROR', 'GeminiReportService.generateEngagementStrategiesReport', `Erro: ${error.message}`, { stack: error.stack });
    return Utils.handleError(error.message, 'generateEngagementStrategiesReport');
  }
}

/**
 * Construir prompt para estratégias de engajamento com IA
 */
function _buildEngagementStrategiesPrompt(data) {
  const stats = data.statistics;
  const criticalStudents = data.lowAttendanceStudents.filter(s => s.riskLevel === 'CRÍTICO').slice(0, 5);
  const topStrategies = data.engagementStrategies.slice(0, 8);

  return `
**Análise Inteligente de Estratégias de Engajamento - SIG-TE**

Você é um especialista em engajamento estudantil e prevenção de evasão escolar. Analise os dados de frequência e gere estratégias personalizadas de engajamento.

**DADOS DA ANÁLISE:**
- Total de alunos analisados: ${stats.totalStudentsAnalyzed}
- Alunos com baixa frequência (<75%): ${stats.lowAttendanceStudents}
- Casos críticos (<50%): ${stats.criticalStudents}
- Taxa média de frequência: ${stats.averageAttendanceRate.toFixed(1)}%
- Alunos necessitando intervenção: ${stats.studentsNeedingIntervention}

**CASOS CRÍTICOS PRIORITÁRIOS:**
${criticalStudents.map(student => `
- ${student.studentName} (${student.studentId}): ${student.attendanceRate.toFixed(1)}% frequência
  Escola: ${student.school} | Risco: ${student.riskLevel}
  Dias desde última presença: ${student.daysSinceLastAttendance || 'N/A'}
`).join('')}

**ESTRATÉGIAS PROPOSTAS:**
${topStrategies.map(strategy => `
Aluno: ${strategy.studentName} (${strategy.attendanceRate.toFixed(1)}% frequência)
Estratégias:
${strategy.strategies.slice(0, 3).map(s => `  - ${s.title}: ${s.description} (${s.priority})`).join('\n')}
`).join('\n')}

**RECOMENDAÇÕES GERAIS:**
${data.recommendations.map(rec => `
- ${rec.title} (${rec.priority})
  Ação: ${rec.action}
  Prazo: ${rec.timeframe}
`).join('')}

Gere um relatório executivo em português com:
1. Resumo da situação de engajamento
2. Estratégias prioritárias por aluno
3. Plano de ação estruturado
4. Cronograma de implementação
5. Métricas de acompanhamento

Use markdown, emojis apropriados e linguagem motivacional focada em soluções.
`;
}

/**
 * Gerar relatório local de estratégias de engajamento
 */
function _generateLocalEngagementStrategiesReport(data) {
  const stats = data.statistics;
  const timestamp = new Date().toLocaleString('pt-BR');

  return `
# 🎯 Relatório de Estratégias de Engajamento - SIG-TE

**Gerado em:** ${timestamp}  
**Período de Análise:** ${data.period || 30} dias

## 📊 Resumo Executivo

Sistema identificou **${stats.lowAttendanceStudents} alunos com frequência abaixo de 75%** (${((stats.lowAttendanceStudents / stats.totalStudentsAnalyzed) * 100).toFixed(1)}% do total).

**Situação Atual:**
- 🔴 **Casos Críticos (<50%):** ${stats.criticalStudents} alunos
- 🟡 **Baixa Frequência (<75%):** ${stats.lowAttendanceStudents} alunos
- 📈 **Taxa Média Geral:** ${stats.averageAttendanceRate.toFixed(1)}%
- 🎯 **Necessitam Intervenção:** ${stats.studentsNeedingIntervention} alunos

## 🚨 Casos Prioritários

${data.lowAttendanceStudents.slice(0, 5).map((student, index) => `
**${index + 1}. ${student.studentName}** (${student.studentId})
- 📍 Escola: ${student.school}
- 📊 Frequência: ${student.attendanceRate.toFixed(1)}%
- ⚠️ Risco: ${student.riskLevel}
- 📅 Última presença: ${student.daysSinceLastAttendance ? `${student.daysSinceLastAttendance} dias atrás` : 'N/A'}

**Estratégias Recomendadas:**
${data.engagementStrategies.find(s => s.studentId === student.studentId)?.strategies.slice(0, 3).map(strategy => `
  - 🎯 **${strategy.title}** (${strategy.priority})
    ${strategy.description}
    *Prazo: ${strategy.timeframe} | Responsável: ${strategy.responsible}*
`).join('') || '  - Estratégias sendo definidas'}
`).join('')}

## 📋 Plano de Ação Estruturado

### 🚨 Ações Imediatas (24-48h)
${data.recommendations.filter(rec => rec.priority === 'CRÍTICA').map(rec => `
- **${rec.title}**
  - Ação: ${rec.action}
  - Responsável: ${rec.responsible}
  - Impacto: ${rec.impact}
`).join('')}

### ⚠️ Ações de Curto Prazo (1-2 semanas)
${data.recommendations.filter(rec => rec.priority === 'ALTA').map(rec => `
- **${rec.title}**
  - Ação: ${rec.action}
  - Responsável: ${rec.responsible}
  - Impacto: ${rec.impact}
`).join('')}

### 💡 Ações de Médio Prazo (2-4 semanas)
${data.recommendations.filter(rec => rec.priority === 'MÉDIA').map(rec => `
- **${rec.title}**
  - Ação: ${rec.action}
  - Responsável: ${rec.responsible}
  - Impacto: ${rec.impact}
`).join('')}

## 📈 Métricas de Acompanhamento

### Indicadores de Sucesso
- 🎯 **Meta de Frequência:** Elevar para >80% em 30 dias
- 📊 **Redução de Casos Críticos:** -50% em 2 semanas
- 🤝 **Taxa de Contato com Responsáveis:** >90%
- 📞 **Tempo de Resposta:** <24h para casos críticos

### Cronograma de Revisão
- **Diário:** Monitoramento de casos críticos
- **Semanal:** Avaliação de progresso das estratégias
- **Quinzenal:** Revisão e ajuste do plano de ação
- **Mensal:** Relatório completo de resultados

## 🎯 Estratégias de Engajamento por Categoria

### 👥 Contato com Responsáveis
- Ligações telefônicas para casos críticos
- Reuniões presenciais para planejamento
- WhatsApp para comunicação contínua

### 🏠 Visitas Domiciliares
- Casos críticos com >7 dias de ausência
- Verificação de situação socioeconômica
- Apoio psicossocial quando necessário

### 🚌 Otimização de Transporte
- Revisão de rotas e horários
- Pontos de embarque mais próximos
- Comunicação prévia de alterações

### 🏆 Programa de Incentivos
- Reconhecimento por melhoria na frequência
- Certificados de participação
- Atividades especiais para frequentadores

## 💪 Mensagem Motivacional

**Cada aluno importa!** Este plano de engajamento foi desenvolvido para garantir que todos os estudantes tenham a oportunidade de participar plenamente de sua educação. Com ação coordenada e acompanhamento dedicado, podemos transformar os desafios de frequência em histórias de sucesso.

**Próximos Passos:**
1. ✅ Implementar ações imediatas nas próximas 24h
2. 📞 Contatar responsáveis dos casos críticos
3. 📅 Agendar reunião de planejamento da equipe
4. 📊 Configurar sistema de monitoramento diário

---
*Relatório SIG-TE - Sistema de Engajamento Estudantil - ${timestamp}*
`;
}
