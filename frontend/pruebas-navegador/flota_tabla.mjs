/*
 * LA TABLA DE FLOTA: REDIMENSIONAR, BUSCAR VARIOS Y «VER TODOS» (14-12-2026).
 *
 *   a) el arrastre del borde de una columna termina al soltar AUNQUE sea fuera
 *      de la ventana (antes la columna seguia al mouse sin boton), no ordena,
 *      no selecciona texto, no baja de 72 px; con el dedo tambien
 *   b) «ABCD11, ABCD12» y «ABCD11 ABCD12» muestran los dos; los contadores
 *      suman lo mismo que la tabla y el buscador dice cuantos coinciden;
 *      limpiar vuelve a todos
 *   c) «Ver todos los activos» saca busqueda, filtro y seleccion, muestra la
 *      flota completa y el mapa encuadra a todos
 *
 * A 1.440, 1.024, zoom 125/150 % y telefono (ahi el arrastre con el dedo).
 *
 *     SPEC=flota_tabla.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]].filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const nav = await firefox.launch()
const fallas = []

for (const [ancho, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${ancho}: ${t}`)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, timezoneId: "America/Santiago", hasTouch: ancho === "telefono" })
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(r.request().url(), r.request().postData())) }))
  await ctx.routeWebSocket(/\/ws\/live/, () => {})
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" }).catch(() => {})
  await p.waitForTimeout(2500)
  const anchos = () => p.evaluate(() => [...document.querySelectorAll("main thead th")].map((th) => Math.round(th.getBoundingClientRect().width)))
  const orden = () => p.evaluate(() => [...document.querySelectorAll("main thead th button span:last-child")].map((s) => s.textContent.trim()).join(""))
  const filas = () => p.evaluate(() => [...document.querySelectorAll("main tbody tr[data-activo-id]")].map((tr) => (tr.innerText.match(/ABCD\d\d/) || [tr.getAttribute("data-activo-id")])[0]))
  const contador = async (f) => Number((await p.locator(`[data-prueba="contador-${f}"]`).first().textContent()).match(/\d+/)?.[0])
  const buscador = p.locator('[data-prueba="buscador-flota"]').first()

  // ── a) REDIMENSIONAR ──
  {
    const asa = p.locator('[data-prueba="asa-columna"]').nth(1)
    await asa.scrollIntoViewIfNeeded()
    const b = await asa.boundingBox()
    const antes = await anchos()
    const ordenAntes = await orden()
    if (ancho === "telefono") {
      // Con el dedo: eventos de puntero `touch` sobre el asa.
      await p.evaluate(({ x, y }) => {
        const el = document.querySelectorAll('[data-prueba="asa-columna"]')[1]
        const ev = (tipo, cx) => el.dispatchEvent(new PointerEvent(tipo, { pointerType: "touch", pointerId: 7, clientX: cx, clientY: y, bubbles: true, buttons: 1 }))
        ev("pointerdown", x); ev("pointermove", x + 40); ev("pointermove", x + 80); ev("pointerup", x + 80)
      }, { x: b.x + b.width / 2, y: b.y + b.height / 2 })
      await p.waitForTimeout(300)
      const tras = await anchos()
      console.log(`  ${ancho.padEnd(8)} a) dedo: columna 2 ${antes[1]} -> ${tras[1]} px`)
      if (!(tras[1] > antes[1])) falla(`a) con el dedo la columna no cambio (${antes[1]} -> ${tras[1]})`)
    } else {
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
      await p.mouse.down()
      for (let i = 1; i <= 6; i += 1) await p.mouse.move(b.x + i * 10, b.y + 5)
      await p.mouse.move(b.x - 500, b.y + 5, { steps: 3 })
      await p.mouse.move(w + 300, h + 300)
      await p.mouse.up()
      const tras = await anchos()
      await p.mouse.move(b.x + 250, b.y + 5, { steps: 5 })
      await p.waitForTimeout(300)
      const despues = await anchos()
      const texto = await p.evaluate(() => String(window.getSelection() || "").trim())
      console.log(`  ${ancho.padEnd(8)} a) columna 2 ${antes[1]} -> ${tras[1]} px al soltar fuera · despues de mover sin boton ${despues[1]} · orden ${ordenAntes === (await orden()) ? "igual" : "CAMBIO"} · texto «${texto}»`)
      if (despues[1] !== tras[1]) falla(`a) la columna siguio al mouse despues de soltar fuera (${tras[1]} -> ${despues[1]})`)
      if (tras[1] < 72) falla(`a) la columna quedo de ${tras[1]} px, debajo del minimo`)
      if (ordenAntes !== (await orden())) falla("a) el arrastre ordeno la columna")
      if (texto) falla(`a) quedo texto seleccionado «${texto}»`)
      // Un clic suelto en el asa tampoco ordena.
      await asa.click()
      if (ordenAntes !== (await orden())) falla("a) un clic en el asa ordeno la columna")
    }
  }
  // ── b) BUSCAR VARIOS ──
  for (const texto of ["ABCD11, ABCD12", "ABCD11 ABCD12", "ABCD11"]) {
    await buscador.fill(texto)
    await p.waitForTimeout(900)
    const f = await filas()
    const suma = (await contador("online")) + (await contador("offline")) + (await contador("nunca"))
    const coinciden = await p.locator('[data-prueba="busqueda-coincidencias"]').first().textContent().catch(() => "")
    console.log(`  ${ancho.padEnd(8)} b) «${texto}»: tabla [${f.join(",")}] · contadores suman ${suma} · el buscador dice ${coinciden}`)
    const esperadas = texto === "ABCD11" ? 1 : 2
    if (f.length !== esperadas) falla(`b) «${texto}»: la tabla tiene ${f.length} y son ${esperadas}`)
    if (suma !== f.length) falla(`b) «${texto}»: los contadores suman ${suma} y la tabla tiene ${f.length}`)
    if (Number(coinciden) !== f.length) falla(`b) «${texto}»: el buscador dice «${coinciden}» y la tabla tiene ${f.length}`)
  }
  await p.locator("main button").filter({ hasText: "×" }).first().click().catch(() => buscador.fill(""))
  await p.waitForTimeout(900)
  if ((await filas()).length !== 2) falla(`b) limpiar: la tabla tiene ${(await filas()).length}`)
  // ── c) VER TODOS ──
  {
    await buscador.fill("ABCD11")
    await p.waitForTimeout(900)
    await p.locator("main tbody tr[data-activo-id]").first().click().catch(() => {})
    await p.waitForTimeout(400)
    await p.getByRole("button", { name: /Ver todos los activos/ }).first().click()
    await p.waitForTimeout(1500)
    const f = await filas()
    const texto = await buscador.inputValue()
    const seleccionada = await p.evaluate(() => [...document.querySelectorAll("tr[data-activo-id]")].some((tr) => /fff7ed/.test(tr.className)))
    const enMapa = await p.evaluate(() => {
      const mapa = document.querySelector(".leaflet-container")?.getBoundingClientRect()
      if (!mapa) return -1
      return [...document.querySelectorAll(".leaflet-marker-icon")].filter((m) => {
        const r = m.getBoundingClientRect()
        return r.width > 0 && r.left >= mapa.left && r.right <= mapa.right && r.top >= mapa.top && r.bottom <= mapa.bottom
      }).length
    })
    console.log(`  ${ancho.padEnd(8)} c) Ver todos: tabla [${f.join(",")}] · buscador «${texto}» · seleccion ${seleccionada} · marcadores a la vista ${enMapa}`)
    if (f.length !== 2 || texto || seleccionada) falla(`c) Ver todos: ${f.length} filas, buscador «${texto}», seleccion ${seleccionada}`)
    if (enMapa !== -1 && enMapa < 2) falla(`c) el mapa no encuadra a los dos (${enMapa} a la vista)`)
  }
  if (errores.length) falla(errores.join(" | "))
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK flota_tabla")
