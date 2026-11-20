import assert from "node:assert/strict"
import test from "node:test"

import {
  buildContextSummary,
  buildFleetCards,
  buildTypeOptions,
  countFleetByStatus,
  filterFleetRows,
  focusRowsOnType,
  planTypeKey,
} from "./maintenanceFleetUtils.js"
import {
  buildFleetRows,
  buildTypeRank,
  formatAssetLabel,
  readAssetTelemetry,
} from "./formatoMantencionesActual.js"

const plan = (extra = {}) => ({
  id: String(Math.random()),
  assetId: "1",
  name: "Cambio de aceite",
  typeId: "cambio-aceite",
  criterion: "odometro",
  status: "al-dia",
  remaining: 1000,
  ...extra,
})

const fila = (status, extra = {}) => ({
  assetId: String(Math.random()),
  assetName: "Camión",
  assetPatente: "",
  plans: [],
  status,
  nextPlan: null,
  ...extra,
})

test("un odometro en cero es falta de lectura, no un camion nuevo", () => {
  // La API manda 0 cuando el equipo no reporta; el stream manda null.
  assert.equal(readAssetTelemetry({ odometer: 0 }).odometerKm, null)
  assert.equal(readAssetTelemetry({ odometer: null }).odometerKm, null)
  assert.equal(readAssetTelemetry({ odometer: 95097 }).odometerKm, 95097)
  assert.equal(readAssetTelemetry({ engineHours: 0 }).engineHours, null)
})

test("en ruta es estar moviendose ahora, no estar encendido", () => {
  assert.equal(readAssetTelemetry({ estado: "moving", speed: 72 }).onRoute, true)
  assert.equal(readAssetTelemetry({ estado: "idle" }).onRoute, false)
  assert.equal(readAssetTelemetry({ estado: "offline" }).onRoute, false)
})

test("la fila de la flota lleva la lectura del equipo", () => {
  const [row] = buildFleetRows(
    [
      {
        id: "1",
        name: "Camión 1",
        odometer: 95097,
        engineHours: 1151,
        estado: "moving",
        speed: 21,
      },
    ],
    [plan()],
  )

  assert.equal(row.odometerKm, 95097)
  assert.equal(row.engineHours, 1151)
  assert.equal(row.onRoute, true)
  assert.equal(row.speed, 21)
})

test("un plan sin tipo del catalogo se agrupa por su nombre", () => {
  assert.equal(
    planTypeKey(plan({ typeId: null, name: "Cambio de Correa" })),
    "nombre:cambio de correa",
  )
  assert.equal(
    planTypeKey(plan({ typeId: null, name: "cambio de correa" })),
    "nombre:cambio de correa",
  )
})

test("el filtro de tipos ofrece solo lo que alguien aplico", () => {
  const opciones = buildTypeOptions([
    plan({ assetId: "1" }),
    plan({ assetId: "2" }),
    plan({ assetId: "2", typeId: "frenos", name: "Frenos" }),
  ])

  assert.deepEqual(
    opciones.map((tipo) => [tipo.label, tipo.assetCount]),
    [
      ["Cambio de aceite", 2],
      ["Frenos", 1],
    ],
  )
})

test("mirar por tipo no esconde a los que no lo tienen", () => {
  const filas = [
    fila("al-dia", {
      assetId: "1",
      plans: [
        plan({ assetId: "1", status: "vencida", typeId: "frenos", name: "Frenos" }),
        plan({ assetId: "1" }),
      ],
    }),
    fila("sin-configurar", { assetId: "2", plans: [] }),
  ]

  const enfocadas = focusRowsOnType(filas, "tipo:cambio-aceite")

  // El que tiene el tipo muestra el estado DE ESE tipo, no su peor estado.
  assert.equal(enfocadas[0].status, "al-dia")
  assert.equal(enfocadas[0].focusPlan.name, "Cambio de aceite")
  // El que no lo tiene sigue en la lista: eso es justamente la respuesta.
  assert.equal(enfocadas.length, 2)
  assert.equal(enfocadas[1].status, "sin-configurar")
  assert.equal(enfocadas[1].focusPlan, null)
})

