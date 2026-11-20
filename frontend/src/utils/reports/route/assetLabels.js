/**
 * Como se nombra un vehiculo en los informes.
 *
 * Vive aparte porque el informe de recorrido y el de kilometraje tienen
 * que llamar al mismo camion de la misma manera: si uno dice "JKLM34" y
 * el otro "863719067362203", son dos informes de la misma flota que no
 * se pueden cruzar.
 */

import { nombreDeVehiculo } from "../../activos/nombreDeVehiculo.js"

const ES_IMEI = /^\d{14,17}$/

const texto = (valor) => String(valor ?? "").trim()

export const esImei = (valor) => ES_IMEI.test(texto(valor))

export const patenteDeActivo = (activo) => {
  return texto(activo?.patente || activo?.patent)
}

/**
 * La etiqueta corta, para una celda de tabla.
 *
 * EL NOMBRE DE FLOTA (20-11-2026, pedido del usuario): lo mismo que la
 * columna «Activo» de Flota --el nombre del equipo, o su IMEI entero si no
 * tiene nombre--, igual que en el resto de la plataforma. Antes un IMEI de
 * nombre salia como «Equipo ···7362203» y el informe no se podia cruzar con
 * la pantalla.
 */
export const nombreDeActivo = (activo) =>
  nombreDeVehiculo({ ...activo, imei: "" }) ||
  patenteDeActivo(activo) ||
  texto(activo?.imei || activo?.deviceId) ||
  "Activo sin identificar"

/** La linea de identificacion: patente si hay, y el equipo siempre. */
export const identificacionDeActivo = (activo) => {
  const patente = patenteDeActivo(activo)
  const imei = texto(activo?.imei || activo?.deviceId)

  if (patente) return imei ? `Patente ${patente} · IMEI ${imei}` : `Patente ${patente}`

  // Sin patente cargada no se dice nada de la patente (20-11-2026).
  return imei ? `IMEI ${imei}` : ""
}
