import assert from "node:assert/strict"
import test from "node:test"

import {
  acumularContador,
  acumuladoPorLectura,
  buildFuelConsumption,
  buildFuelConsumptionFromTotals,
  buildFuelEfficiency,
  buildFuelUsageSeries,
} from "./fuelConsumptionModel.js"

const punto = (minuto, variables) => ({
  timestamp: `2026-09-22T13:${String(minuto).padStart(2, "0")}:00`,
  ...Object.fromEntries(Object.entries(variables).map(([k, v]) => [`io:${k}`, v])),
})

test("el consumo es la diferencia, nunca la suma", () => {
  /*
   * Es el mismo error que dio treinta y un millones de kilometros
   * sumando odometros absolutos. Sumar estas cuatro lecturas daria
   * 976.516 unidades; la respuesta son 6.
   */
  const puntos = [
    punto(0, { can_total_fuel_used: 244160 }),
    punto(1, { can_total_fuel_used: 244162 }),
    punto(2, { can_total_fuel_used: 244164 }),
    punto(3, { can_total_fuel_used: 244166 }),
  ]

  assert.equal(buildFuelConsumption(puntos).liters, 6)
})

test("si las dos coinciden, el dato queda verificado por dos contadores", () => {
  const puntos = [
    punto(0, { can_total_fuel_used: 1000, can_fuel_consumed: 50 }),
    punto(1, { can_total_fuel_used: 1030, can_fuel_consumed: 80 }),
  ]

  const consumo = buildFuelConsumption(puntos)

  // 30 y no 60: una sola fuente por vehiculo y periodo.
  assert.equal(consumo.liters, 30)
  assert.equal(consumo.selection, "coinciden")
  assert.equal(consumo.agreement.verified, true)
  // Empatadas en confianza, gana la de escalon mas fino (0,1 contra 0,5).
  assert.equal(consumo.source, "can_fuel_consumed")
})

test("sin el del vehiculo, cae al del adaptador", () => {
  const puntos = [punto(0, { can_fuel_consumed: 50 }), punto(1, { can_fuel_consumed: 95 })]
  const consumo = buildFuelConsumption(puntos)

  assert.equal(consumo.source, "can_fuel_consumed")
  assert.equal(consumo.liters, 45)
})

test("el equipo que no manda ninguna no consumio cero: no hay dato", () => {
  const consumo = buildFuelConsumption([punto(0, { can_engine_rpm: 900 })])

  assert.equal(consumo.reported, false)
  assert.equal(consumo.liters, null)
})

test("un contador que baja es un reinicio, no consumo negativo", () => {
  // 120 -> 128 (8), reinicio, 0 -> 15 (15). Total 23, nunca -113.
  const { total, resets } = acumularContador([120, 128, 0, 6, 15])

  assert.equal(total, 23)
  assert.equal(resets, 1)
})

test("tras un reinicio no se inventa lo que paso en el medio", () => {
  /*
   * Entre la ultima lectura vieja y la primera nueva no se sabe que
   * paso. Sumar el valor nuevo entero solo seria correcto si el contador
   * arrancara siempre en cero, y un equipo de reemplazo puede traer
   * kilometros propios.
   */
  const { total, resets } = acumularContador([800, 820, 5, 30])

  // 20 antes del reinicio + 25 despues. El 5 del arranque no se suma.
  assert.equal(total, 45)
  assert.equal(resets, 1)
})

test("varios reinicios seguidos se cuentan todos", () => {
  const { total, resets } = acumularContador([10, 14, 2, 5, 1, 4])

  // (14-10) + (5-2) + (4-1) = 4 + 3 + 3 = 10. Los arranques no se suman.
  assert.equal(total, 10)
  assert.equal(resets, 2)
})

test("una sola lectura no permite medir un periodo", () => {
  const consumo = buildFuelConsumption([punto(0, { can_total_fuel_used: 500 })])

  assert.equal(consumo.reported, true)
  assert.equal(consumo.measurable, false)
  assert.equal(consumo.liters, 0)
})

test("las lecturas se ordenan por fecha antes de restar", () => {
  // Si llegan desordenadas, restar en orden de llegada inventa reinicios.
  const puntos = [
    punto(5, { can_total_fuel_used: 150 }),
    punto(0, { can_total_fuel_used: 100 }),
    punto(2, { can_total_fuel_used: 120 }),
  ]

  const consumo = buildFuelConsumption(puntos)

  assert.equal(consumo.liters, 50)
  assert.equal(consumo.resets, 0)
})

