/*
 * UN .xlsx LEIDO SIN DEPENDENCIAS (24-11-2026): un .xlsx es un zip; se
 * recorre su directorio central y se inflan con zlib las hojas y las cadenas
 * compartidas. Devuelve { hojas: { nombre: [[celda, ...], ...] } } con el
 * texto de cada celda tal cual quedo (numeros como texto). Alcanza para
 * comparar una exportacion contra la pantalla; no es un lector general.
 */
import { inflateRawSync } from "node:zlib"

const entradas = (buf) => {
  let fin = buf.length - 22
  while (fin >= 0 && buf.readUInt32LE(fin) !== 0x06054b50) fin -= 1
  const total = buf.readUInt16LE(fin + 10)
  let pos = buf.readUInt32LE(fin + 16)
  const archivos = {}
  for (let i = 0; i < total; i += 1) {
    const metodo = buf.readUInt16LE(pos + 10)
    const comprimido = buf.readUInt32LE(pos + 20)
    const largoNombre = buf.readUInt16LE(pos + 28)
    const largoExtra = buf.readUInt16LE(pos + 30)
    const largoComentario = buf.readUInt16LE(pos + 32)
    const local = buf.readUInt32LE(pos + 42)
    const nombre = buf.subarray(pos + 46, pos + 46 + largoNombre).toString()
    const inicio = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28)
    const datos = buf.subarray(inicio, inicio + comprimido)
    archivos[nombre] = metodo === 8 ? inflateRawSync(datos).toString() : datos.toString()
    pos += 46 + largoNombre + largoExtra + largoComentario
  }
  return archivos
}

const desescapar = (t) => t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&")
const textos = (xml) => [...xml.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => desescapar(m[1]))

const columna = (ref) => [...ref.replace(/\d+/g, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1

export const leerXlsx = (buf) => {
  const a = entradas(Buffer.from(buf))
  const compartidas = a["xl/sharedStrings.xml"]
    ? [...a["xl/sharedStrings.xml"].matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textos(m[1]).join(""))
    : []
  const libro = a["xl/workbook.xml"]
  const rels = a["xl/_rels/workbook.xml.rels"]
  const hojas = {}
  for (const m of libro.matchAll(/<sheet [^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g)) {
    const destino = rels.match(new RegExp(`Id="${m[2]}"[^>]*Target="([^"]+)"`))?.[1]
      || rels.match(new RegExp(`Target="([^"]+)"[^>]*Id="${m[2]}"`))?.[1]
    const xml = a[`xl/${destino.replace(/^\/?xl\//, "")}`] || ""
    const filas = []
    for (const f of xml.matchAll(/<row [^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
      const fila = []
      for (const c of f[2].matchAll(/<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const tipo = c[2].match(/t="(\w+)"/)?.[1]
        const v = c[3]?.match(/<v>([\s\S]*?)<\/v>/)?.[1]
        const valor = tipo === "s" ? compartidas[Number(v)] : tipo === "inlineStr" ? textos(c[3] || "").join("") : v != null ? desescapar(v) : ""
        fila[columna(c[1])] = valor ?? ""
      }
      filas[Number(f[1]) - 1] = Array.from(fila, (x) => x ?? "")
    }
    hojas[desescapar(m[1])] = Array.from(filas, (x) => x ?? [])
  }
  return { hojas }
}
