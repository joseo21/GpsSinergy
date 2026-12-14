/*
 * CREAR Y EDITAR GEOCERCAS (14-12-2026): la geocerca guarda los puntos que se
 * pusieron -- 4 clics = 4 vertices en el mapa, en el panel y en la API.
 *
 *   poligono   despacio · rapido · doble clic para terminar · clic en el
 *              primero · arrastrar el mapa entre clics · zoom entre clics ·
 *              mover un punto · deshacer · con 2 puntos «Guardar» deshabilitado
 *              con su motivo · circulo
 *   ruta       4 clics: la API recibe los 4 MARCADOS y aparte el trazado por
 *              calles (OSRM simulado, 34 puntos); la lista dice «Ruta - 4 puntos»
 *   editar     un poligono y una ruta existentes: mover, agregar, quitar
 *   vehiculo   al activar la creacion se suelta el vehiculo y no vuelve solo
 *   telefono   el formulario es una hoja abajo: plegada deja al menos 2/3 del
 *              mapa libres y ningun toque se pierde (parado y acostado)
 *
 * A 1.440, 1.024, zoom 125/150 %, telefono y telefono acostado.
 *
 *     SPEC=geocercas_crear.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3], ["acostado", 844, 390, 3]]
  .filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const nav = await firefox.launch()
const fallas = []
const tabla = []

// Las geocercas que ya existen, junto a los vehiculos de la simulacion.
const POLIGONO = { id: "geofence-501", dbId: 501, type: "polygon", name: "Bodega prueba", color: "#ff6600", companyId: "company-001", groupIds: [], assetIds: [],
  coordinates: [{ lat: -33.430, lng: -70.640 }, { lat: -33.430, lng: -70.630 }, { lat: -33.440, lng: -70.630 }, { lat: -33.440, lng: -70.640 }] }
const RUTA_MARCADOS = [{ lat: -33.43, lng: -70.66 }, { lat: -33.435, lng: -70.65 }, { lat: -33.44, lng: -70.655 }, { lat: -33.445, lng: -70.645 }]
const trazar = (m) => Array.from({ length: 34 }, (_, i) => { const t = i / 33; const k = Math.min(m.length - 2, Math.floor(t * (m.length - 1))); const f = t * (m.length - 1) - k; return { lat: m[k].lat + (m[k + 1].lat - m[k].lat) * f + 0.0004 * Math.sin(i), lng: m[k].lng + (m[k + 1].lng - m[k].lng) * f } })
const RUTA = { id: "geofence-502", dbId: 502, type: "route", name: "Ruta prueba", color: "#102372", companyId: "company-001", groupIds: [], assetIds: [], toleranceMeters: 100,
  coordinates: trazar(RUTA_MARCADOS), marcados: RUTA_MARCADOS }

for (const [ancho, w, h, dpr] of ANCHOS) {
  const tactil = ancho === "telefono" || ancho === "acostado"
  const falla = (t) => fallas.push(`${ancho}: ${t}`)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, timezoneId: "America/Santiago", hasTouch: tactil })
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  const enviados = []
  let siguienteId = 900
  await ctx.route("**/api/**", async (r) => {
    const url = r.request().url()
    const metodo = r.request().method()
    if (/\/api\/rutas\/route\/v1\//.test(url)) {
      const pares = decodeURIComponent(url.split("/route/v1/")[1].split("/")[1].split("?")[0]).split(";").map((x) => x.split(",").map(Number))
      const traz = trazar(pares.map(([lng, lat]) => ({ lat, lng })))
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ code: "Ok", routes: [{ distance: 4000, duration: 600, geometry: { coordinates: traz.map((q) => [q.lng, q.lat]) } }] }) })
    }
    if (/\/api\/geofences(\?|$)/.test(url) && metodo === "GET") return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([POLIGONO, RUTA]) })
    if (/\/api\/geofences(\/|\?|$)/.test(url) && (metodo === "POST" || metodo === "PATCH")) {
      const cuerpo = JSON.parse(r.request().postData() || "{}")
      enviados.push({ metodo, cuerpo })
      const base = metodo === "PATCH" ? [POLIGONO, RUTA].find((g) => url.includes(g.id)) : {}
      const id = metodo === "POST" ? `geofence-${(siguienteId += 1)}` : base.id
      return r.fulfill({ status: metodo === "POST" ? 201 : 200, contentType: "application/json",
        body: JSON.stringify({ ...base, id, dbId: Number(id.split("-")[1]), groupIds: [], assetIds: [], ...cuerpo, name: cuerpo.name || base.name || "Geocerca" }) })
    }
    await r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(url, r.request().postData())) })
  })
  await ctx.routeWebSocket(/\/ws\/live/, () => {})
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" }).catch(() => {})
  await p.waitForTimeout(2000)
  const mapa = p.locator(".leaflet-container").first()
  const vertices = () => p.locator(".leaflet-marker-pane .geofence-vertex").count()
  const tocar = async (x, y) => (tactil ? p.touchscreen.tap(x, y) : p.mouse.click(x, y))
  const herramientas = async () => {
    await p.locator("button[title='Herramientas']").first().click()
    await p.waitForTimeout(200)
    if (!(await p.locator("button[title='Crear geocerca']").first().isVisible().catch(() => false))) await p.locator("button[title='Geocerca']").first().click()
    await p.waitForTimeout(200)
  }
  const abrir = async (tipo) => {
    await herramientas()
    await p.locator("button[title='Crear geocerca']").first().click()
    await p.waitForTimeout(200)
    await p.locator(`button[title='Crear ${tipo}']`).first().click()
    await p.waitForTimeout(500)
  }
  // Los puntos van donde el mapa esta LIBRE: medido, no supuesto.
  const zonaLibre = async () => {
    await mapa.scrollIntoViewIfNeeded()
    const m = await mapa.boundingBox()
    const hoja = await p.locator('[data-prueba="geocerca-formulario"]').boundingBox().catch(() => null)
    let x0 = m.x + m.width * 0.25, x1 = m.x + m.width * 0.85, y0 = m.y + m.height * 0.2, y1 = m.y + m.height * 0.8
    if (hoja) {
      const abajo = hoja.y > m.y + m.height * 0.3
      if (abajo && hoja.width > m.width * 0.6) y1 = Math.min(y1, hoja.y - 20) // hoja del telefono parado
      else if (abajo) x1 = Math.min(x1, hoja.x - 20) // hoja del telefono acostado, abajo a la derecha
      else x0 = Math.max(x0, hoja.x + hoja.width + 40) // caja de escritorio, arriba a la izquierda
    }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, d = Math.min(x1 - x0, y1 - y0) / 3
    return { m, hoja, cx, cy, d, cuatro: [[cx - d, cy - d], [cx + d, cy - d], [cx + d, cy + d], [cx - d, cy + d]] }
  }
  const guardar = (t = "polígono") => p.locator(`button[title='Guardar ${t}']`).first().click()
  const cancelar = async () => { const b = p.locator("button[title='Cancelar']").first(); if (await b.isVisible().catch(() => false)) await b.click(); await p.waitForTimeout(300) }
  const ultimo = () => enviados.at(-1)?.cuerpo
  const panel = async (nombre) => {
    await p.locator('[data-prueba="solapa-geocercas"]').click().catch(() => {})
    await p.waitForTimeout(500)
    const t = await p.locator(`text=/${nombre === "ruta" ? "Ruta" : "Poligonal"} - \\d+ puntos/`).last().textContent().catch(() => "")
    await p.locator('[data-prueba="solapa-activos"]').click().catch(() => {})
    await p.waitForTimeout(300)
    return Number(t.match(/(\d+) puntos/)?.[1] ?? NaN)
  }
  const caso = async (nombre, esperado, hacer, { tipo = "polígono", ruta = false } = {}) => {
    const antes = enviados.length
    let enMapa = null
    try {
      await abrir(tipo)
      enMapa = await hacer(await zonaLibre())
    } catch (e) { falla(`${nombre}: ${String(e.message).split("\n")[0]}`) }
    await p.waitForTimeout(800)
    const c = enviados.length > antes ? ultimo() : null
    const api = c ? (ruta ? c.marcados?.length : c.coordinates?.length) : null
    const enPanel = c && esperado !== null ? await panel(ruta ? "ruta" : "poligono") : null
    tabla.push({ ancho, nombre, esperado, enMapa, api, enPanel, trazado: ruta ? c?.coordinates?.length : undefined })
    console.log(`  ${ancho.padEnd(8)} ${nombre.padEnd(36)} esperado ${esperado} · mapa ${enMapa} · API ${api}${ruta ? ` (trazado ${c?.coordinates?.length})` : ""} · panel ${enPanel}`)
    if (esperado !== null && (enMapa !== esperado || api !== esperado || enPanel !== esperado)) falla(`${nombre}: esperado ${esperado}, mapa ${enMapa}, API ${api}, panel ${enPanel}`)
    await cancelar()
  }
  const poner = async (puntos, pausa = 400) => {
    for (const [x, y] of puntos) {
      const encima = process.env.SOLO === "sonda" ? await p.evaluate(([x, y]) => { const el = document.elementFromPoint(x, y); return `${el?.tagName}.${String(el?.className?.baseVal ?? el?.className).slice(0, 50)}` }, [x, y]) : ""
      const antes = await vertices()
      await tocar(x, y); if (pausa) await p.waitForTimeout(pausa)
      if (process.env.SOLO === "sonda") console.log(`    toque (${Math.round(x)},${Math.round(y)}) sobre ${encima}: ${antes} -> ${await vertices()}`)
    }
  }

  // ── el vehiculo se suelta al crear ──
  {
    await p.locator("main tbody tr[data-activo-id]").first().click()
    await p.waitForTimeout(600)
    const marcado = () => p.evaluate(() => [...document.querySelectorAll("tr[data-activo-id]")].some((tr) => /fff7ed/.test(tr.className)))
    const antes = await marcado()
    await abrir("polígono")
    const durante = await marcado()
    const url = new URL(p.url())
    await cancelar()
    await p.waitForTimeout(500)
    const despues = await marcado()
    console.log(`  ${ancho.padEnd(8)} vehiculo: elegido ${antes} · al crear ${durante} · al salir ${despues} · direccion ${url.search || "(sin activoId)"}`)
    if (!antes || durante || despues || url.searchParams.get("activoId")) falla(`vehiculo: elegido ${antes}, al crear ${durante}, al salir ${despues}`)
  }

  // ── la hoja del telefono ──
  if (tactil) {
    await abrir("polígono")
    const { m, hoja } = await zonaLibre()
    const libre = hoja ? 1 - (Math.max(0, Math.min(hoja.y + hoja.height, m.y + m.height) - Math.max(hoja.y, m.y)) * Math.max(0, Math.min(hoja.x + hoja.width, m.x + m.width) - Math.max(hoja.x, m.x))) / (m.width * m.height) : 1
    const grupoVisible = await p.getByText("Grupo", { exact: true }).first().isVisible().catch(() => false)
    await p.locator('[data-prueba="geocerca-mas-datos"]').click()
    await p.waitForTimeout(300)
    const grupoDesplegado = await p.getByText("Grupo", { exact: true }).first().isVisible().catch(() => false)
    await p.locator('[data-prueba="geocerca-mas-datos"]').click()
    console.log(`  ${ancho.padEnd(8)} hoja: libre ${(libre * 100).toFixed(0)} % del mapa · plegada muestra Grupo ${grupoVisible} · desplegada ${grupoDesplegado}`)
    if (libre < 2 / 3) falla(`hoja: deja libre solo ${(libre * 100).toFixed(0)} % del mapa`)
    if (grupoVisible || !grupoDesplegado) falla(`hoja: plegada Grupo ${grupoVisible}, desplegada ${grupoDesplegado}`)
    await cancelar()
  }

  // ── poligonos ──
  await caso("4 clics despacio + Guardar", 4, async (z) => { await poner(z.cuatro, 700); const n = await vertices(); await guardar(); return n })
  await caso("4 clics rapido + Guardar", 4, async (z) => { await poner(z.cuatro, tactil ? 350 : 0); await p.waitForTimeout(300); const n = await vertices(); await guardar(); return n })
  if (!tactil) await caso("3 clics + doble clic en el 4º", 4, async (z) => { await poner(z.cuatro.slice(0, 3)); await p.mouse.dblclick(...z.cuatro[3]); return 4 })
  await caso("4 clics + clic en el primero", 4, async (z) => {
    await poner(z.cuatro)
    const n = await vertices()
    if (process.env.SOLO === "sonda") console.log("    sonda:", JSON.stringify(await p.evaluate(([x, y]) => {
      const v = [...document.querySelectorAll(".leaflet-marker-pane .geofence-vertex")].map((d) => { const r = d.getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2), d.className] })
      const el = document.elementFromPoint(x, y)
      return { punto: [Math.round(x), Math.round(y)], v, encima: `${el.tagName}.${String(el.className.baseVal ?? el.className).slice(0, 60)}` }
    }, z.cuatro[0])))
    await tocar(...z.cuatro[0]); return n
  })
  await caso("arrastrar el mapa entre clics", 4, async (z) => {
    for (const [i, [x, y]] of z.cuatro.entries()) {
      await tocar(x, y); await p.waitForTimeout(350)
      if (i < 3) {
        const [ax, ay] = [z.cx, z.cy]
        if (tactil) {
          await p.evaluate(({ ax, ay }) => {
            const el = document.elementFromPoint(ax, ay)
            const t = (cx, cy) => [new Touch({ identifier: 9, target: el, clientX: cx, clientY: cy })]
            el.dispatchEvent(new TouchEvent("touchstart", { touches: t(ax, ay), changedTouches: t(ax, ay), bubbles: true, cancelable: true }))
            for (let k = 1; k <= 6; k += 1) el.dispatchEvent(new TouchEvent("touchmove", { touches: t(ax + k * 6, ay + k * 4), changedTouches: t(ax + k * 6, ay + k * 4), bubbles: true, cancelable: true }))
            el.dispatchEvent(new TouchEvent("touchend", { touches: [], changedTouches: t(ax + 36, ay + 24), bubbles: true, cancelable: true }))
          }, { ax, ay })
        } else { await p.mouse.move(ax, ay); await p.mouse.down(); await p.mouse.move(ax + 40, ay + 25, { steps: 6 }); await p.mouse.move(ax, ay, { steps: 6 }); await p.mouse.up() }
        await p.waitForTimeout(400)
      }
    }
    const n = await vertices(); await guardar(); return n
  })
  await caso("zoom entre clics", 4, async (z) => {
    for (const [i, [x, y]] of z.cuatro.entries()) {
      await tocar(x, y); await p.waitForTimeout(350)
      if (i === 1) { await p.locator(".leaflet-control-zoom-in").first().click().catch(() => {}); await p.waitForTimeout(600); await p.locator(".leaflet-control-zoom-out").first().click().catch(() => {}); await p.waitForTimeout(600) }
    }
    const n = await vertices(); await guardar(); return n
  })
  if (!tactil) await caso("mover un punto ya puesto", 4, async (z) => {
    await poner(z.cuatro)
    await p.mouse.move(...z.cuatro[1]); await p.mouse.down(); await p.mouse.move(z.cuatro[1][0] + 25, z.cuatro[1][1] - 20, { steps: 8 }); await p.mouse.up()
    await p.waitForTimeout(400)
    const n = await vertices(); await guardar(); return n
  })
  await caso("5 clics + deshacer", 4, async (z) => {
    await poner([...z.cuatro, [z.cx, z.cy]])
    await p.locator("button[title='Deshacer punto']").first().click(); await p.waitForTimeout(400)
    const n = await vertices(); await guardar(); return n
  })
  await caso("2 puntos: Guardar deshabilitado", null, async (z) => {
    await poner(z.cuatro.slice(0, 2))
    const deshabilitado = await p.locator("button[title='Guardar polígono']").first().isDisabled()
    const motivo = (await p.locator('[data-prueba="geocerca-formulario"]').innerText()).match(/m[ií]nimo 3 puntos[^\n]*/i)?.[0] || ""
    console.log(`  ${ancho.padEnd(8)}   Guardar deshabilitado ${deshabilitado} · motivo «${motivo}»`)
    if (!deshabilitado || !motivo) falla(`2 puntos: deshabilitado ${deshabilitado}, motivo «${motivo}»`)
    return await vertices()
  })
  await caso("circulo", null, async (z) => {
    await tocar(z.cx, z.cy); await p.waitForTimeout(300); await tocar(z.cx + z.d, z.cy); await p.waitForTimeout(600)
    const c = ultimo()
    console.log(`  ${ancho.padEnd(8)}   circulo: ${c?.type} radio ${c?.radius} m, centro ${c?.center ? "si" : "no"}`)
    if (c?.type !== "circle" || !(c.radius > 0)) falla("circulo: no se guardo")
    return null
  }, { tipo: "circular" })

  // ── ruta ──
  await caso("ruta: 4 clics + Guardar", 4, async (z) => { await poner(z.cuatro); const n = await vertices(); await guardar("ruta"); await p.waitForTimeout(800); return n }, { tipo: "ruta", ruta: true })
  if (enviados.at(-1)?.cuerpo?.coordinates?.length !== 34) falla(`ruta: el trazado tiene ${enviados.at(-1)?.cuerpo?.coordinates?.length} y OSRM devolvio 34`)

  // ── editar ──
  const editar = async (nombre) => {
    await p.locator('[data-prueba="solapa-geocercas"]').click()
    await p.waitForTimeout(500)
    const fila = p.locator("li, article, div").filter({ hasText: nombre }).filter({ has: p.locator("button[title='Editar geocerca']") }).last()
    await fila.locator("button[title='Editar geocerca']").first().click()
    await p.waitForTimeout(900)
  }
  for (const [g, esperado] of [[POLIGONO, 4], [RUTA, 4]]) {
    const antes = enviados.length
    try {
      await editar(g.name)
      await mapa.scrollIntoViewIfNeeded()
      const n0 = await vertices()
      const v = p.locator(".leaflet-marker-pane .geofence-vertex").nth(1)
      const b = await v.boundingBox()
      if (!tactil && b) { await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.mouse.move(b.x + 20, b.y - 15, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(300) }
      const n1 = await vertices()
      await p.locator('[data-prueba="geocerca-formulario"] button', { hasText: "Guardar" }).first().click()
      await p.waitForTimeout(900)
      const c = enviados.length > antes ? ultimo() : null
      const api = g.type === "route" ? c?.marcados?.length : c?.coordinates?.length
      console.log(`  ${ancho.padEnd(8)} editar ${g.type}: mapa ${n0} -> ${n1} al mover · API ${api}${g.type === "route" ? ` (trazado ${c?.coordinates?.length})` : ""}`)
      tabla.push({ ancho, nombre: `editar ${g.type} y mover un punto`, esperado, enMapa: n1, api })
      if (n0 !== esperado || n1 !== esperado || api !== esperado) falla(`editar ${g.type}: mapa ${n0}/${n1}, API ${api}`)
      if (g.type === "route" && c?.coordinates?.length !== 34) falla(`editar ruta: el trazado tiene ${c?.coordinates?.length}`)
    } catch (e) { falla(`editar ${g.type}: ${String(e.message).split("\n")[0]}`) }
    await p.locator('[data-prueba="solapa-activos"]').click().catch(() => {})
    await p.waitForTimeout(300)
  }
  if (errores.length) falla(errores.join(" | "))
  await ctx.close()
}
await nav.close()
console.log("\nTABLA " + JSON.stringify(tabla))
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK geocercas_crear")
