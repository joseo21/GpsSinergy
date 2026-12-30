import assert from "node:assert/strict"
import test from "node:test"

import {
  programacionesVencidas,
  proximaEjecucion,
  rangoDelReporte,
} from "./reportScheduleRunUtils.js"

// Miercoles 9 de septiembre de 2026, 12:00 hora local.
const MIERCOLES = new Date(2026, 8, 9, 12, 0, 0)

const comoTexto = (fecha) => {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}-${String(
    fecha.getDate(),
  ).padStart(2, "0")} ${String(fecha.getHours()).padStart(2, "0")}:${String(
    fecha.getMinutes(),
  ).padStart(2, "0")}`
}

test("una diaria con la hora ya pasada se agenda para manana", () => {
  const proxima = proximaEjecucion({ frequency: "daily", time: "08:00" }, MIERCOLES)

  assert.equal(comoTexto(proxima), "2026-09-10 08:00")
})

test("una diaria con la hora por venir se agenda para hoy", () => {
  const proxima = proximaEjecucion({ frequency: "daily", time: "18:30" }, MIERCOLES)

  assert.equal(comoTexto(proxima), "2026-09-09 18:30")
})

test("una semanal se agenda para el proximo dia pedido", () => {
  // weekday 1 = lunes
  const proxima = proximaEjecucion({ frequency: "weekly", weekday: 1, time: "08:00" }, MIERCOLES)

  assert.equal(comoTexto(proxima), "2026-09-14 08:00")
})

/**
 * Sin este caso, una semanal del mismo dia con la hora pasada quedaria
 * agendada para un instante anterior al actual y correria en bucle.
 */
test("una semanal de hoy con la hora pasada se va a la semana siguiente", () => {
  // Miercoles = 3
  const proxima = proximaEjecucion({ frequency: "weekly", weekday: 3, time: "08:00" }, MIERCOLES)

  assert.equal(comoTexto(proxima), "2026-09-16 08:00")
})

test("una semanal de hoy con la hora por venir corre hoy", () => {
  const proxima = proximaEjecucion({ frequency: "weekly", weekday: 3, time: "20:00" }, MIERCOLES)

  assert.equal(comoTexto(proxima), "2026-09-09 20:00")
})

test("una mensual pasada se agenda para el mes siguiente", () => {
  const proxima = proximaEjecucion({ frequency: "monthly", monthDay: 5, time: "07:00" }, MIERCOLES)

  assert.equal(comoTexto(proxima), "2026-10-05 07:00")
})

/**
 * "El 31" no puede saltarse febrero, abril, junio... Se topa en 28, que
 * existe todos los meses.
 */
test("un dia del mes que no existe en todos los meses se topa en 28", () => {
  const proxima = proximaEjecucion({ frequency: "monthly", monthDay: 31, time: "07:00" }, MIERCOLES)

  assert.equal(comoTexto(proxima), "2026-09-28 07:00")
})

test("una hora invalida cae a medianoche en vez de romper", () => {
  const proxima = proximaEjecucion({ frequency: "daily", time: "" }, MIERCOLES)

  assert.equal(comoTexto(proxima), "2026-09-10 00:00")
})

test("el rango por defecto es el dia anterior", () => {
  assert.deepEqual(rangoDelReporte({}, MIERCOLES), {
    desde: "2026-09-08",
    hasta: "2026-09-08",
  })
})

test("los ultimos 7 dias terminan ayer, no hoy", () => {
  assert.deepEqual(rangoDelReporte({ rangeType: "last-7-days" }, MIERCOLES), {
    desde: "2026-09-02",
    hasta: "2026-09-08",
  })
})

test("el mes actual va del dia 1 a hoy", () => {
  assert.deepEqual(rangoDelReporte({ rangeType: "current-month" }, MIERCOLES), {
    desde: "2026-09-01",
    hasta: "2026-09-09",
  })
})

/**
 * Una recien creada no tiene nextRunAt. Se considera vencida: si no,
 * no correria nunca hasta que alguien la editara.
 */
test("una programacion sin proxima ejecucion se considera vencida", () => {
  const vencidas = programacionesVencidas([{ id: "s1" }], MIERCOLES)

  assert.deepEqual(
    vencidas.map((p) => p.id),
    ["s1"],
  )
})

test("una inactiva no corre aunque este vencida", () => {
  const vencidas = programacionesVencidas(
    [{ id: "s1", active: false, nextRunAt: new Date(2020, 0, 1).toISOString() }],
    MIERCOLES,
  )

  assert.deepEqual(vencidas, [])
})

test("una agendada para mas adelante no corre", () => {
  const vencidas = programacionesVencidas(
    [
      { id: "vieja", nextRunAt: new Date(2026, 8, 9, 8, 0).toISOString() },
      { id: "futura", nextRunAt: new Date(2026, 8, 10, 8, 0).toISOString() },
    ],
    MIERCOLES,
  )

  assert.deepEqual(
    vencidas.map((p) => p.id),
    ["vieja"],
  )
})

test("«una vez» con fechas fijas: sin proxima y el periodo pedido (en segundo plano, 30-12-2026)", () => {
  assert.equal(proximaEjecucion({ frequency: "once", time: "00:00" }), null)
  assert.deepEqual(rangoDelReporte({ rangeType: "fixed", fromDate: "2026-11-01", toDate: "2026-11-30" }), { desde: "2026-11-01", hasta: "2026-11-30" })
})
