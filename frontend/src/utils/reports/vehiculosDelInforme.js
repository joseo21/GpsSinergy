/*
 * LOS VEHICULOS ELEGIDOS VIAJAN Y EL ENCABEZADO LOS CUENTA (01-12-2026).
 *
 * Hasta esa fecha kilometraje, excesos, horas de motor, consumo y
 * temperatura no mandaban la eleccion: se elegian 3 vehiculos y el informe
 * traia la flota entera. Todos los servicios pasan por aca:
 *
 *   conEquipos        pone `equipos` en la consulta si se eligio alguno
 *                     (sin eleccion la API toma todos los que se ven)
 *   periodoConVehiculos  «1 al 7 de diciembre de 2026 · 3 vehículos»: lo
 *                     que dice el encabezado del PDF y del Excel, con el
 *                     numero que contesta la API (`vehiculosDelInforme`)
 */
export const listaDeEquipos = (equipos) =>
  (Array.isArray(equipos) ? equipos : [])
    .map((e) => String(e ?? "").trim())
    .filter((e) => /^\d+$/.test(e))

export const conEquipos = (query, equipos) => {
  const lista = listaDeEquipos(equipos)
  if (lista.length) query.set("equipos", lista.join(","))
  return query
}

export const textoDeVehiculos = (n) => {
  if (n === null || n === undefined || n === "") return ""
  const numero = Number(n)
  if (!Number.isInteger(numero) || numero < 0) return ""
  return `${numero.toLocaleString("es-CL")} vehículo${numero === 1 ? "" : "s"}`
}

export const periodoConVehiculos = (periodo, n) => {
  const texto = textoDeVehiculos(n)
  return texto ? `${periodo} · ${texto}` : periodo
}
