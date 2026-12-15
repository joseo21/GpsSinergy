/**
 * REGISTRO DE TEMPERATURA: las lecturas, una por fila.
 *
 * El tercer informe de temperatura. Resumen arriba, un gráfico por
 * vehículo con una línea por sonda, y la tabla de lecturas: Vehículo,
 * Fecha/Hora y una columna por sonda. Sin intervalos ni agregados.
 *
 * EL EJE DE TIEMPO SALE DEL INSTANTE, no de la posición. Acá las marcas
 * no son parejas --HXHR49 reporta cada 5 segundos andando y cada 130
 * detenido-- así que poner un punto por paso dibujaría un tiempo que no
 * existió. Cada punto va en su segundo del período.
 *
 * Acá no se calcula nada: las filas, el arrastre y los valores fuera de
 * rango llegan armados del modelo.
 *
 * Nada de caracteres fuera de cp1252: la fuente base del PDF no los
 * tiene y salen como basura. Lo vigila `textoDePdf.test.js`.
 */

import {
  MARGEN_DE_TABLA,
  addNote,
  addRouteReportFooter,
  addRouteReportHeader,
  addSectionTitle,
  cargarLogo,
  estilosDeTabla,
} from "../itinerarios/routeReportPdf.js"
import { PDF_COLORS } from "../itinerarios/itineraryExportService.js"
import { colorDe, fichaDeResumen } from "./temperaturePdf.js"

const MARGEN = 14
const ROJO = [179, 46, 46]

/* Una columna del gráfico cada 0,4 mm: ver `temperaturePdf.js`. Con
 * once mil lecturas en un día, un trazo por lectura son once mil
 * primitivas que miden 0,02 mm cada una. */
const COLUMNAS_POR_MM = 2.5

/* Más de esto entre dos lecturas de una sonda y la línea se corta: es
 * la misma media hora que usa el resto del informe. */
const HUECO_S = 30 * 60

const nf = (digitos) =>
  new Intl.NumberFormat("es-CL", {
    minimumFractionDigits: digitos, maximumFractionDigits: digitos,
  })

const F0 = nf(0)
const F1 = nf(1)

const c1 = (v) => (v === null || v === undefined ? "-" : `${F1.format(v)} °C`)

const ALCANCE =
  "Este informe trae las lecturas tal como las registró cada sonda, una por " +
  "fila. El tiempo en que un equipo no reportó no aparece: no hay lectura que " +
  "mostrar."

const ARRASTRE =
  "Las lecturas sin cambio se muestran con el último valor registrado por la " +
  "sonda."

/**
 * EL GRAFICO DE UN VEHICULO, con el eje de tiempo real.
 *
 * Agrupa las lecturas en columnas de ~0,4 mm y dibuja, por sonda, la
 * banda entre la mínima y la máxima de cada columna y la línea del
 * promedio. La línea se CORTA donde la sonda dejó de reportar más de
 * media hora: unir los dos extremos de un hueco dibuja una medición que
 * nadie hizo.
 */
