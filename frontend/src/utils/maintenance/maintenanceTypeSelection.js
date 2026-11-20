const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()

export const getMaintenanceTypeSelection = (types, plans, search = '') => {
  const query = normalize(search)
  const configuredNames = new Set(plans.flatMap(plan => [normalize(plan.type), normalize(plan.name)]).filter(Boolean))
  return {
    available: types.filter(type => !configuredNames.has(normalize(type)) && normalize(type).includes(query)),
    configured: plans.filter(plan => normalize(`${plan.name || ''} ${plan.type || ''}`).includes(query)),
  }
}
