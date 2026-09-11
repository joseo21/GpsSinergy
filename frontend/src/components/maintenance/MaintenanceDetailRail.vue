<template>
  <!--
    Panel de detalle, no un modal.
    En un ERP el detalle vive al lado de la lista: se recorre la grilla
    con el detalle abierto y se compara fila contra fila. Un modal obliga
    a cerrar para volver a mirar, que es justo lo que uno esta haciendo.
  -->
  <aside
    class="flex h-full min-h-0 w-full flex-col overflow-hidden rounded border border-[#d8dee8] bg-white"
  >
    <header class="shrink-0 border-b border-[#d8dee8] bg-[#f8fafc] px-3 py-2.5">
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0">
          <p class="text-[9px] font-black uppercase tracking-[0.09em] text-slate-500">
            {{ plan.assetName }}{{ plan.assetPatente ? ` · ${plan.assetPatente}` : "" }}
          </p>
          <h3 class="mt-0.5 truncate text-[13px] font-black text-[#102372]">{{ plan.name }}</h3>
        </div>

        <button
          type="button"
          class="shrink-0 rounded px-1.5 py-0.5 text-[14px] font-black leading-none text-slate-400 hover:bg-slate-200 hover:text-slate-700"
          @click="$emit('close')"
        >
          ×
        </button>
      </div>

      <div class="mt-1.5 flex items-center gap-1.5">
        <span class="h-1.5 w-1.5 rounded-full" :class="estado.dotClass" />
        <span class="text-[10px] font-black" :class="estado.textClass">{{ estado.label }}</span>
        <span class="text-[10px] font-bold text-slate-400">·</span>
        <span class="text-[10px] font-bold text-slate-500">
          {{ formatRemaining(plan.remaining, plan.criterion) }}
        </span>
      </div>
    </header>

    <div class="min-h-0 flex-1 overflow-auto">
      <!-- Ficha: etiqueta a la izquierda, valor a la derecha. -->
      <dl class="divide-y divide-[#eef2f7] text-[11px]">
        <div
          v-for="campo in campos"
          :key="campo.label"
          class="flex items-baseline gap-2 px-3 py-1.5"
        >
          <dt class="w-[108px] shrink-0 font-bold text-slate-500">{{ campo.label }}</dt>
          <dd class="min-w-0 flex-1 text-right font-black tabular-nums text-[#102372]">
            {{ campo.value }}
          </dd>
        </div>
      </dl>

      <!--
        Un plan sin lectura no es un detalle de estilo: es la razon por la
        que no se puede evaluar, y hay que decir como se arregla.
      -->
      <p
        v-if="plan.status === 'sin-lectura'"
        class="mx-3 mt-2 rounded border border-amber-200 bg-amber-50 px-2.5 py-2 text-[10px] font-bold leading-4 text-amber-800"
      >
        Este equipo no reporta {{ plan.criterion === "odometro" ? "odómetro" : "horómetro" }}. Editá
        el plan, anotá la última lectura y marcá “lectura anotada a mano” para que empiece a contar.
      </p>

      <p
        v-if="plan.notes"
        class="mx-3 mt-2 rounded bg-[#f8fafc] px-2.5 py-2 text-[10.5px] font-semibold leading-4 text-slate-600"
      >
        {{ plan.notes }}
      </p>

      <!-- Órdenes de este plan: el historial en el mismo lugar. -->
      <section class="mt-3 border-t border-[#eef2f7] px-3 py-2">
        <p class="mb-1.5 text-[9px] font-black uppercase tracking-[0.09em] text-slate-500">
          Órdenes de este plan ({{ orders.length }})
        </p>

        <article
          v-for="orden in orders"
          :key="orden.id"
          class="mb-1 flex items-center justify-between gap-2 rounded border border-[#eef2f7] px-2 py-1.5 last:mb-0"
        >
          <div class="min-w-0">
            <p class="truncate text-[10.5px] font-black text-[#102372]">
              OT-{{ orden.number }} · {{ orden.title }}
            </p>
            <p class="text-[9.5px] font-bold text-slate-500">
              {{ formatDate(orden.closedAt || orden.scheduledFor) }}
              <span v-if="orden.total > 0">· {{ formatCurrency(orden.total) }}</span>
            </p>
          </div>

          <span
            class="shrink-0 rounded px-1.5 py-0.5 text-[9px] font-black"
            :class="getOrderStatus(orden.status).class"
          >
            {{ getOrderStatus(orden.status).label }}
          </span>
        </article>

        <p v-if="!orders.length" class="text-[10px] font-semibold text-slate-400">
          Todavía no se abrió ninguna.
        </p>
      </section>
    </div>

    <footer
      v-if="canManage"
      class="flex shrink-0 items-center gap-1.5 border-t border-[#d8dee8] bg-[#f8fafc] px-3 py-2"
    >
      <button
        type="button"
        class="h-7 flex-1 rounded border border-[#cfd8e6] bg-white text-[10px] font-black text-[#102372] hover:border-[#ff6600]"
        @click="$emit('edit', plan)"
      >
        Editar plan
      </button>

      <button
        type="button"
        class="h-7 flex-1 rounded bg-[#ff6600] text-[10px] font-black text-white hover:bg-[#e65c00]"
        @click="$emit('open-order', plan)"
      >
        Abrir OT
      </button>
    </footer>
  </aside>
</template>

<script setup>
import { computed } from "vue"

import {
  CRITERIA,
  formatCurrency,
  formatDate,
  formatReading,
  formatRemaining,
  getOrderStatus,
  getPlanStatus,
} from "../../utils/maintenance/maintenanceFormatUtils.js"

const props = defineProps({
  plan: {
    type: Object,
    required: true,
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

defineEmits(["close", "edit", "open-order"])

const estado = computed(() => getPlanStatus(props.plan.status))

const campos = computed(() => {
  const plan = props.plan
  const esFecha = plan.criterion === "fecha"
  const criterio = CRITERIA.find((actual) => actual.id === plan.criterion)?.label || plan.criterion

  return [
    { label: "Criterio", value: criterio },
    { label: "Intervalo", value: formatReading(plan.interval, plan.criterion) },
    { label: "Avisar con", value: formatReading(plan.warning, plan.criterion) },
    {
      label: "Última vez",
      value: esFecha
        ? formatDate(plan.baseDate)
        : `${formatReading(plan.baseValue, plan.criterion)}${plan.baseManual ? " (a mano)" : ""}`,
    },
    {
      label: "Lectura actual",
      value: esFecha ? formatDate(new Date()) : formatReading(plan.currentReading, plan.criterion),
    },
    {
      label: "Próxima",
      value: esFecha ? formatDate(plan.nextAt) : formatReading(plan.nextAt, plan.criterion),
    },
  ]
})
</script>
