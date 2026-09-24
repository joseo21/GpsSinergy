import assert from "node:assert/strict"
import test from "node:test"

import {
  buildArchivedRangeNotice,
  explicarInformeVacio,
} from "./archivedRangeNotice.js"

const ARCHIVADO = {
  estado: "archivado",
  archivadoHasta: "2026-06-22",
  mensaje:
    "El período pedido es anterior al 22-06-2026 y ya fue archivado. " +
    "Los datos existen en el archivo histórico, pero no en línea.",
}
const PARCIAL = { ...ARCHIVADO, estado: "parcial", mensaje: "Parte del período…" }
const EN_LINEA = { estado: "en-linea", mensaje: null, archivadoHasta: "2026-06-22" }

test("un periodo en linea no genera ningun aviso", () => {
  assert.equal(buildArchivedRangeNotice(EN_LINEA), null)
  assert.equal(buildArchivedRangeNotice(null), null)
})

test("un periodo archivado genera aviso con fila para la planilla", () => {
  const a = buildArchivedRangeNotice(ARCHIVADO)

  assert.equal(a.titulo, "Este período ya fue archivado")
  assert.deepEqual(a.filaExportacion, ["Período archivado", ARCHIVADO.mensaje])
})

test("uno parcial lo dice distinto", () => {
  assert.equal(buildArchivedRangeNotice(PARCIAL).titulo, "Parte de este período ya fue archivada")
})

test("LA DISTINCION que motiva todo esto", () => {
  /*
   * Un informe vacio porque el periodo esta archivado y uno vacio porque
   * el equipo no reportaba se veian IGUAL. Son las dos unicas respuestas
   * posibles y tienen que decir cosas distintas.
   */
  assert.match(explicarInformeVacio(ARCHIVADO, []), /archivado/)
  assert.match(explicarInformeVacio(EN_LINEA, []), /el equipo no reportó/)
})

test("con filas no se explica nada: hay datos que mostrar", () => {
  assert.equal(explicarInformeVacio(ARCHIVADO, [{ id: 1 }]), null)
})
