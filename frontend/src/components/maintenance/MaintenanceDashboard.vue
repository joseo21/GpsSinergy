<template>
  <div class="flex h-full min-h-0 flex-col gap-2 overflow-auto">
    <!-- ===================================================== -->
    <!-- LAS DOS PREGUNTAS DEL JEFE DE FLOTA                   -->
    <!-- que hay que atender, y cuanto cuesta la flota.        -->
    <!-- ===================================================== -->
    <section class="grid shrink-0 gap-2 lg:grid-cols-2">
      <article
        class="rounded border px-4 py-3"
        :class="kpis.overdue ? 'border-[#d03b3b]/40 bg-[#fef2f2]' : 'border-[#d8dee8] bg-white'"
      >
        <p class="text-[9px] font-black uppercase tracking-[0.09em] text-slate-500">
          Mantenciones vencidas
        </p>

        <div class="mt-1 flex items-end gap-3">
          <!-- Cifra principal sin `tabular-nums`: a tamano grande los
               digitos de ancho fijo dejan huecos. -->
          <p
            class="text-[38px] font-black leading-none"
            :class="kpis.overdue ? 'text-[#d03b3b]' : 'text-slate-300'"
          >
            {{ kpis.overdue }}
          </p>

          <p class="pb-1 text-[10.5px] font-semibold leading-4 text-slate-500">
            <span v-if="kpis.dueSoon" class="block">{{ kpis.dueSoon }} por vencer</span>
            <span class="block">
              {{ kpis.coveredAssets }}/{{ kpis.fleetSize }} activos con plan
            </span>
          </p>
        </div>
      </article>

      <article class="rounded border border-[#d8dee8] bg-white px-4 py-3">
        <p class="text-[9px] font-black uppercase tracking-[0.09em] text-slate-500">
          Costo de mantención · este mes
        </p>

        <div class="mt-1 flex items-end gap-3">
          <p class="text-[38px] font-black leading-none text-[#102372]">
            {{ formatCurrency(cost.thisMonth) }}
          </p>

          <p class="pb-1 text-[10.5px] font-semibold leading-4 text-slate-500">
            <!--
              Sin mes anterior no hay variacion: decir "+100%" contra cero
              es inventar una comparacion.
            -->
            <span
              v-if="cost.delta !== null"
              class="block font-black"
              :class="cost.delta > 0 ? 'text-[#d03b3b]' : 'text-emerald-700'"
            >
              {{ cost.delta > 0 ? "▲" : "▼" }} {{ Math.abs(Math.round(cost.delta * 100)) }}% vs mes
              anterior
            </span>
            <span v-else class="block">Sin mes anterior con qué comparar</span>

            <span class="block">{{ formatCurrency(cost.year) }} en el año</span>
          </p>
        </div>
      </article>
    </section>

    <!-- ===================================================== -->
    <!-- QUE ATENDER                                           -->
    <!-- La tabla que el jefe de flota mira primero. Una fila  -->
    <!-- por PLAN y no por equipo: si a un camion le vencen    -->
    <!-- dos cosas, son dos trabajos.                          -->
    <!-- ===================================================== -->
    <section class="flex min-h-[200px] flex-1 flex-col rounded border border-[#d8dee8] bg-white">
      <header
        class="flex shrink-0 items-baseline justify-between gap-2 border-b border-[#d8dee8] bg-[#f8fafc] px-3 py-2"
      >
        <p class="text-[10px] font-black uppercase tracking-[0.09em] text-slate-600">Qué atender</p>
        <p class="text-[9.5px] font-bold tabular-nums text-slate-400">
          {{ attention.length }} de {{ kpis.plans }} planes
        </p>
      </header>

      <div v-if="attention.length" class="min-h-0 flex-1 overflow-auto">
        <table class="min-w-full border-collapse text-left text-[11.5px]">
          <thead class="sticky top-0 z-10 bg-[#102372] text-[9px] uppercase tracking-[0.07em]">
            <tr>
              <th class="px-2.5 py-1.5 font-black text-white">Vehículo</th>
              <th class="px-2.5 py-1.5 font-black text-white">Mantención</th>
              <th class="px-2.5 py-1.5 text-right font-black text-white">Falta</th>
              <th class="px-2.5 py-1.5 font-black text-white">Estado</th>
              <th class="px-2.5 py-1.5"></th>
            </tr>
          </thead>

          <tbody>
            <tr
              v-for="plan in attention"
              :key="plan.id"
              class="border-b border-[#eef2f7] hover:bg-[#f8fafc]"
            >
              <td class="px-2.5 py-1.5">
                <p class="truncate font-bold text-[#102372]">{{ plan.assetName }}</p>
                <p v-if="plan.assetPatente" class="text-[9.5px] font-bold uppercase text-slate-400">
                  {{ plan.assetPatente }}
                </p>
              </td>

              <td class="px-2.5 py-1.5 font-semibold text-slate-700">{{ plan.name }}</td>

              <td
                class="px-2.5 py-1.5 text-right font-black tabular-nums"
                :class="plan.remaining < 0 ? 'text-[#d03b3b]' : 'text-slate-700'"
              >
                {{ formatRemaining(plan.remaining, plan.criterion) }}
              </td>

              <td class="px-2.5 py-1.5">
                <span
                  class="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9.5px] font-black"
                  :class="chipClass(plan.status)"
                >
                  <span
                    class="h-1.5 w-1.5 rounded-full"
                    :class="getPlanStatus(plan.status).dotClass"
                  />
                  {{ getPlanStatus(plan.status).label }}
                </span>
              </td>

              <td class="px-2.5 py-1.5 text-right">
                <button
                  v-if="canManage && plan.status !== 'en-taller'"
                  type="button"
                  class="h-6 rounded border border-[#cfd8e6] bg-white px-2 text-[9.5px] font-black text-[#102372] transition hover:border-[#ff6600] hover:text-[#ff6600]"
                  @click="$emit('open-order', plan)"
                >
                  Abrir OT
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-else class="flex flex-1 items-center justify-center px-4 py-8">
        <div class="max-w-[360px] text-center">
          <p class="text-[12px] font-black text-[#102372]">
            {{ kpis.plans ? "Nada vencido ni por vencer" : "Todavía no hay mantenciones cargadas" }}
          </p>
          <p class="mt-1 text-[10.5px] font-semibold leading-4 text-slate-500">
            <template v-if="kpis.plans">
              Los {{ kpis.plans }} planes cargados están al día.
            </template>
            <template v-else>
              Abrí <strong>Tipos</strong> y aplicá uno a varios vehículos de una vez. Revisión
              técnica y permiso de circulación funcionan en cualquier equipo, aunque no reporte
              odómetro.
            </template>
          </p>
        </div>
      </div>
    </section>

    <!-- ===================================================== -->
    <!-- COBERTURA Y LECTURAS                                  -->
    <!-- Dos cosas chicas que explican por que el tablero de   -->
    <!-- arriba dice lo que dice.                              -->
    <!-- ===================================================== -->
    <section class="grid shrink-0 gap-2 md:grid-cols-2">
      <article class="rounded border border-[#d8dee8] bg-white px-3 py-2.5">
        <div class="flex items-baseline justify-between gap-2">
          <p class="text-[10px] font-black uppercase tracking-[0.09em] text-slate-500">
            Cobertura de la flota
          </p>
          <p class="text-[10px] font-bold tabular-nums text-slate-400">
            {{ kpis.coveredAssets }}/{{ kpis.fleetSize }}
          </p>
        </div>

        <div
          class="mt-1.5 h-2.5 w-full overflow-hidden rounded-[2px]"
          :style="{ backgroundColor: trackColor }"
        >
          <div
            class="h-full rounded-[2px]"
            :style="{ width: `${coverageShare}%`, backgroundColor: seriesColor }"
          />
        </div>

        <p class="mt-1 text-[9.5px] font-semibold text-slate-500">
          <template v-if="kpis.fleetSize - kpis.coveredAssets">
            {{ kpis.fleetSize - kpis.coveredAssets }} sin ninguna mantención configurada
          </template>
          <template v-else>Todos los activos tienen al menos un plan</template>
        </p>
      </article>

      <article class="rounded border border-[#d8dee8] bg-white px-3 py-2.5">
        <p class="text-[10px] font-black uppercase tracking-[0.09em] text-slate-500">
          Planes que no se pueden evaluar
        </p>

        <div class="mt-1 flex items-end gap-2">
          <p
            class="text-[24px] font-black leading-none"
            :class="kpis.blind ? 'text-amber-600' : 'text-slate-300'"
          >
            {{ kpis.blind }}
          </p>
          <p class="pb-0.5 text-[9.5px] font-semibold leading-4 text-slate-500">
            <template v-if="kpis.blind">
              Esperan una lectura de odómetro u horómetro que el equipo no reporta. Se arregla
              anotándola a mano al editar el plan.
            </template>
            <template v-else>Todos los planes tienen con qué medirse.</template>
          </p>
        </div>
      </article>
    </section>
  </div>
