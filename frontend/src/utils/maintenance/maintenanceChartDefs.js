/**
 * Las definiciones de chart.js.
 *
 * Separadas de los datos y de los componentes porque el PDF las necesita
 * sin que haya una pantalla abierta: el exportador dibuja los mismos
 * graficos en un canvas suelto y se lleva la imagen.
 *
 * Reglas que valen para todos: barra fina, grilla solo en el eje que se
 * lee, sin leyenda cuando hay una sola serie -- el titulo ya la nombra --
 * y numero escrito encima de cada barra, que es el segundo canal que
 * pide la paleta.
 */

import { CHART_INK } from "./maintenanceChartData.js"

const FUENTE = {
  family:
    "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
}

const TICK = { color: "#64748b", font: { ...FUENTE, size: 10, weight: "700" } }

const moneda = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
})

const base = (extra = {}) => ({
  responsive: true,
  maintainAspectRatio: false,
  animation: false,
  ...extra,
})

const sinLeyenda = { legend: { display: false } }

/** El numero sobre la barra: sin esto el color hace todo el trabajo. */
const etiquetaDeBarra = (formato) => ({
  id: "etiquetaDeBarra",
  afterDatasetsDraw(chart) {
    const { ctx } = chart

    chart.data.datasets.forEach((dataset, indice) => {
      const meta = chart.getDatasetMeta(indice)

      if (meta.hidden) return

      meta.data.forEach((barra, posicion) => {
        const valor = dataset.data[posicion]

        if (!valor) return

        ctx.save()
        ctx.fillStyle = "#334155"
        ctx.font = "700 10px " + FUENTE.family
        ctx.textAlign = chart.options.indexAxis === "y" ? "left" : "center"
        ctx.textBaseline = "middle"

        const texto = formato ? formato(valor) : String(valor)

        if (chart.options.indexAxis === "y") {
          ctx.fillText(texto, barra.x + 6, barra.y)
        } else {
          ctx.fillText(texto, barra.x, barra.y - 9)
        }

        ctx.restore()
      })
    })
  },
})

export const projectionChartDefinition = (proyeccion) => ({
  type: "bar",
  data: {
    labels: proyeccion.buckets.map((cubeta) => cubeta.label),
    datasets: [
      {
        data: proyeccion.buckets.map((cubeta) => cubeta.value),
        backgroundColor: proyeccion.buckets.map((cubeta) => cubeta.color),
        borderRadius: 4,
        maxBarThickness: 46,
      },
    ],
  },
  options: base({
    plugins: sinLeyenda,
    scales: {
      x: { grid: { display: false }, border: { display: false }, ticks: TICK },
      y: {
        beginAtZero: true,
        grid: { color: CHART_INK.track },
        border: { display: false },
        ticks: { ...TICK, precision: 0 },
      },
    },
  }),
  plugins: [etiquetaDeBarra()],
})

/**
 * El numero adentro de la barra.
 *
 * Con la etiqueta afuera habia que leer el eje para saber cuantos son, y
 * el porcentaje no estaba en ningun lado. Va adentro del tramo cubierto
 * mientras entre; si el tramo es muy corto, sale al lado en tinta
 * oscura, que es el unico caso en que no hay lugar.
 */
const etiquetaDeCobertura = (cobertura) => ({
  id: "etiquetaDeCobertura",
  afterDatasetsDraw(chart) {
    const { ctx } = chart
    const meta = chart.getDatasetMeta(0)

    meta.data.forEach((barra, posicion) => {
      const tipo = cobertura[posicion]

      if (!tipo) return

      const parte = tipo.fleetSize ? Math.round((tipo.covered / tipo.fleetSize) * 100) : 0
      const texto = `${tipo.covered} de ${tipo.fleetSize} · ${parte}%`
      const inicio = chart.scales.x.getPixelForValue(0)
      const ancho = barra.x - inicio

      ctx.save()
      ctx.font = "700 10px " + FUENTE.family
      ctx.textBaseline = "middle"

      if (ancho > ctx.measureText(texto).width + 14) {
        ctx.fillStyle = "#ffffff"
        ctx.textAlign = "center"
        ctx.fillText(texto, inicio + ancho / 2, barra.y)
      } else {
        ctx.fillStyle = "#334155"
        ctx.textAlign = "left"
        ctx.fillText(texto, barra.x + 6, barra.y)
      }

      ctx.restore()
    })
  },
})

/**
 * Cuantos vehiculos tienen cada plan configurado.
 *
 * La barra mide SIEMPRE la flota entera: el tramo pintado es la parte
 * que lo tiene y el gris lo que falta, asi que el hueco se ve como
 * hueco. Una barra corta sin el resto no dice contra que es corta.
 */
export const coverageChartDefinition = (cobertura) => ({
  type: "bar",
  data: {
    labels: cobertura.map((tipo) => tipo.label),
    datasets: [
      {
        label: "Lo tienen configurado",
        data: cobertura.map((tipo) => tipo.covered),
        backgroundColor: cobertura.map((tipo) => tipo.color),
        borderRadius: 3,
        maxBarThickness: 26,
      },
      {
        label: "Les falta",
        data: cobertura.map((tipo) => tipo.missing),
        backgroundColor: CHART_INK.track,
        borderRadius: 3,
        maxBarThickness: 26,
      },
    ],
  },
  options: base({
    indexAxis: "y",
    plugins: {
      legend: {
        display: true,
        position: "bottom",
        labels: { boxWidth: 9, boxHeight: 9, font: { ...FUENTE, size: 10, weight: "700" } },
      },
    },
    scales: {
      x: {
        stacked: true,
        beginAtZero: true,
        grid: { color: CHART_INK.track },
        border: { display: false },
        ticks: { ...TICK, precision: 0 },
      },
      y: { stacked: true, grid: { display: false }, border: { display: false }, ticks: TICK },
    },
  }),
  plugins: [etiquetaDeCobertura(cobertura)],
})

