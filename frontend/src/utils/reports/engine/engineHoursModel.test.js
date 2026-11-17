import assert from "node:assert/strict"
import test from "node:test"

import {
  buildEngineHoursModel,
  buildEngineHoursObservations,
  etiquetaDeUmbral,
} from "./engineHoursModel.js"

const dia = (over = {}) => ({
  device_id: 1,
  fecha: "2026-10-01",
  vehiculo: "Camión 1",
  patente: "ABCD12",
  minutos_motor: 480,
  minutos_ralenti: 120,
  minutos_hueco: 0,
  episodios_ralenti: 6,
  episodios_hueco: 0,
  ralenti_mas_largo_s: 1800,
  km_gps: 150,
  paquetes: 900,
  ...over,
})

const modelo = (dias, extra = {}) =>
  buildEngineHoursModel({ dias, desde: "2026-10-01", hasta: "2026-10-03", ...extra })

test("motor = marcha + ralentí + tiempo sin reporte, siempre", () => {
  const m = modelo([
    dia(),
    dia({ fecha: "2026-10-02", minutos_ralenti: 90, minutos_hueco: 45 }),
    dia({ device_id: 2, vehiculo: "Camión 2", minutos_ralenti: 30 }),
  ])

  for (const f of m.rows) {
    assert.equal(
      f.minutosMarcha + f.minutosRalenti + f.minutosHueco,
      f.minutosMotor,
      `${f.label} no cierra`,
    )
  }

  const t = m.totals
  assert.equal(t.minutosMarcha + t.minutosRalenti + t.minutosHueco, t.minutosMotor)
})

test("el porcentaje de ralentí es sobre el motor encendido, no sobre el día", () => {
  // 480 min de motor, 120 de ralenti: 25%. Sobre el dia entero seria 8,3%.
  const m = modelo([dia()])
  assert.equal(m.rows[0].pctRalenti, 25)
  assert.equal(m.totals.pctRalenti, 25)
})

test("la ignición pegada va aparte y NO cuenta en el ralentí de la flota", () => {
  const normal = dia({ minutos_motor: 480, minutos_ralenti: 120 })
  // Mas de 20 h de motor con menos de 1 km: la misma regla del kilometraje.
  const pegada = dia({
    device_id: 9, vehiculo: "Grúa", fecha: "2026-10-02",
    minutos_motor: 1300, minutos_ralenti: 1200, km_gps: 0.3,
  })

  const m = modelo([normal, pegada])

  assert.equal(m.attention.stuckIgnition.length, 1)
  assert.equal(m.attention.stuckIgnition[0].label, "Grúa")

  // Sin la regla, el ralenti de la flota seria 1320/1780 = 74%.
  assert.equal(m.totals.pctRalenti, 25, "la grúa no entra en el porcentaje")
  assert.equal(m.totals.assets, 1, "ni en la cuenta de vehículos")
})

test("un día sin un minuto de motor va aparte, no como 0% de ralentí", () => {
  const m = modelo([
    dia(),
    dia({ device_id: 3, vehiculo: "Camión 3", minutos_motor: 0, minutos_ralenti: 0, km_gps: 0 }),
  ])

  assert.equal(m.attention.noEngine.length, 1)
  assert.equal(m.rows.length, 1, "no aparece como una fila con 0%")
})

test("el tiempo sin reporte se informa pero no se suma al ralentí", () => {
  const m = modelo([dia({ minutos_ralenti: 90, minutos_hueco: 60 })])

  assert.equal(m.attention.withGap.length, 1)
  assert.equal(m.totals.minutosRalenti, 90, "el hueco no entra al ralentí")
  assert.equal(m.totals.minutosHueco, 60, "pero se informa")
  // Y no se lo come la marcha: 480 - 90 - 60 = 330.
  assert.equal(m.totals.minutosMarcha, 330)
})

test("los DOS rankings dan ordenes distintos, que es para lo que están", () => {
  /*
   * El de ruta acumula mas HORAS de ralenti; la gruita tiene mas
   * PROPORCION. Con un solo ranking, uno de los dos no se ve.
   */
  const ruta = dia({ device_id: 1, vehiculo: "Camión ruta", minutos_motor: 600, minutos_ralenti: 120 })
  const grua = dia({ device_id: 2, vehiculo: "Grúa patio", minutos_motor: 120, minutos_ralenti: 80 })

  const m = modelo([ruta, grua])

  assert.deepEqual(m.ranking.porHoras.map((f) => f.label), ["Camión ruta", "Grúa patio"])
  assert.deepEqual(m.ranking.porPorcentaje.map((f) => f.label), ["Grúa patio", "Camión ruta"])
  assert.equal(m.totals.peorVehiculo.label, "Grúa patio")
})