</template>

<script setup>
import { computed } from "vue"

import {
  SERIES_COLOR,
  TRACK_COLOR,
  buildAttentionRows,
  buildCostSummary,
  buildDashboardKpis,
} from "../../utils/maintenance/maintenanceChartUtils.js"
import {
  formatCurrency,
  formatRemaining,
  getPlanStatus,
} from "../../utils/maintenance/maintenanceFormatUtils.js"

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
  canManage: {
    type: Boolean,
    default: false,
  },
})

defineEmits(["open-order"])

const trackColor = TRACK_COLOR
const seriesColor = SERIES_COLOR

const kpis = computed(() => buildDashboardKpis(props.fleetRows, props.plans, props.orders))
const cost = computed(() => buildCostSummary(props.orders))
const attention = computed(() => buildAttentionRows(props.plans))

const coverageShare = computed(() => {
  if (!kpis.value.fleetSize) return 0

  return (kpis.value.coveredAssets / kpis.value.fleetSize) * 100
})

const CHIPS = {
  vencida: "bg-rose-50 text-rose-700",
  proxima: "bg-amber-50 text-amber-700",
  "en-taller": "bg-blue-50 text-blue-700",
}

const chipClass = (status) => CHIPS[status] || "bg-slate-100 text-slate-600"
</script>
