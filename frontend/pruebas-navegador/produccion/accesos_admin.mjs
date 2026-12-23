/*
 * MULTIEMPRESA, PARTE 3, EN PRODUCCION (23-12-2026, autorizado por el usuario).
 *
 * Con la cuenta TEMPORAL `prueba-admin@sinergychile.cl` (Administrador solo de
 * «Empresa de prueba Sinergy» y «Empresa de prueba 2», sin plataforma) sobre
 * `prueba-suspension@sinergychile.cl`, desde la pantalla Usuarios -> Accesos:
 *
 *   1 agregar «Empresa de prueba 2»      la cuenta de prueba la ve (solo lee)
 *   2 cambiarle el rol a Supervisor      lo ve, y no quedan ajustes propios
 *   3 quitarla, con su confirmacion      la cuenta de prueba, con la Flota de
 *                                        esa empresa abierta, ve «Ya no tienes
 *                                        acceso» y despues da 403
 *   4 limpiar los 3 modulos apagados que le quedaron en su empresa
 *   5 Auditoria: los tres cambios con el antes y el despues
 *
 * SOLO DEJA ESCRIBIR LO DE ESTA PRUEBA: los accesos y permisos de user-067 y
 * la sesion. Cualquier otra escritura se aborta y la prueba falla. La cuenta
 * de prueba solo hace GET. Las claves entran por variables y no se imprimen.
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

const BASE = "https://gps.sinergychile.cl"
const SALIDA = "/salida"
const DOS = "company-134"
const SUYA = "company-035"
const OBJETIVO = "user-067"
const fallas = []
const ok = (cond, texto) => {
  console.log(`   ${cond ? "ok   " : "FALLA"} ${texto}`)
  if (!cond) fallas.push(texto)
}
const abortadas = []
const nav = await firefox.launch()

const PERMITIDAS = [
  new RegExp(`^/api/users/${OBJETIVO}/accesos(/${DOS}|/${SUYA})?$`),
  new RegExp(`^/api/users/${OBJETIVO}/permissions$`),
]
const abrir = async (correo, clave, { escribe = false } = {}) => {
  const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.route("**/api/**", (r) => {
    const q = r.request()
    const ruta = new URL(q.url()).pathname
    if (q.method() === "GET" || ruta.startsWith("/api/auth/")) return r.continue()
    if (escribe && PERMITIDAS.some((x) => x.test(ruta))) return r.continue()
    abortadas.push(`${correo.split("@")[0]}: ${q.method()} ${ruta}`)
    return r.abort()
  })
  const p = await ctx.newPage()
  const errores = []
  p.on("console", (m) => m.type() === "error" && errores.push(m.text()))
  p.on("pageerror", (e) => errores.push(String(e)))
  await p.goto(`${BASE}/login`, { waitUntil: "networkidle" })
  await p.locator("input[autocomplete=username]").fill(correo)
  await p.locator("input[autocomplete=current-password]").fill(clave)
  await p.locator("button[type=submit]").click()
  await p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 })
  await p.waitForTimeout(2500)
  return { ctx, p, errores }
}
const accesosDeLaPrueba = async (p) =>
  ((await (await p.request.get(`${BASE}/api/auth/me`)).json()).accesses || []).map((a) => `${a.companyId}:${a.roleName}`)

const admin = await abrir(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD, { escribe: true })
const prueba = await abrir(process.env.PRUEBA_EMAIL, process.env.PRUEBA_PASSWORD)
const A = admin.p
const P = prueba.p

ok((await accesosDeLaPrueba(P)).join() === `${SUYA}:Visualizador`, `al empezar, la cuenta de prueba: ${(await accesosDeLaPrueba(P)).join(", ")}`)

const abrirAccesos = async () => {
  await A.goto(`${BASE}/app/${SUYA}/usuarios`, { waitUntil: "networkidle" })
  await A.locator(`[data-prueba='usuario-${OBJETIVO}']`).waitFor({ timeout: 20000 })
  await A.locator(`[data-prueba='usuario-${OBJETIVO}']`).getByRole("button", { name: "Ver detalle" }).click()
  await A.getByRole("button", { name: "Accesos" }).first().click()
  await A.waitForTimeout(800)
}
const filaDe = (nombre) => A.getByRole("button", { name: new RegExp(nombre) }).filter({ visible: true }).first()

// ── 1 · agregar ───────────────────────────────────────────────────────
await abrirAccesos()
await A.getByPlaceholder("Buscar aplicación o empresa...").fill("Empresa de prueba 2")
await A.getByRole("button", { name: /Empresa de prueba 2/ }).first().click()
await A.locator("[data-prueba='usuario-acceso-agregar']").click()
await A.waitForTimeout(2500)
await A.screenshot({ path: `${SALIDA}/parte3-1-agregado.png` })
ok((await accesosDeLaPrueba(P)).includes(`${DOS}:Visualizador`), `1 · la cuenta de prueba la ve: ${(await accesosDeLaPrueba(P)).join(", ")}`)
ok((await P.request.get(`${BASE}/api/assets?companyId=${DOS}`)).status() === 200, "1 · y Empresa de prueba 2 le responde")

// ── 2 · cambiar el rol ────────────────────────────────────────────────
await filaDe("Empresa de prueba 2").click()
await A.waitForTimeout(600)
await A.getByLabel("Rol del acceso").selectOption({ label: "Supervisor" })
await A.getByRole("button", { name: "Guardar permisos" }).click()
await A.waitForTimeout(2500)
ok((await accesosDeLaPrueba(P)).includes(`${DOS}:Supervisor`), `2 · la cuenta de prueba es Supervisor ahí: ${(await accesosDeLaPrueba(P)).join(", ")}`)
{
  const filas = await (await A.request.get(`${BASE}/api/audit?companyId=${DOS}&modulo=users&accion=permisos`)).json()
  const d = (filas.find((r) => String(r.entityId) === "67") || {}).detail || {}
  const apagados = (d.diferencias || []).find((x) => x.campo === "Módulos apagados")?.despues || []
  ok(d.otorgados === 0 && d.quitados === 0 && apagados.length === 0,
     `2 · y no quedaron ajustes propios: otorgados ${d.otorgados}, quitados ${d.quitados}, módulos apagados ${JSON.stringify(apagados)}`)
}

// ── 3 · quitar, con la cuenta de prueba mirando ───────────────────────
await P.goto(`${BASE}/app/${DOS}/activos`, { waitUntil: "networkidle" })
await P.waitForTimeout(2500)
ok(new URL(P.url()).pathname.startsWith(`/app/${DOS}/`), `3 · la cuenta de prueba está en ${new URL(P.url()).pathname}`)
await A.locator("[data-prueba='usuario-acceso-quitar']").click()
const modal = A.locator("[data-prueba='quitar-acceso']")
await modal.locator("[data-prueba='quitar-acceso-consecuencias']").waitFor({ timeout: 15000 })
const texto = await modal.innerText()
ok(/Empresa de prueba 2/.test(texto) && /Deja de ver la flota/.test(texto), "3 · la confirmación nombra la empresa y lo que implica")
await A.waitForTimeout(400)
await A.screenshot({ path: `${SALIDA}/parte3-3-confirmacion.png` })
await modal.locator("[data-prueba='quitar-acceso-confirmar']").click()
await modal.waitFor({ state: "detached", timeout: 15000 })
let aviso = ""
for (let i = 0; i < 120 && !aviso; i += 1) {
  await P.waitForTimeout(1000)
  aviso = await P.getByText(/Ya no tienes acceso a/).first().innerText().catch(() => "")
}
ok(/Ya no tienes acceso a «Empresa de prueba 2»/.test(aviso), `3 · la cuenta de prueba ve: «${aviso}»`)
ok(new URL(P.url()).pathname.startsWith(`/app/${SUYA}/`), `3 · y queda en su empresa: ${new URL(P.url()).pathname}`)
await P.screenshot({ path: `${SALIDA}/parte3-3-aviso.png` })
ok((await P.request.get(`${BASE}/api/assets?companyId=${DOS}`)).status() === 403, "3 · Empresa de prueba 2 le responde 403")
ok((await accesosDeLaPrueba(P)).join() === `${SUYA}:Visualizador`, `3 · y le queda solo su empresa: ${(await accesosDeLaPrueba(P)).join(", ")}`)

// ── 4 · limpiar los 3 módulos apagados que le quedaron ────────────────
// Elegir otro rol y volver a Visualizador deja la matriz de Visualizador, y
// guardar no manda apagado ningun modulo donde el rol no da nada.
await abrirAccesos()
await filaDe("Empresa de prueba Sinergy").click()
await A.waitForTimeout(600)
await A.getByLabel("Rol del acceso").selectOption({ label: "Operador" })
await A.getByLabel("Rol del acceso").selectOption({ label: "Visualizador" })
await A.getByRole("button", { name: "Guardar permisos" }).click()
await A.waitForTimeout(2500)
{
  const filas = await (await A.request.get(`${BASE}/api/audit?companyId=${SUYA}&modulo=users&accion=permisos`)).json()
  const d = (filas.find((r) => String(r.entityId) === "67") || {}).detail || {}
  const apagados = (d.diferencias || []).find((x) => x.campo === "Módulos apagados")
  ok(apagados && apagados.antes?.length === 3 && apagados.despues?.length === 0,
     `4 · los módulos apagados pasan de ${JSON.stringify(apagados?.antes)} a ${JSON.stringify(apagados?.despues)}`)
}
ok((await accesosDeLaPrueba(P)).join() === `${SUYA}:Visualizador`, `4 · sigue Visualizador: ${(await accesosDeLaPrueba(P)).join(", ")}`)

// ── 5 · Auditoría ─────────────────────────────────────────────────────
{
  const filas = await (await A.request.get(`${BASE}/api/audit?companyId=${DOS}&modulo=users`)).json()
  const de = (accion) => filas.find((r) => r.action === accion && String(r.entityId) === "67" && r.actorName)
  const ag = de("acceso_agregar"), ca = de("acceso_cambiar"), qu = de("acceso_quitar")
  ok(ag && ag.detail.antes === null && ag.detail.despues?.rol === "Visualizador", `5 · agregar: antes ${JSON.stringify(ag?.detail?.antes)}, después ${ag?.detail?.despues?.rol}`)
  ok(ca && ca.detail.antes?.rol === "Visualizador" && ca.detail.despues?.rol === "Supervisor", `5 · cambiar: ${ca?.detail?.antes?.rol} → ${ca?.detail?.despues?.rol}`)
  ok(qu && qu.detail.antes?.rol === "Supervisor" && qu.detail.despues === null, `5 · quitar: antes ${qu?.detail?.antes?.rol}, después ${JSON.stringify(qu?.detail?.despues)}`)
  ok([ag, ca, qu].every((r) => r && /Prueba/.test(r.actorName)), "5 · los tres a nombre de la cuenta temporal")
}

const propios = (lista) => lista.filter((e) => !/403|Sin acceso a esa empresa/.test(e))
ok(propios(admin.errores).length === 0, `sin errores de consola (admin) ${propios(admin.errores).join(" | ")}`)
ok(propios(prueba.errores).length === 0, `sin errores de consola (prueba, fuera del 403 esperado) ${propios(prueba.errores).join(" | ")}`)
ok(abortadas.length === 0, `ninguna escritura fuera de lo de esta prueba ${abortadas.join(", ")}`)
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("\n  OK: parte 3 de multiempresa en producción")
