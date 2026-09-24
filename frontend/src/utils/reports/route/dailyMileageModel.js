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
import {
  buildFuelConsumption,
  buildFuelEfficiency,
  rendimientoAcumulado,
} from "../fuel/fuelConsumptionModel.js"
import { nombreDeActivo, patenteDeActivo } from "./assetLabels.js"

const DIA_MS = 86400000

/* Cuanto hay que apartarse del promedio para que valga mencionarlo. */
const MUY_ARRIBA = 1.5
const MUY_ABAJO = 0.4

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
      weekday: ["Do", "Lu", "Ma", "Mi", "Ju", "Vi", "Sa"][cursor.getDay()],
    })
    cursor.setTime(cursor.getTime() + DIA_MS)
    cursor.setHours(0, 0, 0, 0)
  }

  return dias
}

/**
 * El periodo inmediatamente anterior, del mismo largo.
 *
 * Sirve para la comparacion: una semana contra la semana pasada, un mes
 * contra el mes pasado. Se corre por dias enteros para que el rango
 * comparado tenga exactamente la misma cantidad de dias.
 */
export const buildPreviousPeriod = (desde, hasta) => {
  const inicio = new Date(`${soloFecha(desde)}T00:00:00`)
  const fin = new Date(`${soloFecha(hasta)}T00:00:00`)

  if (Number.isNaN(inicio.getTime()) || Number.isNaN(fin.getTime()) || fin < inicio) return null

  const dias = Math.round((fin - inicio) / DIA_MS) + 1
  const clave = (fecha) => {
    return [
      fecha.getFullYear(),
      String(fecha.getMonth() + 1).padStart(2, "0"),
      String(fecha.getDate()).padStart(2, "0"),
    ].join("-")
  }

  const finPrevio = new Date(inicio)

  finPrevio.setDate(finPrevio.getDate() - 1)

  const inicioPrevio = new Date(finPrevio)

  inicioPrevio.setDate(inicioPrevio.getDate() - (dias - 1))

  return { dateFrom: clave(inicioPrevio), dateTo: clave(finPrevio), days: dias }
}

/* `undefined` y `null` no son "apagado": son "el equipo no lo manda". */
const reportaIgnicion = (reportes = []) => {
  return reportes.some((reporte) => {
    const valor = reporte?.ignition ?? reporte?.ignicion ?? reporte?.contacto

    return valor !== null && valor !== undefined && valor !== ""
  })
}

/**
 * El promedio en marcha, o null si el equipo no lo deja calcular.
 *
 * El tiempo en marcha se mide con los puntos que reportan velocidad
 * mayor a 3 km/h. Un equipo que manda posicion pero no velocidad acumula
 * kilometros y casi ningun minuto, y la division da cosas como 706 km/h
 * para un vehiculo cuya maxima registrada fue 8. Un promedio no puede
 * superar la maxima: cuando eso pasa, el denominador esta mal medido y
 * el informe dice que no hay dato en vez de imprimir un disparate.
 */
const velocidadPromedio = (km, minutos, maxima) => {
  if (!(minutos > 0) || !(km > 0)) return 0

  const promedio = km / (minutos / 60)

  // La maxima viene redondeada: un poco de tolerancia para no descartar
  // un promedio legitimo que quedo justo encima.
  return promedio <= Math.max(1, maxima) * 1.05 ? promedio : null
}

