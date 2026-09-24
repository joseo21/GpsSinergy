import assert from "node:assert/strict"
import test from "node:test"

import { excedeExcel, partirPorMes, MAX_FILAS_POR_HOJA } from "./monthlySplit.js"

const fila = (iso) => ({ timestamp: iso })

test("lo que entra en una hoja no se parte", () => {
  const filas = [fila("2026-01-15T10:00:00Z"), fila("2026-03-02T10:00:00Z")]
  const hojas = partirPorMes(filas)

  assert.equal(hojas.length, 1)
  assert.equal(hojas[0].nombre, null, "sin nombre de mes: no hay que complicar una exportacion corta")
})

test("lo que no entra se parte por MES, no cada N filas", () => {
  /*
   * Un corte por cantidad dejaria la ultima semana de enero en la hoja
   * de febrero, y quien abre el archivo no encuentra lo que busca.
   */
  const filas = [
    ...Array.from({ length: 3 }, (_, i) => fila(`2026-01-${10 + i}T10:00:00Z`)),
    ...Array.from({ length: 2 }, (_, i) => fila(`2026-02-${10 + i}T10:00:00Z`)),
  ]
  const hojas = partirPorMes(filas, { maximo: 4 })

  assert.deepEqual(hojas.map((h) => h.nombre), ["Enero 2026", "Febrero 2026"])
  assert.deepEqual(hojas.map((h) => h.filas.length), [3, 2])
})

test("las hojas salen en orden cronologico aunque las filas no lo esten", () => {
  const filas = [
    fila("2026-03-01T10:00:00Z"), fila("2026-01-01T10:00:00Z"),
    fila("2026-02-01T10:00:00Z"), fila("2026-01-02T10:00:00Z"),
    fila("2026-03-02T10:00:00Z"),
  ]
  const hojas = partirPorMes(filas, { maximo: 2 })

  assert.deepEqual(hojas.map((h) => h.mes), ["2026-01", "2026-02", "2026-03"])
})

test("una fila sin fecha no se pierde: va a su propia hoja", () => {
  const filas = [fila("2026-01-01T10:00:00Z"), {}, fila("2026-01-02T10:00:00Z")]
  const hojas = partirPorMes(filas, { maximo: 2 })
  const total = hojas.reduce((n, h) => n + h.filas.length, 0)

  assert.equal(total, 3, "no se puede perder una fila al partir")
  assert.ok(hojas.some((h) => h.nombre === "Sin fecha"))
})

test("el limite es el de Excel, con margen para el encabezado", () => {
  assert.ok(MAX_FILAS_POR_HOJA < 1048576, "tiene que dejar lugar al titulo y al aviso")
})

test("si un solo mes no entra, Excel no sirve y hay que ir a CSV", () => {
  const unMes = Array.from({ length: 5 }, () => fila("2026-01-05T10:00:00Z"))

  assert.equal(excedeExcel(partirPorMes(unMes, { maximo: 3 }), { maximo: 3 }), true)
  assert.equal(excedeExcel([{ filas: [1, 2] }], { maximo: 3 }), false)
})
