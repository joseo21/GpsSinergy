import assert from "node:assert/strict"
import test from "node:test"

import {
  buildFuelFindings,
  buildFuelObservations,
  buildFuelReportModel,
  litrosDePuntos,
  rendimientoDe,
} from "./fuelReportModel.js"

/*
 * Los numeros de estas pruebas son de produccion, medidos el
 * 07-10-2026. No son casos inventados: si alguno deja de cumplirse, lo
 * que cambio es el informe que ve el cliente.
 */

const ficha = (id, nombre, extra = {}) => ({
  deviceId: id, vehiculo: nombre, assetType: "truck",
  capacidadEstanqueL: null, ...extra,
})

const dia = (id, fecha, extra = {}) => ({
  device_id: id, fecha,
  ts_fin: `${fecha}T23:59:00Z`,
  paquetes: 100,
  litros_total: 0, n_total: 0, resets_total: 0, pozos_total: 0,
  litros_consumed: 0, n_consumed: 0, resets_consumed: 0, pozos_consumed: 0,
  nivel_fin: null, nivel_ts: null, n_nivel: 0, nivel_min: null, nivel_max: null,
  km: 0,
  ...extra,
})

test("los litros de los dias suman exactamente el total del vehiculo", () => {
  const m = buildFuelReportModel({
    vehiculos: [ficha(1, "SVZR80 CAN")],
    dias: [
      dia(1, "2026-09-22", { litros_total: 229.5, n_total: 100, km: 543 }),
      dia(1, "2026-09-23", { litros_total: 538.0, n_total: 100, km: 1274 }),
    ],
  })

  const v = m.assets[0]
  assert.equal(v.litros, 767.5)
  assert.equal(v.dias.reduce((t, d) => t + d.litros, 0), v.litros)
})

test("una sola fuente por vehiculo: nunca se suman las dos", () => {
  /*
   * PDSC14 manda las dos y coinciden en 0,1 %. Sumarlas daria 6.341 L
   * sobre un camion que gasto 3.184: es el error que este modulo existe
   * para no cometer.
   */
  const m = buildFuelReportModel({
    vehiculos: [ficha(1, "PDSC14 CAN")],
    dias: [dia(1, "2026-09-24", {
      litros_total: 3181.5, n_total: 9582,
      litros_consumed: 3184.7, n_consumed: 9582,
      km: 8211,
    })],
  })

  const v = m.assets[0]
  assert.ok(v.litros < 3200, `dio ${v.litros}`)
  assert.equal(v.fuente, "can_fuel_consumed", "gana la de mayor resolución")
  assert.ok(v.consumo.alternative, "la otra queda a la vista")
})

test("el que consume sin moverse va aparte, pero sus litros estan en el total", () => {
  // BYGY90: 93,4 L para recorrer 31 metros.
  const m = buildFuelReportModel({
    vehiculos: [ficha(1, "SVZR80 CAN"), ficha(2, "BYGY90 - CAN")],
    dias: [
      dia(1, "2026-09-22", { litros_total: 3958.5, n_total: 100, km: 10373 }),
      dia(2, "2026-09-22", { litros_total: 93.4, n_total: 100, km: 0.03 }),
    ],
  })

  assert.equal(m.sinRecorrido.length, 1)
  assert.equal(m.sinRecorrido[0].vehiculo, "BYGY90 - CAN")
  assert.equal(m.ranking.length, 1, "no entra al ranking")
  assert.equal(m.totals.litros, 4051.9, "sus litros SI estan en el total")
  // El promedio de la flota se mide sin el: 93 L en 30 metros lo hundiria.
  assert.ok(Math.abs(m.totals.rendimiento - 10373 / 3958.5) < 0.001)
})

