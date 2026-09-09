import { haversineDistanceMeters } from "./routeComparisonUtils.js"

/**
 * Inteligencia de las geocercas de ruta.
 *
 * Hasta ahora una geocerca de ruta respondia una sola pregunta, y con un
 * booleano: `isPointInsideRoute`, o sea "esta el vehiculo a menos de X
 * metros de alguna recta". No sabia por donde va, ni si avanza o
 * retrocede, ni cuanto le falta, ni cuando se salio.
 *
 * Casi todo eso sale de una sola operacion: proyectar la posicion sobre
 * la polilinea. La proyeccion da dos distancias, y cada una responde una
 * pregunta distinta:
 *
 *   - transversal (cross-track): que tan lejos esta del camino. Es el
 *     corredor: comparada con la tolerancia dice dentro o fuera.
 *   - longitudinal (along-track): cuanto lleva recorrido MEDIDO SOBRE LA
 *     RUTA, no en linea recta. De ahi salen avance, distancia restante
 *     y, comparando dos posiciones seguidas, el sentido de marcha.
 *
 * Todo aca es geometria pura sobre los puntos que reciba. No pide nada
 * ni guarda nada: la evaluacion en vivo con alertas necesita correr en
 * el servidor, y hacerla en el navegador seria repetir el problema de
 * las geocercas guardadas en localStorage.
 */

const METROS_POR_GRADO_LAT = 111320

const esPuntoValido = (punto) => {
  return Number.isFinite(Number(punto?.lat)) && Number.isFinite(Number(punto?.lng))
}

const aRadianes = (valor) => (Number(valor) * Math.PI) / 180

/**
 * Plano local en metros centrado en `origen`. A escala de una ruta
 * (decenas de kilometros) el error de aplanar la Tierra es despreciable
 * y permite proyectar con algebra simple en vez de trigonometria
 * esferica.
 */
const aMetros = (punto, origen) => {
  const metrosPorGradoLng = METROS_POR_GRADO_LAT * Math.cos(aRadianes(origen.lat))

  return {
    x: (Number(punto.lng) - Number(origen.lng)) * metrosPorGradoLng,
    y: (Number(punto.lat) - Number(origen.lat)) * METROS_POR_GRADO_LAT,
  }
}

const aCoordenadas = ({ x, y }, origen) => {
  const metrosPorGradoLng = METROS_POR_GRADO_LAT * Math.cos(aRadianes(origen.lat))

  return {
    lat: Number(origen.lat) + y / METROS_POR_GRADO_LAT,
    lng: Number(origen.lng) + x / metrosPorGradoLng,
  }
}

/**
 * Proyecta el punto sobre un segmento y devuelve donde cae.
 *
 * `t` es la posicion dentro del segmento, de 0 a 1, recortada a ese
 * rango: si el punto queda "antes" del inicio o "despues" del fin, la
 * proyeccion es el extremo. Sin ese recorte, un vehiculo parado a un
 * costado del final de la ruta figuraria mas adelante que el final.
 */
const proyectarEnSegmento = (punto, inicio, fin) => {
  const origen = inicio
  const p = aMetros(punto, origen)
  const f = aMetros(fin, origen)

  const largoAlCuadrado = f.x * f.x + f.y * f.y

  if (!largoAlCuadrado) {
    return { t: 0, distanciaMetros: Math.hypot(p.x, p.y), punto: inicio }
  }

  const t = Math.max(0, Math.min(1, (p.x * f.x + p.y * f.y) / largoAlCuadrado))
  const cercano = { x: f.x * t, y: f.y * t }

  return {
    t,
    distanciaMetros: Math.hypot(p.x - cercano.x, p.y - cercano.y),
    punto: aCoordenadas(cercano, origen),
  }
}

/** Distancia acumulada hasta cada vertice. Se calcula una sola vez. */
export const medirRuta = (coordenadas = []) => {
  const puntos = (coordenadas || []).filter(esPuntoValido)
  const acumulado = [0]

  for (let i = 1; i < puntos.length; i += 1) {
    acumulado.push(acumulado[i - 1] + haversineDistanceMeters(puntos[i - 1], puntos[i]))
  }

  return {
    puntos,
    acumulado,
    largoMetros: acumulado[acumulado.length - 1] || 0,
  }
}

