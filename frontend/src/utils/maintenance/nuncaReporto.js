/*
 * LOS ACTIVOS QUE NUNCA REPORTARON, EN MANTENCIONES (tanda 6, 22-12-2026).
 *
 * Un plan por kilometraje u horas cuenta contra la lectura del equipo, y un
 * equipo que nunca reporto no tiene ninguna: el plan quedaria «sin lectura»
 * para siempre. Asi que en el selector de vehiculos van AL FINAL, y:
 *
 *   plan por km u horas   deshabilitados, con el motivo
 *   plan por fecha        habilitados, con el mismo aviso como nota
 *
 * La API aplica la misma regla (un plan por km u horas para un activo sin
 * lecturas se rechaza con este mensaje).
 */
export const MOTIVO_NUNCA = "Nunca reportó: sin lecturas de kilometraje u horas"

export const MOTIVO_SIN_GPS = "Sin GPS instalado: sin lecturas nuevas de kilometraje u horas"

// SIN GPS (tanda 7) va con la misma regla: no tiene lecturas nuevas.
export const sinGpsInstalado = (vehiculo) =>
  Boolean(vehiculo?.sinGps) || String(vehiculo?.estado || "").toLowerCase() === "sin_gps"

export const nuncaReporto = (vehiculo) =>
  Boolean(vehiculo?.neverReported) || String(vehiculo?.estado || "").toLowerCase() === "nunca" || sinGpsInstalado(vehiculo)

export const motivoSinLecturas = (vehiculo) => (sinGpsInstalado(vehiculo) ? MOTIVO_SIN_GPS : MOTIVO_NUNCA)

// Los criterios de su pantalla: «Odometro», «Horometro», «Fecha/Hora».
export const pideLectura = (criterio) => ["Odometro", "Horometro"].includes(String(criterio || ""))

const rotulo = (v) => [v.plate, v.assetName].filter(Boolean).join(" - ")

/*
 * Las opciones del selector. `criterio` es el del plan (o vacio si todavia no
 * se sabe: entonces el que nunca reporto se puede elegir, con la nota, y lo
 * que pide lectura queda bloqueado despues, al elegir el tipo o el criterio).
 */
export const opcionesDeVehiculos = (vehiculos = [], { criterio = "" } = {}) => {
  const conLectura = pideLectura(criterio)
  const reportan = vehiculos.filter((v) => !nuncaReporto(v))
  const nunca = vehiculos.filter(nuncaReporto)
  return [
    ...reportan.map((v) => ({ id: v.id, texto: rotulo(v), deshabilitado: false, nunca: false })),
    ...nunca.map((v) => ({
      id: v.id,
      texto: `${rotulo(v)} — ${conLectura ? motivoSinLecturas(v) : `${motivoSinLecturas(v)} (solo planes por fecha)`}`,
      deshabilitado: conLectura,
      nunca: true,
    })),
  ]
}
