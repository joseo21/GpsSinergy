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
 * Se prefiere `can_total_fuel_used`, que sale de la computadora del
 * vehiculo. La otra la lleva el adaptador y se puede reiniciar. Para un
 * vehiculo y un periodo se usa UNA sola: mezclarlas suma dos veces los
 * mismos litros.
 *
 * SON CONTADORES ACUMULADOS, NO CONSUMO DEL PERIODO
 *
 * Igual que el odometro: el numero que manda el equipo es el total
 * historico. El consumo del periodo es la DIFERENCIA entre la ultima y
 * la primera lectura, nunca la suma. Sumar las lecturas dio una vez
 * treinta y un millones de kilometros; aca daria cientos de miles de
 * litros.
 */

/* En orden de preferencia. La primera que el equipo mande, gana. */
export const FUENTES_DE_CONSUMO = [
  {
    key: "can_total_fuel_used",
    label: "Total consumido (CAN)",
    detail: "contador del vehículo",
  },
  {
    key: "can_fuel_consumed",
    label: "Consumo acumulado (CAN)",
    detail: "contador del adaptador",
  },
]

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

/**
 * Cuanto subio un contador, tolerando reinicios.
 *
 * Si el valor BAJA de una lectura a la otra no hubo consumo negativo: se
 * reinicio el adaptador o se cambio el equipo. Se cierra el tramo
 * anterior y se sigue contando desde el valor nuevo. Tratar la bajada
 * como consumo daria negativo; ignorarla perderia todo el tramo nuevo.
 */
export const acumularContador = (lecturas = []) => {
  const valores = lecturas.filter((valor) => Number.isFinite(valor))

  if (valores.length < 2) {
    return { total: 0, resets: 0, first: valores[0] ?? null, last: valores.at(-1) ?? null }
  }

  let total = 0
  let resets = 0

  for (let indice = 1; indice < valores.length; indice += 1) {
    const salto = valores[indice] - valores[indice - 1]

    if (salto >= 0) {
      total += salto
      continue
    }

    /*
     * Tras un reinicio, lo que marca el contador ya es consumo del tramo
     * nuevo: se suma entero. Uno que arranca en cero suma cero, que es
     * lo correcto.
     */
    resets += 1
    total += valores[indice]
  }

  return { total, resets, first: valores[0], last: valores.at(-1) }
}

/**
 * El consumo de un vehiculo en el periodo.
 *
 * `reported: false` cuando el equipo no manda ninguna de las dos. Eso NO
 * es cero litros: es que no hay dato, y el informe tiene que decirlo con
 * esas palabras en vez de mostrar un cero que parece medido.
 */
export const buildFuelConsumption = (puntos = []) => {
  const ordenados = [...puntos]
    .map((punto) => ({ punto, fecha: marcaDeTiempo(punto) }))
    .filter((item) => item.fecha)
    .sort((uno, otro) => uno.fecha - otro.fecha)
    .map((item) => item.punto)

  for (const fuente of FUENTES_DE_CONSUMO) {
    const presentes = ordenados
      .map((punto) => lectura(punto, fuente.key))
      .filter((valor) => valor !== null)

    if (!presentes.length) continue

    const { total, resets, first, last } = acumularContador(presentes)

    return {
      reported: true,
      liters: total,
      source: fuente.key,
      sourceLabel: fuente.label,
      sourceDetail: fuente.detail,
      readings: presentes.length,
      firstReading: first,
      lastReading: last,
      resets,
      // Una sola lectura no alcanza: hace falta un antes y un despues.
      measurable: presentes.length >= 2,
    }
  }

  return {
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
  }
}

/** Litros por 100 km, o null si falta alguno de los dos numeros. */
export const buildFuelEfficiency = (litros, km) => {
  if (!Number.isFinite(litros) || !Number.isFinite(km) || km <= 0 || litros <= 0) return null

  return (litros / km) * 100
}
