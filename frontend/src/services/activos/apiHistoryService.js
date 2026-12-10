import { avisarPedido } from "../../utils/red/pedidoCortado.js"
import { pedirAutenticado } from "../auth/apiAuthAdapter.js"
import { mapearPosicion } from "../../data/apiTelemetryStream.js"

/**
 * Historial de telemetria contra GET /api/history.
 *
 * Por que existe: useTelemetryHistory NO es un historial. Es un buffer en
 * memoria que solo se llena con lo que llega por el WebSocket mientras la
 * pestana esta abierta, con tope de 1200 puntos por activo y recorte de
 * los mas viejos. Reportes, itinerarios y resumen del dia leian de ahi,
 * asi que al abrir la pagina no tenian nada y un rango de ayer salia
 * vacio aunque la base tuviera los datos.
 *
 * Este servicio no escribe en ese buffer a proposito. `getReportsForAsset`
 * se pasa como parametro tanto a buildAssetReportRows como al itinerario,
 * asi que alcanza con inyectar otro proveedor: no se toca el camino del
 * vivo ni su tope, y un reporte de 20 activos por 5000 puntos no desaloja
 * lo que el mapa esta mostrando.
 *
 * El backend identifica por IMEI y el frontend por id de activo; la
 * traduccion de campos es la misma `mapearPosicion` que usa el stream.
 */

/** Tope duro por activo y rango. Evita que un rango largo cuelgue la pestana. */
export const HISTORY_MAX_POINTS_PER_ASSET = 20000

const normalizeId = (value) => String(value ?? "").trim()

/** El IMEI es la clave del backend; se prueban los alias del activo. */
const imeiDeActivo = (activo) => {
  return [activo?.imei, activo?.deviceId, activo?.device?.imei].map(normalizeId).find(Boolean) || ""
}

const SOLO_FECHA = /^\d{4}-\d{2}-\d{2}$/

/**
 * Los selectores de reportes e itinerarios entregan "YYYY-MM-DD" armado
 * con getFullYear/getMonth/getDate, es decir en hora LOCAL. Pasar eso a
 * new Date() lo interpreta como UTC y en Chile corre el limite del dia
 * tres o cuatro horas: el reporte del lunes empezaria el domingo a las
 * 20:00. Agregar la hora explicita fuerza la lectura local.
 *
 * `finDeDia` cubre el otro lado: el backend filtra con `ts < hasta`, asi
 * que para incluir el ultimo dia completo hay que pedir hasta el
 * comienzo del dia siguiente.
 */
const aIso = (valor, { finDeDia = false } = {}) => {
  if (!valor) return ""

  let fecha

  if (valor instanceof Date) {
    fecha = new Date(valor.getTime())
  } else if (SOLO_FECHA.test(String(valor).trim())) {
    fecha = new Date(`${String(valor).trim()}T00:00:00`)
    if (finDeDia) fecha.setDate(fecha.getDate() + 1)
  } else {
    fecha = new Date(valor)
  }

  return Number.isNaN(fecha.getTime()) ? "" : fecha.toISOString()
}

/**
 * Cache por activo y rango. Volver a correr el mismo reporte, o cambiar
 * de pestana y volver, no vuelve a pedir nada. La clave incluye el rango
 * porque un rango distinto son datos distintos.
 */
const cache = new Map()

const claveDeCache = (imei, desde, hasta) => `${imei}|${desde}|${hasta}`

// Declarado ANTES de quien lo limpia: al reves funciona porque la
// limpieza es una funcion y no corre al cargar el modulo, pero es
// exactamente la forma de TDZ que ya dejo la vista en blanco una vez.
const cacheCobertura = new Map()

export const limpiarCacheDeHistorial = () => {
  cacheCobertura.clear()
  cache.clear()
}

/**
 * Trae y traduce el historial de un activo. Devuelve [] si el activo no
 * tiene IMEI o si el rango es invalido: sin datos es un resultado, no un
 * error, y el reporte debe poder salir vacio sin romperse.
 */
/**
 * Por que fallo el ultimo intento de traer el historial de un equipo, o
 * null si salio bien. Lo consulta la pantalla para decir "el archivo
 * esta ocupado" en vez de "no hay datos".
 */
const fallos = new Map()

