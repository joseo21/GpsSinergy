/**
 * LO QUE COMPARTEN LOS PDF CON GEOCERCAS: el esquema sin calles y las
 * barras por día. Lo usan eventos de reglas y visitas a geocercas.
 *
 * EL MAPA ES UN ESQUEMA SIN CALLES (decisión del 29-10-2026): puntos,
 * geocercas con su forma y su nombre, y una escala, dibujados con
 * primitivas de jsPDF. Así sale con los MISMOS bytes en el navegador y en
 * `gps-reportes`, que corre en Node y no tiene canvas, y no depende de
 * bajar teselas de nadie. El servidor de teselas propio está anotado en
 * pendientes.
 */

import { PDF_COLORS } from "../itinerarios/itineraryExportService.js"

const n0 = (v) => Number(v || 0).toLocaleString("es-CL")

/**
 * Barras por día, apiladas: la primera serie abajo y las siguientes encima.
 * `series` dice qué campo de cada día y con qué color; `vacio`, qué decir
 * si no hay nada.
 */
export const dibujarBarrasPorDia = ({ doc, x, y, width, height, dias, series, vacio }) => {
  doc.setFillColor(...PDF_COLORS.white)
  doc.setDrawColor(...PDF_COLORS.border)
  doc.setLineWidth(0.2)
  doc.roundedRect(x, y, width, height, 1.4, 1.4, "FD")

  const total = (d) => series.reduce((s, { clave }) => s + (d[clave] || 0), 0)
  const maximo = dias.reduce((m, d) => Math.max(m, total(d)), 0)
  if (!(maximo > 0)) {
    doc.setTextColor(...PDF_COLORS.slate)
    doc.setFont("helvetica", "italic")
    doc.setFontSize(7)
    doc.text(vacio, x + width / 2, y + height / 2, { align: "center" })
    return
  }
  const base = y + height - 12
  const alto = height - 22
  const paso = (width - 10) / dias.length
  const anchoBarra = Math.max(0.8, Math.min(paso * 0.7, 9))
  const cada = dias.length <= 16 ? 1 : Math.ceil(dias.length / 16)

  dias.forEach((d, i) => {
    const bx = x + 5 + i * paso + (paso - anchoBarra) / 2
    let abajo = base
    for (const [n, color] of series.map((x) => [d[x.clave], x.color])) {
      if (!n) continue
      const h = (n / maximo) * alto
      doc.setFillColor(...color)
      doc.rect(bx, abajo - h, anchoBarra, h, "F")
      abajo -= h
    }
    const suma = total(d)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(5)
    if (suma && (i % cada === 0)) {
      doc.setTextColor(...PDF_COLORS.text)
      doc.text(n0(suma), bx + anchoBarra / 2, abajo - 1, { align: "center" })
    }
    if (i % cada === 0 || i === dias.length - 1) {
      doc.setTextColor(...PDF_COLORS.slate)
      doc.text(`${d.fecha.slice(8, 10)}-${d.fecha.slice(5, 7)}`, bx + anchoBarra / 2, base + 3.4,
               { align: "center" })
    }
  })

  let lx = x + 5
  doc.setFontSize(5.4)
  for (const [texto, color] of series.map((x) => [x.rotulo, x.color])) {
    doc.setFillColor(...color)
    doc.rect(lx, y + height - 4.6, 3, 3, "F")
    lx += 3.8
    doc.setTextColor(...PDF_COLORS.slate)
    doc.text(texto, lx, y + height - 2.2)
    lx += doc.getTextWidth(texto) + 4
  }
}

/* ── El mapa: un esquema sin calles ──────────────────────────────── */

const METROS_POR_GRADO = 111194.9

