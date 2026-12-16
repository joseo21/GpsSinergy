/*
 * TRES DE CONFIGURACION (16-12-2026), en 1.440, 1.024, zoom 125/150 % y
 * telefono:
 *
 *   LIMITES      «Restablecer valores» en consumo se activa cuando algo difiere
 *                del valor de la plataforma, pregunta cuantos y cuales, y al
 *                guardar manda `litrosHora: null`
 *   ETIQUETAS    la busqueda es la de Flota: patente con o sin guion, en
 *                minusculas, por IMEI, varias separadas por coma, y dice
 *                cuantos activos coinciden; el editor encuentra con guion
 *   LIMPIAR      en Variables, activo con busqueda o con una variable elegida,
 *                y deja la lista completa; en Alertas y reglas, apagado sin
 *                filtros y activo con uno
 *
 *     SPEC=configuracion_tres.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
  .filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const VARIABLES = [
  { id: 1, clave: "estado_vehiculo", etiqueta: "Estado del vehículo", unidad: "", activa: true,
    formula: 'out["estado_vehiculo"] = "Apagado" if var["ignition"] == 0 else "Encendido"',
    alcance: "equipos", modelos: [], equipos: [85, 86], destino: "informe", versiones: 2,
    actualizadoPor: "Plataforma", mostrarEnDetalle: true, tabla: null },
  { id: 2, clave: "litros_usados", etiqueta: "Litros usados", unidad: "L", activa: false,
    formula: 'out["litros_usados"] = var["fuel_used"] / 1000',
    alcance: "equipos", modelos: [], equipos: [85], destino: "informe", versiones: 1,
    actualizadoPor: "Plataforma", mostrarEnDetalle: true, tabla: null },
]
const nav = await firefox.launch()
const fallas = []
for (const [ancho, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${ancho}: ${t}`)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  const preguntas = []
  p.on("dialog", (d) => { preguntas.push(d.message()); d.accept().catch(() => {}) })
  const puts = []
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request(); const u = new URL(q.url())
    const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
    if (q.method() === "PUT") { puts.push({ ruta: u.pathname, cuerpo: JSON.parse(q.postData() || "{}") }); return json({}) }
    const base = para(q.url(), q.postData())
    if (q.method() === "GET" && u.pathname === "/api/variables-calculadas") return json({ ...base, variables: VARIABLES })
    return json(base)
  })
  const ir = async (ruta) => { const go = () => p.goto(`${BASE}/app/company-001/${ruta}`, { waitUntil: "networkidle" }); await go().catch(go); await p.waitForTimeout(1200) }

  // ── a) LIMITES ──
  try {
    await ir("configuracion/limites")
    await p.locator('[data-prueba="limites-pestana-consumo"]').click()
    await p.locator('[data-prueba="limite-tipo-truck"]').click()
    const campo = p.locator('[data-prueba="limite-campo"]')
    await campo.click(); await campo.press("Control+a"); await campo.type("5"); await campo.press("Tab")
    const boton = p.locator('[data-prueba="limites-restablecer"]')
    if (await boton.isDisabled()) falla("Límites: «Restablecer valores» deshabilitado con dos valores distintos de fábrica")
    await boton.click(); await p.waitForTimeout(300)
    const pregunta = preguntas.at(-1) || ""
    if (!/Se restablecerán 2 valores a los de fábrica/.test(pregunta) || !/Auto: 1,2 → 1 L\/h/.test(pregunta) || !/Camión: 5 → 3,49 L\/h/.test(pregunta))
      falla(`Límites: la pregunta dice «${pregunta.replace(/\n/g, " / ")}»`)
    if (!(await boton.isDisabled())) falla("Límites: después de restablecer sigue activo")
    puts.length = 0
    await p.locator('[data-prueba="limites-guardar"]').click(); await p.waitForTimeout(800)
    if (JSON.stringify(puts) !== JSON.stringify([{ ruta: "/api/combustible/car", cuerpo: { litrosHora: null } }]))
      falla(`Límites: guardar mandó ${JSON.stringify(puts)}`)
    console.log(`  ${ancho.padEnd(9)} Límites: «${pregunta.split("\n")[0]}» y guardar manda litrosHora null al auto`)
  } catch (e) { falla(`Límites: ${String(e.message).split("\n")[0]}`) }

  // ── b) ETIQUETAS ──
  try {
    await ir("configuracion/etiquetas")
    const general = p.locator('input[aria-label="Buscar etiqueta o activo"]')
    const casos = [["ABCD11", 1], ["abcd11", 1], ["ABCD-11", 1], ["865124072000001", 1], ["ABCD11, ABCD12", 2], ["abcd-11 abcd-12", 2], ["camión", 2], ["ZZZZ99", 0]]
    const malos = []
    for (const [q, n] of casos) {
      await general.fill(q); await p.waitForTimeout(400)
      const dice = await p.locator('[data-prueba="etiquetas-coinciden"]').innerText()
      if (!dice.startsWith(`${n} de 2 activos coinciden`)) malos.push(`«${q}» → «${dice}»`)
    }
    await general.fill("abcd-11"); await p.waitForTimeout(400)
    const filas = await p.locator(".tags-assets-table tbody tr").count()
    if (filas !== 1) malos.push(`«abcd-11»: ${filas} activos asignados a la vista`)
    await general.fill("")
    // El editor: buscar con guion encuentra.
    await p.locator('[data-prueba="etiqueta-nueva"]').click(); await p.waitForTimeout(500)
    await p.locator('input[aria-label="Buscar activos de la etiqueta"]').fill("abcd-12"); await p.waitForTimeout(500)
    const enEditor = await p.locator('[role="table"][aria-label="Activos disponibles"] label').filter({ visible: true }).allInnerTexts()
    if (enEditor.length !== 1 || !/ABCD12|Camión 2/.test(enEditor[0])) malos.push(`editor «abcd-12»: ${enEditor.length} (${enEditor.join(" | ").slice(0, 80)})`)
    await p.keyboard.press("Escape")
    if (malos.length) falla(`Etiquetas: ${malos.join(" · ")}`)
    else console.log(`  ${ancho.padEnd(9)} Etiquetas: ${casos.length} búsquedas con su cuenta, y el editor con guion`)
  } catch (e) { falla(`Etiquetas: ${String(e.message).split("\n")[0]}`) }

  // ── c) LIMPIAR FILTROS ──
  try {
    await ir("configuracion/variables")
    const limpiar = p.locator('[data-prueba="variables-limpiar"]')
    if (!(await limpiar.isDisabled())) falla("Variables: «Limpiar filtros» activo sin filtros")
    await p.locator('input[aria-label="Buscar variable o señal"]').fill("litros"); await p.waitForTimeout(300)
    const conBusqueda = await p.locator("article.variable-console").count()
    if (await limpiar.isDisabled()) falla("Variables: «Limpiar filtros» apagado con búsqueda")
    await limpiar.click(); await p.waitForTimeout(300)
    const despues = await p.locator("article.variable-console").count()
    await p.locator('select[aria-label="Elegir variable"]').selectOption({ label: "estado_vehiculo" }); await p.waitForTimeout(500)
    if (await limpiar.isDisabled()) falla("Variables: «Limpiar filtros» bloqueado con una variable elegida")
    await limpiar.click(); await p.waitForTimeout(500)
    const alfinal = await p.locator("article.variable-console").count()
    if (!(conBusqueda === 1 && despues === 2 && alfinal === 2)) falla(`Variables: con búsqueda ${conBusqueda}, después ${despues}, tras la variable elegida ${alfinal}`)
    await ir("configuracion/alertas")
    const lr = p.locator('[data-prueba="reglas-limpiar"]')
    const apagado = await lr.isDisabled()
    await p.locator('[data-prueba="buscar-regla"]').fill("exceso"); await p.waitForTimeout(300)
    const activo = !(await lr.isDisabled())
    await lr.click(); await p.waitForTimeout(300)
    const vacio = (await p.locator('[data-prueba="buscar-regla"]').inputValue()) === ""
    if (!(apagado && activo && vacio)) falla(`Reglas: sin filtro ${apagado ? "apagado" : "ACTIVO"}, con filtro ${activo ? "activo" : "APAGADO"}, limpia ${vacio}`)
    else console.log(`  ${ancho.padEnd(9)} Limpiar: Variables (búsqueda ${conBusqueda}→${despues}, variable elegida → lista) y Reglas (apagado/activo/limpia)`)
  } catch (e) { falla(`Limpiar: ${String(e.message).split("\n")[0]}`) }

  if (errores.length) falla(errores.join(" | "))
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log(`OK configuracion_tres (${ANCHOS.length} anchos)`)
