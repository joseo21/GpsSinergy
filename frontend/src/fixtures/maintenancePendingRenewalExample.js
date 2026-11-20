export const createPendingRenewalExample = ({ vehicle, today, buildPlan }) => {
  const planId = `demo-pending-renewal-${vehicle.companyId}-${vehicle.id}`
  const orderId = `OT-DEMO-SIN-RENOVAR-${vehicle.id}`
  const previous = new Date(`${today}T12:00:00Z`)
  previous.setUTCDate(previous.getUTCDate() - 365)
  const draft = {
    vehicleId: vehicle.id, name: 'Revision anual (DEMO sin renovar)',
    type: 'Revision anual (DEMO sin renovar)', readingSourceLabel: 'Fecha/Hora',
    lastReading: previous.toISOString().slice(0, 10), intervalValue: '365', alertValue: '30',
    notes: 'Ejemplo local: trabajo realizado, proximo ciclo pendiente de confirmar.',
  }
  const plan = buildPlan(draft, { id: planId })
  const proposedPlan = buildPlan({ ...draft, lastReading: today }, plan)
  return {
    plan,
    order: {
      id: orderId, vehicleId: vehicle.id, companyId: vehicle.companyId,
      maintenancePlanId: planId, job: draft.name, type: draft.type,
      plate: vehicle.plate, readingSourceLabel: 'Fecha/Hora', status: 'finished',
      owner: 'Tecnico DEMO', closedBy: 'Tecnico DEMO', workshop: 'Taller DEMO',
      plannedStartDate: today, startedAt: `${today}T12:00:00Z`, closedAt: `${today}T15:00:00Z`,
      closingReading: vehicle.odometerLabel || 'Sin registro',
      workPerformed: 'Revision anual terminada. No se confirmo el proximo vencimiento.',
      description: 'Datos ficticios para probar el filtro Sin renovar.',
      priority: 'Media', estimatedCost: '$ 0', evidence: [],
    },
    pending: { status: 'pending-renewal', orderId, proposedPlan, lastReading: proposedPlan.lastLabel, completedAt: `${today}T15:00:00Z` },
  }
}
