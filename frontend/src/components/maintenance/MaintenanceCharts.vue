<template>
  <!--
    Análisis.
    Lo que no contesta la lista: qué se viene, a qué flota le falta plan,
    qué camión se usa más y cuánto cuesta todo. La distribución por
    estado no está acá a propósito: las tarjetas de arriba ya son eso, y
    además filtran. Va sólo en el PDF, donde no hay dónde hacer clic.
  -->
  <div class="grid min-h-0 gap-2.5 overflow-auto pb-1 xl:grid-cols-2">
    <!-- QUÉ SE VIENE -->
    <section class="rounded-xl border border-[#dfe5ee] bg-white p-3">
      <header class="mb-2 flex flex-wrap items-start justify-between gap-2">
        <div class="min-w-0">
          <h3 class="text-[12px] font-black text-[#102372]">Qué vence en {{ rangeLabel }}</h3>
          <p class="mt-0.5 text-[10px] font-semibold text-slate-500">
            {{ projection.total }}
            {{ projection.total === 1 ? "mantención ubicada" : "mantenciones ubicadas" }} en la
            ventana<span v-if="projection.beyond">
              · {{ projection.beyond }} más allá de {{ rangeLabel }}</span
            >
          </p>
        </div>

        <!--
          El rango es de este grafico y no del panel: los otros tres no
          miran hacia adelante. Ver "el costo de los proximos 90 dias" no
          quiere decir nada.
        -->
        <div class="flex shrink-0 overflow-hidden rounded-lg border border-[#dfe5ee]">
          <button
            v-for="rango in PROJECTION_RANGES"
            :key="rango.id"
            type="button"
            class="h-6 border-l border-[#dfe5ee] px-2 text-[9.5px] font-black transition first:border-l-0"
            :class="
              rango.id === range
                ? 'bg-[#102372] text-white'
                : 'bg-white text-slate-500 hover:bg-[#f1f5fb] hover:text-[#102372]'
            "
            @click="$emit('update:range', rango.id)"
          >
            {{ rango.label }}
          </button>
        </div>
      </header>

      <MaintenanceChartCanvas
        v-if="projection.total"
        :definition="projectionDefinition"
        :height="210"
      />

      <p v-else class="py-12 text-center text-[11px] font-bold text-slate-400">
        Ninguna mantención vence en {{ rangeLabel }}.
      </p>

      <!--
        Lo que no se puede proyectar se dice. Un plan por odómetro en un
        equipo que no reporta no es un plan que no vence: es uno que no
        sabemos cuándo vence, y son cosas opuestas.
      -->
      <p
        v-if="projection.unknown"
        class="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[10px] font-bold leading-4 text-amber-800"
      >
        {{ projection.unknown }}
        {{
          projection.unknown === 1 ? "plan no se puede proyectar" : "planes no se pueden proyectar"
        }}: el equipo no reporta odómetro ni horómetro, así que no hay ritmo de uso con qué estimar.
      </p>
    </section>

    <!-- COBERTURA -->
    <section class="rounded-xl border border-[#dfe5ee] bg-white p-3">
      <header class="mb-2">
        <h3 class="text-[12px] font-black text-[#102372]">Vehículos con cada plan configurado</h3>
        <p class="mt-0.5 text-[10px] font-semibold text-slate-500">
          La barra entera son los {{ fleetSize }} vehículos; el gris es lo que falta configurar
        </p>
      </header>

      <MaintenanceChartCanvas
        v-if="coverage.length"
        :definition="coverageDefinition"
        :height="Math.max(150, coverage.length * 42 + 60)"
      />

      <p v-else class="py-12 text-center text-[11px] font-bold text-slate-400">
        Ningún vehículo tiene mantenciones configuradas todavía.
      </p>
    </section>

    <!-- RITMO DE USO -->
    <section class="rounded-xl border border-[#dfe5ee] bg-white p-3">
      <header class="mb-2">
        <h3 class="text-[12px] font-black text-[#102372]">Ritmo de uso</h3>
        <p class="mt-0.5 text-[10px] font-semibold text-slate-500">
          Kilómetros por día del odómetro del equipo, promedio de los últimos 30 días
          <span v-if="usage.truncated">· los {{ usage.items.length }} que más andan</span>
        </p>
      </header>

      <MaintenanceChartCanvas
        v-if="usage.items.length"
        :definition="usageDefinition"
        :height="Math.max(140, usage.items.length * 34 + 50)"
      />

      <p v-else class="py-10 text-center text-[11px] font-bold text-slate-400">
        Ningún equipo reporta odómetro todavía.
      </p>

      <p v-if="usage.withoutRate" class="mt-2 text-[10px] font-semibold text-slate-500">
        {{ usage.withoutRate }} de {{ fleetSize }}
        {{ usage.withoutRate === 1 ? "equipo no reporta" : "equipos no reportan" }} odómetro; de
        esos no se puede saber el ritmo.
      </p>

      <p v-if="horasDeMotor" class="mt-1 text-[10px] font-semibold text-slate-500">
        Horas de motor del CAN: {{ horasDeMotor }}
      </p>
    </section>

    <!-- COSTOS -->
    <section class="rounded-xl border border-[#dfe5ee] bg-white p-3">
      <header class="mb-2">
        <h3 class="text-[12px] font-black text-[#102372]">Costo de mantención</h3>
        <p class="mt-0.5 text-[10px] font-semibold text-slate-500">
          Sobre órdenes finalizadas: una abierta todavía puede sumar repuestos
        </p>
      </header>

      <template v-if="costByMonth.hasData">
        <MaintenanceChartCanvas :definition="costByMonthDefinition" :height="190" />

        <div v-if="costByAsset.hasData" class="mt-3 border-t border-[#eef2f7] pt-3">
          <p class="mb-1.5 text-[10.5px] font-black text-slate-600">Acumulado por vehículo</p>
          <MaintenanceChartCanvas
            :definition="costByAssetDefinition"
            :height="Math.max(120, costByAsset.items.length * 32 + 40)"
          />
        </div>
      </template>

      <!--
        Cero órdenes cerradas es cero, no "poco". Una línea plana en $0
        durante seis meses no enseña que se gasta poco: enseña que el
        módulo no funciona.
      -->
      <div v-else class="py-10 text-center">
        <p class="text-[11px] font-black text-slate-600">Todavía no hay costos que graficar</p>
        <p class="mx-auto mt-1 max-w-[320px] text-[10px] font-semibold leading-4 text-slate-500">
          Los dos gráficos aparecen solos cuando se cierre la primera orden de trabajo con sus
          repuestos y su mano de obra cargados.
        </p>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed } from "vue"

