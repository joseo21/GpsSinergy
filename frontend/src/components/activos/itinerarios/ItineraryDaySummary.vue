<template>
  <section class="space-y-2">
    <header class="overflow-hidden rounded-lg border border-[#cfd8e3] bg-white">
      <div
        class="flex items-center justify-between gap-2 border-b border-[#dfe5ed] bg-[#f8fafc] px-3 py-2"
      >
        <div class="min-w-0">
          <p class="text-[10px] font-black uppercase tracking-[0.12em] text-[#ff6600]">
            Resumen diario
          </p>

          <h3
            data-prueba="resumen-titulo"
            class="mt-0.5 truncate text-[12px] font-black text-[#102372]"
            :title="tituloDelPeriodo"
          >
            {{ tituloDelPeriodo }}
          </h3>
        </div>

        <span
          data-prueba="resumen-estado"
          class="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-[#102372]/10 px-2 py-1 text-[10px] font-black text-[#102372]"
        >
          <span
            v-if="cargando"
            class="h-3 w-3 animate-spin rounded-full border-2 border-[#102372]/25 border-t-[#102372]"
            aria-hidden="true"
          ></span>
          {{ cargando ? "Cargando…" : `${totales.dias} ${totales.dias === 1 ? "día" : "días"}` }}
        </span>
      </div>

      <div class="flex flex-wrap items-center gap-1.5 px-3 py-2">
        <span
          v-for="asset in selectedAssets"
          :key="asset.id"
          class="inline-flex max-w-[150px] items-center gap-1 rounded border border-[#cfd8e3] bg-white px-2 py-1 text-[10px] font-semibold text-[#102372]"
          :title="getAssetLabel(asset)"
        >
          <span class="truncate">{{ getAssetLabel(asset) }}</span>
          <span class="text-slate-400">x</span>
        </span>

        <span
          v-if="!selectedAssets.length"
          class="rounded border border-dashed border-[#cfd8e3] bg-white px-2 py-1 text-[10px] font-semibold text-slate-500"
        >
          Sin activos seleccionados
        </span>
      </div>
    </header>

    <section class="grid grid-cols-2 gap-2 xl:grid-cols-4">
      <article
        v-for="metric in summaryMetrics"
        :key="metric.label"
        class="rounded-lg border border-[#d8dee8] bg-white p-3 shadow-sm"
      >
        <p class="text-[9px] font-black uppercase tracking-[0.1em] text-slate-500">
          {{ metric.label }}
        </p>

        <p
          v-if="cargando"
          data-prueba="resumen-cargando"
          class="mt-1 h-[25px] w-2/3 animate-pulse rounded bg-[#e2e8f0]"
          aria-label="Cargando"
        ></p>
        <p v-else class="mt-1 truncate text-[17px] font-black text-[#102372]">
          {{ metric.value }}
        </p>

        <p class="mt-0.5 truncate text-[10px] font-semibold text-slate-500">
          {{ metric.hint }}
        </p>
      </article>
    </section>

    <section class="grid gap-2 xl:grid-cols-[minmax(0,1.25fr)_260px]">
      <article class="rounded-lg border border-[#d8dee8] bg-white p-3 shadow-sm">
        <div class="mb-3 flex items-center justify-between gap-2">
          <div class="min-w-0">
            <h4 class="truncate text-[12px] font-black text-[#102372]">Ranking de recorrido</h4>

            <p class="mt-0.5 text-[10px] font-semibold text-slate-500">
              Comparacion visual por distancia recorrida.
            </p>
          </div>

          <span
            class="shrink-0 rounded-md bg-[#ff6600]/10 px-2 py-1 text-[10px] font-black text-[#ff6600]"
          >
            {{ chartRows.length }} activos
          </span>
        </div>

        <div v-if="chartRows.length">
          <div class="rounded-xl border border-[#dfe5ed] bg-white p-3">
            <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div class="min-w-0">
                <p class="text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">
                  Distancia recorrida por tiempo
                </p>

                <div
                  class="mt-2 flex flex-wrap items-center gap-2 text-[10px] font-semibold text-slate-500"
                >
                  <span
                    v-for="row in chartRows.slice(0, 4)"
                    :key="`legend-${row.id}`"
                    class="inline-flex items-center gap-1.5"
                  >
                    <span
                      class="h-2 w-2 rounded-full"
                      :style="{ backgroundColor: getSeriesColor(row.seriesIndex) }"
                    ></span>
                    {{ row.assetLabel }}
                  </span>
                </div>
              </div>

              <div
                class="grid grid-cols-2 overflow-hidden rounded-lg border border-[#dfe5ed] bg-[#f8fafc] p-0.5"
              >
                <button
                  type="button"
                  class="h-7 cursor-pointer rounded-md px-2 text-[10px] font-black transition"
                  :class="
                    chartMode === 'accumulated'
                      ? 'bg-[#102372] text-white shadow-sm'
                      : 'text-[#102372] hover:bg-white'
                  "
                  @click="chartMode = 'accumulated'"
                >
                  Acumulada
                </button>

                <button
                  type="button"
                  class="h-7 cursor-pointer rounded-md px-2 text-[10px] font-black transition"
                  :class="
                    chartMode === 'segment'
                      ? 'bg-[#102372] text-white shadow-sm'
                      : 'text-[#102372] hover:bg-white'
                  "
                  @click="chartMode = 'segment'"
                >
                  Por día
                </button>
              </div>
            </div>

            <div class="h-[220px] sm:h-[260px]">
              <canvas ref="distanceChartCanvas" class="h-full w-full"></canvas>
            </div>
          </div>
        </div>

        <div
          v-else
          class="rounded-lg border border-dashed border-[#cfd8e3] bg-[#f8fafc] px-3 py-5 text-center text-[11px] font-semibold text-slate-500"
        >
          {{ cargando ? "Cargando el resumen…" : error || "No hay distancia disponible para graficar." }}
        </div>
      </article>

      <aside class="rounded-lg border border-[#d8dee8] bg-white p-3 shadow-sm">
        <h4 class="text-[12px] font-black text-[#102372]">Jornada</h4>

        <dl class="mt-2 space-y-2">
          <div class="rounded-lg bg-[#f8fafc] px-3 py-2">
            <dt class="text-[9px] font-black uppercase tracking-[0.08em] text-slate-500">
              Primer inicio
            </dt>
            <dd class="mt-0.5 truncate text-[12px] font-black text-[#102372]">
              {{ earliestStartLabel }}
            </dd>
          </div>

          <div class="rounded-lg bg-[#f8fafc] px-3 py-2">
            <dt class="text-[9px] font-black uppercase tracking-[0.08em] text-slate-500">
              Ultimo cierre
            </dt>
            <dd class="mt-0.5 truncate text-[12px] font-black text-[#102372]">
              {{ latestEndLabel }}
            </dd>
          </div>
        </dl>
      </aside>
    </section>

    <section class="overflow-hidden rounded-lg border border-[#cfd8e3] bg-white shadow-sm">
      <div
        class="flex items-center justify-between gap-2 border-b border-[#dfe5ed] bg-[#102372] px-3 py-2"
      >
        <h4 class="text-[11px] font-black text-white">Detalle diario</h4>

        <span class="text-[10px] font-semibold text-white/70">
          {{ cargando ? "Cargando…" : `${summaryRows.length} ${summaryRows.length === 1 ? "registro" : "registros"}` }}
        </span>
      </div>

      <div class="grid gap-2 p-2 md:hidden" data-prueba="resumen-dia-tarjetas">
        <article
          v-for="summaryRow in summaryRows"
          :key="summaryRow.id"
          class="rounded-lg border border-[#d8dee8] bg-white p-3"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="truncate text-[12px] font-black text-[#102372]">
                {{ summaryRow.assetLabel }}
              </p>

              <p class="mt-0.5 text-[10px] font-semibold text-slate-500">
                {{ summaryRow.dateLabel }}
              </p>
            </div>

            <span
              class="shrink-0 rounded-md bg-[#102372]/10 px-2 py-1 text-[10px] font-black text-[#102372]"
            >
              {{ summaryRow.distanceLabel }}
            </span>
          </div>

          <dl class="mt-3 grid grid-cols-2 gap-2 border-t border-[#edf1f5] pt-3">
            <div>
              <dt class="text-[9px] font-black uppercase tracking-[0.08em] text-slate-400">
                Inicio
              </dt>
              <dd class="mt-0.5 text-[11px] font-bold text-slate-700">
                {{ summaryRow.startLabel }}
              </dd>
            </div>

            <div>
              <dt class="text-[9px] font-black uppercase tracking-[0.08em] text-slate-400">Fin</dt>
              <dd class="mt-0.5 text-[11px] font-bold text-slate-700">
                {{ summaryRow.endLabel }}
              </dd>
            </div>

            <div>
              <dt class="text-[9px] font-black uppercase tracking-[0.08em] text-slate-400">
                Movimiento
              </dt>
              <dd class="mt-0.5 text-[11px] font-bold text-slate-700">
                {{ summaryRow.movingLabel }}
              </dd>
            </div>

            <div>
              <dt class="text-[9px] font-black uppercase tracking-[0.08em] text-slate-400">GPS</dt>
              <dd class="mt-0.5 text-[11px] font-bold text-slate-700">
                {{ summaryRow.pointsLabel }}
              </dd>
            </div>
          </dl>
        </article>

        <div
          v-if="!summaryRows.length"
          class="px-3 py-8 text-center text-[11px] font-semibold text-slate-500"
        >
          <span v-if="cargando" data-prueba="resumen-tabla-cargando">Cargando el resumen…</span>
          <span v-else-if="error" data-prueba="resumen-error" class="text-[#991b1b]">{{ error }}</span>
          <span v-else>No hay actividad para resumir en este rango.</span>
        </div>
      </div>

      <div class="hidden overflow-auto md:block">
        <table class="min-w-full border-collapse text-left text-[10px]">
          <thead>
            <tr class="bg-[#f8fafc] text-[#102372]">
              <th class="border-b border-r border-[#dfe5ed] px-2 py-1.5 font-black">Activo</th>
              <th class="border-b border-r border-[#dfe5ed] px-2 py-1.5 font-black">Fecha</th>
              <th class="border-b border-r border-[#dfe5ed] px-2 py-1.5 font-black">Distancia</th>
              <th class="border-b border-r border-[#dfe5ed] px-2 py-1.5 font-black">Inicio</th>
              <th class="border-b border-r border-[#dfe5ed] px-2 py-1.5 font-black">Fin</th>
              <th class="border-b border-r border-[#dfe5ed] px-2 py-1.5 font-black">Movimiento</th>
              <th class="border-b border-[#dfe5ed] px-2 py-1.5 font-black">GPS</th>
            </tr>
          </thead>

          <tbody>
            <tr
              v-for="summaryRow in summaryRows"
              :key="summaryRow.id"
              data-prueba="resumen-fila"
              class="hover:bg-[#fff7ed]"
            >
              <td
                class="border-b border-r border-[#edf1f5] px-2 py-1.5 font-semibold text-[#102372]"
              >
                {{ summaryRow.assetLabel }}
              </td>
              <td class="border-b border-r border-[#edf1f5] px-2 py-1.5 text-slate-700">
                {{ summaryRow.dateLabel }}
              </td>
              <td class="border-b border-r border-[#edf1f5] px-2 py-1.5 font-black text-slate-700">
                {{ summaryRow.distanceLabel }}
              </td>
              <td class="border-b border-r border-[#edf1f5] px-2 py-1.5 text-slate-700">
                {{ summaryRow.startLabel }}
              </td>
              <td class="border-b border-r border-[#edf1f5] px-2 py-1.5 text-slate-700">
                {{ summaryRow.endLabel }}
              </td>
              <td class="border-b border-r border-[#edf1f5] px-2 py-1.5 text-slate-700">
                {{ summaryRow.movingLabel }}
              </td>
              <td class="border-b border-[#edf1f5] px-2 py-1.5 text-slate-700">
                {{ summaryRow.pointsLabel }}
              </td>
            </tr>

            <tr v-if="!summaryRows.length">
              <td
                colspan="7"
                class="px-3 py-8 text-center text-[11px] font-semibold text-slate-500"
              >
                <span v-if="cargando" data-prueba="resumen-tabla-cargando">Cargando el resumen…</span>
                <span v-else-if="error" data-prueba="resumen-error" class="text-[#991b1b]">{{ error }}</span>
                <span v-else>No hay actividad para resumir en este rango.</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </section>
