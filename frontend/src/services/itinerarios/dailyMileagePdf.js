/**
 * INFORME DE KILOMETRAJE DIARIO, toda la flota.
 *
 * Cuatro tarjetas y una tabla no alcanzan para un informe de cliente: se
 * ve cuanto recorrio la flota pero no si eso es mucho o poco, ni que
 * vehiculo pide una mirada. Este arma cinco bloques:
 *
 *   1. las tarjetas y la comparacion con el periodo anterior,
 *   2. la tendencia del periodo y el ranking, en grafico,
 *   3. lo que requiere atencion,
 *   4. la matriz de kilometros por dia,
 *   5. la actividad por vehiculo -- horas, velocidades -- y, al final,
 *      los que no se movieron.
 *
 * Va apaisado porque una matriz de treinta dias en vertical no entra.
 */

import {
  MARGEN_INFORME as MARGEN,
  addMetricRow,
  addNote,
  addRouteReportFooter,
  addRouteReportHeader,
  addSectionTitle,
  addSummaryStrip,
  cargarLogo,
  estilosDeTabla,
  formatDuracion,
  formatKm,
} from "./routeReportPdf.js"
import { PDF_COLORS } from "./itineraryExportService.js"

const nf = (decimales = 0) =>
  new Intl.NumberFormat("es-CL", {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  })

const ACENTOS = {
  vehiculos: [16, 35, 114],
  distancia: [214, 88, 24],
  promedio: [37, 99, 235],
  quietos: [100, 116, 139],
}

const ALTO_PAGINA_UTIL = 186

/**
 * Corta la pagina si lo que viene no entra.
 *
 * Sin esto, `autoTable` empieza la tabla en la pagina siguiente y el
 * titulo de la seccion se queda solo al pie de la anterior, anunciando
 * algo que no esta ahi.
 */
const asegurarEspacio = ({ doc, cursor, alto, cabecera }) => {
  if (cursor + alto <= ALTO_PAGINA_UTIL) return cursor

  doc.addPage()
  cabecera()

  return 36
}

/* "+12,4 %" o "-8,1 %". El signo importa mas que el numero. */
const formatVariacion = (porcentaje) => {
  if (porcentaje === null || porcentaje === undefined) return "sin base de comparación"

  const signo = porcentaje >= 0 ? "+" : "−"

  return `${signo}${nf(1).format(Math.abs(porcentaje))} %`
}

/*
 * El consumo no medido NO es cero litros.
 *
 * Mostrar "0,0 L" en un camion que si anduvo es peor que no mostrar
 * nada: parece un dato y se suma mentalmente al total. Se dice con
 * palabras de donde viene el hueco.
 */
const formatConsumo = (fila) => {
  if (!fila.fuelReported) return "no reporta"
  if (!Number.isFinite(fila.fuelLiters)) return "sin medir"

  return `${nf(1).format(fila.fuelLiters)} L`
}

const formatRendimiento = (fila) => {
  return Number.isFinite(fila.fuelPer100Km) ? `${nf(1).format(fila.fuelPer100Km)} L/100km` : "-"
}

/* El mismo dato al reves, que es como se lee en la calle. */
const formatEficiencia = (fila) => {
  return Number.isFinite(fila.fuelKmPerLiter) ? `${nf(2).format(fila.fuelKmPerLiter)} km/L` : "-"
}

/* Que variable dio el numero. Un informe que no lo dice obliga a
 * confiar. */
const ORIGEN_CORTO = {
  can_total_fuel_used: "vehículo",
  can_fuel_consumed: "adaptador",
}

/* null no es cero: es "el equipo no deja calcularlo". */
const formatVelocidad = (valor) => {
  return valor === null || valor === undefined ? "sin dato" : `${nf(1).format(valor)} km/h`
}

/** La lista de patentes de un grupo, recortada para que entre en la nota. */
const listar = (filas, tope = 8) => {
  const nombres = filas.slice(0, tope).map((fila) => fila.label)

  return filas.length > tope
    ? `${nombres.join(", ")} y ${filas.length - tope} más`
    : nombres.join(", ")
}

/**
 * Pega una imagen a lo ancho de una columna, respetando su proporcion.
 * Devuelve donde quedo el cursor.
 */
