import { idsConPrefijoDeUnaPeticion } from "./ids.js"

/**
 * Las respuestas de la API que necesita el bundle para arrancar y
 * generar los dos informes. Compartidas por la prueba y el explorador:
 * dos juegos de datos distintos serian dos escenarios distintos.
 */

const MODULOS = ["assets", "audit", "companies", "drivers", "geofences", "maintenance", "reports", "users"]
const FUNCIONES = {
  "assets-command": ["view", "execute"], "assets-itinerary": ["view", "export"],
  "assets-manage": ["view", "create", "edit", "delete"], "assets-view": ["view"],
  "audit-view": ["view", "export"], "companies-manage": ["view", "create", "edit", "delete"],
  "companies-view": ["view"],
  "drivers-manage": ["view", "create", "edit", "delete"], "drivers-view": ["view", "export"],
  "geofences-manage": ["view", "create", "edit", "delete"],
  "geofences-view": ["view"], "maintenance-manage": ["view", "create", "edit", "delete"],
  "maintenance-view": ["view"], "reports-execute": ["view", "execute", "export"],
  "reports-rules": ["view", "create", "edit", "delete"],
  "reports-templates": ["view", "create", "edit", "delete"], "reports-view": ["view"],
  "users-create": ["view", "create"], "users-edit": ["view", "edit"],
  "users-permissions": ["view", "edit"], "users-view": ["view"],
}

const permisos = Object.fromEntries(
  Object.entries(FUNCIONES).map(([f, acciones]) => [
    f, Object.fromEntries(acciones.map((a) => [a, true])),
  ]),
)

const USUARIO = {
  id: "user-001", dbId: 1, email: "prueba@sinergy.cl", username: "prueba@sinergy.cl",
  name: "Prueba Firefox", nombre: "Prueba", apellido: "Firefox", telefono: "",
  isPlatformAdmin: true, debeCambiarPassword: false,
  accesses: [{
    id: "platform-1", userId: "user-001", accessId: null,
    companyId: "company-001", applicationId: "app-001",
    tenantId: 1, companyName: "Sinergy Interno",
    role: "platform-admin", roleId: null, roleName: "Administrador de plataforma",
    status: "active", alcance: "todos",
    modules: MODULOS.map((m) => ({ moduleId: m, enabled: true })),
    functions: Object.entries(permisos).map(([functionId, p]) => ({
      functionId, enabled: true, permissions: p,
    })),
    scope: { type: "todos", assetIds: [], assetTagIds: [] },
    permissions: permisos,
  }],
}

/*
 * LOS EQUIPOS VAN CON POSICION desde el 22-10-2026. Sin `lat`/`lng` el
 * mapa los lista pero no los DIBUJA, asi que cualquier prueba de algo
 * que se ponga encima de un vehiculo --la marca de alertas, por
 * ejemplo-- mediria una pantalla sin vehiculos y pasaria sin ver nada.
 */
const EQUIPOS = [1, 2].map((i) => ({
  id: String(i), imei: `86512407200000${i}`, nombre: `Camión ${i}`,
  name: `Camión ${i}`, patente: `ABCD1${i}`, plate: `ABCD1${i}`,
  companyId: "company-001", tenantId: 1, assetType: "truck", tipo: "truck",
  modelo: "teltonika-fmc130", activo: true, estado: "detenido",
  lat: -33.45 + i * 0.01, lng: -70.66 + i * 0.01,
  metadata: {}, tags: [],
  // Una etiqueta con un camion, para la lista y detalle de Etiquetas
  // (paquete 5, 11-11-2026).
  assetTagIds: i === 1 ? ["1"] : [],
}))

const ETIQUETAS = [
  { id: "1", name: "Flota norte", companyId: "company-001", active: true },
  { id: "2", name: "Contratistas", companyId: "company-001", active: true },
]

const dia = (device_id, fecha, km) => ({
  device_id, fecha, vehiculo: `Camión ${device_id}`, patente: `ABCD1${device_id}`,
  km_gps: km, minutos_movimiento: 150, minutos_motor: 200, minutos_ralenti: 50,
  vel_max: 92, paquetes: 500, saltos_descartados: 0,
  direccion_ini: "Patio Maipú", direccion_fin: "Puerto San Antonio",
  lectura_efectiva: null, origen_de_lectura: "equipo",
})

const exceso = (device_id, fecha, gravedad, excedido) => ({
  device_id, vehiculo: `Camión ${device_id}`, patente: `ABCD1${device_id}`, fecha,
  inicio_ts: `${fecha}T14:00:00-03:00`, fin_ts: `${fecha}T14:05:00-03:00`,
  duracion_s: 300, limite_kmh: 90, vel_max: 90 + excedido,
  exceso_max_kmh: excedido, gravedad, km_recorridos: 8, cuenta: true,
})

const horasMotor = (device_id, fecha, over = {}) => ({
  device_id, fecha, vehiculo: `Camión ${device_id}`, patente: `ABCD1${device_id}`,
  minutos_motor: 480, minutos_ralenti: 120, minutos_hueco: 0,
  episodios_ralenti: 6, episodios_hueco: 0, ralenti_mas_largo_s: 1800,
  episodios_totales: 6, minutos_ralenti_resumen: 120,
  km_gps: 150, paquetes: 900, ...over,
})

const DIAS = []
const EXCESOS = []
const HORAS = []
for (const d of [1, 2]) {
  for (const f of ["2026-10-01", "2026-10-02", "2026-10-03"]) {
    DIAS.push(dia(d, f, 60 + d * 20))
    EXCESOS.push(exceso(d, f, d === 1 ? "grave" : "leve", d === 1 ? 28 : 6))
    HORAS.push(horasMotor(d, f, d === 2 ? { minutos_ralenti: 60, minutos_hueco: 40,
                                             minutos_ralenti_resumen: 60 } : {}))
  }
}
/* Uno con la ignicion pegada: asi la seccion de lo que va aparte existe. */
HORAS.push(horasMotor(9, "2026-10-01", {
  vehiculo: "Grúa", minutos_motor: 1300, minutos_ralenti: 1200,
  minutos_ralenti_resumen: 1200, km_gps: 0.3,
}))

/* Lo que devuelve cada ruta. Lo que no este aca sale vacio. */
/*
 * Consumo: tres vehiculos que cubren los tres casos que el informe
 * tiene que saber distinguir.
 *
 *   1  manda las DOS variables y coinciden
 *   2  manda una sola
 *   3  consume sin moverse y su nivel llega siempre en cero
 */
/* Sin patente, como ya no la manda /api/informes/consumo. */
const VEHICULOS_CAN = [
  { deviceId: 1, vehiculo: "SVZR80 CAN", assetType: "truck", capacidadEstanqueL: 300 },
  { deviceId: 2, vehiculo: "PDSC14 CAN", assetType: "truck", capacidadEstanqueL: null },
  { deviceId: 3, vehiculo: "YT4817 - CAN", assetType: "truck", capacidadEstanqueL: null },
]

const diaDeConsumo = (device_id, fecha, extra) => ({
  device_id, fecha,
  ts_fin: `${fecha}T23:59:00Z`,
  paquetes: 820,
  litros_total: 0, n_total: 0, resets_total: 0, pozos_total: 0,
  litros_consumed: 0, n_consumed: 0, resets_consumed: 0, pozos_consumed: 0,
  nivel_fin: null, nivel_ts: null, n_nivel: 0, nivel_min: null, nivel_max: null,
  km: 0,
  ...extra,
})

const CONSUMO = [
  diaDeConsumo(1, "2026-10-01", { litros_total: 229.5, n_total: 820, km: 543,
    nivel_fin: 54, nivel_ts: "2026-10-01T23:59:00Z", n_nivel: 820 }),
  diaDeConsumo(1, "2026-10-02", { litros_total: 538.0, n_total: 820, km: 1274,
    nivel_fin: 40, nivel_ts: "2026-10-02T23:59:00Z", n_nivel: 820 }),
  diaDeConsumo(1, "2026-10-03", { litros_total: 448.0, n_total: 820, km: 1061,
    nivel_fin: 30, nivel_ts: "2026-10-03T23:59:00Z", n_nivel: 820 }),
  diaDeConsumo(2, "2026-10-01", { litros_total: 212.0, n_total: 640,
    litros_consumed: 213.5, n_consumed: 640, km: 530,
    nivel_fin: 66, nivel_ts: "2026-10-01T23:59:00Z", n_nivel: 640 }),
  diaDeConsumo(2, "2026-10-02", { litros_total: 198.5, n_total: 640,
    litros_consumed: 199.0, n_consumed: 640, km: 497,
    nivel_fin: 48, nivel_ts: "2026-10-02T23:59:00Z", n_nivel: 640 }),
  diaDeConsumo(3, "2026-10-01", { litros_total: 24.0, n_total: 300, km: 6 }),
  diaDeConsumo(3, "2026-10-02", { litros_total: 18.5, n_total: 300, km: 4 }),
]

const CONSUMO_ANTES = [
  diaDeConsumo(1, "2026-09-28", { litros_total: 300.0, n_total: 820, km: 700 }),
  diaDeConsumo(1, "2026-09-29", { litros_total: 280.0, n_total: 820, km: 660 }),
]

const EVENTOS = [
  { deviceId: 1, tipo: "carga", desde: "2026-10-01T14:20:00Z",
    hasta: "2026-10-01T14:22:00Z", nivelIni: 30, nivelFin: 99,
    puntos: 69, minutos: 2, velMax: 0, lecturas: 3 },
  { deviceId: 2, tipo: "caida", desde: "2026-10-02T23:09:00Z",
    hasta: "2026-10-03T00:28:00Z", nivelIni: 62, nivelFin: 50,
    puntos: 12, minutos: 79, velMax: 0, lecturas: 2 },
]

/*
 * TEMPERATURA. Tres sondas que cubren los tres casos del informe:
 *   1-1  con rango propio, con una excursion y la puerta abierta
 *   1-2  SIN rango: se informa igual, sin excursiones
 *   2-1  con rango del pedido y un hueco de datos
 */
const SONDAS = [
  { deviceId: 1, sonda: 1, etiqueta: "Sonda delantera", minC: -2, maxC: 8,
    origenRango: "ficha", segundosMedido: 79200, segundosDentro: 72000,
    segundosFuera: 7200, segundosHueco: 0, lecturas: 400 },
  { deviceId: 1, sonda: 2, etiqueta: "", minC: null, maxC: null,
    origenRango: null, segundosMedido: 79200, segundosDentro: 0,
    segundosFuera: 0, segundosHueco: 0, lecturas: 400 },
  { deviceId: 2, sonda: 1, etiqueta: "Sonda única", minC: -25, maxC: -15,
    origenRango: "pedido", segundosMedido: 54000, segundosDentro: 50400,
    segundosFuera: 3600, segundosHueco: 25200, lecturas: 280 },
]

const horasDeSonda = (deviceId, sonda, base, dias) => {
  const filas = []
  for (let d = 0; d < dias; d += 1) {
    for (let h = 0; h < 24; h += 1) {
      // El hueco de la rampla desenganchada: el segundo dia de la 2-1.
      if (deviceId === 2 && d === 1) continue
      const paso = Math.sin((h / 24) * Math.PI * 2) * 3
      filas.push({
        deviceId, sonda,
        min: Number((base + paso - 0.6).toFixed(1)),
        max: Number((base + paso + 0.6).toFixed(1)),
        prom: Number((base + paso).toFixed(1)),
        lecturas: 60, segundos: 3600,
        fecha: `2026-10-0${d + 1}`, hh: h,
        ultima: `${String(h).padStart(2, "0")}:59:30`,
      })
    }
  }
  return filas
}