test("un vehículo con casi nada de motor no encabeza el ranking por proporción", () => {
  // 10 min de motor y 9 de ralenti son 90%, pero no dicen nada.
  const serio = dia({ device_id: 1, vehiculo: "Camión", minutos_motor: 600, minutos_ralenti: 300 })
  const anecdota = dia({ device_id: 2, vehiculo: "Ocasional", minutos_motor: 10, minutos_ralenti: 9 })

  const m = modelo([serio, anecdota])

  assert.deepEqual(m.ranking.porPorcentaje.map((f) => f.label), ["Camión"])
  assert.equal(m.totals.peorVehiculo.label, "Camión")
})

test("la etiqueta del umbral dice lo que se pidió", () => {
  assert.equal(etiquetaDeUmbral(0), "sin mínimo")
  assert.equal(etiquetaDeUmbral(30), "desde 30 s")
  assert.equal(etiquetaDeUmbral(60), "desde 1 min")
  assert.equal(etiquetaDeUmbral(300), "desde 5 min")
  assert.equal(etiquetaDeUmbral(90), "desde 1.5 min")
})

test("las observaciones usan coma decimal, no punto", () => {
  const m = modelo([
    dia({ minutos_motor: 480, minutos_ralenti: 300 }),
    dia({ device_id: 2, vehiculo: "Otro", minutos_motor: 480, minutos_ralenti: 100, minutos_hueco: 35 }),
  ])
  const obs = buildEngineHoursObservations(m).join(" ")

  assert.ok(!/\d\.\d/.test(obs), `hay un punto decimal en: ${obs}`)
  assert.ok(/,\d/.test(obs), "y sí hay coma decimal")
})

test("con el umbral puesto, el informe lo dice", () => {
  const m = modelo([dia()], { umbral: 300 })
  const obs = buildEngineHoursObservations(m)

  assert.ok(obs.some((o) => o.includes("5 min")), "la observación nombra el umbral")
})

test("la serie por día no mezcla los que van aparte", () => {
  const m = modelo([
    dia({ fecha: "2026-10-01", minutos_motor: 480, minutos_ralenti: 120 }),
    dia({ device_id: 9, vehiculo: "Grúa", fecha: "2026-10-01",
          minutos_motor: 1300, minutos_ralenti: 1200, km_gps: 0.3 }),
  ])

  const d = m.serie.find((x) => x.fecha === "2026-10-01")
  assert.equal(d.vehiculos, 1)
  assert.equal(d.pctRalenti, 25)
})

test("un día sin detalle de episodios no se informa como 0% de ralentí", () => {
  /*
   * Los dias anteriores a `ralenti_episodios` (06-10-2026) tienen el
   * ralenti en el resumen pero ningun episodio, y su telemetria ya salio
   * de los 90 dias de Aurora. Decir "0%" seria afirmar que no hubo
   * ralenti cuando lo que pasa es que no se sabe como se repartio.
   */
  const viejo = dia({
    fecha: "2026-07-07", minutos_ralenti: 0, episodios_ralenti: 0,
    episodios_totales: 0, minutos_ralenti_resumen: 525,
  })
  const nuevo = dia({ fecha: "2026-10-01", episodios_totales: 6, minutos_ralenti_resumen: 120 })

  const m = modelo([viejo, nuevo])

  assert.equal(m.attention.withoutDetail.length, 1)
  assert.equal(m.attention.withoutDetail[0].fecha, "2026-07-07")
  assert.equal(m.rows[0].dias.length, 1, "el día viejo no entra en la fila del vehículo")
  assert.equal(m.totals.pctRalenti, 25, "ni en el porcentaje de la flota")
})

test("con un umbral alto, cero episodios filtrados NO es 'sin detalle'", () => {
  /*
   * La distincion que hace falta: "ningun rato llegó al mínimo" es un
   * resultado legitimo del umbral y tiene que contar como 0, no caer en
   * la sección de los días sin detalle.
   */
  const d = dia({
    minutos_ralenti: 0, episodios_ralenti: 0,
    episodios_totales: 9, minutos_ralenti_resumen: 40,
  })

  const m = modelo([d], { umbral: 1800 })

  assert.equal(m.attention.withoutDetail.length, 0)
  assert.equal(m.rows.length, 1)
  assert.equal(m.totals.pctRalenti, 0, "cero de verdad: nada llegó al mínimo")
})

/* ── El resumen ───────────────────────────────────────────────────── */

const COMBUSTIBLE = {
  truck: { litrosHora: 3.49, propio: false },
  car: { litrosHora: 1.2, propio: false },
  otro: { litrosHora: 2, propio: false },
}

const PRECIO = { precioLitro: 1100, moneda: "CLP", deLaPeticion: true }