test("un cero es una lectura; ausente no", () => {
  const consumo = buildFuelConsumption([
    punto(0, { can_total_fuel_used: 0 }),
    punto(1, { can_total_fuel_used: 4 }),
  ])

  assert.equal(consumo.reported, true)
  assert.equal(consumo.liters, 4)
})

test("el rendimiento necesita los dos numeros", () => {
  assert.equal(buildFuelEfficiency(49, 156.1).toFixed(1), "31.4")
  assert.equal(buildFuelEfficiency(49, 0), null)
  assert.equal(buildFuelEfficiency(null, 100), null)
})

/* Un camion que recorrio 200 km: a 3 km/L deberia gastar unos 65 L. */
const viaje = (litrosTotal, litrosConsumed) => [
  punto(0, { can_total_fuel_used: 1000, can_fuel_consumed: 500 }),
  punto(59, {
    can_total_fuel_used: 1000 + litrosTotal,
    can_fuel_consumed: 500 + litrosConsumed,
  }),
]

test("si difieren, gana la que da un rendimiento creible para ese vehiculo", () => {
  // 65 L en 200 km = 3,1 km/L (camion, creible).
  // 12 L en 200 km = 16,7 km/L (imposible para un camion).
  const consumo = buildFuelConsumption(viaje(65, 12), { km: 200, assetType: "truck" })

  assert.equal(consumo.source, "can_total_fuel_used")
  assert.equal(consumo.liters, 65)
  assert.equal(consumo.selection, "por-rendimiento")
  assert.match(consumo.selectionReason, /se descartó Consumo acumulado \(CAN\)/)
  assert.match(consumo.selectionReason, /fuera de rango/)
  // La descartada queda visible, no se borra.
  assert.equal(consumo.alternative.liters, 12)
})

test("el rango depende del tipo: lo creible en camioneta no lo es en camion", () => {
  // 15 L en 150 km = 10 km/L: creible en camioneta, imposible en camion.
  const puntos = [
    punto(0, { can_total_fuel_used: 1000, can_fuel_consumed: 500 }),
    punto(59, { can_total_fuel_used: 1050, can_fuel_consumed: 515 }),
  ]

  const camioneta = buildFuelConsumption(puntos, { km: 150, assetType: "pickup" })
  const camion = buildFuelConsumption(puntos, { km: 150, assetType: "truck" })

  assert.equal(camioneta.source, "can_fuel_consumed")
  assert.equal(camion.source, "can_total_fuel_used")
})

test("por debajo de 20 km no se juzga credibilidad: gana la resolucion", () => {
  /*
   * `can_total_fuel_used` sube de a 0,5 L: en un trayecto corto un
   * escalon de mas cambia el rendimiento al doble y no alcanza para
   * descartar nada.
   */
  const consumo = buildFuelConsumption(viaje(3, 1), { km: 8, assetType: "truck" })

  assert.equal(consumo.selection, "sin-evaluar")
  assert.equal(consumo.source, "can_fuel_consumed")
  assert.match(consumo.selectionReason, /menos de 20 km/)
})

test("si ninguna es creible se informa igual, con aviso", () => {
  // 500 L y 300 L en 200 km: 0,4 y 0,7 km/L. Ninguna cierra.
  const consumo = buildFuelConsumption(viaje(500, 300), { km: 200, assetType: "truck" })

  assert.equal(consumo.selection, "ninguna-creible")
  // El dato se muestra: no se oculta ni se corrige en silencio.
  assert.ok(consumo.liters > 0)
  assert.match(consumo.warning, /ninguna da un rendimiento esperable/)
})

test("la maquinaria se juzga por litros por hora, no por km/L", () => {
  // 40 L en 4 h = 10 L/h, creible. La otra da 250 L = 62 L/h, no.
  const consumo = buildFuelConsumption(viaje(250, 40), {
    km: 3,
    hours: 4,
    assetType: "machinery",
  })

  assert.equal(consumo.source, "can_fuel_consumed")
  assert.equal(consumo.liters, 40)
  assert.match(consumo.selectionReason, /L\/h/)
})