export const traerHistorialDeActivo = async ({ activo, desde, hasta }) => {
  const imei = imeiDeActivo(activo)
  const desdeIso = aIso(desde)
  const hastaIso = aIso(hasta, { finDeDia: true })

  if (!imei || !desdeIso || !hastaIso) return []

  const clave = claveDeCache(imei, desdeIso, hastaIso)

  if (cache.has(clave)) return cache.get(clave)

  const consulta = new URLSearchParams({
    imei,
    desde: desdeIso,
    hasta: hastaIso,
    limite: String(HISTORY_MAX_POINTS_PER_ASSET),
  })

  try {
    const filas = (await pedirAutenticado(`/api/history?${consulta}`)) || []
    const activoId = normalizeId(activo?.id)

    // El IMEI se reinyecta porque /api/history no lo devuelve en cada
    // fila (se consulto por el) y mapearPosicion lo usa como deviceId.
    //
    // Y EL FIX (10-12-2026): /api/history FILTRA por `gps_valid` y saca la
    // columna de la respuesta, asi que toda fila que llega TIENE fix. Sin
    // decirlo, `mapearPosicion` la marcaba «Sin fix» y la velocidad maxima
    // del itinerario descartaba el recorrido entero: decia 0 km/h.
    const puntos = filas.map((fila) => {
      return mapearPosicion({ ...fila, gps_valid: fila.gps_valid ?? true, imei, patente: activo?.patente }, activoId, {
        online: true,
      })
    })

    cache.set(clave, puntos)
    fallos.delete(imei)

    return puntos
  } catch (e) {
    avisarPedido(`[historial] ${imei}: no se pudo cargar:`, e)
    // El motivo se guarda aparte: devolver [] y callarse hace que un
    // archivo ocupado se vea igual que un vehiculo que no reporto nada.
    fallos.set(imei, e)
    return []
  }
}

export const falloDeHistorial = (imei) => fallos.get(String(imei || "")) || null

/**
 * Cuantas filas HAY en total, cuando la respuesta llego al tope.
 *
 * Se pregunta solo si se corto: en el caso normal no se paga una
 * consulta de mas para confirmar lo obvio.
 */
export const totalDeHistorial = async ({ activo, desde, hasta, devueltas, limite }) => {
  if (!devueltas || devueltas < limite) return null

  const imei = imeiDeActivo(activo)
  const desdeIso = aIso(desde)
  const hastaIso = aIso(hasta, { finDeDia: true })

  if (!imei || !desdeIso || !hastaIso) return null

  try {
    const query = new URLSearchParams({
      desde: desdeIso, hasta: hastaIso, imei, limite: String(limite),
    })
    const r = await pedirAutenticado(`/api/history/cobertura?${query}`)

    return r?.filasTotales ?? null
  } catch {
    return null
  }
}

/**
 * Que parte del rango sigue en linea, cacheado por rango.
 *
 * Va en este archivo y no en otro porque este es el unico camino del
 * navegador hacia `/api/history`: quien pide datos de un rango puede
 * preguntar por el mismo rango sin agregar una dependencia nueva.
 */
export const coberturaDeRango = async ({ desde, hasta }) => {
  const desdeIso = aIso(desde)
  const hastaIso = aIso(hasta, { finDeDia: true })

  if (!desdeIso || !hastaIso) return { estado: "en-linea", mensaje: null }

  const clave = `${desdeIso}|${hastaIso}`

  if (!cacheCobertura.has(clave)) {
    const { consultarCoberturaHistorial } = await import(
      "../history/apiHistoryCoverage.js"
    )
    cacheCobertura.set(clave, await consultarCoberturaHistorial(desdeIso, hastaIso))
  }

  return cacheCobertura.get(clave)
}

/**
 * Precarga el historial de varios activos. Se hace por tandas y no todo
 * de una: un reporte de cien vehiculos abriria cien conexiones a la vez y
 * el navegador las encola igual, pero el backend recibe el golpe entero.
 */
export const precargarHistorial = async ({ assets = [], desde, hasta, tanda = 6 }) => {
  const pendientes = assets.filter((activo) => imeiDeActivo(activo))

  for (let i = 0; i < pendientes.length; i += tanda) {
    await Promise.all(
      pendientes.slice(i, i + tanda).map((activo) => {
        return traerHistorialDeActivo({ activo, desde, hasta })
      }),
    )
  }
}

/**
 * Proveedor sincrono con la firma que esperan buildAssetReportRows y el
 * itinerario. Hay que llamar antes a precargarHistorial: el calculo de
 * reportes es sincrono y no puede esperar una promesa.
 */
export const crearProveedorDeHistorial = ({ desde, hasta }) => {
  const desdeIso = aIso(desde)
  const hastaIso = aIso(hasta, { finDeDia: true })

  return (activo) => {
    const imei = imeiDeActivo(activo)

    if (!imei) return []

    return cache.get(claveDeCache(imei, desdeIso, hastaIso)) || []
  }
}
