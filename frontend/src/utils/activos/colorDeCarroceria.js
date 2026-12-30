/*
 * EL COLOR DE LA CARROCERIA (30-12-2026, funcion a864202d). Los dibujos del
 * mapa son PNG con la carroceria de UN color (azul; la maquinaria, amarilla).
 * Para pintarla de otro color sin tocar ventanas, ruedas, luces, contorno ni
 * sombras se cambia SOLO el tono de los pixeles de la carroceria:
 *
 *   - la carroceria es el TONO DOMINANTE entre los pixeles saturados del dibujo
 *     (los vidrios, las ruedas y el contorno son grises: saturacion baja);
 *   - cada pixel de la carroceria toma el tono y la saturacion del color
 *     elegido y conserva su luz RELATIVA (las sombras siguen siendo sombras).
 *
 * Es lo mismo que se hizo para el prototipo aprobado
 * (/arreglos-pendientes/prototipos/iconos), con cualquier color. Puro: recibe y
 * devuelve los bytes RGBA de un canvas.
 */
export const PALETA = ["#2563eb", "#dc2626", "#16a34a", "#ff6600", "#eab308", "#7c3aed", "#0891b2", "#f8fafc", "#1f2937"]

const SAT_MINIMA = 0.3
const VENTANA_TONO = 28

export const hexARgb = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim())
  if (!m) return null
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export const colorValido = (hex) => Boolean(hexARgb(hex))

const rgbAHsl = (r, g, b) => {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s, l]
}

const hslARgb = (h, s, l) => {
  const k = (n) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)]
}

const distanciaDeTono = (a, b) => {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

/** El tono dominante entre los pixeles saturados y opacos (null si no hay). */
export const tonoDominante = (datos) => {
  const cubetas = new Array(36).fill(0)
  for (let i = 0; i < datos.length; i += 4) {
    if (datos[i + 3] < 128) continue
    const [h, s, l] = rgbAHsl(datos[i], datos[i + 1], datos[i + 2])
    if (s >= SAT_MINIMA && l > 0.12 && l < 0.9) cubetas[Math.floor(h / 10) % 36] += 1
  }
  const max = Math.max(...cubetas)
  return max ? cubetas.indexOf(max) * 10 + 5 : null
}

/** Pinta la carroceria de `colorHex`. Devuelve un arreglo nuevo (no toca el original). */
export const pintarCarroceria = (datos, colorHex) => {
  const destino = hexARgb(colorHex)
  const salida = new Uint8ClampedArray(datos)
  const base = tonoDominante(datos)
  if (!destino || base === null) return salida
  const [hd, sd, ld] = rgbAHsl(...destino)
  // La luz media de la carroceria: para correr cada pixel lo mismo que el promedio.
  let suma = 0, n = 0
  const es = (i) => {
    if (datos[i + 3] < 16) return null
    const hsl = rgbAHsl(datos[i], datos[i + 1], datos[i + 2])
    return hsl[1] >= SAT_MINIMA && distanciaDeTono(hsl[0], base) <= VENTANA_TONO ? hsl : null
  }
  for (let i = 0; i < datos.length; i += 4) { const hsl = es(i); if (hsl) { suma += hsl[2]; n += 1 } }
  if (!n) return salida
  const corrimiento = ld - suma / n
  for (let i = 0; i < datos.length; i += 4) {
    const hsl = es(i)
    if (!hsl) continue
    const l = Math.max(0.04, Math.min(0.97, hsl[2] + corrimiento))
    const [r, g, b] = hslARgb(hd, sd, l)
    salida[i] = r; salida[i + 1] = g; salida[i + 2] = b
  }
  return salida
}