const addImagen = (doc, imagen, { x, y, width, maxHeight }) => {
  if (!imagen) return y

  const propiedades = doc.getImageProperties(imagen)
  const alto = Math.min(maxHeight, (width * propiedades.height) / propiedades.width)
  const ancho = (alto * propiedades.width) / propiedades.height

  doc.addImage(imagen, "PNG", x + (width - ancho) / 2, y, ancho, alto, undefined, "FAST")

  return y + alto
}

const marcoDeGrafico = ({ doc, x, y, width, height, title, subtitle, image }) => {
  doc.setFillColor(255, 255, 255)
  doc.setDrawColor(...PDF_COLORS.border)
  doc.setLineWidth(0.2)
  doc.roundedRect(x, y, width, height, 1.5, 1.5, "FD")

  doc.setTextColor(...PDF_COLORS.navy)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(8)
  doc.text(title, x + 3, y + 5)

  if (subtitle) {
    doc.setTextColor(...PDF_COLORS.slate)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(6.6)
    doc.text(subtitle, x + width - 3, y + 5, { align: "right" })
  }

  if (image) {
    addImagen(doc, image, { x: x + 3, y: y + 8, width: width - 6, maxHeight: height - 11 })

    return
  }

  doc.setTextColor(...PDF_COLORS.slate)
  doc.setFont("helvetica", "italic")
  doc.setFontSize(7)
  doc.text("Gráfico no disponible", x + width / 2, y + height / 2, { align: "center" })
}

/* La barra de recorrido relativo, dibujada sobre la celda vacia. */
const dibujarBarra = ({ doc, datos, fila }) => {
  const margenInterno = 1.5
  const anchoDisponible = datos.cell.width - margenInterno * 2
  const alto = 2.4
  const y = datos.cell.y + datos.cell.height / 2 - alto / 2

  doc.setFillColor(...PDF_COLORS.border)
  doc.roundedRect(datos.cell.x + margenInterno, y, anchoDisponible, alto, 0.8, 0.8, "F")

  if (!fila || fila.share <= 0) return

  doc.setFillColor(...PDF_COLORS.orange)
  doc.roundedRect(
    datos.cell.x + margenInterno,
    y,
    Math.max(1, anchoDisponible * fila.share),
    alto,
    0.8,
    0.8,
    "F",
  )
}

