import { maintenanceDay } from './maintenanceHistoricalReading.js'
import { parseMaintenanceAnalysisDate } from './maintenanceAnalysisData.js'

export const analysisPeriodOptions = [
  ['month', 'Este mes'], ['previous-month', 'Mes anterior'],
  ['3', 'Ultimos 3 meses'], ['6', 'Ultimos 6 meses'], ['12', 'Ultimos 12 meses'],
  ['year', 'Este año'], ['previous-year', 'Año anterior'], ['custom', 'Rango personalizado'],
]

export function resolveAnalysisRange(mode, from, to, now = new Date()) {
  const today = parseMaintenanceAnalysisDate(maintenanceDay(now))
  let start = new Date(today.getFullYear(), today.getMonth(), 1)
  let end = new Date(now)
  if (mode === 'custom') {
    start = parseMaintenanceAnalysisDate(from)
    end = parseMaintenanceAnalysisDate(to)
    if (!start || !end || maintenanceDay(start) !== from || maintenanceDay(end) !== to)
      return { error: 'Selecciona ambas fechas.' }
    if (start > end) return { error: 'Desde no puede ser posterior a Hasta.' }
    if (to > maintenanceDay(now)) return { error: 'Hasta no puede ser una fecha futura.' }
    end.setHours(23, 59, 59, 999)
    if (end > now) end = new Date(now)
  } else if (mode === 'previous-month') {
    start = new Date(today.getFullYear(), today.getMonth() - 1, 1)
    end = new Date(today.getFullYear(), today.getMonth(), 0, 23, 59, 59, 999)
  } else if (mode === 'year' || mode === 'previous-year') {
    const year = today.getFullYear() - (mode === 'previous-year' ? 1 : 0)
    start = new Date(year, 0, 1)
    if (mode === 'previous-year') end = new Date(year, 11, 31, 23, 59, 59, 999)
  } else if (['3', '6', '12'].includes(String(mode))) {
    start.setMonth(start.getMonth() - Number(mode) + 1)
  }
  const label = mode === 'custom'
    ? `${start.toLocaleDateString('es-CL')} - ${end.toLocaleDateString('es-CL')}`
    : analysisPeriodOptions.find(([value]) => value === String(mode))?.[1] || 'Este mes'
  return { start, end, label, error: '' }
}
