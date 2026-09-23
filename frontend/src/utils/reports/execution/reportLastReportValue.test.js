import assert from "node:assert/strict"
import test from "node:test"

import { buildReportRow } from "./assetReportRowBuilderUtils.js"

const ASSET = { id: "a1", nombre: "PLFL53", patente: "ABCD12", companyId: 1 }
const EMPRESAS = new Map([[1, "Sinergy"]])

const fila = (columnas) =>
  buildReportRow({
    asset: ASSET,
    report: {
      assetId: "a1",
      timestamp: "2026-09-23T14:03:11Z",
      // Las etiquetas DE PANTALLA viajan en la fila y no deben ganar:
      datosUlt: "Ayer 11:03",
      timeLabel: "Ayer 11:03",
      lat: -33.44,
      lng: -70.66,
    },
    reportColumns: columnas,
    companyNameById: EMPRESAS,
    dateTo: "2026-09-23",
  })

/*
 * En pantalla "Ayer 11:03" se lee mirando en vivo. En un archivo que alguien
 * abre el jueves, "ayer" no se sabe respecto de cuando, y una planilla no lo
 * puede ordenar. El informe -- vista previa y exportacion, que tienen que
 * coincidir -- lleva la fecha y hora completas.
 */
test("en un informe, Ult. reporte lleva fecha y hora completas", () => {
  const valor = fila([{ key: "datosUlt", label: "Ult. reporte" }]).values.datosUlt

  assert.equal(valor, "23-09-2026 11:03:11")
  assert.ok(!String(valor).includes("Ayer"), "la etiqueta relativa no debe llegar al informe")
})

test("la columna Hora no se queda con la etiqueta relativa", () => {
  /*
   * Hora viaja al lado de Fecha. Cuando la pantalla empezo a decir
   * "Ayer 11:03", esta columna se lo llevaba puesto y quedaba el dia
   * pegado al dia, y encima mal.
   */
  const valores = fila([
    { key: "fecha", label: "Fecha" },
    { key: "timestamp", label: "Hora" },
  ]).values

  assert.equal(valores.timestamp, "11:03:11")
  assert.ok(!String(valores.timestamp).includes("Ayer"))
})
