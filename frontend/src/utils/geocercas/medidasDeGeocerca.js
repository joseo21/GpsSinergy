/*
 * LO QUE EL PANEL DE UNA GEOCERCA DICE DE SU FORMA (30-12-2026, pendiente
 * 547d2092): los pasos segun el tipo, el tamaño (radio, area en m² o ha, largo
 * de la ruta) y la cantidad de puntos. Puro, sin Leaflet.
 */
import { formatearNumero } from "../numeros/numeroChileno.js"

const R = 6371008.8
const rad = (g) => (g * Math.PI) / 180
const puntosValidos = (lista) => (Array.isArray(lista) ? lista : [])
  .map((p) => ({ lat: Number(p?.lat), lng: Number(p?.lng) }))
  .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng))

/** Area de un poligono sobre la esfera, en m² (formula de L'Huilier simplificada). */
export const areaM2 = (lista) => {
  const p = puntosValidos(lista)
  if (p.length < 3) return 0
  let s = 0
  for (let i = 0; i < p.length; i += 1) {
    const a = p[i], b = p[(i + 1) % p.length]
    s += rad(b.lng - a.lng) * (2 + Math.sin(rad(a.lat)) + Math.sin(rad(b.lat)))
  }
  return Math.abs((s * R * R) / 2)
}

const haversine = (a, b) => {
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

export const largoM = (lista) => {
  const p = puntosValidos(lista)
  let total = 0
  for (let i = 1; i < p.length; i += 1) total += haversine(p[i - 1], p[i])
  return total
}

export const textoDeArea = (m2) => {
  if (!(m2 > 0)) return "—"
  return m2 >= 10000 ? `${formatearNumero(m2 / 10000, { decimales: 2 })} ha` : `${formatearNumero(Math.round(m2))} m²`
}
export const textoDeLargo = (m) => {
  if (!(m > 0)) return "—"
  return m >= 1000 ? `${formatearNumero(m / 1000, { decimales: 1 })} km` : `${formatearNumero(Math.round(m))} m`
}

/** El punto a `metros` al norte de `centro` (para armar el borde de un circulo). */
export const bordeAlNorte = (centro, metros) => ({ lat: Number(centro.lat) + (metros / R) * (180 / Math.PI), lng: Number(centro.lng) })

export const ROTULO_DE_TIPO = { circle: "Círculo", polygon: "Polígono", route: "Ruta" }

/** Tipo, tamaño y puntos para el resumen. */
export const resumenDeForma = ({ tipo, radio, puntos } = {}) => {
  const p = puntosValidos(puntos)
  if (tipo === "circle") {
    const r = Number(radio) || 0
    return { tipo: ROTULO_DE_TIPO.circle, tamano: r > 0 ? `Radio ${textoDeLargo(r)} · ${textoDeArea(Math.PI * r * r)}` : "—", puntos: null }
  }
  if (tipo === "polygon") return { tipo: ROTULO_DE_TIPO.polygon, tamano: textoDeArea(areaM2(p)), puntos: p.length }
  if (tipo === "route") return { tipo: ROTULO_DE_TIPO.route, tamano: textoDeLargo(largoM(p)), puntos: p.length }
  return { tipo: "Geocerca", tamano: "—", puntos: null }
}

/**
 * Los tres pasos y cual es el actual. `editando`: la forma ya existe (se
 * revisa y se guarda).
 */
export const pasosDeGeocerca = ({ tipo, editando = false, puntos = 0, tieneCentro = false } = {}) => {
  const TEXTOS = {
    circle: ["Haz clic en el centro", "Ajusta el radio", "Revisa y guarda"],
    polygon: ["Marca los puntos", "Cierra el polígono", "Revisa y guarda"],
    route: ["Marca el recorrido", "Ajusta el ancho", "Revisa y guarda"],
  }
  const textos = TEXTOS[tipo] || TEXTOS.polygon
  let actual = 1
  if (editando) actual = 3
  else if (tipo === "circle") actual = tieneCentro ? 2 : 1
  else if (tipo === "polygon") actual = puntos >= 3 ? 2 : 1
  else if (tipo === "route") actual = puntos >= 2 ? 2 : 1
  return { pasos: textos.map((texto, i) => ({ n: i + 1, texto })), actual }
}

/** Colores predefinidos (ademas del selector libre). */
export const PALETA_DE_GEOCERCAS = ["#ff6600", "#102372", "#2563eb", "#0891b2", "#16a34a", "#ca8a04", "#dc2626", "#7c3aed"]
