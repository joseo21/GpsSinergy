/**
 * Cuanto lleva mudo un equipo, en palabras.
 *
 * "3 días", "18 horas", "45 min". La unidad se elige por la magnitud:
 * a alguien que revisa la flota "4.320 min" no le dice nada y "0,03 días"
 * menos todavia.
 */

const MINUTO = 60
const HORA = 60 * MINUTO
const DIA = 24 * HORA

const plural = (n, singular, pluralPalabra) => `${n} ${n === 1 ? singular : pluralPalabra}`

export const formatOfflineDuration = (segundos, { fallback = "-" } = {}) => {
  if (segundos === null || segundos === undefined) return fallback

  const n = Number(segundos)

  if (!Number.isFinite(n) || n < 0) return fallback
  if (n < MINUTO) return "menos de 1 min"
  if (n < HORA) return `${Math.floor(n / MINUTO)} min`

  if (n < DIA) {
    const horas = Math.floor(n / HORA)
    const minutos = Math.floor((n % HORA) / MINUTO)

    // Los minutos importan mientras son pocas horas: "2 h 40 min" es
    // accionable, "19 h 12 min" es ruido sobre "19 horas".
    if (horas < 6 && minutos) return `${horas} h ${minutos} min`

    return plural(horas, "hora", "horas")
  }

  const dias = Math.floor(n / DIA)
  const horas = Math.floor((n % DIA) / HORA)

  if (dias < 3 && horas) return `${plural(dias, "día", "días")} ${horas} h`

  return plural(dias, "día", "días")
}

/**
 * El voltaje de bateria al callarse, contra lo que ESE equipo suele tener.
 *
 * No hay curva de quimica aca, y tampoco un porcentaje: en litio 3,41 V
 * de 4,15 es un 82 % lineal y una bateria casi vacia, porque la curva de
 * descarga es plana. Cualquier escala que pusiera seria una suposicion
 * sobre una quimica que no se cual es -- en esta flota conviven equipos
 * de 3,1-4,2 V con uno de 7,5-10.
 *
 * Lo unico que se puede afirmar sin inventar nada es si al cortarse
 * tenia lo mismo que de costumbre o menos. Eso ya distingue el caso que
 * importa: se apago con la bateria como siempre (algo lo apago) o la
 * venia agotando (se quedo sin energia).
 */
export const formatBatteryLevel = (voltaje, habitual) => {
  if (voltaje === null || voltaje === undefined) return { texto: "-", nivel: null }

  const v = Number(voltaje)

  if (!Number.isFinite(v)) return { texto: "-", nivel: null }

  const enVolts = (x) => `${x.toLocaleString("es-CL", { minimumFractionDigits: 2 })} V`
  const h = Number(habitual)

  if (!Number.isFinite(h) || h <= 0) return { texto: enVolts(v), nivel: null }

  return {
    texto: `${enVolts(v)} de ${enVolts(h)} habituales`,
    // Dos estados, los dos medidos: no hay un "medio" que pueda defender.
    nivel: v >= h * 0.97 ? "habitual" : "por-debajo",
    habitual: h,
  }
}