</template>

<script setup>
/*
 * EL RESUMEN DEL DIA (14-12-2026): una fila por vehiculo y dia, de
 * `/api/flota/resumen-diario` (la tabla que usa el informe de kilometraje),
 * pedida por `useResumenDiarioFlota` en el panel. Antes se armaba con los
 * puntos del recorrido: km de menos, tope de puntos en periodos largos y una
 * sola fila por vehiculo. Mientras carga no se muestra NADA del periodo
 * anterior, y el titulo dice el periodo y el vehiculo de lo que se ve.
 */
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue"

import { idDeEquipo } from "../../../utils/ids.js"
import {
  filasDelResumen, kmChileno, nombreCorto, tituloDelResumen, totalesDelResumen,
} from "../../../utils/activos/resumenDiarioFlota.js"

const props = defineProps({
  selectedAssets: { type: Array, default: () => [] },
  fromDate: { type: String, default: "" },
  toDate: { type: String, default: "" },
  dias: { type: Array, default: () => [] },
  cargando: { type: Boolean, default: false },
  error: { type: String, default: "" },
  mostrado: { type: Object, default: null },
})

const distanceChartCanvas = ref(null)
const chartMode = ref("accumulated")

let distanceChart = null
let chartConstructor = null
let chartConstructorPromise = null
let renderFrameId = null

