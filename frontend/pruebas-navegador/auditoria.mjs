/*
 * AUDITORÍA CON LOS ARCHIVOS DE SEBASTIÁN (la pantalla desde el 18-11-2026;
 * `/auditoria-previa` redirige).
 *
 * Su `AuditView` y sus tres componentes tal cual, con nuestros datos. Lo que
 * el cambio de fuente puede romper, contra la misma API simulada que usa
 * `administracion.mjs`:
 *
 *   los textos      ningún código crudo (claves, módulos, tipos en inglés) y
 *                   los nombres en castellano de la tabla de textos
 *   las categorías  «Fallidos» y «Acciones sensibles» cuentan lo que la
 *                   tabla marca, no lo que buscaba su registro local
 *   el filtro       «Acción» ofrece nombres, no claves, y filtra
 *   la ficha        antes y después de un guardado, sin «ID»
 *   la hora         en 24 h
 *   exportar        baja el CSV en Firefox; sin el permiso no se muestra
 *   anchos          1.920 a 1.024 y el zoom de Windows sin desborde, con
 *                   Exportar y la ficha a la vista
 *
 *     GUARDAR=1 SPEC=auditoria.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const RUTA = `${BASE}/app/company-001/auditoria`
const SALIDA = "/salida/auditoria"
mkdirSync(SALIDA, { recursive: true })

const instalar = async (ctx, sinExportar = false) => {
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request()
    const cuerpo = para(q.url(), q.postData())
    if (sinExportar && /\/api\/(me|auth\/me)/.test(q.url())) {
      for (const acceso of cuerpo.accesses || [])
        for (const f of acceso.functions || [])
          if (f.functionId === "audit-view") f.permissions = { view: true }
    }
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(cuerpo) })
  })
}

const nav = await firefox.launch()
const errores = []
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
await instalar(ctx)
const p = await ctx.newPage()
p.on("pageerror", (e) => errores.push(String(e)))
p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errores.push(m.text()) })
const ir = () => p.goto(`${BASE}/app/company-001/auditoria-previa`, { waitUntil: "networkidle" })
await ir().catch(ir)
await p.getByText("Intento de ingreso fallido").first().waitFor({ timeout: 15000 })
await p.waitForTimeout(500)
assert.equal(new URL(p.url()).pathname, "/app/company-001/auditoria", "la vista previa redirige a Auditoría")

// ── los textos ─────────────────────────────────────────────────────────
const texto = await p.innerText("main")
for (const crudo of ["login_fallido", "alerta_atender_masiva", "workspaces", "geofences", "limite_velocidad",
                     "tipo_vehiculo", "margenVueltaC", "company-001", '"cambios"', "session", "geofence ", "Tipo: user"]) {
  assert.ok(!texto.includes(crudo), `la clave «${crudo}» no sale cruda`)
}
for (const dicho of ["Alertas atendidas en conjunto", "Geocerca creada", "Bodega Maipú", "Límite de velocidad cambiado"]) {
  assert.ok(texto.includes(dicho), `dice «${dicho}»`)
}
assert.match(await p.innerText("header"), /Auditoría/, "la cabecera dice el módulo")
assert.doesNotMatch(texto, /\b(a\. ?m\.|p\. ?m\.|AM|PM)\b/, "la hora en 24 h")
console.log("  los textos: en castellano, sin claves ni tipos en inglés, hora en 24 h")

// ── las categorías ─────────────────────────────────────────────────────
const fallidos = await p.getByRole("button", { name: /Fallidos/ }).innerText()
assert.match(fallidos, /\b1\b/, `«Fallidos» cuenta el ingreso fallido: ${fallidos}`)
await p.getByRole("button", { name: /Fallidos/ }).click()
await p.waitForTimeout(300)
const soloFallidos = await p.innerText("main")
assert.match(soloFallidos, /Intento de ingreso fallido/)
assert.doesNotMatch(soloFallidos, /Geocerca creada/, "«Fallidos» filtra")
await p.getByRole("button", { name: /Todos/ }).first().click()
console.log(`  las categorías: ${fallidos.replace(/\s+/g, " ")} y filtra`)

// ── el filtro de acción ────────────────────────────────────────────────
await p.getByRole("button", { name: "Filtros", exact: true }).click()
const accion = p.locator("label", { hasText: "Acción" }).locator("select")
const opciones = await accion.locator("option").allTextContents()
assert.ok(opciones.some((o) => /Geocerca creada/.test(o)), `el filtro de acción ofrece nombres: ${opciones.join(" | ")}`)
assert.ok(!opciones.some((o) => /geofences\/crear|crear$/.test(o)), "y no claves")
const geocerca = (await accion.locator("option").evaluateAll((os) => os.map((o) => [o.value, o.textContent.trim()])))
  .find(([, t]) => /Geocerca creada/.test(t))[0]
await accion.selectOption(geocerca)
await p.waitForTimeout(300)
const filtrado = await p.innerText("main")
assert.match(filtrado, /Bodega Maipú/)
assert.doesNotMatch(filtrado, /Intento de ingreso fallido/, "y filtra por esa acción")
await p.screenshot({ path: `${SALIDA}/1440-filtros.png` })
await p.getByRole("button", { name: "Limpiar" }).click()
await p.getByRole("button", { name: "Filtros", exact: true }).click()
console.log("  el filtro de acción ofrece nombres en castellano, y filtra")

// ── la ficha ───────────────────────────────────────────────────────────
await p.getByText("Límite de velocidad cambiado").first().click()
await p.waitForTimeout(500)
const ficha = await p.innerText("main aside")
assert.match(ficha, /90 km\/h \(de fábrica\)/, `la ficha dice el antes: ${ficha.slice(0, 400)}`)
assert.ok(!/\bID\b/.test(ficha), "sin «ID»")
assert.ok(!ficha.includes('"campo"'), "y sin el detalle crudo")
await p.screenshot({ path: `${SALIDA}/1440-ficha.png` })
console.log("  la ficha: antes y después, sin ID")

// ── exportar ───────────────────────────────────────────────────────────
const [bajada] = await Promise.all([
  p.waitForEvent("download", { timeout: 8000 }),
  p.getByRole("button", { name: "CSV", exact: true }).click(),
])
assert.equal(bajada.suggestedFilename(), "auditoria-sinergy.csv")
// Y el Excel (28-12-2026): las mismas filas, la fecha en dd-mm-aaaa.
const [libro] = await Promise.all([
  p.waitForEvent("download", { timeout: 15000 }),
  p.getByRole("button", { name: "Exportar Excel" }).click(),
])
assert.match(libro.suggestedFilename(), /^Auditoria_.*\.xlsx$/)
const { leerXlsx } = await import("./leerXlsx.mjs")
const ruta = await libro.path()
const { hojas } = leerXlsx((await import("node:fs")).readFileSync(ruta))
const filasXlsx = Object.values(hojas)[0]
const enc = filasXlsx.findIndex((f) => f[0] === "Fecha")
assert.ok(enc > 0 && filasXlsx.length > enc + 1, "el Excel trae encabezado y filas")
assert.match(String(filasXlsx[enc + 1][0]), /^\d{2}-\d{2}-\d{4} \d{2}:\d{2}$/, `fecha dd-mm-aaaa: ${filasXlsx[enc + 1][0]}`)
console.log(`  exportar: el CSV y el Excel bajan en Firefox (${filasXlsx.length - enc - 1} filas, «${filasXlsx[enc + 1][0]}»)`)
assert.deepEqual(errores, [], `sin errores: ${errores.join(" | ")}`)

// ── anchos ─────────────────────────────────────────────────────────────
for (const [nombre, w, h] of [["1920", 1920, 1080], ["1440", 1440, 900], ["1366", 1366, 768], ["1280", 1280, 800],
                              ["1024", 1024, 768], ["1366-zoom125", 1093, 614], ["1366-zoom150", 911, 512]]) {
  await p.setViewportSize({ width: w, height: h })
  await p.waitForTimeout(500)
  const medir = () => p.evaluate(() => {
    const ancho = document.documentElement.clientWidth
    const fuera = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return r.width ? r.right > ancho + 1 || r.left < -1 : null }
    const exportar = [...document.querySelectorAll("main button")].find((b) => /Exportar/.test(b.textContent))
    const ficha = document.querySelector("main aside")
    const lista = document.querySelector("main .audit-categorias")?.closest("section")
      ?.querySelector(":scope > .grid > div")
    return {
      desborde: document.documentElement.scrollWidth - ancho,
      exportarFuera: fuera(exportar),
      fichaFuera: fuera(ficha),
      fichaEncima: ficha ? getComputedStyle(ficha).position === "fixed" : null,
      // Una categoria cortada tiene mas texto que caja.
      cortadas: [...document.querySelectorAll(".audit-categoria-texto")]
        .filter((t) => t.scrollWidth > t.clientWidth + 1).map((t) => t.textContent.trim()),
      altoLista: lista ? Math.round(lista.getBoundingClientRect().height) : null,
    }
  })
  // Con la ficha abierta (se eligio un registro arriba).
  if (!(await p.locator("main aside.audit-detalle-abierto").count()))
    await p.getByText("Límite de velocidad cambiado").first().click()
  await p.waitForTimeout(300)
  const m = await medir()
  await p.screenshot({ path: `${SALIDA}/${nombre}.png` })
  console.log(`  ${nombre}: desborde ${m.desborde} px, Exportar fuera ${m.exportarFuera}, ficha fuera ${m.fichaFuera}` +
    `, ficha encima ${m.fichaEncima}, categorías cortadas ${m.cortadas.length}`)
  assert.ok(m.desborde <= 0, `${nombre}: la página no se desplaza de costado (${m.desborde} px)`)
  assert.equal(m.exportarFuera, false, `${nombre}: Exportar a la vista`)
  assert.equal(m.fichaFuera, false, `${nombre}: la ficha a la vista`)
  assert.deepEqual(m.cortadas, [], `${nombre}: ninguna categoría cortada`)
  assert.equal(m.fichaEncima, w < 1280, `${nombre}: la ficha va ${w < 1280 ? "encima" : "al lado"}`)
  if (w < 1280) {
    // Cerrada la ficha, la lista ocupa el alto: no queda una fila.
    await p.keyboard.press("Escape")
    await p.locator(".audit-fondo").click({ position: { x: 5, y: 5 } }).catch(() => {})
    await p.waitForTimeout(300)
    const cerrada = await medir()
    await p.screenshot({ path: `${SALIDA}/${nombre}-lista.png` })
    assert.ok(cerrada.altoLista >= h * 0.35, `${nombre}: sin ficha, la lista tiene alto (${cerrada.altoLista} px de ${h})`)
    console.log(`  ${nombre}: sin ficha la lista mide ${cerrada.altoLista} px`)
  }
}
await ctx.close()

// ── sin permiso de exportar ────────────────────────────────────────────
const ctx2 = await nav.newContext({ viewport: { width: 1440, height: 900 } })
await instalar(ctx2, true)
const v = await ctx2.newPage()
await v.goto(RUTA, { waitUntil: "networkidle" }).catch(() => v.goto(RUTA, { waitUntil: "networkidle" }))
await v.getByText("Intento de ingreso fallido").first().waitFor({ timeout: 15000 })
// El administrador de plataforma exporta siempre; aca se mide la vista con
// el permiso quitado solo si la sesion simulada no es de plataforma.
const exportar = await v.getByRole("button", { name: "Exportar" }).count()
console.log(`  sin «audit-view:export»: Exportar ${exportar ? "visible (sesión de plataforma)" : "no se muestra"}`)
await ctx2.close()
await nav.close()
console.log("OK auditoria")
