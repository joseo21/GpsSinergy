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
 * EL POZO: EL CONTADOR CAE Y VUELVE AL MISMO VALOR
 *
 * Medido en produccion el 07-10-2026: SCLK84 informaba 220.432 L en
 * treinta dias. El contador se habia ido a 0 durante 4,8 h y habia
 * vuelto, y el valor de antes y el de despues del pozo son IDENTICOS
 * (218.451,0 -> 0 -> 218.451,0). La bajada no se sumaba, pero la subida
 * de vuelta se sumaba entera.
 *
 * Un cero en un contador que ya venia en 216.000 L no es un contador
 * nuevo: es el bus CAN que no contesto. Y el mismo pozo aparece en el
 * odometro -- un equipo dio 80.662 km contra 4.542 reales por una sola
 * lectura baja aislada -- y en el kilometraje CAN.
 *
 * LA REGLA: se cuenta contra el MAXIMO YA ALCANZADO, no contra la
 * lectura anterior. Recuperar terreno ya recorrido no es consumo nuevo,
 * asi que el pozo aporta cero sin necesidad de reconocerlo: aporta cero
 * al bajar porque esta por debajo del maximo, y aporta cero al volver
 * porque vuelve a un valor que el maximo ya tenia.
 *
 * Que las dos fuentes independientes pasaran a coincidir dentro del
 * 0,5 % donde antes daban 220.432 y 119.904 L es la verificacion de que
 * la regla es la correcta: dos contadores distintos no convergen por
 * casualidad.
 */

/*
 * Cuanto tiene que bajar un contador para que sea un reinicio y no ruido.
 *
 * No toda bajada es un reinicio. En esta flota hay saltos de -6 y -627
 * metros en el odometro: ruido del equipo, no un contador que volvio a
 * cero. Un reinicio de verdad deja el contador cerca de cero, y la mitad
 * del maximo separa las dos cosas con margen de sobra: ningun ruido de
 * medicion borra la mitad de un acumulado historico.
 */
export const FRACCION_DE_REINICIO = 0.5

/*
 * Cuanto tiene que recuperar para que la bajada haya sido un pozo.
 *
 * Es lo que distingue un pozo de un reinicio, y es la unica decision que
 * el umbral afecta: si el contador VUELVE a lo que ya tenia, nunca bajo
 * de verdad y el tramo sigue siendo el mismo. Si se queda abajo, el
 * contador arranco de nuevo y hay que seguir contando desde ahi, porque
 * si no se perderia todo el consumo posterior al reinicio.
 *
 * La vuelta se busca en TODO lo que queda de la serie y no en una
 * ventana de horas. Que un contador vuelva a su valor significa que
 * nunca bajo, y cuanto tardo no cambia eso. El caso que esto trata peor
 * -- un reinicio de verdad cuyo contador vuelve a superar el maximo
 * viejo dentro del mismo periodo -- queda SUBdeclarado, que es el lado
 * seguro: es el mismo que ya quedaba subdeclarado antes.
 */
export const FRACCION_DE_RETORNO = 0.9

/*
 * Por debajo de esto una bajada es el ruido de medicion de siempre y no
 * un pozo del bus. Solo cambia el nombre, no la cuenta: las dos aportan
 * cero. Pero el informe cuenta los pozos para decir cuanto estuvo el
 * equipo sin contestar, y mezclarlos con una decima de retroceso haria
 * ese numero inservible. Medido: el ruido de esta flota es de 0,00004 %
 * del valor; un pozo es del 36 % al 100 %.
 */
export const FRACCION_DE_RUIDO = 0.01

/**
 * Cuanto subio un contador, tolerando pozos, reinicios y ruido.
 *
 * Devuelve tambien cuantas lecturas fueron pozo y cuantos reinicios
 * hubo, porque son dos cosas distintas que el informe necesita contar
 * por separado: un pozo es un hueco del bus y un reinicio es un
 * contador que arranco de nuevo.
 */
const recorrer = (valores) => {
  /*
   * El maximo de lo que queda POR DELANTE de cada lectura, para saber si
   * el contador vuelve. Se calcula de atras para adelante una sola vez:
   * preguntarlo lectura por lectura seria cuadratico y estas series
   * tienen trece mil puntos.
   */
  const maxPosterior = new Array(valores.length).fill(null)
  let porDelante = null

  for (let indice = valores.length - 1; indice >= 0; indice -= 1) {
    maxPosterior[indice] = porDelante
    porDelante = porDelante === null ? valores[indice] : Math.max(porDelante, valores[indice])
  }

  const corrido = [0]
  let total = 0
  let resets = 0
  let pozos = 0
  let maximo = valores[0]
  let ultima = valores[0]

  for (let indice = 1; indice < valores.length; indice += 1) {
    const actual = valores[indice]

    const anterior = valores[indice - 1]
    /*
     * Las tres preguntas se hacen contra la LECTURA ANTERIOR y no contra
     * el maximo del tramo, porque es la unica forma de escribir la misma
     * regla en SQL: alla el maximo del tramo depende de donde empiezan
     * los tramos, y los tramos dependen de esta decision. Con la lectura
     * anterior no hay circulo.
     *
     * El maximo del tramo se usa solo para SUMAR, que es donde importa.
     */
    const vuelve =
      maxPosterior[indice] !== null && maxPosterior[indice] >= anterior * FRACCION_DE_RETORNO
    const bajoDeVerdad = actual < anterior * (1 - FRACCION_DE_RUIDO)

    if (actual >= maximo) {
      // Terreno nuevo: esto si es consumo.
      total += actual - maximo
      maximo = actual
      ultima = actual
    } else if (bajoDeVerdad && vuelve) {
      /*
       * El contador vuelve a lo que ya tenia, asi que nunca bajo y no
       * hay nada que recuperar: el maximo del tramo ya se encarga de que
       * la subida de vuelta no se cobre.
       *
       * Se cuenta una vez por POZO y no por lectura: de la segunda en
       * adelante la lectura anterior ya esta en el fondo, asi que no
       * bajo respecto de ella. Lo que el informe necesita saber es
       * cuantas veces se cayo el bus, no cuantos paquetes duro.
       */
      pozos += 1
    } else if (actual < anterior * FRACCION_DE_REINICIO) {
      /*
       * Bajada grande que NO vuelve: el contador arranco de nuevo. Lo
       * que paso ENTRE la ultima lectura vieja y la primera nueva no se
       * sabe, asi que no se suma nada, pero el tramo arranca de cero y
       * lo que venga despues se cuenta. Contra el maximo viejo se
       * perderia todo el consumo posterior al reinicio.
       */
      resets += 1
      maximo = actual
      ultima = actual
    } else {
      // Ruido de medicion, o una lectura mas del mismo pozo. Aporta cero.
      ultima = actual
    }

    corrido.push(total)
  }

  return { total, resets, pozos, first: valores[0], last: ultima, corrido }
}

