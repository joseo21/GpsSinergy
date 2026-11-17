import { strict as assert } from "node:assert"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import {
  accionesConocidas,
  nombreDeEntidad,
  nombreDeModulo,
  nombreDeTipo,
  textoDeAccion,
  textoDeCambio,
  antesYDespues,
} from "./textosDeAuditoria.js"

/*
 * Los pares (modulo, accion) que produccion tenia en audit_log el
 * 11-11-2026, los 90 dias. Son los que la pantalla mostraba crudos.
 */
const DE_PRODUCCION = [
  ["auth", "login"], ["geofences", "crear"], ["alertas", "alerta_atender_masiva"],
  ["workspaces", "actualizar"], ["alertas", "regla_activar"], ["geofences", "eliminar"],
  ["reportes", "reporte_programado"], ["alertas", "regla_editar"], ["alertas", "regla_crear"],
  ["maintenance", "ordenar-tipos"], ["geofences", "editar"], ["users", "crear"],
  ["workspaces", "crear"], ["alertas", "regla_desactivar"], ["mantenciones", "ot_crear"],
  ["geofences", "grupo_eliminar"], ["activos", "etiqueta_crear"], ["alertas", "alerta_atender"],
  ["mantenciones", "plan_crear"], ["companies", "crear"],
]

test("cada par que produccion escribio tiene titulo y modulo en castellano", () => {
  for (const [modulo, accion] of DE_PRODUCCION) {
    const texto = textoDeAccion(modulo, accion)
    assert.ok(texto.conocida, `${modulo}/${accion} no tiene titulo`)
    assert.ok(!/_/.test(texto.titulo), `${modulo}/${accion}: «${texto.titulo}»`)
    assert.notEqual(nombreDeModulo(modulo), modulo, `el modulo ${modulo} sale crudo`)
  }
})

/*
 * Y LOS QUE EL CODIGO PUEDE ESCRIBIR, leidos de `api/main.py`: la
 * proxima accion que alguien agregue al servidor falla aca y no en la
 * pantalla. Si la API no esta al lado (otro checkout), se omite y lo dice.
 */
test("cada auditar() de la API tiene su fila", (t) => {
  let fuente
  try {
    fuente = readFileSync(new URL("../../../../../../api/main.py", import.meta.url), "utf8")
  } catch {
    t.skip("api/main.py no esta al lado del frontend")
    return
  }
  const llamadas = fuente.replace(/\s+/g, " ").match(/auditar\([^)]*\)/g) || []
  const pares = new Set()
  for (const llamada of llamadas) {
    const m = llamada.match(/"([a-z_]+)", "([a-z_-]+)"/)
    if (m && !llamada.includes("auditar(conn, user_id, tenant_id, modulo")) pares.add(`${m[1]}/${m[2]}`)
  }
  const conocidas = new Set(accionesConocidas())
  const faltan = [...pares].filter((par) => !conocidas.has(par))
  assert.deepEqual(faltan, [], `acciones de la API sin titulo: ${faltan.join(", ")}`)
  assert.ok(pares.size > 30, `se leyeron ${pares.size} pares: la extraccion se rompio`)
})

test("fallido sale de la tabla y, para lo que no conoce, de la palabra", () => {
  assert.equal(textoDeAccion("auth", "login_fallido").fallido, true)
  assert.equal(textoDeAccion("auth", "login").fallido, false)
  assert.equal(textoDeAccion("nuevo", "acceso_denegado").fallido, true)
})

test("una accion desconocida no sale cruda", () => {
  const texto = textoDeAccion("flota", "algo_nuevo")
  assert.equal(texto.conocida, false)
  assert.equal(texto.titulo, "Flota · algo nuevo")
})

test("la entidad se nombra por el detalle y no por el id", () => {
  assert.equal(nombreDeEntidad({ entityType: "geofence", entityId: "7", detail: { name: "Bodega" } }), "Bodega")
  assert.equal(nombreDeEntidad({ entityType: "user", entityId: "3", detail: { email: "a@b.cl" } }), "a@b.cl")
  assert.equal(nombreDeEntidad({ entityType: "regla", entityId: "4", detail: {} }), "regla 4")
  assert.equal(nombreDeEntidad({}), "")
})

test("los cambios de Configuración se leen como antes → después", () => {
  assert.equal(
    textoDeCambio({ campo: "limite", antes: 90, despues: 80, origenAntes: "fabrica", origenDespues: "propio", unidad: "km/h" }),
    "Límite de velocidad: 90 km/h (de fábrica) → 80 km/h",
  )
  assert.equal(
    textoDeCambio({ campo: "consumo_detenido", antes: 3.49, despues: 4.2, origenAntes: "propio", origenDespues: "propio", unidad: "L/h" }),
    "Consumo con motor detenido: 3,49 L/h → 4,2 L/h",
    "con coma decimal",
  )
  assert.equal(
    textoDeCambio({ campo: "fallaRalentiPct", antes: 90, despues: 85, origenAntes: "propio", origenDespues: "propio", unidad: "%" }),
    "Falla de ignición: % en ralentí: 90 % → 85 %",
  )
  assert.match(textoDeCambio({ campo: "todos", origenAntes: "fabrica", origenDespues: "propio" }), /sin cambiar ningún valor/)
})

test("la fila de un guardado de Configuración nombra el tipo y no inventa uno", () => {
  assert.equal(nombreDeTipo("truck"), "Camion")
  assert.equal(nombreDeTipo("otro"), "otro", "un tipo que no existe va con su clave, no como «Automovil»")
  assert.equal(nombreDeEntidad({ module: "configuracion", entityType: "tipo_vehiculo", entityId: "bus", detail: { tipo: "bus" } }), "Bus")
  assert.equal(nombreDeEntidad({ module: "configuracion", entityType: "empresa", entityId: "company-001", detail: {} }), "")
  assert.equal(textoDeAccion("configuracion", "ajustes_avanzados").titulo, "Ajustes avanzados cambiados")
  assert.equal(nombreDeModulo("configuracion"), "Configuración")
})

test("la ficha recibe el antes y el después, un campo por fila", () => {
  const { before, after } = antesYDespues([
    { campo: "fallaMarchaMin", antes: 30, despues: 45, origenAntes: "propio", origenDespues: "propio", unidad: "min" },
    { campo: "margenVueltaC", antes: 0.5, despues: 0.8, origenAntes: "fabrica", origenDespues: "propio", unidad: "°C" },
  ])
  assert.deepEqual(before, { "Falla de ignición: minutos en marcha": "30 min", "Temperatura: margen de vuelta": "0,5 °C (de fábrica)" })
  assert.deepEqual(after, { "Falla de ignición: minutos en marcha": "45 min", "Temperatura: margen de vuelta": "0,8 °C" })
})