const HORAS_TEMP = [
  ...horasDeSonda(1, 1, 4, 3),
  ...horasDeSonda(1, 2, 12, 3),
  ...horasDeSonda(2, 1, -20, 3),
]

/*
 * LA GRILLA DEL REGISTRO, armada desde las mismas horas: 60 minutos, tres
 * dias, y el agujero del segundo dia del equipo 2 queda como agujero en
 * la grilla -- que es justo lo que el informe tiene que mostrar como
 * "sin datos" y lo que corta la linea del grafico.
 */
const MARCAS_TEMP = []
for (let d = 0; d < 3; d += 1) {
  for (let h = 0; h < 24; h += 1) {
    MARCAS_TEMP.push(`0${d + 1}-10-2026 ${String(h).padStart(2, "0")}:00`)
  }
}

const INTERVALOS_TEMP = {
  minutos: 60,
  marcas: MARCAS_TEMP,
  fin: "03-10-2026 23:59",
  filas: HORAS_TEMP.map((h) => ({
    deviceId: h.deviceId,
    sonda: h.sonda,
    i: (Number(h.fecha.slice(-1)) - 1) * 24 + h.hh,
    min: h.min,
    max: h.max,
    prom: h.prom,
  })),
  /* La puerta abierta en las dos horas de la excursion del equipo 1. */
  puerta: { 1: [15, 16] },
}

/*
 * EL REGISTRO DE LECTURAS: pocas marcas, con los tres casos que el
 * informe tiene que resolver -- una fila con las dos sondas, una con
 * una sola (la otra se completa con el valor en vigencia) y un hueco de
 * mas de media hora, despues del cual ya no se arrastra nada.
 */
const LECTURAS_REGISTRO = (() => {
  const marcas = []
  const segundos = []
  const s1 = []
  const s2 = []
  const empuja = (seg, a, b) => {
    const h = String(Math.floor(seg / 3600)).padStart(2, "0")
    const m = String(Math.floor((seg % 3600) / 60)).padStart(2, "0")
    const x = String(seg % 60).padStart(2, "0")
    const i = marcas.length
    marcas.push(`01-10-2026 ${h}:${m}:${x}`)
    segundos.push(seg)
    if (a !== null) s1.push([i, a])
    if (b !== null) s2.push([i, b])
  }
  for (let k = 0; k < 40; k += 1) {
    empuja(k * 10, k % 3 === 0 ? 4 + (k % 7) / 10 : null, 12 + (k % 5) / 10)
  }
  // El hueco: dos horas sin reportar. Cuando la serie vuelve, la sonda
  // 1 todavia no dice nada, y como su ultima lectura quedo a mas de
  // media hora el arrastre ya caduco: esas celdas son "sin dato", que
  // no es lo mismo que repetir el ultimo valor.
  for (let k = 0; k < 5; k += 1) empuja(7200 + k * 10, null, 12.2)
  for (let k = 5; k < 20; k += 1) empuja(7200 + k * 10, 9.4, 12.2)
  return { marcas, segundos, s1, s2 }
})()

/*
 * EL PEOR CASO DEL REGISTRO, con el volumen REAL de produccion.
 *
 * Son los 12 vehiculos con sonda que reportaron del 02 al 09-10-2026 y
 * sus filas de verdad, contadas en la base: 184.576 filas y 204.246
 * lecturas. No es un numero inventado para que duela -- es lo que pidio
 * el cliente el 09-10 cuando apreto "Seleccionar visibles" con los 103
 * activos y Firefox se quedo colgado.
 *
 * Va como FUNCION y no como constante: armarlo cuesta medio segundo y
 * ~200 MB, y las otras pruebas no lo necesitan.
 */
const PEOR_CASO = [
  ["HXHR49 - 330 - TEMP", 45157, 49372],
  ["JH3343 - 325 - CERRADURA", 28862, 31086],
  ["JH4658 - 322 - CERRADURA", 28703, 30877],
  ["LBDK81 - 214 - TEMP", 27741, 29936],
  ["JN9427 - 323 - CERRADURA", 18545, 20408],
  ["GRHY94 - 329 - TEMP", 8118, 8118],
  ["HXHS52 - 331 - CERRADURA", 5454, 8302],
  ["JC4388 - 308 - CERRADURA", 5480, 6791],
  ["THYP53 - TEMP", 4283, 4990],
  ["JK9126 - CERRADURA", 4281, 4281],
  ["JK9578 - CERRADURA", 3970, 5224],
  ["JH3344 - 326 - CERRADURA", 3982, 4861],
]

const SEGUNDOS_SEMANA = 7 * 86400

export const registroPeorCaso = ({ escala = 1 } = {}) => {
  const vehiculos = PEOR_CASO.map(([crudoNombre, crudoFilas, crudoLecturas], n) => {
    // `escala` sirve para CALIBRAR: con cuántas filas el navegador
    // todavía responde. El caso de la prueba es siempre el real, 1.
    const nombre = crudoNombre
    const filas = Math.max(2, Math.round(crudoFilas * escala))
    const lecturas = Math.max(filas, Math.round(crudoLecturas * escala))
    const marcas = new Array(filas)
    const segundos = new Array(filas)
    const s1 = []
    const s2 = []
    // Las lecturas que sobran de `filas` son las marcas donde hablaron
    // las DOS sondas: asi se reproduce la proporcion real, que en estos
    // equipos es de una sola sonda en nueve de cada diez filas.
    const dobles = lecturas - filas
    const paso = SEGUNDOS_SEMANA / filas
    for (let i = 0; i < filas; i += 1) {
      const seg = Math.round(i * paso)
      const d = new Date(Date.UTC(2026, 9, 2, 3, 0, 0) + seg * 1000)
      const dd = String(d.getUTCDate()).padStart(2, "0")
      const hh = String(d.getUTCHours()).padStart(2, "0")
      const mi = String(d.getUTCMinutes()).padStart(2, "0")
      const ss = String(d.getUTCSeconds()).padStart(2, "0")
      marcas[i] = `${dd}-10-2026 ${hh}:${mi}:${ss}`
      segundos[i] = seg
      const grados = Math.round((4 + 10 * Math.sin(i / 400) + (i % 7) / 10) * 10) / 10
      if (i % 2 === 0 || i < dobles) s1.push([i, grados])
      if (i % 2 === 1 || i < dobles) s2.push([i, Math.round((grados - 18) * 10) / 10])
    }
    return {
      deviceId: 100 + n,
      vehiculo: nombre,
      assetType: "trailer",
      sondas: [
        { sonda: 1, etiqueta: "Sonda 1", minC: null, maxC: null, origenRango: null,
          lecturas: s1.length, previa: null },
        { sonda: 2, etiqueta: "Sonda 2", minC: null, maxC: null, origenRango: null,
          lecturas: s2.length, previa: null },
      ],
      marcas, segundos, lecturas: { 1: s1, 2: s2 },
    }
  })

  return {
    desde: "2026-10-02", hasta: "2026-10-09", segundos: SEGUNDOS_SEMANA,
    vehiculos,
    totales: {
      lecturas: vehiculos.reduce(
        (t, v) => t + v.lecturas[1].length + v.lecturas[2].length, 0),
      filas: vehiculos.reduce((t, v) => t + v.marcas.length, 0),
      vehiculos: vehiculos.length,
    },
    rangoPedido: null,
  }
}

const EXCURSIONES = [
  { deviceId: 1, sonda: 1, sentido: "alta", desde: "2026-10-01T15:00:00Z",
    hasta: "2026-10-01T17:00:00Z", minutos: 120, pico: 11.4, lecturas: 120,
    puertaAbierta: true },
  { deviceId: 2, sonda: 1, sentido: "baja", desde: "2026-10-03T02:00:00Z",
    hasta: "2026-10-03T03:00:00Z", minutos: 60, pico: -27.8, lecturas: 60,
    puertaAbierta: false },
]

/*
 * QUE LEE Y QUE ESCRIBE UN SCRIPT, sacado del texto que se posteo. No es
 * el motor --el motor es Python y vive en la API-- pero alcanza para que
 * la pantalla reciba una respuesta COHERENTE CON LO QUE SE ESCRIBIO, que
 * es lo que el filtro de compatibles y el panel de variables necesitan.
 */
/*
 * EL CUERPO SE PARSEA COMO JSON, no se le pasa una expresion regular por
 * encima. El script viaja dentro de un JSON, asi que en el texto crudo
 * las comillas vienen ESCAPADAS --`var[\\"fuel_level\\"]`-- y una
 * expresion escrita contra `var["..."]` no casa con ninguna y devuelve
 * siempre el valor por defecto, en silencio. Costo una corrida.
 */
const guionDe = (cuerpo) => {
  try {
    return String(JSON.parse(String(cuerpo || "{}")).formula || "")
  } catch {
    return ""
  }
}

const leeDelScript = (cuerpo) => {
  const nombres = [...guionDe(cuerpo).matchAll(/(?:var|ficha)\["([a-z0-9_]+)"\]/g)]
    .map((m) => m[1])
  return nombres.length ? [...new Set(nombres)] : ["fuel_used"]
}

const escribeElScript = (cuerpo) => {
  const salidas = [...guionDe(cuerpo).matchAll(/out\["([a-z0-9_]+)"\]/g)]
    .map((m) => m[1])
  return salidas.length ? [...new Set(salidas)] : ["litros_usados"]
}

/*
 * ── EL RECORRIDO Y SUS ALERTAS ─────────────────────────────────────
 *
 * Para la prueba del itinerario con alertas hacen falta las dos cosas:
 * los puntos del recorrido (`/api/history`, que es de donde sale el
 * trazo) y las alertas del periodo (`/api/alertas`, con su posicion).
 *
 * LOS PUNTOS VAN CADA 30 SEGUNDOS y los tramos de las alertas caen
 * ADENTRO del recorrido a proposito: lo que la prueba mide es que el
 * tramo se corte bien, y con alertas fuera del recorrido todas caerian
 * al respaldo de la posicion guardada y pasaria sin medir nada.
 *
 * `lat`/`lon` en GRADOS, que es lo que devuelve `telemetry_v`.
 */
const DIA_ITINERARIO = "2026-10-02"
const T0_ITINERARIO = Date.parse(`${DIA_ITINERARIO}T12:00:00.000Z`)

const RECORRIDO = Array.from({ length: 80 }, (_, i) => {
  const ts = new Date(T0_ITINERARIO + i * 30000).toISOString()
  // Un tramo excedido entre el punto 20 y el 32, y otro entre el 50 y
  // el 56: son los dos que las alertas de abajo declaran.
  const rapido = (i >= 20 && i <= 32) || (i >= 50 && i <= 56)

  return {
    ts,
    lat: -33.45 + i * 0.002,
    lon: -70.66 + i * 0.0015,
    speed: rapido ? 96 + (i % 5) : 48 + (i % 7),
    angle: 90,
    altitude: 560,
    sats: 11,
    ignition: true,
    movement: true,
    ext_voltage: 27.4,
    odometer_m: 1000000 + i * 420,
    fuel_level: 64,
    event_id: 0,
    io_extra: {},
  }
})