const filaDeActivo = ({ activo, reportes, dias, dateFrom, dateTo }) => {
  const resumenes = resumirPorDia({
    reportes: reportes || [],
    desde: soloFecha(dateFrom),
    hasta: soloFecha(dateTo),
  })
  const porDia = new Map(resumenes.map((resumen) => [resumen.dia, resumen]))

  const kmPorDia = dias.map((dia) => (porDia.get(dia.key)?.metros || 0) / 1000)
  const total = kmPorDia.reduce((suma, km) => suma + km, 0)

  const minutosEnMovimiento = resumenes.reduce((suma, r) => suma + r.minutosEnMovimiento, 0)
  const minutosMotor = resumenes.reduce((suma, r) => suma + r.minutosMotorEncendido, 0)
  const velocidadMaxima = resumenes.reduce((mayor, r) => Math.max(mayor, r.velocidadMaxima), 0)

  /*
   * El consumo sale de los contadores CAN: es la DIFERENCIA entre la
   * ultima y la primera lectura del periodo, no la suma. Y solo de los
   * puntos de ESTE periodo, que es lo que `reportes` ya trae acotado.
   */
  const combustible = buildFuelConsumption(reportes || [], {
    km: kmPorDia.reduce((suma, km) => suma + km, 0),
    hours: minutosEnMovimiento / 60,
    assetType: activo?.assetType || activo?.tipo || "",
  })

  return {
    assetId: String(activo?.id || ""),
    label: nombreDeActivo(activo),
    patente: patenteDeActivo(activo),
    fuelLiters: combustible.measurable ? combustible.liters : null,
    fuelSource: combustible.source,
    fuelSourceLabel: combustible.sourceLabel,
    fuelReported: combustible.reported,
    fuelResets: combustible.resets,
    // Por que se uso esa fuente y no la otra. Un informe que no lo dice
    // obliga a confiar.
    fuelSelection: combustible.selection,
    fuelSelectionReason: combustible.selectionReason,
    fuelWarning: combustible.warning,
    fuelAlternative: combustible.alternative,
    fuelPer100Km: combustible.measurable
      ? buildFuelEfficiency(
          combustible.liters,
          kmPorDia.reduce((s, km) => s + km, 0),
        )
      : null,
    // El mismo dato al reves, con el umbral de kilometros minimos: por
    // debajo de eso el rendimiento salta demasiado para decir nada.
    fuelKmPerLiter: combustible.measurable
      ? rendimientoAcumulado(
          kmPorDia.reduce((suma, km) => suma + km, 0),
          combustible.liters,
        )
      : null,
    kmPerDay: kmPorDia,
    totalKm: total,
    // Dias en los que efectivamente se movio, no dias del periodo: un
    // camion que anduvo dos de siete no promedia sobre siete.
    activeDays: kmPorDia.filter((km) => km > 0).length,
    movingMinutes: minutosEnMovimiento,
    /*
     * Motor encendido sin avanzar. No es "el tiempo que estuvo quieto"
     * -- eso seria casi todo el periodo y no dice nada -- sino el que
     * gasta combustible sin recorrer un metro, que es lo accionable.
     */
    idleMinutes: Math.max(0, minutosMotor - minutosEnMovimiento),
    engineMinutes: minutosMotor,
    reportsIgnition: reportaIgnicion(reportes || []),
    maxSpeed: Math.round(velocidadMaxima),
    // Promedio EN MARCHA: dividir por las horas del periodo daria la
    // velocidad de un camion que durmio en el patio seis dias.
    averageSpeed: velocidadPromedio(total, minutosEnMovimiento, velocidadMaxima),
    // Un vehiculo sin un solo punto no es lo mismo que uno que
    // reporto y no se movio: el informe los cuenta distinto.
    reported: (reportes || []).length > 0,
  }
}

const ordenar = (uno, otro) => {
  return otro.totalKm - uno.totalKm || uno.label.localeCompare(otro.label, "es")
}

/**
 * Lo que pide una mirada.
 *
 * El promedio se calcula SOLO sobre los que se movieron: con dieciseis
 * de veintiun vehiculos quietos, el promedio de la flota entera es un
 * numero que no describe a ninguno.
 */
