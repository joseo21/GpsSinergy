/*
 * LA RUTA DEL ITINERARIO EN KML (28-12-2026, funcion autorizada «i»), para
 * abrirla en Google Earth o Google My Maps: una linea por vehiculo con sus
 * puntos EN ORDEN DE TIEMPO (la tabla los muestra al reves) y una marca de
 * inicio y de fin con su hora de Chile. Un punto sin coordenadas validas, o en
 * el 0,0, no entra (es `Number(null) === 0`, no un lugar).
 */
import { formatearFechaHoraCorta } from "../formatoHora.js"

const escapar = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

const coordenada = (fila) => {
  const lat = Number(fila?.lat)
  const lng = Number(fila?.lng)
  if (fila?.lat == null || fila?.lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (lat === 0 && lng === 0) return null
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
  return { lat, lng }
}

/** Los tramos por vehiculo: [{ nombre, puntos: [{lat,lng,timestamp}] }]. */
export const tramosParaKml = (filas = [], nombreDe = (id) => id) => {
  const porVehiculo = new Map()
  for (const fila of filas) {
    const c = coordenada(fila)
    if (!c) continue
    const id = String(fila.assetId ?? "")
    if (!porVehiculo.has(id)) porVehiculo.set(id, [])
    porVehiculo.get(id).push({ ...c, timestamp: fila.timestamp })
  }
  return [...porVehiculo.entries()].map(([id, puntos]) => ({
    nombre: nombreDe(id) || "Vehículo",
    puntos: puntos.sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0)),
  }))
}

const marca = (nombre, punto, estilo) => `
    <Placemark>
      <name>${escapar(nombre)}</name>
      <description>${escapar(formatearFechaHoraCorta(punto.timestamp, ""))}</description>
      <styleUrl>#${estilo}</styleUrl>
      <Point><coordinates>${punto.lng},${punto.lat},0</coordinates></Point>
    </Placemark>`

export const rutaEnKml = ({ titulo, tramos }) => {
  const cuerpo = tramos
    .filter((t) => t.puntos.length)
    .map((t) => {
      const linea = t.puntos.length > 1
        ? `
    <Placemark>
      <name>${escapar(t.nombre)}</name>
      <description>${escapar(`${t.puntos.length} puntos · ${formatearFechaHoraCorta(t.puntos[0].timestamp, "")} a ${formatearFechaHoraCorta(t.puntos.at(-1).timestamp, "")}`)}</description>
      <styleUrl>#recorrido</styleUrl>
      <LineString><tessellate>1</tessellate><coordinates>${t.puntos.map((p) => `${p.lng},${p.lat},0`).join(" ")}</coordinates></LineString>
    </Placemark>`
        : ""
      return `
  <Folder>
    <name>${escapar(t.nombre)}</name>${linea}${marca(`Inicio · ${t.nombre}`, t.puntos[0], "inicio")}${t.puntos.length > 1 ? marca(`Fin · ${t.nombre}`, t.puntos.at(-1), "fin") : ""}
  </Folder>`
    })
    .join("")
  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
<Document>
  <name>${escapar(titulo)}</name>
  <Style id="recorrido"><LineStyle><color>ff0066ff</color><width>4</width></LineStyle></Style>
  <Style id="inicio"><IconStyle><color>ff2db14a</color></IconStyle></Style>
  <Style id="fin"><IconStyle><color>ff2e2eb3</color></IconStyle></Style>${cuerpo}
</Document>
</kml>
`
}
