/**
 * TEMPERATURA DE CARGA: las dos versiones del informe.
 *
 *   BASICO       resumen, y por vehiculo un grafico con una linea por
 *                sonda y el REGISTRO: una fila por intervalo fijo de 5,
 *                15, 30 o 60 minutos con la minima y la maxima de cada
 *                sonda. Vertical.
 *   PROFESIONAL  indicadores, un grafico por vehiculo con la banda del
 *                rango, el tiempo fuera de rango por sonda, las
 *                excursiones y los hallazgos. Apaisado.
 *
 * Aca NO se calcula nada: los numeros llegan del modelo, y las
 * excursiones del servidor, que es el unico que tiene la serie entera.
 *
 * Los graficos se dibujan con primitivas de jsPDF y no con un canvas: el
 * generador de informes programados corre en Node y ahi no hay canvas.
 *
 * Nada de caracteres fuera de cp1252: la fuente base del PDF no los
 * tiene y salen como basura. Lo vigila `textoDePdf.test.js`.
 */

import {
  MARGEN_DE_TABLA,
  addMetricCard,
  addNote,
  addRouteReportFooter,
  addRouteReportHeader,
  addSectionTitle,
  cargarLogo,
  estilosDeTabla,
} from "../itinerarios/routeReportPdf.js"
import { PDF_COLORS } from "../itinerarios/itineraryExportService.js"
import { formatearFecha, formatearHoraCorta } from "../../utils/formatoHora.js"

const MARGEN = 14
const ROJO = [179, 46, 46]
const VERDE = [11, 122, 50]

/* Cuantas excursiones entran en el PDF. El resto esta en el Excel. */
const TOPE_EXCURSIONES = 25

/*
 * UN COLOR POR SONDA, FIJO Y EN ORDEN.
 *
 * Fijo quiere decir que la sonda 1 es navy en todos los graficos del
 * informe: si el color dependiera del orden en que aparecen, la misma
 * sonda cambiaria de color de un vehiculo al otro y la leyenda habria
 * que leerla de nuevo en cada grafico.
 */
const COLOR_SONDA = [
  [16, 35, 114],
  [255, 102, 0],
  [20, 184, 166],
  [100, 116, 139],
]

export const colorDe = (sonda) => COLOR_SONDA[(Number(sonda) - 1) % COLOR_SONDA.length]

const nf = (digitos) =>
  new Intl.NumberFormat("es-CL", {
    minimumFractionDigits: digitos, maximumFractionDigits: digitos,
  })

const F0 = nf(0)
const F1 = nf(1)

const c1 = (v) => (v === null || v === undefined ? "-" : `${F1.format(v)} °C`)
const pct = (v) => (v === null || v === undefined ? "-" : `${F1.format(v)}%`)

const horasTexto = (horas) => {
  const total = Number(horas) || 0
  if (total < 1) return `${F0.format(total * 60)} min`
  return `${F0.format(total)} h`
}

const duracion = (minutos) => {
  const total = Math.round(Number(minutos) || 0)
  if (total < 60) return `${total} min`
  return `${Math.floor(total / 60)} h ${String(total % 60).padStart(2, "0")} min`
}

const hora = (ts) => (ts ? formatearHoraCorta(ts, "-") : "-")

/*
 * Una fecha "2026-10-06" ya es un dia de CHILE: la arma el SQL con
 * `timezone('America/Santiago', ...)`. Pasarla por `new Date()` la toma
 * como medianoche UTC, que aca es el dia anterior a las 21:00.
 */
const fecha = (valor) => {
  if (!valor) return "-"
  const texto = String(valor)
  const [a, m, d] = texto.slice(0, 10).split("-").map(Number)
  if (!a || !m || !d) return texto
  if (texto.length > 10) return formatearFecha(valor, "-")
  return formatearFecha(new Date(Date.UTC(a, m - 1, d, 12)), "-")
}

const asegurar = ({ doc, cursor, alto, cabecera }) => {
  if (cursor + alto <= doc.internal.pageSize.getHeight() - 18) return cursor
  doc.addPage()
  cabecera()
  return 38
}

const ALCANCE =
  "Este informe cubre únicamente los vehículos con sonda de temperatura de " +
  "carga. El tiempo en que un equipo no reportó no cuenta ni como dentro ni " +
  "como fuera de rango: se informa aparte como tiempo sin datos."

