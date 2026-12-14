/*
 * IMPORTAR GEOCERCAS QUE YA EXISTEN (14-12-2026).
 *
 *   con iguales   antes de guardar: «N geocercas ya existen» con Omitir elegido;
 *                 Importar manda `duplicados: "omitir"` y el mensaje dice cuantas
 *                 se omitieron; elegir Reemplazar manda "reemplazar"
 *   cancelar      no guarda nada
 *   sin iguales   importa directo, sin preguntar
 *   a mano        un nombre que ya existe se avisa debajo del campo
 *
 * A 1.440, 1.024, zoom 125/150 % y telefono.
 *
 *     SPEC=geocercas_importar.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]].filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const nav = await firefox.launch()
const fallas = []

const anillo = (lat, lng) => [[lng, lat], [lng + 0.01, lat], [lng + 0.01, lat - 0.01], [lng, lat - 0.01], [lng, lat]]
const EXISTENTES = [
  { id: "geofence-68", dbId: 68, type: "polygon", name: "Oficina Sinergy", color: "#ff6600", companyId: "company-001", groupIds: [], assetIds: [], coordinates: anillo(-33.40, -70.60).slice(0, 4).map(([lng, lat]) => ({ lat, lng })) },
  { id: "geofence-69", dbId: 69, type: "polygon", name: "Bodega Norte", color: "#ff6600", companyId: "company-001", groupIds: [], assetIds: [], coordinates: anillo(-33.42, -70.62).slice(0, 4).map(([lng, lat]) => ({ lat, lng })) },
]
const geojson = (nombres) => JSON.stringify({ type: "FeatureCollection", features: nombres.map(([n, lat, lng]) => ({ type: "Feature", properties: { name: n }, geometry: { type: "Polygon", coordinates: [anillo(lat, lng)] } })) })
const ARCHIVO_CON_IGUALES = geojson([["Oficina Sinergy", -33.40, -70.60], ["Bodega Norte", -33.42, -70.62], ["Bodega Sur", -33.50, -70.65]])
const ARCHIVO_NUEVO = geojson([["Patio 1", -33.60, -70.70], ["Patio 2", -33.62, -70.72]])

for (const [ancho, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${ancho}: ${t}`)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, timezoneId: "America/Santiago", hasTouch: ancho === "telefono" })
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  const pedidos = []
  await ctx.route("**/api/**", async (r) => {
    const url = r.request().url()
    const metodo = r.request().method()
    const json = (v, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(v) })
    if (/\/api\/geofences(\?|$)/.test(url) && metodo === "GET") return json(EXISTENTES)
    if (/\/api\/geofences\/import\/revisar/.test(url)) {
      const c = JSON.parse(r.request().postData())
      pedidos.push({ que: "revisar", n: c.geofences.length })
      const nombres = new Set(EXISTENTES.map((g) => g.name.toLowerCase()))
      return json({ total: c.geofences.length, validas: c.geofences.length, errores: [],
        duplicadas: c.geofences.map((g, i) => ({ g, i })).filter(({ g }) => nombres.has(g.name.toLowerCase()))
          .map(({ g, i }) => ({ indice: i, name: g.name, existenteId: EXISTENTES.find((e) => e.name.toLowerCase() === g.name.toLowerCase()).id, existenteNombre: g.name, donde: "empresa" })) })
    }
    if (/\/api\/geofences\/import(\?|$)/.test(url)) {
      const c = JSON.parse(r.request().postData())
      pedidos.push({ que: "importar", duplicados: c.duplicados, n: c.geofences.length })
      const nombres = new Set(EXISTENTES.map((g) => g.name.toLowerCase()))
      const nuevas = c.geofences.filter((g) => !nombres.has(g.name.toLowerCase()))
      const iguales = c.geofences.length - nuevas.length
      const creadas = c.duplicados === "crear" ? c.geofences : nuevas
      return json({ creadas: creadas.length, omitidas: c.duplicados === "omitir" ? iguales : 0, reemplazadas: c.duplicados === "reemplazar" ? iguales : 0, errores: [],
        geofences: creadas.map((g, i) => ({ ...g, id: `geofence-${900 + i}`, dbId: 900 + i, groupIds: [], assetIds: [] })) })
    }
    return json(para(url, r.request().postData()))
  })
  await ctx.routeWebSocket(/\/ws\/live/, () => {})
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" }).catch(() => {})
  await p.waitForTimeout(1800)
  await p.locator('[data-prueba="solapa-geocercas"]').click()
  await p.waitForTimeout(600)
  // Como una persona: el cuadro «Importar / exportar» abierto en «Importar».
  const abrirArchivos = async () => {
    if (!(await p.getByText("CSV, XML, KML, KMZ o GeoJSON.").isVisible().catch(() => false))) {
      if (!(await p.getByRole("button", { name: /^Importar$/ }).first().isVisible().catch(() => false))) {
        await p.getByRole("button", { name: /Importar \/ exportar/ }).first().click()
        await p.waitForTimeout(400)
      }
      await p.getByRole("button", { name: /^Importar$/ }).first().click()
      await p.waitForTimeout(300)
    }
  }
  const subir = async (nombre, contenido) => {
    await abrirArchivos()
    await p.locator("input[type=file][accept*='.geojson']").first().setInputFiles({ name: nombre, mimeType: "application/geo+json", buffer: Buffer.from(contenido) })
    await p.waitForTimeout(1200)
  }
  const mensaje = async () => (await p.locator("p", { hasText: /Cargadas?|cancelada|Elige qué hacer/ }).last().textContent().catch(() => "")).trim()

  // ── con iguales: Omitir por defecto ──
  await subir("bodegas.geojson", ARCHIVO_CON_IGUALES)
  const bloque = p.locator('[data-prueba="importacion-duplicadas"]')
  const visible = await bloque.isVisible().catch(() => false)
  const texto = visible ? (await bloque.innerText()).replace(/\s+/g, " ") : ""
  const omitirElegido = await p.locator('[data-prueba="duplicadas-omitir"]').getAttribute("aria-checked").catch(() => null)
  const antesDeConfirmar = pedidos.filter((x) => x.que === "importar").length
  console.log(`  ${ancho.padEnd(8)} con iguales: «${texto.slice(0, 110)}» · Omitir elegido ${omitirElegido} · importo antes de confirmar ${antesDeConfirmar}`)
  if (!visible || !/2 geocercas ya existen/.test(texto) || omitirElegido !== "true" || antesDeConfirmar) falla(`con iguales: visible ${visible}, «${texto.slice(0, 80)}», omitir ${omitirElegido}, importo antes ${antesDeConfirmar}`)
  const caja = await bloque.boundingBox().catch(() => null)
  if (caja && caja.x + caja.width > w + 1) falla(`el bloque se sale de la pantalla (${Math.round(caja.x + caja.width)} > ${w})`)
  await p.locator('[data-prueba="importacion-confirmar"]').click()
  await p.waitForTimeout(1200)
  let ultimo = pedidos.at(-1)
  let m = await mensaje()
  console.log(`  ${ancho.padEnd(8)}   Importar: duplicados «${ultimo?.duplicados}» · «${m}»`)
  if (ultimo?.que !== "importar" || ultimo.duplicados !== "omitir" || !/Cargada 1 geocerca · 2 omitidas/.test(m)) falla(`omitir: ${JSON.stringify(ultimo)}, «${m}»`)

  // ── Reemplazar ──
  await subir("bodegas.geojson", ARCHIVO_CON_IGUALES)
  await p.locator('[data-prueba="duplicadas-reemplazar"]').click()
  await p.locator('[data-prueba="importacion-confirmar"]').click()
  await p.waitForTimeout(1200)
  ultimo = pedidos.at(-1); m = await mensaje()
  console.log(`  ${ancho.padEnd(8)}   Reemplazar: duplicados «${ultimo?.duplicados}» · «${m}»`)
  if (ultimo?.duplicados !== "reemplazar" || !/2 reemplazadas/.test(m)) falla(`reemplazar: ${JSON.stringify(ultimo)}, «${m}»`)

  // ── Cancelar ──
  const n0 = pedidos.filter((x) => x.que === "importar").length
  await subir("bodegas.geojson", ARCHIVO_CON_IGUALES)
  await p.locator('[data-prueba="importacion-cancelar"]').click()
  await p.waitForTimeout(600)
  m = await mensaje()
  const n1 = pedidos.filter((x) => x.que === "importar").length
  console.log(`  ${ancho.padEnd(8)}   Cancelar: importaciones ${n0} -> ${n1} · «${m}»`)
  if (n1 !== n0 || !/cancelada/.test(m)) falla(`cancelar: ${n0} -> ${n1}, «${m}»`)

  // ── sin iguales: directo ──
  await subir("patios.geojson", ARCHIVO_NUEVO)
  await p.waitForTimeout(600)
  ultimo = pedidos.at(-1); m = await mensaje()
  const pregunto = await bloque.isVisible().catch(() => false)
  console.log(`  ${ancho.padEnd(8)} sin iguales: pregunto ${pregunto} · importo ${ultimo?.que === "importar"} · «${m}»`)
  if (pregunto || ultimo?.que !== "importar" || !/Cargadas 2/.test(m)) falla(`sin iguales: pregunto ${pregunto}, ${JSON.stringify(ultimo)}, «${m}»`)

  // ── a mano: nombre repetido ──
  for (const b of await p.locator("button[aria-label='Cerrar']").all()) if (await b.isVisible().catch(() => false)) await b.click().catch(() => {})
  await p.waitForTimeout(300)
  await p.locator('[data-prueba="solapa-activos"]').click().catch(() => {})
  await p.waitForTimeout(400)
  await p.locator("button[title='Herramientas']").first().click()
  await p.waitForTimeout(200)
  if (!(await p.locator("button[title='Crear geocerca']").first().isVisible().catch(() => false))) await p.locator("button[title='Geocerca']").first().click()
  await p.locator("button[title='Crear geocerca']").first().click()
  await p.locator("button[title='Crear polígono']").first().click()
  await p.waitForTimeout(400)
  const nombre = p.locator('[data-prueba="geocerca-formulario"] input[type=text]').first()
  await nombre.fill("oficina  sinergy")
  await p.waitForTimeout(300)
  const aviso = (await p.locator('[data-prueba="geocerca-nombre-repetido"]').first().textContent().catch(() => "")).trim()
  await nombre.fill("Bodega nueva 2027")
  await p.waitForTimeout(300)
  const sinAviso = await p.locator('[data-prueba="geocerca-nombre-repetido"]').count()
  console.log(`  ${ancho.padEnd(8)} a mano: «${aviso}» · con otro nombre ${sinAviso} avisos`)
  if (!/Ya existe una geocerca llamada «Oficina Sinergy»/.test(aviso) || sinAviso) falla(`a mano: «${aviso}», con otro nombre ${sinAviso}`)
  if (errores.length) falla(errores.join(" | "))
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK geocercas_importar")
