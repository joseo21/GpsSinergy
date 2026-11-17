import { computed, ref, shallowRef, watch } from "vue"

import { traerHistorialSinReporte } from "../../services/offline/apiOfflineService.js"
import { PERIODOS_HISTORIAL, agruparHistorial, filtrarHistorial } from "../../utils/offline/sinReporteLista.js"

/**
 * El historial de desconexiones de Sin reporte.
 *
 * SE PIDE AL ABRIR LA SOLAPA, no al entrar a la pantalla: cuesta entre
 * uno y cinco segundos de lectura de telemetria (medido el 12-11-2026) y
 * la mayoria de las veces se viene a mirar la lista de ahora. Y no se
 * refresca solo cada minuto, como la lista: un silencio terminado no
 * cambia, y repetir esa lectura cada minuto seria pagarla por nada.
 */
export function useHistorialSinReporte(companyId, { activo, busqueda }) {
  const episodios = shallowRef([])
  const datos = ref(null)
  const cargando = ref(false)
  const error = ref(null)
  // Sus filtros (17-11-2026): el periodo decide cuantos dias se PIDEN;
  // las fechas elegidas y la duracion recortan en la pantalla.
  const periodo = ref("30")
  const desde = ref("")
  const hasta = ref("")
  const minDias = ref(0)
  const dias = computed(() => PERIODOS_HISTORIAL.find((p) => p.clave === periodo.value)?.dias ?? 30)
  const fechasInvalidas = computed(() => periodo.value === "fechas" && Boolean(desde.value && hasta.value && desde.value > hasta.value))
  let pedido = 0

  const cargar = async () => {
    const este = ++pedido
    cargando.value = true
    error.value = null
    try {
      const r = await traerHistorialSinReporte(companyId.value, dias.value)
      if (este !== pedido) return
      episodios.value = r.episodios || []
      datos.value = r
    } catch (e) {
      if (este === pedido) error.value = e?.message || "No se pudo traer el historial"
    } finally {
      if (este === pedido) cargando.value = false
    }
  }

  const grupos = computed(() => agruparHistorial(episodios.value))

  const filtrados = computed(() => {
    const fechas = periodo.value === "fechas" && !fechasInvalidas.value
    return filtrarHistorial(episodios.value, {
      desde: fechas ? desde.value : "",
      hasta: fechas ? hasta.value : "",
      minDias: minDias.value,
    })
  })

  const visibles = computed(() => {
    const texto = busqueda.value.trim().toLowerCase()
    if (!texto) return filtrados.value
    return filtrados.value.filter((g) =>
      [g.nombre, g.patente, g.imei].filter(Boolean).some((v) => String(v).toLowerCase().includes(texto)),
    )
  })

  // Se pide cuando la solapa esta abierta y lo cargado es de OTRA empresa
  // u otro periodo. La clave es lo que se pidio, no «ya se cargo una vez»:
  // cambiar de empresa con la solapa cerrada y volver a abrirla tiene que
  // traer el historial de la empresa nueva.
  let cargadoPara = ""
  watch(
    [activo, dias, companyId],
    ([abierto]) => {
      const clave = `${companyId.value}|${dias.value}`
      if (!abierto || clave === cargadoPara) return
      cargadoPara = clave
      cargar()
    },
    { immediate: true },
  )

  const hayFiltro = computed(() => periodo.value !== "30" || minDias.value > 0)
  const limpiar = () => {
    periodo.value = "30"
    desde.value = ""
    hasta.value = ""
    minDias.value = 0
  }

  return { grupos, visibles, datos, cargando, error, dias, periodo, desde, hasta, minDias, fechasInvalidas, hayFiltro, limpiar, cargar }
}