import MaintenanceChartCanvas from "./MaintenanceChartCanvas.vue"
import {
  DEFAULT_PROJECTION_RANGE,
  PROJECTION_RANGES,
  buildCostByAsset,
  buildCostByMonth,
  buildDueProjection,
  buildTypeCoverage,
  buildUsageRanking,
  getProjectionRange,
} from "../../utils/maintenance/maintenanceChartData.js"
import {
  costByAssetChartDefinition,
  costByMonthChartDefinition,
  coverageChartDefinition,
  projectionChartDefinition,
  usageChartDefinition,
} from "../../utils/maintenance/maintenanceChartDefs.js"

const props = defineProps({
  rows: { type: Array, default: () => [] },
  orders: { type: Array, default: () => [] },
  usageRates: { type: Object, default: () => ({}) },
  fleetSize: { type: Number, default: 0 },
  range: { type: String, default: DEFAULT_PROJECTION_RANGE },
})

defineEmits(["update:range"])

const projection = computed(() => {
  return buildDueProjection(props.rows, { usageRates: props.usageRates, range: props.range })
})

const rangeLabel = computed(() => getProjectionRange(props.range).label.toLowerCase())
const coverage = computed(() => buildTypeCoverage(props.rows, { fleetSize: props.fleetSize }))
const usage = computed(() => buildUsageRanking(props.rows, props.usageRates))
const costByMonth = computed(() => buildCostByMonth(props.orders))
const costByAsset = computed(() => buildCostByAsset(props.orders))

const projectionDefinition = computed(() => projectionChartDefinition(projection.value))
const coverageDefinition = computed(() => coverageChartDefinition(coverage.value))
const usageDefinition = computed(() => usageChartDefinition(usage.value))
const costByMonthDefinition = computed(() => costByMonthChartDefinition(costByMonth.value))
const costByAssetDefinition = computed(() => costByAssetChartDefinition(costByAsset.value))

/* Las horas del CAN son una linea, no otro grafico: hoy las reporta un
   equipo, y un grafico de una barra es una barra. */
const horasDeMotor = computed(() => {
  return usage.value.items
    .filter((item) => item.hoursPerDay)
    .map((item) => `${item.label} ${item.hoursPerDay} h/día`)
    .join(" · ")
})
</script>