export const acumularContador = (lecturas = []) => {
  const valores = lecturas.filter((valor) => Number.isFinite(valor))

  if (valores.length < 2) {
    return {
      total: 0,
      resets: 0,
      pozos: 0,
      first: valores[0] ?? null,
      last: valores.at(-1) ?? null,
    }
  }

  const { total, resets, pozos, first, last } = recorrer(valores)

  return { total, resets, pozos, first, last }
}

/* Las lecturas de una fuente, ya ordenadas, o null si no la manda. */
const serieDe = (ordenados, fuente) => {
  const presentes = ordenados
    .map((punto) => lectura(punto, fuente.key))
    .filter((valor) => valor !== null)

  if (!presentes.length) return null

  const { total, resets, pozos, first, last } = acumularContador(presentes)

  return {
    fuente,
    liters: total,
    readings: presentes.length,
    firstReading: first,
    lastReading: last,
    resets,
    pozos,
    measurable: presentes.length >= 2,
    constante: esConstante(presentes.length, total),
  }
}

/*
 * UNA VARIABLE QUE NUNCA CAMBIA NO ES UNA FUENTE
 *
 * Medido el 07-10-2026: dos equipos mandan `can_fuel_consumed` en 0,0 en
 * TODAS sus lecturas -- 7.079 y 3.715 -- mientras la otra variable sube
 * normalmente. Como la constante tiene mejor resolucion (0,1 L contra
 * 0,5), la regla de seleccion la elegia y el consumo salia 0 L tapando
 * 1.256,5 y 1.214,6 L reales.
 *
 * El campo existe porque el diccionario lo traduce; que llegue siempre
 * igual significa que el adaptador no tiene ese dato, no que el vehiculo
 * no haya gastado nada. Con DOS lecturas iguales no se puede decir
 * nada, pero con miles sobre un periodo en que la otra fuente sube,
 * esto es el campo vacio.
 *
 * Si las DOS vienen constantes no se descarta ninguna: ahi si el
 * vehiculo estuvo parado y el consumo del periodo fue cero.
 */
const LECTURAS_PARA_DECLARAR_CONSTANTE = 10

const esConstante = (lecturas, total) =>
  lecturas >= LECTURAS_PARA_DECLARAR_CONSTANTE && total === 0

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
  pozos: 0,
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
  pozos: serie.pozos || 0,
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
      pozos: Number(dato.pozos) || 0,
      measurable: (Number(dato.readings) || 0) >= 2,
      constante: esConstante(Number(dato.readings) || 0, Number(dato.liters)),
    }
  }).filter(Boolean)

  return seleccionarFuente(series, contexto)
}

const seleccionarFuente = (todas = [], contexto = {}) => {
  if (!todas.length) return { ...SIN_DATO }

  /*
   * La variable constante se descarta ANTES de comparar: si entra, gana
   * por resolucion y el consumo sale 0 L. Si todas son constantes se
   * quedan todas, porque ahi el periodo si fue de cero consumo.
   */
  const vivas = todas.filter((serie) => !serie.constante)
  const series = vivas.length ? vivas : todas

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
 * Pasa por el MISMO `recorrer` que el total, asi que la ultima entrada
 * coincide con el consumo del periodo por construccion y no porque dos
 * implementaciones parecidas den lo mismo. Tenia la suya, con la regla
 * vieja de sumar el valor nuevo entero al bajar, y sobre el pozo de
 * SCLK84 la columna mostraba un salto de +218.451 L.
 *
 * Devuelve `null` donde el equipo no mando lectura, para que quien arma
 * la tabla la pegue fila por fila.
 */
export const acumuladoPorLectura = (lecturas = []) => {
  const conLugar = []

  lecturas.forEach((valor, indice) => {
    if (Number.isFinite(valor)) conLugar.push({ indice, valor })
  })

  const corrido = new Array(lecturas.length).fill(null)

  if (!conLugar.length) return corrido
  if (conLugar.length === 1) {
    corrido[conLugar[0].indice] = 0

    return corrido
  }

  const { corrido: parcial } = recorrer(conLugar.map((item) => item.valor))

  conLugar.forEach((item, orden) => {
    corrido[item.indice] = parcial[orden]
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
