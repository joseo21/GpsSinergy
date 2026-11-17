/*
 * ADMINISTRACION (paquete 6 del rediseño, 11-11-2026): Empresas,
 * Usuarios y Auditoria, con lo que cambio de FUNCIONAMIENTO.
 *
 *   Usuarios   la pantalla DIBUJA: hasta esta fecha un `const` leido
 *              antes de declararse reventaba el setup y quedaba en
 *              blanco, en produccion. El alta manda la empresa y el rol
 *              elegidos, valida antes de mandar, ESPERA la respuesta
 *              (un 409 deja el editor abierto con el motivo) y cerrar
 *              con cambios pregunta. Suspender LLEGA a la API. Lo que no
 *              tiene endpoint se muestra con su motivo y sin boton.
 *   Empresas   tabla con filtro por estado; el alta valida el RUT y lo
 *              guarda en una forma; editar y suspender dicen por que no.
 *   Auditoria  nada de claves crudas, «Fallidos» cuenta los fallidos,
 *              sin la tira de numeros repetida.
 *   Permisos   una persona con solo `users-view` no ve Nuevo usuario,
 *              Roles ni Editar.
 *
 *     SPEC=administracion.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { CATALOGO_ADMINISTRACION, EMPRESAS, USUARIOS, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/administracion"
mkdirSync(SALIDA, { recursive: true })

const nav = await firefox.launch()

/*
 * `respuestas` deja forzar una respuesta para un metodo y una ruta (el
 * 409 del alta); `escrituras` guarda lo que se mando, con su cuerpo.
 */
const abrirContexto = async ({ usuario = null } = {}) => {
  const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
  const p = await ctx.newPage()
  const errores = []
  const escrituras = []
  const respuestas = new Map()
  p.on("pageerror", (e) => errores.push(String(e)))
  p.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource|409/.test(m.text())) errores.push(`consola: ${m.text()}`)
  })
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request()
    const ruta = new URL(q.url()).pathname
    if (q.method() !== "GET" && !/auth\//.test(q.url())) {
      escrituras.push({ metodo: q.method(), ruta, cuerpo: JSON.parse(q.postData() || "{}") })
    }
    const forzada = respuestas.get(`${q.method()} ${ruta}`)
    if (forzada) return r.fulfill(forzada)
    // Las tres empresas, que el resto de las pruebas no ve (ver datos.mjs).
    if (q.method() === "GET" && ruta === "/api/companies") {
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(EMPRESAS) })
    }
    if (q.method() === "GET" && ruta === "/api/users") {
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(USUARIOS) })
    }
    if (ruta === "/api/catalog") {
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(CATALOGO_ADMINISTRACION) })
    }
    if (usuario && /\/api\/auth\/(me|refresh|login)/.test(q.url())) {
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(usuario) })
    }
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(q.url(), q.postData())) })
  })
  return { ctx, p, errores, escrituras, respuestas }
}

const ir = async (p, ruta) => {
  await p.goto(`${BASE}${ruta}`, { waitUntil: "networkidle" })
  await p.waitForTimeout(900)
}

// ── USUARIOS ──────────────────────────────────────────────────────────
const a = await abrirContexto()
await ir(a.p, "/usuarios")
await a.p.locator("[data-prueba='usuarios-total']").waitFor({ timeout: 15000 })
assert.match(await a.p.innerText("[data-prueba='usuarios-total']"), /3 usuarios/, "la pantalla dibuja la lista")
const tabla = await a.p.innerText("main")
assert.ok(tabla.includes("Administrador de plataforma"), "el admin de plataforma se nombra como tal")
assert.ok(tabla.includes("Transportes San Pedro"), "la columna Empresa dice la empresa del acceso")
assert.ok(tabla.includes("Nunca ingresó"), "y el último acceso sin ingreso se dice")
await a.p.screenshot({ path: `${SALIDA}/usuarios.png` })

// el alta: validar antes de mandar
await a.p.locator("[data-prueba='usuarios-nuevo']").click()
const editor = a.p.locator("[data-prueba='usuario-editor']")
await editor.waitFor()
await a.p.locator("[data-prueba='usuario-guardar']").click()
let texto = await editor.innerText()
for (const falta of ["Falta el nombre", "Falta el correo", "Falta la contraseña", "Elegí la empresa", "Elegí el rol"]) {
  assert.ok(texto.includes(falta), `vacío dice «${falta}»`)
}
await a.p.locator("[data-prueba='usuario-nombre']").fill("Ana Pérez")
await a.p.locator("[data-prueba='usuario-correo']").fill("VISOR@sinergy.cl")
await a.p.locator("[data-prueba='usuario-clave']").fill("corta")
texto = await editor.innerText()
assert.ok(texto.includes("Ya hay un usuario con ese correo"), "el correo repetido se avisa antes de mandar")
assert.ok(texto.includes("al menos 10"), "la clave corta también")
assert.deepEqual(a.escrituras, [], "nada se manda con errores")