const ALERTAS_ITINERARIO = [
  {
    id: "501",
    companyId: "company-001",
    reglaId: "7",
    reglaNombre: "Ruta 5 a 80 km/h",
    tipo: "exceso_velocidad",
    nivel: "advertencia",
    // EL ID DEL EQUIPO ES EL DEL ACTIVO DE LA FIXTURE, no un numero
    // suelto: `ABCD11` es el activo `1` de `EQUIPOS`. Con otro id el
    // mock filtra todo y la prueba mide una pantalla vacia.
    equipoId: "1",
    patente: "ABCD11",
    equipo: "Camion 1",
    inicio: RECORRIDO[20].ts,
    fin: RECORRIDO[32].ts,
    duracionS: 360,
    detalle: {
      limite_kmh: 80,
      limite_origen: "propio",
      vel_max: 100,
      exceso_max_kmh: 20,
      gravedad: "moderado",
    },
    emitida: RECORRIDO[33].ts,
    antiguedadS: 7200,
    origen: "vivo",
    estado: "sin_atender",
    deteccionS: 60,
    atrasoEquipoS: null,
    motivoDelAtraso: null,
    corregida: null,
    posicion: {
      inicio: { lat: RECORRIDO[20].lat, lng: RECORRIDO[20].lon },
      fin: { lat: RECORRIDO[32].lat, lng: RECORRIDO[32].lon },
    },
    atenciones: [],
    correcciones: [],
  },
  {
    id: "502",
    companyId: "company-001",
    reglaId: "8",
    reglaNombre: "Exceso sostenido",
    tipo: "exceso_velocidad",
    nivel: "critica",
    // EL ID DEL EQUIPO ES EL DEL ACTIVO DE LA FIXTURE, no un numero
    // suelto: `ABCD11` es el activo `1` de `EQUIPOS`. Con otro id el
    // mock filtra todo y la prueba mide una pantalla vacia.
    equipoId: "1",
    patente: "ABCD11",
    equipo: "Camion 1",
    inicio: RECORRIDO[50].ts,
    fin: RECORRIDO[56].ts,
    duracionS: 180,
    detalle: {
      limite_kmh: 90,
      limite_origen: "tipo",
      vel_max: 101,
      exceso_max_kmh: 11,
      gravedad: "moderado",
    },
    emitida: RECORRIDO[57].ts,
    antiguedadS: 7000,
    origen: "lote",
    estado: "cerrada",
    deteccionS: 18000,
    atrasoEquipoS: 14400,
    motivoDelAtraso: "equipo",
    corregida: null,
    posicion: {
      inicio: { lat: RECORRIDO[50].lat, lng: RECORRIDO[50].lon },
      fin: { lat: RECORRIDO[56].lat, lng: RECORRIDO[56].lon },
    },
    atenciones: [
      { accion: "real", nota: "Hablado con el conductor", cuando: RECORRIDO[60].ts,
        autor: "Marcela Rojas" },
    ],
    correcciones: [],
  },
]