test("sin filtro de tipo, el plan en foco es el mas urgente", () => {
  const urgente = plan({ status: "vencida" })
  const [enfocada] = focusRowsOnType([fila("vencida", { nextPlan: urgente })], "")

  assert.equal(enfocada.focusPlan, urgente)
})

test("la busqueda encuentra por patente y por nombre de plan", () => {
  const filas = [
    fila("al-dia", { assetName: "Camión 1", assetPatente: "ABCD12", plans: [plan()] }),
    fila("al-dia", { assetName: "Camión 2", assetPatente: "XYZW98", plans: [] }),
  ]

  assert.equal(filterFleetRows(filas, { search: "abcd" }).length, 1)
  assert.equal(filterFleetRows(filas, { search: "aceite" }).length, 1)
  assert.equal(filterFleetRows(filas, { search: "camión" }).length, 2)
  assert.equal(filterFleetRows(filas, { search: "grúa" }).length, 0)
})

test("el filtro por estado y la busqueda se combinan", () => {
  const filas = [
    fila("vencida", { assetName: "Camión 1" }),
    fila("al-dia", { assetName: "Camión 2" }),
  ]

  assert.equal(filterFleetRows(filas, { status: "vencida" }).length, 1)
  assert.equal(filterFleetRows(filas, { status: "vencida", search: "Camión 2" }).length, 0)
})

test("las cuatro tarjetas estan siempre, aunque valgan cero", () => {
  const tarjetas = buildFleetCards([fila("al-dia")])

  assert.deepEqual(
    tarjetas.map((tarjeta) => tarjeta.id),
    ["al-dia", "proxima", "vencida", "sin-configurar"],
  )
  assert.equal(tarjetas[0].value, 1)
})

test("en taller y sin lectura aparecen solo si hay, y entonces las cuentas cierran", () => {
  const filas = [fila("al-dia"), fila("sin-lectura"), fila("sin-lectura"), fila("en-taller")]
  const tarjetas = buildFleetCards(filas)
  const total = tarjetas.reduce((suma, tarjeta) => suma + tarjeta.value, 0)

  assert.deepEqual(
    tarjetas.map((tarjeta) => [tarjeta.id, tarjeta.value]),
    [
      ["al-dia", 1],
      ["proxima", 0],
      ["vencida", 0],
      ["sin-configurar", 0],
      ["en-taller", 1],
      ["sin-lectura", 2],
    ],
  )
  assert.equal(total, filas.length)
})

test("un estado desconocido se cuenta igual en vez de desaparecer", () => {
  const conteo = countFleetByStatus([fila("inventado")])

  assert.equal(conteo.inventado, 1)
})

test("sin tipo ni busqueda no hay resumen que explicar", () => {
  assert.equal(buildContextSummary({ rows: [fila("al-dia")], fleetSize: 1 }), null)
  // Con una tarjeta apretada tampoco: la tarjeta ya dice de que es el numero.
  assert.equal(
    buildContextSummary({ rows: [fila("vencida")], fleetSize: 7, statusId: "vencida" }),
    null,
  )
})

test("el resumen dice de que son los numeros y sobre que se calcula el porcentaje", () => {
  const resumen = buildContextSummary({
    rows: [fila("al-dia"), fila("al-dia"), fila("vencida"), fila("sin-configurar")],
    fleetSize: 7,
    typeLabel: "Cambio de aceite",
  })

  assert.match(resumen.title, /4 de 7 vehículos/)
  assert.match(resumen.title, /Cambio de aceite/)
  assert.deepEqual(
    resumen.counts.map((parte) => [parte.id, parte.value, parte.share]),
    [
      ["al-dia", 2, 50],
      ["vencida", 1, 25],
      ["sin-configurar", 1, 25],
    ],
  )
  assert.match(resumen.note, /no tienen “Cambio de aceite”/)
})

test("sin filtro por tipo, sin mantencion no necesita aclaracion", () => {
  const resumen = buildContextSummary({
    rows: [fila("sin-configurar")],
    fleetSize: 7,
    search: "camión",
    statusId: "sin-configurar",
  })

  assert.equal(resumen.note, "")
  assert.match(resumen.title, /la búsqueda “camión”/)
  // La tarjeta apretada queda marcada para que las dos cosas digan lo mismo.
  assert.equal(resumen.counts[0].active, true)
})

