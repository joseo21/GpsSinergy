/**
 * Como llegar desde un vehiculo hasta una geocerca, por calles.
 *
 * Aca no se dibuja ni se consulta la red: se decide QUE preguntar y COMO
 * presentar la respuesta. El trazado lo hace OSRM a traves del proxy
 * `/api/rutas` y el dibujo lo hace Leaflet.
 */

import { haversineDistanceMeters } from "./routeComparisonUtils.js"

/* Cuantos puntos del borde de un circulo se prueban como destino. */
const PUNTOS_DE_BORDE = 16

/**
 * Cuanto puede alejarse un candidato de una calle para aceptarlo.
 *
 * 60 m es lo que separa "el porton da a la calle" de "esto cae en medio de
 * un campo". Mas laxo haria que una bodega sin acceso rutee a una calle que
 * no lleva a ella; mas estricto descartaria accesos legitimos por un camino
 * sin nombre en OSM.
 */
export const MAX_METROS_A_CALLE = 60

/*
 * Cuanto puede estar un punto de ENTRADA de la calle mas cercana. Es mas
 * generoso que el del vehiculo (60 m) porque el borde de una geocerca rural o
 * de un patio grande cae lejos del camino sin que eso sea un error: del
 * vehiculo sabemos donde esta, del portón no.
 */
export const MAX_METROS_A_ENTRADA = 200

/* Cuantos destinos se prueban contra el servidor de rutas por cada clic. */
export const MAX_DESTINOS_A_PROBAR = 4

/**
 * El multiplicador del tiempo segun el tipo de activo.
 *
 * OSRM rutea con el perfil de AUTO: es el unico que tenemos, y su tiempo
 * subestima a un vehiculo pesado. De los 104 equipos de la flota, mas de la
 * mitad no es un auto (23 buses, 22 camiones, 11 remolques).
 *
 * LO QUE ESTO NO ARREGLA, y hay que decirlo donde se vea: corrige el TIEMPO,
 * no la RUTA. El perfil de auto puede mandar un camion por una calle donde no
 * puede pasar -- un puente con limite de peso, un tunel bajo, una calle
 * prohibida para carga -- y ningun multiplicador arregla eso. La respuesta
 * completa es un perfil de camion en el servidor de rutas.
 *
 * Los valores son configuracion, no verdad revelada: se ajustan con la
 * experiencia de la flota, igual que `fuelEfficiencyRanges`.
 */
export const MULTIPLICADOR_POR_TIPO = {
  car: 1.0,
  pickup: 1.0,
  bus: 1.2,
  truck: 1.3,
  trailer: 1.45,
}

/** Los tipos donde la ruta puede ser ilegal, no solo lenta. */
export const TIPOS_CON_RESTRICCIONES = ["truck", "trailer"]

const NOMBRE_DE_TIPO = {
  car: "auto",
  pickup: "camioneta",
  bus: "bus",
  truck: "camión",
  trailer: "remolque",
}

export const MOTIVOS = {
  SIN_POSICION: "sin-posicion",
  VEHICULO_LEJOS: "vehiculo-lejos-de-calle",
  SIN_RUTA: "sin-ruta",
  SIN_GEOCERCAS: "sin-geocercas",
}

export const MENSAJES = {
  [MOTIVOS.SIN_POSICION]:
    "El vehículo no tiene posición GPS válida. No se puede calcular una ruta.",
  [MOTIVOS.VEHICULO_LEJOS]:
    "El vehículo está a más de 60 m de una calle conocida. No se puede calcular una ruta por calles.",
  [MOTIVOS.SIN_RUTA]: "No hay ruta por calle hasta esta geocerca.",
  [MOTIVOS.SIN_GEOCERCAS]: "No hay geocercas activas en esta empresa.",
}

/*
 * `Number(null)` es 0 y `Number("")` tambien: sin esta guarda, una distancia
 * ausente se muestra como "0 m" y un tiempo ausente como "1 min". Es el mismo
 * error que ya se barrio en toda la plataforma, y se volvio a escribir aca --
 * lo detecto la prueba del formato.
 */
const numero = (valor) => {
  if (valor === null || valor === undefined || valor === "") return null

  const n = Number(valor)

  return Number.isFinite(n) ? n : null
}