const RUTAS = [
  [/\/api\/auth\/(me|refresh|login)/, () => USUARIO],
  [/\/api\/informes\/resumen-diario/, () => ({
    desde: "2026-10-01", hasta: "2026-10-03", dias: DIAS, calculado_al_vuelo: [],
  })],
  [/\/api\/informes\/excesos/, () => ({
    desde: "2026-10-01", hasta: "2026-10-03", excesos: EXCESOS,
    parametros: { limite: null, duracion: 30 }, sinTipo: [],
  })],
  [/\/api\/limites-velocidad/, () => ({
    tipos: [
      { asset_type: "truck", equipos: 21, limite_propio: null, limite_fabrica: 90 },
      { asset_type: "bus", equipos: 23, limite_propio: 100, limite_fabrica: 90 },
      { asset_type: "car", equipos: 39, limite_propio: null, limite_fabrica: 120 },
    ],
    // Los sin tipo van CON NOMBRE: el aviso decia el problema y no
    // dejaba arreglarlo, y un vehiculo sin tipo cae del informe de
    // excesos en silencio.
    sinTipo: 2,
    sinTipoVehiculos: [
      { deviceId: 41, vehiculo: "Rampla sin tipo", patente: "PQRS11" },
      { deviceId: 42, vehiculo: "Zorra 2", patente: null },
    ],
  })],
  /*
   * LAS VARIABLES CALCULADAS. El catalogo trae las plantillas, que
   * vienen del MOTOR: son codigo que tiene que compilar con el, y
   * `test_formulas.py` las corre. Aca van las mismas, para que la
   * prueba del editor apriete lo que de verdad se sirve.
   */
  /*
   * LO QUE MANDA UN EQUIPO, para el panel «Variables disponibles». VA
   * ANTES del patron general: `para()` se queda con la PRIMERA ruta que
   * coincide, y /api/variables-calculadas tambien casa con esta.
   *
   * Trae los tres casos que la pantalla tiene que distinguir: una senal
   * normal, una que los informes NO creen --con el motivo que escribe
   * la funcion del informe-- y los numeros crudos, que no se ofrecen.
   */
  /*
   * LAS VARIABLES CALCULADAS ACTIVAS DE UN VEHICULO, para la tarjeta del
   * mapa. Dos equipos distintos a proposito, porque la tarjeta tiene que
   * hacer dos cosas OPUESTAS:
   *
   *   asset-2   dos variables: una con valor y otra en «sin dato» con su
   *             motivo, que es el caso real de `litros_estanque`;
   *   cualquier otro   NINGUNA, y entonces la tarjeta NO SE DIBUJA. Hoy
   *             en produccion no hay ninguna definicion, asi que ese es
   *             el estado normal y el mapa tiene que quedar limpio.
   */
  /*
   * LAS ULTIMAS LECTURAS GUARDADAS, para el terminal. VA ANTES del
   * patron general `/api/(devices|activos|assets)`: `para()` se queda
   * con la PRIMERA ruta que coincide.
   *
   * El Camión 2 NO esta reportando: sus lecturas son de hace tres dias.
   * Es el caso que importa --para 46 de los 101 equipos de produccion el
   * terminal tardaba minutos, horas o para siempre-- y el unico en el
   * que se puede distinguir una lectura guardada de un pulso en vivo:
   * con datos de ahora, las dos cosas se ven igual.
   */
  [/\/api\/assets\/[^/]+\/terminal/, (url) => {
    const equipo = /assets\/([^/]+)\/terminal/.exec(url)?.[1] || "1"
    const viejo = equipo === "2"
    const base = viejo ? Date.now() - 3 * 86400000 : Date.now() - 60000

    const lecturas = [0, 1, 2, 3].map((i) => {
      const ts = new Date(base - (3 - i) * 60000)

      return {
        ts: ts.toISOString(),
        lat: -33.45 + i * 0.001,
        lon: -70.66 + i * 0.001,
        speed: i === 0 ? 0 : 40 + i,
        angle: 90, altitude: 560, sats: 11,
        // SIN FIX a proposito en una de ellas: el terminal es un registro
        // de paquetes y un paquete sin fix es justo lo que uno va a
        // buscar ahi. `/api/history` si filtra, y por eso no sirve.
        gps_valid: i !== 1,
        ignition: i !== 0, movement: i !== 0,
        ext_voltage: 13.9, odometer_m: 165754891 + i * 1200,
        gsm_signal: 4, fuel_level: 62, event_id: 0, lag_s: 2,
        io_extra: { can_total_mileage: 253316160 + i * 1200,
                    can_engine_worktime: 303714, digital_input_2: true },
      }
    })

    return {
      lecturas,
      ultimoReporte: new Date(base).toISOString(),
      hayLectura: true,
    }
  }],
  [/\/api\/assets\/asset-(\d+)\/variables/, (url) => {
    const id = Number((url.match(/asset-(\d+)\/variables/) || [])[1])
    if (id !== 2) return { variables: [], cuando: null, hayLectura: null }
    return {
      hayLectura: true,
      cuando: "09-10-2026 11:37:57",
      /*
       * DIEZ DIAS, que es el caso real de BPSZ52 SIMPLE: el equipo dejo
       * de reportar el 09-10-2026 y la tarjeta decia «Apagado» sobre esa
       * lectura. La prueba existe por eso, asi que la fixture tiene que
       * ser ese caso y no uno fresco de laboratorio.
       */
      segundos: 10 * 86400 + 3600,
      variables: [
        { clave: "estado_vehiculo", etiqueta: "Estado del vehículo",
          unidad: null, valor: "En marcha", motivo: null, alcance: "modelo" },
        { clave: "litros_estanque", etiqueta: "Litros en el estanque",
          unidad: "L", valor: null, alcance: "equipos",
          motivo: "La ficha del vehículo no tiene cargada la capacidad del estanque." },
      ],
    }
  }],

  [/\/api\/variables-calculadas\/senales/, (url) => {
    const equipo = Number(new URL(url, "http://x").searchParams.get("equipo"))
    const malo = equipo === 999
    return {
      equipo: { deviceId: equipo, vehiculo: malo ? "YT4817 - VARILLA" : "SCLK84 CAN",
                modelo: malo ? "FMC650" : "FMC130", lecturas: 500,
                ultima: "14-10-2026 21:02:13" },
      grupos: [
        { id: "gps", nombre: "GPS y movimiento" },
        { id: "motor", nombre: "Motor y CAN" },
        { id: "combustible", nombre: "Combustible" },
        { id: "temperatura", nombre: "Temperatura" },
        { id: "entradas", nombre: "Entradas digitales" },
        { id: "otras", nombre: "Otras" },
      ],
      senales: [
        { nombre: "speed", etiqueta: "Velocidad", grupo: "gps", unidad: "km/h",
          valor: 62, cuando: "14-10-2026 21:02:13", segundos: 0,
          valida: true, motivo: null },
        { nombre: "odometer_m", etiqueta: "Odómetro", grupo: "gps", unidad: "m",
          valor: 383377974, cuando: "14-10-2026 21:02:13", segundos: 0,
          valida: true, motivo: null },
        { nombre: "can_engine_worktime", etiqueta: "Horas de motor (CAN)",
          grupo: "motor", unidad: "min", valor: 301051,
          cuando: "14-10-2026 21:02:13", segundos: 62, valida: true, motivo: null },
        { nombre: "fuel_used", etiqueta: "Combustible usado", grupo: "combustible",
          unidad: "L", valor: 218451, cuando: "14-10-2026 21:02:13", segundos: 0,
          valida: true, motivo: null },
        malo
          ? { nombre: "fuel_level", etiqueta: "Nivel de combustible",
              grupo: "combustible", unidad: "%", valor: 0,
              cuando: "14-10-2026 21:02:13", segundos: 0, valida: false,
              motivo: "No pasa la regla del informe de consumo: el nivel llega "
                    + "siempre en 0 %: el equipo no lo mide." }
          : { nombre: "fuel_level", etiqueta: "Nivel de combustible",
              grupo: "combustible", unidad: "%", valor: 27,
              cuando: "14-10-2026 21:02:13", segundos: 0, valida: true,
              motivo: null },
        ...(malo
          ? [{ nombre: "dallas_temp_1", etiqueta: "Sonda de carga 1",
               grupo: "temperatura", unidad: "C", valor: 0,
               cuando: "14-10-2026 21:02:13", segundos: 0, valida: false,
               motivo: "No pasa la regla del informe de temperatura: 500 de 500 "
                     + "lecturas traen el valor, 0 traen el ID de la sonda." }]
          : []),
      ],
      ficha: [{ nombre: "capacidad_estanque_l", etiqueta: "Capacidad del estanque",
                unidad: "L", valor: null }],
      sinNombre: malo ? ["84", "115", "248"] : ["84", "115", "118", "119", "250"],
      dias: 30,
    }
  }],
  /*
   * LA PRUEBA DEL MOTOR, QUE CONTESTA SOBRE EL SCRIPT QUE SE LE MANDA.
   *
   * Devolvia siempre `nombres: ["fuel_used"]`, dijera lo que dijera el
   * script. Eso alcanzaba mientras la pantalla solo mostraba el
   * resultado, y dejo de alcanzar cuando el filtro de compatibles y el
   * panel de variables empezaron a depender de QUE LEE el script: con
   * una respuesta fija, escribir otro script no cambiaba nada y la
   * prueba no podia apretar justamente eso.
   */
  [/\/api\/variables-calculadas\/prueba/, (url, cuerpo) => ({
    nombres: leeDelScript(cuerpo),
    salidas: escribeElScript(cuerpo),
    valores: Object.fromEntries(escribeElScript(cuerpo).map((k) => [k, 218.451])),
    pasos: 5,
    error: null,
    usados: { fuel_used: 218451 },
  })],
  [/\/api\/variables-calculadas\/previa/, (url, cuerpo) => ({
    filas: [
      { cuando: "14-10-2026 18:41:42", entradas: { fuel_used: 218451 },
        valores: { litros_usados: 218.451 }, valor: 218.451, pasos: 5, corte: null },
      { cuando: "14-10-2026 21:02:13", entradas: { fuel_used: null },
        valores: { litros_usados: null }, valor: null, pasos: 4, corte: null },
    ],
    lecturas: 2, sinDato: 1, faltan: [], sinCargar: [],
    nombres: leeDelScript(cuerpo), salidas: escribeElScript(cuerpo),
    pasos: 5, corte: null,
  })],
  [/\/api\/variables-calculadas/, () => ({
    variables: [],
    /*
     * CADA EQUIPO CON LO QUE MANDA DE VERDAD, que es de donde sale
     * «compatible con este script». Los numeros copian la forma de la
     * flota real: unos con CAN y nivel, unos con sondas, y uno que NO
     * manda `fuel_used` para que el filtro de compatibilidad tenga algo
     * que descartar.
     */
    equipos: [
      { deviceId: 85, vehiculo: "SCLK84 CAN", modelo: "FMC130", lecturas: 100,
        senales: ["speed", "odometer_m", "fuel_level", "fuel_used",
                  "can_total_fuel_used", "gnss_hdop"],
        sensores: { can: true, sondas: 0, entradas: 0, nivel: true } },
      { deviceId: 86, vehiculo: "RHDR12 CAN", modelo: "FMC130", lecturas: 100,
        senales: ["speed", "odometer_m", "fuel_level", "fuel_used",
                  "can_total_fuel_used", "gnss_hdop"],
        sensores: { can: true, sondas: 0, entradas: 0, nivel: true } },
      { deviceId: 109, vehiculo: "JH3343 - 325 - CERRADURA", modelo: "FMC130",
        lecturas: 100,
        senales: ["speed", "odometer_m", "dallas_temp_1", "dallas_temp_2",
                  "digital_input_2"],
        sensores: { can: false, sondas: 2, entradas: 1, nivel: false } },
      { deviceId: 161, vehiculo: "TCCF15 - 387 - PUERTA", modelo: "FMC130",
        lecturas: 100,
        senales: ["speed", "odometer_m", "fuel_level", "digital_input_1"],
        sensores: { can: false, sondas: 0, entradas: 1, nivel: true } },
      { deviceId: 41, vehiculo: "Rampla sin tipo", modelo: "FMC130", lecturas: 0,
        senales: [],
        sensores: { can: false, sondas: 0, entradas: 0, nivel: false },
        motivoNivel: "el equipo no reporta nivel de estanque" },
      /*
       * EL CASO QUE LA VALIDEZ TIENE QUE DESCARTAR: manda
       * `dallas_temp_1` pero sin su ID, asi que la funcion del informe
       * lo deja sin sonda. La clave NO entra en `senales` --eso lo
       * decide el servidor-- y por eso no aparece como compatible con
       * una formula de temperatura.
       */
      { deviceId: 999, vehiculo: "YT4817 - VARILLA", modelo: "FMC650", lecturas: 100,
        senales: ["speed", "odometer_m", "digital_input_1"],
        sensores: { can: true, sondas: 0, entradas: 1, nivel: false },
        motivoNivel: "el nivel llega siempre en 0 %: el equipo no lo mide",
        /*
         * `descartadas` es lo que este equipo MANDA y los informes no
         * cuentan como medicion, con el motivo que escribe la funcion
         * del informe. Es lo que deja decir «quedo afuera por la regla»
         * en vez de «no es compatible», que sobre un equipo que manda la
         * clave se lee como un error de la pantalla.
         */
        descartadas: {
          fuel_level: "el nivel llega siempre en 0 %: el equipo no lo mide",
          dallas_temp_1: "manda el valor sin el ID de la sonda",
        } },
    ],
    modelos: ["FMC130", "FMC650"],
    reservados: ["dallas_temp_1", "speed", "fuel_level"],
    funciones: ["abs", "interp", "limpiar", "max", "min", "numero", "partir",
                "promedio", "round"],
    ficha: ["ficha_capacidad_estanque_l"],
    exponente: [-8, 8],
    plantillas: [
      { id: "dividir", nombre: "Dividir por 1000",
        guion: '# El contador llega en milesimas: pasarlo a unidades.\n'
             + 'crudo = var["fuel_used"]\n'
             + 'out["litros_usados"] = crudo / 1000\n' },
      { id: "crear", nombre: "Crear variable",
        guion: 'delta = var["ext_voltage_cv"] - var["bat_voltage_cv"]\n'
             + 'out["caida_de_tension"] = round(delta, 2)\n' },
      { id: "limpiar", nombre: "Limpiar texto",
        guion: 'out["nombre_limpio"] = limpiar(var["name"])\n' },
      { id: "csv", nombre: "Promedio CSV",
        guion: 'pedazos = partir(var["name"], ",")\n'
             + 'out["promedio_csv"] = promedio(pedazos)\n' },
    ],
    topes: { pasos: 2000, iteraciones: 64, texto: 4096, lista: 256, salidas: 16 },
  })],
  /*
   * LOS AJUSTES AVANZADOS, que ya no viajan en /api/combustible: solo
   * los lee y los escribe el administrador de plataforma.
   */
  // «Considerar sin reporte después de» (11-12-2026): el GET; el PUT lo
  // contesta cada prueba que lo escribe (`offline_sin_reporte.mjs`).
  [/\/api\/sin-reporte\/umbral/, () => ({ umbralHoras: 6, opciones: [1, 3, 6, 12, 24, 48], defecto: 6 })],
  [/\/api\/umbrales-informe/, () => ({
    umbrales: {
      fallaRalentiPct: 90, fallaMarchaMin: 30,
      cargaMinPts: 10, cargaVentanaMin: 30,
      caidaMinPts: 10, caidaPtsMin: 10, margenVueltaC: 0.5,
    },
    fabrica: {
      fallaRalentiPct: 90, fallaMarchaMin: 30,
      cargaMinPts: 10, cargaVentanaMin: 30,
      caidaMinPts: 10, caidaPtsMin: 10, margenVueltaC: 0.5,
    },
    propio: false,
  })],
  [/\/api\/combustible/, () => ({
    consumos: [
      // `fabrica`: el valor de la plataforma (16-12-2026).
      { assetType: "truck", litrosHora: 3.49, propio: false, fabrica: 3.49 },
      { assetType: "car", litrosHora: 1.2, propio: true, fabrica: 1 },
      { assetType: "bus", litrosHora: 3.49, propio: false, fabrica: 3.49 },
    ],
    ultimoPrecio: { precioLitro: 1180, moneda: "CLP", registradoEn: "2026-10-04T10:00:00Z" },
  })],
  [/\/api\/informes\/horas-motor/, () => ({
    desde: "2026-10-01", hasta: "2026-10-03", dias: HORAS,
    parametros: { umbral: 0 },
  })],
  [/\/api\/informes\/consumo/, () => ({
    desde: "2026-10-01", hasta: "2026-10-03",
    dias: CONSUMO,
    anterior: { desde: "2026-09-28", hasta: "2026-09-30", dias: CONSUMO_ANTES },
    vehiculos: VEHICULOS_CAN,
    eventos: EVENTOS,
    sinNivel: { 3: "el nivel llega siempre en 0 %: el equipo no lo mide" },
    umbrales: {
      cargaMinPts: 10, cargaVentanaMin: 30, caidaMinPts: 10, caidaPtsMin: 10,
      propio: false,
    },
    precio: null, precioGuardado: null,
  })],
  /*
   * EL MAS ESPECIFICO PRIMERO. `para()` devuelve la PRIMERA ruta que
   * matchea, y `/api/informes/temperatura` matchea tambien
   * `/api/informes/temperatura/equipos`. Con el generico adelante, la
   * lista de equipos con sonda llegaba vacia y el registro escondia
   * los 103 activos: la previa fallo con "Generar" deshabilitado.
   */
  [/\/api\/informes\/temperatura\/equipos/, () => ({
    equipos: [
      { deviceId: 1, vehiculo: "THYP53 - TEMP", assetType: "trailer", sondas: 2 },
      { deviceId: 2, vehiculo: "HXHR49 - 330 - TEMP", assetType: "trailer", sondas: 1 },
    ],
  })],
  [/\/api\/informes\/temperatura/, () => ({
    desde: "2026-10-01", hasta: "2026-10-03",
    vehiculos: [
      { deviceId: 1, vehiculo: "THYP53 - TEMP", assetType: "trailer" },
      { deviceId: 2, vehiculo: "HXHR49 - 330 - TEMP", assetType: "trailer" },
    ],
    sondas: SONDAS,
    horas: HORAS_TEMP,
    excursiones: EXCURSIONES,
    puertas: {
      1: { clave: "digital_input_2", viva: true, etiqueta: "Puerta", nivelAbierto: false },
      2: { clave: "digital_input_2", viva: false, etiqueta: "Puerta", nivelAbierto: false },
    },
    umbrales: { margenVueltaC: 0.5, pisoMinutos: 15 },
    rangoPedido: { minC: -25, maxC: -15, sondas: 1 },
    intervalos: INTERVALOS_TEMP,
  })],
  /* Eventos de reglas: las opciones, la estimacion y el informe. */
  [/\/api\/informes\/eventos-reglas\/opciones/, () => ({
    reglas: EVENTOS_REGLAS.reglas.map(({ id, nombre, tipo, tipoRotulo, activa }) => ({
      id, nombre, tipo, tipoRotulo, activa, condicion: "" })),
    vehiculos: EVENTOS_REGLAS.vehiculos,
  })],
  [/\/api\/informes\/eventos-reglas\/estimacion/, () => ({
    alertas: 4, diasACalcular: 1, diasADetectar: 0, reglas: EVENTOS_REGLAS.reglas,
    vehiculos: 2, topeDias: 31, topeEventos: 20000,
  })],
  [/\/api\/informes\/eventos-reglas/, () => EVENTOS_REGLAS],
  // VIAJES Y DETENCIONES: el itinerario y el informe, de la misma puerta.
  [/\/api\/viajes/, () => VIAJES],
  [/\/api\/informes\/viajes\/opciones/, () => ({ vehiculos: VIAJES.vehiculos })],
  [/\/api\/informes\/viajes\/estimacion/, () => ({
    vehiculos: 2, dias: 2, diasACalcular: 1, posicionesACalcular: 3000, segundosACalcular: 0.1,
    tramos: 5, filasDeResumen: 4, topeSegundos: 15, topeTramos: 20000,
  })],
  [/\/api\/informes\/viajes/, () => VIAJES],
  [/\/api\/informes\/visitas-geocercas\/opciones/, () => ({
    geocercas: VISITAS_GEOCERCAS.geocercas.map(({ id, nombre, tipo, activa, grupos }) => ({
      id, nombre, tipo, activa, grupos })),
    grupos: [{ id: "3", nombre: "Bodegas", cuantas: 1 }],
    vehiculos: VISITAS_GEOCERCAS.vehiculos,
  })],
  [/\/api\/informes\/visitas-geocercas\/estimacion/, () => ({
    geocercas: 2, vehiculos: 2, cruces: 6, diasNocturno: 3, diasACalcular: 1, diasSinDatos: 0,
    posicionesACalcular: 4000, segundosACalcular: 0.1, topeSegundos: 15, topeCruces: 20000,
  })],
  [/\/api\/informes\/visitas-geocercas/, () => VISITAS_GEOCERCAS],
  /* La estimacion ANTES del informe, por lo mismo de arriba. */
  [/\/api\/informes\/registro-temperatura\/estimacion/, () => ({
    lecturas: LECTURAS_REGISTRO.s1.length + LECTURAS_REGISTRO.s2.length,
    vehiculos: 1,
    tope: 100000,
  })],
  [/\/api\/informes\/registro-temperatura/, () => ({
    desde: "2026-10-01", hasta: "2026-10-01", segundos: 86400,
    vehiculos: [{
      deviceId: 1, vehiculo: "THYP53 - TEMP", assetType: "trailer",
      sondas: [
        { sonda: 1, etiqueta: "Sonda delantera", minC: -2, maxC: 8,
          origenRango: "ficha", lecturas: LECTURAS_REGISTRO.s1.length, previa: null },
        { sonda: 2, etiqueta: "Sonda trasera", minC: null, maxC: null,
          origenRango: null, lecturas: LECTURAS_REGISTRO.s2.length,
          previa: { c: 12.0, s: -30 } },
      ],
      marcas: LECTURAS_REGISTRO.marcas,
      segundos: LECTURAS_REGISTRO.segundos,
      lecturas: { 1: LECTURAS_REGISTRO.s1, 2: LECTURAS_REGISTRO.s2 },
    }],
    totales: {
      lecturas: LECTURAS_REGISTRO.s1.length + LECTURAS_REGISTRO.s2.length,
      filas: LECTURAS_REGISTRO.marcas.length,
      vehiculos: 1,
    },
    rangoPedido: null,
  })],
  [/\/api\/rangos-temperatura\/resumen/, () => ({
    sondas: 3, vehiculos: 2, sinRango: 1, vehiculosDeRiesgo: ["THYP53 - TEMP"],
  })],
  /*
   * EL RECORRIDO Y LAS ALERTAS DEL ITINERARIO. Van ANTES del patron
   * general de equipos: `para()` se queda con la PRIMERA ruta que
   * coincide.
   */
  [/\/api\/history/, () => RECORRIDO],
  /*
   * EL RESUMEN, con la fila por vehiculo que alimenta el contador del
   * mapa, la marca sobre el icono y el filtro.
   *
   * SOLO EL PRIMERO tiene pendientes: con los dos marcados, apretar el
   * contador no sacaria ningun vehiculo de la lista y la prueba del
   * filtro pasaria sin medir nada.
   */
  [/\/api\/alertas\/resumen/, () => ({
    sinAtender: 3, enCurso: 0, hoy: 2, criticas: 1, masViejaS: 7200,
    tarde: 1, corregidas: 0,
    porEquipo: [{ equipoId: "1", pendientes: 3, nivel: "critica" }],
    vehiculos: 1,
  })],
  [/\/api\/alertas/, (url) => {
    /*
     * SE RESPETAN LOS FILTROS DEL URL, y no es adorno: si el mock
     * devolviera siempre las dos, la prueba pasaria igual con el
     * endpoint ignorando `equipo` y `desde`, que es justamente el
     * contrato nuevo. El del arnes contra la API real lo prueba del
     * lado del servidor; esto lo prueba del lado de la pantalla.
     */
    const q = new URL(url, "http://x").searchParams
    const equipo = q.get("equipo")
    const desde = q.get("desde") ? Date.parse(q.get("desde")) : null
    const hasta = q.get("hasta") ? Date.parse(q.get("hasta")) : null

    return ALERTAS_ITINERARIO.filter((a) => {
      if (equipo && String(a.equipoId) !== String(equipo)) return false

      const t = Date.parse(a.inicio)

      if (desde !== null && t < desde) return false
      if (hasta !== null && t >= hasta) return false

      return true
    })
  }],
  [/\/api\/(devices|activos|assets)/, () => EQUIPOS],
  [/\/api\/asset-tags/, () => ETIQUETAS],
  [/\/api\/companies/, () => EMPRESAS.slice(0, 1)],
  [/\/api\/catalog\b/, () => CATALOGO],
  // Vacia para todos menos `administracion.mjs` (ver CATALOGO_ADMINISTRACION).
  [/\/api\/users/, () => []],
  [/\/api\/roles/, () => ROLES],
  [/\/api\/audit/, () => AUDITORIA],
  [/\/api\/limites-velocidad/, () => ({ limites: [] })],
]


