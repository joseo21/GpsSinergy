import { avisarPedido } from "../../utils/red/pedidoCortado.js"
import { finDelDiaDeChile, inicioDelDiaDeChile } from "../../utils/diaDeChile.js"
import { ref } from "vue"

import { createApiReportsAdapter } from "../../services/reports/apiReportsAdapter.js"
import { empresaActiva } from "../../services/reports/empresaActiva.js"
import {
  crearProveedorDeHistorial,
  precargarHistorial,
} from "../../services/activos/apiHistoryService.js"
import {
  programacionesVencidas,
  proximaEjecucion,
  rangoDelReporte,
} from "../../utils/reports/schedules/reportScheduleRunUtils.js"
import {
  buildAssetReportRows,
  sortAssetReportRowsByVehicle,
} from "../../utils/reports/execution/assetReportExecutionUtils.js"

/**
 * Genera los reportes programados que ya vencieron y los deja guardados
 * para descargar desde la plataforma.
 *
 * POR QUE CORRE EN EL NAVEGADOR
 *
 * El motor de calculo vive en `utils/reports/execution` -- miles de
 * lineas con sus pruebas -- y es JavaScript puro: no toca document,
 * window ni fetch. Podria correr en un proceso del servidor sin cambiar
 * una linea, pero eso son credenciales de servicio, un contenedor mas y
 * un agendador. Reescribirlo en Python seria peor: la misma logica
 * mantenida dos veces, con dos respuestas posibles para el mismo
 * reporte.
 *
 * Como lo pedido es que el reporte quede disponible en la plataforma y
 * no que se envie por correo, alcanza con generarlo cuando alguien
 * entra: el reporte existe para que una persona lo lea, y si nadie
 * entro, nadie lo necesitaba todavia. Cuando entra, ya esta.
 *
 * LIMITE, y es real: si nadie abre la plataforma, no se genera nada. Una
 * programacion vencida hace tres dias se genera recien cuando alguien
 * entra, y cubre el rango relativo a ESE momento. Para independizarlo de
 * que alguien entre hace falta el proceso del servidor; el modelo de
 * datos ya lo contempla (`report_runs.estado = 'pendiente'`).
 */

const { programaciones, guardarProgramacion, guardarCorrida } = createApiReportsAdapter()

const generando = ref(false)
const ultimoError = ref(null)

/** Evita que dos vistas abiertas a la vez generen lo mismo dos veces. */
const enCurso = new Set()

export function useScheduledReportRuns() {
  /**
   * `contexto` trae lo que el motor necesita y que solo la vista conoce:
   * plantillas, reglas, activos, empresas y geocercas ya cargados.
   */
  const generarPendientes = async (contexto = {}) => {
    const {
      templates = [],
      assets = [],
      companyNameById = new Map(),
      geofences = [],
    } = contexto

    const companyId = empresaActiva()
    const vencidas = programacionesVencidas(
      programaciones.value.filter((p) => !companyId || p.companyId === companyId),
    )

    if (!vencidas.length) return []

    generando.value = true
    ultimoError.value = null

    const generadas = []

    for (const programacion of vencidas) {
      if (enCurso.has(programacion.id)) continue

      enCurso.add(programacion.id)

      try {
        const template = templates.find((t) => String(t.id) === String(programacion.templateId))

        // Una programacion cuya plantilla ya no existe no puede correr.
        // Se salta sin tocar su proxima ejecucion, para que quede
        // visible que algo esta mal en vez de desaparecer en silencio.
        if (!template) continue

        const { desde, hasta } = rangoDelReporte(programacion)

        const seleccionados = programacion.assetIds?.length
          ? assets.filter((a) => programacion.assetIds.includes(String(a.id)))
          : assets

        if (!seleccionados.length) continue

        await precargarHistorial({ assets: seleccionados, desde, hasta })

        const getReportsForAsset = crearProveedorDeHistorial({ desde, hasta })

        const filas = sortAssetReportRowsByVehicle(
          buildAssetReportRows({
            selectedAssets: seleccionados,
            reportColumns: template.columns || [],
            companyNameById,
            dateFrom: desde,
            dateTo: hasta,
            getReportsForAsset,
            template,
            geofences,
          }),
        )

        const corrida = await guardarCorrida(
          {
            scheduleId: programacion.id,
            templateId: template.id,
            name: programacion.name || template.name,
            // Los dias de Chile, no los del navegador (17-12-2026).
            desde: inicioDelDiaDeChile(desde).toISOString(),
            hasta: new Date(finDelDiaDeChile(hasta).getTime() - 1000).toISOString(),
            rows: filas,
          },
          programacion.companyId || companyId,
        )

        if (!corrida) continue

        // La proxima ejecucion se adelanta recien despues de guardar: si
        // la corrida fallo, la programacion sigue vencida y se reintenta.
        await guardarProgramacion(
          { ...programacion, nextRunAt: proximaEjecucion(programacion)?.toISOString() ?? null },
          programacion.companyId || companyId,
        )

        generadas.push({ ...corrida, scheduleId: programacion.id })
      } catch (e) {
        ultimoError.value = e.message
        avisarPedido(`[reportes] la programacion ${programacion.id} fallo:`, e)
      } finally {
        enCurso.delete(programacion.id)
      }
    }

    generando.value = false

    return generadas
  }

  return { generando, ultimoError, generarPendientes }
}
