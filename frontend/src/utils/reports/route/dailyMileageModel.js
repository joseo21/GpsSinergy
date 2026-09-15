/**
 * Kilometraje diario de toda la flota.
 *
 * Una fila por vehiculo, una columna por dia del periodo y el total. La
 * matriz se arma completa -- con los dias en cero incluidos -- porque un
 * dia que falta y un dia sin movimiento se leen igual en una tabla, y no
 * son lo mismo: uno es "no salio" y el otro es "no tenemos el dato".
 *
 * La distancia sale de `resumirPorDia`, el mismo calculo que usa el
 * reporte de kilometraje del modulo. Dos sumas distintas para el mismo
 * camion serian dos verdades.
 */

import { resumirPorDia } from "../execution/assetReportDailySummaryUtils.js"

const DIA_MS = 86400000

const soloFecha = (valor) => String(valor || "").slice(0, 10)

/**
 * Los dias del periodo, en orden.
 *
 * Se arma con aritmetica de fecha local y no sumando 24 h en UTC: en el
 * cambio de horario un dia dura 23 o 25, y el periodo se correria.
 */
export const buildDayColumns = (desde, hasta) => {
  const inicio = new Date(`${soloFecha(desde)}T00:00:00`)
  const fin = new Date(`${soloFecha(hasta)}T00:00:00`)

  if (Number.isNaN(inicio.getTime()) || Number.isNaN(fin.getTime()) || fin < inicio) return []

  const dias = []
  const cursor = new Date(inicio)

  // Un periodo largo en una tabla apaisada no entra: mas de 31 columnas
  // no se puede leer y conviene que el informe lo diga.
  while (cursor <= fin && dias.length < 31) {
    dias.push({
      key: `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`,
      label: `${String(cursor.getDate()).padStart(2, "0")}/${String(cursor.getMonth() + 1).padStart(2, "0")}`,
    })
    cursor.setTime(cursor.getTime() + DIA_MS)
    cursor.setHours(0, 0, 0, 0)
  }

  return dias
}

const nombreDeActivo = (activo) => {
  return (
    activo?.patente ||
    activo?.patent ||
    activo?.nombrePantalla ||
    activo?.vehiculo ||
    activo?.name ||
    activo?.imei ||
    String(activo?.id || "")
  )
}

/**
 * La matriz completa.
 *
 * `getReportsForAsset` es el mismo proveedor sincrono que usa el resto
 * de la ejecucion de reportes: hay que haber precargado el historial
 * antes, porque esto no espera promesas.
 */
export const buildDailyMileageModel = ({
  assets = [],
  getReportsForAsset,
  dateFrom,
  dateTo,
} = {}) => {
  const dias = buildDayColumns(dateFrom, dateTo)

  const filas = assets
    .map((activo) => {
      const reportes = typeof getReportsForAsset === "function" ? getReportsForAsset(activo) : []
      const resumenes = resumirPorDia({
        reportes: reportes || [],
        desde: soloFecha(dateFrom),
        hasta: soloFecha(dateTo),
      })
      const porDia = new Map(resumenes.map((resumen) => [resumen.dia, resumen]))

      const kmPorDia = dias.map((dia) => (porDia.get(dia.key)?.metros || 0) / 1000)
      const total = kmPorDia.reduce((suma, km) => suma + km, 0)

      return {
        assetId: String(activo?.id || ""),
        label: nombreDeActivo(activo),
        name: activo?.nombrePantalla || activo?.vehiculo || activo?.name || "",
        kmPerDay: kmPorDia,
        totalKm: total,
        // Un vehiculo sin un solo punto no es lo mismo que uno que
        // reporto y no se movio: el informe los cuenta distinto.
        reported: (reportes || []).length > 0,
      }
    })
    // Lo que mas anduvo arriba: es lo que se mira primero.
    .sort((uno, otro) => otro.totalKm - uno.totalKm || uno.label.localeCompare(otro.label, "es"))

  const maximo = filas.reduce((mayor, fila) => Math.max(mayor, fila.totalKm), 0)
  const totalKm = filas.reduce((suma, fila) => suma + fila.totalKm, 0)
  const sinMovimiento = filas.filter((fila) => fila.totalKm <= 0).length

  return {
    days: dias,
    rows: filas.map((fila) => ({
      ...fila,
      // Para la barra de recorrido relativo: contra el que mas anduvo.
      share: maximo > 0 ? fila.totalKm / maximo : 0,
    })),
    totals: {
      assets: filas.length,
      totalKm,
      averageKm: filas.length ? totalKm / filas.length : 0,
      withoutMovement: sinMovimiento,
      days: dias.length,
      kmPerDay: dias.length ? totalKm / dias.length : 0,
    },
  }
}
