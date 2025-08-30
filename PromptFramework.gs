/**
 * @file PromptFramework.gs
 * @description Repositório centralizado para todos os prompts de IA do sistema SIG-TE.
 * @version 1.0.0
 */

const PROMPT_FRAMEWORK = {
  prompts: [
    // === Prompts Operacionais ===
    {
      id: 1,
      title: 'Adicionar Aluno Rapidamente',
      prompt: 'Adicionar aluno: {nome}, escola: {escola}, rota: {rota}.',
      category: 'Alunos',
      type: 'Operacional',
      keywords: ['adicionar', 'aluno', 'novo', 'cadastrar'],
      output: 'json'
    },
    {
      id: 2,
      title: 'Atualizar Status da Rota',
      prompt: 'Atualizar status da rota {id_rota} para {novo_status}.',
      category: 'Rotas',
      type: 'Operacional',
      keywords: ['atualizar', 'status', 'rota'],
      output: 'json'
    },
    {
      id: 3,
      title: 'Registrar Incidente',
      prompt: 'Registrar incidente na rota {id_rota}: {descricao_incidente}.',
      category: 'Incidentes',
      type: 'Operacional',
      keywords: ['incidente', 'registrar', 'problema'],
      output: 'json'
    },

    // === Prompts Analíticos ===
    {
      id: 10,
      title: 'Auditoria de Rota',
      prompt: 'Realize uma auditoria completa da rota {id_rota}, verificando a consistência dos dados dos alunos, capacidade do veículo, e frequência recente. Forneça um resumo com pontos de atenção.',
      category: 'Rotas',
      type: 'Analítico',
      keywords: ['auditoria', 'rota', 'verificar', 'consistência'],
      output: 'markdown'
    },
    {
      id: 11,
      title: 'Análise de Ocupação',
      prompt: 'Analise a ocupação de todas as rotas da escola {nome_escola} nos últimos 30 dias. Identifique rotas com subutilização (<60%) ou sobrecarga (>95%) e sugira otimizações.',
      category: 'Rotas',
      type: 'Analítico',
      keywords: ['ocupação', 'análise', 'rotas', 'escola', 'otimização'],
      output: 'markdown'
    },
    {
      id: 12,
      title: 'Previsão de Demanda para Escola',
      prompt: 'Gere um relatório preditivo de demanda e capacidade para a escola {nome_escola}, considerando dados históricos, novas matrículas e a regra do acompanhante. Forneça recomendações de alocação de recursos.',
      category: 'Escolas',
      type: 'Analítico',
      keywords: ['previsão', 'demanda', 'escola', 'relatório'],
      output: 'markdown'
    },
    {
      id: 13,
      title: 'Causa Raiz de Problemas na Rota',
      prompt: 'Investigar a causa raiz de problemas recorrentes na rota {id_rota}, analisando dados de incidentes, frequência e feedback dos monitores.',
      category: 'Rotas',
      type: 'Analítico',
      keywords: ['causa raiz', 'problemas', 'rota', 'investigar'],
      output: 'markdown'
    },

    // === Prompts de Geração ===
    {
      id: 20,
      title: 'Gerar Comunicado para Pais',
      prompt: 'Escreva um comunicado para os pais dos alunos da rota {id_rota} sobre a seguinte situação: {descricao_situacao}. Use um tom claro e objetivo.',
      category: 'Comunicação',
      type: 'Geração',
      keywords: ['comunicado', 'pais', 'aviso', 'escrever'],
      output: 'text'
    }
  ]
};
