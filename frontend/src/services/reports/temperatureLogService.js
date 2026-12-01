/**
 * Registro de temperatura: trae, arma y genera EL archivo.
 *
 * Mismo camino único que los otros informes: se genera una vez, la
 * pantalla muestra esos bytes y la descarga entrega los mismos.
 *
 * Es el primero que se pide POR VEHICULO: sin equipos elegidos el
 * servidor toma todos los que el usuario puede ver, y para un período
 * largo eso choca contra el tope de 250.000 lecturas, que es lo que
 * tiene que pasar.
 */

import { conEquipos, periodoConVehiculos } from "../../utils/reports/vehiculosDelInforme.js"
import { formatearEmision, formatearFechaHoraCorta } from "../../utils/formatoHora.js"
import {
  buildTemperatureLogModel,
  buildTemperatureLogObservations,
} from "../../utils/reports/temperature/temperatureLogModel.js"
import { nombreDeArchivo } from "./dailyKmReportService.js"
import { empresaActiva } from "./empresaActiva.js"

export const TIPO_DE_REPORTE = "Registro de temperatura"

const n0 = (valor) =>
  new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 }).format(Number(valor) || 0)

/* "2026-10-02" -> "02-10-2026". La fecha de la base YA es un día de
 * Chile: pasarla por `new Date()` la toma como medianoche UTC. */
const fechaDeDia = (v) => {
  const texto = String(v || "").slice(0, 10)
  const [a, m, d] = texto.split("-")

  return a && m && d ? `${d}-${m}-${a}` : texto
}

const soloFecha = (v) => {
  if (!v) return ""
  if (v instanceof Date) {
    const p = (n) => String(n).padStart(2, "0")
    return `${v.getFullYear()}-${p(v.getMonth() + 1)}-${p(v.getDate())}`
  }
  return String(v).slice(0, 10)
}

/** Los días del período, contados sobre las fechas y no sobre relojes. */
const diasDelPeriodo = (desde, hasta) => {
  const a = soloFecha(desde)
  const b = soloFecha(hasta)
  if (!a || !b) return 1
  const uno = Date.UTC(...a.split("-").map(Number).map((v, i) => (i === 1 ? v - 1 : v)))
  const otro = Date.UTC(...b.split("-").map(Number).map((v, i) => (i === 1 ? v - 1 : v)))

  return Math.max(1, Math.round((otro - uno) / 86400000) + 1)
}

/**
 * Los vehículos que miden temperatura, para elegirlos al pedir.
 *
 * Es el primer informe que se pide por vehículo, así que la pantalla
 * necesita la lista. Sale del servidor y no de los activos cargados:
 * "mide temperatura" es una propiedad de lo que el equipo reportó en
 * los últimos sesenta días, no de la ficha.
 */
export const traerEquiposConTemperatura = async ({ empresa } = {}) => {
  const query = new URLSearchParams()
  const id = empresa || empresaActiva()
  if (id) query.set("empresa", id)

  const { pedirAutenticado } = await import("../auth/apiAuthAdapter.js")
  const d = await pedirAutenticado(`/api/informes/temperatura/equipos?${query}`)

  /*
   * SIN `equipos` NO ES UNA RESPUESTA, es un error: hay que fallar y no
   * devolver una lista vacía. Quien llama esconde los activos que no
   * están en la lista, así que una lista vacía por una respuesta rota
   * esconde la flota entera y deja el informe sin vehículos que elegir
   * -- que es como se vio en la prueba de Firefox del 09-10-2026.
   *
   * Un tenant que de verdad no mide temperatura devuelve `equipos: []`,
   * y eso SÍ es una respuesta: ahí no hay nada que ofrecer.
   */
  if (!Array.isArray(d?.equipos)) {
    throw new Error("La lista de vehículos con sonda llegó sin `equipos`")
  }

  return d.equipos
}

/**
 * CUANTAS LECTURAS TIENE ESE PEDIDO, antes de pedirlo.
 *
 * El formulario la consulta cada vez que cambian las fechas o los
 * vehículos. Es un `count(*)` sobre el índice --28 ms medidos para la
 * semana entera de los doce equipos con sonda-- así que se puede
 * llamar seguido.
 *
 * Existe porque hasta el 09-10-2026 la única forma de enterarse del
 * volumen era generar el informe, y con 204.246 lecturas eso congelaba
 * la pestaña: Firefox no terminó en 100 segundos.
 */