await a.p.locator("[data-prueba='usuario-correo']").fill("ana@sanpedro.cl")
await a.p.locator("[data-prueba='usuario-clave']").fill("una-clave-larga")
await a.p.locator("[data-prueba='usuario-empresa']").selectOption("company-002")
await a.p.locator("[data-prueba='usuario-rol']").selectOption("1")

// un 409 deja el editor abierto con el motivo
a.respuestas.set("POST /api/users", {
  status: 409, contentType: "application/json", body: JSON.stringify({ detail: "Ya existe un usuario con ese correo" }),
})
await a.p.locator("[data-prueba='usuario-guardar']").click()
await a.p.locator("[data-prueba='usuario-error']").waitFor({ timeout: 5000 })
assert.match(await a.p.innerText("[data-prueba='usuario-error']"), /Ya existe/, "el rechazo se lee en el editor")
assert.ok(await editor.isVisible(), "y el editor sigue abierto con lo escrito")
const alta = a.escrituras.find((e) => e.metodo === "POST" && e.ruta === "/api/users")
console.log(`usuarios · alta: ${JSON.stringify(alta.cuerpo)}`)
assert.equal(alta.cuerpo.tenantId, 2, "el alta manda la empresa ELEGIDA")
assert.equal(alta.cuerpo.roleId, 1, "y el rol elegido")
assert.equal(alta.cuerpo.email, "ana@sanpedro.cl")

// reintentar con la API aceptando cierra
a.respuestas.delete("POST /api/users")
await a.p.locator("[data-prueba='usuario-guardar']").click()
await editor.waitFor({ state: "detached", timeout: 5000 })

// cerrar con cambios pregunta
const dialogos = []
a.p.on("dialog", (d) => { dialogos.push(d.message()); d.dismiss().catch(() => {}) })
await a.p.locator("[data-prueba='usuarios-nuevo']").click()
await a.p.locator("[data-prueba='usuario-nombre']").fill("Alguien")
await editor.getByRole("button", { name: "Cancelar" }).click()
await a.p.waitForTimeout(300)
assert.equal(dialogos.length, 1, "cerrar con algo escrito pregunta")
assert.ok(await editor.isVisible(), "y si no se acepta, sigue abierto")
await a.p.locator("[data-prueba='usuario-nombre']").fill("")
await editor.getByRole("button", { name: "Cancelar" }).click()
await a.p.waitForTimeout(300)
assert.equal(dialogos.length, 1, "vacío de nuevo, cerrar no pregunta")

// suspender llega a la API
await a.p.locator("[data-prueba='usuario-user-002']").click()
await a.p.locator("[data-prueba='usuario-estado']").click()
await a.p.waitForTimeout(400)
const suspension = a.escrituras.find((e) => e.metodo === "PATCH")
assert.deepEqual(suspension?.cuerpo, { status: "inactive" }, "Suspender manda el PATCH, no solo cambia la pantalla")
assert.equal(suspension.ruta, "/api/users/user-002")
await a.p.getByRole("button", { name: "Accesos" }).first().click()
await a.p.waitForTimeout(300)
assert.ok(await a.p.locator("[data-prueba='usuario-accesos-motivo']").isVisible(), "sumar empresa dice por qué no")
assert.equal(await a.p.getByRole("button", { name: "Agregar", exact: true }).count(), 0, "y no ofrece el botón")
await a.p.screenshot({ path: `${SALIDA}/usuario-accesos.png` })

// ── EMPRESAS ──────────────────────────────────────────────────────────
await ir(a.p, "/empresas")
await a.p.locator("[data-prueba='empresas-total']").waitFor({ timeout: 15000 })
assert.match(await a.p.innerText("[data-prueba='empresas-total']"), /3 empresas/)
await a.p.locator("[data-prueba='empresas-estado-inactive']").click()
await a.p.waitForTimeout(300)
assert.match(await a.p.innerText("[data-prueba='empresas-total']"), /1 empresa\b/, "el filtro de estado acota")
await a.p.locator("[data-prueba='empresas-estado-all']").click()
await a.p.screenshot({ path: `${SALIDA}/empresas.png` })

const antes = a.escrituras.length
await a.p.locator("[data-prueba='empresas-nueva']").click()
await a.p.locator("[data-prueba='empresa-nombre']").fill("Minera Norte")
await a.p.locator("[data-prueba='empresa-rut']").fill("76000000-1")
await a.p.locator("[data-prueba='empresa-guardar']").click()
assert.match(await a.p.innerText("[data-prueba='empresa-editor']"), /dígito verificador/, "un RUT mal escrito no pasa")
assert.equal(a.escrituras.length, antes, "y no se manda")
await a.p.locator("[data-prueba='empresa-rut']").fill("760000000")
await a.p.locator("[data-prueba='empresa-nombre']").click()
assert.equal(await a.p.locator("[data-prueba='empresa-rut']").inputValue(), "76.000.000-0", "el RUT queda en una forma")
await a.p.locator("[data-prueba='empresa-guardar']").click()
await a.p.locator("[data-prueba='empresa-editor']").waitFor({ state: "detached", timeout: 5000 })
const empresa = a.escrituras.find((e) => e.ruta === "/api/companies")
assert.equal(empresa?.cuerpo.rut, "76.000.000-0", "y así se guarda")