const notasDe = (report) => {
  const t = report.model.totals
  const u = report.model.umbrales || {}

  return [
    ALCANCE,
    t.sondas
      ? `Una excursión se informa desde ${u.pisoMinutos ?? 15} minutos fuera de ` +
        `rango y termina cuando la temperatura vuelve adentro con ` +
        `${F1.format(u.margenVueltaC ?? 0.5)} °C de margen, para no partir una ` +
        "misma excursión en varias por oscilación."
      : "",
    report.incluyeDiaEnCurso
      ? "El día de hoy está incluido y todavía no cerró."
      : "",
  ]
}

const tarjetasDe = (report) => {
  const t = report.model.totals

  return [
    {
      label: "Sondas medidas",
      value: F0.format(t.sondas),
      unit: t.vehiculos === 1 ? "en 1 vehículo" : `en ${t.vehiculos} vehículos`,
      accent: PDF_COLORS.navy,
    },
    {
      label: "Dentro de rango",
      value: t.pctDentro === null ? "sin rango" : pct(t.pctDentro),
      unit: t.pctDentro === null ? "" : "del tiempo medido",
      accent: t.pctDentro === null || t.pctDentro >= 95 ? VERDE : ROJO,
      nota: t.sinRango ? `${t.sinRango} sin rango definido` : "",
      notaColor: PDF_COLORS.slate,
    },
    {
      label: "Excursiones",
      value: F0.format(t.excursiones),
      unit: "fuera de rango",
      accent: t.excursiones ? ROJO : VERDE,
      nota: t.conPuerta ? `${t.conPuerta} con la puerta abierta` : "",
      notaColor: PDF_COLORS.slate,
    },
    {
      label: "La peor",
      value: t.peor ? c1(t.peor.pico) : "-",
      // El nombre corto del vehículo: "GRHY60 - 328 - CERRADURA" no
      // entra en la tarjeta y jsPDF no recorta, lo dibuja sobre la de al
      // lado. El primer tramo del nombre es la patente, que alcanza.
      unit: t.peor ? t.peor.fila.vehiculo.split(" - ")[0].slice(0, 12) : "ninguna",
      accent: t.peor ? ROJO : VERDE,
    },
    {
      label: "Tiempo sin datos",
      value: F0.format(t.horasSinDato),
      unit: "h de equipos sin reportar",
      accent: PDF_COLORS.orange,
      nota: `${F0.format(t.horasConDato)} h medidas`,
      notaColor: PDF_COLORS.slate,
    },
  ]
}

/*
 * EL GRAFICO DE UN VEHICULO: una linea por sonda, con su banda de rango.
 *
 * EL EJE DE TIEMPO ES PROPORCIONAL. La version anterior ponia una
 * lectura al lado de la otra, a la misma distancia, esten separadas por
 * un minuto o por diez horas: eso deforma el tiempo y es el defecto que
 * el informe de la otra plataforma tiene y este no puede tener. La
 * posicion sale del INDICE EN LA GRILLA, que el servidor manda completa
 * --con los intervalos sin dato incluidos-- asi que un dia sin reportar
 * ocupa en el grafico el ancho de un dia.
 *
 * Y los huecos CORTAN la linea. Unir los dos extremos de un hueco con
 * una recta dibuja una medicion que nadie hizo.
 *
 * Dibuja el promedio de cada intervalo y, en un tono claro del mismo
 * color, la banda entre la minima y la maxima: sin eso, un pico de diez
 * minutos adentro de una hora desaparece en el promedio, que es justo lo
 * que el informe viene a mostrar.
 */

/*
 * El dibujo se agrupa en columnas de ~0,4 mm y no en un rectangulo por
 * intervalo. Con paso de 5 minutos sobre ocho dias son 2.304 intervalos
 * por sonda: 60.000 rectangulos en el informe de la flota, que pesan y
 * no se ven -- cada uno mide 0,07 mm. Agrupar por columna deja el mismo
 * dibujo con un tope de rectangulos que no depende del paso elegido.
 */
const COLUMNAS_POR_MM = 2.5

