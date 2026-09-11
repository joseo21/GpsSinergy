<template>
  <div class="flex h-full min-h-0 flex-col gap-2 overflow-auto">
    <!-- ===================================================== -->
    <!-- CIFRAS                                                -->
    <!-- El numero grande es lo vencido: es lo unico que       -->
    <!-- obliga a hacer algo hoy. El resto es contexto.        -->
    <!-- ===================================================== -->
    <section class="grid shrink-0 gap-2 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,2fr)]">
      <article
        class="flex items-center gap-4 rounded border bg-white px-4 py-3"
        :class="kpis.overdue ? 'border-[#d03b3b]/40 bg-[#fef2f2]' : 'border-[#d8dee8]'"
      >
        <div>
          <p class="text-[9px] font-black uppercase tracking-[0.09em] text-slate-500">
            Equipos con mantención vencida
          </p>

          <!--
            Cifra principal: sin `tabular-nums`. A tamano grande los
            digitos de ancho fijo dejan huecos y "12" se lee flojo.
          -->
          <p
            class="mt-1 text-[40px] font-black leading-none"
            :class="kpis.overdue ? 'text-[#d03b3b]' : 'text-slate-300'"
          >
            {{ kpis.overdue }}
          </p>

          <p class="mt-1 text-[10.5px] font-semibold text-slate-500">
            de {{ kpis.fleetSize }} {{ kpis.fleetSize === 1 ? "activo" : "activos" }}
            <span v-if="kpis.dueSoon"> · {{ kpis.dueSoon }} por vencer</span>
          </p>
        </div>
      </article>

      <div class="grid gap-2 sm:grid-cols-3">
        <article
          v-for="tile in tiles"
          :key="tile.label"
          class="rounded border border-[#d8dee8] bg-white px-3 py-2.5"
        >
          <p class="text-[9px] font-black uppercase tracking-[0.09em] text-slate-500">
            {{ tile.label }}
          </p>
          <p class="mt-1 text-[22px] font-black leading-none text-[#102372]">{{ tile.value }}</p>
          <p class="mt-0.5 text-[9.5px] font-semibold text-slate-400">{{ tile.hint }}</p>
        </article>
      </div>
    </section>

    <!-- ===================================================== -->
    <!-- COMPOSICION DE LA FLOTA                               -->
    <!-- Barra apilada, no torta: part-to-whole con seis       -->
    <!-- segmentos y nombres largos. Una torta obliga a        -->
    <!-- comparar angulos.                                     -->
    <!-- ===================================================== -->
    <section class="shrink-0 rounded border border-[#d8dee8] bg-white px-3 py-2.5">
      <div class="flex items-baseline justify-between gap-2">
        <p class="text-[10px] font-black uppercase tracking-[0.09em] text-slate-500">
          Composición de la flota
        </p>
        <p class="text-[10px] font-bold tabular-nums text-slate-400">
          {{ kpis.fleetSize }} activos
        </p>
      </div>

      <div v-if="composition.length" class="mt-2 flex h-5 w-full gap-[2px] overflow-hidden">
        <!--
          La separacion entre segmentos es un hueco del color del fondo
          (2px), no un borde dibujado sobre la marca.
        -->
        <div
          v-for="segmento in composition"
          :key="segmento.id"
          class="flex items-center justify-center rounded-[2px] transition"
          :style="{ backgroundColor: segmento.color, width: `${segmento.share * 100}%` }"
          :title="`${segmento.label}: ${segmento.value}`"
        >
          <span
            v-if="segmento.share > 0.12"
            class="px-1 text-[9.5px] font-black text-white/95"
            :class="segmento.id === 'sin-configurar' ? 'text-slate-700' : ''"
          >
            {{ segmento.value }}
          </span>
        </div>
      </div>

      <p v-else class="mt-2 text-[10.5px] font-semibold text-slate-400">
        No hay activos para componer.
      </p>

      <ul v-if="composition.length" class="mt-2 flex flex-wrap gap-x-3 gap-y-1">
        <li v-for="segmento in composition" :key="segmento.id" class="flex items-center gap-1.5">
          <span class="h-2 w-2 shrink-0 rounded-sm" :style="{ backgroundColor: segmento.color }" />
          <span class="text-[10px] font-bold text-slate-600">{{ segmento.label }}</span>
          <span class="text-[10px] font-black tabular-nums text-[#102372]">
            {{ segmento.value }}
          </span>
        </li>
      </ul>
    </section>

    <!-- ===================================================== -->
    <!-- GRAFICOS                                              -->
    <!-- ===================================================== -->
    <section class="grid min-h-[240px] shrink-0 gap-2 xl:grid-cols-2">
      <MaintenanceChart
        title="Costo de mantención por mes"
        subtitle="Órdenes finalizadas, por su fecha de cierre"
        :config="monthlyConfig"
        :has-data="monthlyHasData"
        empty-label="Todavía no se cerró ninguna orden con costo."
      />

      <MaintenanceChart
        title="Dónde se va el gasto"
        subtitle="Costo acumulado por activo"
        :config="byAssetConfig"
        :has-data="byAssetHasData"
        empty-label="Todavía no hay costos cargados en ninguna orden."
      />
    </section>
  </div>
