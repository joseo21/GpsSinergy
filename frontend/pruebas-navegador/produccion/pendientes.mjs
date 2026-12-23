/*
 * LA LISTA DE PENDIENTES EN /arreglos-pendientes (11-12-2026), de solo
 * lectura: sin clave 401; con clave la pagina DIBUJA la lista (su
 * JavaScript corre bajo el CSP de nginx), cada resuelto del JSON sale tachado y
 * ningun pedido sale a otro servidor. No toca nada: no marca, no guarda.
 *
 *     PENDIENTES=1 GUION=pendientes.mjs ./pruebas-navegador/produccion/verificar.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

const BASE = process.env.BASE_URL || "https://gps.sinergychile.cl"
const nav = await firefox.launch()

const sin = await nav.newContext()
const r401 = await (await sin.newPage()).goto(`${BASE}/arreglos-pendientes`)
console.log(`  sin clave: ${r401.status()}`)
assert.equal(r401.status(), 401, "sin clave da 401")
await sin.close()

const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 },
  httpCredentials: { username: process.env.PENDIENTES_USUARIO, password: process.env.PENDIENTES_CLAVE } })
// Cada carga parte en la vista por defecto: la elegida se recuerda en el navegador.
await ctx.addInitScript(() => { try { localStorage.removeItem("sinergy-pendientes-vista-2026-12-23") } catch { /* sin almacenamiento */ } })
const p = await ctx.newPage()
const errores = []
const ajenos = []
p.on("pageerror", (e) => errores.push(String(e)))
p.on("console", (m) => { if (m.type() === "error") errores.push(m.text()) })
p.on("request", (r) => { if (!r.url().startsWith(BASE) && !/^(data|blob):/.test(r.url())) ajenos.push(r.url()) })
for (const ruta of ["/arreglos-pendientes", "/arreglos-pendientes/"]) {
  const r = await p.goto(`${BASE}${ruta}`, { waitUntil: "load" })
  await p.locator(".module").first().waitFor({ timeout: 15000 })
  // La lista es COMPARTIDA desde el 14-12-2026: la verdad es el servidor.
  await p.waitForFunction(() => /Guardado en el servidor/.test(document.getElementById("status").textContent), null, { timeout: 15000 })
  const datos = await (await p.request.get(`${BASE}/arreglos-pendientes/datos`)).json()
  // DESDE EL 23-12-2026 ABRE EN «Errores · Abiertos»: los resueltos no se ven
  // hasta elegir «Todos» (o «Resueltos»). Se miden las dos cosas.
  const errores = datos.lista.modules.flatMap((x) => x.tasks).filter((t) => t.kind !== "funcion")
  const abiertosVistos = await p.evaluate(() => document.querySelectorAll("#list .row").length)
  assert.equal(abiertosVistos, errores.filter((t) => !t.done).length, "por defecto se ven los errores ABIERTOS")
  assert.equal(await p.evaluate(() => document.querySelectorAll("#list .row.done").length), 0, "y ningún resuelto")
  await p.locator("button[data-estado=todos]").click()
  const m = await p.evaluate(() => ({
    titulo: document.title,
    cuenta: document.getElementById("count").textContent,
    modulos: document.querySelectorAll("#list .module").length,
    filas: document.querySelectorAll("#list .row").length,
    tachados: [...document.querySelectorAll("#list .row.done .task-text")].map((t) => t.value.slice(0, 70)),
  }))
  m.resueltos = errores.filter((t) => t.done).length
  console.log(`  ${ruta}: ${r.status()} · servidor version ${datos.version}, usuario ${datos.usuario} · «${m.titulo}» · ${m.cuenta} · ${m.filas} filas en ${m.modulos} bloques · tachados ${m.tachados.length}`)
  for (const t of m.tachados) console.log(`      ✓ ${t}`)
  assert.equal(r.status(), 200)
  assert.ok(m.filas > 50, "la lista se dibujo")
  assert.equal(m.tachados.length, m.resueltos, "cada resuelto del servidor sale tachado")
  assert.equal(r.headers()["x-robots-tag"], "noindex, nofollow")
  assert.equal(r.headers()["cache-control"], "no-store")
}
console.log(`  errores de consola: ${errores.length ? errores.join(" | ") : "ninguno"} · pedidos a otros servidores: ${ajenos.length ? ajenos.join(", ") : "ninguno"}`)
assert.deepEqual(errores, [])
assert.deepEqual(ajenos, [])
await nav.close()
console.log("  OK: la lista se publica con clave, se dibuja y no llama a nadie")
