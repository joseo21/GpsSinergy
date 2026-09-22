import { DEVICE_VARIABLE_PREFIX } from "../../data/apiTelemetryStream.js"

/**
 * Columnas armadas desde el catalogo de variables del equipo.
 *
 * Las columnas fijas de itineraryTableColumns son campos derivados y ya
 * formateados: velocidad como "12 km/h", kilometros acumulados, estado.
 * Utiles, pero no son lo que reporta el equipo. Esto agrega, como grupo
 * aparte, las variables reales de io_definitions: RPM del motor, posicion
 * del pedal, HDOP, nivel de bateria, horas de trabajo CAN, etc.
 *
 * La clave lleva el prefijo `io:` y coincide con la que aplana
 * mapearPosicion sobre cada punto, asi que getCellValue las resuelve por
 * su fallback `row[column.key]` sin necesitar un caso nuevo.
 */

import { etiquetaDeCodigo } from "./deviceVariableEnums.js"

const ETIQUETAS = {
  can_engine_rpm: "RPM motor (CAN)",
  can_engine_worktime: "Horas motor (CAN)",
  can_pedal_position: "Pedal acelerador",
  can_vehicle_speed: "Velocidad CAN",
  can_total_mileage: "Odometro CAN",
  can_total_mileage_c: "Odometro CAN (contador)",
  can_door_status: "Puertas",
  can_state_flags: "Estado CAN",
  can_program_number: "Programa CAN",
  battery_level: "Nivel bateria",
  battery_current: "Corriente bateria",
  gnss_hdop: "HDOP",
  gnss_pdop: "PDOP",
  gnss_status: "Estado GNSS",
  speed_gnss: "Velocidad GNSS",
  trip_odometer: "Odometro viaje",
  sleep_mode: "Modo reposo",
  data_mode: "Modo de datos",
  digital_input_1: "Entrada digital 1",
  digital_input_2: "Entrada digital 2",
  digital_output_1: "Salida digital 1",
  digital_output_2: "Salida digital 2",
  fuel_level: "Nivel combustible",
  fuel_rate_gps: "Consumo GPS",
  eco_score: "Puntaje eco",
}

/** snake_case -> "Snake case", para lo que no tiene etiqueta a mano. */
const etiquetaPorDefecto = (nombre) => {
  const texto = String(nombre || "")
    .replace(/^can_/, "")
    .replace(/[_-]+/g, " ")
    .trim()

  if (!texto) return ""

  const capitalizado = texto.charAt(0).toUpperCase() + texto.slice(1)

  return String(nombre).startsWith("can_") ? `${capitalizado} (CAN)` : capitalizado
}

export const etiquetaDeVariable = (definicion) => {
  const base = ETIQUETAS[definicion?.name] || etiquetaPorDefecto(definicion?.name)

  return definicion?.unit ? `${base} (${definicion.unit})` : base
}

/**
 * La escala la aplica la API al ingestar, asi que aca solo se recorta el
 * ruido de coma flotante (un HDOP llega como 0.6000000000000001) y se
 * traducen los booleanos. Va como `formatter` en la columna para que las
 * dos tablas que las muestran, flota e itinerario, formateen igual.
 */
export const formatDeviceVariable = (value, nombre = "") => {
  if (value === null || value === undefined || value === "") return "-"
  if (typeof value === "boolean") return value ? "Sí" : "No"

  // Hay variables que son un codigo y no una medicion: `data_mode: 5` no
  // es cinco de nada.
  const codigo = etiquetaDeCodigo(nombre, value)

  if (codigo) return codigo

  if (typeof value === "number" && Number.isFinite(value)) {
    return Number.isInteger(value)
      ? value.toLocaleString("es-CL")
      : Number(value.toFixed(2)).toLocaleString("es-CL")
  }

  return String(value)
}

const anchoDeColumna = (etiqueta) => {
  // Ajustado al largo del titulo: sin esto las etiquetas largas quedan
  // cortadas y las cortas desperdician la mitad de la tabla.
  const ancho = 72 + String(etiqueta).length * 7

  return `${Math.min(Math.max(ancho, 96), 220)}px`
}