</template>

<script setup>
import { computed } from "vue"

import MaintenanceChart from "./MaintenanceChart.vue"
import {
  SERIES_COLOR,
  SERIES_SOFT,
  buildCostByAsset,
  buildDashboardKpis,
  buildFleetComposition,
  buildMonthlyCost,
} from "../../utils/maintenance/maintenanceChartUtils.js"
import { formatCurrency } from "../../utils/maintenance/maintenanceFormatUtils.js"

const props = defineProps({
  fleetRows: {
    type: Array,
    default: () => [],
  },
  orders: {
    type: Array,
    default: () => [],
  },
})

const kpis = computed(() => buildDashboardKpis(props.fleetRows, props.orders))
const composition = computed(() => buildFleetComposition(props.fleetRows))

const tiles = computed(() => [
  {
    label: "Órdenes abiertas",
    value: kpis.value.openOrders,
    hint: "programadas, en proceso o en espera",
  },
  {
    label: "Gasto del mes",
    value: formatCurrency(kpis.value.monthCost),
    hint: "órdenes cerradas este mes",
  },
  {
    label: "Sin configurar",
    value: kpis.value.unconfigured,
    hint: "activos sin ningún plan",
  },
])

/*
 * Dos cosas que la guia de visualizacion marca como obligatorias y que
 * es facil olvidar:
 *
 *   - grilla de una sola linea fina y SOLIDA (una punteada se lee como
 *     proyeccion o umbral, no como grilla)
 *   - extremo del dato redondeado 4px y base cuadrada, anclada al cero
 */
const EJE = "#94a3b8"
const GRILLA = "#eef2f7"

const baseOptions = {
  responsive: true,
  maintainAspectRatio: false,
  animation: { duration: 220 },
  plugins: {
    // Una sola serie: el titulo de la tarjeta ya la nombra.
    legend: { display: false },
    tooltip: {
      backgroundColor: "#102372",
      padding: 8,
      titleFont: { size: 11, weight: "700" },
      bodyFont: { size: 11 },
      displayColors: false,
    },
  },
}

const ejeValor = {
  border: { display: false },
  grid: { color: GRILLA, drawTicks: false },
  ticks: {
    color: EJE,
    font: { size: 9 },
    padding: 6,
    callback: (valor) => formatCurrency(valor),
  },
}

const ejeCategoria = {
  border: { display: false },
  grid: { display: false },
  ticks: { color: EJE, font: { size: 10 } },
}

const monthly = computed(() => buildMonthlyCost(props.orders))
const monthlyHasData = computed(() => monthly.value.some((mes) => mes.value > 0))

const monthlyConfig = computed(() => ({
  type: "bar",
  data: {
    labels: monthly.value.map((mes) => mes.label),
    datasets: [
      {
        label: "Costo",
        data: monthly.value.map((mes) => mes.value),
        backgroundColor: SERIES_COLOR,
        // Extremo redondeado, base cuadrada sobre la linea del cero.
        borderRadius: 4,
        borderSkipped: "bottom",
        barPercentage: 0.62,
        categoryPercentage: 0.82,
      },
    ],
  },
  options: {
    ...baseOptions,
    plugins: {
      ...baseOptions.plugins,
      tooltip: {
        ...baseOptions.plugins.tooltip,
        callbacks: { label: (item) => formatCurrency(item.parsed.y) },
      },
    },
    scales: { x: ejeCategoria, y: { ...ejeValor, beginAtZero: true } },
  },
}))

const byAsset = computed(() => buildCostByAsset(props.orders))
const byAssetHasData = computed(() => byAsset.value.length > 0)

const byAssetConfig = computed(() => ({
  type: "bar",
  data: {
    labels: byAsset.value.map((item) => item.label),
    datasets: [
      {
        label: "Costo",
        data: byAsset.value.map((item) => item.value),
        // El agrupado "Otros" no es un activo: va en el tono suave para
        // que no compita con los que si lo son.
        backgroundColor: byAsset.value.map((item) => (item.isRest ? SERIES_SOFT : SERIES_COLOR)),
        borderRadius: 4,
        borderSkipped: "start",
        barPercentage: 0.7,
        categoryPercentage: 0.86,
      },
    ],
  },
  options: {
    ...baseOptions,
    indexAxis: "y",
    plugins: {
      ...baseOptions.plugins,
      tooltip: {
        ...baseOptions.plugins.tooltip,
        callbacks: { label: (item) => formatCurrency(item.parsed.x) },
      },
    },
    scales: {
      x: { ...ejeValor, beginAtZero: true },
      y: { ...ejeCategoria, ticks: { ...ejeCategoria.ticks, font: { size: 9.5 } } },
    },
  },
}))
</script>