export const estimarRegistroTemperatura = async ({
  desde, hasta, equipos = [], empresa,
} = {}) => {
  const d1 = soloFecha(desde)
  const d2 = soloFecha(hasta)
  if (!d1 || !d2) return null

  const query = new URLSearchParams({ desde: d1, hasta: d2 })
  const ids = (equipos || []).map((e) => String(e).trim()).filter(Boolean)
  if (ids.length) query.set("equipos", ids.join(","))
  const id = empresa || empresaActiva()
  if (id) query.set("empresa", id)

  const { pedirAutenticado } = await import("../auth/apiAuthAdapter.js")

  return pedirAutenticado(`/api/informes/registro-temperatura/estimacion?${query}`)
}

export const traerRegistroTemperatura = async ({
  desde, hasta, equipos = [], minimo = null, maximo = null, empresa,
} = {}) => {
  const d1 = soloFecha(desde)
  const d2 = soloFecha(hasta)
  if (!d1 || !d2) throw new Error("El informe necesita un período con inicio y fin")

  const query = new URLSearchParams({ desde: d1, hasta: d2 })
  const ids = (equipos || []).map((e) => String(e).trim()).filter(Boolean)
  if (ids.length) query.set("equipos", ids.join(","))
  /* El rango viaja SOLO si están los dos: un mínimo sin máximo no es
   * medio rango, es un pedido incompleto. */
  if (minimo !== null && minimo !== undefined && minimo !== ""
      && maximo !== null && maximo !== undefined && maximo !== "") {
    query.set("minimo", String(minimo))
    query.set("maximo", String(maximo))
  }
  const id = empresa || empresaActiva()
  if (id) query.set("empresa", id)

  const { pedirAutenticado } = await import("../auth/apiAuthAdapter.js")

  return pedirAutenticado(`/api/informes/registro-temperatura?${query}`)
}

export const buildTemperatureLogReport = async ({
  desde, hasta, equipos = [], minimo = null, maximo = null, empresa,
  clientLabel = "", respuesta = null, ahora = new Date(),
} = {}) => {
  const d = respuesta
    || (await traerRegistroTemperatura({ desde, hasta, equipos, minimo, maximo, empresa }))

  const model = buildTemperatureLogModel({
    vehiculos: d.vehiculos || [],
    totales: d.totales || null,
    rangoPedido: d.rangoPedido || null,
    desde: d.desde || desde,
    hasta: d.hasta || hasta,
  })

  const t = model.totals
  const report = {
    version: "registro",
    title: "Registro de temperatura",
    tipoLabel: TIPO_DE_REPORTE,
    periodLabel: periodoConVehiculos(`${fechaDeDia(d.desde || desde)} al ${fechaDeDia(d.hasta || hasta)}`, d.vehiculosDelInforme),
    desdeLabel: `${fechaDeDia(d.desde || desde)} 00:00`,
    hastaLabel: `${fechaDeDia(d.hasta || hasta)} 23:59`,
    clientLabel,
    issuedAtLabel: formatearEmision(ahora),
    /* dd-mm-aaaa y 24 horas, hora de Chile, igual que todo el informe.
     * Sale del instante del informe y no de un `new Date()` adentro del
     * dibujo: la vista previa y la descarga son los MISMOS bytes. */
    generadoLabel: formatearFechaHoraCorta(ahora),
    issuedAt: ahora,
    /*
     * EL LARGO DEL PERIODO EN SEGUNDOS, que es la escala del eje de
     * tiempo del gráfico. Sale de las fechas y no de la primera y la
     * última lectura: si un equipo dejó de reportar a mitad del
     * período, el gráfico tiene que mostrar ese vacío y no estirarse.
     *
     * Lo manda el servidor, que es quien sabe cuántos segundos tiene de
     * verdad: el día del cambio de hora de Chile tiene 23 o 25 horas, y
     * multiplicar días por 86.400 correría el último punto. La cuenta
     * local queda de respaldo para una respuesta vieja sin el campo.
     */
    segundosDelPeriodo: Number(d.segundos)
      || diasDelPeriodo(d.desde || desde, d.hasta || hasta) * 86400,
    subtitle:
      `${t.vehiculos} ${t.vehiculos === 1 ? "vehículo" : "vehículos"} · ` +
      `${t.sondas} ${t.sondas === 1 ? "sonda" : "sondas"} · ` +
      `${n0(t.filas)} ${t.filas === 1 ? "lectura" : "lecturas"}`,
    filename: nombreDeArchivo(
      "registro_temperatura", d.desde || desde, d.hasta || hasta, "lecturas",
    ),
    model,
  }

  report.observations = buildTemperatureLogObservations(model)

  return report
}
