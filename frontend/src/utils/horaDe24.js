/*
 * LA HORA SIEMPRE EN 24 H (10-12-2026, pedido del usuario): «08:00» y
 * «20:00», nunca «8:00 AM». Un `<input type="time">` la muestra como quiere
 * el navegador --con AM/PM en un Windows o un celular en ingles-- asi que la
 * hora de una programacion se elige con dos listas propias (`CampoHora.vue`)
 * y el valor viaja como siempre: «HH:MM».
 */
const dos = (n) => String(n).padStart(2, "0")

/** «8:5» o «08:05» → { hora: "08", minuto: "05" }; lo que no es hora → 08:00. */
export const partesDeHora = (valor) => {
  const m = /^(\d{1,2}):(\d{1,2})/.exec(String(valor || ""))
  const h = m ? Number(m[1]) : NaN
  const mi = m ? Number(m[2]) : NaN
  if (!(h >= 0 && h <= 23 && mi >= 0 && mi <= 59)) return { hora: "08", minuto: "00" }
  return { hora: dos(h), minuto: dos(mi) }
}

export const unirHora = (hora, minuto) => `${dos(Number(hora) || 0)}:${dos(Number(minuto) || 0)}`

export const HORAS = Array.from({ length: 24 }, (_, i) => dos(i))

/** Cada 5 minutos, mas el minuto que ya tenia guardado si no cae en esa grilla. */
export const minutosOfrecidos = (actual) => {
  const lista = Array.from({ length: 12 }, (_, i) => dos(i * 5))
  const m = dos(Number(actual) || 0)
  return lista.includes(m) ? lista : [...lista, m].sort()
}
