import { strict as assert } from "node:assert"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import {
  valorLegible,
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
  // Sin nombre en el detalle: el tipo en castellano, no «regla_evento 4» (17-11-2026).
  assert.equal(nombreDeEntidad({ entityType: "regla", entityId: "4", detail: {} }), "Regla n.º 4")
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

/*
 * NINGUN CODIGO EN INGLES NI JSON EN LO QUE SE VE (17-11-2026). Los
 * detalles son los que produccion tiene escritos (un ejemplo por accion,
 * leidos de `audit_log` ese dia) mas los que el codigo escribe y todavia no
 * tienen fila: usuarios, roles, conductores, correo.
 */
const DETALLES_REALES = [
  ["alertas", "alerta_atender", "alerta", "1", { accion: "vista" }],
  ["alertas", "alerta_atender_masiva", "alerta", "varias", { accion: "real", filtro: { dia: null, regla: null, equipo: null, estado: "pendientes" }, cuantas: 105, elegidas: null }],
  ["alertas", "regla_editar", "regla_evento", "4", { campos: ["nombre", "parametros"] }],
  ["geofences", "crear", "geofence", "9", { name: "Oficina Sinergy", type: "polygon" }],
  ["geofences", "editar", "geofence", "3", { name: "PUERTO MONTT", type: "circle", color: "#FF6600", center: { lat: -41.4, lng: -73.1 }, radius: 41439, assetIds: [], groupName: "" }],
  ["geofences", "grupo_eliminar", "geofence_group", "2", { nombre: "Ciudades", geocercas_sin_grupo: 0 }],
  ["maintenance", "ordenar-tipos", "maintenance_plan_type_order", "x", { typeIds: ["revision-tecnica", "cambio-aceite"] }],
  ["mantenciones", "ot_crear", "maintenance_work_order", "5", { activo: "asset-3", numero: 1, titulo: "Cambio de aceite" }],
  ["mantenciones", "plan_crear", "maintenance_plan", "6", { activo: "asset-5", nombre: "Revision tecnica", criterio: "fecha" }],
  ["reportes", "reporte_programado", "report_run", "8", { error: null, filas: 0, nombre: "Excesos", programacion: "verif-3" }],
  ["workspaces", "actualizar", "workspace", "4", { campos: ["tenant_id", "estado", "updated_at"] }],
  ["sin_reporte", "consulta_registrar", "device", "111", { consulta: 1, decision: "field_review", situacion: "working" }],
  ["sin_reporte", "consulta_editar", "device", "111", { consulta: 1, antes: { situation: "working", observation: "1" }, despues: { situation: "working", observation: "1" } }],
  ["sin_reporte", "consulta_editar", "device", "111", { equipo: "GRHY60", consulta: 1, diferencias: [{ campo: "situacion", antes: "working", despues: "workshop" }, { campo: "decision", antes: "field_review", despues: "pending" }, { campo: "dias_taller", antes: null, despues: 4 }] }],
  ["sin_reporte", "consulta_borrar", "device", "111", { equipo: "GRHY60", autor: "jose olate", consulta: 1, situacion: "working" }],
  ["companies", "contacto", "company", "1", { diferencias: [{ campo: "contacto", antes: null, despues: "Pedro Soto" }] }],
  ["users", "editar", "user", "34", { roleId: "4", status: "suspended", alcance: "etiquetas" }],
  ["users", "permisos", "user", "34", { otorgados: 2, quitados: 1, modulosApagados: ["reports", "drivers"], alcances: 1 }],
  ["conductores", "editar", "conductor", "2", { nombre: "Juan Pérez", campos: ["telefono", "email"] }],
  ["conductores", "renovar_licencia", "conductor", "2", { nombre: "Juan Pérez", vence: "2032-11-17", clases: ["A2", "B"], venciaAntes: "2026-12-07" }],
  ["conductores", "archivo_subir", "conductor", "2", { nombre: "Juan Pérez", archivo: "frente", reemplaza: true }],
  ["conductores", "renovar_licencia", "conductor", "2", { nombre: "Juan Pérez", vence: "2032-11-17", clases: ["B"], venciaAntes: "2026-12-07", renovadaEl: "2026-11-13" }],
  ["conductores", "editar", "conductor", "2", { nombre: "Juan Pérez", campos: ["diasAviso"] }],
  ["companies", "editar", "company", "2", { diferencias: [{ campo: "nombre", antes: "San Pedro", despues: "Transportes San Pedro" }, { campo: "region", antes: null, despues: "Metropolitana de Santiago" }, { campo: "ciudad", antes: null, despues: "Maipú" }] }],
  ["companies", "suspender", "company", "2", { name: "Transportes San Pedro" }],
  ["companies", "reactivar", "company", "2", { name: "Transportes San Pedro", suspendidaDesde: "2026-11-18T15:00:00+00:00" }],
  ["conductores", "eliminar_definitivo", "conductor", "2", { licencias: 2, archivos: 4, registrosAnonimizados: 12 }],
  ["conductores", "renovar_licencia", "conductor", "2", { anonimizado: true }],
  ["conductores", "corregir_licencia", "conductor", "2", { nombre: "Juan Pérez", motivo: "Se cargó mal el año", diferencias: [{ campo: "vence", antes: "2026-12-07", despues: "2027-12-07" }, { campo: "clases", antes: ["B"], despues: ["A2", "B"] }] }],
  ["correo", "correo_configurar", "regla_evento", "3", { nombre: "Exceso", activa: true, modo: "inmediato", hora: null, destinatarios: 2 }],
  ["configuracion", "limite_velocidad", "tipo_vehiculo", "truck", { tipo: "truck", cambios: [{ antes: 85, campo: "limite", unidad: "km/h", despues: 90, origenAntes: "propio", origenDespues: "fabrica" }] }],
]

const CODIGOS = /\b(polygon|circle|field_review|working|workshop|not_in_use|pending|suspended|active|tenant_id|updated_at|parametros|asset-\d+|device|maintenance_|geofence|truck|reports|drivers|typeIds|assetIds|null|undefined|true|false)\b|[{}"]|\d{4}-\d{2}-\d{2}/

test("ningun detalle de la Auditoria muestra codigos en ingles ni JSON", async () => {
  const { lineasDeDetalle, nombreDeEntidad } = await import("./textosDeAuditoria.js")
  const ayudas = {
    nombreDeActivo: (id) => ({ 3: "Camión 330", 5: "Maxus T60", 111: "GRHY60 - 328 - CERRADURA" })[id] || "",
    nombreDeRol: (id) => ({ 4: "Visualizador" })[id] || "",
  }
  for (const [module, action, entityType, entityId, detail] of DETALLES_REALES) {
    const entidad = nombreDeEntidad({ module, action, entityType, entityId, detail }, ayudas.nombreDeActivo)
    const lineas = Array.isArray(detail.cambios) ? [] : lineasDeDetalle(detail, ayudas, entidad)
    const texto = [entidad, ...lineas].join(" · ")
    assert.doesNotMatch(texto, CODIGOS, `${module}/${action}: «${texto}»`)
  }
})

test("«atender todas» dice la búsqueda y el período con los que se atendió", () => {
  const texto = valorLegible("filtro", { estado: "pendientes", buscar: "abcd", periodo: "7dias", dia: null })
  assert.match(texto, /búsqueda «abcd»/)
  assert.match(texto, /período últimos 7 días/)
  assert.doesNotMatch(texto, /7dias|buscar|periodo\b/)
})

test("las ediciones dicen SOLO lo que cambio, y una sin cambios lo dice", async () => {
  const { lineasDeDetalle } = await import("./textosDeAuditoria.js")
  assert.deepEqual(
    lineasDeDetalle({ equipo: "GRHY60", diferencias: [{ campo: "situacion", antes: "working", despues: "workshop" }] }, {}, "GRHY60"),
    ["Situación: está funcionando → en taller"],
  )
  assert.deepEqual(
    lineasDeDetalle({ antes: { situation: "working", observation: "1" }, despues: { situation: "working", observation: "1" } }),
    ["Sin cambios"],
  )
  assert.deepEqual(
    lineasDeDetalle({ antes: { situation: "working", observation: "a" }, despues: { situation: "working", observation: "b" } }),
    ["Observación: a → b"],
  )
})

test("el vehiculo y el equipo por su nombre, y si no se sabe, en castellano", async () => {
  const { nombreDeEntidad, valorLegible } = await import("./textosDeAuditoria.js")
  assert.equal(nombreDeEntidad({ entityType: "device", entityId: "111" }, () => "GRHY60"), "GRHY60")
  assert.equal(nombreDeEntidad({ entityType: "device", entityId: "111" }), "Equipo n.º 111")
  assert.equal(nombreDeEntidad({ entityType: "maintenance_work_order", entityId: "5" }), "Orden de trabajo n.º 5")
  assert.equal(valorLegible("activo", "asset-3", { nombreDeActivo: () => "" }), "vehículo n.º 3")
})
