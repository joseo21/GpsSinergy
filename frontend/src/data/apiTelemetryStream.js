/**
 * Stream de telemetria real.
 *
 * Reemplaza a createApiTelemetryStream manteniendo la misma firma, los
 * mismos metodos y EL MISMO FORMATO DE SALIDA, para que useFleetTelemetry
 * y los componentes no cambien mas que el import.
 *
 * El mock emite cada dato con varios alias (speed y velocidad, ignition e
 * ignicion y contacto, odometer y odometro) porque distintos componentes
 * lo leen distinto. Se replican todos: quitar uno rompe una vista y no se
 * nota hasta que alguien la abre.
 *
 * Diferencias de fondo con el mock:
 *   - El mock inventa posiciones cada intervalMs. Este recibe posiciones
 *     reales por WebSocket cuando el equipo reporta, las acumula y las
 *     entrega en lotes en cada tick. Con 2000 equipos eso evita saturar
 *     al navegador.
 *   - El backend identifica por IMEI, el frontend por id de activo. El
 *     indice de abajo hace la traduccion.
 *
 * Configuracion, en frontend/.env.local:
 *   VITE_API_BASE=https://gps.sinergychile.cl
 */

import { avisarPedido } from "../utils/red/pedidoCortado.js"
import { crearAvisoDeAlcance } from "../utils/activos/alcanceDelMapa.js"

const DEFAULT_INTERVAL_MS = 1000
const DEFAULT_BATCH_SIZE = 25
const RECONNECT_BASE_MS = 1000
const RECONNECT_MAX_MS = 30000

const API_BASE = (import.meta.env?.VITE_API_BASE || "").replace(/\/$/, "")

const TELEMETRY_STATUS = {
  MOVING: "moving",
  IDLE: "idle",
  STOPPED: "stopped",
  OFFLINE: "offline",
  // Sin ningun paquete (11-12-2026): ni en linea ni offline. Lo decide la
  // API con la misma regla (`fila_a_activo`).
  NEVER: "nunca",
}

const normalizeId = (value) => String(value ?? "")

/**
 * A numero, o el fallback. LO QUE NO PUEDE HACER ES INVENTAR UN CERO.
 *
 * `Number(null)` es 0 y `Number("")` tambien, y los dos pasan
 * `Number.isFinite`. Asi, un equipo que NO REPORTA voltaje salia con 0,0 V
 * -- indistinguible de una bateria muerta -- y uno sin satelites salia con
 * 0 satelites. El dato que falta y el dato que vale cero son cosas
 * distintas y la pantalla tiene que poder distinguirlas.
 *
 * Es el mismo error que ya aparecio en el modelo de combustible y en los
 * graficos de Excel: descartar null, undefined y "" ANTES de `Number()`.
 */
