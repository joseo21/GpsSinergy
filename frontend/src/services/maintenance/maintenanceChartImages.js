/**
 * Los mismos graficos, dibujados para el PDF.
 *
 * No se capturan los canvas de la pantalla: el informe se puede pedir
 * sin haber entrado nunca a la solapa Análisis, y ademas el tamano de
 * pantalla no es el del papel. Se dibujan aparte, a un tamano fijo, con
 * las mismas definiciones que usa la web -- asi el grafico del archivo y
 * el de la pantalla no pueden discrepar.
 */

import {
  DEFAULT_PROJECTION_RANGE,
  buildCostByAsset,
  buildCostByMonth,
  buildCriterionMix,
  buildDueProjection,
  buildStatusDistribution,
  buildTypeCoverage,
  getProjectionRange,
} from "../../utils/maintenance/maintenanceChartData.js"
import {
  costByAssetChartDefinition,
  costByMonthChartDefinition,
  coverageChartDefinition,
  criterionMixChartDefinition,
  projectionChartDefinition,
  statusChartDefinition,
} from "../../utils/maintenance/maintenanceChartDefs.js"

const ANCHO = 1100
const ALTO = 460

const dibujar = async (Chart, definicion) => {
  const canvas = document.createElement("canvas")

  canvas.width = ANCHO
  canvas.height = ALTO

  // Fondo blanco: sin esto el PNG sale transparente y sobre el papel
  // quedan los ejes flotando en nada.
  const contexto = canvas.getContext("2d")

  contexto.fillStyle = "#ffffff"
  contexto.fillRect(0, 0, ANCHO, ALTO)

  const chart = new Chart(canvas, {
    ...definicion,
    options: {
      ...definicion.options,
      responsive: false,
      maintainAspectRatio: false,
      animation: false,
      devicePixelRatio: 1,
    },
  })

  try {
    chart.update("none")

    return chart.toBase64Image("image/png", 1)
  } finally {
    chart.destroy()
  }
}

/**
 * Devuelve solo los graficos que tienen algo que mostrar. Un informe con
 * un recuadro vacio y el titulo "Costo de mantencion" dice que el modulo
 * esta roto, que es lo contrario de lo que pasa.
 */
export const buildMaintenanceChartImages = async ({
  rows = [],
  orders = [],
  usageRates = {},
  fleetSize = rows.length,
  projectionRange = DEFAULT_PROJECTION_RANGE,
  typeRank = null,
} = {}) => {
  if (!rows.length) return []

  const distribucion = buildStatusDistribution(rows)
  const proyeccion = buildDueProjection(rows, { usageRates, range: projectionRange })
  const cobertura = buildTypeCoverage(rows, { fleetSize, typeRank })
  const mezcla = buildCriterionMix(rows, usageRates)
  const porMes = buildCostByMonth(orders)
  const porActivo = buildCostByAsset(orders)

  const candidatos = [
    distribucion.length && {
      id: "estado",
      label: "Estado de la flota",
      definition: statusChartDefinition(distribucion),
    },
    proyeccion.total && {
      id: "proyeccion",
      label: `Qué vence en ${getProjectionRange(projectionRange).label.toLowerCase()}`,
      definition: projectionChartDefinition(proyeccion),
    },
    cobertura.length && {
      id: "cobertura",
      label: "Vehículos con cada plan configurado",
      definition: coverageChartDefinition(cobertura),
    },
    mezcla.length && {
      id: "criterio",
      label: "Planes por criterio",
      definition: criterionMixChartDefinition(mezcla),
    },
    porMes.hasData && {
      id: "costo-mes",
      label: "Costo por mes",
      definition: costByMonthChartDefinition(porMes),
    },
    porActivo.hasData && {
      id: "costo-activo",
      label: "Costo por vehículo",
      definition: costByAssetChartDefinition(porActivo),
    },
  ].filter(Boolean)

  if (!candidatos.length) return []

  const modulo = await import("chart.js/auto")
  const Chart = modulo.default || modulo.Chart

  const items = []

  for (const candidato of candidatos) {
    try {
      items.push({
        id: candidato.id,
        label: candidato.label,
        image: await dibujar(Chart, candidato.definition),
      })
    } catch (e) {
      // Un grafico que no salio no puede voltear el informe entero.
      console.error(`[mantenciones] no se pudo dibujar "${candidato.id}" para el PDF:`, e)
    }
  }

  return items
}
