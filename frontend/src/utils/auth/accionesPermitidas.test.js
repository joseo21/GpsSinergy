import { strict as assert } from "node:assert"
import { test } from "node:test"

import { ACCIONES, accionesPermitidas } from "./accionesPermitidas.js"

// Los permisos de un rol, como los guarda la base: «funcion:accion».
const conPermisos = (lista) => (funcion, _empresa, accion) => lista.includes(`${funcion}:${accion}`)

test("el Visualizador (solo view) no puede ninguna accion", () => {
  const visualizador = conPermisos([
    "assets-view:view",
    "assets-manage:view",
    "geofences-view:view",
    "geofences-manage:view",
    "reports-view:view",
    "reports-templates:view",
    "reports-execute:view",
    "assets-command:view",
  ])
  const a = accionesPermitidas(visualizador, "company-001")
  assert.deepEqual(Object.values(a).filter(Boolean), [], JSON.stringify(a))
})

test("cada accion mira EXACTAMENTE el permiso que pide la API", () => {
  // Si la tabla cambia, esta prueba obliga a mirar el endpoint.
  assert.deepEqual(ACCIONES, {
    plantillaCrear: ["reports-templates", "create"],
    plantillaEditar: ["reports-templates", "edit"],
    plantillaBorrar: ["reports-templates", "delete"],
    programar: ["reports-execute", "execute"],
    geocercaCrear: ["geofences-manage", "create"],
    geocercaEditar: ["geofences-manage", "edit"],
    geocercaBorrar: ["geofences-manage", "delete"],
    configurarReglas: ["assets-manage", "edit"],
    enviarComandos: ["assets-command", "execute"],
    limitesEditar: ["assets-manage", "edit"],
    umbralSinReporteEditar: ["assets-manage", "edit"],
    etiquetaCrear: ["assets-manage", "create"],
    etiquetaEditar: ["assets-manage", "edit"],
    etiquetaBorrar: ["assets-manage", "delete"],
    usuarioCrear: ["users-create", "create"],
    usuarioEditar: ["users-edit", "edit"],
    usuarioPermisos: ["users-permissions", "edit"],
    auditoriaExportar: ["audit-view", "export"],
    conductorCrear: ["drivers-manage", "create"],
    conductorEditar: ["drivers-manage", "edit"],
    conductorBaja: ["drivers-manage", "delete"],
    conductoresExportar: ["drivers-view", "export"],
    sinReporteRegistrar: ["unreported-manage", "create"],
    empresaContactoEditar: ["companies-manage", "edit"],
    verRecorrido: ["assets-itinerary", "view"],
    activoBorrar: ["assets-manage", "delete"],
    // POST/PATCH/DELETE de /api/maintenance-* (`exigir_permiso` en main.py).
    mantencionCrear: ["maintenance-manage", "create"],
    mantencionEditar: ["maintenance-manage", "edit"],
    mantencionBorrar: ["maintenance-manage", "delete"],
  })
})

test("dar de baja un conductor pide borrar: editar no alcanza", () => {
  const a = accionesPermitidas(conPermisos(["drivers-manage:edit", "drivers-view:view"]), "company-001")
  assert.equal(a.conductorEditar, true)
  assert.equal(a.conductorBaja, false)
  assert.equal(a.conductorCrear, false)
  assert.equal(a.conductoresExportar, false)
})

test("editar no es crear: un permiso no arrastra a otro", () => {
  const a = accionesPermitidas(conPermisos(["geofences-manage:edit"]), "company-001")
  assert.equal(a.geocercaEditar, true)
  assert.equal(a.geocercaCrear, false)
  assert.equal(a.geocercaBorrar, false)
})

test("la cuenta de plataforma puede todo, con o sin empresa en la ruta", () => {
  const plataforma = () => true
  assert.ok(Object.values(accionesPermitidas(plataforma, null, { esPlataforma: true })).every(Boolean))
  assert.ok(Object.values(accionesPermitidas(plataforma, "company-001", { esPlataforma: true })).every(Boolean))
})

test("sin funcion de permisos no se ofrece nada", () => {
  assert.ok(Object.values(accionesPermitidas(undefined, "company-001")).every((v) => v === false))
})

test("eliminar una empresa es SOLO de la cuenta de plataforma (17-12-2026)", () => {
  const todo = () => true
  assert.equal(accionesPermitidas(todo, "company-001").empresaEliminar, false, "con todos los permisos de empresa, no")
  assert.equal(accionesPermitidas(todo, "company-001", { esPlataforma: true }).empresaEliminar, true)
})
