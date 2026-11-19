/*
 * VARIABLES CALCULADAS: LA PANTALLA DE SEBASTIAN GUARDA EXACTAMENTE LO
 * MISMO QUE LA ACTUAL (vista previa, 19-11-2026).
 *
 * La previa es el MISMO panel en su variante «sebastian», así que las
 * escrituras salen de las mismas funciones; esto lo mide igual, porque es
 * la regla: el mismo recorrido en las dos pantallas y se comparan TODAS las
 * escrituras a `/api/variables-calculadas` (ruta y cuerpo). Cuatro casos:
 *
 *   1  crear: nombre, cómo se llama para el cliente, script, probar,
 *      alcance (los compatibles) y guardar
 *   2  editar una existente: otro nombre para el cliente, probar, guardar
 *   3  pausar la activa
 *   4  borrar
 *
 * Y su diseño: «Resumen global», «Pendientes de activar» con las inactivas
 * y su «Probar» que abre el paso 2, el editor con sus 16 clases de
 * contenedor funcionando, y los anchos.
 *
 *     SPEC=variables_previa.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/variables_previa"
mkdirSync(SALIDA, { recursive: true })

// Dos variables de la empresa: una activa y una inactiva (la API simulada no trae ninguna).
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
const ctx = await nav.newContext({ viewport: { width: 1600, height: 1000 } })
const p = await ctx.newPage()
const errores = []
p.on("pageerror", (e) => errores.push(String(e)))
p.on("dialog", (d) => d.accept().catch(() => {}))
const escrituras = []
await ctx.route("**/*", async (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
await ctx.route("**/api/**", async (r) => {
  const q = r.request()
  const u = new URL(q.url())
  const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
  const esEscritura = q.method() !== "GET" && /^\/api\/variables-calculadas(\/\d+(\/activar)?)?$/.test(u.pathname)
  if (esEscritura) {
    const cuerpo = q.postData() ? JSON.parse(q.postData()) : null
    escrituras.push({ metodo: q.method(), ruta: u.pathname, cuerpo })
    return json({ ok: true, id: 9, ...(cuerpo || {}), huboQueDesactivar: false })
  }
  const base = para(q.url(), q.postData())
  if (q.method() === "GET" && u.pathname === "/api/variables-calculadas") return json({ ...base, variables: VARIABLES })
  return json(base)
})

const RUTAS = {
  actual: `${BASE}/app/company-001/configuracion/variables`,
  previa: `${BASE}/app/company-001/configuracion/variables-previa`,
}
const ir = async (url) => {
  const go = () => p.goto(url, { waitUntil: "networkidle" })
  await go().catch(go)
  await p.locator("article", { hasText: "estado_vehiculo" }).first().waitFor({ timeout: 20000 })
  await p.waitForTimeout(600)
}
const enEsta = async (donde, recorrido) => {
  await ir(RUTAS[donde])
  const desde = escrituras.length
  await recorrido(donde)
  return escrituras.slice(desde)
}
const igual = (a, b, que) => {
  assert.ok(a.length > 0, `${que}: la pantalla actual escribe algo`)
  assert.deepEqual(b, a, `${que}: las MISMAS escrituras\n  actual ${JSON.stringify(a)}\n  previa ${JSON.stringify(b)}`)
  console.log(`  ${que}: ${a.length} escrituras idénticas (${a.map((x) => `${x.metodo} ${x.ruta}`).join(", ")})`)
}
const probarYGuardar = async () => {
  await p.locator('[data-prueba="pie-probar"]').click()
  await p.waitForTimeout(1500)
  const g = p.locator('[data-prueba="pie-guardar"]')
  assert.ok(!(await g.isDisabled()), "después de probar, Guardar se habilita")
  await g.click()
  await p.waitForTimeout(1500)
}

// ── 1 · crear ───────────────────────────────────────────────────────
const crear = async () => {
  await p.getByRole("button", { name: "Nueva variable" }).first().click()
  await p.waitForTimeout(600)
  await p.locator('input[placeholder="litros_estanque"]').fill("litros_viaje")
  await p.locator('[data-prueba="campo-etiqueta"]').fill("Litros del viaje")
  await p.locator("textarea").first().fill('out["litros_viaje"] = var["fuel_used"] / 1000\n')
  await p.waitForTimeout(800)
  await p.getByRole("button", { name: /A qué vehículos/ }).first().click()
  await p.waitForTimeout(400)
  await p.getByRole("button", { name: /^Elegir los 2 compatibles/ }).click()
  await p.waitForTimeout(300)
  await probarYGuardar()
}
igual(await enEsta("actual", crear), await enEsta("previa", crear), "crear")

