/*
 * MOVER UN PANEL DENTRO DEL MAPA (30-12-2026, pendientes geofences-3 y -4).
 * Se arrastra desde su encabezado (`@pointerdown="alBajar"`) y nunca sale de
 * su contenedor (el mapa). Con menos de 640 px de ancho no se mueve: ahi los
 * paneles son una hoja abajo, a todo el ancho.
 *
 * RECUERDA LA POSICION POR PERSONA (30-12-2026, 547d2092): con `clave`, la
 * posicion se guarda en la cuenta (`panel-posicion.<clave>`) al soltar y se
 * usa la proxima vez. Con `elemento`, al abrir y al cambiar el tamaño de la
 * ventana se corrige para que el panel NUNCA quede fuera del mapa.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue"

import { guardarPreferencia, leerPreferencia } from "../../services/preferences/apiPreferencesAdapter.js"

const INTERACTIVOS = "button, input, select, textarea, a, label, [role='button']"
const angosto = () => typeof window !== "undefined" && window.innerWidth < 640

export const useArrastrable = ({ clave = "", elemento = null } = {}) => {
  const x = ref(0)
  const y = ref(0)
  let inicio = null

  const mover = (e) => {
    if (!inicio) return
    const { px, py, x0, y0, caja, padre } = inicio
    const dx = Math.max(padre.left - caja.left, Math.min(padre.right - caja.right, e.clientX - px))
    const dy = Math.max(padre.top - caja.top, Math.min(padre.bottom - caja.bottom, e.clientY - py))
    x.value = x0 + dx
    y.value = y0 + dy
  }
  const soltar = () => {
    const estaba = Boolean(inicio)
    inicio = null
    window.removeEventListener("pointermove", mover)
    if (estaba && clave) guardarPreferencia(`panel-posicion.${clave}`, { x: x.value, y: y.value }).catch(() => {})
  }

  const alBajar = (e) => {
    if (e.button !== 0 || e.target.closest?.(INTERACTIVOS)) return
    if (angosto()) return
    const el = e.currentTarget.closest("[data-arrastrable]") || e.currentTarget
    const padre = (el.offsetParent || el.parentElement)?.getBoundingClientRect()
    if (!padre) return
    e.preventDefault()
    inicio = { px: e.clientX, py: e.clientY, x0: x.value, y0: y.value, caja: el.getBoundingClientRect(), padre }
    window.addEventListener("pointermove", mover)
    window.addEventListener("pointerup", soltar, { once: true })
  }

  // Que el panel quede entero dentro de su contenedor.
  const corregir = () => {
    const el = elemento?.value
    if (!el || angosto() || (!x.value && !y.value)) return
    const padre = (el.offsetParent || el.parentElement)?.getBoundingClientRect()
    const caja = el.getBoundingClientRect()
    if (!padre || !caja.width) return
    let dx = 0, dy = 0
    if (caja.right > padre.right) dx = padre.right - caja.right
    if (caja.left + dx < padre.left) dx = padre.left - caja.left
    if (caja.bottom > padre.bottom) dy = padre.bottom - caja.bottom
    if (caja.top + dy < padre.top) dy = padre.top - caja.top
    x.value += dx
    y.value += dy
  }

  onMounted(async () => {
    if (clave && !angosto()) {
      const guardada = leerPreferencia(`panel-posicion.${clave}`, null)
      if (guardada && Number.isFinite(guardada.x) && Number.isFinite(guardada.y)) {
        x.value = guardada.x
        y.value = guardada.y
      }
    }
    await nextTick()
    corregir()
    window.addEventListener("resize", corregir)
  })
  onBeforeUnmount(() => {
    soltar()
    window.removeEventListener("resize", corregir)
  })

  const volver = () => { x.value = 0; y.value = 0 }

  const estilo = computed(() => (x.value || y.value ? { transform: `translate(${x.value}px, ${y.value}px)` } : {}))
  return { estilo, alBajar, volver, corregir, movido: computed(() => Boolean(x.value || y.value)) }
}