await a.p.locator("[data-prueba='empresa-company-002']").click()
await a.p.locator("[data-prueba='empresa-sin-edicion']").waitFor({ timeout: 5000 })
assert.equal(await a.p.getByRole("button", { name: "Editar datos" }).count(), 0, "editar no se ofrece sin endpoint")

// ── AUDITORIA ─────────────────────────────────────────────────────────
await ir(a.p, "/auditoria")
await a.p.getByText("Intento de ingreso fallido").first().waitFor({ timeout: 15000 })
const auditoria = await a.p.innerText("main")
for (const crudo of ["login_fallido", "alerta_atender_masiva", "workspaces", "geofences",
                     "limite_velocidad", "tipo_vehiculo", "margenVueltaC", "company-001", '"cambios"']) {
  assert.ok(!auditoria.includes(crudo), `la clave «${crudo}» no sale cruda`)
}
for (const dicho of ["Alertas atendidas en conjunto", "Geocerca creada", "Bodega Maipú", "Sesión",
                     // Los guardados de Configuración (12-11-2026): quién, antes y después.
                     "Límite de velocidad cambiado", "Camion",
                     "Límite de velocidad: 90 km/h (de fábrica) → 80 km/h",
                     "Temperatura: margen de vuelta: 0,5 °C (de fábrica) → 0,8 °C"]) {
  assert.ok(auditoria.includes(dicho), `dice «${dicho}»`)
}
const fallidos = await a.p.getByRole("button", { name: /Fallidos/ }).innerText()
assert.match(fallidos, /1/, "«Fallidos» cuenta el ingreso fallido")
assert.ok(!/\d+\s+eventos\s+\d+\s+alerta/i.test(auditoria), "sin la tira de números repetida")
// La ficha de un guardado de Configuración, con su antes y su después.
await a.p.getByText("Límite de velocidad cambiado").first().click()
await a.p.waitForTimeout(400)
const ficha = await a.p.innerText("body")
assert.match(ficha, /90 km\/h \(de fábrica\)/, "la ficha dice el antes")
assert.ok(!ficha.includes('"campo"'), "y no muestra el detalle crudo")
await a.p.screenshot({ path: `${SALIDA}/auditoria-ficha.png` })
assert.ok(await a.p.locator("[data-prueba='auditoria-exportar']").isVisible(), "con permiso de exportar, exporta")
await a.p.screenshot({ path: `${SALIDA}/auditoria.png` })
assert.deepEqual(a.errores, [], `sin errores: ${a.errores.join(" | ")}`)
await a.ctx.close()

// ── SIN PERMISO: solo `users-view` ────────────────────────────────────
const soloVer = {
  id: "user-009", dbId: 9, email: "mira@sanpedro.cl", username: "mira@sanpedro.cl", name: "Solo Mira",
  nombre: "Solo", apellido: "Mira", isPlatformAdmin: false, debeCambiarPassword: false,
  accesses: [{
    id: "90", userId: "user-009", companyId: "company-002", applicationId: "app-002", tenantId: 2,
    companyName: "Transportes San Pedro", role: "4", roleId: "4", roleName: "Visualizador",
    status: "active", alcance: "todos",
    modules: [{ moduleId: "users", enabled: true }, { moduleId: "assets", enabled: true }],
    functions: [
      { functionId: "users-view", enabled: true, permissions: { view: true } },
      { functionId: "assets-view", enabled: true, permissions: { view: true } },
    ],
    scope: { type: "todos", assetIds: [], assetTagIds: [] },
    permissions: { "users-view": { view: true }, "assets-view": { view: true } },
  }],
}
const b = await abrirContexto({ usuario: soloVer })
await ir(b.p, "/app/company-002/usuarios")
await b.p.locator("[data-prueba='usuarios-total']").waitFor({ timeout: 15000 })
assert.equal(await b.p.locator("[data-prueba='usuarios-nuevo']").count(), 0, "sin users-create no hay Nuevo usuario")
assert.equal(await b.p.locator("[data-prueba='usuarios-roles']").count(), 0, "sin users-permissions no hay Roles")
await b.p.locator("[data-prueba='usuario-user-002']").click()
await b.p.waitForTimeout(400)
assert.equal(await b.p.getByRole("button", { name: "Editar", exact: true }).count(), 0, "ni Editar")
assert.equal(await b.p.locator("[data-prueba='usuario-estado']").count(), 0, "ni Suspender")
assert.deepEqual(b.errores, [], `sin errores: ${b.errores.join(" | ")}`)
await b.ctx.close()

await nav.close()
console.log("\n  OK: Usuarios dibuja y guarda de verdad; Empresas valida el RUT; Auditoría en castellano; sin permiso no hay botones")
