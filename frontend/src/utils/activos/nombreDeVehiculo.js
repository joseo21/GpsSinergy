/*
 * COMO SE NOMBRA UN VEHICULO EN TODA LA PLATAFORMA (20-11-2026, pedido del
 * usuario).
 *
 *   el NOMBRE    el de la columna «Activo» de Flota: `vehiculo` (el nombre
 *                del equipo, o su IMEI si no tiene nombre)
 *   la PATENTE   debajo, o al lado, SOLO si esta cargada
 *
 * Nunca se escribe «Sin patente»: en esta flota casi ningun vehiculo la tiene
 * cargada, y el texto llenaba todas las pantallas sin decir nada util.
 */
const texto = (v) => String(v ?? "").trim()

export const nombreDeVehiculo = (activo) =>
  texto(
    activo?.vehiculo ||
      activo?.nombrePantalla ||
      activo?.vehicleName ||
      activo?.nombre ||
      activo?.name ||
      activo?.imei,
  )

export const patenteDeVehiculo = (activo) =>
  texto(activo?.patente || activo?.patent || activo?.licensePlate || activo?.ppu)

/** «nombre · patente», o solo el nombre. */
export const vehiculoEnUnaLinea = (activo, separador = " · ") => {
  const nombre = nombreDeVehiculo(activo)
  const patente = patenteDeVehiculo(activo)
  return [nombre, patente && patente !== nombre ? patente : ""].filter(Boolean).join(separador)
}
