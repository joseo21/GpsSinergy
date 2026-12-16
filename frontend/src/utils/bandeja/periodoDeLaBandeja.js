/**
 * EL FILTRO DE FECHA DE LA BANDEJA (16-12-2026, decision del usuario).
 *
 * Dias de CHILE por la hora en que OCURRIO la alerta; «Hasta» incluye el dia
 * entero (la API lo convierte: `fechaHasta` + 1 dia, exclusivo). Los atajos
 * llenan Desde y Hasta; escribir a mano deja el atajo en «Personalizado».
 */
import { partesEnChile } from "../formatoHora.js"

export const DIAS_MAX = 92

export const ATAJOS = [
  { id: "all", label: "Todas" },
  { id: "hoy", label: "Hoy" },
  { id: "ayer", label: "Ayer" },
  { id: "7dias", label: "Últimos 7 días" },
  { id: "mes", label: "Este mes" },
  { id: "personalizado", label: "Personalizado" },
]

/** El dia de Chile (AAAA-MM-DD) de un instante, con `partesEnChile`. */
export const diaDeChile = (ahora = new Date()) => {
  const p = partesEnChile(ahora)
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`
}

const sumarDias = (dia, n) => {
  const d = new Date(`${dia}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Desde y Hasta de un atajo, o vacios para «Todas». */
export const fechasDelAtajo = (atajo, ahora = new Date()) => {
  const hoy = diaDeChile(ahora)
  if (atajo === "hoy") return { desde: hoy, hasta: hoy }
  if (atajo === "ayer") { const ayer = sumarDias(hoy, -1); return { desde: ayer, hasta: ayer } }
  if (atajo === "7dias") return { desde: sumarDias(hoy, -6), hasta: hoy }
  if (atajo === "mes") return { desde: `${hoy.slice(0, 8)}01`, hasta: hoy }
  return { desde: "", hasta: "" }
}

/** El atajo que corresponde a unas fechas (para mostrarlo en el selector). */
export const atajoDeLasFechas = (desde, hasta, ahora = new Date()) => {
  if (!desde && !hasta) return "all"
  for (const { id } of ATAJOS) {
    if (id === "all" || id === "personalizado") continue
    const f = fechasDelAtajo(id, ahora)
    if (f.desde === desde && f.hasta === hasta) return id
  }
  return "personalizado"
}

/** Por que no se puede pedir ese rango, o "". */
export const errorDelPeriodo = (desde, hasta) => {
  const dia = /^\d{4}-\d{2}-\d{2}$/
  if (desde && !dia.test(desde)) return "«Desde» no es una fecha."
  if (hasta && !dia.test(hasta)) return "«Hasta» no es una fecha."
  if (desde && hasta && hasta < desde) return "«Hasta» no puede ser anterior a «Desde»."
  if (desde && hasta) {
    const dias = Math.round((Date.parse(`${hasta}T12:00:00Z`) - Date.parse(`${desde}T12:00:00Z`)) / 86400000) + 1
    if (dias > DIAS_MAX) return `El período es de hasta ${DIAS_MAX} días (son ${dias.toLocaleString("es-CL")}).`
  }
  return ""
}

/** «dd-mm-aaaa», para el nombre del Excel y los textos. */
export const diaChileno = (dia) => (dia ? `${dia.slice(8, 10)}-${dia.slice(5, 7)}-${dia.slice(0, 4)}` : "")
