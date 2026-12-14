/*
 * EL RESUMEN DEL DIA SIGUE AL VEHICULO Y AL PERIODO DE ITINERARIOS (14-12-2026).
 *
 * Vive en el PANEL y no en la vista del resumen: la vista se desmonta al
 * volver a Itinerarios, y el resumen ya cargado tiene que seguir ahi. Solo se
 * pide con la vista abierta y solo si cambio algo (vehiculos o fechas).
 *
 *   una consulta vigente   cada pedido lleva su numero; el que llega despues
 *                          de uno mas nuevo se DESCARTA (igual que los KPI)
 *   cargando               desde que cambia algo, aunque el pedido espere su
 *                          respiro: nunca se muestran los dias de antes como
 *                          si fueran los nuevos
 *   el tope                un periodo de mas de MAX_DIAS_RESUMEN no se pide:
 *                          se dice «El periodo máximo es N días»
 */
import { avisarPedido } from "../../../utils/red/pedidoCortado.js"
import { computed, onBeforeUnmount, ref, shallowRef, unref, watch } from "vue"

import { idDeEquipo } from "../../../utils/ids.js"
import { motivoDePeriodo } from "../../../utils/activos/resumenDiarioFlota.js"
import { traerResumenDeFlota } from "../../../services/activos/resumenDiarioFlotaService.js"

export const useResumenDiarioFlota = ({ assets, desde, hasta, activo, respiroMs = 300, traer = traerResumenDeFlota }) => {
  const dias = shallowRef([])
  const cargando = ref(false)
  const error = ref("")
  // Lo que dicen los dias que estan a la vista: el titulo sale de aca y no
  // de los controles, asi nunca nombra un periodo que no es el de la tabla.
  const mostrado = shallowRef(null)
  let cargada = ""
  let numero = 0
  let reloj = null

  const clave = computed(() => {
    const ids = (unref(assets) || []).map(idDeEquipo).filter(Boolean).join(",")
    return `${ids}|${unref(desde) || ""}|${unref(hasta) || ""}`
  })

  const pedir = async () => {
    const esta = (numero += 1)
    const lista = [...(unref(assets) || [])]
    const d1 = unref(desde)
    const d2 = unref(hasta)
    const k = clave.value
    const motivo = motivoDePeriodo(d1, d2)
    if (motivo || !lista.length) {
      dias.value = []
      mostrado.value = { assets: lista, desde: d1, hasta: d2 }
      error.value = motivo
      cargada = k
      cargando.value = false
      return
    }
    cargando.value = true
    error.value = ""
    try {
      const r = await traer({ assets: lista, desde: d1, hasta: d2 })
      if (esta !== numero) return
      dias.value = r.dias
      mostrado.value = { assets: lista, desde: d1, hasta: d2 }
      cargada = k
    } catch (e) {
      if (esta !== numero) return
      dias.value = []
      mostrado.value = { assets: lista, desde: d1, hasta: d2 }
      error.value = `No se pudo traer el resumen: ${e?.message || e}`
      cargada = ""
      avisarPedido("Resumen diario de flota", e)
    } finally {
      if (esta === numero) cargando.value = false
    }
  }

  watch(
    () => [clave.value, Boolean(unref(activo))],
    ([k, abierto], antes) => {
      clearTimeout(reloj)
      if (!abierto || k === cargada) {
        // Volver a la vista con lo mismo no pide nada; salir cancela lo que
        // esperaba su respiro (la respuesta tardia ya se descarta sola).
        if (!abierto) { numero += 1; cargando.value = false }
        return
      }
      cargando.value = true
      const recienAbierto = antes && !antes[1]
      reloj = setTimeout(pedir, recienAbierto || !antes ? 0 : respiroMs)
    },
    { immediate: true },
  )
  onBeforeUnmount(() => clearTimeout(reloj))

  return { dias, cargando, error, mostrado, recargar: () => { cargada = ""; return pedir() } }
}
