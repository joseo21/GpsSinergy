/*
 * «CÓMO LLEGAR A UNA GEOCERCA» (30-12-2026, pendiente 9ed4cf8d), en los cinco
 * tamaños: se abre tambien desde la TABLA de activos (clic derecho en la fila) y
 * la ruta va al mapa de al lado; el panel marca la «Más cercana», la distancia
 * va en una etiqueta y con mas de 6 geocercas hay un buscador.
 *
 *     SPEC=ruta_tabla.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
  .filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const GEOCERCAS = ["Bodega Norte", "Bodega Sur", "Planta Maipú", "Patio Central", "Taller Quilicura", "Cliente Lampa", "Puerto San Antonio", "Faena Los Andes"]
  .map((name, i) => ({ id: `geofence-${i + 1}`, name, type: "circle", active: true, companyId: "company-001",
    groupName: i < 2 ? "Bodegas" : "", center: { lat: -33.44 + i * 0.05, lng: -70.65 + i * 0.03 }, radius: 300 }))
GEOCERCAS.push({ id: "geofence-9", name: "Ruta 5 Sur", type: "route", active: true, companyId: "company-001", groupName: "Corredores",
  coordinates: [{ lat: -33.5, lng: -70.7 }, { lat: -33.6, lng: -70.72 }], toleranceMeters: 100 })
// OSRM simulado (el proxy /api/rutas): una ruta recta de 12,3 km y 18 min.
const osrm = (u) => {
  const [a, b] = decodeURIComponent(u.pathname.split("/").pop()).split(";").map((x) => x.split(",").map(Number))
  if (u.pathname.includes("/nearest/")) return { code: "Ok", waypoints: [{ location: a, name: "Av. Prueba", distance: 5 }] }
  return { code: "Ok", routes: [{ distance: 12300, duration: 1080, geometry: { type: "LineString", coordinates: [a, b || a] } }],
    waypoints: [{ location: a, name: "Origen" }, { location: b || a, name: "Calle de la Bodega" }] }
}
const nav = await firefox.launch()
const fallas = []
for (const [nombre, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${nombre}: ${t}`)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request(); const u = new URL(q.url())
    const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
    if (u.pathname === "/api/geofences" && q.method() === "GET") return json(GEOCERCAS)
    if (u.pathname.startsWith("/api/rutas/")) return json(osrm(u))
    return json(para(q.url(), q.postData()))
  })
  try {
    const g = () => p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" })
    await g().catch(g)
    await p.waitForTimeout(2500)
    await p.locator("tbody tr[data-activo-id]").first().click({ button: "right" }); await p.waitForTimeout(400)
    const accion = p.getByText("Cómo llegar a una geocerca").filter({ visible: true })
    if (!(await accion.count())) throw new Error("el menú de la fila no ofrece «Cómo llegar»")
    await accion.first().click(); await p.waitForTimeout(1000)
    const panel = p.locator('[data-prueba="ruta-panel"]')
    if (!(await panel.isVisible())) throw new Error("no se abrió el panel en el mapa")
    if ((await p.locator('[data-prueba="ruta-mas-cercana"]').count()) !== 1) falla("no marca una «Más cercana»")
    const buscar = p.locator('[data-prueba="ruta-buscar"]')
    await buscar.fill("maipu"); await p.waitForTimeout(200)
    const filas = await panel.locator("button").filter({ hasText: /Planta|Bodega|Patio|Taller|Cliente|Puerto|Faena/ }).allInnerTexts()
    if (filas.length !== 1 || !/Planta Maipú/.test(filas[0])) falla(`buscar «maipu»: ${filas.join(" | ")}`)
    await buscar.fill(""); await p.waitForTimeout(200)
    // La cuenta, el filtro por tipo y por grupo, y el orden por nombre (e5493fc2).
    const cuentaTxt = await panel.locator('[data-prueba="ruta-cuenta"]').innerText()
    if (cuentaTxt !== "9 geocercas") falla(`cuenta: «${cuentaTxt}»`)
    await panel.locator('[data-prueba="ruta-tipo"]').selectOption("route"); await p.waitForTimeout(150)
    const soloRutas = await panel.locator('[data-prueba="ruta-fila"]').allInnerTexts()
    const cuentaRutas = await panel.locator('[data-prueba="ruta-cuenta"]').innerText()
    if (soloRutas.length !== 1 || !/Ruta 5 Sur/.test(soloRutas[0]) || cuentaRutas !== "1 de 9 geocercas") falla(`tipo ruta: ${soloRutas.join(" | ")} · «${cuentaRutas}»`)
    await panel.locator('[data-prueba="ruta-tipo"]').selectOption(""); await panel.locator('[data-prueba="ruta-grupo"]').selectOption("Bodegas"); await p.waitForTimeout(150)
    const deBodegas = (await panel.locator('[data-prueba="ruta-fila"]').count())
    if (deBodegas !== 2) falla(`grupo Bodegas: ${deBodegas}`)
    await panel.locator('[data-prueba="ruta-grupo"]').selectOption("")
    await panel.locator('[data-prueba="ruta-orden-nombre"]').click(); await p.waitForTimeout(150)
    const nombres = (await panel.locator('[data-prueba="ruta-fila"] .ruta-fila-nombre').allInnerTexts()).map((t) => t.replace(/Más cercana/i, "").trim())
    const ordenados = [...nombres].sort((x, y) => x.localeCompare(y, "es"))
    if (JSON.stringify(nombres) !== JSON.stringify(ordenados)) falla(`orden por nombre: ${nombres.join(", ")}`)
    // Pasar el cursor resalta la geocerca en el mapa (solo con puntero fino).
    let resalte = "n/a"
    if (nombre !== "telefono") {
      await panel.locator('[data-prueba="ruta-fila"]').first().hover(); await p.waitForTimeout(250)
      resalte = await p.locator("path.ruta-resalte").count()
      if (resalte !== 1) falla(`resaltar al pasar el cursor: ${resalte}`)
    }
    // Elegir una: el destino con distancia por camino, tiempo y «Centrar ruta».
    await panel.locator('[data-prueba="ruta-orden-distancia"]').click()
    await panel.locator('[data-prueba="ruta-fila"]').first().click(); await p.waitForTimeout(1500)
    const destino = panel.locator('[data-prueba="ruta-destino"]')
    const distancia = await destino.locator('[data-prueba="ruta-distancia"]').innerText().catch(() => "")
    const tiempo = await destino.locator('[data-prueba="ruta-tiempo"]').innerText().catch(() => "")
    if (!/12,3 km/.test(distancia) || !tiempo || !(await destino.locator('[data-prueba="ruta-centrar"]').count())) falla(`destino: «${distancia}» «${tiempo}»`)
    await destino.locator('[data-prueba="ruta-centrar"]').click()
    await p.waitForTimeout(400); await p.screenshot({ path: `/salida/ruta-${nombre}.png` })
    // Minimizado muestra el destino y la distancia.
    await panel.locator('[data-prueba="ruta-minimizar"]').click(); await p.waitForTimeout(200)
    const barra = await panel.locator('[data-prueba="ruta-barra-destino"]').innerText().catch(() => "")
    if (!/12,3 km/.test(barra)) falla(`minimizado: «${barra}»`)
    // En el telefono es una hoja abajo.
    const caja = await panel.boundingBox()
    if (nombre === "telefono" && Math.abs(caja.y + caja.height - (await p.locator(".leaflet-container").first().boundingBox()).y - (await p.locator(".leaflet-container").first().boundingBox()).height) > 12) falla(`en el teléfono no queda abajo: ${JSON.stringify(caja)}`)
    console.log(`  ${nombre.padEnd(9)} desde la tabla · más cercana · «maipu» → ${filas.length} · «${cuentaTxt}» · ruta ${soloRutas.length} · Bodegas ${deBodegas} · orden ok · resalte ${resalte} · «${distancia} / ${tiempo}» · minimizado «${barra}»`)
  } catch (e) {
    await p.screenshot({ path: `/salida/ruta-tabla-${nombre}.png` }).catch(() => {})
    falla(String(e.message).split("\n")[0])
  }
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK ruta_tabla")