const formaDeGeocerca = (g) => {
  const geo = g.geometria || {}
  if (g.tipo === "circle" && geo.center) {
    const { lat, lng } = geo.center
    const r = Number(geo.radius) || 0
    const cos = Math.cos((lat * Math.PI) / 180) || 1
    return {
      cerrada: true,
      puntos: Array.from({ length: 72 }, (_, i) => {
        const a = (i / 72) * 2 * Math.PI
        return { lat: lat + (r * Math.sin(a)) / METROS_POR_GRADO,
                 lng: lng + (r * Math.cos(a)) / (METROS_POR_GRADO * cos) }
      }),
      centro: { lat, lng },
    }
  }
  const coords = Array.isArray(geo.coordinates) ? geo.coordinates
    : Array.isArray(geo.points) ? geo.points : []
  const puntos = coords.map((c) => (Array.isArray(c) ? { lat: c[0], lng: c[1] } : c))
    .filter((p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng))
  if (!puntos.length) return null
  const centro = puntos[Math.floor(puntos.length / 2)]
  return { cerrada: g.tipo !== "route", puntos, centro }
}

/** Una distancia redonda para la escala: 1, 2 o 5 por una potencia de 10. */
const escalaRedonda = (m) => {
  const p = 10 ** Math.floor(Math.log10(m))
  return [5, 2, 1].map((k) => k * p).find((v) => v <= m) || p
}

/**
 * El esquema: las geocercas con su forma y su nombre, los puntos y una
 * escala. Lo que cambia entre informes viaja como función: el rótulo de
 * cada geocerca, el color de cada punto y cuál va encima.
 */
