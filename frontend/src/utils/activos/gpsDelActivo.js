import { diaDeChile } from "../diaDeChile.js"
import { formatearDia } from "../formatoHora.js"

/*
 * EL GPS DE UN VEHICULO (tanda 7). El vehiculo es el mismo, con todo su
 * historial; el IMEI es lo que tiene instalado, con fechas. Sin GPS no esta
 * callado ni nunca arranco: no tiene con que reportar.
 */
export const ESTADO_SIN_GPS = "sin_gps"

export const sinGps = (activo) => String(activo?.estado || "").toLowerCase() === ESTADO_SIN_GPS

export const sinGpsDesde = (activo) => {
  const iso = activo?.gpsRetiradoEn
  if (!iso) return ""
  return formatearDia(diaDeChile(new Date(iso)))
}

export const textoSinGps = (activo) => {
  const desde = sinGpsDesde(activo)
  return desde ? `Sin GPS desde ${desde}` : "Sin GPS"
}

export const imeiValido = (imei) => /^[0-9]{15,17}$/.test(String(imei || "").trim())

export const confirmacionDeRetiro = (activo) =>
  `Se retira el GPS ${activo?.imei || ""} de ${activo?.vehiculo || activo?.name || "este vehículo"}. ` +
  "El vehículo conserva su historial, sus mantenciones y sus conductores, y el IMEI queda libre para instalarlo en otro."
