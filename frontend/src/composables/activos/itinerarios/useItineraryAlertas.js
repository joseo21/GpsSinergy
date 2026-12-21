import { avisarPedido } from "../../../utils/red/pedidoCortado.js"
import { finDelDiaDeChile, inicioDelDiaDeChile } from "../../../utils/diaDeChile.js"
import { computed, ref, shallowRef } from "vue"

import { traerAlertas } from "../../../services/alertas/alertasService.js"
import { NIVELES_DE_ALERTA } from "../../../utils/activos/itineraryAlertUtils.js"

/**
 * LAS ALERTAS DE UN ITINERARIO.
 *
 * El estado es LOCAL y no de modulo, al contrario que `useAlertas.js`.
 * Esa es la bandeja --la campana del encabezado y la pantalla de
 * Operacion miran el MISMO resumen, y dos copias darian dos numeros
 * distintos-- y esto es otra pregunta: las alertas de un vehiculo en un
 * periodo. Si compartieran estado, abrir un itinerario le pisaria la
 * lista a la bandeja y la campana empezaria a contar las de un recorrido.
 *
 * `alertas` va en `shallowRef`: se reemplaza entera en cada carga y nadie
 * la muta por adentro.
 */

/**
 * El comienzo del dia SIGUIENTE, en hora local y como instante.
 *
 * `/api/alertas` filtra con `inicio_ts < hasta`, asi que para incluir el
 * ultimo dia completo hay que pedir hasta el comienzo del dia siguiente.
 * Es la misma conversion que `apiHistoryService.aIso` con `finDeDia`, y
 * con el mismo motivo para la hora explicita: `new Date("2026-10-22")` se
 * interpreta como UTC y en Chile eso es el 21 a las 21:00.
 */
const instante = (fecha, { finDeDia = false } = {}) => {
  const texto = String(fecha || "").trim()

  if (!texto) return ""

  // El dia de Chile, no el del navegador (17-12-2026).
  const d = finDeDia ? finDelDiaDeChile(texto) : inicioDelDiaDeChile(texto)

  return d ? d.toISOString() : ""
}

export { NIVELES_DE_ALERTA }

export function useItineraryAlertas() {
  const alertas = shallowRef([])
  const cargando = ref(false)
  const error = ref("")

  /** Viene PRENDIDO: las alertas del período son lo que se vino a ver. */
  const mostrar = ref(true)
  const reglaElegida = ref("todas")
  const nivelElegido = ref("todos")
  const elegidaId = ref("")

  const cargar = async ({ empresaId, equipo, desde, hasta } = {}) => {
    if (!equipo || !desde || !hasta) {
      alertas.value = []
      return []
    }

    cargando.value = true
    error.value = ""

    try {
      alertas.value =
        (await traerAlertas({
          empresaId,
          equipo: String(equipo),
          desde: instante(desde),
          hasta: instante(hasta, { finDeDia: true }),
          limite: 1000,
        })) || []
    } catch (e) {
      /*
       * UN ERROR ACA NO PUEDE ROMPER EL ITINERARIO. El recorrido es lo
       * que la persona pidio; las alertas son un agregado. Se avisa en la
       * fila de controles y el mapa dibuja igual.
       */
      avisarPedido("[itinerario] alertas:", e)
      error.value = e?.message || "No se pudieron cargar las alertas del período"
      alertas.value = []
    } finally {
      cargando.value = false
    }

    return alertas.value
  }

  const limpiar = () => {
    alertas.value = []
    elegidaId.value = ""
    error.value = ""
  }

  /**
   * Las reglas presentes, con su cuenta. SALEN DE LAS ALERTAS y no de la
   * lista de reglas configuradas: un filtro que ofrece una regla que no
   * disparó en este período se aprieta y deja el mapa vacío.
   */
  const reglas = computed(() => {
    const porId = new Map()

    for (const a of alertas.value) {
      const id = String(a.reglaId || a.reglaNombre || "")
      const fila = porId.get(id) || { id, nombre: a.reglaNombre || "(regla borrada)", n: 0 }

      fila.n += 1
      porId.set(id, fila)
    }

    return [...porId.values()].sort((x, y) => y.n - x.n)
  })

  const visibles = computed(() => {
    if (!mostrar.value) return []

    return alertas.value.filter((a) => {
      if (reglaElegida.value !== "todas" && String(a.reglaId || "") !== reglaElegida.value) {
        return false
      }
      if (nivelElegido.value !== "todos" && a.nivel !== nivelElegido.value) return false

      return true
    })
  })

  const elegida = computed(
    () => visibles.value.find((a) => String(a.id) === elegidaId.value) || null,
  )

  const elegir = (id) => {
    elegidaId.value = String(id || "") === elegidaId.value ? "" : String(id || "")
  }

  return {
    alertas,
    cargando,
    error,
    mostrar,
    reglaElegida,
    nivelElegido,
    elegidaId,
    elegida,
    reglas,
    visibles,
    cargar,
    limpiar,
    elegir,
  }
}

