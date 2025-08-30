/**
 * @file ChatbotService.gs
 * @description Serviço de backend para o chatbot, processando consultas sobre os dados da planilha.
 * Observação: Alinhado aos limites do Google Apps Script (GAS).
 * - Tempo máximo de execução: ~6 minutos por função
 * - Evite processar grandes volumes de dados em uma única chamada
 */

if (typeof ChatbotService === 'undefined') {
  var ChatbotService = (function (service) {

    /**
     * @typedef {Object} Tool
     * @property {string} name - O nome da ferramenta.
     * @property {string} description - A descrição do que a ferramenta faz.
     * @property {function(Object): string} execute - A função que executa a lógica da ferramenta.
     * @property {Array<string>} requiredKeywords - Palavras-chave para acionar a ferramenta.
     */

    /**
     * Registro de ferramentas disponíveis para o chatbot.
     * @type {Object.<string, Tool>}
     */
    const tools = {
      getTotalAlunos: {
        name: 'getTotalAlunos',
        description: 'Retorna o número total de alunos cadastrados.',
        requiredKeywords: ['total', 'aluno'],
        execute: function() {
          const alunos = DataService.getByEntity('alunos');
          const alunosAtivos = alunos.filter(a => a.Status_Frequencia === 'ATIVO' || a.Status_Frequencia === 'MATRICULADO');
          return `Atualmente há ${alunosAtivos.length} alunos ativos/matriculados de ${alunos.length} cadastrados.`;
        }
      },
      getRotasDisponiveis: {
        name: 'getRotasDisponiveis',
        description: 'Lista as rotas que possuem vagas disponíveis.',
        requiredKeywords: ['rota', 'vaga'],
        execute: function() {
          const alunos = DataService.getByEntity('alunos');
          const veiculos = DataService.getByEntity('onibus');
          const rotas = DataService.getByEntity('rotas');

          const veiculosMap = veiculos.reduce((acc, v) => {
            acc[v.ID_Onibus] = parseInt(v.Capacidade_Total, 10) || 0;
            return acc;
          }, {});

          // Calcula ocupação por rota considerando acompanhantes (baseado em CreateMissingSheets.gs)
          const alunosPorRota = {};
          alunos.filter(a => a.Status_Frequencia === 'ATIVO' || a.Status_Frequencia === 'MATRICULADO').forEach(aluno => {
            if (!alunosPorRota[aluno.ID_Rota]) alunosPorRota[aluno.ID_Rota] = 0;
            const necessitaAcompanhante = aluno.Necessita_Acompanhante && aluno.Necessita_Acompanhante.toUpperCase() === 'SIM';
            alunosPorRota[aluno.ID_Rota] += necessitaAcompanhante ? 2 : 1;
          });

          const availableRoutes = rotas.filter(r => {
            const capacidade = veiculosMap[r.ID_Onibus] || 0;
            const ocupados = alunosPorRota[r.ID_Rota] || 0;
            return capacidade > ocupados;
          }).map(r => `${r.ID_Rota} (${r.Nome_Escola})`);

          const lista = availableRoutes.length > 0 ? availableRoutes.join(', ') : 'nenhuma rota com vagas no momento';
          return `Rotas com vagas: ${lista}.`;
        }
      },
      getFrequenciaPorPeriodo: {
        name: 'getFrequenciaPorPeriodo',
        description: 'Retorna estatísticas de frequência por período.',
        requiredKeywords: ['frequencia', 'periodo'],
        execute: function() {
          const frequencia = DataService.getByEntity('frequencia');
          const hoje = new Date();
          const umaSemanaAtras = new Date(hoje.getTime() - 7 * 24 * 60 * 60 * 1000);
          
          const frequenciaRecente = frequencia.filter(f => {
            const dataFreq = new Date(f.Data_Frequencia);
            return dataFreq >= umaSemanaAtras;
          });
          
          const presentes = frequenciaRecente.filter(f => f.Status_Frequencia === 'PRESENTE').length;
          const ausentes = frequenciaRecente.filter(f => f.Status_Frequencia === 'AUSENTE').length;
          const total = frequenciaRecente.length;
          
          const percentualPresenca = total > 0 ? ((presentes / total) * 100).toFixed(1) : 0;
          
          return `Últimos 7 dias: ${total} registros, ${presentes} presenças (${percentualPresenca}%), ${ausentes} ausências.`;
        }
      },
      getIncidentesPorTipo: {
        name: 'getIncidentesPorTipo',
        description: 'Retorna estatísticas de incidentes por tipo.',
        requiredKeywords: ['incidente', 'tipo'],
        execute: function() {
          const incidentes = DataService.getByEntity('incidentes');
          const tiposCount = {};
          
          incidentes.forEach(inc => {
            const tipo = inc.Tipo_Incidente || 'Não especificado';
            tiposCount[tipo] = (tiposCount[tipo] || 0) + 1;
          });
          
          const resultado = Object.keys(tiposCount)
            .map(tipo => `${tipo}: ${tiposCount[tipo]}`)
            .join(', ');
          
          return `Incidentes por tipo: ${resultado}. Total: ${incidentes.length}.`;
        }
      },
      getEstatisticasGerais: {
        name: 'getEstatisticasGerais',
        description: 'Retorna estatísticas gerais do sistema.',
        requiredKeywords: ['estatistica', 'geral', 'resumo'],
        execute: function() {
          const alunos = DataService.getByEntity('alunos');
          const rotas = DataService.getByEntity('rotas');
          const monitores = DataService.getByEntity('monitores');
          const escolas = DataService.getEscolas();
          const veiculos = DataService.getByEntity('onibus');
          
          return `📊 Estatísticas SIG-TE:\n` +
                 `👥 Alunos: ${alunos.length}\n` +
                 `🚌 Rotas: ${rotas.length}\n` +
                 `👨‍💼 Monitores: ${monitores.length}\n` +
                 `🏫 Escolas: ${escolas.length}\n` +
                 `🚐 Veículos: ${veiculos.length}`;
        }
      },
      gerarRelatorio: {
        name: 'gerarRelatorio',
        description: 'Gera relatórios específicos do sistema.',
        requiredKeywords: ['relatorio', 'gerar'],
        execute: function(params) {
          const tipoRelatorio = params?.tipo || 'DASHBOARD';
          // Corrigido para usar o serviço de relatório correto
          if (typeof GeminiReportService === 'undefined') {
            return 'O serviço de relatórios não está disponível no momento.';
          }
          const reportResult = GeminiReportService.generateReport(tipoRelatorio, params || {});
          return reportResult.success ? reportResult.report : reportResult.message;
        }
      },
      getAlunosPorRota: {
        name: 'getAlunosPorRota',
        description: 'Lista alunos por rota específica.',
        requiredKeywords: ['aluno', 'rota'],
        execute: function(params) {
          const rotaId = params?.rotaId;
          if (!rotaId) {
            return 'Especifique o ID da rota para consultar os alunos.';
          }
          
          const alunos = DataService.getByEntity('alunos');
          const alunosRota = alunos.filter(a => a.ID_Rota === rotaId && (a.Status_Frequencia === 'ATIVO' || a.Status_Frequencia === 'MATRICULADO'));
          
          if (alunosRota.length === 0) {
            return `Nenhum aluno encontrado na rota ${rotaId}.`;
          }
          
          const nomes = alunosRota.slice(0, 10).map(a => a.Nome_Completo || a.Nome_Aluno).join(', ');
          const mais = alunosRota.length > 10 ? ` e mais ${alunosRota.length - 10}` : '';
          
          return `Rota ${rotaId}: ${alunosRota.length} alunos. Exemplos: ${nomes}${mais}.`;
        }
      },
      getCapacidadeRotas: {
        name: 'getCapacidadeRotas',
        description: 'Analisa capacidade e ocupação das rotas.',
        requiredKeywords: ['capacidade', 'ocupacao'],
        execute: function() {
          const rotas = DataService.getByEntity('rotas');
          const alunos = DataService.getByEntity('alunos');
          const veiculos = DataService.getByEntity('onibus');
          
          let capacidadeTotal = 0;
          let ocupacaoTotal = 0;
          let rotasAnalisadas = 0;
          
          rotas.forEach(rota => {
            const veiculo = veiculos.find(v => v.ID_Onibus === rota.ID_Onibus);
            const capacidade = veiculo ? parseInt(veiculo.Capacidade_Total) || 0 : 0;
            
            // Calcula ocupação considerando acompanhantes (baseado em CreateMissingSheets.gs)
            const alunosRota = alunos.filter(a => a.ID_Rota === rota.ID_Rota && (a.Status_Frequencia === 'ATIVO' || a.Status_Frequencia === 'MATRICULADO'));
            const ocupacao = alunosRota.reduce((total, aluno) => {
              const necessitaAcompanhante = aluno.Necessita_Acompanhante && aluno.Necessita_Acompanhante.toUpperCase() === 'SIM';
              return total + (necessitaAcompanhante ? 2 : 1);
            }, 0);
            
            if (capacidade > 0) {
              capacidadeTotal += capacidade;
              ocupacaoTotal += ocupacao;
              rotasAnalisadas++;
            }
          });
          
          const percentualOcupacao = capacidadeTotal > 0 ? ((ocupacaoTotal / capacidadeTotal) * 100).toFixed(1) : 0;
          const vagasDisponiveis = Math.max(0, capacidadeTotal - ocupacaoTotal);
          
          return `📈 Análise de Capacidade:\n` +
                 `🚌 Rotas analisadas: ${rotasAnalisadas}\n` +
                 `👥 Ocupação: ${ocupacaoTotal}/${capacidadeTotal} (${percentualOcupacao}%)\n` +
                 `✅ Vagas disponíveis: ${vagasDisponiveis}`;
        }
      },
      abrirGoogleColab: {
        name: 'abrirGoogleColab',
        description: 'Fornece acesso ao Google Colab para análises avançadas.',
        requiredKeywords: ['colab', 'google colab', 'análise avançada', 'python'],
        execute: function() {
          const colabUrl = 'https://colab.research.google.com/drive/1BN9_ukZIzMBPXOH-LW79ADvSq1irtxH1#scrollTo=i8GZXM89EQX5';
          return `🚀 **Google Colab - Análise Avançada SIG-TE**\n\n` +
                 `🔗 **Link de Acesso:** ${colabUrl}\n\n` +
                 `📊 **Funcionalidades Disponíveis:**\n` +
                 `• Visualizações interativas com Plotly\n` +
                 `• Machine Learning para previsões\n` +
                 `• Análise estatística avançada\n` +
                 `• Relatórios personalizados\n` +
                 `• Integração direta com dados do SIG-TE\n\n` +
                 `💡 **Como usar:**\n` +
                 `1. Clique no link acima\n` +
                 `2. Faça login com sua conta Google\n` +
                 `3. Execute as células do notebook\n` +
                 `4. Explore as análises pré-configuradas\n\n` +
                 `🔧 **Bibliotecas incluídas:** Pandas, NumPy, Matplotlib, Seaborn, Plotly, Scikit-learn`;
        }
      },
      gerarRelatorioAvancado: {
        name: 'gerarRelatorioAvancado',
        description: 'Gera relatórios avançados com análise preditiva.',
        requiredKeywords: ['relatório avançado', 'análise preditiva', 'previsão'],
        execute: function(params) {
          try {
            const tipoAnalise = params?.tipo || 'preditiva';
            
            if (tipoAnalise === 'preditiva') {
              const result = GeminiReportService.generatePredictiveReport();
              return result.success ? result.report : 'Erro ao gerar relatório preditivo.';
            } else if (tipoAnalise === 'colab') {
              const result = GeminiReportService.generateColabReport();
              return result.success ? result.report : 'Erro ao gerar relatório Colab.';
            } else {
              return 'Tipos disponíveis: preditiva, colab. Exemplo: "gerar relatório avançado preditivo"';
            }
          } catch (error) {
            return 'Erro ao processar solicitação de relatório avançado.';
          }
        }
      },
      compararPeriodos: {
        name: 'compararPeriodos',
        description: 'Compara dados entre diferentes períodos.',
        requiredKeywords: ['comparar', 'período', 'evolução'],
        execute: function(params) {
          try {
            const periodo1 = params?.periodo1 || new Date(Date.now() - 60*24*60*60*1000).toISOString().slice(0,7);
            const periodo2 = params?.periodo2 || new Date().toISOString().slice(0,7);
            
            const result = GeminiReportService.generateComparativeReport(periodo1, periodo2);
            return result.success ? result.report : 'Erro ao gerar comparação entre períodos.';
          } catch (error) {
            return 'Erro ao processar comparação. Use formato: "comparar período 2024-01 com 2024-02"';
          }
        }
      },
      analisarTendencias: {
        name: 'analisarTendencias',
        description: 'Analisa tendências e padrões nos dados.',
        requiredKeywords: ['tendência', 'padrão', 'análise temporal'],
        execute: function() {
          const frequencia = DataService.getByEntity('frequencia');
          const alunos = DataService.getByEntity('alunos');
          
          // Análise dos últimos 30 dias
          const hoje = new Date();
          const trintaDiasAtras = new Date(hoje.getTime() - 30 * 24 * 60 * 60 * 1000);
          
          const frequenciaRecente = frequencia.filter(f => {
            const dataFreq = new Date(f.Data_Frequencia);
            return dataFreq >= trintaDiasAtras;
          });
          
          const presencaPorSemana = {};
          frequenciaRecente.forEach(f => {
            const semana = Math.floor((new Date(f.Data_Frequencia) - trintaDiasAtras) / (7 * 24 * 60 * 60 * 1000));
            if (!presencaPorSemana[semana]) presencaPorSemana[semana] = { presentes: 0, total: 0 };
            presencaPorSemana[semana].total++;
            if (f.Status_Frequencia === 'PRESENTE') presencaPorSemana[semana].presentes++;
          });
          
          let tendenciaTexto = '📈 **Análise de Tendências (últimos 30 dias)**\n\n';
          
          Object.keys(presencaPorSemana).forEach(semana => {
            const dados = presencaPorSemana[semana];
            const percentual = ((dados.presentes / dados.total) * 100).toFixed(1);
            tendenciaTexto += `• Semana ${parseInt(semana) + 1}: ${percentual}% presença (${dados.presentes}/${dados.total})\n`;
          });
          
          // Identificar tendência geral
          const semanas = Object.keys(presencaPorSemana).sort();
          if (semanas.length >= 2) {
            const primeira = presencaPorSemana[semanas[0]];
            const ultima = presencaPorSemana[semanas[semanas.length - 1]];
            const percPrimeira = (primeira.presentes / primeira.total) * 100;
            const percUltima = (ultima.presentes / ultima.total) * 100;
            const variacao = percUltima - percPrimeira;
            
            tendenciaTexto += `\n🎯 **Tendência Geral:** ${variacao > 0 ? 'Crescimento' : variacao < 0 ? 'Declínio' : 'Estável'} `;
            tendenciaTexto += `(${variacao > 0 ? '+' : ''}${variacao.toFixed(1)}%)\n`;
          }
          
          return tendenciaTexto;
        }
      },
      obterInsights: {
        name: 'obterInsights',
        description: 'Fornece insights inteligentes sobre os dados.',
        requiredKeywords: ['insight', 'descoberta', 'análise inteligente'],
        execute: function() {
          const alunos = DataService.getByEntity('alunos');
          const rotas = DataService.getByEntity('rotas');
          const frequencia = DataService.getByEntity('frequencia');
          const veiculos = DataService.getByEntity('onibus');
          
          let insights = '🧠 **Insights Inteligentes do SIG-TE**\n\n';
          
          // Insight 1: Distribuição de acompanhantes
          const comAcompanhante = alunos.filter(a => 
            a.Necessita_Acompanhante && a.Necessita_Acompanhante.toUpperCase() === 'SIM'
          ).length;
          const percAcompanhante = ((comAcompanhante / alunos.length) * 100).toFixed(1);
          
          insights += `💡 **Acompanhantes:** ${percAcompanhante}% dos alunos necessitam acompanhante `;
          insights += `(${comAcompanhante}/${alunos.length}), ocupando ${comAcompanhante * 2} assentos extras.\n\n`;
          
          // Insight 2: Eficiência das rotas
          const rotasComDados = rotas.filter(r => r.ID_Onibus);
          const capacidadeTotal = rotasComDados.reduce((total, rota) => {
            const veiculo = veiculos.find(v => v.ID_Onibus === rota.ID_Onibus);
            r
(Content truncated due to size limit. Use page ranges or line ranges to read remaining content)