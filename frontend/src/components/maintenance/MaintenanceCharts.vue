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
        Lo que no se puede proyectar se dice, y se dice QUE falta. Un
        plan por tiempo nunca cae acá: no necesita que el equipo reporte
        nada. El aviso viejo sonaba a que la flota estaba rota cuando lo
        único que pasaba era que un camión se controla por calendario.
      -->
      <p
        v-if="projection.unknown"
        class="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[10px] font-bold leading-4 text-amber-800"
      >
        {{ unknownLabel }}. Hasta que el equipo reporte esa lectura no se puede estimar cuándo
        vence; los planes por tiempo no dependen de esto.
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
          Promedio de los últimos 30 días, cada equipo en su unidad
        </p>
      </header>

      <!--
        Dos series separadas: kilómetros y horas no comparten escala. Una
        retroexcavadora hace 12 km y trabaja 6 horas; en un eje de
        kilómetros queda última cuando es la que más trabaja.
      -->
      <div v-if="usage.km.items.length" class="mb-2">
        <p class="mb-1 text-[10.5px] font-black text-slate-600">
          Kilómetros por día
          <span v-if="usage.km.truncated" class="font-semibold text-slate-400">
            · los {{ usage.km.items.length }} que más andan
          </span>
        </p>
        <MaintenanceChartCanvas
          :definition="usageKmDefinition"
          :height="Math.max(110, usage.km.items.length * 30 + 44)"
        />
      </div>

      <div
        v-if="usage.hours.items.length"
        :class="usage.km.items.length ? 'border-t border-[#eef2f7] pt-2' : ''"
      >
        <p class="mb-1 text-[10.5px] font-black text-slate-600">
          Horas de motor por día
          <span v-if="usage.hours.truncated" class="font-semibold text-slate-400">
            · las {{ usage.hours.items.length }} que más trabajan
          </span>
        </p>
        <MaintenanceChartCanvas
          :definition="usageHoursDefinition"
          :height="Math.max(110, usage.hours.items.length * 30 + 44)"
        />
      </div>

      <p
        v-if="!usage.km.items.length && !usage.hours.items.length"
        class="py-10 text-center text-[11px] font-bold text-slate-400"
      >
        Ningún equipo reporta odómetro ni horómetro todavía.
      </p>

      <!--
        Sólo se cuenta como carencia el equipo que TIENE un plan de ese
        criterio. Un vehículo con todo por tiempo y sin odómetro está
        perfectamente cubierto.
      -->
      <p v-if="gaps.count" class="mt-2 text-[10px] font-semibold leading-4 text-slate-500">
        {{ gapsLabel }}
      </p>
    </section>

    <!-- CÓMO ESTÁ ARMADA LA ESTRATEGIA -->
    <section class="rounded-xl border border-[#dfe5ee] bg-white p-3">
      <header class="mb-2">
        <h3 class="text-[12px] font-black text-[#102372]">Planes por criterio</h3>
        <p class="mt-0.5 text-[10px] font-semibold text-slate-500">
          Con qué se cuenta el vencimiento de cada mantención
        </p>
      </header>

      <MaintenanceChartCanvas
        v-if="criterionMix.length"
        :definition="criterionMixDefinition"
        :height="120"
      />

      <p v-else class="py-10 text-center text-[11px] font-bold text-slate-400">
        Todavía no hay planes cargados.
      </p>

      <dl v-if="criterionMix.length" class="mt-2 grid gap-1.5 sm:grid-cols-3">
        <div
          v-for="criterio in criterionMix"
          :key="criterio.id"
          class="rounded-lg border border-[#eef2f7] px-2.5 py-1.5"
        >
          <dt
            class="flex items-center gap-1.5 text-[9.5px] font-black uppercase tracking-wide text-slate-500"
          >
            <span class="h-2 w-2 rounded-sm" :style="{ backgroundColor: criterio.color }"></span>
            {{ criterio.label }}
          </dt>
          <dd class="mt-0.5 text-[11px] font-bold text-slate-600">
            {{ criterio.value }}
            {{ criterio.value === 1 ? "plan" : "planes" }} en
            {{ criterio.assetCount }}
            {{ criterio.assetCount === 1 ? "vehículo" : "vehículos" }}
            <span v-if="criterio.blind" class="font-black text-amber-700">
              · {{ criterio.blind }} sin lectura
            </span>
          </dd>
        </div>
      </dl>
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
  buildCriterionMix,
  buildDueProjection,
  buildReadingGaps,
  buildTypeCoverage,
  buildUsageSeries,
  getProjectionRange,
} from "../../utils/maintenance/maintenanceChartData.js"
import {
  costByAssetChartDefinition,
  costByMonthChartDefinition,
  coverageChartDefinition,
  criterionMixChartDefinition,
  projectionChartDefinition,
  usageChartDefinition,
} from "../../utils/maintenance/maintenanceChartDefs.js"