test("el costo usa el consumo de CADA tipo, no uno solo para la flota", () => {
  /*
   * Medido el 06-10-2026: dos camiones de esta flota dieron 3,49 y 15,33
   * L/h. Un parametro unico da un costo con un error enorme -- y de hecho
   * el primer intento perdia `assetType` al agregar por vehiculo y caia
   * en `otro` para TODA la flota: 1.217 L donde eran 1.651, un 36% menos.
   */
  const m = modelo(
    [
      dia({ device_id: 1, vehiculo: "Camión", asset_type: "truck", minutos_ralenti: 600 }),
      dia({ device_id: 2, vehiculo: "Auto", asset_type: "car", minutos_ralenti: 600 }),
    ],
    { combustible: COMBUSTIBLE, precio: PRECIO },
  )

  const c = m.resumen.costo
  // 10 h a 3,49 + 10 h a 1,20 = 46,9 L. Con un unico parametro `otro`
  // (2,0 L/h) darian 40 L, y el caso no distinguiria nada.
  assert.equal(c.litros, Math.round(10 * 3.49 + 10 * 1.2))
  assert.equal(c.costo, Math.round((10 * 3.49 + 10 * 1.2) * 1100))

  const tipos = c.parametros.map((p) => p.assetType).sort()
  assert.deepEqual(tipos, ["car", "truck"], "dice qué parámetro usó para cada tipo")
})

test("la comparación es sobre el PORCENTAJE, no sobre las horas", () => {
  /*
   * El caso real del 06-10-2026: el ralenti subio 45% en horas mientras
   * el porcentaje BAJABA, porque la flota trabajo 54% mas. Un informe que
   * titule "subio 45%" dice lo contrario de lo que paso.
   */
  const actual = modelo(
    [dia({ minutos_motor: 1000, minutos_ralenti: 170 })],
    { anterior: { minutosMotor: 600, minutosRalenti: 108, pctRalenti: 18 } },
  )

  const c = actual.resumen.comparacion
  assert.equal(c.pctAnterior, 18)
  assert.equal(actual.totals.pctRalenti, 17)
  assert.equal(c.puntos, -1, "un punto menos")
  assert.equal(c.mejora, true, "menos ralentí es mejor, aunque las horas suban")
  assert.ok(c.variacionHoras > 0, "y las horas efectivamente subieron")
})

test("sin período anterior suficiente, se dice en vez de inventar una variación", () => {
  const sinNada = modelo([dia()], { anterior: null })
  assert.equal(sinNada.resumen.comparacion, null)
  assert.ok(
    buildEngineHoursObservations(sinNada).some((o) => /[Ss]in datos del período anterior/.test(o)),
    "lo dice en los hallazgos",
  )

  // Con un período anterior ridículo tampoco se compara.
  const flaco = modelo([dia()], { anterior: { minutosMotor: 30, minutosRalenti: 20, pctRalenti: 66 } })
  assert.equal(flaco.resumen.comparacion, null)
})

test("el resumen dice con cuántos vehículos se calculó y cuántos quedaron fuera", () => {
  const m = modelo([
    dia({ device_id: 1 }),
    dia({ device_id: 9, vehiculo: "Grúa", minutos_motor: 1300, minutos_ralenti: 1200, km_gps: 0.3 }),
    dia({ device_id: 8, vehiculo: "Parado", minutos_motor: 0, minutos_ralenti: 0, km_gps: 0 }),
  ])

  const q = m.resumen.calidad
  assert.equal(q.conDatos, 1)
  assert.equal(q.total, 3)
  assert.equal(q.ignicionPegada, 1)
  assert.equal(q.sinMotor, 1)
})

test("sin precio se informan los LITROS y no se inventa un costo", () => {
  /*
   * El precio del litro cambia todas las semanas y cada empresa paga
   * distinto. Poner uno nuestro seria peor que no decir nada: nadie
   * sabria que es inventado.
   */
  const m = modelo(
    [dia({ asset_type: "truck", minutos_ralenti: 600 })],
    { combustible: COMBUSTIBLE, precio: null },
  )

  const c = m.resumen.costo
  assert.equal(c.litros, Math.round(10 * 3.49), "los litros sí se estiman")
  assert.equal(c.costo, null, "pero no hay costo")
  assert.equal(c.precioLitro, null)
  assert.equal(c.moneda, null)
})

