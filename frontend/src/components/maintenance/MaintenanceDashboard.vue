<template>
  <div class="flex h-full min-h-0 flex-col gap-2 overflow-auto">
    <!-- ===================================================== -->
    <!-- CIFRAS DEL PROGRAMA                                   -->
    <!-- El numero grande es lo vencido: lo unico que obliga   -->
    <!-- a hacer algo hoy. El resto es contexto.               -->
    <!-- ===================================================== -->
    <section class="grid shrink-0 gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)]">
      <article
        class="rounded border px-4 py-3"
        :class="kpis.overdue ? 'border-[#d03b3b]/40 bg-[#fef2f2]' : 'border-[#d8dee8] bg-white'"
      >
        <p class="text-[9px] font-black uppercase tracking-[0.09em] text-slate-500">
          Mantenciones vencidas
        </p>

        <!--
          Cifra principal sin `tabular-nums`: a tamano grande los digitos
          de ancho fijo dejan huecos y el numero se lee flojo.
        -->
        <p
          class="mt-1 text-[40px] font-black leading-none"
          :class="kpis.overdue ? 'text-[#d03b3b]' : 'text-slate-300'"
        >
          {{ kpis.overdue }}
        </p>

        <p class="mt-1 text-[10.5px] font-semibold text-slate-500">
          de {{ kpis.plans }} {{ kpis.plans === 1 ? "plan cargado" : "planes cargados" }}
          <span v-if="kpis.dueSoon"> · {{ kpis.dueSoon }} por vencer</span>
        </p>
      </article>

      <div class="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <article
          v-for="tile in tiles"
          :key="tile.label"
          class="rounded border border-[#d8dee8] bg-white px-3 py-2.5"
        >
          <p class="text-[9px] font-black uppercase tracking-[0.09em] text-slate-500">
            {{ tile.label }}
          </p>
          <p
            class="mt-1 text-[22px] font-black leading-none"
            :class="tile.tone || 'text-[#102372]'"
          >
            {{ tile.value }}
          </p>
          <p class="mt-0.5 text-[9.5px] font-semibold text-slate-400">{{ tile.hint }}</p>
        </article>
      </div>
    </section>

    <!-- ===================================================== -->
    <!-- COBERTURA Y ESTADO POR TIPO DE MANTENCION             -->
    <!-- El grafico principal: que mantenciones existen en el  -->
    <!-- sistema, sobre cuantos equipos, y como estan.         -->
    <!-- ===================================================== -->
    <section class="shrink-0 rounded border border-[#d8dee8] bg-white">
      <header class="flex items-baseline justify-between gap-2 border-b border-[#eef2f7] px-3 py-2">
        <div>
          <p class="text-[10px] font-black uppercase tracking-[0.09em] text-slate-500">
            Mantenciones cargadas por tipo
          </p>
          <p class="mt-0.5 text-[9.5px] font-semibold text-slate-400">
            Cada barra llega hasta los {{ kpis.fleetSize }} activos de la flota
          </p>
        </div>

        <p class="text-[10px] font-bold tabular-nums text-slate-400">
          {{ kpis.types }} {{ kpis.types === 1 ? "tipo" : "tipos" }}
        </p>
      </header>

      <div v-if="coverage.length" class="px-3 py-2.5">
        <article v-for="tipo in coverage" :key="tipo.id" class="mb-2.5 last:mb-0">
          <div class="flex items-baseline justify-between gap-2">
            <p class="min-w-0 truncate text-[11px] font-black text-[#102372]">
              {{ tipo.label }}
              <span v-if="tipo.custom" class="text-[9px] font-bold uppercase text-slate-400">
                propia
              </span>
            </p>

            <p class="shrink-0 text-[10px] font-bold tabular-nums text-slate-500">
              {{ tipo.assetCount }}/{{ kpis.fleetSize }} activos
            </p>
          </div>

          <!--
            Barra apilada sobre una pista, no una torta: part-to-whole
            por fila y comparable entre filas porque todas miden lo
            mismo. La separacion entre segmentos es un hueco del fondo
            (2px), no un borde dibujado sobre la marca.
          -->
          <div
            class="mt-1 flex h-4 w-full gap-[2px] overflow-hidden rounded-[2px]"
            :style="{ backgroundColor: trackColor }"
          >
            <div
              v-for="segmento in tipo.segments"
              :key="segmento.id"
              class="flex items-center justify-center first:rounded-l-[2px]"
              :style="{
                backgroundColor: segmento.color,
                width: `${(segmento.value / Math.max(kpis.fleetSize, tipo.total)) * 100}%`,
              }"
              :title="`${segmento.label}: ${segmento.value}`"
            >
              <span
                v-if="segmento.value / Math.max(kpis.fleetSize, tipo.total) > 0.13"
                class="px-1 text-[9px] font-black text-white/95"
              >
                {{ segmento.value }}
              </span>
            </div>
          </div>

          <p v-if="tipo.uncovered" class="mt-0.5 text-[9.5px] font-semibold text-slate-400">
            {{ tipo.uncovered }}
            {{ tipo.uncovered === 1 ? "activo sin este plan" : "activos sin este plan" }}
          </p>
        </article>
      </div>

      <p v-else class="px-3 py-8 text-center text-[10.5px] font-semibold text-slate-400">
        Todavía no se cargó ninguna mantención. Cargá la primera desde Flota — revisión técnica y
        permiso de circulación funcionan en cualquier equipo.
      </p>

      <!-- La leyenda con los valores: la identidad nunca queda sólo en
           el color, y sirve de vista de tabla. -->
      <ul
        v-if="coverage.length"
        class="flex flex-wrap gap-x-3 gap-y-1 border-t border-[#eef2f7] px-3 py-2"
      >
        <li v-for="item in legend" :key="item.id" class="flex items-center gap-1.5">
          <span class="h-2 w-2 shrink-0 rounded-sm" :style="{ backgroundColor: item.color }" />
          <span class="text-[10px] font-bold text-slate-600">{{ item.label }}</span>
          <span class="text-[10px] font-black tabular-nums text-[#102372]">{{ item.value }}</span>
        </li>
      </ul>
    </section>

    <div class="grid shrink-0 gap-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <!-- ===================================================== -->
      <!-- CON QUE SE CONTROLA                                   -->
      <!-- ===================================================== -->
      <section class="rounded border border-[#d8dee8] bg-white">
        <header class="border-b border-[#eef2f7] px-3 py-2">
          <p class="text-[10px] font-black uppercase tracking-[0.09em] text-slate-500">
            Cómo se controla cada plan
          </p>
          <p class="mt-0.5 text-[9.5px] font-semibold text-slate-400">
            Un plan por odómetro sobre un equipo que no lo reporta no se puede evaluar
          </p>
        </header>

        <div v-if="criteria.length" class="px-3 py-2.5">
          <article v-for="item in criteria" :key="item.id" class="mb-2 last:mb-0">
            <div class="flex items-baseline justify-between gap-2">
              <p class="text-[11px] font-bold text-slate-700">{{ item.label }}</p>
              <p class="text-[10px] font-black tabular-nums text-[#102372]">{{ item.value }}</p>
            </div>

            <div
              class="mt-1 h-2.5 w-full overflow-hidden rounded-[2px]"
              :style="{ backgroundColor: trackColor }"
            >
              <div
                class="h-full rounded-[2px]"
                :style="{
                  width: `${(item.value / maxCriterion) * 100}%`,
                  backgroundColor: seriesColor,
                }"
              />
            </div>

            <p v-if="item.blind" class="mt-0.5 text-[9.5px] font-bold text-amber-700">
              {{ item.blind }} sin lectura del equipo
            </p>
          </article>
        </div>

        <p v-else class="px-3 py-6 text-center text-[10.5px] font-semibold text-slate-400">
          Sin planes cargados.
        </p>
      </section>

      <!-- ===================================================== -->
      <!-- LO QUE HAY QUE HACER                                  -->
      <!-- Una lista, no un grafico: son items accionables con   -->
      <!-- nombre propio, y un grafico los volveria anonimos.    -->
      <!-- ===================================================== -->
      <section class="rounded border border-[#d8dee8] bg-white">
        <header
          class="flex items-baseline justify-between gap-2 border-b border-[#eef2f7] px-3 py-2"
        >
          <p class="text-[10px] font-black uppercase tracking-[0.09em] text-slate-500">
            Próximas a atender
          </p>
          <p class="text-[9.5px] font-semibold text-slate-400">Vencidas y por vencer</p>
        </header>

        <ol v-if="upcoming.length">
          <li
            v-for="plan in upcoming"
            :key="plan.id"
            class="flex items-center justify-between gap-2 border-b border-[#eef2f7] px-3 py-1.5 last:border-b-0"
          >
            <div class="min-w-0">
              <p class="truncate text-[11px] font-black text-[#102372]">{{ plan.name }}</p>
              <p class="truncate text-[9.5px] font-bold text-slate-500">
                {{ plan.assetName }}
                <span v-if="plan.assetPatente">· {{ plan.assetPatente }}</span>
              </p>
            </div>

            <div class="shrink-0 text-right">
              <p
                class="text-[10.5px] font-black tabular-nums"
                :class="plan.remaining < 0 ? 'text-[#d03b3b]' : 'text-amber-700'"
              >
                {{ formatRemaining(plan.remaining, plan.criterion) }}
              </p>
            </div>
          </li>
        </ol>

        <p v-else class="px-3 py-6 text-center text-[10.5px] font-semibold text-slate-400">
          Nada vencido ni por vencer.
        </p>
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue"

