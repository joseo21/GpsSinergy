/*
 * EL PANEL DE CREAR Y EDITAR GEOCERCAS (30-12-2026, pendiente 547d2092), en los
 * cinco tamaños:
 *
 *   circulo   paso 1 «Haz clic en el centro» -> clic -> paso 2; el radio se
 *             escribe (300) y el resumen dice «Radio 300 m»; un color de la
 *             paleta, relleno 40 % y descripcion; «Guardar geocerca» manda
 *             radio 300, ese color, opacity 0,4 y la descripcion
 *   poligono  3 clics -> «3 puntos» y paso 2; «Deshacer último» -> «2 puntos ·
 *             mínimo 3» y Guardar deshabilitado; otro clic y Guardar manda 3
 *             puntos, con el grupo creado ahi mismo («Faena norte»)
 *   cancelar  con puntos marcados pregunta; «Seguir editando» se queda;
 *             «Descartar» cierra sin mandar nada
 *   editar    un circulo existente: el radio con el deslizador cambia el
 *             resumen; Cancelar pregunta (hay cambios); Guardar manda el radio
 *   posicion  arrastrado, se guarda en la cuenta y vuelve en el mismo lugar
 *
 *     SPEC=geocerca_panel.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
  .filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const CIRCULO = { id: "geofence-601", dbId: 601, type: "circle", name: "Patio existente", color: "#2563eb", companyId: "company-001", groupIds: [], assetIds: [],
  center: { lat: -33.437, lng: -70.648 }, radius: 250 }
const nav = await firefox.launch()
const fallas = []
for (const [ancho, w, h, dpr] of ANCHOS) {
  const tactil = ancho === "telefono"
  const falla = (t) => fallas.push(`${ancho}: ${t}`)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, timezoneId: "America/Santiago", hasTouch: tactil })
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  const enviados = []
  const preferencias = {}
  let siguienteId = 900
  await ctx.route("**/api/**", async (r) => {
    const q = r.request(), url = q.url(), metodo = q.method(), u = new URL(url)
    const json = (c, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(c) })
    if (u.pathname === "/api/me/preferences" && metodo === "GET") return json(preferencias)
    if (u.pathname.startsWith("/api/me/preferences/") && metodo === "PUT") {
      const clave = decodeURIComponent(u.pathname.split("/").pop()); preferencias[clave] = JSON.parse(q.postData()).value
      return json({ key: clave, value: preferencias[clave] })
    }
    if (/\/api\/geofences(\?|$)/.test(url) && metodo === "GET") return json([CIRCULO])
    if (/\/api\/geofences(\/|\?|$)/.test(url) && (metodo === "POST" || metodo === "PATCH" || metodo === "PUT")) {
      const cuerpo = JSON.parse(q.postData() || "{}")
      enviados.push({ metodo, cuerpo })
      const id = metodo === "POST" ? `geofence-${(siguienteId += 1)}` : CIRCULO.id
      return json({ ...(metodo === "POST" ? {} : CIRCULO), id, dbId: Number(id.split("-")[1]), groupIds: [], assetIds: [], ...cuerpo }, metodo === "POST" ? 201 : 200)
    }
    return json(para(url, q.postData()))
  })
  await ctx.routeWebSocket(/\/ws\/live/, () => {})
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  const ir = async () => { await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" }).catch(() => {}); await p.waitForTimeout(2000) }
  await ir()
  const mapa = p.locator(".leaflet-container").first()
  const panel = p.locator('[data-prueba="geocerca-formulario"]')
  const tocar = async (x, y) => (tactil ? p.touchscreen.tap(x, y) : p.mouse.click(x, y))
  const abrir = async (tipo) => {
    await p.locator("button[title='Herramientas']").first().click(); await p.waitForTimeout(200)
    if (!(await p.locator("button[title='Crear geocerca']").first().isVisible().catch(() => false))) await p.locator("button[title='Geocerca']").first().click()
    await p.waitForTimeout(200)
    await p.locator("button[title='Crear geocerca']").first().click(); await p.waitForTimeout(200)
    await p.locator(`button[title='Crear ${tipo}']`).first().click(); await p.waitForTimeout(500)
    if (tactil) { const mas = panel.locator('[data-prueba="geocerca-mas-datos"]'); if ((await mas.innerText()).includes("Más")) await mas.click() }
  }
  const zonaLibre = async () => {
    await mapa.scrollIntoViewIfNeeded()
    const m = await mapa.boundingBox()
    const hoja = await panel.boundingBox().catch(() => null)
    let x0 = m.x + m.width * 0.25, x1 = m.x + m.width * 0.85, y0 = m.y + m.height * 0.15, y1 = m.y + m.height * 0.85
    if (hoja) {
      if (hoja.y > m.y + m.height * 0.3 && hoja.width > m.width * 0.6) y1 = Math.min(y1, hoja.y - 20)
      else x0 = Math.max(x0, hoja.x + hoja.width + 40)
    }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, d = Math.max(12, Math.min(x1 - x0, y1 - y0) / 3)
    return { cx, cy, d }
  }
  const actual = () => panel.locator('[data-prueba="geocerca-paso-actual"]').innerText().catch(() => "")
  const resultado = []
  try {
    // ── circulo nuevo ──
    await abrir("circular")
    const p1 = await actual()
    if (!/Haz clic en el centro/.test(p1)) falla(`círculo, paso 1: «${p1}»`)
    const z = await zonaLibre()
    await tocar(z.cx, z.cy); await p.waitForTimeout(400)
    const p2 = await actual()
    if (!/Ajusta el radio/.test(p2)) falla(`círculo, paso 2: «${p2}»`)
    const radio = panel.locator('[data-prueba="geocerca-radio"]')
    await radio.fill("300"); await radio.press("Tab"); await p.waitForTimeout(300)
    const tam = await panel.locator('[data-prueba="geocerca-tamano"]').innerText()
    if (!/Radio 300 m/.test(tam)) falla(`círculo, resumen: «${tam}»`)
    await panel.locator('[data-prueba="geocerca-color-16a34a"]').click()
    await panel.locator('[data-prueba="geocerca-opacidad"]').fill("40")
    const op = await panel.locator('[data-prueba="geocerca-opacidad-valor"]').innerText()
    await panel.locator('[data-prueba="geocerca-descripcion"]').fill("Portón norte")
    await panel.locator('[data-prueba="geocerca-descripcion"]').press("Tab")
    // La vista previa en el mapa toma el relleno elegido.
    await p.screenshot({ path: `/salida/panel-circulo-${ancho}.png` })
    const relleno = await p.evaluate(() => [...document.querySelectorAll(".leaflet-overlay-pane path")].map((x) => x.getAttribute("fill-opacity")).filter(Boolean))
    // Nada tapa «Guardar geocerca» (en el telefono, los + y − del mapa).
    const tapado = await panel.locator('[data-prueba="geocerca-guardar"]').evaluate((b) => {
      const r = b.getBoundingClientRect(); const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      return el && !b.contains(el) ? (el.className?.baseVal ?? el.className) : ""
    })
    if (tapado) falla(`«Guardar geocerca» queda tapado por «${tapado}»`)
    const antes = enviados.length
    await panel.locator('[data-prueba="geocerca-guardar"]').click(); await p.waitForTimeout(900)
    const c = enviados.slice(antes).find((e) => e.metodo === "POST")?.cuerpo
    if (!c || c.type !== "circle" || Math.round(c.radius) !== 300 || String(c.color).toLowerCase() !== "#16a34a" || c.opacity !== 0.4 || c.description !== "Portón norte")
      falla(`círculo, lo enviado: ${JSON.stringify(c && { type: c.type, radius: c.radius, color: c.color, opacity: c.opacity, description: c.description })}`)
    resultado.push(`círculo «${tam}» · relleno ${op} (mapa ${relleno.join("/") || "canvas"})`)

    // ── poligono con grupo nuevo ──
    await abrir("polígono")
    await panel.locator('[data-prueba="geocerca-crear-grupo"]').click()
    await panel.locator('[data-prueba="geocerca-grupo-nuevo"]').fill("Faena norte")
    await panel.locator('[data-prueba="geocerca-grupo-confirmar"]').click()
    const zp = await zonaLibre()
    const pts = [[zp.cx - zp.d, zp.cy - zp.d], [zp.cx + zp.d, zp.cy - zp.d], [zp.cx + zp.d, zp.cy + zp.d], [zp.cx - zp.d, zp.cy + zp.d]]
    for (const [x, y] of pts.slice(0, 3)) { await tocar(x, y); await p.waitForTimeout(tactil ? 450 : 250) }
    const t3 = await panel.locator('[data-prueba="geocerca-puntos"]').innerText()
    const pp = await actual()
    if (t3 !== "3 puntos" || !/Cierra el polígono/.test(pp)) falla(`polígono con 3: «${t3}» / «${pp}»`)
    await panel.locator('[data-prueba="geocerca-deshacer"]').click(); await p.waitForTimeout(200)
    const t2 = await panel.locator('[data-prueba="geocerca-puntos"]').innerText()
    const deshab = await panel.locator('[data-prueba="geocerca-guardar"]').isDisabled()
    if (t2 !== "2 puntos · mínimo 3 puntos" || !deshab) falla(`deshacer: «${t2}», guardar deshabilitado ${deshab}`)
    await tocar(...pts[3]); await p.waitForTimeout(400)
    const antes2 = enviados.length
    await panel.locator('[data-prueba="geocerca-guardar"]').click(); await p.waitForTimeout(900)
    const cp = enviados.slice(antes2).find((e) => e.metodo === "POST")?.cuerpo
    if (!cp || cp.type !== "polygon" || cp.coordinates?.length !== 3 || cp.groupName !== "Faena norte") falla(`polígono, lo enviado: ${JSON.stringify(cp && { type: cp.type, n: cp.coordinates?.length, groupName: cp.groupName })}`)
    resultado.push(`polígono ${t3}→${t2}→3 · grupo ${cp?.groupName}`)

    // ── cancelar con puntos: pregunta ──
    await abrir("polígono")
    const zc = await zonaLibre()
    await tocar(zc.cx, zc.cy); await p.waitForTimeout(300)
    await panel.locator('[data-prueba="geocerca-cancelar"]').click()
    if (!(await panel.locator('[data-prueba="geocerca-pregunta-descartar"]').isVisible())) falla("cancelar con puntos no pregunta")
    await panel.locator('[data-prueba="geocerca-seguir"]').click()
    if (!(await panel.isVisible())) falla("«Seguir editando» cerró el panel")
    const antes3 = enviados.length
    await panel.locator('[data-prueba="geocerca-cancelar"]').click()
    await panel.locator('[data-prueba="geocerca-descartar"]').click(); await p.waitForTimeout(400)
    if (await panel.isVisible().catch(() => false)) falla("«Descartar» no cerró")
    if (enviados.length !== antes3) falla("descartar mandó algo")
    resultado.push("descartar pregunta")

    // ── editar un circulo existente ──
    await p.locator('[data-prueba="solapa-geocercas"]').click(); await p.waitForTimeout(500)
    const fila = p.locator("li, article, div").filter({ hasText: CIRCULO.name }).filter({ has: p.locator("button[title='Editar geocerca']") }).last()
    await fila.locator("button[title='Editar geocerca']").first().click(); await p.waitForTimeout(900)
    if (tactil) { const mas = panel.locator('[data-prueba="geocerca-mas-datos"]'); if ((await mas.innerText()).includes("Más")) await mas.click() }
    const pe = await actual()
    if (!/Revisa y guarda/.test(pe)) falla(`editar, paso: «${pe}»`)
    const r0 = await panel.locator('[data-prueba="geocerca-tamano"]').innerText()
    await panel.locator('[data-prueba="geocerca-radio-deslizador"]').fill("400"); await p.waitForTimeout(300)
    const r1 = await panel.locator('[data-prueba="geocerca-tamano"]').innerText()
    if (!/Radio 250 m/.test(r0) || !/Radio 400 m/.test(r1)) falla(`editar radio: «${r0}» → «${r1}»`)
    await panel.locator('[data-prueba="geocerca-cancelar"]').click()
    if (!(await panel.locator('[data-prueba="geocerca-pregunta-descartar"]').isVisible())) falla("editar: cancelar con cambios no pregunta")
    await panel.locator('[data-prueba="geocerca-seguir"]').click()
    const antes4 = enviados.length
    await panel.locator('[data-prueba="geocerca-guardar-edicion"]').click(); await p.waitForTimeout(900)
    const ce = enviados.slice(antes4).at(-1)?.cuerpo
    if (!ce || Math.round(ce.radius) !== 400) falla(`editar, lo enviado: ${JSON.stringify(ce && { radius: ce.radius })}`)
    resultado.push(`editar ${r0} → ${r1}`)

    // ── la posicion se recuerda (computador) ──
    if (!tactil) {
      await p.locator('[data-prueba="solapa-activos"]').click().catch(() => {})
      await abrir("circular")
      const b0 = await panel.boundingBox()
      const cab = await panel.locator('[data-prueba="geocerca-mover"]').boundingBox()
      await p.mouse.move(cab.x + 20, cab.y + cab.height / 2); await p.mouse.down()
      await p.mouse.move(cab.x + 140, cab.y + cab.height / 2 + 30, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(500)
      const guardada = preferencias["panel-posicion.geocerca"]
      await panel.locator('[data-prueba="geocerca-cancelar"]').click(); await p.waitForTimeout(300)
      await ir()
      await abrir("circular")
      const b1 = await panel.boundingBox()
      const m = await mapa.boundingBox()
      if (!guardada || Math.abs((b1.x - b0.x) - guardada.x) > 4) falla(`posición: guardada ${JSON.stringify(guardada)}, de ${Math.round(b0.x)} a ${Math.round(b1.x)}`)
      if (b1.x < m.x - 1 || b1.x + b1.width > m.x + m.width + 1 || b1.y + b1.height > m.y + m.height + 1) falla(`posición fuera del mapa: ${JSON.stringify(b1)}`)
      resultado.push(`posición recordada (${guardada?.x}, ${guardada?.y})`)
      await panel.locator('[data-prueba="geocerca-cancelar"]').click()
    }
  } catch (e) {
    await p.screenshot({ path: `/salida/geocerca-panel-${ancho}.png` }).catch(() => {})
    falla(String(e.message).split("\n")[0])
  }
  if (errores.length) falla(`errores: ${errores.slice(0, 2).join(" | ")}`)
  console.log(`  ${ancho.padEnd(9)} ${resultado.join(" · ")}`)
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK geocerca_panel")