/**
 * La posicion del vehiculo, o null.
 *
 * Un punto sin fix GPS no sirve: rutear desde una coordenada mala dibuja una
 * ruta desde donde el vehiculo no esta, y eso es peor que no dibujar nada.
 */
export const posicionDelVehiculo = (activo = {}) => {
  const lat = numero(activo.lat ?? activo.latitude ?? activo.latitud)
  const lng = numero(activo.lng ?? activo.lon ?? activo.longitude ?? activo.longitud)

  if (lat === null || lng === null) return null
  if (lat === 0 && lng === 0) return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null

  const fix = activo.gpsFix ?? activo.fix

  if (fix === false) return null
  if (typeof fix === "string") {
    const texto = fix
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .trim()

    if (["sin fix", "sin senal", "no fix", "invalid", "0"].includes(texto)) return null
  }

  return { lat, lng }
}

/** El centro de una geocerca, para ordenar por cercania. */
export const centroDeGeocerca = (geocerca = {}) => {
  if (geocerca.center) {
    const lat = numero(geocerca.center.lat)
    const lng = numero(geocerca.center.lng)

    if (lat !== null && lng !== null) return { lat, lng }
  }

  const puntos = (geocerca.coordinates || [])
    .map((p) => ({ lat: numero(p?.lat), lng: numero(p?.lng) }))
    .filter((p) => p.lat !== null && p.lng !== null)

  if (!puntos.length) return null

  return {
    lat: puntos.reduce((s, p) => s + p.lat, 0) / puntos.length,
    lng: puntos.reduce((s, p) => s + p.lng, 0) / puntos.length,
  }
}

/**
 * Las geocercas ordenadas por cercania al vehiculo, en linea recta.
 *
 * En LINEA RECTA y no por calle a proposito: ordenar por calle exigiria una
 * ruta por cada geocerca antes de mostrar la lista, y con once geocercas son
 * once consultas para llenar un menu que el usuario todavia no eligio.
 * La recta ordena bien en la practica y cuesta cero.
 */
export const ordenarGeocercasPorCercania = (geocercas = [], vehiculo = null) => {
  const activas = geocercas.filter((g) => g && g.activo !== false && g.active !== false)

  const conDistancia = activas.map((geocerca) => {
    const centro = centroDeGeocerca(geocerca)
    const metros =
      centro && vehiculo ? haversineDistanceMeters(vehiculo, centro) : Number.POSITIVE_INFINITY

    return { geocerca, centro, metros }
  })

  return conDistancia.sort((uno, otro) => uno.metros - otro.metros)
}

/** "18,4 km" o "840 m": debajo del kilometro, metros. */
export const formatearDistancia = (metros) => {
  const n = numero(metros)

  if (n === null) return "-"
  if (n < 1000) return `${Math.round(n)} m`

  return `${(n / 1000).toLocaleString("es-CL", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} km`
}

/** "25 min" o "2 h 15 min". */
export const formatearDuracion = (segundos) => {
  const n = numero(segundos)

  if (n === null) return "-"

  const minutos = Math.max(1, Math.round(n / 60))

  if (minutos < 60) return `${minutos} min`

  return `${Math.floor(minutos / 60)} h ${minutos % 60} min`
}

/**
 * Los candidatos de destino, del mas cercano al vehiculo al mas lejano.
 *
 * NO el centro geometrico: el centro de una bodega cae en medio de la nave y
 * ahi no llega ninguna calle. Se prueban puntos del borde --por donde se
 * entra-- y el centro queda ULTIMO, como red.
 */