test("el informe dice qué precio usó, y de cuándo es si venía guardado", () => {
  const escrito = modelo([dia({ asset_type: "truck", minutos_ralenti: 600 })], {
    combustible: COMBUSTIBLE,
    precio: { precioLitro: 1250, moneda: "CLP", deLaPeticion: true },
  })
  assert.equal(escrito.resumen.costo.precioLitro, 1250)
  assert.equal(escrito.resumen.costo.precioDe, null, "lo escribió quien pidió el informe")

  // El caso del programado: nadie escribe el precio, se usa el ultimo
  // guardado y el informe tiene que decir de que fecha es.
  const guardado = modelo([dia({ asset_type: "truck", minutos_ralenti: 600 })], {
    combustible: COMBUSTIBLE,
    precio: {
      precioLitro: 1180, moneda: "CLP",
      registradoEn: "2026-10-01T12:00:00Z", deLaPeticion: false,
    },
  })
  assert.equal(guardado.resumen.costo.precioLitro, 1180)
  assert.equal(guardado.resumen.costo.precioDe, "2026-10-01T12:00:00Z")
})

test("las fechas de los hallazgos van en palabras, no en formato de base", () => {
  /*
   * "2026-09-29" es como la guarda la base. Este informe se manda a
   * clientes: ahi se lee "29 de septiembre".
   */
  const m = modelo([
    dia({ fecha: "2026-09-29", minutos_ralenti: 300 }),
    dia({ fecha: "2026-09-30", minutos_ralenti: 60 }),
  ])
  const obs = buildEngineHoursObservations(m).join(" ")

  assert.ok(/29 de septiembre/.test(obs), `esperaba la fecha en palabras: ${obs}`)
  assert.ok(!/\d{4}-\d{2}-\d{2}/.test(obs), "y ninguna fecha en formato de base")
})

test("el porcentaje de ralentí sale del motor en SEGUNDOS", () => {
  /*
   * El caso real: BYGY90 el 05-10-2026. 13,27 min de motor --guardados
   * redondeados como 13-- contra 796 s de ralentí daban 102,1%. Con los
   * segundos da 100%.
   */
  const m = modelo([
    dia({ minutos_motor: 13, segundos_motor: 796, minutos_ralenti: 796 / 60, km_gps: 0.2 }),
  ])

  assert.equal(m.rows[0].pctRalenti, 100)
  assert.ok(m.rows[0].pctRalenti <= 100, "nunca más de 100%")
})

test("sin segundos_motor se usa el minuto redondeado, pero con tope", () => {
  // Los días anteriores a la columna: su telemetría ya salió de los 90
  // días y no se pueden recalcular. Siguen saliendo, nunca sobre 100%.
  const m = modelo([dia({ minutos_motor: 13, segundos_motor: null, minutos_ralenti: 13.27 })])

  assert.equal(m.rows[0].pctRalenti, 100, "el tope los contiene")
})

test("un equipo CON contador CAN no se marca como posible falla", () => {
  /*
   * YT4817 pasa el 92% de su tiempo de motor en ralentí y casi no se
   * mueve, pero su contador CAN marca 15,33 L/h en esos ratos.
   *
   * Eso prueba que el motor está encendido y gastando --o sea que el
   * sensor NO está mal cableado-- y por eso no es una falla de datos.
   * No prueba que esté trabajando: sigue contando como ralentí normal
   * hasta que alguien lo marque como operativo en la ficha.
   */
  const conCan = dia({
    device_id: 1, vehiculo: "YT4817 - CAN", tiene_can: true,
    minutos_motor: 600, minutos_ralenti: 580,
  })
  const sinCan = dia({
    device_id: 2, vehiculo: "Sospechoso", tiene_can: false,
    minutos_motor: 600, minutos_ralenti: 580,
  })

  const m = modelo([conCan, sinCan])

  assert.deepEqual(m.attention.technical.map((f) => f.label), ["Sospechoso"])
})

test("los equipos sin identificar van aparte y no a los totales", () => {
  const m = modelo([
    dia({ device_id: 1, vehiculo: "Camión 1", minutos_ralenti: 120 }),
    dia({ device_id: 5, vehiculo: "863719067362203", minutos_ralenti: 120 }),
    dia({ device_id: 6, vehiculo: "SIMPLE", minutos_ralenti: 120 }),
  ])

  assert.deepEqual(m.attention.unidentified.map((d) => d.label).sort(),
                   ["863719067362203", "SIMPLE"])
  assert.deepEqual(m.rows.map((f) => f.label), ["Camión 1"])
  assert.equal(m.totals.assets, 1)
})

test("el nombre se limpia al mostrar, sin tocar el dato", () => {
  const m = modelo([
    dia({ device_id: 1, vehiculo: "KXSG70 -  CAN" }),
    dia({ device_id: 2, vehiculo: "CCRC93   -VARILLA" }),
    dia({ device_id: 3, vehiculo: " SLLT56 - 379 - ´PUERTA " }),
  ])

  assert.deepEqual(m.rows.map((f) => f.label).sort(), [
    "CCRC93 - VARILLA", "KXSG70 - CAN", "SLLT56 - 379 - PUERTA",
  ])
})