const columnasDeSerie = (puntos, total, columnas) => {
  const salida = new Array(columnas).fill(null)
  puntos.forEach((p) => {
    const c = Math.max(0, Math.min(columnas - 1, Math.floor((p.i / total) * columnas)))
    const a = salida[c]
    if (!a) {
      salida[c] = { min: p.min, max: p.max, suma: p.prom, n: 1 }
    } else {
      a.min = Math.min(a.min, p.min)
      a.max = Math.max(a.max, p.max)
      a.suma += p.prom
      a.n += 1
    }
  })

  return salida
}

/* "09-10-2026 14:00" -> "09-10" o "14:00", segun lo que abarque. */
const etiquetaDeEje = (marca, porDias) =>
  (porDias ? String(marca).slice(0, 5) : String(marca).slice(11, 16))

const graficoDeVehiculo = ({ doc, x, y, width, height, asset, total, marcas }) => {
  const sondas = asset.sondas
  const series = asset.registro?.puntos || []
  if (!total || !series.some((p) => p.length)) return y + height

  const columnas = Math.max(8, Math.min(total, Math.round(width * COLUMNAS_POR_MM)))
  const paso = width / columnas
  const cols = series.map((p) => columnasDeSerie(p, total, columnas))
  const conDatos = sondas.map((s, j) => ({ s, j })).filter(({ j }) => series[j].length)

  /* Sin spread: `Math.min(...arreglo)` con decenas de miles de puntos
   * tira "Maximum call stack size exceeded". Acá la grilla lo acota a
   * 20.000 intervalos, pero la regla es la misma que en el registro. */
  let minimo = Infinity
  let maximo = -Infinity
  series.forEach((lista) => lista.forEach((p) => {
    if (p.min < minimo) minimo = p.min
    if (p.max > maximo) maximo = p.max
  }))
  conDatos.forEach(({ s }) => {
    if (s.conRango) {
      minimo = Math.min(minimo, s.minC)
      maximo = Math.max(maximo, s.maxC)
    }
  })
  const alto = Math.max(maximo - minimo, 1)
  const enY = (grados) => y + height - ((grados - minimo) / alto) * height
  const enX = (c) => x + (c + 0.5) * paso

  /* La banda del rango, primero: va DEBAJO de las lineas. */
  conDatos.forEach(({ s }) => {
    if (!s.conRango) return
    const color = colorDe(s.sonda)
    doc.setFillColor(color[0], color[1], color[2])
    doc.setGState(new doc.GState({ opacity: 0.08 }))
    doc.rect(x, enY(s.maxC), width, Math.max(enY(s.minC) - enY(s.maxC), 0.4), "F")
    doc.setGState(new doc.GState({ opacity: 1 }))
  })

  /* El marco y las dos etiquetas del eje de temperatura. */
  doc.setDrawColor(226, 232, 240)
  doc.setLineWidth(0.2)
  doc.rect(x, y, width, height)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(5.4)
  doc.setTextColor(...PDF_COLORS.slate)
  doc.text(c1(maximo), x - 1, y + 1.6, { align: "right" })
  doc.text(c1(minimo), x - 1, y + height, { align: "right" })

  conDatos.forEach(({ s, j }) => {
    const color = colorDe(s.sonda)

    /* La banda minima-maxima de cada columna. */
    doc.setFillColor(color[0], color[1], color[2])
    doc.setGState(new doc.GState({ opacity: 0.25 }))
    cols[j].forEach((c, i) => {
      if (!c) return
      doc.rect(x + i * paso, enY(c.max), Math.max(paso, 0.3),
               Math.max(enY(c.min) - enY(c.max), 0.2), "F")
    })
    doc.setGState(new doc.GState({ opacity: 1 }))

    /* El promedio, como linea, CORTADA en los huecos. */
    doc.setDrawColor(color[0], color[1], color[2])
    doc.setLineWidth(0.35)
    let previo = null
    cols[j].forEach((c, i) => {
      if (!c) {
        previo = null
        return
      }
      const px = enX(i)
      const py = enY(c.suma / c.n)
      if (previo) doc.line(previo.x, previo.y, px, py)
      previo = { x: px, y: py }
    })
  })

  /* El eje de tiempo: hasta ocho marcas, repartidas por el periodo. */
  const porDias = marcas.length > 1
    && String(marcas[0]).slice(0, 10) !== String(marcas[marcas.length - 1]).slice(0, 10)
  const cada = Math.max(1, Math.ceil(columnas / 8))
  doc.setFontSize(5.2)
  doc.setTextColor(...PDF_COLORS.slate)
  let ultima = ""
  for (let i = 0; i < columnas; i += cada) {
    const marca = marcas[Math.min(marcas.length - 1, Math.floor((i / columnas) * total))]
    if (!marca) continue
    const texto = etiquetaDeEje(marca, porDias)
    // Sin repetir: ocho marcas sobre siete dias caen dos veces en el
    // mismo dia, y el eje quedaba con "02-10  02-10  03-10".
    if (texto === ultima) continue
    ultima = texto
    doc.text(texto, enX(i), y + height + 3, { align: "center" })
  }

  /* La leyenda: nombre de cada sonda en su color, con su rango. */
  let lx = x
  doc.setFontSize(5.8)
  conDatos.forEach(({ s }) => {
    const color = colorDe(s.sonda)
    doc.setFillColor(color[0], color[1], color[2])
    doc.rect(lx, y + height + 5, 2.4, 2.4, "F")
    doc.setTextColor(...PDF_COLORS.text)
    const texto = `${s.etiqueta}${s.conRango
      ? ` (${F1.format(s.minC)} a ${F1.format(s.maxC)} °C)`
      : " (sin rango definido)"}`
    doc.text(texto, lx + 3.4, y + height + 7.1)
    lx += doc.getTextWidth(texto) + 9
  })

  return y + height + 10
}

