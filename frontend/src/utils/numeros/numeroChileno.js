/*
 * LOS NUMEROS SE ESCRIBEN Y SE MUESTRAN EN FORMATO CHILENO (23-11-2026).
 *
 * Punto para miles y coma para decimales: «78.540 km», «1.234,5 h». Pedido
 * del usuario para toda la plataforma, despues de que un campo `type=number`
 * leyera «78.540» como 78,54 (el navegador toma el punto como decimal) y
 * mostrara «78.5399999999361» (el resto de una resta en punto flotante).
 *
 *   leerNumero(texto)     lo que la persona escribio -> numero, o null si
 *                         no es un numero. Con o sin puntos de miles.
 *   motivoDeNumero(texto) por que no es un numero, en palabras
 *   formatearNumero(n)    numero -> «78.540» / «1.234,5», sin decimales
 *                         basura de punto flotante
 *
 * UN PUNTO NUNCA ES DECIMAL: en Chile «1.5» no es uno y medio. Un punto solo
 * vale como separador de miles, en grupos de tres; cualquier otro uso se
 * rechaza diciendolo, en vez de adivinar.
 */

const MILES = /^\d{1,3}(\.\d{3})+$/

/** El numero escrito, o null. Acepta signo, espacios y la coma decimal. */
export const leerNumero = (texto) => {
  if (typeof texto === "number") return Number.isFinite(texto) ? texto : null
  let t = String(texto ?? "").replace(/\s+/g, "")
  if (!t) return null
  let signo = 1
  if (t.startsWith("-")) {
    signo = -1
    t = t.slice(1)
  }
  const [entera, decimal, ...sobra] = t.split(",")
  if (sobra.length) return null
  if (!/^[\d.]+$/.test(entera || "0") || (decimal !== undefined && !/^\d+$/.test(decimal))) return null
  let digitos = entera
  if (entera.includes(".")) {
    if (!MILES.test(entera)) return null
    digitos = entera.replace(/\./g, "")
  }
  if (!digitos && decimal === undefined) return null
  const n = Number(`${digitos || "0"}${decimal !== undefined ? `.${decimal}` : ""}`)
  return Number.isFinite(n) ? signo * n : null
}

/** Por que lo escrito no es un numero, o "" si lo es (o si esta vacio). */
export const motivoDeNumero = (texto) => {
  const t = String(texto ?? "").trim()
  if (!t || leerNumero(t) !== null) return ""
  if (/^\d+\.\d{1,2}$/.test(t.replace(/\s/g, "")) || /\.\d{1,2}$/.test(t)) {
    return "Usa coma para los decimales: el punto separa miles (78.540 o 1.234,5)."
  }
  return "Escribe solo numeros, con punto para miles y coma para decimales (78.540 o 1.234,5)."
}

/** Redondeado a `decimales` sin dejar restos de punto flotante. */
export const redondear = (n, decimales = 0) => {
  const f = 10 ** decimales
  return Math.round((Number(n) + Number.EPSILON) * f) / f
}

/**
 * «78.540», «1.234,5». `decimales` es el MAXIMO: no se rellenan ceros
 * (78.540 km y no 78.540,0) salvo que se pida `minimo`.
 */
export const formatearNumero = (n, { decimales = 0, minimo = 0 } = {}) => {
  const v = leerNumero(n)
  if (v === null) return ""
  return new Intl.NumberFormat("es-CL", {
    minimumFractionDigits: minimo,
    maximumFractionDigits: decimales,
  }).format(redondear(v, decimales))
}

/** Con su unidad: «78.540 km», «1.234,5 h». */
export const conUnidad = (n, unidad, opciones) => {
  const t = formatearNumero(n, opciones)
  return t ? `${t} ${unidad}` : ""
}
