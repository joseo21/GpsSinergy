/*
 * EL PANEL DE ITINERARIOS MAS LIBRE (29-12-2026, tanda 10 punto 3), en cinco
 * tamaños, con la API simulada:
 *
 *   kpi        una franja delgada de cuatro, con el texto de ayuda en el globo
 *   graficos   sin la tarjeta «Gráficos del itinerario»: el boton de la barra
 *              abre el panel, «Agregar gráfico» lo pone sobre la tabla (plegable)
 *              y el boton dice «1/4»
 *   completa   el boton de la barra esconde el mapa; Esc vuelve
 *   division   arrastrar agranda la zona de arriba, doble clic vuelve, se
 *              guarda por persona; en el telefono no hay division
 *   plegar     «Filtrar por hora» se pliega con su resumen
 *   columnas   clic derecho en el encabezado abre Columnas junto al clic, y el
 *              panel nunca queda cortado por el borde
 *
 *     SPEC=itinerario_panel.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { DIA_ITINERARIO, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
  .filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const nav = await firefox.launch()
const fallas = []
for (const [nombre, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${nombre}: ${t}`)
  const movil = w < 768
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  const preferencias = {}
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request()
    const u = new URL(q.url())
    const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
    if (u.pathname === "/api/me/preferences" && q.method() === "GET") return json(preferencias)
    const m = u.pathname.match(/^\/api\/me\/preferences\/(.+)$/)
    if (m && q.method() === "PUT") { preferencias[decodeURIComponent(m[1])] = JSON.parse(q.postData()).value; return json({ ok: true }) }
    return json(para(q.url(), q.postData()))
  })
  const visible = (sel) => p.locator(sel).filter({ visible: true }).first()
  try {
    const go = () => p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" })
    await go().catch(go)
    await p.waitForTimeout(1800)
    await visible('[data-prueba="solapa-itinerarios"]').click()
    await p.waitForTimeout(600)
    await p.getByRole("button", { name: "Fecha", exact: true }).filter({ visible: true }).first().click()
    const fechas = p.locator("input[data-campo-fecha]").filter({ visible: true })
    await fechas.nth(0).fill(DIA_ITINERARIO)
    await fechas.nth(1).fill(DIA_ITINERARIO)
    await visible('[data-prueba="abrir-vehiculos"]').click()
    await visible('[data-prueba="vehiculo-ABCD11"]').click()
    await visible('[data-prueba="abrir-vehiculos"]').click()
    await p.getByRole("button", { name: /^Buscar/ }).filter({ visible: true }).first().click()
    await p.waitForTimeout(2500)

    // ── kpi ──
    const kpi = await p.evaluate(() => {
      const s = document.querySelector('[data-prueba="kpi-listos"]')
      const items = [...s.querySelectorAll('[data-prueba="kpi-itinerario"]')]
      const tops = new Set(items.map((i) => Math.round(i.getBoundingClientRect().top)))
      return { n: items.length, filas: tops.size, alto: Math.round(s.getBoundingClientRect().height), globos: items.every((i) => i.title.includes(":")) }
    })
    if (kpi.n !== 4 || kpi.filas !== 1 || kpi.alto > 48 || !kpi.globos) falla(`kpi: ${JSON.stringify(kpi)}`)

    // ── graficos ──
    let conLugar = false
    if (await p.locator('[data-prueba="graficos-itinerario"]').count()) falla("graficos: sigue la tarjeta sin graficos")
    await visible('[data-prueba="boton-graficos"]').click()
    await visible('[data-prueba="agregar-grafico"]').click()
    await p.waitForTimeout(800)
    const cuenta = await visible('[data-prueba="cuenta-graficos"]').innerText()
    const enPanel = await p.locator('[data-prueba="panel-graficos"] li').count()
    await p.keyboard.press("Escape"); await p.waitForTimeout(300)
    const grafico = visible('[data-prueba="grafico-itinerario"]')
    const sobreTabla = await p.evaluate(() => {
      const gEl = document.querySelector('[data-prueba="grafico-itinerario"]')
      const g = gEl?.getBoundingClientRect()
      const t = [...document.querySelectorAll("p")].filter((x) => x.textContent.trim() === "Eventos del recorrido").map((x) => x.getBoundingClientRect()).find((r) => r.height > 0)
      // Arriba de la tabla y a la vista (agregarlo lo trae a la vista).
      return g && t ? g.top < t.top && g.bottom > 0 && g.top < innerHeight : false
    })
    await grafico.locator('[data-prueba="plegar-grafico"]').click()
    const plegado = !(await grafico.locator("canvas").isVisible())
    if (cuenta !== "1/4" || enPanel !== 1 || !sobreTabla || !plegado) falla(`graficos: «${cuenta}», ${enPanel} en el panel, sobre la tabla ${sobreTabla}, plegado ${plegado}`)

    // ── la fecha y hora es el boton con calendario de la barra (be43e51b) ──
    const resumenHora = (await visible('[data-prueba="boton-fecha-hora"]').innerText().catch(() => "")).trim()
    if (resumenHora !== "Todo el período") falla(`la fecha y hora del itinerario: «${resumenHora}»`)
    if (await p.locator('[data-prueba="filtro-hora"]').count()) falla("quedó la fila vieja «Filtrar por hora»")

    // ── division ──
    const division = p.locator('[data-prueba="division-itinerario"]').filter({ visible: true })
    // La division existe con lugar: panel de 600 px o mas (a 1.440 x 900). Con el
    // panel de alto fijo (debajo de 1.280 px) o en el telefono, se apila.
    conLugar = await p.evaluate(() => (document.querySelector('[data-prueba="zona-arriba-itinerario"]')?.closest("section")?.getBoundingClientRect().height || 0) >= 600)
    if (!conLugar) {
      if (await division.count()) falla("division: sin lugar no tiene que haber division")
    } else {
      const zona = p.locator('[data-prueba="zona-arriba-itinerario"]')
      const antes = (await zona.boundingBox()).height
      const d = await division.first().boundingBox()
      await p.mouse.move(d.x + d.width / 2, d.y + d.height / 2)
      await p.mouse.down(); await p.mouse.move(d.x + d.width / 2, d.y + 70, { steps: 5 }); await p.mouse.up()
      await p.waitForTimeout(900)
      const despues = (await zona.boundingBox()).height
      const guardado = preferencias["itinerario-panel"]
      const tablaVisible = await p.evaluate(() => { const r = [...document.querySelectorAll("p")].filter((x) => x.textContent.trim() === "Eventos del recorrido").map((x) => x.getBoundingClientRect()).find((q) => q.height > 0); return r ? r.bottom < innerHeight : false })
      await division.first().dblclick(); await p.waitForTimeout(400)
      const vuelta = (await zona.boundingBox()).height
      if (despues - antes < 40 || !guardado?.alto || !tablaVisible || Math.abs(vuelta - antes) > 4) falla(`division: ${antes} -> ${despues} -> ${vuelta}, guardado ${JSON.stringify(guardado)}, tabla a la vista ${tablaVisible}`)
    }

    // ── columnas: clic derecho y nunca cortado ──
    const th = p.locator("table thead th").filter({ visible: true }).first()
    if (await th.count()) {
      await th.scrollIntoViewIfNeeded()
      const r = await th.boundingBox()
      await p.mouse.click(r.x + 10, r.y + r.height / 2, { button: "right" })
      await p.waitForTimeout(400)
      const pr = await visible('[data-prueba="panel-columnas"]').boundingBox().catch(() => null)
      if (!pr || pr.y + pr.height > h + 1 || pr.y < 0) {
        await p.screenshot({ path: `/salida/itinerario-columnas-${nombre}.png` })
        falla(`columnas: panel ${JSON.stringify(pr)} en una pantalla de ${h} (clic en ${JSON.stringify(r)})`)
      }
      await p.keyboard.press("Escape"); await p.waitForTimeout(300)
    }
    // El boton de columnas con la tabla al final de la pagina.
    await visible('[data-prueba="boton-columnas"]').click(); await p.waitForTimeout(400)
    const pb = await visible('[data-prueba="panel-columnas"]').boundingBox().catch(() => null)
    if (!pb || pb.y + pb.height > h + 1 || pb.y < 0) falla(`columnas (boton): panel ${JSON.stringify(pb)} en una pantalla de ${h}`)
    await p.keyboard.press("Escape"); await p.waitForTimeout(300)

    // ── pantalla completa ──
    await visible('[data-prueba="tabla-completa"]').click(); await p.waitForTimeout(500)
    const sinMapa = !(await p.locator('[data-prueba="herramientas-mapa"]').isVisible())
    await p.screenshot({ path: `/salida/itinerario-completa-${nombre}.png` })
    await p.keyboard.press("Escape"); await p.waitForTimeout(500)
    const conMapa = await p.locator('[data-prueba="herramientas-mapa"]').isVisible()
    if (!sinMapa || !conMapa) falla(`completa: sin mapa ${sinMapa}, vuelve ${conMapa}`)
    const desborde = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (desborde > 1) falla(`desborde ${desborde}`)
    await p.screenshot({ path: `/salida/itinerario-panel-${nombre}.png` })
    console.log(`  ${nombre.padEnd(9)} kpi en 1 fila de ${kpi.alto} px · gráficos «${cuenta}» sobre la tabla y plegables · hora plegada «${resumenHora}» · ${conLugar ? "división y doble clic" : "apilado, sin división"} · columnas dentro de la pantalla · pantalla completa y Esc`)
  } catch (e) {
    await p.screenshot({ path: `/salida/itinerario-falla-${nombre}.png` }).catch(() => {})
    falla(String(e.message).split("\n")[0])
  }
  if (errores.length) falla(errores.join(" | "))
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK itinerario_panel")
