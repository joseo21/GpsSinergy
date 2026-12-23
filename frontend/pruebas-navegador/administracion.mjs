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
 *   Empresas   y Auditoria: desde el 18-11-2026 son las pantallas de
 *   Auditoria  Sebastian y van en `empresas.mjs` y `auditoria.mjs`.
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
assert.ok(tabla.includes("Sin acceso aún"), "y el último acceso sin ingreso se dice")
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

// cerrar con cambios pregunta (la pregunta comun de los cuadros, tanda 5)
const pregunta = a.p.locator('[data-prueba="pregunta-descartar"]')
await a.p.locator("[data-prueba='usuarios-nuevo']").click()
await a.p.locator("[data-prueba='usuario-nombre']").fill("Alguien")
await editor.getByRole("button", { name: "Cancelar" }).click()
await pregunta.waitFor({ state: "visible" })
await a.p.locator('[data-prueba="seguir-editando"]').click()
await a.p.waitForTimeout(300)
assert.ok(await editor.isVisible(), "cerrar con algo escrito pregunta, y si no se acepta, sigue abierto")
await a.p.locator("[data-prueba='usuario-nombre']").fill("")
await editor.getByRole("button", { name: "Cancelar" }).click()
await a.p.waitForTimeout(300)
assert.equal(await pregunta.isVisible(), false, "vacío de nuevo, cerrar no pregunta")
assert.equal(await editor.count(), 0, "y cierra")

// suspender llega a la API
await a.p.locator("[data-prueba='usuario-user-002']").getByRole("button", { name: "Ver detalle" }).click()
await a.p.locator("[data-prueba='usuario-estado']").click()
await a.p.waitForTimeout(400)
const suspension = a.escrituras.find((e) => e.metodo === "PATCH")
assert.deepEqual(suspension?.cuerpo, { status: "inactive" }, "Suspender manda el PATCH, no solo cambia la pantalla")
assert.equal(suspension.ruta, "/api/users/user-002")
await a.p.getByRole("button", { name: "Accesos" }).first().click()
await a.p.waitForTimeout(300)
// Multiempresa (23-12-2026): agregar ya tiene endpoint. Lo que hace lo prueba
// `pruebas-alertas/accesos.mjs` contra la API de verdad.
assert.equal(await a.p.locator("[data-prueba='usuario-accesos-motivo']").count(), 0, "ya no dice que no se puede")
assert.ok(await a.p.locator("[data-prueba='usuario-acceso-agregar']").isVisible(), "y ofrece «Agregar»")
await a.p.screenshot({ path: `${SALIDA}/usuario-accesos.png` })

// Empresas y Auditoría son las pantallas de Sebastián desde el 18-11-2026 y
// tienen su propia prueba: `empresas.mjs` (el RUT, editar, suspender) y
// `auditoria.mjs` (los textos sin claves crudas, «Fallidos», la ficha).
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
await b.p.locator("[data-prueba='usuario-user-002']").getByRole("button", { name: "Ver detalle" }).click()
await b.p.waitForTimeout(400)
assert.equal(await b.p.getByRole("button", { name: "Editar", exact: true }).count(), 0, "ni Editar")
assert.equal(await b.p.locator("[data-prueba='usuario-estado']").count(), 0, "ni Suspender")
assert.deepEqual(b.errores, [], `sin errores: ${b.errores.join(" | ")}`)
await b.ctx.close()

await nav.close()
console.log("\n  OK: Usuarios dibuja y guarda de verdad; sin permiso no hay botones")