/**
 * Una serie de uso, en su unidad.
 *
 * Se llama una vez por unidad -- km/dia y h/dia -- y nunca con las dos
 * juntas: dos escalas en un mismo eje es el error que arruina mas
 * graficos que ningun otro.
 */
export const usageChartDefinition = (serie) => ({
  type: "bar",
  data: {
    labels: serie.items.map((item) => item.label),
    datasets: [
      {
        data: serie.items.map((item) => item.value),
        backgroundColor: serie.color,
        borderRadius: 3,
        maxBarThickness: 20,
      },
    ],
  },
  options: base({
    indexAxis: "y",
    plugins: sinLeyenda,
    scales: {
      x: {
        beginAtZero: true,
        grid: { color: CHART_INK.track },
        border: { display: false },
        ticks: TICK,
      },
      y: { grid: { display: false }, border: { display: false }, ticks: TICK },
    },
  }),
  plugins: [etiquetaDeBarra((valor) => `${valor} ${serie.unit}`)],
})

/**
 * Como esta armada la estrategia: cuantos planes por cada criterio.
 *
 * Una barra apilada y no tres separadas, porque la pregunta es la
 * proporcion entre los tres y no el valor de cada uno. Cada tramo lleva
 * su numero adentro, que ademas es el segundo canal que la paleta pide.
 */
export const criterionMixChartDefinition = (mezcla) => ({
  type: "bar",
  data: {
    labels: [""],
    datasets: mezcla.map((criterio) => ({
      label: `${criterio.label} (${criterio.value})`,
      data: [criterio.value],
      backgroundColor: criterio.color,
      borderColor: "#ffffff",
      borderWidth: 2,
      maxBarThickness: 46,
    })),
  },
  options: base({
    indexAxis: "y",
    plugins: {
      legend: {
        display: true,
        position: "bottom",
        labels: { boxWidth: 9, boxHeight: 9, font: { ...FUENTE, size: 10, weight: "700" } },
      },
    },
    scales: {
      x: { stacked: true, display: false, beginAtZero: true },
      y: { stacked: true, display: false },
    },
  }),
  plugins: [
    {
      id: "etiquetaDeCriterio",
      afterDatasetsDraw(chart) {
        const { ctx } = chart

        chart.data.datasets.forEach((dataset, indice) => {
          const barra = chart.getDatasetMeta(indice).data[0]
          const valor = dataset.data[0]

          if (!valor || !barra) return

          const inicio = indice === 0 ? chart.scales.x.getPixelForValue(0) : barra.base
          const ancho = barra.x - inicio

          if (ancho < 22) return

          ctx.save()
          ctx.fillStyle = "#ffffff"
          ctx.font = "700 11px " + FUENTE.family
          ctx.textAlign = "center"
          ctx.textBaseline = "middle"
          ctx.fillText(String(valor), inicio + ancho / 2, barra.y)
          ctx.restore()
        })
      },
    },
  ],
})

export const costByMonthChartDefinition = (resumen) => ({
  type: "bar",
  data: {
    labels: resumen.items.map((item) => item.label),
    datasets: [
      {
        data: resumen.items.map((item) => item.value),
        backgroundColor: CHART_INK.navy,
        borderRadius: 4,
        maxBarThickness: 38,
      },
    ],
  },
  options: base({
    plugins: sinLeyenda,
    scales: {
      x: { grid: { display: false }, border: { display: false }, ticks: TICK },
      y: {
        beginAtZero: true,
        grid: { color: CHART_INK.track },
        border: { display: false },
        ticks: { ...TICK, callback: (valor) => moneda.format(valor) },
      },
    },
  }),
})

export const costByAssetChartDefinition = (resumen) => ({
  type: "bar",
  data: {
    labels: resumen.items.map((item) => item.label),
    datasets: [
      {
        data: resumen.items.map((item) => item.value),
        backgroundColor: CHART_INK.orange,
        borderRadius: 3,
        maxBarThickness: 20,
      },
    ],
  },
  options: base({
    indexAxis: "y",
    plugins: sinLeyenda,
    scales: {
      x: {
        beginAtZero: true,
        grid: { color: CHART_INK.track },
        border: { display: false },
        ticks: { ...TICK, callback: (valor) => moneda.format(valor) },
      },
      y: { grid: { display: false }, border: { display: false }, ticks: TICK },
    },
  }),
  plugins: [etiquetaDeBarra((valor) => moneda.format(valor))],
})

/** La distribucion por estado: va al PDF, no a la pantalla. */
export const statusChartDefinition = (serie) => ({
  type: "bar",
  data: {
    labels: [""],
    datasets: serie.map((item) => ({
      label: `${item.label} (${item.value})`,
      data: [item.value],
      backgroundColor: item.color,
      // Dos pixeles de aire entre segmentos: pegados se leen como uno.
      borderColor: "#ffffff",
      borderWidth: 2,
      maxBarThickness: 54,
    })),
  },
  options: base({
    indexAxis: "y",
    plugins: {
      legend: {
        display: true,
        position: "bottom",
        labels: { boxWidth: 9, boxHeight: 9, font: { ...FUENTE, size: 11, weight: "700" } },
      },
    },
    scales: {
      x: { stacked: true, display: false, beginAtZero: true },
      y: { stacked: true, display: false },
    },
  }),
})
