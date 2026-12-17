/**
 * CUANTO FALTA PARA QUE UNA CUENTA BLOQUEADA SE DESBLOQUEE SOLA (17-12-2026).
 *
 * Los segundos los calcula la API contra el reloj de la base
 * (`/api/users/bloqueos`); aca solo se les descuenta lo que pasó desde que
 * llegaron, con el reloj del navegador, que para restar minutos sirve aunque
 * esté corrido. Devuelve null cuando ya venció: el botón no se muestra.
 */
export const minutosRestantes = (segundos, recibidoMs, ahoraMs) => {
  const quedan = Number(segundos) - Math.max(0, (Number(ahoraMs) - Number(recibidoMs)) / 1000)
  if (!Number.isFinite(quedan) || quedan <= 0) return null
  return Math.max(1, Math.ceil(quedan / 60))
}

export const textoDeBloqueo = (minutos, hora = "") => {
  if (!minutos) return ""
  const cuanto = `${minutos} minuto${minutos === 1 ? "" : "s"}`
  return `Bloqueada por intentos fallidos. Se desbloquea sola en ${cuanto}${hora ? ` (a las ${hora})` : ""}.`
}