test("cada tarjeta nombra el trabajo detras del numero", () => {
  const tarjetas = buildFleetCards(
    [
      fila("vencida", {
        assetName: "Camión 2",
        nextPlan: plan({ name: "Frenos", status: "vencida" }),
      }),
      fila("proxima", { assetName: "Camión 5", nextPlan: plan({ name: "Aceite" }) }),
      fila("al-dia"),
      fila("al-dia"),
    ],
    { fleetSize: 8 },
  )

  const porId = Object.fromEntries(tarjetas.map((tarjeta) => [tarjeta.id, tarjeta]))

  assert.equal(porId.vencida.support, "la peor: Frenos · Camión 2")
  assert.equal(porId.proxima.support, "la próxima: Aceite · Camión 5")
  assert.equal(porId["al-dia"].support, "25% de la flota")
  assert.equal(porId["sin-configurar"].support, "toda la flota configurada")
})

test("una tarjeta vacia dice que esta vacia en vez de dejar la linea muda", () => {
  const tarjetas = buildFleetCards([], { fleetSize: 0 })

  assert.deepEqual(
    tarjetas.map((tarjeta) => tarjeta.support),
    ["ninguno al día todavía", "ninguna cerca", "ninguna vencida", "toda la flota configurada"],
  )
})

test("con patente, la patente manda y el nombre queda abajo", () => {
  const etiqueta = formatAssetLabel({ assetPatente: "ABCD12", assetName: "Camión 3" })

  assert.equal(etiqueta.primary, "ABCD12")
  assert.equal(etiqueta.secondary, "Camión 3")
})

test("un IMEI se corta por donde se distingue, y entero queda en el title", () => {
  // Estos dos equipos comparten los primeros nueve digitos: mostrarlos
  // completos era pedirle al usuario que compare quince numeros.
  const uno = formatAssetLabel({ assetName: "863719067362203" })
  const otro = formatAssetLabel({ assetName: "863719067669425" })

  assert.equal(uno.primary, "···7362203")
  assert.equal(otro.primary, "···7669425")
  assert.notEqual(uno.primary, otro.primary)
  assert.equal(uno.secondary, "Sin patente")
  assert.equal(uno.title, "IMEI 863719067362203")
})

test("un nombre de verdad sin patente se muestra tal cual", () => {
  const etiqueta = formatAssetLabel({ assetName: "Equipo prueba 2" })

  assert.equal(etiqueta.primary, "Equipo prueba 2")
  assert.equal(etiqueta.secondary, "Sin patente")
})

test("la fila sabe si esta mirada a traves de un tipo o entera", () => {
  const [sinFiltro] = focusRowsOnType([fila("al-dia", { plans: [plan()] })], "")
  const [conFiltro] = focusRowsOnType([fila("al-dia", { plans: [plan()] })], "tipo:cambio-aceite")

  assert.equal(sinFiltro.typeFocused, false)
  assert.equal(conFiltro.typeFocused, true)
})

test("el orden del catalogo manda en el selector de tipos", () => {
  const rangos = buildTypeRank([
    { id: "frenos", name: "Frenos" },
    { id: "cambio-aceite", name: "Cambio de aceite" },
  ])

  const opciones = buildTypeOptions(
    [
      plan({ typeId: "cambio-aceite", name: "Cambio de aceite", assetId: "1" }),
      plan({ typeId: "frenos", name: "Frenos", assetId: "2" }),
      plan({ typeId: null, name: "Correa", assetId: "3" }),
    ],
    rangos,
  )

  // Frenos primero porque la empresa lo puso primero, no porque empiece
  // con F. El plan cargado a mano, que no esta en el catalogo, al final.
  assert.deepEqual(
    opciones.map((tipo) => tipo.label),
    ["Frenos", "Cambio de aceite", "Correa"],
  )
})

test("sin orden guardado el selector vuelve al alfabetico", () => {
  const opciones = buildTypeOptions(
    [plan({ typeId: "b", name: "Zeta" }), plan({ typeId: "a", name: "Alfa", assetId: "2" })],
    buildTypeRank([]),
  )

  assert.deepEqual(
    opciones.map((tipo) => tipo.label),
    ["Alfa", "Zeta"],
  )
})
