/*
 * UN VEHICULO OFFLINE NO TIENE VELOCIDAD DE AHORA (23-11-2026).
 *
 * BPSZ52 SIMPLE figuraba «Offline» (ultimo reporte el 09-10) y la tabla decia
 * «58 km/h»: la ultima velocidad que mando, que se lee como si estuviera
 * andando. Para un vehiculo offline la tabla muestra «—» y el globo del mapa
 * dice la velocidad CON SU FECHA. Es la misma regla que la tarjeta de
 * variables y el terminal: el dato esta bien, lo que no puede es parecer
 * de ahora.
 */
export const estaOffline = (activo = {}) =>
  ["offline", "nunca", "sin_gps"].includes(String(activo?.estado || "").toLowerCase())
