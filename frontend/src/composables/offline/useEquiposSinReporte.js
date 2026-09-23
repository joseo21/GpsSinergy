import { computed, onBeforeUnmount, ref, watch } from "vue"

import { traerEquiposSinReporte } from "../../services/offline/apiOfflineService.js"
import { formatBatteryLevel, formatOfflineDuration } from "../../utils/activos/offlineDuration.js"
import { formatLastReportTitle } from "../../utils/activos/lastReportLabel.js"

const REFRESCO_MS = 60 * 1000

/** Las tarjetas de arriba, que ademas filtran la lista. */
export const GRUPOS_SIN_REPORTE = [
  {
    id: "corte-alimentacion",
    label: "Corte de alimentación",
    detalle: "El último dato fue 0 V de alimentación externa",
  },
  { id: "requiere-revision", label: "Requiere revisión", detalle: "Mudo más del umbral" },
  { id: "sin-conexion", label: "Sin conexión", detalle: "Mudo menos del umbral" },
  { id: "nunca-reporto", label: "Nunca reportó", detalle: "Sin un solo paquete" },
]

export function useEquiposSinReporte(companyId) {
  const equipos = ref([])
  const resumen = ref({})
  const cargando = ref(false)
  const error = ref(null)
  const filtro = ref("")
  const busqueda = ref("")
  let timer = null

  const cargar = async () => {
    cargando.value = true
    error.value = null
    try {
      const datos = await traerEquiposSinReporte(companyId?.value ?? companyId)
      equipos.value = datos.equipos || []
      resumen.value = datos.resumen || {}
    } catch (e) {
      error.value = e?.message || "No se pudo traer la lista"
    } finally {
      cargando.value = false
    }
  }

  const decorado = computed(() => {
    return equipos.value.map((e) => ({
      ...e,
      // El servidor manda el instante; el texto se arma aca, que es donde
      // se sabe en que zona se esta mirando.
      tiempoMudo: formatOfflineDuration(e.segundosMudo),
      ultimoReporteTexto: e.ultimoReporte ? formatLastReportTitle(e.ultimoReporte) : "-",
      altaTexto: e.altaEn ? formatLastReportTitle(e.altaEn) : "-",
      bateria: formatBatteryLevel(e.voltajeBateria, e.voltajeBateriaHabitual),
      alimentacionTexto:
        e.voltajeExterno === null || e.voltajeExterno === undefined
          ? "-"
          : `${e.voltajeExterno.toLocaleString("es-CL", { minimumFractionDigits: 1 })} V`,
      estadoAlCortarse:
        e.movimiento === true
          ? "En movimiento"
          : e.ignicion === true
            ? "Detenido con motor encendido"
            : e.ignicion === false
              ? "Motor apagado"
              : "-",
    }))
  })

  const visibles = computed(() => {
    const texto = busqueda.value.trim().toLowerCase()

    return decorado.value.filter((e) => {
      if (filtro.value && e.clase !== filtro.value) return false
      if (!texto) return true

      return [e.nombre, e.patente, e.imei, e.direccion]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(texto))
    })
  })

  const conteoPorGrupo = computed(() => {
    const cuenta = {}
    GRUPOS_SIN_REPORTE.forEach((g) => {
      cuenta[g.id] = decorado.value.filter((e) => e.clase === g.id).length
    })
    return cuenta
  })

  const alternarFiltro = (id) => {
    filtro.value = filtro.value === id ? "" : id
  }

  watch(
    () => companyId?.value ?? companyId,
    () => cargar(),
    { immediate: true },
  )

  timer = setInterval(cargar, REFRESCO_MS)
  onBeforeUnmount(() => clearInterval(timer))

  return {
    equipos: decorado,
    visibles,
    resumen,
    conteoPorGrupo,
    cargando,
    error,
    filtro,
    busqueda,
    alternarFiltro,
    cargar,
  }
}