const numero = (value, fallback = null) => {
  if (value === null || value === undefined || value === "") return fallback

  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

const redondear = (value, decimales = 1) => {
  const n = numero(value)
  return n === null ? null : Number(n.toFixed(decimales))
}

const formatKilometers = (km) => (km === null ? "-" : `${km.toLocaleString("es-CL")} km`)
const formatHours = (h) => (h === null ? "-" : `${h.toLocaleString("es-CL")} h`)
const formatPercent = (p) => (p === null ? "-" : `${Math.round(p)}%`)

const wsUrl = () => {
  const base = API_BASE || window.location.origin
  return `${base.replace(/^http/, "ws")}/ws/live`
}

/** Campos por los que un activo del frontend puede corresponderse con un
 *  equipo del backend. Ampliar si el modelo de activo usa otro nombre. */
const clavesDeEquipo = (activo) =>
  [
    activo?.imei,
    activo?.deviceId,
    activo?.dispositivo,
    activo?.equipo,
    activo?.device?.imei,
    activo?.patente,
    activo?.patent,
  ]
    .map(normalizeId)
    .filter(Boolean)

/** Prefijo de las columnas dinamicas armadas desde io_definitions. */
export const DEVICE_VARIABLE_PREFIX = "io:"

/**
 * Los `_raw` son el mismo dato sin escalar y las claves puramente
 * numericas son AVL sin nombrar; ninguno sirve como columna.
 */
const esVariableUtil = (clave) => {
  return Boolean(clave) && !clave.endsWith("_raw") && !/^\d+$/.test(clave)
}

/**
 * Deja las variables del equipo como claves `io:<nombre>` al lado de los
 * campos ya formateados. Se usa tanto para las posiciones del historial
 * como para el estado actual de cada activo, que llega por otro camino.
 */
export const aplanarVariablesDeEquipo = (io = {}) => {
  const plano = {}

  Object.keys(io).forEach((clave) => {
    if (!esVariableUtil(clave)) return
    plano[`${DEVICE_VARIABLE_PREFIX}${clave}`] = io[clave]
  })

  return plano
}

/**
 * Traduce una posicion del backend al formato exacto de buildTelemetryReport.
 * Es el unico punto de traduccion: si cambia el contrato de la API, se
 * corrige aca y en ningun otro lado.
 *
 * `online` se puede forzar porque las filas de /api/history no lo traen:
 * ahi cada punto es un reporte que el equipo efectivamente mando, asi que
 * el estado lo deciden ignicion y movimiento. Sin forzarlo, todo el
 * historial quedaria marcado "offline" y los reportes darian cero
 * movimiento.
 */
export const mapearPosicion = (pos, activoId, opciones = {}) => {
  const io = pos.io_extra || {}
  const online = opciones.online === undefined ? Boolean(pos.online) : Boolean(opciones.online)
  const encendido = pos.ignition === true
  const enMovimiento = pos.movement === true || numero(pos.speed, 0) > 2

  let estado = pos.ts ? TELEMETRY_STATUS.OFFLINE : TELEMETRY_STATUS.NEVER
  if (online && pos.ts) {
    if (enMovimiento) estado = TELEMETRY_STATUS.MOVING
    else if (encendido) estado = TELEMETRY_STATUS.IDLE
    else estado = TELEMETRY_STATUS.STOPPED
  }

  const velocidadCruda = numero(pos.speed)
  const velocidad = velocidadCruda === null ? null : Math.round(velocidadCruda)
  const odometroKm = pos.odometer_m == null ? null : redondear(pos.odometer_m / 1000, 1)
  const fuelPercent = numero(pos.fuel_level)

  // gsm_signal viene 0-5 del Teltonika; el frontend lo trata como porcentaje.
  // Sin senal reportada es null y no 0: cero es "sin cobertura", que es un
  // dato, no la ausencia de uno.
  const senalCruda = numero(pos.gsm_signal)
  const gpsSignal = senalCruda === null ? null : Math.round(senalCruda * 20)

  // El adaptador CAN informa el trabajo del motor en minutos.
  const horasTotal =
    io.can_engine_worktime == null ? null : redondear(io.can_engine_worktime / 60, 2)

  const canRpm = numero(io.can_engine_rpm)
  const canEngineTemp = numero(io.can_engine_temp)
  const canEngineLoad = numero(io.can_engine_load)
  const offline = estado === TELEMETRY_STATUS.OFFLINE || estado === TELEMETRY_STATUS.NEVER

  return {
    id: activoId,
    // useActivosTelemetrySync tambien resuelve el activo por estos:
    assetId: activoId,
    deviceId: normalizeId(pos.imei),
    patente: pos.patente || undefined,

    lat: pos.lat,
    lng: pos.lon,
    estado,
    heading: Math.round(numero(pos.angle, 0)),

    ignition: encendido,
    ignicion: encendido,
    contacto: encendido,
    digitalInput1: encendido,
    digitalInput2: offline ? false : Boolean(io.digital_input_2),
    input1: encendido,
    input2: offline ? false : Boolean(io.digital_input_2),

    speed: velocidad,
    // Sin "null km/h": si no hay velocidad se dice que no hay.
    velocidad: velocidad === null ? "-" : `${velocidad} km/h`,
    velocidad_kmh: velocidad,

    odometro: formatKilometers(odometroKm),
    odometer: odometroKm,
    /*
     * DE DONDE SALE ESE NUMERO. En un equipo con CAN el odometro es el
     * del TABLERO y no el contador propio del GPS, y la diferencia no es
     * un detalle: en HWFY29 son 381.036 km contra 906.280. La decision la
     * toma el servidor (`device_state.odometro_fuente`); aca solo viaja,
     * porque un numero que cambia de un dia para otro sin decir por que
     * se lee como un error.
     */
    odometroFuente: pos.odometro_fuente || "equipo",
    horometroTotal: formatHours(horasTotal),
    horometroDiario: "-", // sin equivalente directo en el equipo
    engineHours: horasTotal,
    engineHoursDaily: null,

    combustible: formatPercent(fuelPercent),
    fuelPercent,
    combustibleNivel: fuelPercent,

    gpsSignal,
    gpsSignalLabel: formatPercent(gpsSignal),
    gpsSatellites: numero(pos.sats),
    gpsFix: pos.gps_valid ? "Fix 3D" : "Sin fix",

    canStatus: offline ? "Sin datos" : "OK",
    canRpm,
    canEngineTemp,
    canBatteryVoltage: numero(pos.ext_voltage),
    canEngineLoad,
    canThrottle: numero(io.can_pedal_position),
    canFuelRate: numero(io.can_fuel_rate),
    canFuelUsed: numero(io.can_fuel_consumed),
    canOilPressure: numero(io.can_oil_pressure),
    canAdBlueLevel: numero(io.can_adblue_level),
    canDtcCount: numero(io.dtc_errors),
    // Sin esto, un equipo sin CAN reventaba en `null.toLocaleString()`.
    canSummary: offline
      ? "Sin datos"
      : canRpm === null && canEngineTemp === null && canEngineLoad === null
        ? "Sin datos CAN"
        : `RPM ${canRpm === null ? "-" : canRpm.toLocaleString("es-CL")} / ` +
          `${canEngineTemp === null ? "-" : canEngineTemp} C / ` +
          `${canEngineLoad === null ? "-" : canEngineLoad}%`,

    timestamp: pos.ts,
    lastReport: pos.ts,
    lastReportAt: pos.ts,
    reportedAt: pos.ts,

    // Variables crudas del equipo, tal como las nombro y escalo
    // resolver_io() contra io_definitions al ingestar. Los campos de
    // arriba son una seleccion ya formateada; esto es todo lo que el
    // equipo reporto, para que la tabla pueda ofrecerlo como columna.
    ioExtra: io,
    // Aplanado con prefijo para que getCellValue lo resuelva por su
    // fallback `row[column.key]` sin logica nueva.
    ...aplanarVariablesDeEquipo(io),
  }
}

/**
 * UNA FILA DE /api/history (o de /internal/history) COMO PUNTO DEL HISTORIAL.
 * La usan el navegador (`apiHistoryService`) y el generador de informes
 * programados (`reportes/index.mjs`): con una traduccion en cada lado, el
 * mismo recorrido daba otro informe segun quien lo armara.
 *
 * - `online` forzado: cada fila es un reporte que el equipo mando.
 * - EL FIX (11-12-2026): las dos rutas FILTRAN por `gps_valid` y no lo
 *   devuelven, asi que toda fila que llega tiene fix. Sin decirlo,
 *   `mapearPosicion` la marcaba «Sin fix»: la velocidad maxima del
 *   itinerario y del informe de recorrido decia 0 km/h y la columna
 *   «Fix GPS», «Sin fix».
 * - el IMEI y la patente se reinyectan: la fila no los trae (se consulto
 *   por el IMEI) y `mapearPosicion` usa el IMEI como deviceId.
 */
export const puntoDeHistorial = (fila, { activoId, imei, patente } = {}) =>
  mapearPosicion({ ...fila, gps_valid: fila?.gps_valid ?? true, imei, patente }, activoId, { online: true })

/**
 * SI UN DATO DEL VIVO SE ACEPTA, dado el que ya se tiene (11-12-2026).
 *
 * - Uno MAS VIEJO no: los equipos descargan buffers al reconectar, y un
 *   lote de ayer mandaria el vehiculo al pasado en el mapa.
 * - Uno MAS NUEVO si.
 * - Uno con el MISMO instante, solo si cambio si esta en linea. Es el caso
 *   del equipo que SE CALLA: no manda nada, su ultimo paquete es el mismo,
 *   y lo unico que cambia es que la API ya lo cuenta offline (pasaron
 *   `sin_reportar.OFFLINE_MINUTOS`). Hasta esa fecha se descartaba, y una
 *   pestana de Flota abierta 12 minutos decia 12 Offline donde habia 29.
 */
export const debeAceptar = (previo, pos) => {
  if (!previo?.timestamp || !pos?.ts) return true
  const nuevo = Date.parse(pos.ts)
  const viejo = Date.parse(previo.timestamp)
  if (!Number.isFinite(nuevo) || !Number.isFinite(viejo)) return true
  if (nuevo !== viejo) return nuevo > viejo
  if (pos.online === undefined) return false
  const estabaEnLinea = previo.estado !== TELEMETRY_STATUS.OFFLINE && previo.estado !== TELEMETRY_STATUS.NEVER
  return Boolean(pos.online) !== estabaEnLinea
}

/** El stream en vivo si recibe `online` del backend. */
const mapearUpdate = (pos, activoId) => mapearPosicion(pos, activoId)

// Cada cuanto se vuelve a pedir el estado (Online/Offline) de la flota: el
// mismo ritmo con que la API recalcula su cache (`LIVE_REFRESH_S`).
export const REFRESCO_ESTADO_MS = 60 * 1000

// «company-001» -> 1; sin empresa en la ruta, nada (la API usa la primera).
const tenantDeLaRuta = () => {
  if (typeof window === "undefined") return null
  const partes = String(window.location?.pathname || "").split("/")
  const i = partes.indexOf("app")
  const n = i >= 0 ? Number(String(partes[i + 1] || "").replace(/\D/g, "")) : NaN
  return Number.isFinite(n) && n > 0 ? n : null
}

export const createApiTelemetryStream = ({
  activos = [],
  intervalMs = DEFAULT_INTERVAL_MS,
  batchSize = DEFAULT_BATCH_SIZE,
  getPriorityIds = null,
  onBatch = () => {},
  // La empresa de la DIRECCION (19-11-2026): estaba fija en 1, asi que la
  // Flota de cualquier otra empresa pedia el vivo de Sinergy Interno, y un
  // usuario sin acceso a ella recibia 403.
  tenantId = tenantDeLaRuta(),
} = {}) => {
  const telemetryState = new Map() // id de activo -> ultimo update
  const indiceEquipos = new Map() // imei o patente -> id de activo
  const pendientes = new Map() // updates aun no entregados

  let timerId = null
  let socket = null
  let reconnectMs = RECONNECT_BASE_MS
  let reconnectTimer = null
  let corriendo = false
  let refrescoTimer = null

  /*
   * El alcance del mapa. La logica vive en `alcanceDelMapa.js` para poder
   * probar el rebote sin levantar un socket ni HTTP.
   */
  const aviso = crearAvisoDeAlcance({ getSocket: () => socket })
  const setAlcance = (caja) => aviso.programar(caja)

  const reconstruirIndice = (lista = []) => {
    indiceEquipos.clear()
    lista.forEach((activo) => {
      const id = normalizeId(activo?.id)
      if (!id) return
      clavesDeEquipo(activo).forEach((clave) => {
        if (!indiceEquipos.has(clave)) indiceEquipos.set(clave, id)
      })
    })
  }

  const replaceSnapshot = (nextActivos = []) => {
    telemetryState.clear()
    nextActivos.forEach((activo) => {
      const id = normalizeId(activo?.id)
      if (id) telemetryState.set(id, { id })
    })
    reconstruirIndice(nextActivos)
  }

  const updateSnapshot = (nextActivos = []) => {
    const vigentes = new Set()
    nextActivos.forEach((activo) => {
      const id = normalizeId(activo?.id)
      if (!id) return
      vigentes.add(id)
      if (!telemetryState.has(id)) telemetryState.set(id, { id })
    })
    Array.from(telemetryState.keys()).forEach((id) => {
      if (!vigentes.has(id)) telemetryState.delete(id)
    })
    reconstruirIndice(nextActivos)
  }

  const registrar = (pos) => {
    const activoId =
      indiceEquipos.get(normalizeId(pos?.imei)) || indiceEquipos.get(normalizeId(pos?.patente))

    // Equipo que reporta pero no esta en el universo autorizado del
    // usuario: se ignora en silencio, no es un error.
    if (!activoId) return

    const previo = telemetryState.get(activoId)
    // Los equipos descargan buffers viejos al reconectar. Sin esta guarda
    // un lote con datos de ayer manda el vehiculo al pasado en el mapa.
    // y la regla del mismo instante (el equipo que se calla), en `debeAceptar`.
    if (!debeAceptar(previo, pos)) return

    const update = mapearUpdate(pos, activoId)
    telemetryState.set(activoId, update)
    pendientes.set(activoId, update)
  }

  const generateBatch = () => {
    if (!pendientes.size) return []

    const prioritarios =
      typeof getPriorityIds === "function"
        ? new Set((getPriorityIds() || []).map(normalizeId))
        : new Set()

    const ordenados = Array.from(pendientes.values()).sort((a, b) => {
      return (prioritarios.has(a.id) ? 0 : 1) - (prioritarios.has(b.id) ? 0 : 1)
    })

    const lote = ordenados.slice(0, batchSize)
    lote.forEach((update) => pendientes.delete(update.id))
    return lote
  }

  const tick = () => {
    const lote = generateBatch()
    if (lote.length) onBatch(lote)
    return lote
  }

  /**
   * La primera carga, por el mismo camino que el resto de la aplicacion.
   *
   * Hacia `fetch` crudo. El token de acceso dura quince minutos, asi que
   * una pestana abierta mas que eso empezaba a recibir 401 y NADIE
   * refrescaba: el mapa se quedaba sin posiciones para siempre, llenando
   * la consola cada pocos segundos. Todo lo demas se recuperaba solo
   * porque pasa por `pedirAutenticado`, que refresca y reintenta.
   *
   * Devuelve si se pudo cargar, porque conectar el socket con la sesion
   * vencida es repetir el mismo 401 con otro protocolo.
   */
  const cargaInicial = async () => {
    try {
      const { pedirAutenticado } = await import("../services/auth/apiAuthAdapter.js")
      const lista = (await pedirAutenticado(tenantId ? `/api/live?tenant_id=${tenantId}` : "/api/live")) || []

      lista.forEach(registrar)
      // La primera carga se entrega completa, sin recortar por batchSize:
      // el mapa tiene que dibujarse entero de una sola vez.
      const inicial = Array.from(pendientes.values())
      pendientes.clear()
      if (inicial.length) onBatch(inicial)

      return true
    } catch (error) {
      avisarPedido("[telemetria] carga inicial fallo:", error, "warn")

      return false
    }
  }

  /*
   * EL ESTADO SE VUELVE A PEDIR CADA MINUTO (11-12-2026). El WebSocket solo
   * trae PAQUETES, y un equipo que se calla no manda ninguno: nada le decia
   * a la pantalla que habia pasado a Offline. /api/live sale de la cache
   * de Redis (la API la recalcula cada 60 s), asi que es barato; entra por
   * `registrar`, que solo deja pasar lo que cambio.
   */
  const refrescarEstado = async () => {
    if (!corriendo) return
    try {
      const { pedirAutenticado } = await import("../services/auth/apiAuthAdapter.js")
      const lista = (await pedirAutenticado(tenantId ? `/api/live?tenant_id=${tenantId}` : "/api/live")) || []
      lista.forEach(registrar)
    } catch (error) {
      avisarPedido("[telemetria] no se pudo refrescar el estado:", error, "warn")
    }
  }

  const programarReconexion = () => {
    if (!corriendo || reconnectTimer) return
    // Espera creciente: si el backend esta caido, no se lo castiga con un
    // socket nuevo cada segundo.
    reconnectTimer = window.setTimeout(async () => {
      reconnectTimer = null

      /*
       * Antes de reabrir el socket se vuelve a pedir el estado por HTTP.
       * Eso hace dos cosas: repuebla el mapa con lo que paso mientras no
       * habia conexion, y -- lo importante -- pasa por el refresco de
       * token. Reintentar solo el socket con un token vencido es un bucle
       * que no sale nunca.
       */
      if (await cargaInicial()) conectar()
      else programarReconexion()
    }, reconnectMs)
    reconnectMs = Math.min(reconnectMs * 2, RECONNECT_MAX_MS)
  }

  const conectar = () => {
    if (!corriendo || socket) return
    try {
      socket = new WebSocket(wsUrl())
    } catch (error) {
      avisarPedido("[telemetria] no se pudo abrir el socket:", error, "warn")
      programarReconexion()
      return
    }
    socket.onopen = () => {
      reconnectMs = RECONNECT_BASE_MS
      // El servidor arranca sin alcance y manda todo. Reenviar el ultimo
      // restaura el filtro Y trae la foto de lo que se esta mirando, que es
      // lo que evita que el mapa quede vacio tras una reconexion.
      aviso.enviarAhora()
    }
    socket.onmessage = (evento) => {
      try {
        registrar(JSON.parse(evento.data))
      } catch (error) {
        avisarPedido("[telemetria] mensaje ilegible:", error, "warn")
      }
    }
    socket.onclose = (evento) => {
      socket = null

      /*
       * 1008 es "policy violation": el servidor rechazo la sesion, no se
       * cayo. Reintentar con la misma credencial es un bucle; hay que
       * renovarla primero, y eso lo hace la carga por HTTP.
       */
      if (evento?.code === 1008) {
        console.warn("[telemetria] el socket rechazo la sesion; renovando")
        reconnectMs = RECONNECT_BASE_MS
      }

      programarReconexion()
    }
    socket.onerror = () => {
      if (socket) socket.close()
    }
  }

  const start = () => {
    if (corriendo) return
    corriendo = true
    // Si la carga inicial fallo por sesion vencida, `pedirAutenticado` ya
    // intento refrescar. Conectar igual seria abrir un socket con la
    // misma credencial que acaba de ser rechazada.
    cargaInicial().then((pudo) => {
      if (pudo) conectar()
      else programarReconexion()
    })
    timerId = window.setInterval(tick, intervalMs)
    refrescoTimer = window.setInterval(refrescarEstado, REFRESCO_ESTADO_MS)
  }

  const stop = () => {
    corriendo = false
    aviso.cancelar()
    if (timerId) {
      window.clearInterval(timerId)
      timerId = null
    }
    if (reconnectTimer) {
      window.clearTimeout(reconnectTimer)
      reconnectTimer = null
    }
    if (refrescoTimer) {
      window.clearInterval(refrescoTimer)
      refrescoTimer = null
    }
    if (socket) {
      socket.onclose = null
      socket.close()
      socket = null
    }
    pendientes.clear()
  }

  const isRunning = () => corriendo

  replaceSnapshot(activos)

  return {
    telemetryState,
    replaceSnapshot,
    updateSnapshot,
    generateBatch,
    tick,
    start,
    stop,
    isRunning,
    setAlcance,
  }
}
