/**
 * Los dos informes nuevos: Recorrido y Kilometraje diario.
 *
 * Comparten la cabecera, el pie y la paleta con el resto de los informes
 * de la plataforma -- son el mismo motor -- pero tienen su propio armado
 * de pagina porque lo que cuentan es distinto: uno es la historia de un
 * vehiculo en un periodo, el otro una matriz de toda la flota.
 *
 * Aca no se calcula nada. Los numeros llegan armados desde
 * `utils/reports/route/`, y las imagenes (mapa y grafico) desde
 * `routeReportImages`, para que esto sea solo dibujo.
 */

import { PDF_COLORS } from "./itineraryExportService.js"
import { formatearFechaHoraCorta, formatearHoraCorta } from "../../utils/formatoHora.js"
import {
  REPORT_BRAND,
  altoDelLogo,
  getReportBrandImageDataUrl,
} from "../../utils/reports/export/reportBranding.js"

const TAGLINE = "Ingeniería en Transmisión de Datos"
const PIE = "Sinergy Group · Informe generado desde la plataforma de telemetría GPS"

const MARGEN = 14

const texto = (valor, porDefecto = "-") => {
  const limpio = String(valor ?? "").trim()

  return limpio || porDefecto
}

const nf = (decimales = 0) => {
  return new Intl.NumberFormat("es-CL", {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  })
}

export const formatKm = (km) => `${nf(1).format(Number(km) || 0)} km`

export const formatDuracion = (minutos) => {
  const total = Math.max(0, Math.round(Number(minutos) || 0))
  const horas = Math.floor(total / 60)
  const resto = total % 60

  if (!horas) return `${resto} min`
  if (!resto) return `${horas} h`

  return `${horas} h ${resto} min`
}

/* Fecha y hora salen del formateador unico: 24 horas y hora de Chile. */


/* Se conservan los nombres porque los usan el PDF y el Excel; lo que cambia
 * es que delegan en el formateador unico en vez de tener el suyo. */
export const formatFechaHora = (fecha) => formatearFechaHoraCorta(fecha)
export const formatHora = (fecha) => formatearHoraCorta(fecha)

/**
 * La cabecera: logo a la izquierda, bajada debajo, titulo al centro y el
 * periodo a la derecha, con la linea naranja que separa del cuerpo.
 *
 * Se dibuja en cada pagina desde `didDrawPage` de autotable, asi una
 * tabla que se parte en tres hojas no deja dos sin membrete.
 */
/* El ancho del logo en la cabecera. El ALTO sale de la proporcion del
 * archivo, nunca escrito a mano: con 42 x 15 quedaba aplastado un 10 %. */
const ANCHO_LOGO = 42

export const addRouteReportHeader = (doc, { title, period, brandImage, altoLogo, aviso = "" }) => {
  const ancho = doc.internal.pageSize.getWidth()

  if (brandImage) {
    try {
      doc.addImage(
        brandImage, "PNG", MARGEN, 10, ANCHO_LOGO,
        // `altoLogo` lo calcula quien carga el logo, que es asincrono.
        // Sin el, la proporcion del archivo actual.
        altoLogo || ANCHO_LOGO / (2800 / 900),
        undefined,
        // "SLOW" comprime mas y es SIN PERDIDA igual que "FAST": el logo
        // es la unica imagen fija del informe y se repite en cada pagina.
        "SLOW",
      )
    } catch {
      // Sin logo el informe sale igual.
    }
  }

  doc.setTextColor(...PDF_COLORS.slate)
  doc.setFont("helvetica", "italic")
  doc.setFontSize(6.6)
  doc.text(TAGLINE, MARGEN, 28.5)

  doc.setTextColor(...PDF_COLORS.navy)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(11)
  doc.text(texto(title, "Informe"), ancho / 2, 17, { align: "center" })

  if (period) {
    doc.setTextColor(...PDF_COLORS.orange)
    doc.setFont("helvetica", "bold")
    doc.setFontSize(6.4)
    doc.text("PERÍODO", ancho - MARGEN, 14, { align: "right" })

    doc.setTextColor(...PDF_COLORS.text)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(8)
    doc.text(texto(period), ancho - MARGEN, 19.5, { align: "right" })
  }

  /* UN INFORME SIN DATOS LO DICE ARRIBA, en todas las hojas (15-12-2026):
   * «Sin excesos en el período para los vehículos elegidos». Antes salian
   * las tablas vacias y se leia como un informe roto. */
  if (aviso) {
    doc.setTextColor(179, 46, 46)
    doc.setFont("helvetica", "bold")
    doc.setFontSize(8.5)
    doc.text(texto(aviso), ancho / 2, 24, { align: "center" })
  }

  doc.setDrawColor(...PDF_COLORS.orange)
  doc.setLineWidth(0.7)
  doc.line(MARGEN, 31, ancho - MARGEN, 31)
}

