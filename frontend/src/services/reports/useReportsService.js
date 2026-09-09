import { ref } from "vue"

import { createApiCompaniesAdapter } from "../companies/apiCompaniesAdapter.js"
import { reportTypeCatalog } from "../../data/reportTypeCatalog.js"

/**
 * Datos que el modulo de reportes necesita para armar una ejecucion.
 *
 *   companyRecords -> las mismas empresas y activos que ya usa el resto
 *                     de la app, con sus conteos de flota
 *   reportTypes    -> catalogo estatico del producto
 *
 * Antes esto salia de createMockReportsAdapter, es decir de la semilla:
 * ReportsView y el panel de reportes de Activos ofrecian elegir empresas
 * y vehiculos que no existen, mientras la cabecera ya listaba los
 * reales. Al ejecutar, el reporte no encontraba activo que calzara y
 * salia vacio sin decir por que.
 *
 * reportTypes no viene de la API a proposito: son las capacidades del
 * producto, no filas de una tabla. Ver reportTypeCatalog.
 */

const reportTypes = ref(reportTypeCatalog)

export const useReportsService = () => {
  const { companyRecords } = createApiCompaniesAdapter()

  return {
    companyRecords,
    reportTypes,
  }
}
