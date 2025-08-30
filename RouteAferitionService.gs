/**
 * Serviço para registro e gerenciamento das aferições de percurso.
 */

var aferitions = [];

// 11. Agendar aferição
function scheduleAferition(routeId, scheduledDate, responsibleUser, notes) {
  aferitions.push({
    id: aferitions.length + 1,
    routeId,
    scheduledDate,
    responsibleUser,
    notes,
    status: 'Agendada'
  });
}

// 12. Registrar resultado da aferição
function recordAferitionResult(aferitionId, actualDate, actualDistance, observedConditions, resultStatus) {
  var aferition = aferitions.find(a => a.id === aferitionId);
  if (aferition) {
    aferition.actualDate = actualDate;
    aferition.actualDistance = actualDistance;
    aferition.observedConditions = observedConditions;
    aferition.resultStatus = resultStatus;
  }
}
