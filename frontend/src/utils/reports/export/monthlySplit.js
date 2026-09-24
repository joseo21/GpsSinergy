/**
 * Partir una exportacion larga en hojas por mes.
 *
 * Excel no admite mas de 1.048.576 filas por hoja -- y en la practica se
 * pone lento mucho antes. Un rango largo de un equipo a 15 segundos son
 * 5.760 filas por dia: un ano son dos millones, el doble del maximo.
 *
 * Partir por MES y no cada N filas es a proposito: un corte por cantidad
 * deja la ultima semana de enero en la hoja de febrero y el que abre el
 * archivo no encuentra lo que busca. El mes es la unidad con la que la
 * gente pide los periodos.
 */

// El limite real de Excel es 1.048.576 contando el encabezado. Se deja
// margen para las filas de titulo y aviso que el informe agrega arriba.
export const MAX_FILAS_POR_HOJA = 1_000_000

const claveDeMes = (valor) => {
  // `new Date(null)` es el 1 de enero de 1970, NO una fecha invalida. Sin
  // descartar null antes, una fila sin fecha se iba a una hoja "Enero
  // 1970" en vez de a la de "Sin fecha". Es el mismo agujero que
  // `Number(null) === 0`, que en esta plataforma ya hizo ver tanques
  // vacios donde no habia sensor.
  if (valor === null || valor === undefined || valor === "") return null

  const f = valor instanceof Date ? valor : new Date(valor)

  if (Number.isNaN(f.getTime())) return null

  return `${f.getUTCFullYear()}-${String(f.getUTCMonth() + 1).padStart(2, "0")}`
}

const etiquetaDeMes = (clave) => {
  const [anio, mes] = String(clave).split("-")
  const nombres = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
  ]

  return `${nombres[Number(mes) - 1] || mes} ${anio}`
}

/**
 * El timestamp de una fila del informe. Se prueban los nombres que usa
 * el motor, en el mismo orden que el resto de la plataforma.
 */
export const fechaDeFila = (fila) => {
  const v = fila?.timestamp || fila?.ts || fila?.values?.rowTimestamp || fila?.date

  return v || null
}

/**
 * Las hojas en que hay que partir. Si entra en una, devuelve una sola y
 * sin nombre de mes: no hay que complicarle la vida a quien exporta tres
 * dias.
 */
export const partirPorMes = (filas = [], { maximo = MAX_FILAS_POR_HOJA } = {}) => {
  if (!Array.isArray(filas) || filas.length <= maximo) {
    return [{ nombre: null, filas: filas || [], mes: null }]
  }

  const porMes = new Map()

  filas.forEach((fila) => {
    const clave = claveDeMes(fechaDeFila(fila)) || "sin-fecha"

    if (!porMes.has(clave)) porMes.set(clave, [])
    porMes.get(clave).push(fila)
  })

  return [...porMes.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([clave, delMes]) => ({
      mes: clave,
      nombre: clave === "sin-fecha" ? "Sin fecha" : etiquetaDeMes(clave),
      filas: delMes,
    }))
}

/**
 * Si aun partiendo por mes alguna hoja pasa el limite, Excel no sirve y
 * hay que ir a CSV. Pasa con la flota entera, no con un equipo: un
 * equipo a 15 s da ~172.800 filas al mes.
 */
export const excedeExcel = (hojas = [], { maximo = MAX_FILAS_POR_HOJA } = {}) =>
  hojas.some((h) => h.filas.length > maximo)