/**
 * El pie, con la paginacion, en todas las hojas ya dibujadas.
 *
 * `nota` es opcional y va al centro: la usa el informe de kilometraje
 * diario para decir en que zona se cortaron los dias. Sin argumento el
 * pie queda como estaba.
 */
export const addRouteReportFooter = (doc, { nota = "" } = {}) => {
  const paginas = doc.getNumberOfPages()
  const ancho = doc.internal.pageSize.getWidth()
  const alto = doc.internal.pageSize.getHeight()

  for (let pagina = 1; pagina <= paginas; pagina += 1) {
    doc.setPage(pagina)
    doc.setDrawColor(...PDF_COLORS.border)
    doc.setLineWidth(0.2)
    doc.line(MARGEN, alto - 11, ancho - MARGEN, alto - 11)

    doc.setFont("helvetica", "normal")
    doc.setFontSize(7)
    doc.setTextColor(...PDF_COLORS.slate)
    doc.text(PIE, MARGEN, alto - 6.5)

    if (nota) {
      doc.text(nota, ancho / 2, alto - 6.5, { align: "center" })
    }

    doc.text(`Página ${pagina} de ${paginas}`, ancho - MARGEN, alto - 6.5, { align: "right" })
  }
}

/**
 * Tarjeta de metrica: barra de color a la izquierda, etiqueta arriba,
 * numero grande en azul y la unidad en gris al lado.
 *
 * La unidad va aparte y mas chica a proposito: el numero es lo que se
 * compara de un vistazo y "118" se lee mas rapido que "118 km/h".
 */
export const addMetricCard = ({ doc, x, y, width, height = 22, label, value, unit, accent }) => {
  doc.setFillColor(...PDF_COLORS.white)
  doc.setDrawColor(...PDF_COLORS.border)
  doc.setLineWidth(0.2)
  doc.roundedRect(x, y, width, height, 1.6, 1.6, "FD")

  doc.setFillColor(...(accent || PDF_COLORS.navy))
  doc.roundedRect(x, y, 2, height, 1, 1, "F")

  doc.setTextColor(...PDF_COLORS.slate)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(6.4)
  doc.text(String(label || "").toUpperCase(), x + 5.5, y + 7)

  doc.setTextColor(...PDF_COLORS.navy)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(15)
  doc.text(texto(value, "0"), x + 5.5, y + 16)

  if (unit) {
    const anchoNumero = doc.getTextWidth(texto(value, "0"))

    doc.setTextColor(...PDF_COLORS.slate)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(7.5)
    doc.text(unit, x + 7.5 + anchoNumero, y + 16)
  }
}

export const addMetricRow = ({ doc, x, y, width, cards }) => {
  const separacion = 3
  const anchoTarjeta = (width - separacion * (cards.length - 1)) / cards.length

  cards.forEach((tarjeta, indice) => {
    addMetricCard({
      doc,
      x: x + indice * (anchoTarjeta + separacion),
      y,
      width: anchoTarjeta,
      ...tarjeta,
    })
  })

  return y + 22
}