/*
 * LA FILA DE TARJETAS.
 *
 * Es la TERCERA copia de esta funcion --horas de motor y consumo tienen
 * la suya-- y no la unifique a proposito: las tres difieren en detalles
 * de tipografia y en cuanto bajan el cursor, asi que juntarlas cambiaria
 * el dibujo de dos informes que ya estan en produccion por un cambio que
 * nadie pidio. Unificarlas es un trabajo propio, no un desvio de este.
 */
const tarjetasDeResumen = ({ doc, x, y, width, tarjetas }) => {
  const alto = 26
  const sep = 3
  const ancho = (width - sep * (tarjetas.length - 1)) / tarjetas.length

  tarjetas.forEach((t, i) => {
    const cx = x + (ancho + sep) * i
    addMetricCard({
      doc, x: cx, y, width: ancho, height: alto,
      label: t.label, value: t.value, unit: t.unit,
      accent: t.accent || PDF_COLORS.navy,
    })

    if (t.nota) {
      doc.setFont("helvetica", "normal")
      doc.setFontSize(5.8)
      doc.setTextColor(...(t.notaColor || PDF_COLORS.slate))
      // Hasta dos renglones y recortado al ancho de la tarjeta: jsPDF no
      // recorta, sigue dibujando sobre la tarjeta de al lado.
      const lineas = doc.splitTextToSize(t.nota, ancho - 8).slice(0, 2)
      lineas.forEach((linea, j) => {
        doc.text(linea, cx + 5.5, y + alto - 3.5 - (lineas.length - 1 - j) * 2.8)
      })
    }
  })

  return y + alto + 4
}

const cabeceraDe = (doc, report, logo) => () =>
  addRouteReportHeader(doc, {
    title: report.title,
    period: report.periodLabel, aviso: report.sinDatos,
    brandImage: logo,
  })

/**
 * EL RESUMEN DE LA PRIMERA PAGINA.
 *
 * Tipo de reporte, vehiculos incluidos, desde, hasta, el paso del
 * registro y cuando se genero. Es la presentacion del informe que el
 * cliente ya conoce de la otra plataforma, con sus tres defectos
 * corregidos: el eje de tiempo del grafico, el ritmo de la tabla y la
 * hora -- aca TODA fecha va en dd-mm-aaaa, 24 horas y hora de Chile.
 */