/*
 * ADMINISTRACION (paquete 6, 11-11-2026): empresas, usuarios, roles y
 * auditoria con la forma que devuelve la API. Tres usuarios porque son
 * los tres casos que la pantalla trata distinto: el administrador de
 * plataforma (no se le editan permisos), una persona de empresa con rol
 * propio, y una inactiva.
 */
const EMPRESAS = [
  { id: "company-001", tenantId: 1, name: "Sinergy Interno", rut: "76.000.000-0",
    giro: "Telemetría", direccion: "Av. Apoquindo 4500, Las Condes", telefono: "+56 2 2900 0000",
    email: "contacto@sinergy.cl", status: "active", applicationId: "app-001",
    // Los cuenta el SERVIDOR desde el 18-11-2026, con los activos de Flota.
    assetsCount: 104, activeAssetsCount: 61, movingAssetsCount: 12, usersCount: 2,
    lastTelemetryAt: "2026-11-18T14:20:00+00:00" },
  { id: "company-002", tenantId: 2, name: "Transportes San Pedro", rut: "76.145.982-1",
    giro: "Transporte de carga", direccion: "Camino a Melipilla 1200, Maipú", telefono: null,
    email: null, status: "active", applicationId: "app-002",
    assetsCount: 1, activeAssetsCount: 0, movingAssetsCount: 0, usersCount: 1, lastTelemetryAt: null },
  { id: "company-003", tenantId: 3, name: "Forestal Los Robles", rut: null,
    giro: null, direccion: null, telefono: null, email: null,
    status: "inactive", applicationId: "app-003",
    assetsCount: 0, activeAssetsCount: 0, movingAssetsCount: 0, usersCount: 0, lastTelemetryAt: null },
]

const ROLES = [
  { id: "1", name: "Administrador", description: "Todo dentro de su empresa", system: true,
    companyId: null, tenantId: null,
    functions: Object.entries(permisos).map(([functionId, p]) => ({ functionId, permissions: p })) },
  { id: "4", name: "Visualizador", description: "Solo mira", system: true,
    companyId: null, tenantId: null,
    functions: ["assets-view", "reports-view"].map((functionId) => ({ functionId, permissions: { view: true } })) },
]

const accesoDe = (uid, tenant, rol, funciones) => ({
  id: String(uid * 10 + tenant), userId: `user-${String(uid).padStart(3, "0")}`,
  companyId: `company-${String(tenant).padStart(3, "0")}`, applicationId: `app-${String(tenant).padStart(3, "0")}`,
  tenantId: tenant, role: rol.id, roleName: rol.name, status: "active",
  modules: [...new Set(funciones.map((f) => f.split("-")[0]))].map((moduleId) => ({ moduleId, enabled: true })),
  functions: funciones.map((functionId) => ({ functionId, enabled: true, permissions: permisos[functionId] })),
  scope: { type: "todos", assetIds: [], assetTagIds: [] }, objectScopes: {},
})

const USUARIOS = [
  { ...USUARIO, status: "active", ultimoAcceso: "2026-11-11T12:42:00Z", accesses: [] },
  { id: "user-002", dbId: 2, email: "operaciones@sanpedro.cl", username: "operaciones@sanpedro.cl",
    name: "Marta Rojas", nombre: "Marta", apellido: "Rojas", telefono: "+56 9 5555 1234",
    status: "active", isPlatformAdmin: false, ultimoAcceso: "2026-11-10T20:55:00Z",
    accesses: [accesoDe(2, 2, ROLES[0], Object.keys(permisos))] },
  { id: "user-003", dbId: 3, email: "visor@sinergy.cl", username: "visor@sinergy.cl",
    name: "Pedro Soto", nombre: "Pedro", apellido: "Soto", telefono: null,
    status: "inactive", isPlatformAdmin: false, ultimoAcceso: null,
    accesses: [accesoDe(3, 1, ROLES[1], ["assets-view", "reports-view"])] },
]

/*
 * EL RESTO DE LAS PRUEBAS VE UNA SOLA EMPRESA Y NINGUN USUARIO, como
 * antes del paquete 6: cada prueba se escribio sobre ese escenario, y una
 * segunda empresa cambia el menu y los selectores. `administracion.mjs`
 * pide las tres empresas y los usuarios por su cuenta.
 */
const catalogoCon = (empresas) => ({
  modules: MODULOS.map((id, order) => ({ id, name: id, order })),
  moduleFunctions: Object.entries(FUNCIONES).map(([id, actions]) => ({
    id, moduleId: id.split("-")[0], name: id, actions,
  })),
  companies: empresas.map(({ id, tenantId, name, status, applicationId }) => ({ id, tenantId, name, status, applicationId })),
  applications: empresas.map((e) => ({ id: e.applicationId, companyId: e.id, tenantId: e.tenantId,
    shortName: "APP", type: "Empresa cliente" })),
  roles: ROLES,
})
const CATALOGO = catalogoCon(EMPRESAS.slice(0, 1))
export const CATALOGO_ADMINISTRACION = catalogoCon(EMPRESAS)
export { EMPRESAS, USUARIOS }

/*
 * SIN REPORTE (paquete 7). Las cuatro clases que decide el servidor, con
 * los datos que manda `/api/offline` tal cual: un corte de alimentacion
 * con 0 V, equipos mudos de horas y de semanas, y dos que NUNCA
 * reportaron (sin silencio, sin posicion). Catorce, para que haya pagina
 * dos con 10 por pagina. Van aparte, como los de administracion: puestos
 * en RUTAS, el contador del menu de todas las otras pruebas cambiaria.
 */
