/*
 * LA COMPARACION DE ESTILOS CALCULADOS (17-11-2026). Lee los
 * `*.estilos.json` que deja `capturar.mjs` de cada lado y dice, elemento
 * por elemento, que propiedad difiere. Reemplaza a mirar fotos: la foto
 * depende de la fuente de la maquina y esto no.
 *
 *     node comparar_estilos.mjs <salida>        escribe <salida>/estilos.json
 *
 * Un elemento se empareja por su TEXTO propio (sin tildes ni numeros) o
 * por un par explicito de `pantallas.json` (`estilos`), que es lo que
 * hace falta para las celdas con datos: su demo y la nuestra no tienen
 * los mismos vehiculos.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs"

import { PROPIEDADES } from "./capturar.mjs"

const salida = process.argv[2] || "/salida"
const leer = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null)

// El mismo color llega escrito de dos formas: su Tailwind lo deja en
// `oklch(...)` y una regla con hex en `rgb(...)`. Se pasan los dos a sRGB
// de 0 a 255 y se aceptan 2 unidades de diferencia (redondeo).
const oklchARgb = (L, C, h) => {
  const a = C * Math.cos((h * Math.PI) / 180)
  const b = C * Math.sin((h * Math.PI) / 180)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
  return lin.map((c) => {
    const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055
    return Math.round(Math.min(1, Math.max(0, v)) * 255)
  })
}
const comoColor = (v) => {
  let m = /^rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)$/.exec(v)
  if (m) return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]]
  m = /^oklch\(([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)$/.exec(v)
  if (m) return [...oklchARgb(+m[1], +m[2], +m[3]), m[4] === undefined ? 1 : +m[4]]
  return null
}
const iguales = (k, x, y) => {
  if (x === y) return true
  const cx = comoColor(x)
  const cy = comoColor(y)
  if (cx && cy) return (cx[3] === 0 && cy[3] === 0) || cx.every((v, i) => Math.abs(v - cy[i]) <= (i === 3 ? 0.01 : 2))
  // «todo redondeado» se escribe 9999px o con el infinito de Tailwind 4.
  if (/Radius$/.test(k) && parseFloat(x) >= 999 && parseFloat(y) >= 999) return true
  return false
}

const comparar = (a, b) => PROPIEDADES.filter((k) => !iguales(k, a[k], b[k]))
  .map((k) => ({ propiedad: k, nuestra: a[k], suya: b[k] }))

const informe = []
for (const archivo of readdirSync(`${salida}/suya`).filter((f) => f.endsWith(".estilos.json")).sort()) {
  const suya = leer(`${salida}/suya/${archivo}`)
  const nuestra = leer(`${salida}/nuestra/${archivo}`)
  if (!suya || !nuestra || suya.error || nuestra.error) continue
  const [medida, ...resto] = archivo.replace(".estilos.json", "").split("-")
  const elementos = []
  for (const [nombre, s] of Object.entries(suya.pares || {})) {
    const n = nuestra.pares?.[nombre]
    elementos.push({ clave: nombre, por: "par", nuestra: n, suya: s, difs: n && s ? comparar(n, s) : null })
  }
  for (const [texto, s] of Object.entries(suya.porTexto || {})) {
    const n = nuestra.porTexto?.[texto]
    if (!n) continue
    elementos.push({ clave: s.texto, por: "texto", nuestra: n, suya: s, difs: comparar(n, s) })
  }
  informe.push({
    pantalla: resto.join("-"),
    medida,
    fuente: { nuestra: Object.values(nuestra.porTexto)[0]?.fontFamily, suya: Object.values(suya.porTexto)[0]?.fontFamily },
    elementos,
    iguales: elementos.filter((e) => e.difs && !e.difs.length).length,
    distintos: elementos.filter((e) => e.difs?.length).length,
    faltan: elementos.filter((e) => !e.difs).map((e) => e.clave),
  })
}
writeFileSync(`${salida}/estilos.json`, JSON.stringify(informe, null, 1))
for (const p of informe) {
  console.log(`${p.medida} ${p.pantalla}: ${p.iguales} iguales, ${p.distintos} distintos${p.faltan.length ? `, sin par: ${p.faltan.join(", ")}` : ""}`)
  for (const e of p.elementos.filter((x) => x.difs?.length)) {
    console.log(`   «${e.clave}» ${e.difs.map((d) => `${d.propiedad} ${d.nuestra}→${d.suya}`).join(" · ")}`)
  }
}
