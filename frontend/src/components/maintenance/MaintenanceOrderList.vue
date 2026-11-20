<template>
  <div class="overflow-hidden rounded-xl border border-[#d8dee8] bg-white">
    <article
      v-for="orden in orders"
      :key="orden.id"
      class="border-b border-[#eef2f7] px-4 py-3 last:border-b-0 hover:bg-[#f8fafc]"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-[13px] font-black text-[#102372]">OT-{{ orden.number }}</span>

            <span
              class="rounded px-2 py-0.5 text-[10px] font-black"
              :class="getOrderStatus(orden.status).class"
            >
              {{ getOrderStatus(orden.status).label }}
            </span>

            <span class="text-[10px] font-black" :class="getPriority(orden.priority).class">
              {{ getPriority(orden.priority).label }}
            </span>
          </div>

          <p class="mt-1 text-[12px] font-black text-slate-700">{{ orden.title }}</p>

          <p class="mt-0.5 text-[11px] font-bold text-slate-500">
            {{ orden.assetName }}
            <span v-if="orden.assetPatente">· {{ orden.assetPatente }}</span>
            <span v-if="orden.assignedTo">· {{ orden.assignedTo }}</span>
            <span v-if="orden.workshop">· {{ orden.workshop }}</span>
          </p>

          <p class="mt-0.5 text-[10px] font-semibold text-slate-500">
            <span v-if="orden.scheduledFor">Programada {{ formatDate(orden.scheduledFor) }}</span>
            <span v-if="showClosed && orden.closedAt">
              · Cerrada {{ formatDate(orden.closedAt) }}
            </span>
            <!--
              Las lecturas de apertura y cierre son lo que hace util al
              historial: sin ellas una orden vieja no dice en que estado
              estaba el equipo cuando se hizo.
            -->
            <span v-if="orden.odometerOpen !== null">
              · {{ formatReading(orden.odometerOpen, "odometro") }}
              <template v-if="orden.odometerClose !== null">
                → {{ formatReading(orden.odometerClose, "odometro") }}
              </template>
            </span>
          </p>
        </div>

        <div class="flex shrink-0 flex-col items-end gap-1.5">
          <p v-if="orden.total > 0" class="text-[13px] font-black text-[#102372]">
            {{ formatCurrency(orden.total) }}
          </p>

          <div class="flex flex-wrap items-center justify-end gap-1.5">
            <button
              type="button"
              class="h-7 rounded-md border border-[#cfd8e6] bg-white px-2.5 text-[10px] font-black text-[#102372] hover:border-[#ff6600]"
              @click="$emit('open-costs', orden)"
            >
              Costos{{ orden.itemCount ? ` (${orden.itemCount})` : "" }}
            </button>

            <template v-if="canManage">
              <select
                class="h-7 rounded-md border border-[#cfd8e6] bg-white px-2 text-[10px] font-black text-[#102372] outline-none focus:border-[#ff6600]"
                :value="orden.status"
                @change="$emit('change-status', orden, $event.target.value)"
              >
                <option v-for="estado in orderStatuses" :key="estado.id" :value="estado.id">
                  {{ estado.label }}
                </option>
              </select>

              <button
                type="button"
                class="h-7 rounded-md border border-red-200 bg-white px-2.5 text-[10px] font-black text-red-700 hover:border-red-400"
                @click="$emit('delete', orden)"
              >
                Eliminar
              </button>
            </template>
          </div>
        </div>
      </div>

      <p v-if="orden.description" class="mt-1.5 text-[11px] font-semibold text-slate-600">
        {{ orden.description }}
      </p>
    </article>

    <p v-if="!orders.length" class="px-4 py-8 text-center text-[12px] font-bold text-slate-500">
      {{ emptyLabel }}
    </p>
  </div>
</template>

<script setup>
import {
  ORDER_STATUSES,
  formatCurrency,
  formatDate,
  formatReading,
  getOrderStatus,
  getPriority,
} from "../../utils/maintenance/formatoMantencionesActual.js"

defineProps({
  orders: {
    type: Array,
    default: () => [],
  },
  canManage: {
    type: Boolean,
    default: false,
  },
  showClosed: {
    type: Boolean,
    default: false,
  },
  emptyLabel: {
    type: String,
    default: "No hay órdenes.",
  },
})

defineEmits(["change-status", "open-costs", "delete"])

const orderStatuses = ORDER_STATUSES
</script>