const H = 3600
const D = 86400
const AHORA_SR = Date.parse("2026-11-11T12:00:00Z")
const equipoSinReporte = (i, nombre, patente, clase, segundosMudo, extra = {}) => {
  const etiqueta = { "corte-alimentacion": "Corte de alimentación", "requiere-revision": "Requiere revisión",
                     "sin-conexion": "Sin conexión", "nunca-reporto": "Nunca reportó" }[clase]
  const gravedad = { "corte-alimentacion": 3, "requiere-revision": 2, "sin-conexion": 1, "nunca-reporto": 2 }[clase]
  const nunca = clase === "nunca-reporto"
  return {
    clase, etiqueta, gravedad, segundosMudo: nunca ? null : segundosMudo,
    id: `asset-${200 + i}`, dbId: 200 + i, imei: `86812345${String(6000000 + i).padStart(7, "0")}`,
    nombre, patente, modelo: "FMC130", altaEn: "2026-08-01T12:00:00Z",
    ultimoReporte: nunca ? null : new Date(AHORA_SR - segundosMudo * 1000).toISOString(),
    lat: nunca ? null : -33.45 - i / 100, lng: nunca ? null : -70.66 + i / 100, tienePosicion: !nunca,
    direccion: nunca ? null : `Av. Ejemplo ${100 + i * 7}, Santiago`,
    ignicion: nunca ? null : i % 2 === 0, movimiento: nunca ? null : i % 3 === 0, velocidad: 0,
    voltajeExterno: nunca ? null : 13.8, voltajeBateria: nunca ? null : 4.05, voltajeBateriaHabitual: nunca ? null : 4.1,
    senal: nunca ? null : 3, satelites: nunca ? null : 9, combustible: null,
    odometroKm: nunca ? null : 120000 + i * 1000, odometroFuente: "equipo",
    ...(nunca ? { diasDesdeAlta: 102 } : {}),
    // La regla de la API (`sin_reportar.sin_reportar_ahora`, 11-12-2026):
    // nunca reporto, corte de alimentacion (desde 30 min), o callado el
    // umbral (6 h) o mas.
    sinReportar: nunca || clase === "corte-alimentacion" || segundosMudo >= 6 * H,
    ...extra,
  }
}
const EQUIPOS_SIN_REPORTE = [
  equipoSinReporte(1, "Camión 330 · Frigorífico", "HXHR49", "corte-alimentacion", 5 * H, { voltajeExterno: 0 }),
  equipoSinReporte(2, "Furgón reparto 053", "GRHY60", "requiere-revision", 30 * D + 10 * H),
  equipoSinReporte(3, "Maxus T60", "PDSC14", "requiere-revision", 16 * D),
  equipoSinReporte(4, "Rampla 329 · Temp", "GRHY94", "requiere-revision", 8 * D + 2 * H),
  equipoSinReporte(5, "Camioneta 170", "TCCF15", "requiere-revision", 3 * D + 5 * H, { voltajeBateria: 3.62 }),
  equipoSinReporte(6, "Tracto 12", "SCLK84", "requiere-revision", 2 * D),
  equipoSinReporte(7, "Furgón logístico 157", "BPSZ52", "requiere-revision", 26 * H),
  equipoSinReporte(8, "Grúa horquilla", "", "requiere-revision", 9 * H),
  equipoSinReporte(9, "Camión 210", "RHDR12", "sin-conexion", 4 * H),
  equipoSinReporte(10, "Camión 211", "LPYT14", "sin-conexion", 2 * H + 40 * 60),
  equipoSinReporte(11, "Bus 4", "PHLG30", "sin-conexion", 75 * 60),
  equipoSinReporte(12, "Camioneta 8", "KXSG70", "sin-conexion", 42 * 60),
  equipoSinReporte(13, "Equipo 865124072257688", "", "nunca-reporto", null),
  equipoSinReporte(14, "Bodega móvil", "", "nunca-reporto", null),
]
/*
 * El historial (`/api/offline/historial`): silencios TERMINADOS, uno por
 * fila, como los manda el servidor. Cuatro equipos, uno con tres silencios
 * --uno de dos dias, para el filtro de duracion--, y uno (la grua) que hoy
 * NO esta sin reportar. Con 90 dias la respuesta viene recortada.
 */
// EL HISTORIAL SE CUENTA DESDE EL RELOJ REAL (23-11-2026). La pantalla
// filtra «los ultimos 30 dias» contra la hora de hoy, asi que un silencio
// anclado a una fecha fija se iba cayendo de la ventana con los dias: «la
// Rampla 329» termino 400 h antes del 11-11 y desde el 23-11 ya no entraba,
// y la prueba fallaba sola, sin que nada cambiara. «Hace 400 horas» es desde
// ahora, que es lo que la pantalla mide.
const AHORA_HISTORIAL = Date.now()
const silencio = (i, nombre, patente, finHaceH, duracionS) => {
  const fin = AHORA_HISTORIAL - finHaceH * 3600 * 1000
  return { id: `asset-${200 + i}`, dbId: 200 + i, nombre, patente, imei: `86812345${String(6000000 + i).padStart(7, "0")}`,
           inicio: new Date(fin - duracionS * 1000).toISOString(), fin: new Date(fin).toISOString(), duracionS }
}
const HISTORIAL_SIN_REPORTE = [
  silencio(9, "Camión 210", "RHDR12", 30, 2 * H),
  silencio(9, "Camión 210", "RHDR12", 80, 45 * 60),
  silencio(9, "Camión 210", "RHDR12", 200, 2 * D),
  silencio(11, "Bus 4", "PHLG30", 3, 50 * 60),
  silencio(4, "Rampla 329 · Temp", "GRHY94", 400, 3 * D),
  silencio(20, "Grúa 7", "JXRZ10", 10, 40 * 60),
]
const historialSinReporte = (url) => {
  const dias = Number(new URL(url, "http://x").searchParams.get("dias") || 30)
  return {
    desde: "2026-10-13", hasta: "2026-11-12", diasPedidos: dias, pisoMinutos: 30,
    recorte: dias === 90 ? { diasPedidos: 90, diasMedidos: 41, puntos: 4900000, puntosDeLaVentanaCompleta: 10600000, tope: 5000000 } : null,
    episodios: dias === 7 ? HISTORIAL_SIN_REPORTE.filter((e) => Date.parse(e.fin) > AHORA_HISTORIAL - 7 * D * 1000) : HISTORIAL_SIN_REPORTE,
  }
}

/*
 * CONDUCTORES (paquete 8), como los manda `/api/conductores`: con el
 * estado de la licencia ya calculado por la API. Doce, para que haya
 * pagina dos con 10 por pagina, y uno de cada estado: vencida, por
 * vencer, vigente y dado de baja, uno de ellos con historial.
 */
const licencia = (id, clases, vence, extra = {}) => ({
  id, clases, numero: null, municipalidad: "Santiago", otorgada: null, vence, vigente: true,
  motivo: "alta", creadaEn: "2026-11-01T12:00:00+00:00", creadaPor: "Prueba Firefox", ...extra,
})
export const conductorDePrueba = (id, nombre, rut, estado, diasParaVencer, vence, clases, extra = {}) => ({
  id, companyId: "company-001", rut, nombre, telefono: "+56 9 5555 0000", email: null, notas: null, activo: true,
  creadoEn: "2026-11-01T12:00:00+00:00", actualizadoEn: "2026-11-01T12:00:00+00:00",
  estado, diasParaVencer, licencia: licencia(id * 10, clases, vence), historial: [], ...extra,
})
export const CONDUCTORES = [
  conductorDePrueba(1, "Beto Díaz", "9.876.545-K", "vencida", -3, "2026-11-08", ["A4", "B"]),
  // La actual NACIO DE UNA RENOVACION: tiene una anterior en el historial.
  conductorDePrueba(2, "Carla Soto", "7.654.321-6", "por-vencer", 12, "2026-11-23", ["A2"], {
    licencia: licencia(20, ["A2"], "2026-11-23", { motivo: "renovacion", otorgada: "2020-11-20", creadaEn: "2020-11-20T12:00:00+00:00" }),
    historial: [licencia(5, ["A2"], "2020-11-23", { vigente: false, creadaEn: "2014-11-20T12:00:00+00:00" })],
  }),
  ...["Ana Rojas", "Diego Paz", "Elena Muñoz", "Felipe Lagos", "Gabriela Vera", "Hugo Torres",
      "Inés Fuentes", "Jorge Silva"].map((n, i) =>
    conductorDePrueba(3 + i, n, `1${i}.111.111-${i}`, "vigente", 400 + i * 30, `2028-0${1 + (i % 9)}-15`, i % 2 ? ["B"] : ["A5", "B"])),
  conductorDePrueba(11, "Karen Ríos", "11.222.333-4", "vigente", 900, "2029-05-01", ["A3"]),
  conductorDePrueba(12, "Luis Paredes", "12.333.444-5", "vigente", 700, "2028-10-12", ["B"], { activo: false }),
]

export const SIN_REPORTE = (url) => {
  if (/\/api\/offline\/historial/.test(url)) return historialSinReporte(url)
  // Lo registrado (0065). Vacio y con permiso: las pruebas que escriben
  // arman su propio estado (ver `sin_reporte.mjs`).
  if (/\/api\/offline\/registros/.test(url))
    return { permisos: { registrar: true, editarPropias: true, editarTodas: true },
             contacto: { name: "", phone: "" }, consultas: [], notas: [] }
  const resumen = {
    total: EQUIPOS_SIN_REPORTE.length,
    corteAlimentacion: EQUIPOS_SIN_REPORTE.filter((e) => e.clase === "corte-alimentacion").length,
    requiereRevision: EQUIPOS_SIN_REPORTE.filter((e) => e.gravedad >= 2).length,
    sinConexion: EQUIPOS_SIN_REPORTE.filter((e) => e.clase === "sin-conexion").length,
    nuncaReporto: EQUIPOS_SIN_REPORTE.filter((e) => e.clase === "nunca-reporto").length,
    sinReportar: EQUIPOS_SIN_REPORTE.filter((e) => e.sinReportar).length,
    umbralHoras: 6, normalMinutos: 30,
  }
  return /resumen=1/.test(url) ? resumen : { equipos: EQUIPOS_SIN_REPORTE, resumen }
}

/*
 * La auditoria con lo que produccion escribe de verdad (medido el
 * 11-11-2026): ingresos, geocercas, alertas, espacios de trabajo, un
 * intento fallido. Las claves van crudas, como las guarda el servidor:
 * la pantalla es la que tiene que ponerlas en castellano.
 */
const AUDITORIA = [
  ["2026-11-11T12:42:10Z", "user-001", "Prueba Firefox", "auth", "login", "session", null, null],
  ["2026-11-11T12:40:02Z", "anonymous", "Anonimo", "auth", "login_fallido", "session", null, { email: "prueba@sinergy.cl" }],
  ["2026-11-11T12:30:00Z", "user-001", "Prueba Firefox", "configuracion", "limite_velocidad", "tipo_vehiculo", "truck",
   { tipo: "truck", cambios: [{ campo: "limite", antes: 90, despues: 80, origenAntes: "fabrica", origenDespues: "propio", unidad: "km/h" }] }],
  ["2026-11-11T12:20:00Z", "user-001", "Prueba Firefox", "configuracion", "ajustes_avanzados", "empresa", "company-001",
   { cambios: [{ campo: "margenVueltaC", antes: 0.5, despues: 0.8, origenAntes: "fabrica", origenDespues: "propio", unidad: "°C" }] }],
  ["2026-11-11T11:05:44Z", "user-002", "Marta Rojas", "alertas", "alerta_atender_masiva", "alerta", null, { cuantas: 60, accion: "falsa_alarma" }],
  ["2026-11-11T10:31:00Z", "user-002", "Marta Rojas", "geofences", "crear", "geofence", "7", { name: "Bodega Maipú" }],
  ["2026-11-10T21:12:09Z", "user-001", "Prueba Firefox", "users", "crear", "user", "3", { email: "visor@sinergy.cl" }],
  ["2026-11-10T19:47:30Z", "user-002", "Marta Rojas", "workspaces", "actualizar", "workspace", "4", { nombre: "Vista principal" }],
  ["2026-11-10T15:20:00Z", "user-001", "Prueba Firefox", "alertas", "regla_activar", "regla", "1", { nombre: "Exceso 100" }],
  ["2026-11-09T13:02:41Z", "user-001", "Prueba Firefox", "users", "permisos", "user", "2", { otorgados: 2, quitados: 0 }],
].map(([timestamp, actorId, actorName, module, action, entityType, entityId, detail]) => ({
  timestamp, actorId, actorName, module, action, entityType, entityId, detail, ip: "190.20.1.10",
}))

/*
 * Por defecto LISTA y no objeto: casi todo lo que pide la pantalla es
 * una coleccion, y un `{}` donde se espera un arreglo revienta con
 * "map is not a function" y deja el cuerpo en blanco sin decir por que.
 * Las pocas que son objeto van nombradas.
 */
const OBJETO = /\/api\/(me\/preferences|offline|catalog\b)/

const vacio = (url) => (OBJETO.test(url) ? {} : [])

/**
 * Que devolver para una URL.
 *
 * La URL Y EL CUERPO se le PASAN al armador: casi ninguno los mira, pero
 * el panel de senales contesta distinto segun el `?equipo=` --un equipo
 * cuyas senales los informes creen y otro cuyo nivel y sonda descartan--
 * y la prueba del motor contesta sobre EL SCRIPT que se le mando, que es
 * de donde sale que lee y que escribe.
 */
