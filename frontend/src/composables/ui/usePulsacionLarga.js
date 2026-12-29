/*
 * MANTENER PRESIONADO EN EL TELEFONO = CLIC DERECHO (29-12-2026): abre el panel
 * de columnas desde el encabezado de una tabla. Solo con el dedo (`touch`):
 * con mouse manda el clic derecho. Moverse mas de 10 px cancela (es desplazar).
 */
export const usePulsacionLarga = (alPulsar, ms = 550) => {
  let reloj = null
  let inicio = null
  const cancelar = () => { clearTimeout(reloj); reloj = null; inicio = null }
  const empezar = (e) => {
    if (e.pointerType !== "touch") return
    cancelar()
    inicio = { x: e.clientX, y: e.clientY }
    reloj = setTimeout(() => { const p = inicio; cancelar(); if (p) alPulsar(p) }, ms)
  }
  const mover = (e) => {
    if (inicio && Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) > 10) cancelar()
  }
  return { empezar, mover, cancelar }
}