const graficoDeLecturas = ({ doc, x, y, width, height, asset, total }) => {
  const sondas = asset.sondas
  const puntos = asset.registro.puntos
  if (!total || !puntos.some((p) => p.length)) return y + height

  const columnas = Math.max(8, Math.round(width * COLUMNAS_POR_MM))
  const paso = width / columnas
  const conDatos = sondas.map((s, j) => ({ s, j })).filter(({ j }) => puntos[j].length)

  /*
   * UNA SOLA PASADA POR LAS LECTURAS, y nada de `flat()` ni de spread.
   *
   * Acá entran hasta 200.000 puntos. La versión anterior hacía
   * `Math.min(...puntos.flat().map(...))` dos veces: cuatro arreglos de
   * 200.000 elementos y, peor, un spread de 50.000 argumentos por
   * vehículo. Eso costaba 3,8 s de los 16,5 del peor caso, y pasados
   * los ~65.000 puntos de una sonda --un mes de HXHR49-- V8 tira
   * "Maximum call stack size exceeded" y el informe no sale.
   *
   * Ahora el bucketeo y los extremos salen del mismo recorrido, y lo
   * que se dibuja no son las lecturas sino las COLUMNAS: una cada
   * 0,4 mm, con la mínima y la máxima de su tramo, así un pico de
   * treinta segundos sigue viéndose aunque la columna cubra una hora.
   */
  let minimo = Infinity
  let maximo = -Infinity
  const cols = puntos.map((lista) => {
    const salida = new Array(columnas).fill(null)
    let previo = null
    for (let i = 0; i < lista.length; i += 1) {
      const { seg, grados } = lista[i]
      if (grados < minimo) minimo = grados
      if (grados > maximo) maximo = grados
      const c = Math.max(0, Math.min(columnas - 1, Math.floor((seg / total) * columnas)))
      const a = salida[c]
      // El hueco se marca en la columna donde empieza la lectura que lo
      // cierra: desde ahí la línea arranca de nuevo.
      const corta = previo !== null && seg - previo > HUECO_S
      if (!a) {
        salida[c] = { min: grados, max: grados, suma: grados, n: 1, corta }
      } else {
        if (grados < a.min) a.min = grados
        if (grados > a.max) a.max = grados
        a.suma += grados
        a.n += 1
        a.corta = a.corta || corta
      }
      previo = seg
    }
    return salida
  })

  conDatos.forEach(({ s }) => {
    if (s.minC !== null && s.minC !== undefined) {
      minimo = Math.min(minimo, s.minC)
      maximo = Math.max(maximo, s.maxC)
    }
  })
  const alto = Math.max(maximo - minimo, 1)
  const enY = (grados) => y + height - ((grados - minimo) / alto) * height
  const enX = (c) => x + (c + 0.5) * paso

  /* La banda del rango, primero: va DEBAJO de las líneas. */
  conDatos.forEach(({ s }) => {
    if (s.minC === null || s.minC === undefined) return
    const color = colorDe(s.sonda)
    doc.setFillColor(color[0], color[1], color[2])
    doc.setGState(new doc.GState({ opacity: 0.08 }))
    doc.rect(x, enY(s.maxC), width, Math.max(enY(s.minC) - enY(s.maxC), 0.4), "F")
    doc.setGState(new doc.GState({ opacity: 1 }))
  })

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

    doc.setFillColor(color[0], color[1], color[2])
    doc.setGState(new doc.GState({ opacity: 0.25 }))
    cols[j].forEach((c, i) => {
      if (!c) return
      doc.rect(x + i * paso, enY(c.max), Math.max(paso, 0.3),
               Math.max(enY(c.min) - enY(c.max), 0.2), "F")
    })
    doc.setGState(new doc.GState({ opacity: 1 }))

    doc.setDrawColor(color[0], color[1], color[2])
    doc.setLineWidth(0.35)
    let previo = null
    cols[j].forEach((c, i) => {
      if (!c) return
      const px = enX(i)
      const py = enY(c.suma / c.n)
      if (previo && !c.corta) doc.line(previo.x, previo.y, px, py)
      previo = { x: px, y: py }
    })
  })

  /* El eje de tiempo: hasta ocho marcas, repartidas por el período. */
  const marcas = asset.registro.filas
  const porDias = marcas.length > 1
    && marcas[0].marca.slice(0, 10) !== marcas[marcas.length - 1].marca.slice(0, 10)
  doc.setFontSize(5.2)
  doc.setTextColor(...PDF_COLORS.slate)
  let ultima = ""
  for (let i = 0; i <= 8; i += 1) {
    const seg = (total * i) / 8
    // La fila más cercana a ese segundo: la etiqueta la pone el
    // servidor, en hora de Chile, y acá no se vuelve a calcular.
    const fila = marcas.find((f) => f.seg >= seg) || marcas[marcas.length - 1]
    if (!fila) continue
    const texto = porDias ? fila.marca.slice(0, 5) : fila.marca.slice(11, 16)
    if (texto === ultima) continue
    ultima = texto
    // La etiqueta va SOBRE SU INSTANTE y no en la division pareja: si
    // la fila mas cercana al tercio del dia es la de las 08:04, la
    // marca tiene que estar donde esta esa lectura. Es el mismo motivo
    // por el que el eje es proporcional.
    doc.text(texto, x + (fila.seg / total) * width, y + height + 3, { align: "center" })
  }

  /* La leyenda: nombre de cada sonda en su color, con su rango. */
  let lx = x
  doc.setFontSize(5.8)
  conDatos.forEach(({ s }) => {
    const color = colorDe(s.sonda)
    doc.setFillColor(color[0], color[1], color[2])
    doc.rect(lx, y + height + 5, 2.4, 2.4, "F")
    doc.setTextColor(...PDF_COLORS.text)
    const texto = `${s.etiqueta}${s.minC !== null && s.minC !== undefined
      ? ` (${F1.format(s.minC)} a ${F1.format(s.maxC)} °C)`
      : " (sin rango definido)"}`
    doc.text(texto, lx + 3.4, y + height + 7.1)
    lx += doc.getTextWidth(texto) + 9
  })

  return y + height + 10
}

const asegurar = ({ doc, cursor, alto, cabecera }) => {
  if (cursor + alto <= doc.internal.pageSize.getHeight() - 18) return cursor
  doc.addPage()
  cabecera()
  return 38
}

const cabeceraDe = (doc, report, logo) => () =>
  addRouteReportHeader(doc, {
    title: report.title,
    period: report.periodLabel, aviso: report.sinDatos,
    brandImage: logo,
  })