export const para = (url, cuerpo = "") => {
  vigilarPrefijos(url, cuerpo)
  const encontrada = RUTAS.find(([re]) => re.test(url))
  return encontrada ? encontrada[1](url, cuerpo) : vacio(url)
}

/*
 * ── EL VIGILANTE DE IDS CON PREFIJO ────────────────────────────────
 *
 * **Cuarta vez el mismo error** (28-10-2026): un id prefijado --`asset-6`,
 * `geofence-3`-- mandado a una puerta que no lo pela. Dos de las cuatro
 * veces no dio error: dio CERO.
 *
 * VA EN `para()` porque es la puerta ÚNICA de la API simulada: lo que
 * cualquiera de los quince specs le pida pasa por acá, así que cubre el
 * llamador que todavía no existe sin tocar quince archivos.
 *
 * NO TIRA, PONE `exitCode`: una excepción dentro de un manejador de ruta
 * deja la petición sin contestar y el spec muere treinta segundos
 * después por timeout, lejos de su causa. Así la corrida TERMINA, dice
 * qué encontró y sale distinto de cero.
 *
 * **ESTO MIRA EL CABLE, Y EL CABLE VA LIMPIO** cuando la petición pasó
 * por `pedirAutenticado`: esa puerta NORMALIZA antes de pedir. Así que
 * lo que esto cubre es el otro agujero -- un `fetch("/api/…")` que no
 * pase por la puerta--. La señal del caso común es el AVISO que la
 * puerta deja en la consola, y el que lo escucha es
 * `idsDesnudos.mjs`, que el arnés de alertas cuelga de la página.
 *
 * **LA REGLA NO ESTÁ ACÁ**: vive en `src/utils/ids.js`, que es la misma
 * que usa el control de la puerta de salida de la aplicación. El
 * lanzador copia ese archivo al lado de éste.
 */
const yaDicho = new Set()

export const vigilarPrefijos = (url, cuerpo = "") => {
  for (const h of idsConPrefijoDeUnaPeticion(url, cuerpo)) {
    const firma = `${h.donde} ${h.ruta} ${h.campo}=${h.valor}`
    if (yaDicho.has(firma)) continue
    yaDicho.add(firma)
    process.exitCode = 1
    console.error(
      `\n  ID CON PREFIJO HACIA LA API — ${h.donde} · ${h.ruta} · ${h.campo} = ${h.valor}`
      + `\n  El servidor compara algunos ids por valor, y ahí un «${h.valor}» no da`
      + `\n  error: da CERO. Hay que mandar el id desnudo (src/utils/ids.js).`,
    )
  }
}


/*
 * EVENTOS DE REGLAS: dos reglas que ejercitan las tres cosas del informe.
 *
 *   «Entrada a Bodega Norte»  geocerca ACTIVA: dos alertas (entrada y
 *                             salida) que el informe lee como UNA visita,
 *                             mas una entrada que sigue abierta al cierre
 *   «Ralentí largo»           INACTIVA: una alerta de cuando estuvo activa
 *                             y una fila CALCULADA del dia que no avisaba
 *
 * Fechas dentro de PERIODO, por lo mismo que el resto de las fixtures.
 */
const evento = (extra) => ({
  companyId: "company-001", patente: "", silencioS: null, emitida: "2026-10-02T09:00:00+00:00",
  antiguedadS: 3600, origen: "lote", deteccionS: 60, atrasoEquipoS: 0, motivoDelAtraso: null,
  corregida: null, historica: false, reglaVersion: 2, correcciones: [], motivo: null,
  direccionFin: null, primeraAtencionS: 1800,
  posicion: { inicio: { lat: -33.44, lng: -70.65 }, fin: null },
  ...extra,
})
const EVENTOS_REGLAS = {
  desde: "2026-10-01", hasta: "2026-10-02",
  desdeTs: "2026-10-01T03:00:00+00:00", hastaTs: "2026-10-03T03:00:00+00:00",
  distanciaTopeM: 5000,
  reglas: [
    { id: "90", nombre: "Entrada a Bodega Norte", tipo: "geocerca",
      tipoRotulo: "Entrada o salida de geocerca", activa: true, clase: null, geocercas: [7],
      dias: { cubierto: 2, retroactivo: 0, inactiva: 0, pendiente: 0 }, diasCalculados: [] },
    { id: "91", nombre: "Ralentí largo", tipo: "ralenti", tipoRotulo: "Ralentí", activa: false,
      clase: null, geocercas: [],
      dias: { cubierto: 1, retroactivo: 0, inactiva: 1, pendiente: 0 },
      diasCalculados: ["2026-10-02"] },
  ],
  eventos: [
    evento({ id: "501", reglaId: "90", reglaNombre: "Entrada a Bodega Norte", tipo: "geocerca",
      nivel: "advertencia", equipoId: "1", equipo: "Camión 1", vehiculo: "Camión 1",
      inicio: "2026-10-01T12:00:00+00:00", fin: "2026-10-01T12:00:00+00:00", duracionS: 0,
      inicioLocal: "2026-10-01T09:00:00", finLocal: "2026-10-01T09:00:00",
      detalle: { cruce: "entrada", geofence_id: 7, geofence_tipo: "circle",
                 geofence_nombre: "Bodega Norte" },
      estado: "cerrada", fuente: "alerta", geofenceId: "7", direccion: "Av. Matta 1200, Santiago",
      atenciones: [{ accion: "real", nota: "", cuando: "2026-10-01T13:00:00+00:00",
                     cuandoLocal: "2026-10-01T10:00:00", autor: "Ana" }] }),
    evento({ id: "502", reglaId: "90", reglaNombre: "Entrada a Bodega Norte", tipo: "geocerca",
      nivel: "advertencia", equipoId: "1", equipo: "Camión 1", vehiculo: "Camión 1",
      inicio: "2026-10-01T15:30:00+00:00", fin: "2026-10-01T15:30:00+00:00", duracionS: 0,
      inicioLocal: "2026-10-01T12:30:00", finLocal: "2026-10-01T12:30:00",
      detalle: { cruce: "salida", geofence_id: 7, geofence_tipo: "circle",
                 geofence_nombre: "Bodega Norte" },
      estado: "cerrada", fuente: "alerta", geofenceId: "7", direccion: "Av. Matta 1200, Santiago",
      atenciones: [{ accion: "real", nota: "", cuando: "2026-10-01T16:00:00+00:00",
                     cuandoLocal: "2026-10-01T13:00:00", autor: "Ana" }] }),
    evento({ id: "503", reglaId: "90", reglaNombre: "Entrada a Bodega Norte", tipo: "geocerca",
      nivel: "advertencia", equipoId: "2", equipo: "Camión 2", vehiculo: "Camión 2",
      inicio: "2026-10-02T20:10:00+00:00", fin: "2026-10-02T20:10:00+00:00", duracionS: 0,
      inicioLocal: "2026-10-02T17:10:00", finLocal: "2026-10-02T17:10:00",
      detalle: { cruce: "entrada", geofence_id: 7, geofence_tipo: "circle",
                 geofence_nombre: "Bodega Norte" },
      estado: "sin_atender", fuente: "alerta", geofenceId: "7", direccion: "Av. Matta 1200, Santiago",
      atenciones: [], primeraAtencionS: null,
      posicion: { inicio: { lat: -33.43, lng: -70.64 }, fin: null } }),
    evento({ id: "504", reglaId: "91", reglaNombre: "Ralentí largo", tipo: "ralenti",
      nivel: "informativa", equipoId: "2", equipo: "Camión 2", vehiculo: "Camión 2",
      inicio: "2026-10-01T14:00:00+00:00", fin: "2026-10-01T14:25:00+00:00", duracionS: 1500,
      inicioLocal: "2026-10-01T11:00:00", finLocal: "2026-10-01T11:25:00", detalle: {},
      estado: "cerrada", fuente: "alerta", geofenceId: null, direccion: "Ruta 68, Curacaví",
      atenciones: [{ accion: "falsa", nota: "carga programada", cuando: "2026-10-01T15:00:00+00:00",
                     cuandoLocal: "2026-10-01T12:00:00", autor: "Ana" }],
      posicion: { inicio: { lat: -33.40, lng: -71.13 }, fin: null } }),
    evento({ id: "c-91-2-1759417200", reglaId: "91", reglaNombre: "Ralentí largo", tipo: "ralenti",
      nivel: "informativa", equipoId: "2", equipo: "Camión 2", vehiculo: "Camión 2",
      inicio: "2026-10-02T15:00:00+00:00", fin: "2026-10-02T15:40:00+00:00", duracionS: 2400,
      inicioLocal: "2026-10-02T12:00:00", finLocal: "2026-10-02T12:40:00", detalle: {},
      estado: null, fuente: "calculada", motivo: "inactiva", geofenceId: null,
      direccion: "Ruta 68, Curacaví", atenciones: [], primeraAtencionS: null, emitida: null,
      posicion: { inicio: { lat: -33.40, lng: -71.12 }, fin: null } }),
  ],
  cruces: [
    { deviceId: "1", geofenceId: "7", cruce: "entrada", inicio: "2026-10-01T12:00:00+00:00",
      inicioLocal: "2026-10-01T09:00:00", duracionFueraS: null, distanciaEjeM: null,
      abierto: false, antes: false },
    { deviceId: "1", geofenceId: "7", cruce: "salida", inicio: "2026-10-01T15:30:00+00:00",
      inicioLocal: "2026-10-01T12:30:00", duracionFueraS: null, distanciaEjeM: null,
      abierto: false, antes: false },
    { deviceId: "2", geofenceId: "7", cruce: "entrada", inicio: "2026-10-02T20:10:00+00:00",
      inicioLocal: "2026-10-02T17:10:00", duracionFueraS: null, distanciaEjeM: null,
      abierto: false, antes: false },
  ],
  geocercas: [{ id: "7", nombre: "Bodega Norte", tipo: "circle", toleranciaM: null,
                geometria: { center: { lat: -33.44, lng: -70.65 }, radius: 800 } }],
  vehiculos: [{ deviceId: "1", vehiculo: "Camión 1", patente: "" },
              { deviceId: "2", vehiculo: "Camión 2", patente: "" }],
  parametros: { reglas: ["90", "91"], vehiculos: [] },
}

/*
 * VISITAS A GEOCERCAS: un área con una visita completa, una que ya estaba
 * dentro al empezar, una abierta al cierre con su entrada CALCULADA --el
 * día que el nocturno no cubrió-- y una ruta recorrida.
 */
const cruceDeVisita = (deviceId, geofenceId, cruce, inicio, extra = {}) => {
  const local = new Date(Date.parse(inicio) - 3 * 3600e3).toISOString().slice(0, 19)
  return { deviceId, geofenceId, cruce, inicio, inicioLocal: local, lat: -33.44, lng: -70.65,
           duracionFueraS: null, distanciaEjeM: null, abierto: false, antes: false,
           fuente: "nocturno", ...extra }
}