test("el promedio de la flota es el total sobre el total", () => {
  /*
   * Promediar rendimientos le daria el mismo peso a un camion de diez
   * mil kilometros y a uno de doscientos.
   */
  const m = buildFuelReportModel({
    vehiculos: [ficha(1, "A"), ficha(2, "B")],
    dias: [
      dia(1, "2026-09-22", { litros_total: 1000, n_total: 100, km: 3000 }),
      dia(2, "2026-09-22", { litros_total: 10, n_total: 100, km: 50 }),
    ],
  })

  // 3.050 / 1.010 = 3,02, no el promedio de 3,00 y 5,00 que daria 4,00.
  assert.ok(Math.abs(m.totals.rendimiento - 3050 / 1010) < 0.001, m.totals.rendimiento)
})

test("la comparacion se hace sobre los vehiculos que estan en los dos periodos", () => {
  /*
   * El primer informe de esta flota decia "+1.141 % de consumo": los
   * equipos empezaron a mandar CAN el 24-09, asi que el periodo anterior
   * tenia casi nada. El numero era cierto y no servia para nada.
   */
  const m = buildFuelReportModel({
    vehiculos: [ficha(1, "viejo"), ficha(2, "nuevo")],
    dias: [
      dia(1, "2026-10-01", { litros_total: 100, n_total: 100, km: 300 }),
      dia(2, "2026-10-01", { litros_total: 900, n_total: 100, km: 2700 }),
    ],
    anteriorDias: [dia(1, "2026-09-01", { litros_total: 120, n_total: 100, km: 330 })],
  })

  assert.equal(m.comparacion.equipos, 1)
  assert.equal(m.comparacion.deTodos, false)
  // -16,7 % sobre el unico comparable, no +733 % sobre la flota entera.
  assert.ok(m.comparacion.litros < 0, `dio ${m.comparacion.litros}`)
})

test("sin periodo anterior comparable no se inventa una variacion", () => {
  const m = buildFuelReportModel({
    vehiculos: [ficha(1, "A")],
    dias: [dia(1, "2026-10-01", { litros_total: 100, n_total: 100, km: 300 })],
    anteriorDias: [],
  })

  assert.equal(m.comparacion, null)
})

test("el rendimiento no se calcula bajo el minimo de kilometros", () => {
  assert.equal(rendimientoDe(5, 10), null, "5 km no alcanzan para medir nada")
  assert.equal(rendimientoDe(100, 0), null, "sin litros no hay rendimiento")
  assert.ok(Math.abs(rendimientoDe(100, 40) - 2.5) < 0.001)
})

test("los puntos de nivel pasan a litros solo con la capacidad cargada", () => {
  assert.equal(litrosDePuntos(50, null), null, "sin capacidad no se inventa")
  assert.equal(litrosDePuntos(50, 300), 150)
})

test("el evento de un vehiculo con capacidad cargada trae sus litros", () => {
  const m = buildFuelReportModel({
    vehiculos: [ficha(1, "TCCF15", { capacidadEstanqueL: 200 })],
    dias: [dia(1, "2026-09-30", { litros_total: 100, n_total: 100, km: 300 })],
    eventos: [{
      deviceId: 1, tipo: "caida", desde: "2026-09-30T23:09:00Z",
      hasta: "2026-10-01T00:28:00Z", nivelIni: 62, nivelFin: 50,
      puntos: 12, minutos: 79, velMax: 0, lecturas: 2,
    }],
  })

  assert.equal(m.assets[0].eventos[0].litros, 24)
  assert.equal(m.totals.caidas, 1)
})

test("el hallazgo del peor rendimiento avisa si esta fuera de rango", () => {
  /*
   * "Cuatro veces peor" invita a buscar un conductor que gasta. Sobre un
   * vehiculo que trabaja parado hay que mirar otra cosa, y el informe no
   * deberia empujar al lector al lado equivocado.
   */
  const assets = [
    { vehiculo: "PLFL53", rendimiento: 3.45, litros: 1848, assetType: "truck",
      kmComb: 6367, consumo: {} },
    { vehiculo: "YT4817", rendimiento: 0.72, litros: 239, assetType: "truck",
      kmComb: 172, consumo: {} },
  ]
  const h = buildFuelFindings({
    conRecorrido: assets, sinRecorrido: [], ranking: assets,
    totals: { caidas: 0 },
  })

  assert.ok(h[0].detalle.includes("por debajo de lo esperable"), h[0].detalle)
})