/**
 * Construye las columnas de las variables que los equipos seleccionados
 * REPORTARON en el rango cargado, no las que el modelo declara.
 *
 * La diferencia no es menor: un FMC650 declara 126 variables y en la
 * practica manda unas diez. Ofrecer el catalogo entero obliga a buscar lo
 * util entre cien columnas que siempre van a salir vacias, porque esa
 * instalacion no tiene el sensor conectado.
 *
 * `presentes` sale de los datos ya cargados, asi que con varios equipos
 * seleccionados es la union de lo que reporta cada uno: una variable que
 * solo manda uno de los dos sigue estando disponible.
 *
 * El catalogo se usa igual como filtro de nombres: io_extra trae ademas
 * duplicados en formato humano ("GNSS HDOP" junto a "gnss_hdop") que
 * apareceria dos veces en la lista.
 */
/*
 * Variables que ya tienen su columna propia, con formato y unidad.
 *
 * Ofrecerlas tambien como variable cruda deja dos columnas con el mismo
 * dato al lado -- "Comb. período" y "Fuel consumed (CAN)" -- y la cruda
 * ademas muestra el contador de fabrica, que no es lo que la otra dice.
 */
const YA_TIENEN_COLUMNA = new Set(["can_fuel_consumed", "can_total_fuel_used"])

export const buildDeviceVariableColumns = ({ definitions = [], presentes = new Set() } = {}) => {
  const reportadas = definitions.filter((definicion) => {
    return presentes.has(definicion.name) && !YA_TIENEN_COLUMNA.has(definicion.name)
  })

  const columnas = reportadas.map((definicion) => {
    const etiqueta = etiquetaDeVariable(definicion)
    const clave = `${DEVICE_VARIABLE_PREFIX}${definicion.name}`

    return {
      key: clave,
      label: etiqueta,
      formatter: (fila) => formatDeviceVariable(fila?.[clave], definicion.name),
      width: anchoDeColumna(etiqueta),
      align: definicion.type === "number" ? "right" : "left",
      numeric: definicion.type === "number",
      // Se ofrecen en el selector pero apagadas: son decenas por modelo
      // y encenderlas todas de entrada dejaria la tabla ilegible.
      defaultVisible: false,
      deviceVariable: true,
      group: "Variables del equipo",
    }
  })

  return columnas.sort((primera, segunda) => {
    return primera.label.localeCompare(segunda.label, "es")
  })
}

/** Una constante en 0, false o vacio no aporta nada como columna. */
const esValorVacio = (valor) => {
  return valor === 0 || valor === false || valor === "" || valor === "0"
}

/**
 * Recorre las filas cargadas y separa las variables que aportan algo de
 * las que no.
 *
 * Una variable entra si cambia de valor en el rango, o si se queda quieta
 * en algo distinto de 0/false: un `digital_input_1` siempre en true dice
 * que esa entrada esta activa todo el viaje, mientras que un
 * `sleep_mode` siempre en 0 solo ocupa ancho de tabla.
 *
 * Solo se guardan dos valores distintos por variable: alcanza para saber
 * que varia y evita armar un Set de miles de elementos por columna.
 */
export const analyzeReportedVariables = (rows = []) => {
  const valores = new Map()

  rows.forEach((fila) => {
    const io = fila?.ioExtra || {}

    Object.keys(io).forEach((clave) => {
      const valor = io[clave]

      if (valor === null || valor === undefined) return

      let vistos = valores.get(clave)

      if (!vistos) {
        vistos = new Set()
        valores.set(clave, vistos)
      }

      if (vistos.size < 2) {
        vistos.add(typeof valor === "object" ? JSON.stringify(valor) : valor)
      }
    })
  })

  const presentes = new Set(valores.keys())
  const utiles = new Set()

  valores.forEach((vistos, clave) => {
    const varia = vistos.size > 1
    const constanteConContenido = !varia && !esValorVacio(Array.from(vistos)[0])

    if (varia || constanteConContenido) utiles.add(clave)
  })

  return { presentes, utiles }
}
