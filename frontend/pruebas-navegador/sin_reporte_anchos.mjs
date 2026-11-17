/*
 * SIN REPORTE (DISEÑO DE SEBASTIAN) A LOS ANCHOS DE UN NOTEBOOK (17-11-2026).
 *
 * La vista previa quedo aprobada en lo visual y fallaba en pantallas mas
 * chicas: la tabla no entraba y la columna Acciones quedaba cortada. Esta
 * prueba mide, a cada ancho y con el zoom de Windows emulado (el viewport
 * en px CSS es el de la pantalla dividido por el zoom, con esa densidad):
 *
 *   que la pagina no se desplace de costado
 *   que «Revisar equipo» se vea ENTERO en cada fila, sin desplazar nada
 *   que la tabla entre sin barra horizontal
 *   que la cabecera diga «Sin reporte»
 *   que los filtros plegados se abran con «Filtros» y se cierren con Esc
 *   y a 1920 que nada cambie: los filtros al lado y las seis columnas
 *
 *     GUARDAR=1 SPEC=sin_reporte_anchos.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { SIN_REPORTE, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/sin_reporte_anchos"
mkdirSync(SALIDA, { recursive: true })
const MEDIR = Boolean(process.env.SOLO)

const ANCHOS = [
  { nombre: "1920", w: 1920, h: 1080, dpr: 1 },
  { nombre: "1440", w: 1440, h: 900, dpr: 1 },
  { nombre: "1366", w: 1366, h: 768, dpr: 1 },
  { nombre: "1280", w: 1280, h: 800, dpr: 1 },
  { nombre: "1024", w: 1024, h: 768, dpr: 1 },
  { nombre: "1920-zoom125", w: 1536, h: 864, dpr: 1.25 },
  { nombre: "1366-zoom125", w: 1093, h: 614, dpr: 1.25 },
  { nombre: "1920-zoom150", w: 1280, h: 720, dpr: 1.5 },
  { nombre: "1366-zoom150", w: 911, h: 512, dpr: 1.5 },
]

const nav = await firefox.launch()
const fallas = []
for (const a of ANCHOS) {
  const ctx = await nav.newContext({ viewport: { width: a.w, height: a.h }, deviceScaleFactor: a.dpr })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const url = r.request().url()
    const body = /\/api\/offline/.test(url) ? SIN_REPORTE(url) : para(url, r.request().postData())
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) })
  })
  const ir = () => p.goto(`${BASE}/app/company-001/sin-reportar-previa`, { waitUntil: "networkidle" })
  await ir().catch(ir)
  await p.locator(".equipment-table-body article").first().waitFor({ timeout: 15000 })
  await p.waitForTimeout(500)

  const medir = () =>
    p.evaluate(() => {
      const caja = document.querySelector(".equipment-table-scroll").getBoundingClientRect()
      const scroll = document.querySelector(".equipment-table-scroll")
      const botones = [...document.querySelectorAll(".equipment-table-body .row-action-button")]
      const cortados = botones.filter((b) => {
        const r = b.getBoundingClientRect()
        return r.left < caja.left - 0.5 || r.right > caja.right + 0.5 || b.scrollWidth > b.clientWidth + 1
      }).length
      const filtros = document.querySelector(".unreported-filters")
      return {
        pagina: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        tablaSobra: scroll.scrollWidth - scroll.clientWidth,
        botones: botones.length,
        cortados,
        filtrosVisibles: filtros ? getComputedStyle(filtros).display !== "none" : false,
        columnas: document.querySelectorAll(".equipment-table-body article:first-child > div").length,
        cabecera: document.querySelector("header")?.innerText || "",
      }
    })
  const ahora = await medir()
  await p.screenshot({ path: `${SALIDA}/${a.nombre}.png` })
  // Plegados, los filtros se abren con «Filtros» encima de la tabla y se
  // cierran con Esc. Desplegados, el boton no existe.
  const boton = p.getByRole("button", { name: "Filtros", exact: true })
  if (!ahora.filtrosVisibles) {
    await boton.click()
    await p.locator("#unreported-filters").waitFor({ state: "visible", timeout: 3000 })
    await p.screenshot({ path: `${SALIDA}/${a.nombre}-filtros.png` })
    await p.keyboard.press("Escape")
    await p.locator("#unreported-filters").waitFor({ state: "hidden", timeout: 3000 })
  } else if (await boton.isVisible()) fallas.push(`${a.nombre}: «Filtros» visible con el panel al lado`)
  await p.getByRole("button", { name: /Historial de desconexiones/ }).click()
  await p.waitForTimeout(500)
  const historial = await medir()
  await p.screenshot({ path: `${SALIDA}/${a.nombre}-historial.png` })
  console.log(a.nombre, JSON.stringify({ ...ahora, cabecera: undefined }), "historial", JSON.stringify({ ...historial, cabecera: undefined }))

  const falla = (m) => fallas.push(`${a.nombre}: ${m}`)
  for (const [solapa, m] of [["ahora", ahora], ["historial", historial]]) {
    if (m.pagina > 0) falla(`${solapa}: la pagina se desplaza ${m.pagina} px de costado`)
    if (m.cortados) falla(`${solapa}: ${m.cortados} de ${m.botones} botones de Acciones cortados`)
    if (m.tablaSobra > 0) falla(`${solapa}: la tabla pide ${m.tablaSobra} px de barra horizontal`)
  }
  if (!/Sin reporte/.test(ahora.cabecera)) falla("la cabecera no dice «Sin reporte»")
  if (a.nombre === "1920" && (!ahora.filtrosVisibles || ahora.columnas !== 6))
    falla("a 1920 la pantalla cambio: filtros al lado y seis columnas")
  if (errores.length) falla(errores.join(" | "))
  await ctx.close()
}
await nav.close()
if (!MEDIR) assert.deepEqual(fallas, [], fallas.join("\n"))
else console.log(fallas.join("\n"))
console.log("OK sin_reporte_anchos")
