/*
 * EL MODAL «TIPOS DE MANTENCION» (tanda 9, 28-12-2026; pendientes
 * maintenance-types-0, -2, -4 y -5), en cinco tamaños:
 *
 *   - nada se sale del modal (en el telefono la seccion crecia con la tabla de
 *     650 px y cortaba el buscador, «Origen», «Nuevo tipo» y la tabla); la
 *     tabla se desplaza en SU caja
 *   - buscador, filtros y «Nuevo tipo» a la misma altura (eran 44, 52 y 46)
 *   - la paginacion a la derecha, junto al selector de registros por pagina
 *   - los textos del modal con su ortografia (los nombres de los tipos son
 *     datos y no se tocan)
 *
 *     SPEC=mantenciones_tipos_modal.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { instalarApiDeMantenciones } from "./datosMantenciones.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
const SIN_TILDE = /\b(mantencion|vehiculos|fabrica|odometro|horometro|Pagina|Mas acciones)\b/
const nav = await firefox.launch()
const fallas = []
for (const [nombre, w, h, dpr] of ANCHOS) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, locale: "es-CL" })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  await instalarApiDeMantenciones(ctx, BASE)
  const go = () => p.goto(`${BASE}/app/company-001/mantenciones`, { waitUntil: "networkidle" })
  await go().catch(go)
  await p.locator(".maintenance-navigation-bar").waitFor({ timeout: 20000 })
  await p.getByRole("button", { name: /Tipos de mantención/ }).first().click()
  await p.locator(".maintenance-types-catalog").waitFor()
  await p.waitForTimeout(500)
  const m = await p.evaluate((sinTilde) => {
    const cat = document.querySelector(".maintenance-types-catalog")
    const caja = cat.closest("dialog, .maintenance-action-modal, [role=dialog]") || cat.parentElement
    const cr = caja.getBoundingClientRect()
    const limite = Math.min(cr.right, innerWidth)
    const fuera = [...cat.querySelectorAll("*")].filter((e) => {
      if (e.closest(".maintenance-types-table")) return false
      const r = e.getBoundingClientRect()
      return r.width > 0 && r.right > limite + 1
    }).map((e) => (e.className?.toString?.() || e.tagName).slice(0, 40))
    const tabla = cat.querySelector(".maintenance-types-table").getBoundingClientRect()
    const alto = (s) => Math.round(cat.querySelector(s)?.getBoundingClientRect().height || 0)
    const altos = [alto(".maintenance-types-search"), alto(".maintenance-types-select-filter"), alto(".maintenance-type-new-button")]
    const pie = cat.querySelector(".maintenance-types-pagination")
    const navR = pie.querySelector("nav").getBoundingClientRect()
    const selR = pie.querySelector("select").getBoundingClientRect()
    const pieR = pie.getBoundingClientRect()
    const textos = [cat.innerText, ...[...cat.querySelectorAll("[title],[aria-label],input[placeholder]")].map((e) => `${e.title || ""} ${e.getAttribute("aria-label") || ""} ${e.placeholder || ""}`),
      document.querySelector(".maintenance-types-modal-header, .maintenance-modal-header")?.innerText || ""]
      // los nombres de los tipos son datos: se sacan
      .map((t) => t.replace(/Revision tecnica|Cambio de aceite y filtros|Servicio de motor/g, ""))
    const malos = textos.join(" ").match(new RegExp(sinTilde, "g")) || []
    return { fuera: [...new Set(fuera)].slice(0, 5), tablaDentro: tabla.right <= limite + 1, altos, misma: navR.top < selR.bottom && selR.top < navR.bottom,
      derecha: Math.abs(selR.right - pieR.right) < 2 && selR.left - navR.right >= 0 && selR.left - navR.right < 40, malos: [...new Set(malos)] }
  }, SIN_TILDE.source)
  const altosIguales = Math.max(...m.altos) - Math.min(...m.altos) <= 1
  console.log(`  ${nombre.padEnd(9)} fuera ${m.fuera.length} · tabla en su caja ${m.tablaDentro} · altos ${m.altos.join("/")} · paginación a la derecha ${m.derecha || !m.misma} · sin tilde ${m.malos.join(",") || "ninguno"}`)
  if (m.fuera.length || !m.tablaDentro) fallas.push(`${nombre}: se sale del modal ${m.fuera.join(" | ")}`)
  if (!altosIguales) fallas.push(`${nombre}: alturas ${m.altos.join("/")}`)
  if (m.misma && !m.derecha) fallas.push(`${nombre}: la paginación no está a la derecha junto al selector`)
  if (m.malos.length) fallas.push(`${nombre}: textos sin tilde ${m.malos.join(", ")}`)
  // «Crear copia para mi empresa» dice que hace, y la nota se lee entera.
  for (const fila of ["Cambio de aceite y filtros", "Servicio de motor"]) {
    await p.locator(".maintenance-types-row", { hasText: fila }).first().locator(".maintenance-type-menu-trigger").click()
    await p.waitForTimeout(250)
    const nota = p.locator("[data-prueba='nota-copiar-tipo']").filter({ visible: true }).first()
    const m = (await nota.count()) ? await nota.evaluate((e) => {
      const r = e.getBoundingClientRect()
      let c = e.parentElement, recorte = { top: 0, bottom: innerHeight, left: 0, right: innerWidth }
      for (; c; c = c.parentElement) {
        const st = getComputedStyle(c)
        if (/(hidden|auto|scroll|clip)/.test(st.overflow + st.overflowX + st.overflowY)) {
          const cr = c.getBoundingClientRect()
          recorte = { top: Math.max(recorte.top, cr.top), bottom: Math.min(recorte.bottom, cr.bottom), left: Math.max(recorte.left, cr.left), right: Math.min(recorte.right, cr.right) }
        }
      }
      return { entera: r.top >= recorte.top - 1 && r.bottom <= recorte.bottom + 1 && r.left >= recorte.left - 1 && r.right <= recorte.right + 1, texto: e.innerText }
    }) : null
    if (!m || !m.entera || !/Editable en tu empresa/.test(m.texto)) fallas.push(`${nombre}: la nota de «Crear copia» de «${fila}» ${m ? "queda cortada" : "no está"}`)
    await p.locator(".maintenance-types-row", { hasText: fila }).first().locator(".maintenance-type-menu-trigger").click()
    await p.waitForTimeout(150)
  }
  await p.screenshot({ path: `/salida/tipos-${nombre}.png` })
  if (errores.length) fallas.push(`${nombre}: ${errores.join(" | ")}`)
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK mantenciones_tipos_modal")
