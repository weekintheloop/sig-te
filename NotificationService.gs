/**
 * @file NotificationService.gs
 * @description Serviço de notificações inteligentes com IA para o SIG-TE
 * Gera alertas automáticos baseados em análise de dados e padrões
 * @version 1.0.0
 */

var NotificationService = (function() {
  var _logger = typeof LoggerService !== 'undefined' ? LoggerService : console;

  /**
   * Configurações do serviço de notificações
   */
  var NOTIFICATION_CONFIG = {
    MAX_NOTIFICATIONS: 50,
    ALERT_THRESHOLDS: {
      FREQUENCY_LOW: 75, // % de frequência baixa
      CAPACITY_HIGH: 90, // % de capacidade alta
      INCIDENTS_HIGH: 5,  // número de incidentes por dia
      DATA_STALE: 24,     // horas sem atualização
    },
    CHECK_INTERVAL: 300000, // 5 minutos
    AI_ANALYSIS_INTERVAL: 1800000, // 30 minutos
    ADMIN_EMAIL: 'sandra.brito@edu.se.df.gov.br', // Email CRE-PP para alertas críticos
    DROPOUT_RISK_THRESHOLD: 30, // % de ausências para risco de evasão
    WARNING_THRESHOLD: 20, // % de ausências para alerta
    CRITICAL_ABSENCE_RATE: 40, // % de ausências críticas
    EXTRACURRICULAR_MIN_DAYS: 15, // Dias mínimos para solicitação extracurricular
  };

  /**
   * Armazenamento de notificações
   */
  var notifications = [];
  var notificationId = 1;

  /**
   * =================================================================
   * ================ SISTEMA DE NOTIFICAÇÕES AUTOMÁTICAS ==========
   * =================================================================
   */

  /**
   * Inicializa o sistema de notificações
   * @returns {Object} Status da inicialização
   */
  function initialize() {
    try {

  /**
   * =================================================================
   * ================ VERIFICAÇÕES CRE-PP PERSONALIZADAS =============
   * =================================================================
   */

  function getAdminEmail() {
    try {
      if (typeof getConfig !== 'undefined') {
        var cfg = getConfig('NOTIFICATIONS.ADMIN_EMAIL', null);
        if (cfg) return cfg;
      }
      return NOTIFICATION_CONFIG.ADMIN_EMAIL;
    } catch (e) {
      return NOTIFICATION_CONFIG.ADMIN_EMAIL;
    }
  }

  function sendAdminEmail(subject, body, recipients) {
    try {
      var to = recipients || getAdminEmail();
      if (typeof MailApp !== 'undefined' && to) {
        MailApp.sendEmail({ to: to, subject: subject, htmlBody: body });
      }
    } catch (e) {
      _logger.logEvent('warn', '[NotificationService] Falha ao enviar e-mail', { error: e.message });
    }
  }

  /**
   * 1. Verificação de Atesto de Frequência Pendente (Portaria Nº 20/2022)
   * Identifica registros de frequência disponibilizados há mais de 24h sem atesto
   */
  function checkPendingAttestations() {
    try {
      if (typeof DataService === 'undefined') return { success: false, error: 'DataService não disponível' };
      
      var sources = ['frequencia', 'frequencias', 'frequencia_mensal', 'frequencias_mensais'];
      var data = null;
      
      for (var i = 0; i < sources.length; i++) {
        try {
          var res = DataService.getByEntity ? DataService.getByEntity(sources[i]) : DataService.getEntityData(sources[i]);
          if (res && res.length > 0) { 
            data = res; 
            break; 
          }
        } catch (e) {
          continue;
        }
      }
      
      if (!data || !data.length) {
        return { success: true, checked: 0, alerts: 0 };
      }

      var now = new Date();
      var alertsGenerated = 0;
      
      data.forEach(function(rec) {
        var disponibilizado = rec.Disponibilizado_Em || rec.Data_Disponibilizacao || rec.Data_Criacao;
        var atestadoDiretor = rec.Atestado_Diretor_Em || rec.Status_Atesto_Diretor;
        var atestadoEmpresa = rec.Atestado_Empresa_Em || rec.Status_Atesto_Empresa;
        
        if (!disponibilizado) return;
        
        var dispDate = new Date(disponibilizado);
        if (isNaN(dispDate.getTime())) return;
        
        var hoursElapsed = (now - dispDate) / (1000 * 60 * 60); // horas
        
        // Verifica se passou de 24h e não foi atestado
        var diretorPendente = !atestadoDiretor || String(atestadoDiretor).toUpperCase().includes('PENDENTE');
        var empresaPendente = !atestadoEmpresa || String(atestadoEmpresa).toUpperCase().includes('PENDENTE');
        
        if (hoursElapsed > 24 && (diretorPendente || empresaPendente)) {
          var escola = rec.Nome_Escola || rec.Escola || 'Escola não informada';
          var itinerario = rec.ID_Rota || rec.Itinerario || rec.Descricao_Itinerario || 'Itinerário não informado';
          var dataRef = rec.Data_Frequencia || rec.Mes_Ano || rec.Periodo || 'Data não informada';
          
          var pendentes = [];
          if (diretorPendente) pendentes.push('Diretor');
          if (empresaPendente) pendentes.push('Empresa');
          
          var message = `ATENÇÃO CRÍTICA: Atesto de frequência pendente há mais de 24 horas para ${escola}, Itinerário ${itinerario}, referente a ${dataRef}. Pendente: ${pendentes.join(' e ')}. Ação imediata necessária conforme Portaria Nº 20/2022.`;
          
          createNotification({
            type: 'CRÍTICO',
            priority: 'ALTA',
            title: 'Atesto de Frequência Pendente',
            message: message,
            category: 'ATESTO_PENDENTE',
            metadata: {
              escola: escola,
              itinerario: itinerario,
              dataRef: dataRef,
              horasAtraso: Math.round(hoursElapsed),
              pendentes: pendentes
            }
          });
          
          // Enviar email crítico
          sendAdminEmail(
            'CRÍTICO: Atesto de Frequência Pendente - ' + escola,
            message,
            getAdminEmail()
          );
          
          alertsGenerated++;
        }
      });
      
      return { success: true, checked: data.length, alerts: alertsGenerated };
      
    } catch (error) {
      if (typeof LoggerService !== 'undefined' && LoggerService.logEvent) {
        LoggerService.logEvent('error', 'NotificationService', 'Erro em checkPendingAttestations: ' + error.message);
      }
      return { success: false, error: error.message };
    }
  }

  /**
   * 2. Verificação de Risco de Evasão baseada em AbsenceAnalysisService
   * Utiliza limiares definidos para identificar alunos em risco
   */
  function checkStudentDropoutRisk() {
    try {
      if (typeof DataService === 'undefined') return { success: false, error: 'DataService não disponível' };
      
      var alunosData = null;
      var frequenciaData = null;
      
      try {
        alunosData = DataService.getByEntity ? DataService.getByEntity('alunos') : [];
        frequenciaData = DataService.getByEntity ? DataService.getByEntity('frequencia') : [];
      } catch (e) {
        return { success: false, error: 'Erro ao acessar dados: ' + e.message };
      }
      
      if (!alunosData || !frequenciaData) {
        return { success: true, checked: 0, alerts: 0 };
      }
      
      var alertsGenerated = 0;
      var now = new Date();
      var thirtyDaysAgo = new Date(now.getTime() - (30 * 24 * 60 * 60 * 1000));
      
      // Analisar cada aluno
      alunosData.forEach(function(aluno) {
        if (!aluno.ID_Aluno && !aluno.RA) return;
        
        var alunoId = aluno.ID_Aluno || aluno.RA;
        var nomeAluno = aluno.Nome_Completo || aluno.Nome || 'Aluno não identificado';
        var cpfAluno = aluno.CPF || 'CPF não informado';
        var escola = aluno.Nome_Escola || aluno.Escola || 'Escola não informada';
        
        // Calcular ausências dos últimos 30 dias
        var totalDias = 0;
        var diasAusentes = 0;
        
        frequenciaData.forEach(function(freq) {
          var freqAlunoId = freq.ID_Aluno || freq.RA;
          if (freqAlunoId !== alunoId) return;
          
          var dataFreq = new Date(freq.Data_Frequencia || freq.Data);
          if (isNaN(dataFreq.getTime()) || dataFreq < thirtyDaysAgo) return;
          
          totalDias++;
          if (freq.Status_Frequencia === 'AUSENTE' || freq.Presente === false || freq.Presente === 'NAO') {
            diasAusentes++;
          }
        });
        
        if (totalDias === 0) return;
        
        var percentualAusencias = (diasAusentes / totalDias) * 100;
        
        // Verificar limiares
        if (percentualAusencias >= NOTIFICATION_CONFIG.DROPOUT_RISK_THRESHOLD) {
          var message = `ALERTA: Aluno ${nomeAluno} (CPF: ${cpfAluno}) atingiu ${percentualAusencias.toFixed(1)}% de ausências nos últimos 30 dias, indicando risco de evasão escolar.`;
          
          createNotification({
            type: 'CRÍTICO',
            priority: 'ALTA',
            title: 'Risco de Evasão Escolar',
            message: message,
            category: 'RISCO_EVASAO',
            metadata: {
              alunoId: alunoId,
              nomeAluno: nomeAluno,
              cpfAluno: cpfAluno,
              escola: escola,
              percentualAusencias: percentualAusencias,
              diasAusentes: diasAusentes,
              totalDias: totalDias
            }
          });
          
          alertsGenerated++;
        } else if (percentualAusencias >= NOTIFICATION_CONFIG.WARNING_THRESHOLD) {
          var message = `ALERTA: Aluno ${nomeAluno} (CPF: ${cpfAluno}) apresenta ${percentualAusencias.toFixed(1)}% de ausências nos últimos 30 dias. Monitoramento necessário.`;
          
          createNotification({
            type: 'ALERTA',
            priority: 'MÉDIA',
            title: 'Ausências Elevadas',
            message: message,
            category: 'AUSENCIAS_ELEVADAS',
            metadata: {
              alunoId: alunoId,
              nomeAluno: nomeAluno,
              escola: escola,
              percentualAusencias: percentualAusencias
            }
          });
          
          alertsGenerated++;
        }
      });
      
      // Verificar escolas com alta taxa de ausência
      var escolasStats = {};
      frequenciaData.forEach(function(freq) {
        var escola = freq.Nome_Escola || freq.Escola || 'Não informada';
        var dataFreq = new Date(freq.Data_Frequencia || freq.Data);
        if (isNaN(dataFreq.getTime()) || dataFreq < thirtyDaysAgo) return;
        
        if (!escolasStats[escola]) {
          escolasStats[escola] = { total: 0, ausentes: 0 };
        }
        
        escolasStats[escola].total++;
        if (freq.Status_Frequencia === 'AUSENTE' || freq.Presente === false || freq.Presente === 'NAO') {
          escolasStats[escola].ausentes++;
        }
      });
      
      Object.keys(escolasStats).forEach(function(escola) {
        var stats = escolasStats[escola];
        if (stats.total === 0) return;
        
        var percentualAusencias = (stats.ausentes / stats.total) * 100;
        
        if (percentualAusencias >= NOTIFICATION_CONFIG.CRITICAL_ABSENCE_RATE) {
          var message = `ALERTA GERAL: ${escola} apresenta taxa média de ausência de ${percentualAusencias.toFixed(1)}% nos últimos 30 dias. Investigar causas específicas.`;
          
          createNotification({
            type: 'ALERTA',
            priority: 'ALTA',
            title: 'Taxa Crítica de Ausências por Escola',
            message: message,
            category: 'ESCOLA_AUSENCIAS_CRITICAS',
            metadata: {
              escola: escola,
              percentualAusencias: percentualAusencias,
              totalRegistros: stats.total,
              ausencias: stats.ausentes
            }
          });
          
          alertsGenerated++;
        }
      });
      
      return { success: true, checked: alunosData.length, alerts: alertsGenerated };
      
    } catch (error) {
      _logger.logEvent('error', 'NotificationService', 'Erro em checkStudentDropoutRisk: ' + error.message);
      return { success: false, error: error.message };
    }
  }

  /**
   * 3. Verificação de Observações Incomuns em Registros de Frequência
   * Escaneia campos de observações procurando palavras-chave críticas
   */
  function checkUnusualFrequencyObservations() {
    try {
      if (typeof DataService === 'undefined') return { success: false, error: 'DataService não disponível' };
      
      var frequenciaData = null;
      try {
        frequenciaData = DataService.getByEntity ? DataService.getByEntity('frequencia') : [];
      } catch (e) {
        return { success: false, error: 'Erro ao acessar dados de frequência: ' + e.message };
      }
      
      if (!frequenciaData || !frequenciaData.length) {
        return { success: true, checked: 0, alerts: 0 };
      }
      
      var alertsGenerated = 0;
      var keyWords = ['anulado', 'não houve transporte', 'paralisação', 'apenas', 'estudantes', 'interrupção', 'cancelado', 'suspenso'];
      
      frequenciaData.forEach(function(freq) {
        var observacoes = freq.Observacoes || freq.Observacao || freq.Obs || '';
        if (!observacoes || typeof observacoes !== 'string') return;
        
        var observacoesLower = observacoes.toLowerCase();
        var foundKeywords = [];
        
        keyWords.forEach(function(keyword) {
          if (observacoesLower.includes(keyword)) {
            foundKeywords.push(keyword);
          }
        });
        
        if (foundKeywords.length > 0) {
          var escola = freq.Nome_Escola || freq.Escola || 'Escola não informada';
          var itinerario = freq.ID_Rota || freq.Itinerario || freq.Descricao_Itinerario || 'Itinerário não informado';
          var data = freq.Data_Frequencia || freq.Data || 'Data não informada';
          
          var message = `OBSERVAÇÃO REGISTRADA: Verifique o registro de frequência de ${escola}, Itinerário ${itinerario}, em ${data}, com a observação: "${observacoes}". Pode indicar alteração no serviço ou baixa adesão incomum.`;
          
          createNotification({
            type: 'INFORMAÇÃO',
            priority: 'MÉDIA',
            title: 'Observação Incomum em Frequência',
            message: message,
            category: 'OBSERVACAO_INCOMUM',
            metadata: {
              escola: escola,
              itinerario: itinerario,
              data: data,
              observacoes: observacoes,
              palavrasChave: foundKeywords
            }
          });
          
          alertsGenerated++;
        }
      });
      
      return { success: true, checked: frequenciaData.length, alerts: alertsGenerated };
      
    } catch (error) {
      _logger.logEvent('error', 'NotificationService', 'Erro em checkUnusualFrequencyObservations: ' + error.message);
      return { success: false, error: error.message };
    }
  }

  /**
   * 4. Verificação de Solicitações Extracurriculares Fora do Prazo
   * Monitora solicitações enviadas com menos de 15 dias de antecedência
   */
  function checkLateExtracurricularRequests() {
    try {
      if (typeof DataService === 'undefined') return { success: false, error: 'DataService não disponível' };
      
      var extracurricularData = null;
      try {
        var sources = ['atividades_extracurriculares', 'extracurriculares', 'eventos', 'solicitacoes_extracurriculares'];
        for (var i = 0; i < sources.length; i++) {
          try {
            var res = DataService.getByEntity ? DataService.getByEntity(sources[i]) : [];
            if (res && res.length > 0) {
              extracurricularData = res;
              break;
            }
          } catch (e) {
            continue;
          }
        }
      } catch (e) {
        return { success: false, error: 'Erro ao acessar dados extracurriculares: ' + e.message };
      }
      
      if (!extracurricularData || !extracurricularData.length) {
        return { success: true, checked: 0, alerts: 0 };
      }
      
      var alertsGenerated = 0;
      var now = new Date();
      
      extracurricularData.forEach(function(evento) {
        var dataSolicitacao = new Date(evento.Data_Solicitacao || evento.Data_Criacao || evento.Timestamp);
        var dataEvento = new Date(evento.Data_Evento || evento.Data_Atividade || evento.Data);
        
        if (isNaN(dataSolicitacao.getTime()) || isNaN(dataEvento.getTime())) return;
        
        var diasAntecedencia = (dataEvento - dataSolicitacao) / (1000 * 60 * 60 * 24);
        
        if (diasAntecedencia < NOTIFICATION_CONFIG.EXTRACURRICULAR_MIN_DAYS) {
          var nomeEvento = evento.Nome_Evento || evento.Nome_Atividade || evento.Descricao || 'Evento não identificado';
          var escola = evento.Nome_Escola || evento.Escola || 'Escola não informada';
          var dataEventoStr = dataEvento.toLocaleDateString('pt-BR');
          
          var message = `ALERTA: Solicitação de transporte para atividade extracurricular "${nomeEvento}" da ${escola}, em ${dataEventoStr}, foi enviada com apenas ${Math.round(diasAntecedencia)} dias de antecedência (mínimo: 15 dias). Risco de não atendimento.`;
          
          createNotification({
            type: 'ALERTA',
            priority: 'MÉDIA',
            title: 'Solicitação Extracurricular Fora do Prazo',
            message: message,
            category: 'EXTRACURRICULAR_PRAZO',
            metadata: {
              eventoId: evento.ID || evento.ID_Evento,
              nomeEvento: nomeEvento,
              escola: escola,
              dataEvento: dataEventoStr,
              diasAntecedencia: Math.round(diasAntecedencia),
              prazoMinimo: NOTIFICATION_CONFIG.EXTRACURRICULAR_MIN_DAYS
            }
          });
          
          alertsGenerated++;
        }
      });
      
      return { success: true, checked: extracurricularData.length, alerts: alertsGenerated };
      
    } catch (error) {
      _logger.logEvent('error', 'NotificationService', 'Erro em checkLateExtracurricularRequests: ' + error.message);
      return { success: false, error: error.message };
    }
  }

  /**
   * Executa todas as verificações CRE-PP personalizadas
   */
  function runCreppMonitoring() {
    try {
      var results = {
        timestamp: new Date(),
        checks: {
          pendingAttestations: checkPendingAttestations(),
          dropoutRisk: checkStudentDropoutRisk(),
          unusualObservations: checkUnusualFrequencyObservations(),
          lateExtracurricular: checkLateExtracurricularRequests()
        },
        summary: {
          totalChecks: 0,
          totalAlerts: 0,
          success: true
        }
      };
      
      Object.keys(results.checks).forEach(function(key) {
        var check = results.checks[key];
        if (check.success) {
          results.summary.totalChecks += check.checked || 0;
          results.summary.totalAlerts += check.alerts || 0;
        } else {
          results.summary.success = false;
        }
      });
      
      _logger.logEvent('info', 'NotificationService', 
        `Monitoramento CRE-PP concluído: ${results.summary.totalChecks} registros verificados, ${results.summary.totalAlerts} alertas gerados`);
      
      return results;
      
    } catch (error) {
      _logger.logEvent('error', 'NotificationService', 'Erro no monitoramento CRE-PP: ' + error.message);
      return { success: false, error: error.message };
    }
  }

  // 5) Contratos próximos do vencimento / emergencial / indenizatório
  function checkContractStatus() {
    try {
      if (typeof DataService === 'undefined') return;
      var res = (DataService.getEntityData('contratos') || {});
      var rows = res.data || [];
      var now = new Date();
      rows.forEach(function(c){
        var fim = new Date(c.Data_Fim || c.Vigencia_Fim);
        var tipo = (c.Tipo || c.Modalidade || '').toString().toLowerCase();
        var diasRest = isNaN(fim) ? null : Math.ceil((fim - now) / 86400000);
        if ((diasRest !== null && diasRest <= 60) || tipo.includes('emergencial') || tipo.includes('indeniz')) {
          var msg = `ALERTA DE CONTRATO: O Contrato ${c.Numero_Contrato || c.ID_Contrato} para a Região ${c.Regiao || c.Nome_Regiao || 'N/D'} está ${tipo.includes('indeniz') ? 'em modo indenizatório' : (tipo.includes('emergencial') ? 'emergencial' : 'próximo do vencimento')} ${fim && !isNaN(fim) ? ('e vence em ' + fim.toLocaleDateString('pt-BR')) : ''}. Ações de renovação ou nova licitação são urgentes.`;
          createNotification({ category: 'CONTRATO', type: 'ALERTA', message: msg, priority: 'ALTA', metadata: c });
        }
      });
    } catch (error) {
      _logger.logEvent('error', '[NotificationService] checkContractStatus erro', { error: error.message });
    }
  }

  // 6) Questionários de avaliação pendentes (junho/novembro)
  function checkOverdueQuestionnaires() {
    try {
      if (typeof DataService === 'undefined') return;
      var res = (DataService.getEntityData('questionarios_avaliacao') || {});
      var rows = res.data || [];
      if (!rows.length) return;
      var now = new Date();
      var mes = now.getMonth() + 1; // 1-12
      var semestreMes = (mes >= 1 && mes <= 6) ? 6 : 11; // junho ou novembro
      var semestreNome = semestreMes === 6 ? 'Junho' : 'Novembro';
      var ano = now.getFullYear();

      var bySchool = {};
      rows.forEach(function(r){
        var esc = r.Escola || r.Nome_Escola;
        if (!esc) return;
        bySchool[esc] = bySchool[esc] || [];
        bySchool[esc].push(r);
      });

      Object.keys(bySchool).forEach(function(escola){
        var hasThisSemester = bySchool[escola].some(function(r){
          var m = parseInt(r.Mes || r.Semestre_Mes || 0, 10);
          var a = parseInt(r.Ano || r.Ano_Referencia || 0, 10);
          return a === ano && m === semestreMes;
        });
        if (!hasThisSemester) {
          var msg = `ALERTA DE QUALIDADE: O Questionário de Avaliação da ${escola} referente ao semestre ${semestreNome}/${ano} está pendente de entrega. Prazo de preenchimento obrigatório conforme regulamento.`;
          createNotification({ category: 'QUALIDADE', type: 'ALERTA', message: msg, priority: 'MÉDIA', metadata: { escola: escola, semestre: semestreNome, ano: ano } });
        }
      });
    } catch (error) {
      _logger.logEvent('error', '[NotificationService] checkOverdueQuestionnaires erro', { error: error.message });
    }
  }

  // 7) Duplicidade de benefício (Passe Livre + Transporte Locado)
  function checkBenefitDuplicity() {
    try {
      if (typeof DataService === 'undefined') return;
      var res = (DataService.getEntityData('alunos') || {});
      var rows = res.data || [];
      rows.forEach(function(a){
        var passe = (a.Passe_Livre || a.Beneficio_Passe_Livre || '').toString().toUpperCase();
        var locado = (a.Transporte_Locado || a.Usa_Transporte_Locado || '').toString().toUpperCase();
        var dup = (passe === 'SIM' || passe === 'TRUE' || passe === 'X') && (locado === 'SIM' || locado === 'TRUE' || locado === 'X');
        if (dup) {
          var msg = `VIOLAÇÃO DE NORMA: Aluno ${a.Nome_Aluno || a.Nome_Completo || a.ID_Aluno} detectado com benefício de transporte em duplicidade (Passe Livre + Transporte Locado). Ação imediata de exclusão do transporte locado necessária conforme Portaria 192 SEEDF.`;
          createNotification({ category: 'CONFORMIDADE', type: 'CRÍTICO', message: msg, priority: 'ALTA', metadata: a });
        }
      });
    } catch (error) {
      _logger.logEvent('error', '[NotificationService] checkBenefitDuplicity erro', { error: error.message });
    }
  }

  // 8) Autorização de tráfego Detran/DF vencendo/expirada
  function checkVehicleTrafficAuthorization() {
    try {
      if (typeof DataService === 'undefined') return;
      var buses = (DataService.getEntityData('onibus') || {}).data || [];
      var rotas = (DataService.getEntityData('rotas') || {}).data || [];
      var rotaPorOnibus = {};
      rotas.forEach(function(r){ if (r.ID_Onibus) rotaPorOnibus[r.ID_Onibus] = r; });
      var now = new Date();
      buses.forEach(function(b){
        var v = new Date(b.Autorizacao_Trafego_Validade || b.Vistoria_Validade || b.Autorizacao_Validade);
        if (isNaN(v)) return;
        var dias = Math.ceil((v - now) / 86400000);
        if (dias <= 30) {
          var rota = rotaPorOnibus[b.ID_Onibus] || {};
          var it = rota.Descricao_Itinerario || rota.Nome_Rota || rota.ID_Rota || 'N/D';
          var msg = `ALERTA URGENTE: Autorização de tráfego do veículo ${b.Placa || 'N/D'}, itinerário ${it}, vence em ${v.toLocaleDateString('pt-BR')}. Ação imediata necessária para evitar interrupção do serviço e responsabilidade solidária (TCDF).`;
          createNotification({ category: 'FROTA', type: 'ALERTA', message: msg, priority: 'ALTA', metadata: { placa: b.Placa, validade: v } });
        }
      });
    } catch (error) {
      _logger.logEvent('error', '[NotificationService] checkVehicleTrafficAuthorization erro', { error: error.message });
    }
  }

  // 9) Idade máxima da frota > 7 anos
  function checkVehicleAgeCompliance() {
    try {
      if (typeof DataService === 'undefined') return;
      var buses = (DataService.getEntityData('onibus') || {}).data || [];
      var nowY = new Date().getFullYear();
      buses.forEach(function(b){
        var ano = parseInt(b.Ano_Fabricacao || b.Ano || 0, 10);
        if (!ano) return;
        var idade = nowY - ano;
        if (idade > 7) {
          var msg = `NÃO CONFORMIDADE CRÍTICA: O veículo ${b.Placa || 'N/D'}, itinerário ${b.ID_Rota || 'N/D'}, excede a idade máxima de 7 anos. É necessário plano de substituição ou justificativa (TCDF).`;
          createNotification({ category: 'FROTA', type: 'CRÍTICO', message: msg, priority: 'ALTA', metadata: { placa: b.Placa, ano: ano, idade: idade } });
        }
      });
    } catch (error) {
      _logger.logEvent('error', '[NotificationService] checkVehicleAgeCompliance erro', { error: error.message });
    }
  }

  // 10) Regularidade fiscal de fornecedores (certidões)
  function checkSupplierFiscalRegularity() {
    try {
      if (typeof DataService === 'undefined') return;
      var entities = ['fornecedores', 'empresas'];
      var data = null;
      for (var i = 0; i < entities.length; i++) {
        var res = (DataService.getEntityData(entities[i]) || {});
        if (res.data && res.data.length) { data = res.data; break; }
      }
      if (!data) return;
      var now = new Date();
      data.forEach(function(f){
        var v = new Date(f.Certidoes_Validade || f.Validade_Certidoes || f.Validade_Regularidade_Fiscal);
        if (isNaN(v)) return;
        if (v < now) {
          var msg = `BLOQUEIO DE PAGAMENTO: As certidões de regularidade fiscal da empresa ${f.Nome_Empresa || f.Empresa || f.CNPJ} estão vencidas. O pagamento do serviço será retido até a regularização. Ação urgente necessária.`;
          createNotification({ category: 'CONTRATADO', type: 'CRÍTICO', message: msg, priority: 'ALTA', metadata: f });
        }
      });
    } catch (error) {
      _logger.logEvent('error', '[NotificationService] checkSupplierFiscalRegularity erro', { error: error.message });
    }
  }

  // 11) Outras não conformidades contratuais / CTB
  function checkContractualAndCTBCompliance() {
    try {
      if (typeof DataService === 'undefined') return;
      var entities = ['fiscalizacao', 'inspecoes', 'ocorrencias_fiscalizacao'];
      for (var i = 0; i < entities.length; i++) {
        var res = (DataService.getEntityData(entities[i]) || {});
        var rows = res.data || [];
        rows.forEach(function(o){
          if (!o.Irregularidade && !o.Descricao) return;
          var msg = `OCORRÊNCIA DE FISCALIZAÇÃO: O veículo ${o.Placa || 'N/D'}, itinerário ${o.ID_Rota || o.Itinerario || 'N/D'}, apresentou ${o.Irregularidade || o.Descricao}. Proceder com as penalidades previstas.`;
          var tipo = (o.Severidade || '').toString().toUpperCase().includes('CRIT') ? 'CRÍTICO' : 'ALERTA';
          var prio = tipo === 'CRÍTICO' ? 'ALTA' : 'MÉDIA';
          createNotification({ category: 'FISCALIZACAO', type: tipo, message: msg, priority: prio, metadata: o });
        });
      }
    } catch (error) {
      _logger.logEvent('error', '[NotificationService] checkContractualAndCTBCompliance erro', { error: error.message });
    }
  }

  // 12) Prazo de 48h para recebimento definitivo de NF
  function checkInvoiceDefinitiveReceiptDeadline() {
    try {
      if (typeof DataService === 'undefined') return;
      var res = (DataService.getEntityData('faturas') || {});
      var rows = res.data || [];
      var now = new Date();
      rows.forEach(function(nf){
        var receb = new Date(nf.Recebido_Em || nf.Data_Recebimento);
        var definitivo = nf.Recebimento_Definitivo_Em ? new Date(nf.Recebimento_Definitivo_Em) : null;
        if (isNaN(receb)) return;
        var prazoLimite = new Date(receb.getTime() + 48 * 3600000);
        if (!definitivo || definitivo > prazoLimite) {
          var horasRest = Math.ceil((prazoLimite - now) / 3600000);
          if (horasRest <= 12) {
            var msg = `ATENÇÃO: O prazo de 48 horas para o recebimento definitivo da Nota Fiscal ${nf.Numero_Nota || nf.ID_Nota} do Contrato ${nf.Numero_Contrato || nf.ID_Contrato} está ${horasRest < 0 ? 'expirado' : 'expirando'}. Verificação e aceitação formal urgentes.`;
            createNotification({ category: 'PAGAMENTO', type: 'ALERTA', message: msg, priority: 'MÉDIA', metadata: nf });
          }
        }
      });
    } catch (error) {
      _logger.logEvent('error', '[NotificationService] checkInvoiceDefinitiveReceiptDeadline erro', { error: error.message });
    }
  }

  // 13) Documentação crítica para assinatura de contrato
  function checkContractDocumentationForSigning() {
    try {
      if (typeof DataService === 'undefined') return;
      var res = (DataService.getEntityData('contratos_documentos') || {});
      var rows = res.data || [];
      rows.forEach(function(d){
        if (String(d.Status || d.Entregue).toUpperCase().includes('PEND') || d.Obrigatorio === 'SIM') {
          var msg = `ALERTA DE CONTRATAÇÃO: Documentos obrigatórios para o Contrato ${d.Numero_Contrato || d.ID_Contrato} estão pendentes de entrega. Ações urgentes são necessárias para dar celeridade aos trâmites.`;
          createNotification({ category: 'CONTRATO', type: 'CRÍTICO', message: msg, priority: 'ALTA', metadata: d });
        }
      });
    } catch (error) {
      _logger.logEvent('error', '[NotificationService] checkContractDocumentationForSigning erro', { error: error.message });
    }
  }
      _logger.logEvent('info', '[NotificationService] Inicializando...');

      // A configuração de verificações automáticas agora é gerenciada por Triggers.gs

      // Executar verificação inicial
      performInitialChecks();

      _logger.logEvent('info', '[NotificationService] Inicializado com sucesso');
      return { success: true, message: 'Sistema de notificações ativo' };

    } catch (error) {
      const errorMessage = '[NotificationService] Erro na inicialização';
      _logger.logEvent('error', errorMessage, { error: error.message, stack: error.stack });
      return { success: false, error: error.message };
    }
  }

  /**
   * Executa verificações iniciais do sistema
   */
  function performInitialChecks() {
    try {
      _logger.logEvent('info', '[NotificationService] Executando verificações iniciais...');

      // Verificar integridade básica do sistema
      checkSystemHealth();

      // Verificar dados atualizados
      checkDataFreshness();

      // Executar análise de capacidade
      checkRouteOverload();

      // Verificar incidentes recentes
      checkRecentIncidents();

    } catch (error) {
      _logger.logEvent('error', '[NotificationService] Erro nas verificações iniciais', { error: error.message, stack: error.stack });
      createNotification({ category: 'SYSTEM', type: 'ERRO', message: 'Erro nas verificações iniciais do sistema', priority: 'ALTA' });
    }
  }

  /**
   * Executa verificações regulares automáticas
   */
  function performRegularChecks() {
    try {
      _logger.logEvent('info', '[NotificationService] Executando verificações regulares...');

      // Verificar sobrecarga de rotas
      checkRouteOverload();

      // Verificar dados desatualizados
      checkDataFreshness();

      // Limpar notificações antigas
      cleanupOldNotifications();

      // Verificações CRE-PP
      checkPendingAttestations();
      checkStudentDropoutRisk();
      checkUnusualFrequencyObservations();
      checkContractStatus();
      checkOverdueQuestionnaires();
      checkBenefitDuplicity();
      checkVehicleTrafficAuthorization();
      checkVehicleAgeCompliance();
      checkSupplierFiscalRegularity();
      checkContractualAndCTBCompliance();
      checkInvoiceDefinitiveReceiptDeadline();
      checkContractDocumentationForSigning();

    } catch (error) {
      _logger.logEvent('error', '[NotificationService] Erro nas verificações regulares', { error: error.message, stack: error.stack });
    }
  }

  /**
   * Executa análise com IA para detectar padrões
   */
  function performAIAnalysis() {
    try {
      _logger.logEvent('info', '[NotificationService] Executando análise com IA...');

      if (typeof AIIntegrationService !== 'undefined') {
        // Coletar dados do sistema
        collectSystemDataForAI()
          .then(data => {
            // Detectar anomalias
            return AIIntegrationService.detectAnomalies(data, getBaseline());
          })
          .then(result => {
            if (result.success && result.anomalies && result.anomalies.length > 0) {
              processAIAnomalies(result.anomalies);
            }

            // Gerar insights preditivos
            return AIIntegrationService.generateDemandForecast(data, 7);
          })
          .then(forecast => {
            if (forecast.success) {
              processForecastAlerts(forecast.forecast);
            }
          })
          .catch(error => { // Captura erros de qualquer Promise na cadeia
            _logger.logEvent('warn', '[NotificationService] Erro na análise com IA (Promise chain)', { error: error.message, stack: error.stack });
          });
      } else {
        _logger.logEvent('warn', '[NotificationService] AIIntegrationService não definido. Análise de IA pulada.');
      }

    } catch (error) {
      _logger.logEvent('error', '[NotificationService] Erro na análise com IA (wrapper)', { error: error.message, stack: error.stack });
    }
  }

  /**
   * =================================================================
   * ================ VERIFICAÇÕES ESPECÍFICAS ======================
   * =================================================================
   */

  /**
   * Verifica saúde geral do sistema
   */
  function checkSystemHealth() {
    try {
      var health = {
        dataService: typeof DataService !== 'undefined',
        loggerService: typeof LoggerService !== 'undefined',
        geminiService: typeof GeminiService !== 'undefined',
        aiService: typeof AIIntegrationService !== 'undefined'
      };

      var healthyServices = Object.values(health).filter(Boolean).length;
      var totalServices = Object.keys(health).length;

      if (healthyServices < totalServices) {
        var missingServices = Object.keys(health).filter(function(key) { return !health[key]; });
        createNotification({
          category: 'SYSTEM',
          type: 'ALERTA',
          message: `Serviços indisponíveis: ${missingServices.join(', ')}`,
          priority: 'MEDIA',
          metadata: { services: health }
        });
      }

    } catch (error) {
      _logger.logEvent('error', '[NotificationService] Erro na verificação de saúde do sistema', { error: error.message, stack: error.stack });
    }
  }

  /**
   * Verifica sobrecarga de rotas
   */
  function checkRouteOverload() {
    try {
      if (typeof DataService === 'undefined') {
        _logger.logEvent('warn', '[NotificationService] DataService não definido. Verificação de sobrecarga de rotas pulada.');
        return;
      }

      var routes = (DataService.getEntityData('rotas') || {}).data || [];
      var students = (DataService.getEntityData('alunos') || {}).data || [];
      var vehicles = (DataService.getEntityData('onibus') || {}).data || [];

      routes.forEach(route => {
        var routeStudents = students.filter(student =>
          student.ID_Rota === route.ID_Rota && student.Status === 'ATIVO'
        );

        // Calcular ocupação considerando acompanhantes
        var occupancy = routeStudents.reduce((total, student) => {
          var needsCompanion = student.Necessita_Acompanhante === 'Sim';
          return total + (needsCompanion ? 2 : 1);
        }, 0);

        var vehicle = vehicles.find(v => v.ID_Onibus === route.ID_Onibus);
        var capacity = vehicle ? parseInt(vehicle.Capacidade_Total) || 0 : 0;

        if (capacity > 0) {
          var utilizationRate = (occupancy / capacity) * 100;

          if (utilizationRate > NOTIFICATION_CONFIG.ALERT_THRESHOLDS.CAPACITY_HIGH) {
            createNotification({
              category: 'ROTA',
              type: 'CRITICO',
              message: `Rota ${route.ID_Rota} sobrecarregada: ${utilizationRate.toFixed(1)}%`,
              priority: 'ALTA',
              metadata: {
                routeId: route.ID_Rota,
                school: route.Nome_Escola,
                occupancy: occupancy,
                capacity: capacity,
                utilizationRate: utilizationRate
              }
            });
          }
        }
      });

    } catch (error) {
      _logger.logEvent('error', '[NotificationService] Erro na verificação de sobrecarga', { error: error.message, stack: error.stack });
    }
  }

  /**
   * Verifica incidentes recentes
   */
  function checkRecentIncidents() {
    try {
      if (typeof DataService === 'undefined') {
        _logger.logEvent('warn', '[NotificationService] DataService não definido. Verificação de incidentes pulada.');
        return;
      }

      var incidents = (DataService.getEntityData('incidentes') || {}).data || [];
      var today = new Date();
      var todayStr = today.toISOString().split('T')[0];

      var todayIncidents = incidents.filter(incident =>
        incident.Data_Incidente && String(incident.Data_Incidente).includes(todayStr)
      );

      if (todayIncidents.length >= NOTIFICATION_CONFIG.ALERT_THRESHOLDS.INCIDENTS_HIGH) {
        createNotification({
          category: 'INCIDENTE',
          type: 'ALERTA',
          message: `${todayIncidents.length} incidentes registrados hoje`,
          priority: 'MEDIA',
          metadata: {
            count: todayIncidents.length,
            types: [].concat.apply([], todayIncidents.map(function(i) { return i.Tipo_Incidente; })).filter(function(v, i, a) { return a.indexOf(v) === i; })
          }
        });
      }

    } catch (error) {
      _logger.logEvent('error', '[NotificationService] Erro na verificação de incidentes', { error: error.message, stack: error.stack });
    }
  }

  /**
   * Verifica atualização dos dados
   */
  function checkDataFreshness() {
    try {
      var now = new Date();
      var staleThreshold = NOTIFICATION_CONFIG.ALERT_THRESHOLDS.DATA_STALE * 60 * 60 * 1000;

      // Verificar última atualização de frequência
      if (typeof DataService !== 'undefined') {
        var frequencyData = (DataService.getEntityData('frequencia') || {}).data || [];

        if (frequencyData.length > 0) {
          // Mapeia para timestamps válidos, ignorando ou tratando datas inválidas
          var validTimestamps = frequencyData.map(record => {
            var date = new Date(record.Data_Frequencia || 0);
            return isNaN(date.getTime()) ? 0 : date.getTime();
          }).filter(ts => ts > 0); // Filtra timestamps inválidos (0)

          var lastUpdate = validTimestamps.length > 0 ? new Date(Math.max(...validTimestamps)) : null;

          if (lastUpdate) {
            var timeSinceUpdate = now.getTime() - lastUpdate.getTime();

            if (timeSinceUpdate > staleThreshold) {
              var hoursSince = Math.floor(timeSinceUpdate / (60 * 60 * 1000));
              createNotification({
                category: 'DADOS',
                type: 'ALERTA',
                message: `Dados de frequência desatualizados há ${hoursSince} horas`,
                priority: 'MEDIA',
                metadata: { hoursSinceUpdate: hoursSince, lastUpdate: lastUpdate.toISOString() }
              });
            }
          } else {
            _logger.logEvent('warn', "[NotificationService] Não foi possível determinar a última atualização dos dados de frequência.");
          }
        }
      } else {
        _logger.logEvent('warn', "[NotificationService] DataService não definido. Verificação de atualização de dados pulada.");
      }

    } catch (error) {
      _logger.logEvent('error', '[NotificationService] Erro na verificação de atualização de dados', { error: error.message, stack: error.stack });
    }
  }

  /**
   * =================================================================
   * ================ PROCESSAMENTO DE ALERTAS DA IA ================
   * =================================================================
   */

  /**
   * Processa anomalias detectadas pela IA
   * @param {Array} anomalies - Lista de anomalias
   */
  function processAIAnomalies(anomalies) {
    try {
      anomalies.forEach(anomaly => {
        var severity = getSeverityFromAnomalyType(anomaly.type);
        var priority = getPriorityFromSeverity(severity);

        createNotification({
          category: 'IA_ANOMALIA',
          type: severity,
          message: `Anomalia detectada: ${anomaly.message}`,
          priority: priority,
          metadata: {
            anomalyType: anomaly.type,
            aiGenerated: true,
            timestamp: new Date().toISOString()
          }
        });
      });
    } catch (error) {
      _logger.logEvent('error', '[NotificationService] Erro ao processar anomalias da IA', { error: error.message, stack: error.stack });
    }
  }

  /**
   * Processa alertas de previsão
   * @param {Object} forecast - Dados de previsão
   */
  function processForecastAlerts(forecast) {
    try {
      if (forecast && forecast.prediction && String(forecast.prediction).includes('crítico')) {
        createNotification({
          category: 'IA_PREVISAO',
          type: 'ALERTA',
          message: `Previsão crítica: ${forecast.prediction}`,
          priority: 'ALTA',
          metadata: {
            forecast: forecast,
            confidence: forecast.confidence,
            aiGenerated: true
          }
        });
      }
    } catch (error) {
      _logger.logEvent('error', '[NotificationService] Erro ao processar alertas de previsão', { error: error.message, stack: error.stack });
    }
  }

  /**
   * =================================================================
   * ================ GERENCIAMENTO DE NOTIFICAÇÕES =================
   * =================================================================
   */

  /**
   * Obtém notificações atuais com filtros opcionais
   * @param {Object} [options]
   * @param {string} [options.category] - Filtra por categoria (ex: 'FREQUENCIA')
   * @param {string} [options.type] - Filtra por tipo (ex: 'ALERTA', 'CRÍTICO')
   * @param {number} [options.sinceMinutes] - Filtra por tempo (minutos atrás)
   * @returns {Array} Lista de notificações
   */
  function getNotifications(options) {
    try {
      options = options || {};
      var sinceTs = null;
      if (options.sinceMinutes && !isNaN(options.sinceMinutes)) {
        sinceTs = Date.now() - (Number(options.sinceMinutes) * 60000);
      }

      return notifications.filter(function(n){
        if (options.category && n.category !== options.category) return false;
        if (options.type && n.type !== options.type) return false;
        if (sinceTs && new Date(n.timestamp).getTime() < sinceTs) return false;
        return true;
      });
    } catch (error) {
      _logger.logEvent('error', '[NotificationService] Erro em getNotifications', { error: error.message });
      return [];
    }
  }

  /**
   * Executa apenas o check de risco de evasão e retorna as notificações geradas
   * @returns {Array} Notificações de risco de evasão
   */
  function runDropoutRiskCheck() {
    try {
      // Executa a verificação específica
      checkStudentDropoutRisk();
      // Retorna apenas notificações de frequência relacionadas à evasão
      return notifications.filter(function(n){
        return n.category === 'FREQUENCIA' && /evas[aã]o/i.test(n.message || '');
      });
    } catch (error) {
      _logger.logEvent('error', '[NotificationService] Erro em runDropoutRiskCheck', { error: error.message });
      return [];
    }
  }

  /**
   * Cria uma nova notificação
   * @param {string} category - Categoria da notificação
   * @param {Object} notificationData - Dados da notificação
   * @param {string} notificationData.type - Tipo (INFO, ALERTA, CRITICO, etc.)
   * @param {string} notificationData.message - Mensagem da notificação
   * @param {string} [notificationData.priority='MEDIA'] - Prioridade (BAIXA, MEDIA, ALTA)
   * @param {Object} [notificationData.metadata={}] - Dados adicionais
   * @returns {Object} Notificação criada
   */
  function createNotification(notificationData) {
    try {
      var { category, type, message, priority, metadata } = notificationData;
      var notification = {
        id: notificationId++,
        category: category || 'GERAL',
        type: type || 'INFORMATIVO',
        message: message || 'Mensagem não especificada',
        priority: priority || 'MEDIA',
        metadata: metadata || {},
        timestamp: new Date().toISOString(), // Armazenar como ISO string
        read: false,
        dismissed: false
      };

      // Verificar se não é duplicada
      var isDuplicate = notifications.some(n =>
        n.category === category &&
        n.type === type &&
        n.message === message &&
        (new Date().getTime() - new Date(n.timestamp).getTime()) < 300000 // 5 minutos
      );

      if (!isDuplicate) {
        notifications.unshift(notification);

        // Limitar número de notificações
        if (notifications.length > NOTIFICATION_CONFIG.MAX_NOTIFICATIONS) {
          notifications = notifications.slice(0, NOTIFICATION_CONFIG.MAX_NOTIFICATIONS);
        }

        _logger.logEvent('info', `[NotificationService] Notificação criada: ${message}` , {
          id: notification.id,
          category: category,
          type: type,
          priority: priority,
          metadata: metadata || {}
        });
      } else {
        _logger.logEvent('info', `[NotificationService] Notificação duplicada ignorada: ${message}`);
      }

      return notification;

    } catch (error) {
      _logger.logEvent('error', '[NotificationService] Erro ao criar notificação', { error: error.message, stack: error.stack });
      return null;
    }
  }

  /**
   * Limpa notificações antigas
   */
  function cleanupOldNotifications() {
    try {
      var now = new Date().getTime();
      var cutoff = now - (NOTIFICATION_CONFIG.CHECK_INTERVAL * 2); // Manter pelo menos 2 ciclos

      notifications = notifications.filter(notification =>
        new Date(notification.timestamp).getTime() > cutoff
      );
    } catch (error) {
      _logger.logEvent('error', '[NotificationService] Erro ao limpar notificações antigas', { error: error.message, stack: error.stack });
    }
  }

  /**
   * =================================================================
   * ================ INTEGRAÇÃO COM SERVIÇOS EXTERNOS ===============
   * =================================================================
   */

  /**
   * Serviço de notificações do sistema.
   */

  // Notificação genérica
  function sendNotification(type, priority, message, recipients) {
    notifications.push({
      type,
      priority,
      message,
      recipients,
      sentAt: new Date()
    });
  }

  // Exemplos de integração (stubs)
  function notifyPaymentPending(paymentSummaryId) {
    // TODO: Integrar com FinancialService.gs
  }

  /**
   * =================================================================
   * ================ INTEGRAÇÃO COM MÓDULOS DE PAGAMENTO ===========
   * =================================================================
   */

  /**
   * Notifica gestores sobre sumário de pagamento aguardando conciliação ou atesto.
   */
  function notifyPaymentSummaryPending(paymentSummaryId, contractId, prazoHoras) {
    // TODO: Buscar dados do sumário e contrato
    createNotification({
      category: 'PAGAMENTO',
      type: 'ALERTA',
      message: `Sumário de pagamento do contrato ${contractId} aguardando conciliação/atesto. Prazo de ${prazoHoras} horas.`,
      priority: 'ALTA',
      metadata: { paymentSummaryId, contractId, prazoHoras }
    });
  }

  /**
   * Notifica responsáveis após conclusão de conciliação ou atesto de pagamento.
   */
  function notifyPaymentAttestationCompleted(paymentSummaryId, contractId) {
    createNotification({
      category: 'PAGAMENTO',
      type: 'INFORMATIVO',
      message: `Processo de conciliação/atesto do pagamento do contrato ${contractId} concluído.`,
      priority: 'MEDIA',
      metadata: { paymentSummaryId,
  }

  /**
   * Notifica gestores quando o prazo para recebimento definitivo está próximo do vencimento.
   */
  function notifyPaymentDeadlineWarning(paymentSummaryId, contractId, horasRestantes) {
    createNotification(
      'PAGAMENTO',
      'ATENCAO',
      `Prazo para recebimento definitivo do pagamento do contrato ${contractId} está expirando em ${horasRestantes} horas.`,
      'ALTA',
      { paymentSummaryId, contractId, horasRestantes }
    );
  }

  /**
   * Notifica sobre pendência de atesto de frequência (prazo de 24h).
   */
  function notifyFrequencyAttestationDeadline(reportId, contractId, horasRestantes) {
    createNotification(
      'FREQUENCIA',
      'URGENTE',
      `Atesto de frequência do contrato ${contractId} pendente. Prazo de 24h expira em ${horasRestantes} horas.`,
      'ALTA',
      { reportId, contractId, horasRestantes }
    );
  }

  /**
   * Notifica sobre conclusão do atesto eletrônico de frequência.
   */
  function notifyFrequencyAttestationCompleted(reportId, contractId) {
    createNotification(
      'FREQUENCIA',
      'INFORMATIVO',
      `Atesto eletrônico de frequência do contrato ${contractId} concluído.`,
      'MEDIA',
      { reportId, contractId }
    );
  }

  /**
   * Notifica sobre discrepância relevante em aferição de percurso.
   */
  function notifyAferitionDiscrepancyDetected(aferitionId, contractId, routeId, descricao) {
    createNotification(
      'AFERICAO',
      'ALERTA',
      `Discrepância detectada na aferição de percurso da rota ${routeId} do contrato ${contractId}: ${descricao}`,
      'ALTA',
      { aferitionId, contractId, routeId, descricao }
    );
  }

  return {
    initialize: initialize,
    performInitialChecks: performInitialChecks,
    performRegularChecks: performRegularChecks,
    performAIAnalysis: performAIAnalysis,
    createNotification: createNotification,
    getNotifications: getNotifications,
    runDropoutRiskCheck: runDropoutRiskCheck,
    sendNotification: sendNotification, // Expor função de envio genérico
    notifyPaymentSummaryPending: notifyPaymentSummaryPending,
    notifyPaymentAttestationCompleted: notifyPaymentAttestationCompleted,
    notifyPaymentDeadlineWarning: notifyPaymentDeadlineWarning,
    notifyFrequencyAttestationDeadline: notifyFrequencyAttestationDeadline,
    notifyFrequencyAttestationCompleted: notifyFrequencyAttestationCompleted,
    notifyAferitionDiscrepancyDetected: notifyAferitionDiscrepancyDetected,

    // CRE-PP checks
    checkPendingAttestations: checkPendingAttestations,
    checkStudentDropoutRisk: checkStudentDropoutRisk,
    checkUnusualFrequencyObservations: checkUnusualFrequencyObservations,
    checkLateExtracurricularRequests: checkLateExtracurricularRequests,
    runCreppMonitoring: runCreppMonitoring,
    checkContractStatus: checkContractStatus,
    checkOverdueQuestionnaires: checkOverdueQuestionnaires,
    checkBenefitDuplicity: checkBenefitDuplicity,
    checkVehicleTrafficAuthorization: checkVehicleTrafficAuthorization
  };

})();