test("con una sola fuente se dice que es la unica", () => {
  const consumo = buildFuelConsumption(
    [punto(0, { can_fuel_consumed: 10 }), punto(1, { can_fuel_consumed: 55 })],
    { km: 100, assetType: "truck" },
  )

  assert.equal(consumo.selection, "unica-fuente")
  assert.match(consumo.selectionReason, /única que reporta/)
})

test("el acumulado por fila arranca en cero y cierra en el total", () => {
  /*
   * La columna mostraba el contador de fabrica (803,2 L) en cada fila:
   * el mismo numero que la columna cruda de al lado y sin relacion con el
   * viaje. Lo util es cuanto lleva gastado en este periodo.
   */
  const puntos = [
    punto(0, { can_fuel_consumed: 803.2 }),
    punto(1, { can_fuel_consumed: 830.0 }),
    punto(2, { can_fuel_consumed: 861.8 }),
  ]

  const { valores, consumo } = buildFuelUsageSeries(puntos, { km: 200, assetType: "truck" })

  // Se compara redondeado: la resta de decimales arrastra ruido binario y
  // el informe muestra un decimal, no dieciseis.
  assert.deepEqual(
    valores.map((valor) => Number(valor.toFixed(1))),
    [0, 26.8, 58.6],
  )
  assert.equal(valores.at(-1).toFixed(1), consumo.liters.toFixed(1))
})

test("el acumulado tambien absorbe un reinicio", () => {
  const puntos = [
    punto(0, { can_fuel_consumed: 100 }),
    punto(1, { can_fuel_consumed: 108 }),
    punto(2, { can_fuel_consumed: 0 }),
    punto(3, { can_fuel_consumed: 5 }),
  ]

  assert.deepEqual(buildFuelUsageSeries(puntos).valores, [0, 8, 8, 13])
})

test("una bajada chica es ruido del equipo, no un reinicio", () => {
  /*
   * En esta flota hay saltos de -6 y -627 metros en el odometro: ruido,
   * no un contador que volvio a cero. Tratarlos como reinicio sumaria el
   * contador ENTERO -- 244.364 L por un retroceso de una decima -- que es
   * el mismo error de sumar valores absolutos, disfrazado.
   *
   * El total es 10 y no 10,1: entre la primera y la ultima lectura el
   * contador subio 10. La version anterior daba 10,1 porque sumaba el
   * salto de 6,1 desde el valor retrocedido, contando dos veces la
   * decima que ya habia contado al subir. Contar contra el maximo ya
   * alcanzado no permite cobrar dos veces el mismo terreno.
   */
  const { total, resets } = acumularContador([244360, 244364, 244363.9, 244370])

  assert.ok(Math.abs(total - 10) < 0.001, `dio ${total}`)
  assert.equal(resets, 0)
})

/* ------------------------------------------------------------------ *
 * EL POZO: EL CONTADOR CAE Y VUELVE
 *
 * Las series de estas pruebas son las de produccion, medidas el
 * 07-10-2026 sobre 30 dias. Los valores de antes y de despues del pozo
 * son los reales, no inventados.
 * ------------------------------------------------------------------ */

test("el contador que cae a cero y vuelve no consumio el contador entero", () => {
  /*
   * SCLK84 el 10-05: el contador se fue a 0 durante 4,8 h y volvio al
   * MISMO valor. La regla vieja no sumaba la bajada pero si la subida de
   * vuelta, y el equipo informaba 220.432 L en el mes.
   */
  const { total, pozos, resets } = acumularContador([
    216763.0, 218451.0, 0, 0, 0, 218451.0, 218744.5,
  ])

  assert.ok(Math.abs(total - 1981.5) < 0.001, `dio ${total}`)
  assert.equal(pozos, 1, "el pozo se cuenta una vez, no una por lectura")
  assert.equal(resets, 0, "un pozo no es un reinicio")
})

test("el pozo que no vuelve es un reinicio y lo que sigue se cuenta", () => {
  /*
   * La otra cara: si el contador se queda abajo, arranco de nuevo. No se
   * inventa lo que paso en el medio, pero lo posterior es consumo real y
   * tiene que sumar. Contra el maximo viejo se perderia entero.
   */
  const { total, pozos, resets } = acumularContador([85769.0, 0, 12.5, 40.0])

  assert.ok(Math.abs(total - 40) < 0.001, `dio ${total}`)
  assert.equal(resets, 1)
  assert.equal(pozos, 0)
})

