/*
 * LOS BOTONES DE INFORMES SE ACOMODAN AL ANCHO (28-12-2026, pendiente
 * asset-reports-8): en la solapa Informes de Flota y en la pantalla Informes,
 * en cinco tamaños, ningun boton ni selector queda cortado, fuera de su tarjeta o de la
 * pantalla, ni encimado con otro.
 *
 *     SPEC=informes_botones.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
const nav = await firefox.launch()
const fallas = []
const medir = (p) => p.evaluate(() => {
  const raiz = document.querySelector("[data-prueba='biblioteca-informes']") || document.querySelector("main")
  const visibles = [...raiz.querySelectorAll("button, a[role=button], select")].filter((b) => {
    const r = b.getBoundingClientRect()
    return r.width > 0 && r.height > 0 && getComputedStyle(b).visibility !== "hidden"
  })
  const problemas = []
  const nombre = (b) => (b.innerText || b.getAttribute("aria-label") || b.title || b.tagName).trim().replace(/\s+/g, " ").slice(0, 28)
  for (const b of visibles) {
    const r = b.getBoundingClientRect()
    let desliza = false
    for (let c = b.parentElement; c; c = c.parentElement) if (/(auto|scroll)/.test(getComputedStyle(c).overflowX)) { desliza = true; break }
    if (!desliza && (r.right > innerWidth + 1 || r.left < -1)) problemas.push(`fuera de la pantalla: «${nombre(b)}»`)
    const elipsis = [b, ...b.querySelectorAll("*")].some((x) => getComputedStyle(x).textOverflow === "ellipsis")
    if (!elipsis && b.tagName !== "SELECT" && b.scrollWidth > b.clientWidth + 2) problemas.push(`texto cortado: «${nombre(b)}» (${b.scrollWidth} > ${b.clientWidth})`)
    // Un selector nativo no avisa que corta: se mide el texto elegido con su
    // fuente contra el ancho util (sin el relleno ni la flecha).
    if (b.tagName === "SELECT") {
      const st = getComputedStyle(b)
      const ctx = (window.__lienzo ||= document.createElement("canvas")).getContext("2d")
      ctx.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`
      const util = b.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight)
      const texto = b.selectedOptions[0]?.textContent.trim() || ""
      if (ctx.measureText(texto).width > util + 1) problemas.push(`selector cortado: «${texto}» (${Math.round(ctx.measureText(texto).width)} > ${Math.round(util)})`)
    }
    const tarjeta = b.closest("article")
    if (tarjeta) {
      const t = tarjeta.getBoundingClientRect()
      if (r.right > t.right + 1 || r.left < t.left - 1 || r.bottom > t.bottom + 1) problemas.push(`fuera de su tarjeta: «${nombre(b)}»`)
    }
  }
  // La parte VISIBLE de cada boton: recortada por las cajas que desplazan
  // (una tarjeta que pasa debajo del pie de paginacion no se encima con el).
  const parteVisible = (e) => {
    const r = e.getBoundingClientRect()
    let box = { left: r.left, top: r.top, right: r.right, bottom: r.bottom }
    for (let c = e.parentElement; c; c = c.parentElement) {
      const st = getComputedStyle(c)
      if (/(hidden|auto|scroll|clip)/.test(st.overflow + st.overflowX + st.overflowY)) {
        const cr = c.getBoundingClientRect()
        box = { left: Math.max(box.left, cr.left), top: Math.max(box.top, cr.top), right: Math.min(box.right, cr.right), bottom: Math.min(box.bottom, cr.bottom) }
      }
    }
    return box
  }
  for (let i = 0; i < visibles.length; i += 1) for (let j = i + 1; j < visibles.length; j += 1) {
    const a = parteVisible(visibles[i]), b = parteVisible(visibles[j])
    if (a.right - a.left < 2 || a.bottom - a.top < 2 || b.right - b.left < 2 || b.bottom - b.top < 2) continue
    if (visibles[i].contains(visibles[j]) || visibles[j].contains(visibles[i])) continue
    const x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
    if (x > 3 && y > 3 && a.top < innerHeight && b.top < innerHeight) problemas.push(`encimados: «${nombre(visibles[i])}» y «${nombre(visibles[j])}»`)
  }
  return { problemas: [...new Set(problemas)], desborde: document.documentElement.scrollWidth - innerWidth, botones: visibles.length }
})
for (const [nombre, w, h, dpr] of ANCHOS) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(r.request().url(), r.request().postData())) }))
  const go = (u) => p.goto(`${BASE}${u}`, { waitUntil: "networkidle" })
  await go("/app/company-001/informes").catch(() => go("/app/company-001/informes"))
  await p.waitForTimeout(1500)
  const enInformes = await medir(p)
  await p.screenshot({ path: `/salida/informes-${nombre}.png` })
  await go("/app/company-001/activos").catch(() => {})
  await p.waitForTimeout(1500)
  await p.locator('[data-prueba="solapa-informes"]').filter({ visible: true }).first().click().catch(async () => p.locator("main button", { hasText: "Informes" }).first().click())
  await p.waitForTimeout(1200)
  const enFlota = await medir(p)
  await p.screenshot({ path: `/salida/flota-informes-${nombre}.png` })
  for (const [donde, m] of [["Informes", enInformes], ["Flota", enFlota]]) {
    console.log(`  ${nombre.padEnd(9)} ${donde.padEnd(9)} ${m.botones} botones · desborde ${m.desborde} · ${m.problemas.length ? m.problemas.slice(0, 6).join(" | ") : "sin problemas"}`)
    if (m.problemas.length || m.desborde > 1) fallas.push(`${nombre} ${donde}: ${m.problemas.join(" | ")} (desborde ${m.desborde})`)
  }
  if (errores.length) fallas.push(`${nombre}: ${errores.join(" | ")}`)
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK informes_botones")