/**
 * Ubica una posicion respecto de la ruta.
 *
 * Devuelve `null` si la ruta no tiene al menos dos puntos o la posicion
 * no es valida: sin eso no hay nada que medir, y devolver ceros haria
 * pasar por "al inicio de la ruta" a algo que no esta en la ruta.
 */
export const ubicarEnRuta = (punto, coordenadas = [], medida = null) => {
  if (!esPuntoValido(punto)) return null

  const ruta = medida || medirRuta(coordenadas)

  if (ruta.puntos.length < 2) return null

  let mejor = null

  for (let i = 1; i < ruta.puntos.length; i += 1) {
    const inicio = ruta.puntos[i - 1]
    const fin = ruta.puntos[i]
    const proyeccion = proyectarEnSegmento(punto, inicio, fin)

    if (mejor && proyeccion.distanciaMetros >= mejor.distanciaMetros) continue

    mejor = {
      distanciaMetros: proyeccion.distanciaMetros,
      indiceSegmento: i - 1,
      puntoEnRuta: proyeccion.punto,
      avanceMetros: ruta.acumulado[i - 1] + haversineDistanceMeters(inicio, fin) * proyeccion.t,
    }
  }

  if (!mejor) return null

  const restanteMetros = Math.max(0, ruta.largoMetros - mejor.avanceMetros)

  return {
    distanciaAlCorredorMetros: mejor.distanciaMetros,
    avanceMetros: mejor.avanceMetros,
    restanteMetros,
    largoRutaMetros: ruta.largoMetros,
    avanceRatio: ruta.largoMetros ? mejor.avanceMetros / ruta.largoMetros : 0,
    indiceSegmento: mejor.indiceSegmento,
    puntoEnRuta: mejor.puntoEnRuta,
  }
}

export const estaEnElCorredor = (punto, geocerca = {}, medida = null) => {
  const ubicacion = ubicarEnRuta(punto, geocerca.coordinates || [], medida)

  if (!ubicacion) return false

  return ubicacion.distanciaAlCorredorMetros <= Number(geocerca.toleranceMeters || 100)
}

/**
 * Sentido de marcha entre dos posiciones, comparando cuanto avanzaron
 * sobre la ruta.
 *
 * El umbral existe porque un vehiculo detenido igual reporta posiciones
 * que oscilan unos metros por ruido del GPS; sin el, un camion parado
 * alternaria entre "avanza" y "retrocede" en cada reporte.
 *
 * Retroceder NO es una infraccion: muchas operaciones son de ida y
 * vuelta por el mismo camino. Es informacion, y quien la consuma decide
 * que significa.
 */
export const UMBRAL_SENTIDO_METROS = 25

export const sentidoEntre = (anterior, actual) => {
  if (!anterior || !actual) return "desconocido"

  const delta = actual.avanceMetros - anterior.avanceMetros

  if (Math.abs(delta) < UMBRAL_SENTIDO_METROS) return "detenido"

  return delta > 0 ? "avanza" : "retrocede"
}

const minutosEntre = (desde, hasta) => {
  const a = new Date(desde || "").getTime()
  const b = new Date(hasta || "").getTime()

  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0

  return Math.max(0, (b - a) / 60000)
}

/**
 * Agrupa los puntos fuera del corredor en tramos de desvio continuos.
 *
 * Un desvio no es un punto suelto sino un episodio: se salio aca, estuvo
 * afuera tanto tiempo, se alejo tanto, y volvio alla. Contar puntos
 * sueltos daria "47 desvios" para lo que la persona vio como uno solo.
 */
const agruparDesvios = (puntos = []) => {
  const tramos = []
  let actual = null

  puntos.forEach((punto, indice) => {
    if (punto.fueraDelCorredor) {
      if (!actual) {
        actual = {
          desde: punto.timestamp,
          hasta: punto.timestamp,
          puntos: 1,
          maxDistanciaMetros: punto.distanciaAlCorredorMetros,
          entradaIndice: indice,
          salidaIndice: indice,
        }
      } else {
        actual.hasta = punto.timestamp
        actual.puntos += 1
        actual.salidaIndice = indice
        actual.maxDistanciaMetros = Math.max(
          actual.maxDistanciaMetros,
          punto.distanciaAlCorredorMetros,
        )
      }

      return
    }

    if (actual) {
      tramos.push({ ...actual, minutos: minutosEntre(actual.desde, actual.hasta) })
      actual = null
    }
  })

  if (actual) tramos.push({ ...actual, minutos: minutosEntre(actual.desde, actual.hasta) })

  return tramos
}