/** La linea de resumen: tres o cuatro datos secundarios, en una franja. */
export const addSummaryStrip = ({ doc, x, y, width, items }) => {
  const alto = 9

  doc.setFillColor(...PDF_COLORS.light)
  doc.setDrawColor(...PDF_COLORS.border)
  doc.setLineWidth(0.2)
  doc.roundedRect(x, y, width, alto, 1.2, 1.2, "FD")

  const paso = width / items.length

  items.forEach((item, indice) => {
    const centro = x + paso * indice + 4

    doc.setTextColor(...PDF_COLORS.slate)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(7)
    doc.text(`${item.label}:`, centro, y + 5.8)

    const ancho = doc.getTextWidth(`${item.label}:`)

    doc.setTextColor(...PDF_COLORS.navy)
    doc.setFont("helvetica", "bold")
    doc.text(texto(item.value), centro + ancho + 1.5, y + 5.8)
  })

  return y + alto
}

/** Nota al pie de una seccion: chica, gris, en varias lineas si hace falta. */
export const addNote = ({ doc, x, y, width, lines }) => {
  doc.setTextColor(...PDF_COLORS.slate)
  doc.setFont("helvetica", "italic")
  doc.setFontSize(6.8)

  let cursor = y

  lines.filter(Boolean).forEach((linea) => {
    doc.splitTextToSize(linea, width).forEach((parte) => {
      cursor += 3.4
      doc.text(parte, x, cursor)
    })
  })

  return cursor
}

export const addSectionTitle = ({ doc, x, y, width, title, subtitle }) => {
  doc.setTextColor(...PDF_COLORS.navy)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(9)
  doc.text(texto(title), x, y)

  if (subtitle) {
    doc.setTextColor(...PDF_COLORS.slate)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(7)
    doc.text(texto(subtitle), x + width, y, { align: "right" })
  }

  doc.setDrawColor(...PDF_COLORS.orange)
  doc.setLineWidth(0.5)
  doc.line(x, y + 2.6, x + width, y + 2.6)

  return y + 6
}

/** Estilos de tabla comunes: encabezado azul, filas alternadas muy claras. */
export const estilosDeTabla = (fontSize = 7.4) => ({
  theme: "grid",
  styles: {
    font: "helvetica",
    fontSize,
    cellPadding: 1.8,
    overflow: "linebreak",
    textColor: PDF_COLORS.text,
    lineColor: PDF_COLORS.border,
    lineWidth: 0.12,
    valign: "middle",
  },
  headStyles: {
    fillColor: PDF_COLORS.navy,
    textColor: PDF_COLORS.white,
    fontStyle: "bold",
    fontSize: fontSize - 0.4,
    halign: "center",
  },
  alternateRowStyles: { fillColor: [248, 250, 252] },
})

export const cargarLogo = async () => {
  try {
    return await getReportBrandImageDataUrl()
  } catch {
    return ""
  }
}

/** El alto del logo en la cabecera, respetando la proporcion del archivo. */
export const cargarAltoLogo = async () => {
  try {
    return await altoDelLogo(ANCHO_LOGO)
  } catch {
    return ANCHO_LOGO / (2800 / 900)
  }
}

export const marcaDeInforme = () => REPORT_BRAND.name
export const MARGEN_INFORME = MARGEN

/*
 * EL MARGEN DE TODA TABLA QUE PUEDA CRUZAR DE PAGINA.
 *
 * `startY` solo vale para la PRIMERA pagina. En las siguientes, autotable
 * arranca en `margin.top`, y si no se le dice nada usa su valor por
 * defecto, que cae ENCIMA de la cabecera: el logo y la bajada quedan
 * sobre las primeras columnas, el titulo tapado por la barra azul de la
 * tabla y la linea naranja cruzando la primera fila de datos.
 *
 * 36 porque la linea naranja de la cabecera va en y=31. 16 abajo por el
 * pie, que esta en alto-11.
 *
 * Paso el 05-10-2026 en los dos informes nuevos: copiaron el
 * `margin: { left, right }` de otro lado sin el `top`. La primera pagina
 * salia bien --por el `startY`-- y el defecto empezaba en la segunda, que
 * es donde nadie mira. Fueron 79 paginas de 83.
 */
export const MARGEN_DE_TABLA = { left: MARGEN, right: MARGEN, top: 36, bottom: 16 }
