/*
 * QUE FILAS SE VEN (10-12-2026): la tabla de vehiculos de Informes y
 * «Elegir vehículos» avisan cuales estan en pantalla, y solo de esas se pide
 * la direccion. Pedirla de las 2.049 de la flota de una vez cargaria el
 * geocodificador para filas que nadie mira.
 *
 * Cada fila lleva `data-id`. El aviso sale con un respiro (150 ms) para no
 * pedir en cada cuadro del desplazamiento.
 */
import { nextTick, onBeforeUnmount, onMounted } from "vue"

export const useFilasVisibles = (raiz, alCambiar) => {
  const visibles = new Set()
  let observador = null
  let reloj = null

  const avisar = () => {
    clearTimeout(reloj)
    reloj = setTimeout(() => alCambiar([...visibles]), 150)
  }

  const observar = async () => {
    await nextTick()
    observador?.disconnect()
    visibles.clear()
    const caja = raiz.value
    if (!caja || typeof IntersectionObserver === "undefined") return
    observador = new IntersectionObserver((entradas) => {
      for (const e of entradas) {
        const id = e.target.dataset.id
        if (e.isIntersecting) visibles.add(id)
        else visibles.delete(id)
      }
      avisar()
    }, { root: caja, rootMargin: "120px 0px" })
    caja.querySelectorAll("[data-id]").forEach((el) => observador.observe(el))
    avisar()
  }

  onMounted(observar)
  onBeforeUnmount(() => {
    clearTimeout(reloj)
    observador?.disconnect()
  })
  return { observar }
}
