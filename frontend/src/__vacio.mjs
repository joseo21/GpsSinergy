import { readFileSync } from "node:fs"
import { mapearPosicion } from "./data/apiTelemetryStream.js"
import { variablesNoReportadas } from "./utils/reports/execution/assetReportEventUtils.js"

for (const [etiqueta, archivo] of [["SIN combustible", "__sin.json"], ["CON combustible", "__con.json"]]) {
  const filas = JSON.parse(readFileSync(new URL(`./${archivo}`, import.meta.url)))
  const puntos = filas.map((f) => mapearPosicion({ ...f, imei: "x" }, "asset-1", { online: true }))
  const muestra = puntos.slice(0, 3).map((p) => p.fuelPercent)

  console.log(`${etiqueta}: ${puntos.length} puntos | fuelPercent de los primeros: ${JSON.stringify(muestra)}`)
  console.log(`   fuel  -> falta: ${JSON.stringify(variablesNoReportadas("fuel", puntos))}`)
  console.log(`   can   -> falta: ${JSON.stringify(variablesNoReportadas("can", puntos))}`)
}
