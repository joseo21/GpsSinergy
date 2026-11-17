/**
 * El UNICO formateador de fecha y hora de la plataforma.
 *
 * Toda hora se muestra en formato de 24 horas y en la hora de Chile. Nunca
 * "2:05:32 p. m.": siempre "14:05:32".
 *
 * POR QUE UN SOLO LUGAR. Antes cada pantalla armaba su propio
 * `toLocaleTimeString("es-CL", {...})`. Eran once sitios y ninguno fijaba la
 * zona, varios no fijaban el ciclo horario, y el resultado dependia de la
 * configuracion del navegador: la misma plataforma mostraba 14:05 en una
 * maquina y 2:05 p. m. en otra, y sin abrir las once pantallas no habia
 * forma de saber cuales. Con un solo formateador, arreglarlo o cambiarlo es
 * un solo cambio.
 *
 * `hourCycle: "h23"` y NO `hour12: false`: con `hour12` algunos motores
 * devuelven "24" para la medianoche y queda "24:05:11", que no es una hora.
 *
 * LA ZONA VA FIJA en America/Santiago y no se toma del navegador. Un
 * operador que abre la plataforma desde otro pais tiene que ver la hora en
 * que pasaron las cosas para el vehiculo, no la de su propio reloj: un
 * reporte de las 22:00 en Santiago no puede mostrarse como 03:00 porque
 * alguien lo mira desde Madrid.
 *
 * Los `Intl.DateTimeFormat` se construyen UNA vez a nivel de modulo:
 * crearlos es caro y en una tabla de 2.049 filas se nota.
 */

export const ZONA_HORARIA = "America/Santiago"
export const LOCALE = "es-CL"

const BASE = { timeZone: ZONA_HORARIA, hourCycle: "h23" }

const F_HORA = new Intl.DateTimeFormat(LOCALE, {
  ...BASE,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
})

const F_HORA_CORTA = new Intl.DateTimeFormat(LOCALE, {
  ...BASE,
  hour: "2-digit",
  minute: "2-digit",
})

const F_FECHA = new Intl.DateTimeFormat(LOCALE, {
  timeZone: ZONA_HORARIA,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
})

const F_FECHA_HORA = new Intl.DateTimeFormat(LOCALE, {
  ...BASE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
})

const F_FECHA_HORA_CORTA = new Intl.DateTimeFormat(LOCALE, {
  ...BASE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
})

/**
 * La fecha, o null si no hay una fecha valida.
 *
 * `new Date(null)` es el 1 de enero de 1970 y `new Date(undefined)` es
 * Invalid Date: los dos tienen que dar null y no una fecha inventada. Es la
 * misma regla que el resto de la plataforma -- lo que no existe se muestra
 * vacio, nunca como cero ni como una fecha de 1970.
 */
export const aFecha = (valor) => {
  if (valor === null || valor === undefined || valor === "") return null
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : valor

  const fecha = new Date(valor)

  return Number.isNaN(fecha.getTime()) ? null : fecha
}

const conFormato = (formato) => (valor, siNoHay = "-") => {
  const fecha = aFecha(valor)

  return fecha === null ? siNoHay : formato.format(fecha)
}

/** 14:05:32 */
export const formatearHora = conFormato(F_HORA)
/** 14:05 */
export const formatearHoraCorta = conFormato(F_HORA_CORTA)
/** 28-09-2026 */
export const formatearFecha = conFormato(F_FECHA)
/**
 * 28-09-2026 14:05:32 -- el de las exportaciones.
 *
 * Se arma juntando fecha y hora y NO con un solo formateador: `es-CL`
 * intercala una coma ("28-09-2026, 14:05:32") y el formato acordado para las
 * exportaciones no la lleva. Depender de como el locale une las dos partes
 * es depender de algo que no controlamos.
 */
export const formatearFechaHora = (valor, siNoHay = "-") => {
  const fecha = aFecha(valor)

  return fecha === null ? siNoHay : `${F_FECHA.format(fecha)} ${F_HORA.format(fecha)}`
}