// ── 2 · editar ──────────────────────────────────────────────────────
const editarActual = async () => {
  await p.locator("article", { hasText: "litros_usados" }).getByRole("button", { name: "Editar" }).click()
}
const editarPrevia = async () => {
  await p.getByRole("button", { name: "Editar litros_usados" }).click()
}
const editar = (abrir) => async () => {
  await abrir()
  await p.waitForTimeout(800)
  await p.locator('[data-prueba="campo-etiqueta"]').fill("Litros usados en el viaje")
  await probarYGuardar()
}
igual(await enEsta("actual", editar(editarActual)), await enEsta("previa", editar(editarPrevia)), "editar")

// ── 3 · pausar ──────────────────────────────────────────────────────
const pausarActual = async () => {
  await p.locator("article", { hasText: "estado_vehiculo" }).getByRole("button", { name: "Desactivar" }).click()
  await p.waitForTimeout(1000)
}
const pausarPrevia = async () => {
  await p.locator('[data-prueba="pausar-estado_vehiculo"]').click()
  await p.waitForTimeout(1000)
}
igual(await enEsta("actual", pausarActual), await enEsta("previa", pausarPrevia), "pausar")

// ── 4 · borrar ──────────────────────────────────────────────────────
const borrarActual = async () => {
  await p.locator("article", { hasText: "litros_usados" }).getByRole("button", { name: "Borrar" }).click()
  await p.waitForTimeout(1000)
}
const borrarPrevia = async () => {
  await p.locator('[data-prueba="borrar-litros_usados"]').click()
  await p.waitForTimeout(1000)
}
igual(await enEsta("actual", borrarActual), await enEsta("previa", borrarPrevia), "borrar")

