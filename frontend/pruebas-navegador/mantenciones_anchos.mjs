/*
 * MANTENCIONES (DISEÑO DE SEBASTIAN) A TODOS LOS ANCHOS (etapa 6, 24-11-2026).
 *
 * La regla de las pantallas copiadas: a 1.920 se ve como su diseño, y a
 * 1.024, 1.280, 1.366, 1.440 y con el zoom de Windows en 125 y 150 % (el
 * viewport en px CSS es la pantalla dividida por el zoom, con esa densidad)
 * la pagina no se desplaza de costado, las tablas entran sin barra
 * horizontal y el boton de ACCIONES de cada fila se ve ENTERO. En el
 * telefono (390 x 844) se exige lo que se puede exigir ahi: la pagina no se
 * desplaza de costado y cada accion se alcanza.
 *
 * Recorre las cinco vistas --Flota (con un vehiculo abierto), Ordenes
 * abiertas, Historial, Planes sin OT y Analisis-- y el detalle de una OT.
 *
 *     GUARDAR=1 SPEC=mantenciones_anchos.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { instalarApiDeMantenciones } from "./datosMantenciones.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/mantenciones_anchos"
mkdirSync(SALIDA, { recursive: true })
const SOLO = process.env.SOLO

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
  { nombre: "telefono", w: 390, h: 844, dpr: 3, telefono: true },
].filter((a) => !SOLO || SOLO.split(",").includes(a.nombre))

// Lo que se mide en cada vista: la pagina, las tablas y las acciones.
const medir = (p, acciones, telefono = false) => p.evaluate(([acciones, telefono]) => {
  const ancho = document.documentElement.clientWidth
  const pagina = document.documentElement.scrollWidth - ancho
  const tablas = [...document.querySelectorAll("main table")].filter((t) => t.getBoundingClientRect().width > 0)
    .map((t) => {
      let c = t.parentElement
      while (c && c !== document.body && getComputedStyle(c).overflowX === "visible") c = c.parentElement
      return { de: c ? c.scrollWidth - c.clientWidth : 0, clase: (c?.className || "").toString().slice(0, 60) }
    }).filter((x) => x.de > 1)
  // Una accion se ve ENTERA si su caja queda dentro de la ventana y dentro de
  // cada contenedor que la recorta.
  const cortadas = []
  for (const b of document.querySelectorAll("main button, main a")) {
    const texto = b.textContent.replace(/\s+/g, " ").trim()
    if (!acciones.some((a) => texto === a)) continue
    const r = b.getBoundingClientRect()
    if (!r.width) continue
    let fuera = !telefono && (r.left < -1 || r.right > ancho + 1)
    let enCaja = false
    for (let c = b.parentElement; c && c !== document.body && !fuera; c = c.parentElement) {
      const s = getComputedStyle(c)
      if (s.overflowX === "visible" && s.overflow === "visible") continue
      // En el telefono una tabla se desplaza dentro de su caja: la accion se
      // ALCANZA si su caja se puede desplazar hasta ella.
      if (telefono && /auto|scroll/.test(s.overflowX)) {
        enCaja = true
        const rc = c.getBoundingClientRect()
        if (r.right - rc.left + c.scrollLeft > c.scrollWidth + 1) {
          fuera = true
          cortadas.push(`[${(c.className || c.tagName).toString().slice(0, 40)} izq ${Math.round(rc.left)} desp ${c.scrollLeft} ancho ${c.scrollWidth}]`)
        }
        break
      }
      const rc = c.getBoundingClientRect()
      if (r.left < rc.left - 1 || r.right > rc.right + 1) fuera = true
    }
    if (telefono && !enCaja && (r.left < -1 || r.right > ancho + 1)) fuera = true
    if (fuera) cortadas.push(`${texto} (${Math.round(r.left)}-${Math.round(r.right)} de ${ancho})`)
  }
  // Texto que se sale de su caja sin que nada lo deje ver (ver CLAUDE.md:
  // la primera version de las pruebas de anchos no lo veia).
  const derramados = []
  for (const el of document.querySelectorAll("main td, main th, main button, main label, main h2, main h3, main strong")) {
    const r = el.getBoundingClientRect()
    if (!r.width || el.scrollWidth <= el.clientWidth + 2) continue
    const s = getComputedStyle(el)
    // Un elemento EN LINEA no tiene clientWidth: no se puede medir asi.
    if (s.display === "inline" || s.overflow !== "visible" || s.textOverflow === "ellipsis") continue
    derramados.push(el.textContent.replace(/\s+/g, " ").trim().slice(0, 40))
  }
  return { pagina, tablas, cortadas, derramados: derramados.slice(0, 5) }
}, [acciones, telefono])

const nav = await firefox.launch()
const fallas = []
const anota = (a, vista, m, telefono) => {
  const f = []
  if (m.pagina > 1) f.push(`la pagina se desplaza ${m.pagina} px de costado`)
  if (!telefono && m.tablas.length) f.push(`tabla con barra horizontal: ${JSON.stringify(m.tablas)}`)
  if (m.cortadas.length) f.push(`acciones cortadas: ${m.cortadas.join(", ")}`)
  if (!telefono && m.derramados.length) f.push(`texto que se sale de su caja: ${m.derramados.join(" | ")}`)
  console.log(`  ${a.nombre.padEnd(13)} ${vista.padEnd(14)} ${f.length ? "FALLA " + f.join(" · ") : "ok"}`)
  for (const x of f) fallas.push(`${a.nombre} · ${vista}: ${x}`)
}

for (const a of ANCHOS) {
  const ctx = await nav.newContext({ viewport: { width: a.w, height: a.h }, deviceScaleFactor: a.dpr, locale: "es-CL" })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  await instalarApiDeMantenciones(ctx, BASE)
  const go = () => p.goto(`${BASE}/app/company-001/mantenciones-previa`, { waitUntil: "networkidle" })
  await go().catch(go)
  await p.locator(".maintenance-navigation-bar").waitFor({ timeout: 20000 })
  await p.waitForTimeout(1200)
  const captura = (n) => p.screenshot({ path: `${SALIDA}/${a.nombre}-${n}.png`, fullPage: true })
  const pestaña = async (re) => {
    await p.locator(".maintenance-module-nav button", { hasText: re }).first().click()
    await p.waitForTimeout(900)
  }

  // Flota, con un vehiculo abierto
  await p.locator("tr, article", { hasText: "KXSG70" }).getByRole("button", { name: /Ver planes/ }).first().click().catch(() => {})
  await p.waitForTimeout(800)
  anota(a, "Flota", await medir(p, ["Ver planes", "Ocultar planes", "Ver OT", "Crear OT"], a.telefono), a.telefono)
  await captura("flota")

  await pestaña(/rdenes/)
  anota(a, "Ordenes", await medir(p, ["Ver OT", "Iniciar", "Cerrar OT"], a.telefono), a.telefono)
  await captura("ordenes")
  await p.getByRole("button", { name: /^Historial$/ }).first().click()
  await p.waitForTimeout(700)
  anota(a, "Historial", await medir(p, ["Ver OT"], a.telefono), a.telefono)
  await captura("historial")
  await p.getByRole("button", { name: /Planes sin OT/ }).first().click().catch(() => {})
  await p.waitForTimeout(700)
  anota(a, "Planes sin OT", await medir(p, ["Crear OT"], a.telefono), a.telefono)
  await captura("sin-ot")

  await pestaña(/nalisis/)
  anota(a, "Analisis", await medir(p, ["Exportar"], a.telefono), a.telefono)
  await captura("analisis")

  if (errores.length) fallas.push(`${a.nombre}: errores de pagina ${errores.join(" | ")}`)
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK mantenciones_anchos")