const props = defineProps({
  rows: { type: Array, default: () => [] },
  orders: { type: Array, default: () => [] },
  usageRates: { type: Object, default: () => ({}) },
  typeRank: { type: Map, default: null },
  fleetSize: { type: Number, default: 0 },
  range: { type: String, default: DEFAULT_PROJECTION_RANGE },
})

defineEmits(["update:range"])

const projection = computed(() => {
  return buildDueProjection(props.rows, { usageRates: props.usageRates, range: props.range })
})

const rangeLabel = computed(() => getProjectionRange(props.range).label.toLowerCase())
const coverage = computed(() => {
  return buildTypeCoverage(props.rows, {
    fleetSize: props.fleetSize,
    typeRank: props.typeRank,
  })
})
const usage = computed(() => buildUsageSeries(props.rows, props.usageRates))
const gaps = computed(() => buildReadingGaps(props.rows, props.usageRates))
const criterionMix = computed(() => buildCriterionMix(props.rows, props.usageRates))
const costByMonth = computed(() => buildCostByMonth(props.orders))
const costByAsset = computed(() => buildCostByAsset(props.orders))

const projectionDefinition = computed(() => projectionChartDefinition(projection.value))
const coverageDefinition = computed(() => coverageChartDefinition(coverage.value))
const usageKmDefinition = computed(() => usageChartDefinition(usage.value.km))
const usageHoursDefinition = computed(() => usageChartDefinition(usage.value.hours))
const criterionMixDefinition = computed(() => criterionMixChartDefinition(criterionMix.value))
const costByMonthDefinition = computed(() => costByMonthChartDefinition(costByMonth.value))
const costByAssetDefinition = computed(() => costByAssetChartDefinition(costByAsset.value))

/* El aviso nombra la lectura que falta, no "una lectura". */
const frase = (cantidad, singular, plural) => {
  return `${cantidad} ${cantidad === 1 ? singular : plural}`
}

const unknownLabel = computed(() => {
  const { odometro = 0, horometro = 0 } = projection.value.unknownByCriterion || {}
  const partes = []

  if (odometro) {
    partes.push(
      `${frase(odometro, "plan por kilometraje", "planes por kilometraje")} en equipos que no reportan odómetro`,
    )
  }

  if (horometro) {
    partes.push(
      `${frase(horometro, "plan por horómetro", "planes por horómetro")} en equipos que no reportan horas de motor`,
    )
  }

  return partes.length
    ? partes.join(" y ")
    : `${frase(projection.value.unknown, "plan", "planes")} sin lectura`
})

const gapsLabel = computed(() => {
  const { odometro = 0, horometro = 0 } = gaps.value.byCriterion
  const partes = []

  if (odometro) partes.push(`${frase(odometro, "vehículo", "vehículos")} sin odómetro`)
  if (horometro) partes.push(`${frase(horometro, "vehículo", "vehículos")} sin horómetro`)

  return `${partes.join(" y ")} que sí lo necesitan para sus planes.`
})
</script>