const buildAttention = (activas) => {
  const promedio = activas.length
    ? activas.reduce((suma, fila) => suma + fila.totalKm, 0) / activas.length
    : 0

  return {
    averageKm: promedio,
    aboveAverage: activas.filter((fila) => promedio > 0 && fila.totalKm > promedio * MUY_ARRIBA),
    belowAverage: activas.filter((fila) => promedio > 0 && fila.totalKm < promedio * MUY_ABAJO),
    thresholds: { above: MUY_ARRIBA, below: MUY_ABAJO },
  }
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

      return filaDeActivo({ activo, reportes, dias, dateFrom, dateTo })
    })
    // Lo que mas anduvo arriba: es lo que se mira primero.
    .sort(ordenar)

  /*
   * Los que no se movieron van a su propia seccion y no mezclados en la
   * tabla. Dieciseis filas de guiones entre las que si tienen datos
   * hacen que la tabla parezca rota y esconden a las cinco que importan.
   */
  const activas = filas.filter((fila) => fila.totalKm > 0)
  const quietas = filas.filter((fila) => fila.totalKm <= 0)

  const maximo = activas.reduce((mayor, fila) => Math.max(mayor, fila.totalKm), 0)
  const totalKm = filas.reduce((suma, fila) => suma + fila.totalKm, 0)
  const conBarra = (fila) => ({
    ...fila,
    // Para la barra de recorrido relativo: contra el que mas anduvo.
    share: maximo > 0 ? fila.totalKm / maximo : 0,
  })

  const minutosEnMovimiento = filas.reduce((suma, fila) => suma + fila.movingMinutes, 0)

  return {
    days: dias,
    /* La flota dia por dia: la tendencia de la semana en una linea. */
    fleetKmPerDay: dias.map((dia, indice) => {
      return {
        ...dia,
        km: filas.reduce((suma, fila) => suma + (fila.kmPerDay[indice] || 0), 0),
      }
    }),
    rows: activas.map(conBarra),
    idleRows: quietas.map(conBarra),
    /* Todas juntas, para quien quiera la matriz completa (el Excel). */
    allRows: filas.map(conBarra),
    attention: {
      ...buildAttention(activas),
      // "No mando un punto" y "mando y no se movio" se arreglan en
      // lugares distintos: uno es el equipo, el otro es la operacion.
      silent: quietas.filter((fila) => !fila.reported),
      parked: quietas.filter((fila) => fila.reported),
    },
    totals: {
      assets: filas.length,
      moved: activas.length,
      totalKm,
      averageKm: filas.length ? totalKm / filas.length : 0,
      averageMovedKm: activas.length
        ? activas.reduce((suma, fila) => suma + fila.totalKm, 0) / activas.length
        : 0,
      withoutMovement: quietas.length,
      days: dias.length,
      kmPerDay: dias.length ? totalKm / dias.length : 0,
      movingMinutes: minutosEnMovimiento,
      /*
       * Litros de la flota: solo de los vehiculos que reportan consumo.
       * Contar los que no reportan como cero diria "la flota gasto tanto"
       * cuando en realidad no se sabe lo que gasto la mitad.
       */
      fuelLiters: filas
        .filter((fila) => Number.isFinite(fila.fuelLiters))
        .reduce((suma, fila) => suma + fila.fuelLiters, 0),
      fuelAssets: filas.filter((fila) => Number.isFinite(fila.fuelLiters)).length,
      fuelSilentAssets: filas.filter((fila) => !fila.fuelReported).length,
      idleMinutes: filas.reduce((suma, fila) => suma + fila.idleMinutes, 0),
      maxSpeed: filas.reduce((mayor, fila) => Math.max(mayor, fila.maxSpeed), 0),
      averageSpeed: velocidadPromedio(
        totalKm,
        minutosEnMovimiento,
        filas.reduce((mayor, fila) => Math.max(mayor, fila.maxSpeed), 0),
      ),
    },
  }
}

/**
 * La variacion contra el periodo anterior.
 *
 * Sin periodo anterior devuelve null y el informe no dibuja la
 * comparacion: un "0 %" cuando no se pudo traer el dato seria peor que
 * no mostrarla.
 */
export const buildPeriodComparison = (actual, previo) => {
  if (!previo) return null

  // Un periodo anterior SIN DATOS no recorrio 0 km: no se sabe cuanto
  // recorrio. Con 0, la comparacion mostraba "0 km" como si fuera una
  // medicion y el delta salia igual al periodo actual entero.
  const crudoAntes = previo.totals?.totalKm
  const antes = crudoAntes === null || crudoAntes === undefined
    ? null
    : Number(crudoAntes)
  const ahora = Number(actual.totals?.totalKm) || 0

  if (antes === null || !Number.isFinite(antes)) {
    return {
      previousKm: null,
      currentKm: ahora,
      deltaKm: null,
      changePercent: null,
      comparable: false,
      previousMoved: previo.totals?.moved ?? null,
      currentMoved: actual.totals?.moved ?? 0,
    }
  }

  return {
    previousKm: antes,
    currentKm: ahora,
    deltaKm: ahora - antes,
    comparable: true,
    // Sin base no hay porcentaje: "infinito por ciento" no es un dato.
    changePercent: antes > 0 ? ((ahora - antes) / antes) * 100 : null,
    previousMoved: previo.totals?.moved ?? 0,
    currentMoved: actual.totals?.moved ?? 0,
  }
}
