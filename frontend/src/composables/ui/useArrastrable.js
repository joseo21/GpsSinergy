/*
 * MOVER UN PANEL DENTRO DEL MAPA (30-12-2026, pendientes geofences-3 y -4).
 * Se arrastra desde su encabezado (`@pointerdown="alBajar"`) y nunca sale de
 * su contenedor (el mapa). Con menos de 640 px de ancho no se mueve: ahi los
 * paneles son una hoja abajo, a todo el ancho.
 */
import { computed, onBeforeUnmount, ref } from "vue"

const INTERACTIVOS = "button, input, select, textarea, a, label, [role='button']"

export const useArrastrable = () => {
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
    inicio = null
    window.removeEventListener("pointermove", mover)
  }

  const alBajar = (e) => {
    if (e.button !== 0 || e.target.closest?.(INTERACTIVOS)) return
    if (typeof window !== "undefined" && window.innerWidth < 640) return
    const el = e.currentTarget.closest("[data-arrastrable]") || e.currentTarget
    const padre = (el.offsetParent || el.parentElement)?.getBoundingClientRect()
    if (!padre) return
    e.preventDefault()
    inicio = { px: e.clientX, py: e.clientY, x0: x.value, y0: y.value, caja: el.getBoundingClientRect(), padre }
    window.addEventListener("pointermove", mover)
    window.addEventListener("pointerup", soltar, { once: true })
  }

  const volver = () => { x.value = 0; y.value = 0 }
  onBeforeUnmount(soltar)

  const estilo = computed(() => (x.value || y.value ? { transform: `translate(${x.value}px, ${y.value}px)` } : {}))
  return { estilo, alBajar, volver, movido: computed(() => Boolean(x.value || y.value)) }
}
