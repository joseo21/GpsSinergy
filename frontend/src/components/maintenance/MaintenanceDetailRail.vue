<template>
  <!--
    Panel de detalle, no un modal.
    En un ERP el detalle vive al lado de la lista: se recorre la grilla
    con el detalle abierto y se compara fila contra fila. Un modal obliga
    a cerrar para volver a mirar, que es justo lo que uno esta haciendo.

    Aca el detalle es el EQUIPO: sus planes, su estado y sus ordenes.
  -->
  <aside
    class="flex h-full min-h-0 w-full flex-col overflow-hidden rounded border border-[#d8dee8] bg-white"
  >
    <header class="shrink-0 border-b border-[#d8dee8] bg-[#f8fafc] px-3 py-2.5">
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0">
          <p class="text-[9px] font-black uppercase tracking-[0.09em] text-slate-500">
            {{ row.assetPatente || "Sin patente" }}
          </p>
          <h3 class="mt-0.5 truncate text-[13px] font-black text-[#102372]">
            {{ row.assetName }}
          </h3>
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
          {{ row.planCount }} {{ row.planCount === 1 ? "plan" : "planes" }}
        </span>
      </div>
    </header>

    <div class="min-h-0 flex-1 overflow-auto">
      <!-- Un equipo sin planes no es un error: es lo que hay que hacer. -->
      <div v-if="!row.plans.length" class="px-3 py-6 text-center">
        <p class="text-[11px] font-black text-slate-600">Sin mantenciones configuradas</p>
        <p class="mx-auto mt-1 max-w-[230px] text-[10px] font-semibold leading-4 text-slate-500">
          Este equipo no tiene ningún plan. Cargá el primero — revisión técnica y permiso de
          circulación funcionan en cualquier equipo, aunque no reporte odómetro.
        </p>
      </div>

      <!-- Un bloque por plan: ficha corta y su estado. -->
      <section
        v-for="plan in row.plans"
        :key="plan.id"
        class="border-b border-[#eef2f7] px-3 py-2 last:border-b-0"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <p class="truncate text-[11.5px] font-black text-[#102372]">{{ plan.name }}</p>
            <p class="text-[9.5px] font-semibold text-slate-400">
              {{ criterionLabel(plan.criterion) }} · cada
              {{ formatReading(plan.interval, plan.criterion) }}
            </p>
          </div>

          <button
            v-if="canManage"
            type="button"
            class="shrink-0 rounded border border-[#cfd8e6] bg-white px-1.5 py-0.5 text-[9px] font-black text-[#102372] hover:border-[#ff6600]"
            @click="$emit('edit', plan)"
          >
            Editar
          </button>
        </div>

        <div class="mt-1 flex items-center gap-1.5">
          <span class="h-1.5 w-1.5 rounded-full" :class="getPlanStatus(plan.status).dotClass" />
          <span class="text-[10px] font-black" :class="getPlanStatus(plan.status).textClass">
            {{ getPlanStatus(plan.status).label }}
          </span>
          <span class="text-[10px] font-bold text-slate-400">·</span>
          <span class="text-[10px] font-bold text-slate-500">
            {{ formatRemaining(plan.remaining, plan.criterion) }}
          </span>
        </div>

        <dl class="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10px]">
          <div v-for="campo in campos(plan)" :key="campo.label" class="flex justify-between gap-2">
            <dt class="font-semibold text-slate-500">{{ campo.label }}</dt>
            <dd class="font-black tabular-nums text-[#102372]">{{ campo.value }}</dd>
          </div>
        </dl>

        <!--
          Un plan sin lectura no es un detalle de estilo: es la razon por
          la que no se puede evaluar, y hay que decir como se arregla.
        -->
        <p
          v-if="plan.status === 'sin-lectura'"
          class="mt-1.5 rounded border border-amber-200 bg-amber-50 px-2 py-1.5 text-[9.5px] font-bold leading-4 text-amber-800"
        >
          Este equipo no reporta {{ plan.criterion === "odometro" ? "odómetro" : "horómetro" }}.
          Editá el plan, anotá la última lectura y marcá “lectura anotada a mano”.
        </p>

        <button
          v-if="canManage"
          type="button"
          class="mt-1.5 h-6 w-full rounded border border-[#cfd8e6] bg-white text-[9.5px] font-black text-[#102372] hover:border-[#ff6600]"
          @click="$emit('open-order', plan)"
        >
          Abrir OT de este plan
        </button>
      </section>

      <!-- Órdenes del equipo: el historial en el mismo lugar. -->
      <section v-if="orders.length" class="border-t border-[#cbd5e1] px-3 py-2">
        <p class="mb-1.5 text-[9px] font-black uppercase tracking-[0.09em] text-slate-500">
          Órdenes del equipo ({{ orders.length }})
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
      </section>
    </div>

    <footer
      v-if="canManage"
      class="flex shrink-0 items-center gap-1.5 border-t border-[#d8dee8] bg-[#f8fafc] px-3 py-2"
    >
      <button
        type="button"
        class="h-7 flex-1 rounded border border-[#cfd8e6] bg-white text-[10px] font-black text-[#102372] hover:border-[#ff6600]"
        @click="$emit('new-plan', row)"
      >
        Nuevo plan
      </button>

      <button
        type="button"
        class="h-7 flex-1 rounded bg-[#ff6600] text-[10px] font-black text-white hover:bg-[#e65c00]"
        @click="$emit('open-order', null)"
      >
        Nueva OT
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
  row: {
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

defineEmits(["close", "edit", "open-order", "new-plan"])

const estado = computed(() => getPlanStatus(props.row.status))

const criterionLabel = (criterion) => {
  return CRITERIA.find((actual) => actual.id === criterion)?.label || criterion
}

const campos = (plan) => {
  const esFecha = plan.criterion === "fecha"

  return [
    {
      label: "Última",
      value: esFecha
        ? formatDate(plan.baseDate)
        : `${formatReading(plan.baseValue, plan.criterion)}${plan.baseManual ? " ✎" : ""}`,
    },
    {
      label: "Actual",
      value: esFecha ? "—" : formatReading(plan.currentReading, plan.criterion),
    },
    {
      label: "Próxima",
      value: esFecha ? formatDate(plan.nextAt) : formatReading(plan.nextAt, plan.criterion),
    },
    { label: "Aviso", value: formatReading(plan.warning, plan.criterion) },
  ]
}
</script>
