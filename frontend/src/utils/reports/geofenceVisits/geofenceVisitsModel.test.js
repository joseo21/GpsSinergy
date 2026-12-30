import test from "node:test"
import assert from "node:assert/strict"

import {
  PASADA_HASTA_S,
  rangosDeDias,
  buildGeofenceVisitsModel,
  buildGeofenceVisitsObservations,
  tiempoDeVisita,
} from "./geofenceVisitsModel.js"

const PERIODO = {
  desde: "2026-10-26", hasta: "2026-10-27",
  desdeTs: "2026-10-26T03:00:00+00:00", hastaTs: "2026-10-28T03:00:00+00:00",
}
const BODEGA = { id: "7", nombre: "Bodega Norte", tipo: "polygon", activa: true,
                 dias: { nocturno: 2, calculado: 0, sinDatos: 0 } }
const RUTA = { id: "8", nombre: "Ruta 5", tipo: "route", activa: true,
               dias: { nocturno: 2, calculado: 0, sinDatos: 0 } }
const VEHICULOS = [{ deviceId: "1", vehiculo: "AAAA11" }, { deviceId: "2", vehiculo: "BBBB22" }]

/* Un cruce en hora UTC; la local es tres horas antes. */
const cruce = (dev, gid, tipo, utc, extra = {}) => {
  const d = new Date(utc)
  const local = new Date(d.getTime() - 3 * 3600e3).toISOString().slice(0, 19)
  return { deviceId: dev, geofenceId: gid, cruce: tipo, inicio: d.toISOString(), inicioLocal: local,
           lat: -38.7, lng: -72.6, antes: false, fuente: "nocturno", ...extra }
}

test("una entrada y una salida son una visita, con su tiempo dentro", () => {
  const m = buildGeofenceVisitsModel({
    ...PERIODO, geocercas: [BODEGA], vehiculos: VEHICULOS,
    cruces: [cruce("1", "7", "entrada", "2026-10-26T12:00:00Z"),
             cruce("1", "7", "salida", "2026-10-26T13:30:00Z")],
  })
  assert.equal(m.visitas.length, 1)
  const v = m.visitas[0]
  assert.equal(v.estado, "completa")
  assert.equal(v.estadoTexto, "Visita: entró y salió")
  assert.equal(v.duracionS, 5400)
  assert.equal(v.vehiculo, "AAAA11")
  assert.equal(m.totals.segundosDentro, 5400)
  assert.equal(m.porVehiculo[0].segundosDentro, 5400)
  assert.equal(m.porDia.find((d) => d.fecha === "2026-10-26").visitas, 1)
})

test("lo raro se dice: ya estaba dentro, sigue dentro, salida sin entrada", () => {
  const m = buildGeofenceVisitsModel({
    ...PERIODO, geocercas: [BODEGA], vehiculos: VEHICULOS,
    cruces: [
      // Entró antes del período y salió dentro: se mide desde el inicio.
      cruce("1", "7", "entrada", "2026-10-25T20:00:00Z", { antes: true }),
      cruce("1", "7", "salida", "2026-10-26T05:00:00Z"),
      // Entró y no salió: abierta al cierre.
      cruce("1", "7", "entrada", "2026-10-27T10:00:00Z"),
      // Una salida sin nada antes, de otro vehículo.
      cruce("2", "7", "salida", "2026-10-26T09:00:00Z"),
    ],
  })
  const estados = m.visitas.map((v) => v.estado).sort()
  assert.deepEqual(estados, ["abierta", "antesDelInicio", "sinApertura"])
  const antes = m.visitas.find((v) => v.estado === "antesDelInicio")
  assert.equal(antes.segundosEnPeriodo, 2 * 3600, "recortada al inicio del período")
  assert.equal(antes.duracionS, 9 * 3600, "y entera aparte")
  const abierta = m.visitas.find((v) => v.estado === "abierta")
  assert.equal(abierta.segundosEnPeriodo, 17 * 3600, "hasta el cierre del período")
  assert.equal(m.totals.abiertas, 1)
  assert.equal(m.totals.sinPareja, 1)
})

