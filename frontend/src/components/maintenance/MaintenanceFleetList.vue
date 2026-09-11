<template>
  <!--
    Una fila por vehiculo, no por plan.
    El jefe de flota piensa en camiones: "que le pasa al ABCD12". La
    grilla de planes de antes obligaba a reconstruir el camion leyendo
    tres filas distintas.
  -->
  <div
    class="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-[#d8dee8] bg-white"
  >
    <div class="min-h-0 flex-1 divide-y divide-[#eef2f7] overflow-y-auto">
      <article
        v-for="row in rows"
        :key="row.assetId"
        class="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 transition hover:bg-[#f8fafc]"
        :class="selectedId === row.assetId ? 'bg-[#f1f5fb]' : ''"
        @click="$emit('select', row)"
      >
        <!-- Identidad: patente primero, que es como se nombra un camion -->
        <div class="flex min-w-[190px] flex-1 items-center gap-2.5">
          <span
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded"
            :class="TONOS[row.status] || TONOS['sin-configurar']"
          >
            <MaintenanceTabIcon name="fleet" class="h-4 w-4" />
          </span>

          <span class="min-w-0">
            <span class="block truncate text-[12px] font-black leading-tight text-[#102372]">
              {{ row.assetPatente || row.assetName }}
            </span>
            <span class="block truncate text-[10px] font-semibold text-slate-500">
              {{ row.assetPatente ? row.assetName : "Sin patente configurada" }}
            </span>
          </span>
        </div>

        <!--
          La lectura del equipo. No es un campo que alguien tipeo: es lo
          que mando el GPS. Cuando no hay, se dice, en vez de mostrar un
          cero que se lee como camion nuevo.
        -->
        <div class="flex min-w-[150px] flex-col gap-0.5">
          <span class="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
            <template v-if="formatOdometer(row.odometerKm)">
              {{ formatOdometer(row.odometerKm) }}
            </template>
            <span v-else class="font-semibold text-slate-400">Sin odómetro</span>

            <template v-if="formatEngineHours(row.engineHours)">
              <span class="text-slate-300">·</span>
              <span>{{ formatEngineHours(row.engineHours) }}</span>
            </template>
          </span>

          <span
            v-if="row.onRoute"
            class="inline-flex w-fit items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-emerald-700"
          >
            <span class="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500"></span>
            En ruta{{ row.speed ? ` · ${row.speed} km/h` : "" }}
          </span>
          <span v-else class="text-[9.5px] font-bold uppercase tracking-wide text-slate-400">
            {{ ESTADO_EQUIPO[row.state] || "Sin reporte" }}
          </span>
        </div>

        <!-- Que mantencion y cuanto falta -->
        <div class="flex min-w-[190px] flex-1 flex-col gap-0.5">
          <template v-if="row.focusPlan">
            <span class="truncate text-[11.5px] font-bold text-slate-700">
              {{ row.focusPlan.name }}
            </span>
            <span class="text-[10.5px] font-black" :class="getPlanStatus(row.status).textClass">
              {{ formatRemaining(row.focusPlan.remaining, row.focusPlan.criterion) }}
              <span v-if="row.planCount > 1" class="font-bold text-slate-400">
                · {{ row.planCount }} planes
              </span>
            </span>
          </template>

          <template v-else>
            <span class="text-[11.5px] font-bold text-slate-400">
              {{ typeLabel ? `Sin “${typeLabel}” configurada` : "Sin mantención configurada" }}
            </span>
            <span
              v-if="typeLabel && row.planCount"
              class="text-[10.5px] font-semibold text-slate-400"
            >
              tiene otras {{ row.planCount }}
            </span>
          </template>
        </div>

        <!-- Estado y acciones -->
        <div class="flex shrink-0 items-center gap-1.5">
          <span
            class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-black"
            :class="PILDORAS[row.status] || PILDORAS['sin-configurar']"
          >
            <span
              class="h-1.5 w-1.5 rounded-full"
              :class="getPlanStatus(row.status).dotClass"
            ></span>
            {{ getPlanStatus(row.status).label }}
          </span>

          <button
            type="button"
            class="inline-flex h-7 items-center gap-1 rounded border border-[#cfd8e6] bg-white px-2 text-[10px] font-black text-[#102372] transition hover:border-[#ff6600] hover:text-[#ff6600]"
            @click.stop="$emit('select', row)"
          >
            <MaintenanceTabIcon name="eye" class="h-3.5 w-3.5" />
            Ver
          </button>

          <button
            v-if="canManage"
            type="button"
            class="inline-flex h-7 items-center gap-1 rounded border border-[#cfd8e6] bg-white px-2 text-[10px] font-black text-[#102372] transition hover:border-[#ff6600] hover:text-[#ff6600]"
            title="Agregar una mantención a este vehículo"
            @click.stop="$emit('new-plan', row)"
          >
            <MaintenanceTabIcon name="plus" class="h-3.5 w-3.5" />
            Agregar
          </button>
        </div>
      </article>

      <p v-if="!rows.length" class="px-3 py-10 text-center text-[11px] font-bold text-slate-400">
        {{ emptyLabel }}
      </p>
    </div>

    <footer
      v-if="rows.length"
      class="shrink-0 border-t border-[#eef2f7] bg-[#f8fafc] px-3 py-1.5 text-[10px] font-bold text-slate-500"
    >
      {{ rows.length }} de {{ totalCount }} vehículos
      <span v-if="onRouteCount" class="text-emerald-700">· {{ onRouteCount }} en ruta ahora</span>
    </footer>
  </div>
</template>

<script setup>
import { computed } from "vue"

import MaintenanceTabIcon from "./MaintenanceTabIcon.vue"
import {
  formatEngineHours,
  formatOdometer,
  formatRemaining,
  getPlanStatus,
} from "../../utils/maintenance/maintenanceFormatUtils.js"

const props = defineProps({
  rows: { type: Array, default: () => [] },
  totalCount: { type: Number, default: 0 },
  selectedId: { type: String, default: null },
  canManage: { type: Boolean, default: false },
  typeLabel: { type: String, default: "" },
  emptyLabel: { type: String, default: "No hay vehículos que coincidan." },
})

defineEmits(["select", "new-plan"])

const TONOS = {
  "al-dia": "bg-emerald-50 text-emerald-600",
  proxima: "bg-amber-50 text-amber-600",
  vencida: "bg-rose-50 text-rose-600",
  "en-taller": "bg-blue-50 text-blue-600",
  "sin-lectura": "bg-slate-100 text-slate-400",
  "sin-configurar": "bg-slate-100 text-slate-400",
}

const PILDORAS = {
  "al-dia": "bg-emerald-50 text-emerald-700",
  proxima: "bg-amber-50 text-amber-700",
  vencida: "bg-rose-50 text-rose-700",
  "en-taller": "bg-blue-50 text-blue-700",
  "sin-lectura": "bg-slate-100 text-slate-600",
  "sin-configurar": "bg-slate-100 text-slate-500",
}

/* Lo que dice el equipo cuando no esta andando. */
const ESTADO_EQUIPO = {
  moving: "En ruta",
  idle: "Motor encendido",
  stopped: "Detenido",
  offline: "Sin señal",
}

const onRouteCount = computed(() => props.rows.filter((fila) => fila.onRoute).length)
</script>
