/*
 * LA CABECERA EN UNA FILA EN PANTALLAS CHICAS Y CON ZOOM (17-11-2026).
 *
 * Entre 640 y 1.279 px la cabecera se partia en dos o tres filas: el
 * buscador bajaba a la segunda y «Vista principal» a la tercera. Con 1366
 * al 150 % (911 x 512) se comia la mitad de la pantalla. Mide:
 *
 *   que la cabecera sea UNA fila (alto) a 1024, 1366, 1366 al 125 y al 150 %
 *   que no se desborde de costado
 *   que diga el modulo
 *   que el buscador plegado se abra con su icono, reciba el foco y se
 *     cierre con Esc
 *   y que a 1920 nada cambie (buscador a la vista, nombre del usuario)
 *
 *     GUARDAR=1 SPEC=cabecera_compacta.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { SIN_REPORTE, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/cabecera_compacta"
mkdirSync(SALIDA, { recursive: true })
const MEDIR = Boolean(process.env.SOLO)

const ANCHOS = [
  { nombre: "1920", w: 1920, h: 1080, dpr: 1 },
  { nombre: "1366", w: 1366, h: 768, dpr: 1 },
  { nombre: "1280", w: 1280, h: 800, dpr: 1 },
  { nombre: "1024", w: 1024, h: 768, dpr: 1 },
  { nombre: "1366-zoom125", w: 1093, h: 614, dpr: 1.25 },
  { nombre: "1366-zoom150", w: 911, h: 512, dpr: 1.5 },
  { nombre: "768", w: 768, h: 1024, dpr: 1 },
  // 1.024-1.279 de ancho y poca altura: la mitad de `compacta` que Tailwind
  // descartaba hasta que la variante paso a dos bloques.
  { nombre: "1180x480", w: 1180, h: 480, dpr: 1 },
]
const PANTALLAS = [
  { nombre: "flota", ruta: "/app/company-001/activos", modulo: "Flota" },
  { nombre: "sin-reporte", ruta: "/app/company-001/offline", modulo: "Sin reporte" },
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
  for (const pantalla of PANTALLAS) {
    const ir = () => p.goto(`${BASE}${pantalla.ruta}`, { waitUntil: "networkidle" })
    await ir().catch(ir)
    await p.locator("header").first().waitFor()
    await p.waitForTimeout(900)
    const m = await p.evaluate(() => {
      const h = document.querySelector("header")
      const caja = h.getBoundingClientRect()
      const buscador = h.querySelector('[data-prueba="buscador-cabecera"] input[type="search"]')
      const visible = (el) => el && el.getClientRects().length && getComputedStyle(el).visibility !== "hidden"
      return {
        alto: Math.round(caja.height),
        desborde: h.scrollWidth - h.clientWidth,
        pagina: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        buscadorVisible: Boolean(visible(buscador)),
        texto: h.innerText,
      }
    })
    const nombre = `${a.nombre}-${pantalla.nombre}`
    await p.screenshot({ path: `${SALIDA}/${nombre}.png`, clip: { x: 0, y: 0, width: a.w, height: Math.min(a.h, 320) } })
    console.log(nombre, JSON.stringify({ ...m, texto: undefined }))
    const falla = (t) => fallas.push(`${nombre}: ${t}`)
    if (m.alto > 80) falla(`la cabecera mide ${m.alto} px: no es una fila`)
    if (m.desborde > 0 || m.pagina > 0) falla(`se desborda ${m.desborde}/${m.pagina} px`)
    if (!m.texto.includes(pantalla.modulo)) falla(`no dice «${pantalla.modulo}»`)
    if (a.w >= 1024 && !m.buscadorVisible) falla("el buscador deberia estar a la vista")
    if (a.w < 1024) {
      if (m.buscadorVisible) falla("el buscador deberia estar plegado")
      const icono = p.getByRole("button", { name: "Buscar", exact: true })
      if (!(await icono.isVisible().catch(() => false))) falla("no hay icono de buscar")
      else {
        await icono.click()
        const campo = p.locator('[data-prueba="buscador-cabecera"] input[type="search"]')
        await campo.waitFor({ state: "visible", timeout: 3000 })
        const foco = await campo.evaluate((el) => el === document.activeElement)
        if (!foco) falla("al abrir, el buscador no recibe el foco")
        await p.waitForTimeout(400)
        // Los resultados no pueden quedar debajo del menu lateral.
        const tapado = await p.evaluate(() => {
          const d = [...document.querySelectorAll('[data-prueba="buscador-cabecera"] div')].find((e) =>
            e.className.includes("top-[46px]"),
          )
          if (!d) return "sin desplegable"
          const r = d.getBoundingClientRect()
          for (const [x, y] of [[r.left + 8, r.top + 60], [r.right - 8, r.top + 60]]) {
            const el = document.elementFromPoint(x, y)
            if (!d.contains(el)) return `en ${Math.round(x)},${Math.round(y)} esta ${el?.tagName}.${String(el?.className).slice(0, 40)}`
          }
          return ""
        })
        if (tapado) falla(`los resultados quedan tapados: ${tapado}`)
        await p.screenshot({ path: `${SALIDA}/${nombre}-buscador.png`, clip: { x: 0, y: 0, width: a.w, height: Math.min(a.h, 320) } })
        await p.keyboard.press("Escape")
        await p.waitForTimeout(300)
        if (await campo.isVisible()) falla("Esc no cierra el buscador")
      }
    }
    if (a.nombre === "1920" && !/Prueba Firefox/.test(m.texto)) falla("a 1920 se perdio el nombre del usuario")
  }
  if (errores.length) fallas.push(`${a.nombre}: ${errores.join(" | ")}`)
  await ctx.close()
}
await nav.close()
if (MEDIR) console.log(fallas.join("\n"))
else assert.deepEqual(fallas, [], fallas.join("\n"))
console.log("OK cabecera_compacta")
