/**
 * Consumo de combustible de un periodo, a partir de los contadores CAN.
 *
 * DOS FUENTES, UNA POR VEHICULO
 *
 * Segun el equipo, el consumo llega en una de dos variables o en las dos.
 * En GpsGate se llaman CAN300_TotalFuelUsed y CAN300_FuelConsumed; aca
 * llegan ya traducidas por `io_definitions` como `can_total_fuel_used` y
 * `can_fuel_consumed`. Los AVL crudos no aparecen en este archivo a
 * proposito: si manana cambia el id o se suma otro modelo se toca el
 * diccionario, no el codigo.
 *
 * Para un vehiculo y un periodo se usa UNA sola: mezclarlas suma dos
 * veces los mismos litros. Cual, lo decide `seleccionarFuente` mas abajo:
 * coincidencia, credibilidad y resolucion, en ese orden.
 *
 * SON CONTADORES ACUMULADOS, NO CONSUMO DEL PERIODO
 *
 * Igual que el odometro: el numero que manda el equipo es el total
 * historico. El consumo del periodo es la DIFERENCIA entre la ultima y
 * la primera lectura, nunca la suma. Sumar las lecturas dio una vez
 * treinta y un millones de kilometros; aca daria cientos de miles de
 * litros.
 */

import { KM_MINIMOS_PARA_EVALUAR, rangoDeRendimiento } from "./fuelEfficiencyRanges.js"

/*
 * Las dos fuentes, con su resolucion medida sobre los equipos reales:
 * `can_total_fuel_used` sube de a 0,5 L y `can_fuel_consumed` de a 0,1 L.
 * Importa para desempatar: en un trayecto corto, medio litro de escalon
 * es una parte grande del total.
 */
export const FUENTES_DE_CONSUMO = [
  {
    key: "can_total_fuel_used",
    label: "Total consumido (CAN)",
    detail: "contador del vehículo",
    resolucion: 0.5,
  },
  {
    key: "can_fuel_consumed",
    label: "Consumo acumulado (CAN)",
    detail: "contador del adaptador",
    resolucion: 0.1,
  },
]

/* Cuanto pueden diferir dos fuentes y seguir considerandose la misma
 * medicion. Por encima de esto hay que elegir una. */
export const TOLERANCIA_ENTRE_FUENTES = 0.1

const PREFIJO = "io:"

/* `0` es una lectura; `null`, `""` y ausente no lo son. */
const lectura = (punto, clave) => {
  const crudo = punto?.[`${PREFIJO}${clave}`] ?? punto?.ioExtra?.[clave]

  if (crudo === null || crudo === undefined || crudo === "") return null

  const numero = Number(crudo)

  return Number.isFinite(numero) ? numero : null
}

const marcaDeTiempo = (punto) => {
  const fecha = new Date(punto?.timestamp || punto?.reportedAt || punto?.lastReport || "")

  return Number.isNaN(fecha.getTime()) ? null : fecha
}

/*
 * Cuanto tiene que bajar un contador para que sea un reinicio y no ruido.
 *
 * No toda bajada es un reinicio. En esta flota hay saltos de -6 y -627
 * metros en el odometro: ruido del equipo, no un contador que volvio a
 * cero. Tratar esos como reinicio sumaria el contador ENTERO -- ochocientos
 * mil metros por un retroceso de seis -- que es el mismo error de sumar
 * valores absolutos, disfrazado.
 *
 * Un reinicio de verdad deja el contador cerca de cero. La mitad del
 * valor anterior separa las dos cosas con margen de sobra: ningun ruido
 * de medicion borra la mitad de un acumulado historico.
 */
const FRACCION_DE_REINICIO = 0.5

/**
 * Cuanto subio un contador, tolerando reinicios y ruido.
 *
 * Si el valor BAJA mucho -- queda por debajo de la mitad del anterior --
 * se reinicio el adaptador o se cambio el equipo: se cierra el tramo y se
 * sigue contando desde el valor nuevo. Si baja poco es ruido del equipo y
 * no aporta nada, porque el vehiculo no desconsumio combustible ni
 * desanduvo kilometros.
 */
