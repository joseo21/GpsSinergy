/*
 * «USAR GEOCERCA COMO DIRECCIÓN» (Flota -> Geocercas), por persona y en este
 * navegador. Lo leen Flota (que tambien lo guarda en el espacio de trabajo) e
 * Informes, para que la misma eleccion valga en las dos (30-12-2026).
 */
import { claveDePersona } from "./claveDePersona.js"
import { readJsonStorage } from "./browserStorage.js"

export const GEOFENCE_LOCATION_ADDRESS_STORAGE_KEY = "sinergy-geofence-location-address-enabled"

export const usarGeocercaComoDireccion = () =>
  Boolean(readJsonStorage(claveDePersona(GEOFENCE_LOCATION_ADDRESS_STORAGE_KEY), true))