export const fichaDeResumen = ({ doc, x, y, width, report, filas }) => {
  const m = report.model
  // El nombre corto, que es la patente: "GRHY60 - 328 - CERRADURA" por
  // doce vehiculos no entra en ninguna caja.
  const nombres = m.assets.map((v) => v.vehiculo.split(" - ")[0]).join(", ")

  // `filas` deja que cada informe ponga las suyas: el registro no tiene
  // intervalo y si tiene cuantas lecturas trae.
  filas = filas || [
    ["Tipo de informe", report.tipoLabel],
    ["Vehículos incluidos", `${m.totals.vehiculos} (${nombres})`],
    ["Fecha desde", report.desdeLabel],
    ["Fecha hasta", report.hastaLabel],
    ["Intervalo del registro", report.intervaloLabel],
    ["Generado", `${report.generadoLabel} (hora de Chile)`],
  ]

  /*
   * Las lineas se miden ANTES de dibujar la caja. La lista de vehiculos
   * ocupa lo que ocupa --doce patentes son dos renglones-- y una caja de
   * alto fijo la cortaba a la mitad, dejando el nombre de un vehiculo
   * partido y una coma colgando al final.
   */
  doc.setFont("helvetica", "bold")
  doc.setFontSize(7.4)
  const medidas = filas.map(([etiqueta, valor]) => ({
    etiqueta,
    lineas: doc.splitTextToSize(String(valor || "-"), width - 54).slice(0, 3),
  }))
  const alto = medidas.reduce((t, f) => t + Math.max(1, f.lineas.length) * 4.2, 0) + 3

  doc.setFillColor(...PDF_COLORS.white)
  doc.setDrawColor(...PDF_COLORS.border)
  doc.setLineWidth(0.2)
  doc.roundedRect(x, y, width, alto, 1.6, 1.6, "FD")
  doc.setFillColor(...PDF_COLORS.navy)
  doc.roundedRect(x, y, 2, alto, 1, 1, "F")

  let fy = y + 5.4
  medidas.forEach(({ etiqueta, lineas }) => {
    doc.setFont("helvetica", "bold")
    doc.setFontSize(6.2)
    doc.setTextColor(...PDF_COLORS.slate)
    doc.text(String(etiqueta).toUpperCase(), x + 5.5, fy)

    doc.setFont("helvetica", "bold")
    doc.setFontSize(7.4)
    doc.setTextColor(...PDF_COLORS.navy)
    lineas.forEach((linea, i) => doc.text(linea, x + 48, fy + i * 4.2))
    fy += Math.max(1, lineas.length) * 4.2
  })

  return y + alto + 4
}

/* La celda de una sonda en el registro: "mín / máx", o un solo numero
 * cuando el intervalo no se movio. "-18,2 / -18,2" es ruido. */
const celdaDeSonda = (celda) => {
  if (!celda) return "sin datos"
  if (Math.abs(celda.max - celda.min) < 0.05) return F1.format(celda.min)

  return `${F1.format(celda.min)} / ${F1.format(celda.max)}`
}

/**
 * EL REGISTRO DE UN VEHICULO: una fila por intervalo de la grilla.
 *
 * Una fila por intervalo FIJO, y no una por lectura: el informe de la
 * otra plataforma mezcla ritmos --una fila por hora y despues treinta
 * filas iguales en el mismo minuto-- y entre dos de sus filas se puede
 * esconder cualquier cosa. Con la grilla fija, cada fila cubre lo mismo
 * que la de al lado y lleva la minima y la maxima de su intervalo, asi
 * que no hay nada escondido en el medio.
 */