const VISITAS_GEOCERCAS = {
  desde: "2026-10-01", hasta: "2026-10-02",
  desdeTs: "2026-10-01T03:00:00+00:00", hastaTs: "2026-10-03T03:00:00+00:00",
  distanciaTopeM: 5000,
  geocercas: [
    { id: "7", nombre: "Bodega Norte", tipo: "circle", toleranciaM: null, activa: true,
      grupos: ["3"], geometria: { center: { lat: -33.44, lng: -70.65 }, radius: 800 },
      dias: { nocturno: 1, calculado: 1, sinDatos: 0, diasSinDatos: [] },
      // Editada a mitad del periodo: el 01-10 se midio con la forma anterior.
      formaActualDesde: "2026-10-01T18:00:00", diasConFormaAnterior: ["2026-10-01"] },
    { id: "8", nombre: "Ruta 5 Sur", tipo: "route", toleranciaM: 100, activa: true, grupos: [],
      geometria: { coordinates: [[-33.45, -70.66], [-33.6, -70.7], [-33.8, -70.75]] },
      dias: { nocturno: 2, calculado: 0, sinDatos: 0, diasSinDatos: [] } },
  ],
  cruces: [
    cruceDeVisita("1", "7", "entrada", "2026-09-30T22:00:00+00:00", { antes: true }),
    cruceDeVisita("1", "7", "salida", "2026-10-01T11:00:00+00:00"),
    cruceDeVisita("1", "7", "entrada", "2026-10-01T14:00:00+00:00"),
    cruceDeVisita("1", "7", "salida", "2026-10-01T16:30:00+00:00"),
    cruceDeVisita("2", "7", "entrada", "2026-10-02T20:10:00+00:00", { fuente: "calculado" }),
    cruceDeVisita("2", "8", "entrada", "2026-10-01T12:00:00+00:00", { lat: -33.5, lng: -70.68 }),
    cruceDeVisita("2", "8", "salida", "2026-10-01T13:15:00+00:00", { lat: -33.7, lng: -70.72 }),
  ],
  vehiculos: [{ deviceId: "1", vehiculo: "Camión 1", patente: "" },
              { deviceId: "2", vehiculo: "Camión 2", patente: "" }],
  parametros: { geocercas: [], grupos: [], vehiculos: [] },
}

/*
 * VIAJES Y DETENCIONES, como los devuelve `/api/viajes`: un viaje, una
 * detencion con el motor encendido un rato, una DEDUCIDA de un hueco del
 * equipo --que se presenta distinta-- y un viaje en curso.
 */
const tramoDeViaje = (equipoId, vehiculo, tipo, ini, fin, extra = {}) => {
  const local = (iso) => new Date(Date.parse(iso) - 3 * 3600e3).toISOString().slice(0, 19)
  return {
    tipo, equipoId, vehiculo, fecha: local(ini).slice(0, 10), inicio: ini, fin,
    inicioLocal: local(ini), finLocal: local(fin), duracionS: (Date.parse(fin) - Date.parse(ini)) / 1000,
    viene: false, sigue: false, enCurso: false,
    posicion: { inicio: { lat: -33.44, lng: -70.65 }, fin: { lat: -33.46, lng: -70.6 } },
    direccion: "Av. Matta 1200, Santiago", direccionFin: "Ruta 68, Curacaví",
    kmGps: null, kmCan: null, velMax: null, motorS: 0, sinReportarS: 0, deducida: false,
    maniobras: 0, sinDatosS: 0, paradasBreves: 0, puntos: 20, fuente: "nocturno", ...extra,
  }
}

const VIAJES = {
  desde: "2026-10-01", hasta: "2026-10-02",
  desdeTs: "2026-10-01T03:00:00+00:00", hastaTs: "2026-10-03T03:00:00+00:00",
  minDetencionS: 600, corteM: 300, velMarcha: 3,
  vehiculos: [{ deviceId: "1", vehiculo: "Camión 1", patente: "ABCD11" },
              { deviceId: "2", vehiculo: "Camión 2", patente: "ABCD12" }],
  tramos: [
    tramoDeViaje("1", "Camión 1", "detencion", "2026-10-01T03:00:00+00:00", "2026-10-01T11:00:00+00:00",
                 { viene: true, motorS: 900 }),
    tramoDeViaje("1", "Camión 1", "viaje", "2026-10-01T11:00:00+00:00", "2026-10-01T12:40:00+00:00",
                 { kmGps: 82.4, velMax: 96 }),
    tramoDeViaje("1", "Camión 1", "detencion", "2026-10-01T12:40:00+00:00", "2026-10-01T13:30:00+00:00",
                 { deducida: true, sinReportarS: 3000, direccion: "Bodega Norte, Pudahuel" }),
    tramoDeViaje("1", "Camión 1", "viaje", "2026-10-01T13:30:00+00:00", "2026-10-01T15:00:00+00:00",
                 { kmGps: 40.1, velMax: 88, sigue: true, enCurso: true }),
    tramoDeViaje("2", "Camión 2", "detencion", "2026-10-01T03:00:00+00:00", "2026-10-03T03:00:00+00:00",
                 { viene: true, sigue: true, motorS: 2400 }),
  ],
  // Las cuentas por dia las pone `viajes.por_dia`: la detencion de dos
  // dias del Camion 2 se cuenta el 01 y su motor se reparte entre los dos.
  resumen: [
    { equipoId: "1", fecha: "2026-10-01", segundosEnMarcha: 11400, segundosDetenido: 31800, puntos: 400,
      viajes: 2, km: 122.5, detenciones: 2, deducidas: 1, motorS: 900, fuente: "nocturno" },
    { equipoId: "2", fecha: "2026-10-01", segundosEnMarcha: 0, segundosDetenido: 86400, puntos: 96,
      viajes: 0, km: 0, detenciones: 1, deducidas: 0, motorS: 1200, fuente: "nocturno" },
    { equipoId: "2", fecha: "2026-10-02", segundosEnMarcha: 0, segundosDetenido: 86400, puntos: 96,
      viajes: 0, km: 0, detenciones: 0, deducidas: 0, motorS: 1200, fuente: "nocturno" },
  ],
  // Las sumas, los lugares y las detenciones largas, de `viajes.Agregador`.
  porVehiculo: [
    { equipoId: "1", vehiculo: "Camión 1", viajes: 2, detenciones: 2, km: 122.5, velMax: 96,
      segundosEnMarcha: 11400, segundosDetenido: 31800, motorS: 900, segundosEnDetenciones: 31800,
      deducidas: 1, sinReportarS: 3000, calculados: 0 },
    { equipoId: "2", vehiculo: "Camión 2", viajes: 0, detenciones: 1, km: 0, velMax: null,
      segundosEnMarcha: 0, segundosDetenido: 172800, motorS: 2400, segundosEnDetenciones: 172800,
      deducidas: 0, sinReportarS: 0, calculados: 0 },
  ],
  lugares: { total: 2, lista: [
    { lugar: "Av. Matta 1200, Santiago", detenciones: 2, vehiculos: 2, segundos: 201600, motorS: 3300 },
    { lugar: "Bodega Norte, Pudahuel", detenciones: 1, vehiculos: 1, segundos: 3000, motorS: 0 },
  ] },
  puntos: [{ lat: -33.44, lng: -70.65, deducida: false, motor: true },
           { lat: -33.46, lng: -70.6, deducida: true, motor: false }],
  motorLargas: { total: 1, lista: [{ equipoId: "2", vehiculo: "Camión 2", inicioLocal: "2026-10-01T00:00:00",
                                     motorS: 2400, lugar: "Av. Matta 1200, Santiago" }] },
  tramosTotal: 5, tramosIncluidos: true, topeTramos: 20000,
  parametros: { vehiculos: [] },
}

/*
 * LO QUE HAY QUE HACER ANTES DE «GENERAR», por informe. Lo comparten la
 * previa y la de inmunes: el de eventos no sale sin elegir reglas, y si
 * cada prueba lo eligiera a su manera, una mediria otro informe.
 */
const ANTES_DE_GENERAR = {
  "Eventos de reglas": async (p) => {
    await p.locator('[data-prueba="regla-90"]').check()
    await p.locator('[data-prueba="regla-91"]').check()
  },
}
ANTES_DE_GENERAR["Eventos de reglas — informe profesional"] = ANTES_DE_GENERAR["Eventos de reglas"]

/*
 * LAS VARIANTES: el mismo informe con otra opcion que cambia el PDF. Viajes
 * y detenciones sale «Por vehiculo» con el PERIODO de las pruebas --tiene
 * mas de 7 dias, y esa es la sugerencia--, y el Resumen y el Detalle son
 * otras tablas que se prueban aparte, con lo que solo ellas dicen.
 */
const VARIANTES = [
  { nombre: "Viajes y detenciones", etiqueta: "Viajes y detenciones (detalle)",
    antes: (p) => p.locator('[data-prueba="presentacion-viajes"]').selectOption("detalle") },
  { nombre: "Viajes y detenciones — informe profesional",
    etiqueta: "Viajes y detenciones — informe profesional (detalle)",
    antes: (p) => p.locator('[data-prueba="presentacion-viajes"]').selectOption("detalle") },
  { nombre: "Viajes y detenciones", etiqueta: "Viajes y detenciones (resumen)",
    antes: (p) => p.locator('[data-prueba="presentacion-viajes"]').selectOption("resumen") },
]

/*
 * EL PERIODO DE LAS FIXTURES, Y POR QUE LAS PRUEBAS LO ESCRIBEN.
 *
 * Todos los datos de aca estan fechados entre el 28-09 y el 09-10-2026.
 * El formulario, en cambio, arranca en LOS ULTIMOS SIETE DIAS contados
 * desde hoy, y los informes filtran las filas por el periodo pedido.
 *
 * O sea que la prueba de la previa dependia del RELOJ: funciono hasta el
 * 10-10-2026 y a partir del 11 el rango por defecto dejo de tocar
 * ningun dia con datos, el informe salia con cero filas --con su PDF
 * vacio y todo, asi que el visor aparecia igual-- y "Exportar PDF"
 * quedaba deshabilitado. Visto el 15-10-2026: parecia un defecto de la
 * exportacion y era el almanaque.
 *
 * Por eso las pruebas ESCRIBEN el periodo y no confian en el valor por
 * defecto. Es un rango que cubre todas las fechas de las fixtures, asi
 * que ningun informe se queda sin filas por filtro.
 */
const PERIODO = { desde: "2026-09-28", hasta: "2026-10-09" }

/*
 * LOS INFORMES QUE SE PRUEBAN, EN UN SOLO LUGAR.
 *
 * Los dos recorridos de Firefox --el de las descargas y el de la vista
 * previa-- tenian su propia lista, asi que un informe nuevo podia entrar
 * a uno y no al otro. El de la previa cuenta los botones "Ejecutar" de
 * la pantalla y los compara contra esta lista: si alguien agrega un
 * informe al catalogo y no lo agrega aca, la prueba falla y dice cual
 * falta, en vez de pasar en verde sin mirarlo.
 */
const INFORMES = [
  "Kilometraje diario",
  "Kilometraje diario — informe profesional",
  "Excesos de velocidad",
  "Excesos de velocidad — informe profesional",
  "Horas de motor y ralentí",
  "Horas de motor y ralentí — informe profesional",
  "Consumo de combustible",
  "Consumo de combustible — informe profesional",
  "Temperatura de carga",
  "Temperatura de carga — informe profesional",
  "Registro de temperatura",
  "Eventos de reglas",
  "Eventos de reglas — informe profesional",
  "Visitas a geocercas",
  "Visitas a geocercas — informe profesional",
  "Viajes y detenciones",
  "Viajes y detenciones — informe profesional",
]

export {
  ALERTAS_ITINERARIO, RECORRIDO, DIA_ITINERARIO,
  EQUIPOS, USUARIO, DIAS, EXCESOS, HORAS,
  CONSUMO, CONSUMO_ANTES, VEHICULOS_CAN, EVENTOS, INFORMES, PERIODO,
  EVENTOS_REGLAS, VISITAS_GEOCERCAS, VIAJES, ANTES_DE_GENERAR, VARIANTES,
  SONDAS, HORAS_TEMP, EXCURSIONES, INTERVALOS_TEMP, LECTURAS_REGISTRO,
}
