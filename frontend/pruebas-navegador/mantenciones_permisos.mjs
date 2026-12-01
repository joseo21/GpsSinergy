/*
 * MANTENCIONES: LO QUE LA API RECHAZARIA NO SE MUESTRA (01-12-2026).
 *
 * El verificador (Visualizador) veia «Crear OT» deshabilitado y sin motivo al
 * abrir los planes de un vehiculo, y en «Planes sin OT» estaba HABILITADO
 * para todos. Con la flota simulada de datosMantenciones.mjs (planes
 * vencidos y proximos, una OT abierta y una cerrada) y dos usuarios de
 * empresa, a 1.440, 1.024, zoom 125/150 % y telefono:
 *
 *   Visualizador (maintenance-view)            ninguna accion de escritura,
 *                                              ni habilitada ni deshabilitada
 *                                              sin motivo
 *   Gestor (maintenance-view + manage)         «Nuevo plan», «Tipos», «Crear
 *                                              OT» en Flota y en Planes sin OT
 *
 *     SPEC=mantenciones_permisos.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { instalarApiDeMantenciones } from "./datosMantenciones.mjs"

const BASE = process.env.BASE_URL
const ESCRITURA = /Nuevo plan|Tipos de mantenci|Crear OT|Cerrar OT|Agregar costos|Renovar plan|Configurar plan|Agregar primer plan|Editar plan|Eliminar|^Iniciar/i

const usuario = (nombre, funciones) => ({
  id: "user-030", dbId: 30, email: `${nombre}@sinergy.cl`, username: `${nombre}@sinergy.cl`, name: nombre, nombre, apellido: "",
  isPlatformAdmin: false, debeCambiarPassword: false,
  accesses: [{ id: "300", userId: "user-030", companyId: "company-001", applicationId: "app-001", tenantId: 1,
    companyName: "Sinergy Interno", role: "9", roleId: "9", roleName: nombre, status: "active", alcance: "todos",
    modules: ["assets", "maintenance"].map((moduleId) => ({ moduleId, enabled: true })),
    functions: Object.entries(funciones).map(([functionId, permissions]) => ({ functionId, enabled: true, permissions })),
    scope: { type: "all-assets", assetIds: [], assetTagIds: [] }, permissions: funciones }],
})
const VE = { "assets-view": { view: true }, "maintenance-view": { view: true } }
const USUARIOS = {
  visualizador: usuario("Visualizador", VE),
  gestor: usuario("Gestor", { ...VE, "maintenance-manage": { view: true, create: true, edit: true, delete: true } }),
}

const ofrecidas = (p) => p.evaluate((fuente) => {
  const re = new RegExp(fuente, "i")
  return [...document.querySelectorAll("main button")]
    .filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 })
    .map((b) => ({ b, texto: (b.innerText || b.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim() }))
    .filter(({ texto }) => re.test(texto))
    .filter(({ b }) => !b.disabled || !(b.title || "").trim())
    .map(({ b, texto }) => `${texto}${b.disabled ? " (deshabilitado SIN motivo)" : ""}`)
}, ESCRITURA.source)

const nav = await firefox.launch()
const fallas = []
for (const [quien, datos] of Object.entries(USUARIOS)) {
  for (const [ancho, w, h, dpr] of [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25], ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]) {
    const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
    const p = await ctx.newPage()
    const errores = []
    p.on("pageerror", (e) => errores.push(String(e)))
    await instalarApiDeMantenciones(ctx, BASE)
    await ctx.route(/\/api\/auth\/(me|refresh|login)/, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(datos) }))
    const go = () => p.goto(`${BASE}/app/company-001/mantenciones`, { waitUntil: "networkidle" })
    await go().catch(go)
    await p.locator(".maintenance-navigation-bar").waitFor({ timeout: 20000 })
    await p.waitForTimeout(1200)
    const vistas = {}
    // Flota, con los planes del vehiculo de planes vencidos abiertos
    await p.locator("tr, article", { hasText: "KXSG70" }).getByRole("button", { name: /Ver planes/ }).first().click().catch(() => {})
    await p.waitForTimeout(700)
    vistas.flota = await ofrecidas(p)
    // Ordenes: abiertas, el detalle de una, el historial y planes sin OT
    await p.locator(".maintenance-module-nav button", { hasText: /rdenes/ }).first().click()
    await p.waitForTimeout(800)
    vistas.ordenes = await ofrecidas(p)
    await p.getByRole("button", { name: /Planes sin OT/ }).first().click().catch(() => {})
    await p.waitForTimeout(800)
    vistas.sinOT = await ofrecidas(p)
    const linea = Object.entries(vistas).map(([v, l]) => `${v}: ${l.length ? l.join(", ") : "-"}`).join(" · ")
    console.log(`  ${quien.padEnd(12)} ${ancho.padEnd(9)} ${linea}`)
    const todas = Object.values(vistas).flat()
    if (quien === "visualizador" && todas.length) fallas.push(`${quien} ${ancho}: se le ofrece ${todas.join(", ")}`)
    if (quien === "gestor") {
      const sinMotivo = todas.filter((t) => /SIN motivo/.test(t))
      if (sinMotivo.length) fallas.push(`${quien} ${ancho}: ${sinMotivo.join(", ")}`)
      for (const [v, re] of [["flota", /Nuevo plan/], ["flota", /Tipos de mantenci/], ["flota", /Crear OT/], ["sinOT", /Crear OT/]]) {
        if (!vistas[v].some((t) => re.test(t))) fallas.push(`${quien} ${ancho}: falta ${re} en ${v}`)
      }
    }
    if (errores.length) fallas.push(`${quien} ${ancho}: ${errores.join(" | ")}`)
    await ctx.close()
  }
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK mantenciones_permisos")