export const candidatosDeDestino = (geocerca = {}, vehiculo = null) => {
  const centro = centroDeGeocerca(geocerca)

  if (!centro) return []

  const candidatos = []

  /*
   * `type` es el campo del adaptador (`{id, type, name, ...}` + `center`/
   * `radius` o `coordinates`). Se acepta tambien `tipo` porque el editor del
   * mapa arma el borrador en castellano, y `radius` como ultima senal: una
   * geocerca con radio es un circulo aunque venga sin el tipo escrito.
   */
  if (geocerca.type === "circle" || geocerca.tipo === "circle" || geocerca.radius) {
    const radio = numero(geocerca.radius) || 0
    const grados = radio / 111_320

    for (let i = 0; i < PUNTOS_DE_BORDE; i += 1) {
      const angulo = (2 * Math.PI * i) / PUNTOS_DE_BORDE
      const cosLat = Math.cos((centro.lat * Math.PI) / 180) || 1

      candidatos.push({
        lat: centro.lat + grados * Math.sin(angulo),
        lng: centro.lng + (grados * Math.cos(angulo)) / cosLat,
      })
    }
  } else {
    const puntos = (geocerca.coordinates || [])
      .map((p) => ({ lat: numero(p?.lat), lng: numero(p?.lng) }))
      .filter((p) => p.lat !== null && p.lng !== null)

    candidatos.push(...puntos)

    // Los puntos medios de cada lado: en un poligono grande, el acceso
    // suele estar en medio de un lado y no en un vertice.
    for (let i = 0; i < puntos.length - 1; i += 1) {
      candidatos.push({
        lat: (puntos[i].lat + puntos[i + 1].lat) / 2,
        lng: (puntos[i].lng + puntos[i + 1].lng) / 2,
      })
    }
  }

  const ordenados = vehiculo
    ? candidatos.sort(
        (a, b) => haversineDistanceMeters(vehiculo, a) - haversineDistanceMeters(vehiculo, b),
      )
    : candidatos

  // El centro va al FINAL: es el peor candidato pero mejor que no rutear.
  return [...ordenados, centro]
}

/**
 * El tiempo ajustado al tipo de activo, con lo que hay que mostrar.
 *
 * Un tipo desconocido NO se penaliza: asumir 1,45 sobre un activo del que no
 * sabemos nada daria un tiempo inventado. Se asume auto y se avisa.
 */
export const ajustarDuracion = (segundos, assetType) => {
  const base = numero(segundos)
  const tipo = String(assetType || "").toLowerCase()
  const factor = MULTIPLICADOR_POR_TIPO[tipo]

  return {
    segundos: base === null ? null : base * (factor || 1),
    factor: factor || 1,
    tipo: tipo || null,
    nombreDeTipo: NOMBRE_DE_TIPO[tipo] || null,
    asumeAuto: !factor,
    conRestricciones: TIPOS_CON_RESTRICCIONES.includes(tipo),
  }
}

/**
 * El resumen que va en el panel: "18,4 km · 25 min aprox."
 *
 * Y las notas al pie, que no son decoracion: el tiempo es un estimado sin
 * trafico, y para un camion la ruta puede ser directamente ilegal.
 */
export const resumenDeRuta = ({ distanceMeters, durationSeconds, assetType } = {}) => {
  const ajuste = ajustarDuracion(durationSeconds, assetType)
  const notas = ["Estimado sin tráfico en tiempo real"]

  if (ajuste.factor !== 1) {
    notas.push(`Tiempo ajustado para ${ajuste.nombreDeTipo}`)
  }

  if (ajuste.asumeAuto) {
    notas.push("El activo no tiene tipo definido: se asume auto")
  }

  if (ajuste.conRestricciones) {
    notas.push(
      "La ruta NO considera restricciones de peso ni de altura: verificar antes de despachar",
    )
  }

  return {
    distancia: formatearDistancia(distanceMeters),
    duracion: formatearDuracion(ajuste.segundos),
    resumen: `${formatearDistancia(distanceMeters)} · ${formatearDuracion(
      ajuste.segundos,
    )} aprox.`,
    notas,
    ajuste,
  }
}

/**
 * Los destinos que vale la pena PROBAR contra el servidor de rutas.
 *
 * Cada candidato cuesta una consulta al proxy, y el proxy serializa: probar
 * los diecisiete puntos de borde de un circulo son diecisiete consultas para
 * un solo clic. Se prueban los mas cercanos al vehiculo y SIEMPRE el ultimo
 * de la lista, que es el centro: es la red de seguridad de
 * `candidatosDeDestino` y recortar de punta la dejaria afuera.
 */
export const destinosAProbar = (candidatos = [], max = MAX_DESTINOS_A_PROBAR) => {
  if (candidatos.length <= max) return [...candidatos]

  const centro = candidatos[candidatos.length - 1]

  return [...candidatos.slice(0, max - 1), centro]
}