export const acumularContador = (lecturas = []) => {
  const valores = lecturas.filter((valor) => Number.isFinite(valor))

  if (valores.length < 2) {
    return { total: 0, resets: 0, first: valores[0] ?? null, last: valores.at(-1) ?? null }
  }

  let total = 0
  let resets = 0

  for (let indice = 1; indice < valores.length; indice += 1) {
    const anterior = valores[indice - 1]
    const actual = valores[indice]
    const salto = actual - anterior

    if (salto >= 0) {
      total += salto
      continue
    }

    // Bajada chica: ruido. No se suma nada y no es un reinicio.
    if (actual >= anterior * FRACCION_DE_REINICIO) continue

    /*
     * Reinicio de verdad. Lo que paso ENTRE la ultima lectura vieja y la
     * primera nueva no se sabe, asi que no se suma nada: se cierra el
     * tramo y se sigue contando desde el valor nuevo.
     *
     * Sumar el valor nuevo entero -- que es lo que hacia antes -- solo
     * seria correcto si el contador arrancara siempre en cero. Un equipo
     * de reemplazo puede traer kilometros propios, y entonces ese numero
     * es recorrido inventado.
     */
    resets += 1
  }

  return { total, resets, first: valores[0], last: valores.at(-1) }
}

/* Las lecturas de una fuente, ya ordenadas, o null si no la manda. */
const serieDe = (ordenados, fuente) => {
  const presentes = ordenados
    .map((punto) => lectura(punto, fuente.key))
    .filter((valor) => valor !== null)

  if (!presentes.length) return null

  const { total, resets, first, last } = acumularContador(presentes)

  return {
    fuente,
    liters: total,
    readings: presentes.length,
    firstReading: first,
    lastReading: last,
    resets,
    measurable: presentes.length >= 2,
  }
}

/**
 * Si el rendimiento que implica una fuente es creible para ese vehiculo.
 *
 * Devuelve `null` cuando no se puede juzgar -- pocos kilometros, sin
 * litros, maquinaria sin horas -- y eso NO es "no creible": es que la
 * pregunta no aplica.
 */
export const evaluarCredibilidad = (litros, { km = 0, hours = 0, assetType = "" } = {}) => {
  if (!Number.isFinite(litros) || litros <= 0) return null

  const rango = rangoDeRendimiento(assetType)

  // Maquinaria: trabaja parada, asi que se mide por litros por hora.
  if (rango.litrosPorHora) {
    if (!(hours > 0)) return null

    const porHora = litros / hours
    const [minimo, maximo] = rango.litrosPorHora

    return {
      creible: porHora >= minimo && porHora <= maximo,
      valor: porHora,
      unidad: "L/h",
      rango: rango.litrosPorHora,
    }
  }

  // Por debajo del umbral, el escalon del contador pesa mas que el viaje.
  if (!(km >= KM_MINIMOS_PARA_EVALUAR)) return null

  const porLitro = km / litros
  const [minimo, maximo] = rango.kmPorLitro

  return {
    creible: porLitro >= minimo && porLitro <= maximo,
    valor: porLitro,
    unidad: "km/L",
    rango: rango.kmPorLitro,
  }
}

const SIN_DATO = {
  reported: false,
  liters: null,
  source: "",
  sourceLabel: "",
  sourceDetail: "",
  readings: 0,
  firstReading: null,
  lastReading: null,
  resets: 0,
  measurable: false,
  agreement: null,
  selection: "sin-dato",
  selectionReason: "el equipo no reporta consumo",
  warning: "",
  alternative: null,
}

const conSerie = (serie, extra) => ({
  reported: true,
  liters: serie.measurable ? serie.liters : 0,
  source: serie.fuente.key,
  sourceLabel: serie.fuente.label,
  sourceDetail: serie.fuente.detail,
  readings: serie.readings,
  firstReading: serie.firstReading,
  lastReading: serie.lastReading,
  resets: serie.resets,
  measurable: serie.measurable,
  agreement: null,
  warning: "",
  alternative: null,
  ...extra,
})

/**
 * El consumo de un vehiculo en el periodo, eligiendo entre las dos
 * fuentes cuando el equipo manda las dos.
 *
 * La regla, en orden:
 *
 *   1. Si coinciden dentro del 10 %, el dato esta verificado por dos
 *      contadores independientes. Se toma el de mayor resolucion.
 *   2. Si difieren, gana la que implique un rendimiento creible para ese
 *      tipo de vehiculo (`fuelEfficiencyRanges.js`).
 *   3. Si ninguna es creible -- o no se puede juzgar -- se informa igual,
 *      con aviso. Nunca se oculta ni se corrige un dato en silencio.
 *
 * Por debajo de `KM_MINIMOS_PARA_EVALUAR` no se juzga credibilidad y se
 * prefiere la de mayor resolucion: con medio litro de escalon, en un
 * trayecto corto el rendimiento salta demasiado para decidir nada.
 */