const getChartConstructor = async () => {
  if (chartConstructor) return chartConstructor

  if (!chartConstructorPromise) {
    chartConstructorPromise = import("chart.js/auto").then((module) => {
      chartConstructor = module.default || module.Chart

      return chartConstructor
    })
  }

  return chartConstructorPromise
}

const getAssetLabel = (asset = {}) => nombreCorto(asset)

const formatKm = (value) => kmChileno(value)

const getSeriesColor = (index = 0) => {
  const colors = ["#ff6600", "#102372", "#16a34a", "#0ea5e9", "#7c3aed", "#dc2626"]

  return colors[index % colors.length]
}

const getColorWithAlpha = (hexColor, alpha) => {
  const cleanHex = hexColor.replace("#", "")
  const red = parseInt(cleanHex.slice(0, 2), 16)
  const green = parseInt(cleanHex.slice(2, 4), 16)
  const blue = parseInt(cleanHex.slice(4, 6), 16)

  return `rgba(${red}, ${green}, ${blue}, ${alpha})`
}

// Lo que se ve es lo que se pidio: con la carga en curso no hay filas.
const visible = computed(() => !props.cargando && Boolean(props.mostrado))
const assetsMostrados = computed(() => props.mostrado?.assets || props.selectedAssets)

const tituloDelPeriodo = computed(() => {
  if (visible.value) return tituloDelResumen(props.mostrado.desde, props.mostrado.hasta, props.mostrado.assets)
  return tituloDelResumen(props.fromDate, props.toDate, props.selectedAssets)
})