const registroDeVehiculo = ({ doc, autoTable, cursor, cabecera, asset, ancho }) => {
  const sondas = asset.sondas
  const conPuerta = Boolean(asset.puerta?.viva)
  const columnas = 2 + sondas.length + (conPuerta ? 1 : 0)

  const cabeceras = [
    "Vehículo", "Fecha / Hora",
    ...sondas.map((s) => `${s.etiqueta} (°C)`),
    ...(conPuerta ? [asset.puerta.etiqueta || "Puerta"] : []),
  ]

  const cuerpo = asset.registro.filas.map((f) => {
    if (f.tipo === "vacio") {
      return [
        asset.vehiculo,
        f.marca,
        {
          content: f.intervalos === 1
            ? "sin datos"
            : `sin datos · ${f.intervalos} intervalos, hasta ${f.ultima}`,
          colSpan: columnas - 2,
          styles: { halign: "center", fontStyle: "italic", textColor: PDF_COLORS.slate },
        },
      ]
    }

    return [
      asset.vehiculo,
      f.marca,
      ...f.celdas.map((c) => celdaDeSonda(c)),
      ...(conPuerta ? [f.puerta ? "se abrió" : "-"] : []),
    ]
  })

  /*
   * TODAS LAS COLUMNAS A ANCHO FIJO, y la tabla se queda del ancho que
   * necesita. Con "auto" en Vehiculo, un vehiculo de una sola sonda
   * repartia el sobrante en esa columna y el nombre quedaba estirado en
   * media pagina al lado de dos numeros.
   */
  const anchoPuerta = conPuerta ? 20 : 0
  const anchoSonda = Math.min(32, (ancho - 50 - 30 - anchoPuerta) / sondas.length)
  const estilos = { 0: { cellWidth: 50 }, 1: { cellWidth: 30 } }
  sondas.forEach((_, i) => {
    estilos[2 + i] = { cellWidth: anchoSonda, halign: "right" }
  })
  if (conPuerta) estilos[2 + sondas.length] = { cellWidth: anchoPuerta, halign: "center" }

  autoTable(doc, {
    ...estilosDeTabla(6.8),
    startY: cursor,
    margin: MARGEN_DE_TABLA,
    head: [cabeceras],
    body: cuerpo,
    tableWidth: "wrap",
    columnStyles: estilos,
    /*
     * EL VALOR FUERA DE RANGO VA MARCADO, celda por celda y no por fila:
     * en un vehiculo con dos sondas a regimenes distintos, la que se fue
     * de rango es una sola y pintar la fila entera acusa a las dos.
     */
    didParseCell: (datos) => {
      if (datos.section !== "body") return
      const fila = asset.registro.filas[datos.row.index]
      if (!fila || fila.tipo !== "dato") return
      const celda = fila.celdas[datos.column.index - 2]
      if (celda && celda.fuera) {
        datos.cell.styles.textColor = ROJO
        datos.cell.styles.fontStyle = "bold"
      }
      if (conPuerta && datos.column.index === 2 + sondas.length && fila.puerta) {
        datos.cell.styles.textColor = PDF_COLORS.orange
      }
    },
    didDrawPage: cabecera,
  })

  return doc.lastAutoTable.finalY + 6
}

export const renderTemperatureBasicPdf = async ({ jsPDF, autoTable, report }) => {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" })
  const logo = await cargarLogo()
  const ancho = doc.internal.pageSize.getWidth() - MARGEN * 2
  const m = report.model
  const cabecera = cabeceraDe(doc, report, logo)

  cabecera()
  let cursor = 38

  cursor = fichaDeResumen({ doc, x: MARGEN, y: cursor, width: ancho, report })
  cursor = tarjetasDeResumen({
    doc, x: MARGEN, y: cursor, width: ancho, tarjetas: tarjetasDe(report).slice(0, 4),
  })
  cursor = addNote({ doc, x: MARGEN, y: cursor, width: ancho, lines: notasDe(report) })
  cursor += 6

  if (!m.assets.length) {
    addSectionTitle({
      doc, x: MARGEN, y: cursor, width: ancho,
      title: "Sin vehículos con sonda de temperatura",
      subtitle: "Ningún equipo reportó temperatura de carga en el período.",
    })
    addRouteReportFooter(doc)
    return doc
  }

  const marcas = report.marcas || []
  const total = marcas.length

  m.assets.forEach((v) => {
    const altoGrafico = 30
    cursor = asegurar({ doc, cursor, alto: altoGrafico + 34, cabecera })

    const sinDato = v.sondas.reduce((t, s) => t + s.horasSinDato, 0)
    addSectionTitle({
      doc, x: MARGEN, y: cursor, width: ancho,
      title: v.vehiculo,
      subtitle:
        `${v.sondas.length} ${v.sondas.length === 1 ? "sonda" : "sondas"} · ` +
        `${horasTexto(v.sondas.reduce((t, s) => t + s.horasConDato, 0))} medidas` +
        (sinDato >= 1 ? ` · ${horasTexto(sinDato)} sin datos` : "") +
        (v.puerta?.viva ? "" : " · sin señal de puerta"),
    })
    cursor += 9

    cursor = graficoDeVehiculo({
      doc, x: MARGEN + 10, y: cursor, width: ancho - 10, height: altoGrafico,
      asset: v, total, marcas,
    })
    cursor += 3

    if (!v.registro.conDatos) {
      doc.setFont("helvetica", "italic")
      doc.setFontSize(7)
      doc.setTextColor(...PDF_COLORS.slate)
      doc.text("Este vehículo no reportó temperatura en el período.", MARGEN, cursor)
      cursor += 8
      return
    }

    cursor = registroDeVehiculo({
      doc, autoTable, cursor, cabecera, asset: v, ancho,
    })
  })

  addRouteReportFooter(doc)
  return doc
}