export const buildFuelConsumption = (puntos = [], contexto = {}) => {
  const ordenados = [...puntos]
    .map((punto) => ({ punto, fecha: marcaDeTiempo(punto) }))
    .filter((item) => item.fecha)
    .sort((uno, otro) => uno.fecha - otro.fecha)
    .map((item) => item.punto)

  return seleccionarFuente(
    FUENTES_DE_CONSUMO.map((fuente) => serieDe(ordenados, fuente)).filter(Boolean),
    contexto,
  )
}

/**
 * La misma eleccion, a partir de totales ya calculados.
 *
 * La tabla de Activos no tiene los puntos: los litros de cada equipo los
 * suma la base, que es una consulta contra medio millon de filas y no
 * algo para traerse al navegador. Pero la REGLA para elegir entre las dos
 * fuentes tiene que ser una sola, o la pantalla de flota y la de
 * itinerarios elegirian distinto sobre el mismo vehiculo.
 */
export const buildFuelConsumptionFromTotals = (totales = {}, contexto = {}) => {
  const series = FUENTES_DE_CONSUMO.map((fuente) => {
    const dato = totales[fuente.key]

    /*
     * `Number(null)` es 0 y 0 pasa por finito, asi que descartar los
     * vacios ANTES no es un detalle: sin esto, un equipo que no manda la
     * variable quedaba reportando cero litros, que es justo lo que este
     * modulo existe para no hacer.
     */
    if (!dato || dato.liters === null || dato.liters === undefined || dato.liters === "") {
      return null
    }

    if (!Number.isFinite(Number(dato.liters))) return null

    return {
      fuente,
      liters: Number(dato.liters),
      readings: Number(dato.readings) || 0,
      firstReading: dato.firstReading ?? null,
      lastReading: dato.lastReading ?? null,
      resets: Number(dato.resets) || 0,
      measurable: (Number(dato.readings) || 0) >= 2,
    }
  }).filter(Boolean)

  return seleccionarFuente(series, contexto)
}

const seleccionarFuente = (series, contexto = {}) => {
  if (!series.length) return { ...SIN_DATO }

  const porResolucion = [...series].sort(
    (uno, otro) => uno.fuente.resolucion - otro.fuente.resolucion,
  )

  if (series.length === 1) {
    const unica = series[0]

    return conSerie(unica, {
      selection: "unica-fuente",
      selectionReason: `${unica.fuente.label}: es la única que reporta el equipo`,
    })
  }

  const [mayorResolucion] = porResolucion
  const litros = series.map((serie) => serie.liters)
  const mayor = Math.max(...litros)
  const diferencia = mayor > 0 ? (mayor - Math.min(...litros)) / mayor : 0

  const alternativa = (elegida) => {
    const otra = series.find((serie) => serie !== elegida)

    return otra ? { source: otra.fuente.key, label: otra.fuente.label, liters: otra.liters } : null
  }

  if (diferencia <= TOLERANCIA_ENTRE_FUENTES) {
    return conSerie(mayorResolucion, {
      selection: "coinciden",
      selectionReason: `coinciden ambas fuentes (${(diferencia * 100).toFixed(1)} % de diferencia); se usa ${mayorResolucion.fuente.label} por su mayor resolución`,
      agreement: { difference: diferencia, verified: true },
      alternative: alternativa(mayorResolucion),
    })
  }

  const juzgadas = series.map((serie) => ({
    serie,
    veredicto: evaluarCredibilidad(serie.liters, contexto),
  }))
  const creibles = juzgadas.filter((item) => item.veredicto?.creible)

  if (creibles.length === 1) {
    const { serie, veredicto } = creibles[0]
    const descartada = juzgadas.find((item) => item.serie !== serie)
    const suyo = descartada?.veredicto

    return conSerie(serie, {
      selection: "por-rendimiento",
      selectionReason:
        `se descartó ${descartada.serie.fuente.label} por rendimiento fuera de rango` +
        (suyo
          ? ` (${suyo.valor.toFixed(2)} ${suyo.unidad}, esperado ${suyo.rango[0]}-${suyo.rango[1]})`
          : "") +
        `; ${serie.fuente.label} da ${veredicto.valor.toFixed(2)} ${veredicto.unidad}`,
      agreement: { difference: diferencia, verified: false },
      alternative: alternativa(serie),
    })
  }

  /*
   * Ninguna cierra, o las dos cierran, o no se puede juzgar. Se informa
   * el de mayor resolucion y se dice que las fuentes no coinciden: el
   * dato se muestra siempre, la duda tambien.
   */
  const sinJuicio = juzgadas.every((item) => item.veredicto === null)
  const elegida = creibles.length ? creibles[0].serie : mayorResolucion

  return conSerie(elegida, {
    selection: sinJuicio ? "sin-evaluar" : creibles.length ? "ambas-creibles" : "ninguna-creible",
    selectionReason: sinJuicio
      ? `las fuentes difieren ${(diferencia * 100).toFixed(1)} %; con menos de ${KM_MINIMOS_PARA_EVALUAR} km no se puede juzgar el rendimiento, se usa ${elegida.fuente.label} por su mayor resolución`
      : creibles.length
        ? `las dos fuentes dan un rendimiento creíble pese a diferir ${(diferencia * 100).toFixed(1)} %; se usa ${elegida.fuente.label}`
        : `ninguna fuente da un rendimiento creíble para este vehículo; se informa ${elegida.fuente.label} sin corregir`,
    agreement: { difference: diferencia, verified: false },
    warning: creibles.length
      ? ""
      : `Las dos fuentes de consumo difieren ${(diferencia * 100).toFixed(1)} % y ninguna da un rendimiento esperable para este vehículo. El número se muestra tal como llegó del equipo.`,
    alternative: alternativa(elegida),
  })
}