const summaryRows = computed(() => {
  if (!visible.value || props.error) return []
  return filasDelResumen(props.dias, assetsMostrados.value, idDeEquipo)
})

const totales = computed(() => totalesDelResumen(summaryRows.value))

const chartRows = computed(() => {
  const porVehiculo = new Map()
  for (const f of summaryRows.value) {
    const v = porVehiculo.get(f.deviceId) || { id: f.deviceId, assetLabel: f.assetLabel, seriesIndex: f.seriesIndex, distanceKm: 0 }
    v.distanceKm += f.distanceKm
    porVehiculo.set(f.deviceId, v)
  }
  const total = totales.value.km
  return [...porVehiculo.values()]
    .sort((a, b) => b.distanceKm - a.distanceKm)
    .map((row) => ({
      ...row,
      distanceLabel: kmChileno(row.distanceKm),
      distanceShareLabel: `${(total > 0 ? Math.max(0, Math.min(100, (row.distanceKm / total) * 100)) : 0).toFixed(0)}%`,
    }))
})

const chartSignature = computed(() => {
  return `${chartMode.value}:${summaryRows.value.map((f) => `${f.id}:${f.distanceKm}`).join("|")}`
})

const destroyDistanceChart = () => {
  distanceChart?.destroy?.()
  distanceChart = null
}

const buildDistanceSeries = () => {
  const fechas = [...new Set(summaryRows.value.map((f) => f.fecha))].sort()
  const series = chartRows.value
    .slice()
    .sort((a, b) => a.seriesIndex - b.seriesIndex)
    .map((v) => {
      const porFecha = new Map(summaryRows.value.filter((f) => f.deviceId === v.id).map((f) => [f.fecha, f.distanceKm]))
      let acumulado = 0
      const data = fechas.map((fecha) => {
        const km = porFecha.get(fecha) ?? 0
        acumulado += km
        return chartMode.value === "segment" ? km : acumulado
      })
      return { label: v.assetLabel, color: getSeriesColor(v.seriesIndex), data }
    })

  return {
    labels: fechas.map((f) => `${f.slice(8, 10)}-${f.slice(5, 7)}`),
    datasets: series.map((item, index) => {
      const color = item.color

      return {
        label: item.label,
        data: item.data,
        borderColor: color,
        backgroundColor:
          index === 0 ? getColorWithAlpha(color, 0.14) : getColorWithAlpha(color, 0.04),
        borderWidth: index === 0 ? 3 : 2,
        cubicInterpolationMode: "monotone",
        fill: index === 0,
        pointBackgroundColor: color,
        pointBorderColor: "#ffffff",
        pointBorderWidth: 2,
        pointRadius: 3.5,
        pointHoverRadius: 5,
        tension: 0.34,
        spanGaps: true,
      }
    }),
  }
}

