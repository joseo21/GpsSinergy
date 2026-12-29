/*
 * DONDE EMPIEZA Y TERMINA UN DIA DE CHILE, sin importar el reloj del
 * navegador (17-12-2026).
 *
 * `new Date("2026-12-20T00:00:00")` se interpreta en la zona del NAVEGADOR.
 * Con el navegador en hora de Chile da lo correcto; con el navegador en UTC
 * --un computador mal configurado, alguien fuera del pais-- «el 20-12» iba de
 * las 21:00 del 19 a las 21:00 del 20 (hora de Chile) y el itinerario perdia
 * todo lo de las 21:00 a las 23:59: medido en produccion con GRHY94 el 20-12,
 * 2.358 puntos en vez de 2.815, el ultimo a las 20:59:46.
 *
 * Aca el dia se resuelve en America/Santiago con `Intl`, incluidos los dos
 * cambios de hora: cuando se adelanta (septiembre) la medianoche no existe y
 * el dia empieza a la 01:00; cuando se atrasa (abril) el dia dura 25 horas.
 */
import { partesEnChile } from "./formatoHora.js"

const DIA = /^\d{4}-\d{2}-\d{2}$/

/** Cuanto adelanta la hora de pared de Chile al UTC, en ese instante (ms). */
const desplazamiento = (ms) => {
  const p = partesEnChile(new Date(ms))
  const pared = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second)
  return pared - Math.floor(ms / 1000) * 1000
}

const diaDe = (ms) => {
  const p = partesEnChile(new Date(ms))
  return `${p.year}-${p.month}-${p.day}`
}

/** El primer instante del dia `AAAA-MM-DD` en Chile, o null. */
export const inicioDelDiaDeChile = (dia) => {
  const texto = String(dia || "").trim().slice(0, 10)
  if (!DIA.test(texto)) return null
  const [a, m, d] = texto.split("-").map(Number)
  const pared = Date.UTC(a, m - 1, d)
  let ms = pared - desplazamiento(pared)
  ms = pared - desplazamiento(ms)
  // Medianoche que no existe (se adelanta la hora): la primera que existe.
  while (diaDe(ms) < texto) ms += 3600000
  while (diaDe(ms - 1) === texto) ms -= 3600000
  return new Date(ms)
}

/** El primer instante del dia SIGUIENTE: el fin exclusivo del dia. */
export const finDelDiaDeChile = (dia) => {
  const inicio = inicioDelDiaDeChile(dia)
  if (!inicio) return null
  const siguiente = new Date(Date.parse(`${String(dia).slice(0, 10)}T12:00:00Z`) + 86400000).toISOString().slice(0, 10)
  return inicioDelDiaDeChile(siguiente)
}

/** El dia de Chile (AAAA-MM-DD) de un instante. */
export const diaDeChile = (instante = new Date()) => {
  const ms = instante instanceof Date ? instante.getTime() : Date.parse(instante)
  return Number.isNaN(ms) ? "" : diaDe(ms)
}

/** `AAAA-MM-DD` mas `n` dias de calendario, sin pasar por ninguna zona. */
export const sumarDias = (dia, n) => {
  const ms = Date.parse(`${String(dia).slice(0, 10)}T12:00:00Z`)
  return Number.isNaN(ms) ? "" : new Date(ms + n * 86400000).toISOString().slice(0, 10)
}

/*
 * EL DIA DE CHILE DE UNA MARCA DE TIEMPO (29-12-2026). Una marca con zona
 * («2026-12-28T01:30:00Z», «...+00:00») NO se corta en los diez primeros
 * caracteres: eso da el dia de UTC, y un reporte de las 22:30 del 27 caia
 * el 28. El itinerario perdia asi las ultimas tres horas del periodo (3,4 km
 * contra Resumen diario en el 863719067362203, 21 al 27-12-2026). Sin zona
 * («2026-12-27» o «2026-12-27 22:30») ya es hora de Chile y se corta.
 */
export const diaDeChileDeMarca = (valor) => {
  const texto = String(valor ?? "").trim()
  if (!texto) return ""
  const conZona = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}.*(Z|[+-]\d{2}:?\d{2})$/i.test(texto)
  if (/^\d{4}-\d{2}-\d{2}/.test(texto) && !conZona) return texto.slice(0, 10)
  const fecha = new Date(texto)
  return Number.isNaN(fecha.getTime()) ? "" : diaDeChile(fecha)
}