export const renderDailyMileagePdf = async ({ jsPDF, autoTable, report }) => {
  const {
    title = "Kilometraje diario",
    periodLabel = "",
    subtitle = "",
    model,
    comparison = null,
    previousPeriodLabel = "",
    includeWithoutMovement = true,
    fleetTrendImage = "",
    rankingImage = "",
  } = report

  const brandImage = await cargarLogo()
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true })
  const ancho = doc.internal.pageSize.getWidth()
  const util = ancho - MARGEN * 2

  const cabecera = () => addRouteReportHeader(doc, { title, period: periodLabel, brandImage })

  cabecera()

  doc.setTextColor(...PDF_COLORS.navy)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(16)
  doc.text(title, MARGEN, 42)

  doc.setTextColor(...PDF_COLORS.slate)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(8)
  doc.text(subtitle, MARGEN, 48)

  const { totals, attention } = model

  let cursor = addMetricRow({
    doc,
    x: MARGEN,
    y: 54,
    width: util,
    cards: [
      {
        label: "Vehículos",
        value: nf(0).format(totals.assets),
        unit: `${totals.moved} con recorrido`,
        accent: ACENTOS.vehiculos,
      },
      {
        label: "Distancia total",
        value: nf(1).format(totals.totalKm),
        unit: "km",
        accent: ACENTOS.distancia,
      },
      {
        label: "Promedio por vehículo activo",
        value: nf(1).format(totals.averageMovedKm),
        unit: "km",
        accent: ACENTOS.promedio,
      },
      {
        label: "Sin movimiento",
        value: nf(0).format(totals.withoutMovement),
        unit: totals.withoutMovement === 1 ? "vehículo" : "vehículos",
        accent: ACENTOS.quietos,
      },
    ],
  })

  cursor = addSummaryStrip({
    doc,
    x: MARGEN,
    y: cursor + 4,
    width: util,
    items: [
      { label: "Distancia por día", value: formatKm(totals.kmPerDay) },
      { label: "Horas en marcha", value: formatDuracion(totals.movingMinutes) },
      { label: "Ralentí", value: formatDuracion(totals.idleMinutes) },
      { label: "Vel. promedio en marcha", value: formatVelocidad(totals.averageSpeed) },
      { label: "Velocidad máxima", value: `${nf(0).format(totals.maxSpeed)} km/h` },
    ],
  })

  /*
   * La comparacion con el periodo anterior. Es la linea que un dueno
   * mira primero -- "anduvimos mas o menos que la semana pasada" -- y
   * por eso va arriba, antes de cualquier tabla.
   */
  if (comparison) {
    // El periodo anterior va en el titulo y no en la etiqueta: con las
    // fechas adentro, la primera celda se comia a la segunda.
    cursor = addSectionTitle({
      doc,
      x: MARGEN,
      y: cursor + 7,
      width: util,
      title: "Comparación con el período anterior",
      subtitle: previousPeriodLabel,
    })

    cursor = addSummaryStrip({
      doc,
      x: MARGEN,
      y: cursor - 2,
      width: util,
      items: [
        { label: "Anterior", value: formatKm(comparison.previousKm) },
        { label: "Este período", value: formatKm(comparison.currentKm) },
        { label: "Diferencia", value: formatKm(comparison.deltaKm) },
        { label: "Variación", value: formatVariacion(comparison.changePercent) },
        {
          label: "Con recorrido",
          value: `${comparison.currentMoved} vs ${comparison.previousMoved}`,
        },
      ],
    })
  }

  /* Los dos graficos, lado a lado. */
  const altoGrafico = 62
  const anchoGrafico = (util - 4) / 2

  cursor = addSectionTitle({
    doc,
    x: MARGEN,
    y: cursor + 7,
    width: util,
    title: "Tendencia y ranking",
    subtitle: "kilómetros de toda la flota por día, y quién recorrió más",
  })

  marcoDeGrafico({
    doc,
    x: MARGEN,
    y: cursor,
    width: anchoGrafico,
    height: altoGrafico,
    title: "Kilómetros por día de la flota",
    subtitle: `${totals.days} ${totals.days === 1 ? "día" : "días"}`,
    image: fleetTrendImage,
  })

  marcoDeGrafico({
    doc,
    x: MARGEN + anchoGrafico + 4,
    y: cursor,
    width: anchoGrafico,
    height: altoGrafico,
    title: "Vehículos que más recorrieron",
    subtitle: model.rows.length > 10 ? "los 10 primeros" : "",
    image: rankingImage,
  })

  cursor += altoGrafico

  /* Lo que requiere atencion. */
  const bloques = [
    {
      titulo: "Muy por encima del promedio",
      filas: attention.aboveAverage,
      detalle: `más de ${nf(0).format(attention.thresholds.above * 100)} % del promedio de los activos`,
    },
    {
      titulo: "Muy por debajo del promedio",
      filas: attention.belowAverage,
      detalle: `menos de ${nf(0).format(attention.thresholds.below * 100)} % del promedio`,
    },
    {
      titulo: "Reportaron y no se movieron",
      filas: attention.parked,
      detalle: "el equipo funciona; el vehículo no salió",
    },
    {
      titulo: "Sin un solo reporte",
      filas: attention.silent,
      detalle: "no hay dato: revisar el equipo",
    },
  ].filter((bloque) => bloque.filas.length)

  if (bloques.length) {
    // El titulo mas una fila por bloque: si no entra, pagina nueva.
    cursor = asegurarEspacio({
      doc,
      cursor,
      alto: 14 + bloques.length * 9,
      cabecera,
    })

    cursor = addSectionTitle({
      doc,
      x: MARGEN,
      y: cursor + 7,
      width: util,
      title: "Requiere atención",
      subtitle: "el promedio se calcula sobre los vehículos que se movieron",
    })

    autoTable(doc, {
      startY: cursor + 1,
      margin: { left: MARGEN, right: MARGEN, top: 36, bottom: 16 },
      tableWidth: util,
      head: [["Situación", "Vehículos", "Qué significa"]],
      body: bloques.map((bloque) => [
        `${bloque.titulo} (${bloque.filas.length})`,
        listar(bloque.filas),
        bloque.detalle,
      ]),
      columnStyles: {
        0: { cellWidth: 62, fontStyle: "bold" },
        1: { cellWidth: 130 },
      },
      ...estilosDeTabla(7),
      didDrawPage: cabecera,
    })
  }

  /* La matriz arranca en pagina propia: es ancha y se lee entera. */
  doc.addPage()
  cabecera()

  cursor = addSectionTitle({
    doc,
    x: MARGEN,
    y: 42,
    width: util,
    title: "Kilómetros por día",
    subtitle: "la barra compara contra el vehículo que más recorrió",
  })

  const hayPatente = model.rows.some((fila) => fila.patente)
  const anchoNombre = 34
  const anchoColPatente = hayPatente ? 22 : 0
  const anchoTotal = 20
  const anchoBarra = 26
  const anchoDia = Math.max(
    8,
    (util - anchoNombre - anchoColPatente - anchoTotal - anchoBarra) /
      Math.max(1, model.days.length),
  )

  const columnStyles = {
    0: { cellWidth: anchoNombre, halign: "left", fontStyle: "bold" },
  }

  let columna = 1

  if (hayPatente) {
    columnStyles[columna] = { cellWidth: anchoColPatente, halign: "left" }
    columna += 1
  }

  model.days.forEach(() => {
    columnStyles[columna] = { cellWidth: anchoDia, halign: "right" }
    columna += 1
  })

  columnStyles[columna] = { cellWidth: anchoTotal, halign: "right", fontStyle: "bold" }
  const columnaBarra = columna + 1

  columnStyles[columnaBarra] = { cellWidth: anchoBarra }

  autoTable(doc, {
    startY: cursor + 1,
    margin: { left: MARGEN, right: MARGEN, top: 36, bottom: 16 },
    tableWidth: util,
    showHead: "everyPage",
    head: [
      [
        "Vehículo",
        ...(hayPatente ? ["Patente"] : []),
        ...model.days.map((dia) => dia.label),
        "Total",
        "Recorrido",
      ],
    ],
    body: model.rows.map((fila) => [
      fila.label,
      ...(hayPatente ? [fila.patente || "—"] : []),
      ...fila.kmPerDay.map((km) => (km > 0 ? nf(1).format(km) : "-")),
      nf(1).format(fila.totalKm),
      "",
    ]),
    columnStyles,
    ...estilosDeTabla(6.6),
    /*
     * La barra se dibuja encima de la celda vacia de la ultima columna.
     * autotable no sabe dibujar barras, y meter caracteres de bloque
     * daria una escala escalonada que miente sobre la proporcion.
     */
    didDrawCell: (datos) => {
      if (datos.section !== "body" || datos.column.index !== columnaBarra) return

      dibujarBarra({ doc, datos, fila: model.rows[datos.row.index] })
    },
    didDrawPage: cabecera,
  })

  cursor = addNote({
    doc,
    x: MARGEN,
    y: doc.lastAutoTable.finalY + 2,
    width: util,
    lines: [
      "La distancia se estima sumando los tramos entre puntos GPS consecutivos de cada día.",
      "Cada columna es un día, en kilómetros. Los guiones son días sin recorrido.",
    ],
  })

  /* Actividad por vehiculo: horas y velocidades. */
  cursor = asegurarEspacio({
    doc,
    cursor,
    alto: 14 + Math.min(6, model.rows.length) * 7,
    cabecera,
  })

  cursor = addSectionTitle({
    doc,
    x: MARGEN,
    y: cursor + 7,
    width: util,
    title: "Actividad por vehículo",
    subtitle: "ralentí es motor encendido sin avanzar",
  })

  autoTable(doc, {
    startY: cursor + 1,
    margin: { left: MARGEN, right: MARGEN, top: 36, bottom: 16 },
    tableWidth: util,
    showHead: "everyPage",
    head: [
      [
        "Vehículo",
        ...(hayPatente ? ["Patente"] : []),
        "Distancia",
        "Días con recorrido",
        "Horas en marcha",
        "Ralentí",
        "Vel. promedio",
        "Vel. máxima",
        "Consumo",
        "L/100km",
        "Eficiencia",
        "Fuente",
      ],
    ],
    body: model.rows.map((fila) => [
      fila.label,
      ...(hayPatente ? [fila.patente || "—"] : []),
      formatKm(fila.totalKm),
      `${fila.activeDays} de ${model.days.length}`,
      formatDuracion(fila.movingMinutes),
      fila.reportsIgnition ? formatDuracion(fila.idleMinutes) : "no reporta",
      formatVelocidad(fila.averageSpeed),
      `${nf(0).format(fila.maxSpeed)} km/h`,
      formatConsumo(fila),
      formatRendimiento(fila),
      formatEficiencia(fila),
      fila.fuelReported
        ? `${ORIGEN_CORTO[fila.fuelSource] || fila.fuelSource}${
            fila.fuelSelection === "coinciden"
              ? " ✓"
              : fila.fuelSelection === "ninguna-creible"
                ? " (!)"
                : ""
          }`
        : "-",
    ]),
    columnStyles: {
      0: { cellWidth: 40, fontStyle: "bold" },
    },
    ...estilosDeTabla(7),
    didDrawPage: cabecera,
  })

  cursor = addNote({
    doc,
    x: MARGEN,
    y: doc.lastAutoTable.finalY + 2,
    width: util,
    lines: [
      "La velocidad promedio se calcula sobre el tiempo en marcha, no sobre el período completo.",
      model.rows.some((fila) => !fila.reportsIgnition)
        ? "Los vehículos marcados «no reporta» no envían el estado de ignición: su ralentí no se puede calcular."
        : "",
      model.rows.some((fila) => fila.averageSpeed === null)
        ? "«Sin dato» en la velocidad promedio: el equipo envía posición pero casi nunca velocidad, y el tiempo en marcha queda mal medido."
        : "",
      /*
       * El consumo sale de un contador acumulado del vehiculo: lo que se
       * informa es la diferencia entre la ultima y la primera lectura del
       * periodo. Decirlo evita que alguien intente cuadrarlo contra la
       * suma de cargas de combustible.
       */
      model.rows.some((fila) => fila.fuelReported)
        ? "El consumo es la diferencia entre la última y la primera lectura del contador CAN del período, no la suma de lecturas. «Fuente» dice si el contador es del vehículo o del adaptador."
        : "",
      model.rows.some((fila) => !fila.fuelReported)
        ? "«No reporta» en Consumo: el equipo no envía ninguna de las dos variables de combustible del CAN. No es un consumo de cero."
        : "",
      /*
       * Cuando el equipo manda las dos variables y no coinciden, el
       * informe dice cual uso y por que. Elegir en silencio seria pedir
       * que confien en un numero sin poder revisarlo.
       */
      model.rows.some((fila) => fila.fuelSelection === "coinciden")
        ? "Las dos variables de combustible del CAN coinciden en los vehículos marcados «verificado»: el consumo está confirmado por dos contadores independientes."
        : "",
      ...model.rows
        .filter((fila) => fila.fuelSelectionReason && fila.fuelSelection === "por-rendimiento")
        .map((fila) => `${fila.label}: ${fila.fuelSelectionReason}.`),
      ...model.rows
        .filter((fila) => fila.fuelWarning)
        .map((fila) => `${fila.label}: ${fila.fuelWarning}`),
      model.rows.some((fila) => fila.fuelResets > 0)
        ? "Un contador que baja es un reinicio del adaptador, no consumo negativo: el informe cierra el tramo y sigue contando desde ahí."
        : "",
    ],
  })

  /*
   * Los que no se movieron, al final y aparte. Mezclados en la tabla de
   * arriba eran dieciseis filas de guiones que escondian a las cinco que
   * si tenian datos.
   */
  const quietos = model.idleRows

  if (includeWithoutMovement && quietos.length) {
    cursor = asegurarEspacio({
      doc,
      cursor,
      alto: 14 + Math.min(6, quietos.length) * 7,
      cabecera,
    })

    cursor = addSectionTitle({
      doc,
      x: MARGEN,
      y: cursor + 7,
      width: util,
      title: `Sin movimiento en el período (${quietos.length})`,
      subtitle: "separados de la tabla principal para no llenarla de guiones",
    })

    autoTable(doc, {
      startY: cursor + 1,
      margin: { left: MARGEN, right: MARGEN, top: 36, bottom: 16 },
      tableWidth: util,
      showHead: "everyPage",
      head: [["Vehículo", ...(hayPatente ? ["Patente"] : []), "Reportes GPS", "Situación"]],
      body: quietos.map((fila) => [
        fila.label,
        ...(hayPatente ? [fila.patente || "—"] : []),
        fila.reported ? "sí" : "ninguno",
        fila.reported
          ? "el equipo reportó y el vehículo no se movió"
          : "el equipo no envió ningún punto: revisar",
      ]),
      columnStyles: {
        0: { cellWidth: 40, fontStyle: "bold" },
      },
      ...estilosDeTabla(7),
      didDrawPage: cabecera,
    })

    addNote({
      doc,
      x: MARGEN,
      y: doc.lastAutoTable.finalY + 2,
      width: util,
      lines: [
        "Un cero sin reportes es falta de datos, no falta de movimiento: se arregla en el equipo, no en la operación.",
      ],
    })
  }

  addRouteReportFooter(doc)

  return doc
}