/**
 * Analiza un recorrido completo contra una geocerca de ruta.
 *
 * `puntos` son posiciones ordenadas en el tiempo, tal como las entrega
 * el historial. Devuelve cada punto anotado mas un resumen: cumplimiento,
 * avance alcanzado, sentido predominante y los tramos de desvio.
 */
export const analizarRecorrido = ({ geocerca = {}, puntos = [] } = {}) => {
  const medida = medirRuta(geocerca.coordinates || [])
  const tolerancia = Number(geocerca.toleranceMeters || 100)

  if (medida.puntos.length < 2) {
    return { puntos: [], tramosDesvio: [], resumen: null }
  }

  let anterior = null
  let avanceMaximo = 0
  let avances = 0
  let retrocesos = 0

  const anotados = puntos
    .map((punto) => {
      const ubicacion = ubicarEnRuta(punto, medida.puntos, medida)

      if (!ubicacion) return null

      const sentido = sentidoEntre(anterior, ubicacion)

      if (sentido === "avanza") avances += 1
      if (sentido === "retrocede") retrocesos += 1

      anterior = ubicacion
      avanceMaximo = Math.max(avanceMaximo, ubicacion.avanceMetros)

      return {
        ...punto,
        ...ubicacion,
        sentido,
        fueraDelCorredor: ubicacion.distanciaAlCorredorMetros > tolerancia,
      }
    })
    .filter(Boolean)

  if (!anotados.length) return { puntos: [], tramosDesvio: [], resumen: null }

  const fuera = anotados.filter((punto) => punto.fueraDelCorredor)
  const tramosDesvio = agruparDesvios(anotados)

  return {
    puntos: anotados,
    tramosDesvio,
    resumen: {
      toleranciaMetros: tolerancia,
      largoRutaMetros: medida.largoMetros,
      avanceMaximoMetros: avanceMaximo,
      avanceRatio: medida.largoMetros ? avanceMaximo / medida.largoMetros : 0,
      restanteMetros: Math.max(0, medida.largoMetros - avanceMaximo),
      puntosFuera: fuera.length,
      cumplimiento: 100 - (fuera.length / anotados.length) * 100,
      maxDesvioMetros: fuera.length
        ? Math.max(...fuera.map((punto) => punto.distanciaAlCorredorMetros))
        : 0,
      tramosDesvio: tramosDesvio.length,
      // Sentido predominante del recorrido completo. Un recorrido de ida
      // y vuelta da "mixto": ni avanza ni retrocede de forma clara.
      sentido:
        avances > retrocesos * 2 ? "avanza" : retrocesos > avances * 2 ? "retrocede" : "mixto",
    },
  }
}

const formatearKm = (metros) => {
  const km = Number(metros || 0) / 1000

  return km >= 10 ? `${Math.round(km)} km` : `${km.toFixed(1)} km`
}

/**
 * Etiqueta corta para la tabla de flota y el globo del mapa: el nombre
 * de la ruta con el avance. "Ruta Norte · 62%" dice de un vistazo mas
 * que "Ruta Norte" a secas.
 */
export const etiquetaDeAvance = (geocerca = {}, punto = null) => {
  const nombre = String(geocerca?.name || "").trim()

  if (!nombre || geocerca?.type !== "route") return nombre

  const ubicacion = ubicarEnRuta(punto, geocerca.coordinates || [])

  if (!ubicacion || !ubicacion.largoRutaMetros) return nombre

  return `${nombre} · ${Math.round(ubicacion.avanceRatio * 100)}%`
}

export const resumenDeRuta = (geocerca = {}) => {
  const medida = medirRuta(geocerca?.coordinates || [])

  return {
    puntos: medida.puntos.length,
    largoMetros: medida.largoMetros,
    largoLabel: formatearKm(medida.largoMetros),
    toleranciaMetros: Number(geocerca?.toleranceMeters || 100),
  }
}
