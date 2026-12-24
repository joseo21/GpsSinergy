/*
 * ELEGIR UN ACTIVO DEJA SU FILA A LA VISTA (tanda 8, 23-12-2026), con 120
 * activos para que haya que desplazar:
 *
 *   - «Ver en Flota» desde Etiquetas (`?activoId=`): la fila del activo,
 *     aunque este en la tercera pagina, queda dentro de la caja de la tabla
 *   - tocar el vehiculo en el MAPA: lo mismo
 *
 * En los cinco tamaños. En el telefono la tabla esta arriba del mapa: se
 * exige la fila dentro de su caja, que es lo que se ve al subir.
 *
 *     SPEC=flota_seleccion.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida"
const MUCHOS = Array.from({ length: 120 }, (_, k) => {
  const i = k + 1
  return {
    id: `asset-${i}`, dbId: String(i), imei: `8651240720${String(i).padStart(5, "0")}`, nombre: `Camión ${i}`,
    name: `Camión ${i}`, patente: `SEL${String(i).padStart(3, "0")}`, plate: `SEL${String(i).padStart(3, "0")}`,
    companyId: "company-001", tenantId: 1, assetType: "truck", tipo: "truck",
    modelo: "teltonika-fmc130", activo: true, estado: "detenido",
    lat: -33.2 - Math.floor(k / 12) * 0.08, lng: -71.2 + (k % 12) * 0.08,
    metadata: {}, tags: [], assetTagIds: [],
  }
})
const ANCHOS_TODOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1152, 720, 1.25], ["zoom150", 960, 600, 1.5], ["telefono", 390, 844, 3]]
const ANCHOS = ANCHOS_TODOS.filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const nav = await firefox.launch()
const fallas = []
const ok = (c, t) => { console.log(`   ${c ? "ok   " : "FALLA"} ${t}`); if (!c) fallas.push(t) }

const filaALaVista = (p, id) => p.evaluate((id) => {
  const tr = document.querySelector(`tr[data-activo-id="${id}"]`)
  if (!tr) return { existe: false }
  const r = tr.getBoundingClientRect()
  let c = tr.parentElement
  while (c && !/(auto|scroll)/.test(getComputedStyle(c).overflowY)) c = c.parentElement
  const cr = c ? c.getBoundingClientRect() : { top: 0, bottom: innerHeight }
  const cabecera = tr.closest("table")?.querySelector("thead")?.getBoundingClientRect().height || 0
  return { existe: true, dentro: r.top >= cr.top + cabecera - 2 && r.bottom <= cr.bottom + 2, elegida: /fff7ed/.test(tr.className) }
}, id)

for (const [ancho, w, h, dpr] of ANCHOS) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const url = r.request().url()
    const lista = /\/api\/(devices|activos|assets)(\?|$)/.test(new URL(url).pathname + (url.includes("?") ? "?" : ""))
    const cuerpo = lista && !/\/terminal|\/variables/.test(url) ? MUCHOS : para(url, r.request().postData())
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(cuerpo) })
  })

  // 1 · «Ver en Flota» (?activoId=), un activo de la tercera pagina
  await p.goto(`${BASE}/app/company-001/activos?activoId=asset-110`, { waitUntil: "networkidle" })
  await p.waitForTimeout(3000)
  let m = await filaALaVista(p, "asset-110")
  if (!m.existe) m = await filaALaVista(p, "110")
  ok(m.existe && m.dentro && m.elegida, `${ancho}: «Ver en Flota» deja la fila 110 elegida y a la vista (${JSON.stringify(m)})`)

  // 2 · tocar un vehiculo en el mapa, desde Flota recien abierta (sin nada
  // elegido: tocar el ya elegido lo suelta)
  await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" })
  await p.waitForTimeout(3000)
  const marcadores = p.locator(".leaflet-marker-icon:not(:has([data-prueba=marca-alerta-vehiculo])):not(:has(.sinergy-marker-cluster))").filter({ visible: true })
  // Con el mapa chico abren agrupados: se toca un grupo para acercar.
  for (let i = 0; i < 5 && !(await marcadores.count()); i += 1) {
    await p.locator(".sinergy-marker-cluster").filter({ visible: true }).first().click().catch(() => {})
    await p.waitForTimeout(1200)
  }
  const n = await marcadores.count()
  let id = ""
  if (n) {
    await marcadores.nth(Math.floor(n / 2)).click().catch((e) => console.log("   clic:", String(e.message).split("\n")[0]))
    await p.waitForTimeout(1500)
    id = await p.evaluate(() => document.querySelector("tr.bg-\\[\\#fff7ed\\]")?.getAttribute("data-activo-id") || "")
  }
  const m2 = id ? await filaALaVista(p, id) : { existe: false }
  ok(n > 0 && id && m2.dentro, `${ancho}: tocar un vehículo en el mapa deja su fila (${id || "ninguna"}) a la vista (${n} marcadores, ${JSON.stringify(m2)})`)
  await p.screenshot({ path: `${SALIDA}/seleccion-${ancho}.png` })
  ok(!errores.length, `${ancho}: sin errores de página ${errores.join(" | ")}`)
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK flota_seleccion")
