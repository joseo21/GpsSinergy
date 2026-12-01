import { avisarPedido } from "../../../utils/red/pedidoCortado.js"
import { computed, ref, unref, watch } from "vue"

import { pedirAutenticado } from "../../../services/auth/apiAuthAdapter.js"
import {
  buildFuelConsumptionFromTotals,
  rendimientoAcumulado,
} from "../../../utils/reports/fuel/fuelConsumptionModel.js"

/**
 * Consumo y rendimiento de cada activo en un periodo, para la tabla de
 * flota.
 *
 * Esa tabla muestra el ahora de cada equipo, asi que no tiene historial
 * del que sacar un acumulado. Pedirselo al navegador seria traerse medio
 * millon de filas para calcular dos numeros por equipo, asi que los suma
 * la base (`/api/fuel-consumption`) y aca solo se decide QUE fuente usar,
 * con la misma regla que el informe de recorrido.
 *
 * El periodo es explicito y se muestra en el encabezado de la columna: un
 * rendimiento de treinta dias leido como si fuera el de hoy es un dato
 * distinto con el mismo aspecto.
 */

export const PERIODOS_DE_CONSUMO = [
  { id: "hoy", dias: 1, label: "hoy", corto: "hoy" },
  { id: "7d", dias: 7, label: "últimos 7 días", corto: "7 días" },
  { id: "30d", dias: 30, label: "últimos 30 días", corto: "30 días" },
]

export const PERIODO_POR_DEFECTO = "hoy"

export const periodoDeConsumo = (id) => {
  return PERIODOS_DE_CONSUMO.find((periodo) => periodo.id === id) || PERIODOS_DE_CONSUMO[0]
}

export function useFleetFuelConsumption({ companyId, activos } = {}) {
  const periodId = ref(PERIODO_POR_DEFECTO)
  const porActivo = ref(new Map())
  const cargando = ref(false)
  const error = ref(null)

  const periodo = computed(() => periodoDeConsumo(periodId.value))

  /* El tipo de vehiculo decide que rendimiento es creible. */
  const tipoPorActivo = computed(() => {
    return new Map(
      (unref(activos) || []).map((activo) => [
        String(activo?.id || ""),
        activo?.assetType || activo?.tipo || "",
      ]),
    )
  })

  const recargar = async () => {
    const empresa = String(unref(companyId) || "")

    cargando.value = true

    try {
      const consulta = new URLSearchParams({ dias: String(periodo.value.dias) })

      if (empresa) consulta.set("companyId", empresa)

      const filas = (await pedirAutenticado(`/api/fuel-consumption?${consulta}`)) || []

      porActivo.value = new Map(
        filas.map((fila) => {
          /*
           * El rendimiento se juzga y se calcula con los kilometros del
           * tramo donde HUBO lecturas de combustible, no con los del
           * periodo entero: los kilometros abarcan los treinta dias
           * pedidos, pero los litros solo existen desde que el equipo
           * empezo a mandar la variable, y dividir uno por otro daba 55
           * km/L en un camion.
           */
          const kmDeConsumo = Number.isFinite(fila.fuelKm) ? fila.fuelKm : fila.km
          const consumo = buildFuelConsumptionFromTotals(fila, {
            km: kmDeConsumo,
            assetType: tipoPorActivo.value.get(String(fila.assetId)) || "",
          })

          return [
            String(fila.assetId),
            {
              ...consumo,
              km: fila.km,
              kmSource: fila.kmSource,
              fuelKm: kmDeConsumo,
              /*
               * El tramo con combustible es mucho mas corto que el
               * periodo: el rendimiento describe ese tramo y no los
               * treinta dias, y la celda lo marca.
               */
              partialPeriod:
                Number.isFinite(fila.fuelKm) &&
                Number.isFinite(fila.km) &&
                fila.km > 0 &&
                fila.fuelKm < fila.km * 0.9,
              // El rendimiento respeta el mismo piso de kilometros: bajo
              // eso el escalon del contador pesa mas que el recorrido.
              kmPerLiter: consumo.measurable
                ? rendimientoAcumulado(kmDeConsumo, consumo.liters)
                : null,
            },
          ]
        }),
      )
      error.value = null
    } catch (e) {
      error.value = e.message
      avisarPedido("[consumo] no se pudo traer el consumo de la flota:", e)
    } finally {
      cargando.value = false
    }

    return porActivo.value
  }

  watch([periodId, () => unref(companyId)], recargar, { immediate: true })

  const consumoDe = (activoId) => porActivo.value.get(String(activoId)) || null

  return { periodId, periodo, porActivo, consumoDe, cargando, error, recargar }
}