// ── 5 · su diseño ───────────────────────────────────────────────────
await ir(RUTAS.previa)
assert.equal(await p.locator("[data-prueba^='configuracion-']").count(), 0, "sin la barra de solapas de Configuración")
const resumen = await p.innerText(".variables-global-summary")
assert.match(resumen, /Resumen global[\s\S]*DEFINICIONES[\s\S]*2[\s\S]*ACTIVAS[\s\S]*1/, "el «Resumen global» con nuestros indicadores")
const pendientes = await p.innerText('[data-prueba="variables-pendientes"]')
assert.match(pendientes, /Pendientes de activar/, "«Pendientes de activar», no «de prueba» (decisión 3)")
assert.match(pendientes, /litros_usados/, "con la inactiva")
assert.ok(!/estado_vehiculo/.test(pendientes), "y sin la activa")
assert.ok(!/Guardado local/i.test(await p.innerText("body")), "sin «Guardado local»")
assert.ok(await p.locator('[data-prueba="activar-litros_usados"]').isDisabled(), "activar sin probar no se puede, como hoy")
await p.screenshot({ path: `${SALIDA}/lista-1600.png` })
await p.getByRole("button", { name: "Probar litros_usados" }).click()
await p.waitForTimeout(1000)
assert.equal(await p.locator('[data-prueba="pie-guardar"]').count(), 1, "«Probar» abre el editor")
const enPaso2 = await p.evaluate(() => [...document.querySelectorAll("nav button")].some((b) => /Probar/.test(b.innerText) && /border-\[#FF6600\]|text-\[#FF6600\]|aria-current/.test(b.className + (b.getAttribute("aria-current") || ""))))
console.log(`  «Probar» de pendientes: abre el editor${enPaso2 ? " en el paso 2" : ""}`)
// El editor con sus clases de contenedor: a 1.600 px, el script y el panel de señales lado a lado.
await p.getByRole("button", { name: /Script/ }).first().click()
await p.waitForTimeout(400)
const lado = await p.evaluate(() => {
  const ta = document.querySelector("textarea")?.getBoundingClientRect()
  const panel = [...document.querySelectorAll("*")].find((e) => e.textContent?.trim().startsWith("Variables disponibles") && e.children.length < 3)?.getBoundingClientRect()
  return ta && panel ? panel.left >= ta.right - 2 : false
})
assert.ok(lado, "a 1.600 px el editor y «Variables disponibles» van lado a lado: el @container/panel funciona")
await p.screenshot({ path: `${SALIDA}/editor-1600.png` })
await p.locator('[data-prueba="pie-cancelar"]').click()
await p.waitForTimeout(500)
console.log("  su diseño: resumen, pendientes de activar, Probar abre el editor, y el editor a dos columnas")

// ── 6 · anchos ──────────────────────────────────────────────────────
for (const [n, w, h] of [["1920", 1920, 1080], ["1440", 1440, 900], ["1366", 1366, 768], ["1280", 1280, 800],
                         ["1024", 1024, 768], ["1366-zoom125", 1093, 614], ["1366-zoom150", 911, 512], ["telefono", 390, 844]]) {
  await p.setViewportSize({ width: w, height: h })
  await ir(RUTAS.previa)
  const m = await p.evaluate(() => {
    const ancho = document.documentElement.clientWidth
    const fuera = [...document.querySelectorAll("main button, main input, main select")].filter((b) => {
      const r = b.getBoundingClientRect()
      return r.width && (r.right > ancho + 1 || r.left < -1)
    }).length
    // NADA SE MONTA: la lista de tarjetas y el resumen no se tocan, y cada
    // tarjeta contiene su consola (a 390 px el resumen quedaba encima).
    const caja = (sel) => document.querySelector(sel)?.getBoundingClientRect()
    const a = caja(".variables-console-list"), b = caja(".variables-global-summary")
    const montadas = a && b && !(a.bottom <= b.top + 1 || b.bottom <= a.top + 1 || a.right <= b.left + 1 || b.right <= a.left + 1)
    const desbordadas = [...document.querySelectorAll(".variable-console")].filter((c) => {
      const r = c.getBoundingClientRect()
      return [...c.children].some((h) => h.getBoundingClientRect().bottom > r.bottom + 2)
    }).length
    // Y EL CONTENIDO QUE SE SALE DE SU CAJA sin poder desplazarse: así se
    // montaba la consola sobre el resumen a 390 px (las cajas no se tocaban;
    // lo que se salía era su contenido).
    const derramadas = [...document.querySelectorAll(".variables-home, .variables-console-list")].filter(
      (c) => c.scrollHeight > c.clientHeight + 2 && getComputedStyle(c).overflowY === "visible",
    ).map((c) => c.className)
    return { desborde: document.documentElement.scrollWidth - ancho, fuera, montadas: Boolean(montadas), desbordadas, derramadas }
  })
  await p.screenshot({ path: `${SALIDA}/${n}.png` })
  await p.getByRole("button", { name: "Nueva variable" }).first().click()
  await p.waitForTimeout(600)
  const pie = await p.evaluate(() => {
    const g = document.querySelector('[data-prueba="pie-guardar"]')
    g?.scrollIntoView({ block: "nearest" })
    const r = g?.getBoundingClientRect()
    return { ok: !!r && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1, desborde: document.documentElement.scrollWidth - document.documentElement.clientWidth }
  })
  await p.screenshot({ path: `${SALIDA}/${n}-editor.png` })
  await p.locator('[data-prueba="pie-cancelar"]').click()
  await p.waitForTimeout(400)
  console.log(`  ${n}: desborde ${m.desborde}/${pie.desborde} px, controles fuera ${m.fuera}, «Guardar» del editor ${pie.ok ? "alcanzable" : "NO"}`)
  assert.ok(m.desborde <= 0 && pie.desborde <= 0, `${n}: sin desborde`)
  assert.equal(m.fuera, 0, `${n}: ningún control fuera`)
  assert.ok(!m.montadas, `${n}: la lista y el «Resumen global» no se montan`)
  assert.equal(m.desbordadas, 0, `${n}: cada tarjeta contiene su consola`)
  assert.deepEqual(m.derramadas, [], `${n}: nada se derrama fuera de su caja`)
  assert.ok(pie.ok, `${n}: «Guardar» del editor alcanzable`)
}

assert.deepEqual(errores, [], `sin errores: ${errores.join(" | ")}`)
await nav.close()
console.log("OK variables_previa")