const tablaDeVehiculo = ({ doc, autoTable, cursor, cabecera, asset, ancho }) => {
  const sondas = asset.sondas
  const cabeceras = [
    "Vehículo", "Fecha / Hora",
    ...sondas.map((s) => `${s.etiqueta} (°C)`),
  ]

  const cuerpo = asset.registro.filas.map((f) => [
    asset.vehiculo,
    f.marca,
    ...f.celdas.map((c) => (c ? F1.format(c.grados) : "sin dato")),
  ])

  const anchoSonda = Math.min(32, (ancho - 50 - 38) / sondas.length)
  const estilos = { 0: { cellWidth: 50 }, 1: { cellWidth: 38 } }
  sondas.forEach((_, i) => {
    estilos[2 + i] = { cellWidth: anchoSonda, halign: "right" }
  })

  autoTable(doc, {
    ...estilosDeTabla(6.2),
    startY: cursor,
    margin: MARGEN_DE_TABLA,
    head: [cabeceras],
    body: cuerpo,
    tableWidth: "wrap",
    columnStyles: estilos,
    /*
     * FUERA DE RANGO EN ROJO, celda por celda. Y la celda ARRASTRADA
     * --la que repite el último valor registrado-- en gris: el dato es
     * el mismo, pero quien mira tiene que poder ver cuál lectura llegó
     * del equipo en ese instante y cuál venía de antes.
     */
    didParseCell: (datos) => {
      if (datos.section !== "body") return
      const fila = asset.registro.filas[datos.row.index]
      const celda = fila && fila.celdas[datos.column.index - 2]
      if (!fila || datos.column.index < 2) return
      if (!celda) {
        datos.cell.styles.textColor = PDF_COLORS.slate
        datos.cell.styles.fontStyle = "italic"
        return
      }
      if (celda.fuera) {
        datos.cell.styles.textColor = ROJO
        datos.cell.styles.fontStyle = "bold"
      } else if (celda.arrastrada) {
        datos.cell.styles.textColor = PDF_COLORS.slate
      }
    },
    didDrawPage: cabecera,
  })

  return doc.lastAutoTable.finalY + 6
}

export const renderTemperatureLogPdf = async ({ jsPDF, autoTable, report }) => {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" })
  const logo = await cargarLogo()
  const ancho = doc.internal.pageSize.getWidth() - MARGEN * 2
  const m = report.model
  const t = m.totals
  const cabecera = cabeceraDe(doc, report, logo)

  cabecera()
  let cursor = 38

  const nombres = m.assets.map((v) => v.vehiculo.split(" - ")[0]).join(", ")
  cursor = fichaDeResumen({
    doc, x: MARGEN, y: cursor, width: ancho, report,
    filas: [
      ["Tipo de informe", report.tipoLabel],
      ["Vehículos incluidos", `${t.vehiculos} (${nombres})`],
      ["Fecha desde", report.desdeLabel],
      ["Fecha hasta", report.hastaLabel],
      ["Lecturas", `${F0.format(t.filas)} ${t.filas === 1 ? "fila" : "filas"} · ` +
        `${F0.format(t.sondas)} ${t.sondas === 1 ? "sonda" : "sondas"}`],
      ["Generado", `${report.generadoLabel} (hora de Chile)`],
    ],
  })

  cursor = addNote({
    doc, x: MARGEN, y: cursor, width: ancho,
    lines: [
      ALCANCE,
      t.arrastradas ? ARRASTRE : "",
      /*
       * EL AVISO DEL TOPE, arriba y no al pie: quien abre un PDF sin
       * tabla tiene que entender en la primera pantalla por que no
       * esta y donde esta.
       */
      t.entraEnElPdf
        ? ""
        : `El registro tiene ${F0.format(t.filas)} lecturas; va completo en el ` +
          "Excel adjunto. Acá quedan el resumen y el gráfico del período entero.",
    ],
  })
  cursor += 6

  if (!m.assets.length) {
    addSectionTitle({
      doc, x: MARGEN, y: cursor, width: ancho,
      title: "Sin lecturas en el período",
      subtitle: "Ninguno de los vehículos elegidos registró temperatura de carga.",
    })
    addRouteReportFooter(doc)
    return doc
  }

  m.assets.forEach((v) => {
    const altoGrafico = 30
    cursor = asegurar({ doc, cursor, alto: altoGrafico + 34, cabecera })

    const suyas = v.registro.filas.length
    addSectionTitle({
      doc, x: MARGEN, y: cursor, width: ancho,
      title: v.vehiculo,
      subtitle:
        `${v.sondas.length} ${v.sondas.length === 1 ? "sonda" : "sondas"} · ` +
        `${F0.format(suyas)} ${suyas === 1 ? "lectura" : "lecturas"}` +
        (v.registro.sinDato ? ` · ${F0.format(v.registro.sinDato)} celdas sin dato` : ""),
    })
    cursor += 9

    cursor = graficoDeLecturas({
      doc, x: MARGEN + 10, y: cursor, width: ancho - 10, height: altoGrafico,
      asset: v, total: report.segundosDelPeriodo,
    })
    cursor += 3

    if (!t.entraEnElPdf) return

    cursor = tablaDeVehiculo({ doc, autoTable, cursor, cabecera, asset: v, ancho })
  })

  addRouteReportFooter(doc)
  return doc
}
