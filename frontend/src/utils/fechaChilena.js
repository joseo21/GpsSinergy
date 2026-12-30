/**
 * LAS FECHAS SE ESCRIBEN Y SE MUESTRAN dd-mm-aaaa (17-12-2026, pedido del
 * usuario), sin importar el idioma del navegador: el campo de fecha nativo del navegador
 * mostraba mm/dd/yyyy en un navegador en ingles. El valor sigue siendo
 * «AAAA-MM-DD», el mismo que antes. Lo usa `components/ui/CampoFecha.vue`.
 */

const pad = (n) => String(n).padStart(2, "0")

export const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio",
  "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
export const DIAS_SEMANA = ["L", "M", "M", "J", "V", "S", "D"]

const valida = (a, m, d) => {
  if (!(a >= 1900 && a <= 2200 && m >= 1 && m <= 12 && d >= 1)) return false
  return d <= new Date(Date.UTC(a, m, 0)).getUTCDate()
}

/** «AAAA-MM-DD» -> «dd-mm-aaaa» («» si no es una fecha). */
export const isoAChileno = (iso) => {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[3]}-${m[2]}-${m[1]}` : ""
}

/**
 * Lo escrito -> `{ iso, error, completo }`. Acepta 17-12-2026, 17/12/2026,
 * 17.12.2026, 17122026 y, por las pruebas y lo pegado, 2026-12-17. «completo»
 * dice si ya hay una fecha entera (para no marcar error mientras se escribe).
 */
export const leerFechaChilena = (texto, { min = "", max = "" } = {}) => {
  const t = String(texto || "").trim()
  if (!t) return { iso: "", error: "", completo: true }
  let a, m, d
  let r = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (r) [a, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])]
  else if ((r = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) [d, m, a] = [Number(r[1]), Number(r[2]), Number(r[3])]
  else if ((r = t.match(/^(\d{2})(\d{2})(\d{4})$/))) [d, m, a] = [Number(r[1]), Number(r[2]), Number(r[3])]
  else {
    const completo = /\d{4}$/.test(t) || t.length >= 10
    return { iso: "", error: "Escribe la fecha como dd-mm-aaaa", completo }
  }
  if (!valida(a, m, d)) return { iso: "", error: "Esa fecha no existe", completo: true }
  const iso = `${a}-${pad(m)}-${pad(d)}`
  if (min && iso < min) return { iso: "", error: `No puede ser antes del ${isoAChileno(min)}`, completo: true }
  if (max && iso > max) return { iso: "", error: `No puede ser después del ${isoAChileno(max)}`, completo: true }
  return { iso, error: "", completo: true }
}

/** Las semanas de un mes, de lunes a domingo: celdas «AAAA-MM-DD» o null. */
export const semanasDelMes = (anio, mes) => {
  const primero = new Date(Date.UTC(anio, mes - 1, 1))
  const dias = new Date(Date.UTC(anio, mes, 0)).getUTCDate()
  const corrimiento = (primero.getUTCDay() + 6) % 7
  const celdas = [...Array(corrimiento).fill(null),
    ...Array.from({ length: dias }, (_, i) => `${anio}-${pad(mes)}-${pad(i + 1)}`)]
  while (celdas.length % 7) celdas.push(null)
  return Array.from({ length: celdas.length / 7 }, (_, i) => celdas.slice(i * 7, i * 7 + 7))
}

export const mesSiguiente = ({ anio, mes }, paso) => {
  const n = anio * 12 + (mes - 1) + paso
  return { anio: Math.floor(n / 12), mes: (n % 12) + 1 }
}

/*
 * LOS GUIONES SE PONEN SOLOS AL ESCRIBIR (30-12-2026, pendiente 549f1416):
 * «17» -> «17-», «1712» -> «17-12-», «17122026» -> «17-12-2026». Solo para lo que
 * se TIPEA con numeros (y guiones ya puestos): una fecha pegada como
 * «2026-12-17» o «17/12/2026» queda como vino y la lee `leerFechaChilena`.
 */
export const conGuionesAlEscribir = (valor) => {
  const texto = String(valor ?? "")
  if (!/^[\d-]*$/.test(texto) || /^\d{4}-/.test(texto)) return texto
  const d = texto.replace(/-/g, "").slice(0, 8)
  if (!d) return texto
  let out = d.slice(0, 2)
  if (d.length >= 2) out += "-"
  if (d.length > 2) out += d.slice(2, 4)
  if (d.length >= 4) out += "-"
  if (d.length > 4) out += d.slice(4, 8)
  return out
}