test("cada cruce del período se usa una sola vez", () => {
  const cruces = []
  for (let i = 0; i < 6; i += 1) {
    const h = String(10 + i).padStart(2, "0")
    cruces.push(cruce("1", "7", "entrada", `2026-10-26T${h}:00:00Z`))
    if (i % 2 === 0) cruces.push(cruce("1", "7", "salida", `2026-10-26T${h}:20:00Z`))
  }
  cruces.push(cruce("1", "8", "entrada", "2026-10-26T11:00:00Z"))
  cruces.push(cruce("1", "8", "salida", "2026-10-26T12:00:00Z"))
  const m = buildGeofenceVisitsModel({ ...PERIODO, geocercas: [BODEGA, RUTA], vehiculos: VEHICULOS, cruces })
  assert.equal(m.visitas.reduce((s, v) => s + v.cruces, 0), cruces.length)
})

test("una ruta es un recorrido: entró al corredor y salió, no una excursión", () => {
  const m = buildGeofenceVisitsModel({ ...PERIODO, geocercas: [RUTA], vehiculos: VEHICULOS, cruces: [
    cruce("1", "8", "entrada", "2026-10-26T11:00:00Z"),
    cruce("1", "8", "salida", "2026-10-26T12:00:00Z"),
    cruce("2", "8", "entrada", "2026-10-27T20:00:00Z")] })
  const r = m.visitas.find((v) => v.equipoId === "1")
  assert.equal(r.estadoTexto, "Recorrido: entró a la ruta y salió")
  assert.equal(r.duracionS, 3600)
  assert.equal(m.totals.recorridos, 2)
  // La segunda sigue abierta: se mide hasta el cierre del período (03:00 UTC del 28).
  assert.equal(m.totals.segundosEnRuta, 3600 + 7 * 3600)
  assert.equal(m.totals.visitas, 0, "un recorrido no cuenta como visita a un área")
  const h = buildGeofenceVisitsObservations(m)
  assert.ok(h.some((x) => x.startsWith("1 vehículo sigue en la ruta Ruta 5 al cierre.")), h.join("\n"))
})

test("con «todas», una desactivada sin cruces no entra; elegida a mano, sí", () => {
  const vieja = { id: "5", nombre: "Ruta 5", tipo: "route", activa: false,
                  dias: { nocturno: 0, calculado: 0, sinDatos: 2 } }
  const cruces = [cruce("1", "8", "entrada", "2026-10-26T11:00:00Z")]
  const todas = buildGeofenceVisitsModel({ ...PERIODO, geocercas: [RUTA, vieja], vehiculos: VEHICULOS, cruces })
  assert.deepEqual(todas.porGeocerca.map((g) => g.geofenceId), ["8"])
  const elegidas = buildGeofenceVisitsModel({ ...PERIODO, geocercas: [RUTA, vieja], vehiculos: VEHICULOS,
    cruces, parametros: { geocercas: ["5", "8"] } })
  assert.equal(elegidas.porGeocerca.length, 2)
})

test("una visita con un cruce calculado se marca", () => {
  const m = buildGeofenceVisitsModel({
    ...PERIODO, geocercas: [BODEGA], vehiculos: VEHICULOS,
    cruces: [cruce("1", "7", "entrada", "2026-10-26T12:00:00Z"),
             cruce("1", "7", "salida", "2026-10-27T13:00:00Z", { fuente: "calculado" })],
  })
  assert.equal(m.visitas[0].fuente, "calculado")
  assert.equal(m.totals.calculadas, 1)
})

test("las geocercas sin visitas también figuran, con cero", () => {
  const m = buildGeofenceVisitsModel({ ...PERIODO, geocercas: [BODEGA, RUTA], vehiculos: VEHICULOS,
    cruces: [cruce("1", "7", "entrada", "2026-10-26T12:00:00Z"),
             cruce("1", "7", "salida", "2026-10-26T12:30:00Z")] })
  assert.equal(m.porGeocerca.length, 2)
  assert.equal(m.porGeocerca.find((g) => g.geofenceId === "8").visitas, 0)
  const h = buildGeofenceVisitsObservations(m)
  assert.ok(h.includes("Sin visitas en el período: Ruta 5."), h.join("\n"))
})

