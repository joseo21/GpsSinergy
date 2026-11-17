/**
 * El modelo del REGISTRO DE TEMPERATURA: las lecturas, una por fila.
 *
 * No agrega nada. Al revés que el básico --que resume en intervalos
 * fijos-- acá cada fila es un instante y las columnas son las sondas.
 *
 * LA CELDA SE COMPLETA CON EL VALOR EN VIGENCIA, y esto es lo único que
 * hay que entender de este archivo. `temperatura_lecturas` guarda los
 * CAMBIOS, un latido cada diez minutos y los bordes de los silencios;
 * no guarda las repeticiones. Un instante entra en la serie si cambió
 * ALGUNA sonda, y casi nunca cambian las dos a la vez: medido en
 * HXHR49, el 91 % de las filas tiene una sola sonda guardada.
 *
 * Mostrar esa celda vacía sería mentir por omisión --se leería como
 * "la sonda no midió"-- cuando lo que pasó es que marcaba lo mismo. Se
 * completa con el último valor que registró esa sonda, y eso NO es una
 * estimación: comparado contra la telemetría cruda de HXHR49 del 05-10,
 * 21.856 celdas, el 100 % idénticas.
 *
 * El arrastre CADUCA a la media hora, que es el mismo hueco que usa el
 * resto del informe: pasado eso no se sabe qué marcaba la sonda, y la
 * celda dice "sin dato".
 */

/* Cuántas filas entran en el PDF. Medido: 38 filas por página y 1,06 MB
 * cada mil, así que 2.000 son 52 páginas y 2,1 MB. Por arriba de eso el
 * PDF sale igual --con el resumen y el gráfico-- pero sin la tabla, y
 * el registro completo va en el Excel. */
export const TOPE_FILAS_PDF = 2000

/* Más de esto sin reportar y no hay valor en vigencia: es un hueco. La
 * misma media hora que `excursiones_temperatura.HUECO_MIN`. */
const HUECO_S = 30 * 60

const numero = (valor) => {
  const n = Number(valor)
  return Number.isFinite(n) ? n : null
}

/** Una celda está fuera cuando la sonda tiene rango y el valor se salió. */
const fueraDeRango = (sonda, grados) =>
  Boolean(sonda.minC !== null && sonda.minC !== undefined && grados !== null
    && (grados < sonda.minC || grados > sonda.maxC))

/**
 * Las filas de un vehículo: una por instante, una columna por sonda.
 *
 * Devuelve también los puntos de cada sonda para el gráfico, con sus
 * SEGUNDOS y no con su índice: acá las marcas no son parejas --este
 * equipo reporta cada 5 segundos andando y cada 130 detenido-- así que
 * el eje de tiempo sale del instante y no de la posición.
 */
export const filasDeVehiculo = (vehiculo) => {
  const sondas = vehiculo.sondas || []
  const marcas = vehiculo.marcas || []
  const segundos = vehiculo.segundos || []

  const guardadas = sondas.map((s) => {
    const m = new Map()
    const lista = (vehiculo.lecturas || {})[String(s.sonda)] || []
    lista.forEach(([i, c]) => m.set(i, c))
    return m
  })

  /* El valor en vigencia al empezar: lo manda el servidor con sus
   * segundos negativos, porque el arrastre caduca desde la lectura que
   * lo dejó y no desde el inicio del período. */
  const vigente = sondas.map((s) => (s.previa
    ? { grados: numero(s.previa.c), seg: Number(s.previa.s) }
    : null))

  const puntos = sondas.map(() => [])
  const filas = []
  let arrastradas = 0
  let sinDato = 0

  marcas.forEach((marca, i) => {
    const seg = Number(segundos[i]) || 0
    const celdas = sondas.map((s, j) => {
      if (guardadas[j].has(i)) {
        const grados = guardadas[j].get(i)
        vigente[j] = { grados, seg }
        puntos[j].push({ seg, grados })
        return { grados, fuera: fueraDeRango(s, grados), arrastrada: false }
      }
      if (vigente[j] && seg - vigente[j].seg <= HUECO_S) {
        arrastradas += 1
        return {
          grados: vigente[j].grados,
          fuera: fueraDeRango(s, vigente[j].grados),
          arrastrada: true,
        }
      }
      sinDato += 1
      return null
    })

    filas.push({ marca, seg, celdas })
  })

  return { filas, puntos, arrastradas, sinDato }
}

export const buildTemperatureLogModel = ({
  vehiculos = [], totales = null, rangoPedido = null, desde = "", hasta = "",
} = {}) => {
  const assets = vehiculos.map((v) => ({
    ...v,
    registro: filasDeVehiculo(v),
  }))

  const filas = assets.reduce((t, v) => t + v.registro.filas.length, 0)
  const lecturas = assets.reduce(
    (t, v) => t + v.sondas.reduce((n, s) => n + (Number(s.lecturas) || 0), 0), 0,
  )

  return {
    assets,
    desde,
    hasta,
    rangoPedido,
    totals: {
      vehiculos: assets.length,
      sondas: assets.reduce((t, v) => t + v.sondas.length, 0),
      filas,
      lecturas: totales?.lecturas ?? lecturas,
      arrastradas: assets.reduce((t, v) => t + v.registro.arrastradas, 0),
      conRango: assets.reduce(
        (t, v) => t + v.sondas.filter((s) => s.minC !== null && s.minC !== undefined).length,
        0,
      ),
      fuera: assets.reduce(
        (t, v) => t + v.registro.filas.reduce(
          (n, f) => n + f.celdas.filter((c) => c && c.fuera && !c.arrastrada).length, 0,
        ), 0,
      ),
      /*
       * SI LA TABLA ENTRA EN EL PDF. Por arriba del tope el PDF sale con
       * el resumen y el gráfico del período completo, sin la tabla, y
       * dice dónde está el registro: en el Excel, entero.
       */
      entraEnElPdf: filas <= TOPE_FILAS_PDF,
    },
  }
}

/** Los avisos del pie: lo que el informe hizo y por qué. */
export const buildTemperatureLogObservations = (model) => {
  const o = []
  const t = model.totals

  if (t.arrastradas) {
    o.push(
      "Las lecturas sin cambio se muestran con el último valor registrado por " +
      "la sonda. La serie guarda los cambios, no las repeticiones.",
    )
  }

  if (!t.entraEnElPdf) {
    o.push(
      `El registro tiene ${t.filas.toLocaleString("es-CL")} lecturas; va completo ` +
      "en el Excel adjunto.",
    )
  }

  if (!t.conRango) {
    o.push(
      "Ninguna sonda tiene rango definido, así que no se marca ningún valor como " +
      "fuera de rango. El rango se carga en la ficha del vehículo.",
    )
  }

  if (model.rangoPedido?.sondas) {
    const n1 = (v) => Number(v).toLocaleString("es-CL", {
      minimumFractionDigits: 1, maximumFractionDigits: 1,
    })
    o.push(
      `El rango ${n1(model.rangoPedido.minC)} a ${n1(model.rangoPedido.maxC)} °C ` +
      `pedido al ejecutar se aplicó a ${model.rangoPedido.sondas} ` +
      `${model.rangoPedido.sondas === 1 ? "sonda" : "sondas"} sin rango propio.`,
    )
  }

  return o
}
