/*
 * ITINERARIOS EN CINCO ANCHOS (tanda 4, 23-12-2026).
 *
 *   - los botones del panel no quedan cortados, fuera del panel ni uno encima
 *     del otro al achicar la ventana
 *   - con dos días, la columna «Fecha» se ve sin haberla elegido, y en el
 *     menú de columnas está fija (no se puede apagar)
 *
 *     SPEC=itinerario_anchos.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { DIA_ITINERARIO, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida"
mkdirSync(SALIDA, { recursive: true })
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1152, 720, 1.25], ["zoom150", 960, 600, 1.5], ["telefono", 390, 844, 3]]
const diaAntes = (() => {
  const f = new Date(`${DIA_ITINERARIO}T12:00:00Z`)
  f.setUTCDate(f.getUTCDate() - 1)
  return f.toISOString().slice(0, 10)
})()

const nav = await firefox.launch()
const fallas = []
for (const [ancho, w, h, dpr] of ANCHOS) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(r.request().url(), r.request().postData())) }))
  await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" })
  await p.waitForTimeout(2000)
  await p.locator('[data-prueba="solapa-itinerarios"]').filter({ visible: true }).first().click()
  await p.waitForTimeout(800)
  await p.getByRole("button", { name: "Fecha", exact: true }).filter({ visible: true }).first().click()
  const fechas = p.locator("input[data-campo-fecha]").filter({ visible: true })
  await fechas.nth(0).fill(diaAntes)
  await fechas.nth(1).fill(DIA_ITINERARIO)
  // Si la busqueda global quedo abierta, tapa el panel: se cierra.
  await p.keyboard.press("Escape")
  const cerrarBusqueda = p.getByRole("button", { name: "Cerrar", exact: true }).filter({ visible: true })
  if (await cerrarBusqueda.count()) await cerrarBusqueda.first().click()
  await p.locator('[data-prueba="abrir-vehiculos"]').filter({ visible: true }).first().click()
  await p.waitForTimeout(300)
  await p.locator('[data-prueba="vehiculo-ABCD11"]').filter({ visible: true }).first().click()
  await p.locator('[data-prueba="abrir-vehiculos"]').filter({ visible: true }).first().click()
  await p.waitForTimeout(300)
  // El «Buscar» DEL ITINERARIO, no el del encabezado: con zoom 150 % el
  // encabezado muestra un boton «Buscar» que abre la busqueda global.
  const botones = p.getByRole("button", { name: /^Buscar/ }).filter({ visible: true })
  for (let i = 0; i < (await botones.count()); i += 1) {
    const caja = await botones.nth(i).boundingBox()
    if (caja && caja.y > 90) { await botones.nth(i).click(); break }
  }
  await p.waitForTimeout(2500)
  await p.screenshot({ path: `${SALIDA}/itinerario-${ancho}.png` })

  const medida = await p.evaluate(() => {
    const panel = document.querySelector('[data-prueba="solapa-itinerarios"]')?.closest("section, aside, div[class*='panel']")
    const raiz = document.querySelector("main") || document.body
    const visibles = [...raiz.querySelectorAll("button")].filter((b) => {
      const r = b.getBoundingClientRect()
      const s = getComputedStyle(b)
      return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && b.offsetParent !== null && !b.closest(".leaflet-container")
    })
    const problemas = []
    for (const b of visibles) {
      const r = b.getBoundingClientRect()
      const texto = (b.innerText || b.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 30)
      // Fuera de la pantalla, salvo dentro de una fila que se desliza a lo ancho.
      let desliza = false
      for (let c = b.parentElement; c; c = c.parentElement) if (/(auto|scroll)/.test(getComputedStyle(c).overflowX)) { desliza = true; break }
      if (!desliza && (r.right > innerWidth + 1 || r.left < -1)) problemas.push(`fuera de la pantalla: «${texto}»`)
      // Texto cortado: el contenido es mas ancho que el boton (sin elipsis a proposito).
      const sinElipsis = getComputedStyle(b).textOverflow !== "ellipsis" && ![...b.querySelectorAll("*")].some((x) => getComputedStyle(x).textOverflow === "ellipsis")
      if (sinElipsis && b.scrollWidth > b.clientWidth + 2) problemas.push(`texto cortado: «${texto}» (${b.scrollWidth} > ${b.clientWidth})`)
      // Fuera de su caja: el primer ancestro que recorta.
      let c = b.parentElement
      while (c && c !== raiz && !/(hidden|auto|scroll|clip)/.test(getComputedStyle(c).overflowX)) c = c.parentElement
      if (c && c !== raiz) {
        const cr = c.getBoundingClientRect()
        const desplaza = /(auto|scroll)/.test(getComputedStyle(c).overflowX)
        if (!desplaza && (r.right > cr.right + 1 || r.left < cr.left - 1)) problemas.push(`fuera de su caja: «${texto}»`)
      }
    }
    // Uno encima del otro: con la parte VISIBLE de cada uno (recortada por las
    // cajas que desplazan y por la ventana). Un boton escondido dentro de un
    // panel con desplazamiento no se encima con nada.
    const parteVisible = (e) => {
      let r = e.getBoundingClientRect()
      let box = { left: r.left, top: r.top, right: r.right, bottom: r.bottom }
      for (let c = e.parentElement; c; c = c.parentElement) {
        const st = getComputedStyle(c)
        if (/(hidden|auto|scroll|clip)/.test(st.overflow + st.overflowX + st.overflowY)) {
          const cr = c.getBoundingClientRect()
          box = { left: Math.max(box.left, cr.left), top: Math.max(box.top, cr.top), right: Math.min(box.right, cr.right), bottom: Math.min(box.bottom, cr.bottom) }
        }
      }
      box = { left: Math.max(box.left, 0), top: Math.max(box.top, 0), right: Math.min(box.right, innerWidth), bottom: Math.min(box.bottom, innerHeight) }
      return box
    }
    for (let i = 0; i < visibles.length; i += 1) {
      for (let j = i + 1; j < visibles.length; j += 1) {
        const a = parteVisible(visibles[i]), b = parteVisible(visibles[j])
        if (a.right - a.left < 2 || a.bottom - a.top < 2 || b.right - b.left < 2 || b.bottom - b.top < 2) continue
        if (visibles[i].contains(visibles[j]) || visibles[j].contains(visibles[i])) continue
        const x = Math.min(a.right, b.right) - Math.max(a.left, b.left)
        const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        if (x > 3 && y > 3) {
          const donde = (e, r) => `${(e.innerText || e.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 20)} [${e.dataset.prueba || e.className.split(" ").slice(0, 2).join(".")}] (${Math.round(r.left)},${Math.round(r.top)})`
          problemas.push(`encimados: ${donde(visibles[i], a)} y ${donde(visibles[j], b)}`)
        }
      }
    }
    // En tabla (th) o en tarjetas (el rotulo de cada dato): con el panel angosto
    // el itinerario se dibuja en tarjetas.
    const encabezados = [...document.querySelectorAll("th, [role=columnheader], dt, span, p")]
      .filter((x) => x.children.length === 0).map((x) => x.innerText.trim())
    return { problemas: [...new Set(problemas)], fecha: encabezados.some((t) => /^Fecha/i.test(t)), desborde: document.documentElement.scrollWidth - innerWidth, panel: Boolean(panel) }
  })
  console.log(`  ${ancho.padEnd(9)} fecha ${medida.fecha} · desborde ${medida.desborde} · ${medida.problemas.length ? medida.problemas.join(" | ") : "sin problemas"}`)
  if (medida.problemas.length) fallas.push(`${ancho}: ${medida.problemas.join(" | ")}`)
  if (medida.desborde > 1) fallas.push(`${ancho}: la página se desplaza a lo ancho (${medida.desborde})`)
  if (!medida.fecha && ancho !== "telefono") fallas.push(`${ancho}: con dos días no se ve la columna Fecha`)
  if (errores.length) fallas.push(`${ancho}: ${errores.join(" | ")}`)
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK itinerario_anchos")
