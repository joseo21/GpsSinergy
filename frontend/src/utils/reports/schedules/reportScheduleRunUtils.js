/**
 * Cuando le toca correr a una programacion y sobre que rango de fechas.
 *
 * Se separa del formulario a proposito: son funciones puras sobre una
 * programacion y un instante, sin estado ni Vue, para poder probarlas y
 * para que el dia que exista un proceso del servidor pueda usar las
 * mismas reglas en vez de reinventarlas.
 */

const MINUTOS = 60000

/** "08:30" -> {hora: 8, minuto: 30}. Sin hora valida, medianoche. */
const partirHora = (texto) => {
  const [hora, minuto] = String(texto || "")
    .split(":")
    .map((parte) => Number.parseInt(parte, 10))

  return {
    hora: Number.isFinite(hora) ? Math.min(23, Math.max(0, hora)) : 0,
    minuto: Number.isFinite(minuto) ? Math.min(59, Math.max(0, minuto)) : 0,
  }
}

const conHora = (fecha, { hora, minuto }) => {
  const copia = new Date(fecha)

  copia.setHours(hora, minuto, 0, 0)

  return copia
}

/**
 * Proxima ejecucion posterior a `desde`.
 *
 * Se calcula en hora local a proposito: quien programa "todos los lunes a
 * las 8:00" lo dice en su hora, no en UTC.
 */
export const proximaEjecucion = (programacion = {}, desde = new Date()) => {
  const referencia = new Date(desde)
  const hora = partirHora(programacion.time)
  const frecuencia = String(programacion.frequency || "daily")

  // «UNA VEZ» (informes en segundo plano, 30-12-2026): despues de correr no
  // hay proxima, y la API la apaga.
  if (frecuencia === "once") return null

  if (frecuencia === "weekly") {
    const objetivo = Number.isFinite(Number(programacion.weekday))
      ? Number(programacion.weekday)
      : 1
    const proxima = conHora(referencia, hora)

    // Avanza hasta el proximo dia de la semana pedido. El `|| 7` cubre
    // el caso de hoy mismo pero con la hora ya pasada: sin el, quedaria
    // agendada para un instante anterior a la referencia.
    let dias = (objetivo - proxima.getDay() + 7) % 7

    if (dias === 0 && proxima <= referencia) dias = 7

    proxima.setDate(proxima.getDate() + dias)

    return proxima
  }

  if (frecuencia === "monthly") {
    const diaDelMes = Math.min(28, Math.max(1, Number(programacion.monthDay) || 1))
    const proxima = conHora(referencia, hora)

    proxima.setDate(diaDelMes)

    // Se topa en 28 para que "el 31" no se salte los meses cortos.
    if (proxima <= referencia) proxima.setMonth(proxima.getMonth() + 1)

    return proxima
  }

  const proxima = conHora(referencia, hora)

  if (proxima <= referencia) proxima.setDate(proxima.getDate() + 1)

  return proxima
}

/**
 * Rango de fechas que cubre el reporte, en formato "YYYY-MM-DD".
 *
 * Se calcula relativo al momento de la corrida: una programacion diaria
 * del "dia anterior" que corre el martes reporta el lunes.
 */
export const rangoDelReporte = (programacion = {}, ahora = new Date()) => {
  const comoTexto = (fecha) => {
    return [
      fecha.getFullYear(),
      String(fecha.getMonth() + 1).padStart(2, "0"),
      String(fecha.getDate()).padStart(2, "0"),
    ].join("-")
  }

  const hasta = new Date(ahora)
  const desde = new Date(ahora)

  // FECHAS FIJAS (informes en segundo plano): las que se pidieron.
  if (programacion.rangeType === "fixed" && programacion.fromDate && programacion.toDate) {
    return { desde: String(programacion.fromDate).slice(0, 10), hasta: String(programacion.toDate).slice(0, 10) }
  }

  switch (String(programacion.rangeType || "previous-day")) {
    case "last-7-days":
      desde.setDate(desde.getDate() - 7)
      hasta.setDate(hasta.getDate() - 1)
      break
    case "last-30-days":
      desde.setDate(desde.getDate() - 30)
      hasta.setDate(hasta.getDate() - 1)
      break
    case "current-month":
      desde.setDate(1)
      break
    default:
      // dia anterior
      desde.setDate(desde.getDate() - 1)
      hasta.setDate(hasta.getDate() - 1)
  }

  return { desde: comoTexto(desde), hasta: comoTexto(hasta) }
}

/**
 * Programaciones que ya deberian haber corrido.
 *
 * Una sin `nextRunAt` se considera vencida: es una recien creada, y la
 * alternativa seria que no corriera nunca hasta que alguien la editara.
 *
 * El margen evita correr dos veces por diferencias de reloj entre el
 * navegador y el servidor.
 */
export const programacionesVencidas = (programaciones = [], ahora = new Date()) => {
  const limite = new Date(ahora.getTime() + MINUTOS)

  return programaciones.filter((programacion) => {
    if (programacion.active === false) return false

    if (!programacion.nextRunAt) return true

    const proxima = new Date(programacion.nextRunAt)

    return !Number.isNaN(proxima.getTime()) && proxima <= limite
  })
}