test("un vehiculo sin nivel utilizable se informa con su motivo", () => {
  const m = buildFuelReportModel({
    vehiculos: [ficha(1, "YT4817 - CAN")],
    dias: [dia(1, "2026-09-24", { litros_total: 239.4, n_total: 100, km: 171 })],
    sinNivel: { 1: "el nivel llega siempre en 0 %: el equipo no lo mide" },
  })

  assert.equal(m.atencion.sinNivel.length, 1)
  assert.ok(m.atencion.sinNivel[0].motivoSinNivel.includes("no lo mide"))
})


/*
 * EL CAN QUE EMPIEZA A MITAD DEL PERIODO.
 *
 * El caso real medido el 22-10-2026: dos vehiculos tienen
 * `can_total_fuel_used` guardado bajo el numero «83» entre el 07-09 y el
 * 22-09 --16.387 lecturas-- porque el diccionario todavia no le ponia
 * nombre, y el informe los lee desde el 22-09. El dato guardado NO se
 * reescribe: el informe lo DICE.
 *
 * Es el mismo hecho que un equipo que empezo a mandar CAN mas tarde (la
 * flota empezo el 24-09), y para el que lee es la misma frase.
 */
test("el informe avisa desde cuando hay CAN cuando no cubre el periodo", () => {
  const m = buildFuelReportModel({
    desde: "2026-09-07",
    hasta: "2026-09-30",
    vehiculos: [ficha(1, "SVZR80 CAN"), ficha(2, "PDSC14 CAN")],
    dias: [
      // El 1 recorre desde el 07 y recien tiene litros desde el 22.
      dia(1, "2026-09-07", { km: 400 }),
      dia(1, "2026-09-22", { litros_total: 229.5, n_total: 100, km: 543 }),
      // El 2 tiene litros desde el primer dia del periodo.
      dia(2, "2026-09-07", { litros_total: 100.0, n_total: 100, km: 300 }),
    ],
  })

  const uno = m.assets.find((v) => v.deviceId === 1)
  const dos = m.assets.find((v) => v.deviceId === 2)

  assert.equal(uno.canDesde, "2026-09-22", "el primer dia con lecturas del contador")
  assert.equal(dos.canDesde, "2026-09-07")

  assert.deepEqual(
    m.atencion.canParcial.map((v) => v.deviceId), [1],
    "solo el que empieza despues del periodo entra en el aviso",
  )

  const o = buildFuelObservations(m).join(" ")
  assert.ok(o.includes("22-09-2026"),
    `la observacion dice la fecha en dd-mm-aaaa: ${o}`)
  assert.ok(o.includes("SVZR80 CAN") && !o.includes("PDSC14 CAN"),
    "nombra al vehiculo afectado y solo a ese")
  assert.ok(o.includes("kilómetros"),
    "y dice que los kilometros SI son de todo el periodo, que es lo que hace "
    + "que el numero se entienda")
})

test("sin periodo pedido no se inventa un aviso de CAN parcial", () => {
  /*
   * La vista previa arma el modelo sin `desde` para estimar. Sin periodo
   * no hay con que comparar, y un aviso que dijera «desde el 22-09» sin
   * decir desde cuando se pidio no significa nada.
   */
  const m = buildFuelReportModel({
    vehiculos: [ficha(1, "SVZR80 CAN")],
    dias: [dia(1, "2026-09-22", { litros_total: 229.5, n_total: 100, km: 543 })],
  })

  assert.equal(m.atencion.canParcial.length, 0)
  assert.ok(!buildFuelObservations(m).join(" ").includes("bus CAN solo en parte"))
})