/**
 * Lo consumido HASTA cada lectura, desde el inicio del periodo.
 *
 * La columna por fila mostraba el contador de fabrica del vehiculo --
 * 803,2 L, 861,8 L -- que no dice nada del viaje y ademas repetia la
 * columna cruda de al lado. Lo util es cuanto lleva gastado en ESTE
 * periodo: 0,0 en la primera fila y el total en la ultima.
 *
 * Usa la misma regla de reinicios que el total, asi que la ultima entrada
 * coincide exactamente con el consumo del periodo.
 */
export const acumuladoPorLectura = (lecturas = []) => {
  const corrido = []
  let total = 0
  let anterior = null

  lecturas.forEach((valor) => {
    if (!Number.isFinite(valor)) {
      corrido.push(null)

      return
    }

    if (anterior !== null) {
      const salto = valor - anterior

      total += salto >= 0 ? salto : valor
    }

    anterior = valor
    corrido.push(total)
  })

  return corrido
}

/**
 * La serie de consumo acumulado de un recorrido, con su fuente.
 *
 * Devuelve una entrada por punto -- `null` donde el equipo no mando
 * lectura -- para que quien arma la tabla la pegue fila por fila.
 */
export const buildFuelUsageSeries = (puntos = [], contexto = {}) => {
  const consumo = buildFuelConsumption(puntos, contexto)

  if (!consumo.reported || !consumo.source) return { consumo, valores: puntos.map(() => null) }

  return {
    consumo,
    valores: acumuladoPorLectura(puntos.map((punto) => lectura(punto, consumo.source))),
  }
}

/**
 * Rendimiento acumulado hasta un punto del recorrido, en km/L.
 *
 * Devuelve `null` mientras no haya recorrido suficiente. En las primeras
 * filas el numero salta de 5 a 50 km/L -- un litro de mas o de menos
 * sobre dos kilometros cambia todo -- y una columna que arranca dando
 * disparates entrena a no mirarla. Es el mismo umbral con el que se juzga
 * credibilidad, porque es el mismo problema: el escalon del contador pesa
 * mas que el viaje.
 */
export const rendimientoAcumulado = (km, litros) => {
  if (!Number.isFinite(km) || km < KM_MINIMOS_PARA_EVALUAR) return null
  if (!Number.isFinite(litros) || litros <= 0) return null

  return km / litros
}

/** Litros por 100 km, o null si falta alguno de los dos numeros. */
export const buildFuelEfficiency = (litros, km) => {
  if (!Number.isFinite(litros) || !Number.isFinite(km) || km <= 0 || litros <= 0) return null

  return (litros / km) * 100
}