test("los hallazgos: abiertas, pasadas, días calculados y geocerca desactivada", () => {
  const cruces = []
  for (let i = 0; i < 10; i += 1) {
    const m = String(i * 3).padStart(2, "0")
    cruces.push(cruce("1", "7", "entrada", `2026-10-26T14:${m}:00Z`))
    cruces.push(cruce("1", "7", "salida", `2026-10-26T14:${m}:40Z`))
  }
  cruces.push(cruce("2", "7", "entrada", "2026-10-27T20:00:00Z"))
  const apagada = { id: "9", nombre: "Bodega Sur", tipo: "circle", activa: false,
                    dias: { nocturno: 0, calculado: 0, sinDatos: 2 } }
  const conCalculo = { ...BODEGA, dias: { nocturno: 1, calculado: 1, sinDatos: 0 } }
  // Elegidas a mano: con «todas», una desactivada sin cruces no entra.
  const m = buildGeofenceVisitsModel({ ...PERIODO, geocercas: [conCalculo, apagada], vehiculos: VEHICULOS,
                                       cruces, parametros: { geocercas: ["7", "9"] } })
  const h = buildGeofenceVisitsObservations(m)
  assert.ok(h.some((x) => x.startsWith("1 vehículo sigue dentro de Bodega Norte al cierre.")), h.join("\n"))
  assert.ok(h.includes(`El 100 % de las visitas a Bodega Norte duran menos de ${PASADA_HASTA_S / 60} minutos: son pasadas, no paradas.`), h.join("\n"))
  assert.ok(h.some((x) => x.startsWith("1 día-geocerca se calculó al pedir el informe")), h.join("\n"))
  assert.ok(h.some((x) => x.startsWith("Bodega Sur está desactivada")), h.join("\n"))
})

test("el tiempo que no se sabe no se escribe", () => {
  assert.equal(tiempoDeVisita(null), "—")
  assert.equal(tiempoDeVisita(30), "30 s")
})

test("una geocerca editada dice desde cuándo rige su forma y qué días se midieron con la anterior", () => {
  const editada = { ...BODEGA, formaActualDesde: "2026-10-02T15:30:00",
                    diasConFormaAnterior: ["2026-10-26", "2026-10-27"] }
  const m = buildGeofenceVisitsModel({ ...PERIODO, geocercas: [editada], vehiculos: VEHICULOS, cruces: [] })
  const h = buildGeofenceVisitsObservations(m)
  assert.ok(h.includes("Bodega Norte cambió de forma el 02-10-2026 a las 15:30: la forma actual rige " +
                       "desde entonces, y del 26-10 al 27-10 se midieron con la forma anterior."), h.join("\n"))
  const sinViejos = buildGeofenceVisitsModel({ ...PERIODO, vehiculos: VEHICULOS, cruces: [],
    geocercas: [{ ...editada, diasConFormaAnterior: [] }] })
  assert.ok(buildGeofenceVisitsObservations(sinViejos).some((x) => x.endsWith("todos los días del período se midieron con ella.")))
  const nunca = buildGeofenceVisitsModel({ ...PERIODO, geocercas: [BODEGA], vehiculos: VEHICULOS, cruces: [] })
  assert.ok(!buildGeofenceVisitsObservations(nunca).some((x) => x.includes("cambió de forma")))
})

test("los días seguidos se juntan en un rango", () => {
  assert.equal(rangosDeDias(["2026-10-05", "2026-10-01", "2026-10-03", "2026-10-04"]),
               "el 01-10 y del 03-10 al 05-10")
  assert.equal(rangosDeDias(["2026-09-30", "2026-10-01"]), "del 30-09 al 01-10")
})

test("cada geocerca dice QUIENES la visitaron (30-12-2026, asset-reports-7)", () => {
  const m = buildGeofenceVisitsModel({
    ...PERIODO, geocercas: [BODEGA, RUTA], vehiculos: VEHICULOS,
    cruces: [cruce("2", "7", "entrada", "2026-10-26T12:00:00Z"), cruce("2", "7", "salida", "2026-10-26T13:00:00Z"),
             cruce("1", "7", "entrada", "2026-10-26T14:00:00Z"), cruce("1", "7", "salida", "2026-10-26T15:00:00Z"),
             cruce("1", "7", "entrada", "2026-10-26T16:00:00Z"), cruce("1", "7", "salida", "2026-10-26T17:00:00Z")],
  })
  const bodega = m.porGeocerca.find((g) => g.geofenceId === "7")
  assert.deepEqual(bodega.quienes, ["AAAA11", "BBBB22"])
  assert.equal(bodega.vehiculos, 2)
  assert.deepEqual(m.porGeocerca.find((g) => g.geofenceId === "8").quienes, [])
})
