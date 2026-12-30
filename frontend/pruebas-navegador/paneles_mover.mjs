/*
 * LOS PANELES DEL MAPA SE MUEVEN (30-12-2026, geofences-3 y -4), en los cinco
 * tamaños: el formulario de una geocerca nueva se arrastra desde su titulo y no
 * sale del mapa; «Cómo llegar a una geocerca» se arrastra y se minimiza. En el
 * telefono (hoja abajo) no se mueven.
 *
 *     SPEC=paneles_mover.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
const nav = await firefox.launch()
const fallas = []
const arrastrar = async (p, loc, dx, dy) => {
  const c = await loc.boundingBox()
  const x = c.x + 12, y = c.y + 8
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 }); await p.mouse.move(x + dx, y + dy, { steps: 4 }); await p.mouse.up()
  await p.waitForTimeout(200)
}
for (const [nombre, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${nombre}: ${t}`)
  const movil = w < 640
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(r.request().url(), r.request().postData())) }))
  try {
    const g = () => p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" })
    await g().catch(g)
    await p.waitForTimeout(2500)
    // ── la geocerca nueva ──
    await p.locator('[data-prueba="herramientas-mapa"]').filter({ visible: true }).first().click(); await p.waitForTimeout(300)
    await p.locator('button[title="Geocerca"]').filter({ visible: true }).first().click(); await p.waitForTimeout(300)
    await p.locator('button[title="Crear geocerca"]').filter({ visible: true }).first().click(); await p.waitForTimeout(300)
    await p.locator('button[title="Crear circular"]').filter({ visible: true }).first().click(); await p.waitForTimeout(600)
    const form = p.locator('[data-prueba="geocerca-formulario"]')
    const a = await form.boundingBox()
    await arrastrar(p, p.locator('[data-prueba="geocerca-mover"]'), 160, 90)
    const b = await form.boundingBox()
    // El mapa se mide AHORA: con la pantalla apilada la pagina se desplaza al abrir las herramientas.
    const mapa = await p.locator(".leaflet-container").first().boundingBox()
    const movido = Math.round(b.x - a.x)
    if (movil ? movido !== 0 : movido < 100) falla(`la geocerca se movió ${movido} px`)
    if (b.x < mapa.x - 1 || b.y < mapa.y - 1 || b.x + b.width > mapa.x + mapa.width + 1) falla(`el formulario salió del mapa: mapa ${JSON.stringify(mapa)} antes ${JSON.stringify(a)} después ${JSON.stringify(b)}`)
    // arrastrar mucho: no sale
    await arrastrar(p, p.locator('[data-prueba="geocerca-mover"]'), 3000, 3000)
    const c = await form.boundingBox()
    const mapa2 = await p.locator(".leaflet-container").first().boundingBox()
    if (c.x + c.width > mapa2.x + mapa2.width + 1 || c.y + c.height > mapa2.y + mapa2.height + 1) falla("arrastrado de más, salió del mapa")
    await p.keyboard.press("Escape"); await p.waitForTimeout(300)
    const cancelar = p.getByRole("button", { name: "Cancelar" }).filter({ visible: true })
    if (await cancelar.count()) await cancelar.first().click()
    await p.waitForTimeout(400)
    // ── cómo llegar ── (con la pagina recien cargada: sin modo de dibujo)
    await g().catch(g); await p.waitForTimeout(2500)
    let ruta = "sin abrir"
    const marcador = p.locator(".sinergy-vehicle-marker").first()
    if (await marcador.count()) {
      await marcador.click({ button: "right", force: true }); await p.waitForTimeout(400)
      const accion = p.getByText("Cómo llegar a una geocerca").filter({ visible: true })
      if (await accion.count()) {
        await accion.first().click(); await p.waitForTimeout(800)
        const panel = p.locator('[data-prueba="ruta-panel"]')
        await p.locator('[data-prueba="ruta-minimizar"]').click(); await p.waitForTimeout(200)
        if (await p.locator('[data-prueba="ruta-cuerpo"]').isVisible()) falla("minimizar no oculta la lista")
        const r1 = await panel.boundingBox()
        await arrastrar(p, p.locator('[data-prueba="ruta-mover"]'), -200, 40)
        const r2 = await panel.boundingBox()
        if (!movil && Math.round(r1.x - r2.x) < 100) falla(`«Cómo llegar» se movió ${Math.round(r1.x - r2.x)} px`)
        await p.locator('[data-prueba="ruta-minimizar"]').click(); await p.waitForTimeout(200)
        if (!(await p.locator('[data-prueba="ruta-cuerpo"]').isVisible())) falla("«Mostrar» no vuelve a abrir")
        ruta = `minimiza y se mueve ${Math.round(r1.x - r2.x)} px`
      } else falla("el menú del vehículo no ofrece «Cómo llegar»")
    } else falla("no hay vehículos en el mapa")
    console.log(`  ${nombre.padEnd(9)} geocerca se mueve ${movido} px y no sale del mapa · cómo llegar: ${ruta}`)
  } catch (e) {
    await p.screenshot({ path: `/salida/paneles-${nombre}.png` }).catch(() => {})
    falla(String(e.message).split("\n")[0])
  }
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK paneles_mover")