/**
 * UN DIA DE LA BASE, dd-mm-aaaa, SIN PASAR POR `new Date()`.
 *
 * Un `date` de PostgreSQL llega como «2026-10-21» y ya ES un dia de
 * Chile: `new Date("2026-10-21")` lo toma como medianoche UTC, que aca
 * es el dia anterior a las 21:00, asi que todo el almanaque sale corrido
 * un dia. Paso en el informe basico de consumo y se arreglo ahi con una
 * copia privada; esta es la UNICA, porque dos conversiones del mismo
 * texto se separan solas y lo que se rompe es una fecha.
 *
 * Lo que no tiene forma de dia se devuelve tal cual: es un texto que
 * alguien tiene que ver para darse cuenta, no un hueco silencioso.
 */
export const formatearDia = (valor, siNoHay = "-") => {
  const texto = String(valor ?? "")

  if (!texto) return siNoHay
  if (!/^\d{4}-\d{2}-\d{2}/.test(texto)) return texto

  const [a, m, d] = texto.slice(0, 10).split("-")

  return `${d}-${m}-${a}`
}

/** 28-09-2026 14:05 */
export const formatearFechaHoraCorta = (valor, siNoHay = "-") => {
  const fecha = aFecha(valor)

  return fecha === null
    ? siNoHay
    : `${F_FECHA.format(fecha)} ${F_HORA_CORTA.format(fecha)}`
}

const F_MES_ANIO = new Intl.DateTimeFormat(LOCALE, {
  timeZone: ZONA_HORARIA,
  month: "short",
  year: "2-digit",
})

const F_FECHA_LARGA = new Intl.DateTimeFormat(LOCALE, {
  timeZone: ZONA_HORARIA,
  day: "numeric",
  month: "long",
  year: "numeric",
})

/** 28 de septiembre de 2026 -- los encabezados de seccion */
export const formatearFechaLarga = conFormato(F_FECHA_LARGA)

/** sep 26 -- las etiquetas de los graficos por mes */
export const formatearMesAnio = conFormato(F_MES_ANIO)

/** La hora de ahora, para los mensajes de la terminal. */
export const horaDeAhora = () => F_HORA.format(new Date())

/**
 * Las partes de la fecha ya resueltas en Chile.
 *
 * Sirve para comparar dias de calendario sin volver a resolver la zona en
 * cada llamador, que es de donde salen los errores de "ayer".
 */
export const partesEnChile = (valor) => {
  const fecha = aFecha(valor)

  if (fecha === null) return null

  const partes = {}

  F_FECHA_HORA.formatToParts(fecha).forEach((parte) => {
    if (parte.type !== "literal") partes[parte.type] = parte.value
  })

  return partes
}

const F_EMISION = new Intl.DateTimeFormat(LOCALE, {
  timeZone: ZONA_HORARIA,
  dateStyle: "long",
  timeStyle: "short",
})

/**
 * "2 de octubre de 2026, 12:00" -- el pie de los informes.
 *
 * Con la zona fija y no la del navegador: un informe abierto desde otro
 * pais tiene que decir la misma hora que la que corta los dias, o la
 * fecha de emision contradice a los datos.
 */
export const formatearEmision = (valor = new Date()) => F_EMISION.format(aFecha(valor) || new Date())

/**
 * LA ANTIGUEDAD EN PALABRAS, con sus cortes.
 *
 * Los mismos de la tarjeta de variables del mapa, y por lo mismo: una
 * fecha sola obliga a restar de cabeza y nadie lo hace. Un equipo que
 * reporta cada minuto y lleva una hora callado ya tiene algo raro, y
 * algo de mas de un dia no esta contando lo que pasa hoy.
 */
export const antiguedadEnPalabras = (segundos) => {
  const s = Math.max(0, Number(segundos) || 0)

  if (s < 60) return "hace instantes"
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`

  const dias = Math.floor(s / 86400)

  return dias === 1 ? "hace 1 día" : `hace ${dias} días`
}