const buildChartDefinition = () => {
  const series = buildDistanceSeries()

  return {
    type: "line",
    data: series,
    options: {
      animation: false,
      maintainAspectRatio: false,
      responsive: true,
      interaction: {
        intersect: false,
        mode: "index",
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (context) => {
              const value = Number(context.parsed.y) || 0

              return `${context.dataset.label}: ${formatKm(value)}`
            },
          },
        },
      },
      scales: {
        x: {
          grid: {
            display: false,
          },
          ticks: {
            color: "#64748b",
            maxRotation: 0,
            autoSkip: true,
            maxTicksLimit: 6,
            font: {
              size: 10,
              weight: "700",
            },
          },
          title: {
            display: true,
            text: "Día",
            color: "#64748b",
            font: {
              size: 10,
              weight: "800",
            },
          },
        },
        y: {
          beginAtZero: true,
          grid: {
            color: "rgba(16, 35, 114, 0.08)",
          },
          ticks: {
            color: "#64748b",
            font: {
              size: 10,
              weight: "700",
            },
            callback: (value) => {
              return formatKm(Number(value))
            },
          },
          title: {
            display: true,
            text:
              chartMode.value === "segment"
                ? "Distancia por día (km)"
                : "Distancia acumulada (km)",
            color: "#64748b",
            font: {
              size: 10,
              weight: "800",
            },
          },
        },
      },
    },
  }
}

const renderDistanceChart = async () => {
  if (!distanceChartCanvas.value || !chartRows.value.length) {
    destroyDistanceChart()
    return
  }

  const ChartConstructor = await getChartConstructor()
  const definition = buildChartDefinition()

  if (distanceChart && distanceChart.config.type === definition.type) {
    distanceChart.data = definition.data
    distanceChart.options = definition.options
    distanceChart.update("none")
    return
  }

  destroyDistanceChart()
  distanceChart = new ChartConstructor(distanceChartCanvas.value, definition)
}

const scheduleDistanceChartRender = () => {
  if (renderFrameId !== null && typeof window !== "undefined") {
    window.cancelAnimationFrame(renderFrameId)
  }

  if (typeof window === "undefined") return

  renderFrameId = window.requestAnimationFrame(async () => {
    renderFrameId = null
    await nextTick()
    await renderDistanceChart()
  })
}

const conFecha = (row, cual) => (row ? `${row.dateLabel} ${row[cual]} - ${row.assetLabel}` : "-")

const earliestStartLabel = computed(() => {
  const row = summaryRows.value.filter((f) => f.startTime !== null).sort((a, b) => a.startTime - b.startTime)[0]
  return conFecha(row, "startLabel")
})

const latestEndLabel = computed(() => {
  const row = summaryRows.value.filter((f) => f.endTime !== null).sort((a, b) => b.endTime - a.endTime)[0]
  return conFecha(row, "endLabel")
})

const summaryMetrics = computed(() => {
  const t = totales.value
  const inicio = earliestStartLabel.value

  return [
    {
      label: "Activos",
      value: t.vehiculos,
      hint: t.vehiculos === 1 ? "1 activo resumido" : `${t.vehiculos} activos resumidos`,
    },
    {
      label: "Distancia total",
      value: t.kmLabel,
      hint: `Suma de ${t.dias} ${t.dias === 1 ? "día" : "días"}`,
    },
    {
      label: "Inicio",
      value: inicio === "-" ? "-" : inicio.split(" - ")[0],
      hint: inicio.split(" - ")[1] || "Sin datos",
    },
    {
      label: "Registros GPS",
      value: t.puntosLabel,
      hint: "Puntos considerados",
    },
  ]
})

watch(chartSignature, scheduleDistanceChartRender, {
  immediate: true,
})

onBeforeUnmount(() => {
  if (renderFrameId !== null && typeof window !== "undefined") {
    window.cancelAnimationFrame(renderFrameId)
  }

  destroyDistanceChart()
})
</script>
