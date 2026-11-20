/**
 * Como se nombra un vehiculo en los informes.
 *
 * Vive aparte porque el informe de recorrido y el de kilometraje tienen
 * que llamar al mismo camion de la misma manera: si uno dice "JKLM34" y
 * el otro "863719067362203", son dos informes de la misma flota que no
 * se pueden cruzar.
 */

const ES_IMEI = /^\d{14,17}$/

const texto = (valor) => String(valor ?? "").trim()

export const esImei = (valor) => ES_IMEI.test(texto(valor))

export const patenteDeActivo = (activo) => {
  return texto(activo?.patente || activo?.patent)
}

const nombrePropio = (activo) => {
  const nombre = texto(activo?.nombrePantalla || activo?.vehiculo || activo?.name || activo?.nombre)

  // El alta crea el equipo con el IMEI de nombre. Eso no es un nombre:
  // es el numero de serie disfrazado, y repetirlo no identifica nada.
  return nombre && !esImei(nombre) ? nombre : ""
}

/**
 * La etiqueta corta, para una celda de tabla.
 *
 * Primero el nombre que alguien escribio, despues la patente, y recien
 * al final el equipo -- abreviado, porque diecisiete digitos en una
 * columna no se leen ni se recuerdan.
 */
export const nombreDeActivo = (activo) => {
  const nombre = nombrePropio(activo)

  if (nombre) return nombre

  const patente = patenteDeActivo(activo)

  if (patente) return patente

  const imei = texto(activo?.imei || activo?.deviceId)

  if (imei) return `Equipo ···${imei.slice(-7)}`

  return "Activo sin identificar"
}

/** La linea de identificacion: patente si hay, y el equipo siempre. */
export const identificacionDeActivo = (activo) => {
  const patente = patenteDeActivo(activo)
  const imei = texto(activo?.imei || activo?.deviceId)

  if (patente) return imei ? `Patente ${patente} · IMEI ${imei}` : `Patente ${patente}`

  // Sin patente cargada no se dice nada de la patente (20-11-2026).
  return imei ? `IMEI ${imei}` : ""
}