test("el pozo abierto al final del periodo no borra lo medido", () => {
  // PHLG30 el 10-07: 19 lecturas en 0 al cierre, sin vuelta posible.
  const { total, resets } = acumularContador([84758.3, 85769.0, 0, 0, 0])

  assert.ok(Math.abs(total - 1010.7) < 0.001, `dio ${total}`)
  assert.equal(resets, 1, "sin vuelta no se puede afirmar que fue un pozo")
})

test("el pozo del odometro: una lectura baja aislada no son 76.000 km", () => {
  /*
   * El equipo 866948061373067 daba 80.662 km contra 4.542 del odometro
   * del equipo. Una sola lectura fuera de linea y la vuelta sumaba
   * 76.002 km de un paso. Es el mismo pozo, en metros y sin pasar por
   * cero, y por eso la regla no puede ser "ignorar los ceros".
   */
  const { total, pozos } = acumularContador([
    203372150, 203464875, 129121030, 205123675, 205160000,
  ])

  assert.equal(total, 205160000 - 203372150)
  assert.equal(pozos, 1, "bajar 74 millones de metros no es ruido de medicion")
})

test("el acumulado por fila sale del mismo recorrido que el total", () => {
  /*
   * La condicion que importa: la ultima entrada de la columna por fila y
   * el total del periodo son el mismo numero por construccion. La
   * columna tenia su propia cuenta, con la regla vieja de sumar el valor
   * nuevo entero al bajar, y sobre este pozo mostraba +218.451 L.
   */
  const lecturas = [216763.0, 218451.0, 0, 218451.0, 218744.5]
  const corrido = acumuladoPorLectura(lecturas)
  const { total } = acumularContador(lecturas)

  assert.equal(corrido[0], 0)
  assert.equal(corrido.at(-1), total)
  assert.ok(Math.max(...corrido) <= total, "ninguna fila puede pasarse del total")
})

test("el acumulado deja null donde el equipo no mando lectura", () => {
  const corrido = acumuladoPorLectura([100, null, 108, undefined, 112])

  assert.deepEqual(corrido, [0, null, 8, null, 12])
})

/* ------------------------------------------------------------------ *
 * UNA VARIABLE CONSTANTE NO ES UNA FUENTE
 * ------------------------------------------------------------------ */

test("la variable que llega siempre igual no tapa a la que mide", () => {
  /*
   * Dos equipos mandan `can_fuel_consumed` en 0,0 en todas sus lecturas
   * -- 7.079 y 3.715 -- mientras la otra sube normalmente. Como la
   * constante tiene mejor resolucion, la regla la elegia y el consumo
   * salia 0 L tapando 1.256,5 L reales.
   */
  const consumo = buildFuelConsumptionFromTotals(
    {
      can_total_fuel_used: { liters: 1256.5, readings: 7079, resets: 0 },
      can_fuel_consumed: { liters: 0, readings: 7079, resets: 0 },
    },
    { km: 4542, assetType: "car" },
  )

  assert.equal(consumo.source, "can_total_fuel_used")
  assert.equal(consumo.liters, 1256.5)
})

test("si las dos vienen constantes, el periodo si fue de cero consumo", () => {
  /*
   * Un vehiculo parado no es un equipo roto. Con las dos en cero no se
   * descarta ninguna y el consumo informado es cero, no "no reporta".
   */
  const consumo = buildFuelConsumptionFromTotals(
    {
      can_total_fuel_used: { liters: 0, readings: 500, resets: 0 },
      can_fuel_consumed: { liters: 0, readings: 500, resets: 0 },
    },
    { km: 0, assetType: "truck" },
  )

  assert.equal(consumo.reported, true)
  assert.equal(consumo.liters, 0)
})

test("dos lecturas iguales no alcanzan para declarar constante una fuente", () => {
  /*
   * Un vehiculo que reporto dos veces y no se movio no prueba nada sobre
   * la variable. Declarar constante con tan poco descartaria la unica
   * fuente de un equipo que acaba de entrar.
   */
  const consumo = buildFuelConsumptionFromTotals(
    { can_fuel_consumed: { liters: 0, readings: 2, resets: 0 } },
    { km: 0, assetType: "truck" },
  )

  assert.equal(consumo.reported, true)
  assert.equal(consumo.source, "can_fuel_consumed")
})