export const dibujarEsquema = ({ doc, x, y, width, height, geocercas, puntos,
                                 rotuloDeGeocerca, colorDePunto, ordenDePuntos,
                                 sinPuntos = "Ningún evento tiene posición" }) => {
  doc.setFillColor(250, 251, 253)
  doc.setDrawColor(...PDF_COLORS.border)
  doc.setLineWidth(0.2)
  doc.roundedRect(x, y, width, height, 1.4, 1.4, "FD")

  const formas = geocercas.map((g) => ({ g, f: formaDeGeocerca(g) })).filter((x) => x.f)
  const pts = puntos
  const caja = pts.length ? pts : formas.flatMap((x) => x.f.puntos)
  if (!caja.length) {
    doc.setTextColor(...PDF_COLORS.slate)
    doc.setFont("helvetica", "italic")
    doc.setFontSize(7)
    doc.text(sinPuntos, x + width / 2, y + height / 2, { align: "center" })
    return
  }

  // LA CAJA SALE DE LOS PUNTOS, no de las geocercas: un círculo de 57 km
  // en el desierto dejaría los eventos en una esquina de dos milímetros.
  let minLat = Math.min(...caja.map((p) => p.lat))
  let maxLat = Math.max(...caja.map((p) => p.lat))
  let minLng = Math.min(...caja.map((p) => p.lng))
  let maxLng = Math.max(...caja.map((p) => p.lng))
  const cos = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180) || 1
  const pad = 6
  const w = width - pad * 2
  const h = height - pad * 2 - 6
  // La misma escala en los dos ejes: un esquema que estira no es a escala.
  let spanX = Math.max((maxLng - minLng) * cos, 0.01)
  let spanY = Math.max(maxLat - minLat, 0.01)
  if (spanX / spanY > w / h) spanY = spanX * (h / w)
  else spanX = spanY * (w / h)
  spanX *= 1.08
  spanY *= 1.08
  const cLat = (minLat + maxLat) / 2
  const cLng = (minLng + maxLng) / 2
  maxLat = cLat + spanY / 2
  minLng = cLng - spanX / cos / 2
  const px = (p) => ({
    x: x + pad + ((p.lng - minLng) * cos / spanX) * w,
    y: y + pad + ((maxLat - p.lat) / spanY) * h,
  })
  const adentro = (q) => q.x >= x && q.x <= x + width && q.y >= y && q.y <= y + height

  doc.saveGraphicsState()
  doc.rect(x, y, width, height, null)
  doc.clip()
  doc.discardPath()

  for (const { g, f } of formas) {
    const q = f.puntos.map(px)
    const tramos = q.slice(1).map((p, i) => [p.x - q[i].x, p.y - q[i].y])
    if (f.cerrada) {
      doc.setFillColor(254, 237, 222)
      doc.setDrawColor(...PDF_COLORS.orange)
      doc.setLineWidth(0.35)
      doc.lines(tramos, q[0].x, q[0].y, [1, 1], "FD", true)
    } else {
      doc.setDrawColor(...PDF_COLORS.teal)
      doc.setLineWidth(0.8)
      doc.lines(tramos, q[0].x, q[0].y, [1, 1], "S", false)
    }
    const c = px(f.centro)
    if (adentro(c)) {
      doc.setTextColor(...PDF_COLORS.navy)
      doc.setFont("helvetica", "bold")
      doc.setFontSize(6.4)
      doc.text(rotuloDeGeocerca(g), c.x, c.y, { align: "center" })
    }
  }

  doc.setLineWidth(0.2)
  for (const p of ordenDePuntos ? ordenDePuntos(pts) : pts) {
    const q = px(p)
    const { borde, relleno } = colorDePunto(p)
    doc.setDrawColor(...borde)
    doc.setFillColor(...relleno)
    doc.circle(q.x, q.y, 0.9, "FD")
  }

  // LOS LUGARES MAS REPETIDOS, rotulados con la direccion que mas se
  // repite en cada zona: es lo que reemplaza a las calles.
  const celdas = new Map()
  for (const p of pts) {
    const q = px(p)
    const k = `${Math.floor((q.x - x) / (width / 6))}|${Math.floor((q.y - y) / (height / 4))}`
    if (!celdas.has(k)) celdas.set(k, { n: 0, sx: 0, sy: 0, lugares: new Map() })
    const c = celdas.get(k)
    c.n += 1
    c.sx += q.x
    c.sy += q.y
    const l = String(p.lugar || "").trim()
    if (l) c.lugares.set(l, (c.lugares.get(l) || 0) + 1)
  }
  const nombres = new Set(geocercas.map((g) => g.nombre))
  const rotulos = [...celdas.values()].filter((c) => c.lugares.size)
    .sort((a, b) => b.n - a.n).slice(0, 5)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(5.6)
  for (const c of rotulos) {
    const [lugar] = [...c.lugares].sort((a, b) => b[1] - a[1])[0]
    if (nombres.has(lugar)) continue
    const corto = lugar.length > 34 ? `${lugar.slice(0, 33)}…` : lugar
    const cx = c.sx / c.n
    const cy = c.sy / c.n - 2
    doc.setTextColor(...PDF_COLORS.text)
    doc.text(`${corto} (${n0(c.n)})`, Math.min(Math.max(cx, x + 20), x + width - 20), Math.max(cy, y + 4),
             { align: "center" })
  }
  doc.restoreGraphicsState()

  // La escala.
  const metrosPorMm = (spanY * METROS_POR_GRADO) / h
  const metros = escalaRedonda(metrosPorMm * 20)
  const largo = metros / metrosPorMm
  const ex = x + 5
  const ey = y + height - 4
  doc.setDrawColor(...PDF_COLORS.text)
  doc.setLineWidth(0.4)
  doc.line(ex, ey, ex + largo, ey)
  doc.line(ex, ey - 1, ex, ey + 0.4)
  doc.line(ex + largo, ey - 1, ex + largo, ey + 0.4)
  doc.setTextColor(...PDF_COLORS.slate)
  doc.setFontSize(5.4)
  doc.text(metros >= 1000 ? `${n0(metros / 1000)} km` : `${n0(metros)} m`, ex + largo + 1.5, ey + 0.8)
  doc.text("esquema sin calles: los puntos y las geocercas están a escala",
           x + width - 4, ey + 0.8, { align: "right" })
}