import {
  SERIES_COLOR,
  STATUS_CHART_COLORS,
  TRACK_COLOR,
  buildCriterionBreakdown,
  buildDashboardKpis,
  buildTypeCoverage,
  buildUpcoming,
} from "../../utils/maintenance/maintenanceChartUtils.js"
import { PLAN_STATUSES, formatRemaining } from "../../utils/maintenance/maintenanceFormatUtils.js"

const props = defineProps({
  fleetRows: {
    type: Array,
    default: () => [],
  },
  plans: {
    type: Array,
    default: () => [],
  },
  orders: {
    type: Array,
    default: () => [],
  },
})

const trackColor = TRACK_COLOR
const seriesColor = SERIES_COLOR

const kpis = computed(() => buildDashboardKpis(props.fleetRows, props.plans, props.orders))

const coverage = computed(() => {
  return buildTypeCoverage(props.plans, { fleetSize: props.fleetRows.length })
})

const criteria = computed(() => buildCriterionBreakdown(props.plans))

const maxCriterion = computed(() => {
  return Math.max(1, ...criteria.value.map((item) => item.value))
})

const upcoming = computed(() => buildUpcoming(props.plans))

const tiles = computed(() => [
  {
    label: "Tipos de mantención",
    value: kpis.value.types,
    hint: "distintos cargados en el sistema",
  },
  {
    label: "Activos cubiertos",
    value: `${kpis.value.coveredAssets}/${kpis.value.fleetSize}`,
    hint: "con al menos un plan",
  },
  {
    label: "Sin lectura",
    value: kpis.value.blind,
    hint: "planes que no se pueden evaluar",
    tone: kpis.value.blind ? "text-amber-700" : "text-[#102372]",
  },
  {
    label: "Órdenes abiertas",
    value: kpis.value.openOrders,
    hint: "programadas o en proceso",
  },
])

/* Totales por estado sobre todos los planes, para la leyenda. */
const legend = computed(() => {
  const conteo = new Map()

  props.plans.forEach((plan) => {
    conteo.set(plan.status, (conteo.get(plan.status) || 0) + 1)
  })

  return PLAN_STATUSES.filter((estado) => conteo.get(estado.id)).map((estado) => ({
    id: estado.id,
    label: estado.label,
    value: conteo.get(estado.id),
    color: STATUS_CHART_COLORS[estado.id],
  }))
})
</script>