export const renderTemperatureProPdf = async ({ jsPDF, autoTable, report }) => {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" })
  const logo = await cargarLogo()
  const ancho = doc.internal.pageSize.getWidth() - MARGEN * 2
  const m = report.model
  const t = m.totals
  const cabecera = cabeceraDe(doc, report, logo)

  cabecera()
  let cursor = 38

  cursor = tarjetasDeResumen({
    doc, x: MARGEN, y: cursor, width: ancho, tarjetas: tarjetasDe(report),
  })
  cursor = addNote({
    doc, x: MARGEN, y: cursor, width: ancho,
    lines: [...notasDe(report), ...report.observations],
  })
  cursor += 6

  if (!m.assets.length) {
    addSectionTitle({
      doc, x: MARGEN, y: cursor, width: ancho,
      title: "Sin vehículos con sonda de temperatura",
      subtitle: "Ningún equipo reportó temperatura de carga en el período.",
    })
    addRouteReportFooter(doc)
    return doc
  }

  /* Los graficos, de a dos por fila. */
  cursor = asegurar({ doc, cursor, alto: 30, cabecera })
  addSectionTitle({
    doc, x: MARGEN, y: cursor, width: ancho,
    title: "Temperatura en el tiempo",
    subtitle:
      "eje de tiempo proporcional; la banda clara es el rango y la oscura, el " +
      "mínimo y el máximo de cada intervalo",
  })
  cursor += 9

  const anchoGrafico = (ancho - 18) / 2
  const altoGrafico = 26
  const marcas = report.marcas || []
  const total = marcas.length
  m.assets.forEach((v, i) => {
    const columna = i % 2
    if (columna === 0) {
      cursor = asegurar({ doc, cursor, alto: altoGrafico + 18, cabecera })
    }
    const x = MARGEN + columna * (anchoGrafico + 18)
    doc.setFont("helvetica", "bold")
    doc.setFontSize(7)
    doc.setTextColor(...PDF_COLORS.navy)
    doc.text(v.vehiculo, x, cursor)
    graficoDeVehiculo({
      doc, x, y: cursor + 2, width: anchoGrafico, height: altoGrafico, asset: v,
      total, marcas,
    })
    if (columna === 1 || i === m.assets.length - 1) cursor += altoGrafico + 16
  })

  /* El tiempo de cada sonda. */
  cursor = asegurar({ doc, cursor, alto: 30, cabecera })
  addSectionTitle({
    doc, x: MARGEN, y: cursor, width: ancho,
    title: "Tiempo dentro y fuera de rango",
    subtitle: "el porcentaje se mide sobre el tiempo medido, no sobre el período",
  })
  cursor += 8

  autoTable(doc, {
    ...estilosDeTabla(7),
    startY: cursor,
    margin: MARGEN_DE_TABLA,
    head: [[
      "Vehículo", "Sonda", "Rango", "Medido", "Sin datos", "Dentro",
      "Excursiones", "La peor",
    ]],
    body: m.sondas.map((s) => [
      s.vehiculo,
      s.etiqueta,
      s.conRango ? `${F1.format(s.minC)} a ${F1.format(s.maxC)} °C` : "sin rango definido",
      horasTexto(s.horasConDato),
      s.horasSinDato >= 1 ? horasTexto(s.horasSinDato) : "-",
      s.conRango ? pct(s.pctDentro) : "-",
      s.conRango ? String(s.excursiones.length) : "-",
      s.peor === null ? "-" : c1(s.peor),
    ]),
    didParseCell: (datos) => {
      if (datos.section !== "body") return
      const fila = m.sondas[datos.row.index]
      if (fila && fila.conRango && fila.pctDentro !== null && fila.pctDentro < 95) {
        datos.cell.styles.textColor = ROJO
      }
    },
    columnStyles: {
      0: { cellWidth: "auto" },
      1: { cellWidth: 34 },
      2: { cellWidth: 34, halign: "right" },
      3: { cellWidth: 22, halign: "right" },
      4: { cellWidth: 22, halign: "right" },
      5: { cellWidth: 20, halign: "right" },
      6: { cellWidth: 24, halign: "right" },
      7: { cellWidth: 22, halign: "right" },
    },
    didDrawPage: cabecera,
  })
  cursor = doc.lastAutoTable.finalY + 6

  /* Las excursiones. */
  const todas = m.sondas.flatMap((s) => s.excursiones.map((e) => ({ ...e, fila: s })))
    .sort((uno, otro) => (uno.desde < otro.desde ? -1 : 1))

  cursor = asegurar({ doc, cursor, alto: 30, cabecera })
  addSectionTitle({
    doc, x: MARGEN, y: cursor, width: ancho,
    title: "Excursiones fuera de rango",
    subtitle:
      `${t.excursiones} ${t.excursiones === 1 ? "excursión" : "excursiones"}` +
      (t.conPuerta ? `, ${t.conPuerta} con la puerta abierta` : ""),
  })
  cursor += 8

  if (!todas.length) {
    doc.setFont("helvetica", "normal")
    doc.setFontSize(7.4)
    doc.setTextColor(...PDF_COLORS.slate)
    doc.text(
      t.conRango
        ? "Ninguna sonda salió de su rango en el período."
        : "Ninguna sonda tiene rango definido, así que no se pueden medir excursiones.",
      MARGEN, cursor,
    )
    cursor += 6
  } else {
    autoTable(doc, {
      ...estilosDeTabla(7),
      startY: cursor,
      margin: MARGEN_DE_TABLA,
      head: [[
        "Vehículo", "Sonda", "Inicio", "Duración", "Alcanzó", "Rango", "Puerta",
      ]],
      body: todas.slice(0, TOPE_EXCURSIONES).map((e) => [
        e.fila.vehiculo,
        e.fila.etiqueta,
        `${fecha(e.desde)} ${hora(e.desde)}`,
        duracion(e.minutos),
        `${c1(e.pico)}${e.sentido === "alta" ? " (alta)" : " (baja)"}`,
        `${F1.format(e.fila.minC)} a ${F1.format(e.fila.maxC)} °C`,
        e.puertaAbierta ? "se abrió" : (e.fila.puertaViva ? "no" : "sin señal"),
      ]),
      didParseCell: (datos) => {
        if (datos.section === "body") datos.cell.styles.textColor = ROJO
      },
      columnStyles: {
        0: { cellWidth: "auto" },
        1: { cellWidth: 34 },
        2: { cellWidth: 40 },
        3: { cellWidth: 28, halign: "right" },
        4: { cellWidth: 32, halign: "right" },
        5: { cellWidth: 34, halign: "right" },
        6: { cellWidth: 22, halign: "center" },
      },
      didDrawPage: cabecera,
    })
    cursor = doc.lastAutoTable.finalY + 4

    if (todas.length > TOPE_EXCURSIONES) {
      doc.setFont("helvetica", "italic")
      doc.setFontSize(6.8)
      doc.setTextColor(...PDF_COLORS.slate)
      doc.text(
        `Se muestran ${TOPE_EXCURSIONES} de ${todas.length} por fecha. La lista ` +
          "completa está en la hoja «Excursiones» del Excel.",
        MARGEN, cursor,
      )
      cursor += 5
    }
  }

  /* Hallazgos. */
  if (m.hallazgos.length) {
    cursor = asegurar({ doc, cursor, alto: 24, cabecera })
    addSectionTitle({
      doc, x: MARGEN, y: cursor, width: ancho,
      title: "Hallazgos",
      subtitle: "cada uno sale de un número de más arriba",
    })
    cursor += 7

    m.hallazgos.forEach((h) => {
      cursor = asegurar({ doc, cursor, alto: 14, cabecera })
      doc.setFont("helvetica", "bold")
      doc.setFontSize(7.4)
      doc.setTextColor(...PDF_COLORS.navy)
      doc.text(h.titulo, MARGEN, cursor)
      cursor += 3.6

      doc.setFont("helvetica", "normal")
      doc.setFontSize(7)
      doc.setTextColor(...PDF_COLORS.text)
      doc.splitTextToSize(h.detalle, ancho).forEach((linea) => {
        doc.text(linea, MARGEN, cursor)
        cursor += 3.2
      })
      cursor += 2.4
    })
  }

  addRouteReportFooter(doc)
  return doc
}
