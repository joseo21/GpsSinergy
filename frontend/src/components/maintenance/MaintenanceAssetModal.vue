<template>
  <!--
    El detalle del vehiculo, a lo ancho.
    Antes era un riel de 320px al costado de la lista: con un solo plan
    ya iba apretado, y un camion con seis mantenciones quedaba en una
    tira de scroll infinito. Un equipo tiene planes, ordenes e historial;
    eso no entra en una columna, entra en una mesa.
  -->
  <Teleport to="body">
    <div
      class="fixed inset-0 z-[930] flex items-end justify-center bg-slate-950/55 p-2 sm:items-center sm:p-4"
      @click.self="$emit('close')"
    >
      <section
        class="flex max-h-[calc(100vh-16px)] w-full max-w-[1100px] flex-col overflow-hidden rounded-t-xl bg-white shadow-[0_24px_80px_rgba(15,23,42,0.34)] sm:max-h-[calc(100vh-32px)] sm:rounded-xl"
      >
        <!-- ===================================================== -->
        <!-- CABECERA: de que vehiculo estamos hablando            -->
        <!-- ===================================================== -->
        <header class="shrink-0 bg-[#102372] px-4 py-3">
          <div class="flex items-start justify-between gap-3">
            <div class="flex min-w-0 items-center gap-3">
              <AssetTypeIcon
                :asset-type="row.assetType"
                :map-icon="row.mapIcon"
                :status="row.status"
                size="lg"
              />

              <div class="min-w-0">
                <h2 class="truncate text-[17px] font-black leading-tight text-white">
                  {{ etiqueta.primary }}
                </h2>
                <p class="mt-0.5 truncate text-[10.5px] font-bold text-white/60">
                  {{ etiqueta.title }}
                  <span v-if="etiqueta.secondary">· {{ etiqueta.secondary }}</span>
                </p>
              </div>
            </div>

            <button
              type="button"
              class="shrink-0 rounded-lg px-2 py-1 text-[18px] font-black leading-none text-white/65 hover:bg-white/10 hover:text-white"
              @click="$emit('close')"
            >
              x
            </button>
          </div>
        </header>

        <!-- Los cinco datos que se miran antes de decidir nada -->
        <div
          class="grid shrink-0 grid-cols-2 gap-px border-b border-[#d8dee8] bg-[#d8dee8] sm:grid-cols-5"
        >
          <div v-for="dato in resumen" :key="dato.label" class="bg-white px-3 py-2">
            <p class="text-[9px] font-black uppercase tracking-[0.09em] text-slate-500">
              {{ dato.label }}
            </p>
            <p
              class="mt-0.5 truncate text-[13px] font-black"
              :class="dato.class || 'text-[#102372]'"
            >
              {{ dato.value }}
            </p>
          </div>
        </div>

        <div class="min-h-0 flex-1 overflow-auto bg-[#f6f8fb] p-4">
          <!-- ===================================================== -->
          <!-- MANTENCIONES                                          -->
          <!-- ===================================================== -->
          <section>
            <div class="mb-2 flex items-center justify-between gap-2">
              <h3 class="text-[11px] font-black uppercase tracking-[0.09em] text-slate-500">
                Mantenciones ({{ row.plans.length }})
              </h3>

              <button
                v-if="canManage"
                type="button"
                class="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[#cfd8e6] bg-white px-3 text-[10px] font-black text-[#102372] transition hover:border-[#ff6600] hover:text-[#ff6600]"
                @click="$emit('new-plan', row)"
              >
                <MaintenanceTabIcon name="plus" class="h-3.5 w-3.5" />
                Agregar
              </button>
            </div>

            <!-- Un equipo sin planes no es un error: es lo que hay que hacer. -->
            <div
              v-if="!row.plans.length"
              class="rounded-xl border border-dashed border-[#cfd8e6] bg-white px-4 py-8 text-center"
            >
              <p class="text-[12px] font-black text-slate-600">Sin mantenciones configuradas</p>
              <p
                class="mx-auto mt-1 max-w-[420px] text-[10.5px] font-semibold leading-5 text-slate-500"
              >
                Este equipo no tiene ningún plan. Cargá el primero — revisión técnica y permiso de
                circulación funcionan en cualquier equipo, aunque no reporte odómetro.
              </p>
            </div>

            <div v-else class="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
              <article
                v-for="plan in plans"
                :key="plan.id"
                class="flex flex-col overflow-hidden rounded-xl border border-[#dfe5ee] bg-white"
              >
                <div
                  class="flex items-start justify-between gap-2 border-b border-[#eef2f7] px-3 py-2.5"
                >
                  <div class="min-w-0">
                    <p class="truncate text-[12.5px] font-black text-[#102372]">{{ plan.name }}</p>
                    <p class="mt-0.5 text-[9.5px] font-semibold text-slate-400">
                      {{ criterionLabel(plan.criterion) }} · cada
                      {{ formatReading(plan.interval, plan.criterion) }}
                    </p>
                  </div>

                  <span
                    class="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-black"
                    :class="PILDORAS[plan.status] || PILDORAS['sin-configurar']"
                  >
                    <span
                      class="h-1.5 w-1.5 rounded-full"
                      :class="getPlanStatus(plan.status).dotClass"
                    ></span>
                    {{ getPlanStatus(plan.status).label }}
                  </span>
                </div>

                <div class="flex-1 px-3 py-2.5">
                  <p class="text-[12px] font-black" :class="getPlanStatus(plan.status).textClass">
                    {{ formatRemaining(plan.remaining, plan.criterion) }}
                  </p>

                  <!--
                    La cuenta salio de una lectura anotada a mano, no del
                    equipo. Sirve igual, pero no avanza sola: sin decirlo,
                    el numero parece medido y envejece sin que nadie lo
                    note.
                  -->
                  <p
                    v-if="plan.readingSource === 'declarada'"
                    class="mt-1 text-[9.5px] font-bold leading-4 text-slate-500"
                  >
                    Calculado sobre la lectura anotada a mano ({{
                      formatReading(plan.effectiveReading, plan.criterion)
                    }}): el equipo no reporta, así que no avanza solo.
                  </p>

                  <dl class="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[10px]">
                    <div
                      v-for="campo in campos(plan)"
                      :key="campo.label"
                      class="flex justify-between gap-2 border-b border-[#f3f5f9] pb-0.5"
                    >
                      <dt class="font-semibold text-slate-500">{{ campo.label }}</dt>
                      <dd class="font-black text-[#102372]">{{ campo.value }}</dd>
                    </div>
                  </dl>

                  <!--
                    Un plan sin lectura no es un detalle de estilo: es la
                    razon por la que no se puede evaluar, y hay que decir
                    como se arregla.
                  -->
                  <p
                    v-if="plan.status === 'sin-lectura'"
                    class="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 text-[9.5px] font-bold leading-4 text-amber-800"
                  >
                    Este equipo no reporta
                    {{ plan.criterion === "odometro" ? "odómetro" : "horómetro" }}. Editá el plan,
                    anotá la última lectura y marcá “lectura anotada a mano”.
                  </p>
                </div>

                <div
                  v-if="canManage"
                  class="flex shrink-0 gap-1.5 border-t border-[#eef2f7] px-3 py-2"
                >
                  <button
                    type="button"
                    class="h-7 flex-1 rounded-lg border border-[#cfd8e6] bg-white text-[10px] font-black text-[#102372] transition hover:border-[#ff6600] hover:text-[#ff6600]"
                    @click="$emit('edit', plan)"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    class="h-7 flex-1 rounded-lg border border-[#cfd8e6] bg-white text-[10px] font-black text-[#102372] transition hover:border-[#ff6600] hover:text-[#ff6600]"
                    @click="$emit('open-order', plan)"
                  >
                    Abrir OT
                  </button>
                </div>
              </article>
            </div>
          </section>

          <!-- ===================================================== -->
          <!-- ORDENES: las abiertas y despues el historial          -->
          <!-- ===================================================== -->
          <section class="mt-4">
            <div class="mb-2 flex items-center justify-between gap-2">
              <h3 class="text-[11px] font-black uppercase tracking-[0.09em] text-slate-500">
                Órdenes de trabajo ({{ orders.length }})
              </h3>

              <button
                v-if="canManage"
                type="button"
                class="h-7 rounded-lg bg-[#ff6600] px-3 text-[10px] font-black text-white transition hover:bg-[#e65c00]"
                @click="$emit('open-order', null)"
              >
                Nueva OT
              </button>
            </div>

            <p
              v-if="!orders.length"
              class="rounded-xl border border-dashed border-[#cfd8e6] bg-white px-4 py-6 text-center text-[10.5px] font-semibold text-slate-500"
            >
              Este equipo todavía no tiene órdenes de trabajo.
            </p>

            <div v-else class="overflow-hidden rounded-xl border border-[#dfe5ee] bg-white">
              <template v-for="grupo in grupos" :key="grupo.label">
                <p
                  v-if="grupo.orders.length"
                  class="border-b border-[#eef2f7] bg-[#f8fafc] px-3 py-1.5 text-[9.5px] font-black uppercase tracking-[0.09em] text-slate-500"
                >
                  {{ grupo.label }} ({{ grupo.orders.length }})
                </p>

                <article
                  v-for="orden in grupo.orders"
                  :key="orden.id"
                  class="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[#f3f5f9] px-3 py-2 last:border-b-0"
                >
                  <span class="w-[86px] shrink-0 text-[11px] font-black text-[#102372]">
                    OT-{{ orden.number }}
                  </span>

                  <span class="min-w-[160px] flex-1 truncate text-[11px] font-bold text-slate-700">
                    {{ orden.title }}
                  </span>

                  <span class="w-[110px] shrink-0 text-[10px] font-semibold text-slate-500">
                    {{ formatDate(orden.closedAt || orden.scheduledFor) }}
                  </span>

                  <span class="w-[90px] shrink-0 text-right text-[11px] font-black text-[#102372]">
                    {{ orden.total > 0 ? formatCurrency(orden.total) : "—" }}
                  </span>

                  <span
                    class="w-[92px] shrink-0 rounded-full px-2 py-1 text-center text-[9.5px] font-black"
                    :class="getOrderStatus(orden.status).class"
                  >
                    {{ getOrderStatus(orden.status).label }}
                  </span>
                </article>
              </template>
            </div>
          </section>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import { computed } from "vue"

import MaintenanceTabIcon from "./MaintenanceTabIcon.vue"
import AssetTypeIcon from "../ui/AssetTypeIcon.vue"
import {
  CRITERIA,
  OPEN_ORDER_STATUSES,
  formatAssetLabel,
  formatCurrency,
  formatDate,
  formatEngineHours,
  formatOdometer,
  formatReading,
  formatRemaining,
  getOrderStatus,
  getPlanStatus,
  sortPlansByUrgency,
} from "../../utils/maintenance/formatoMantencionesActual.js"

const props = defineProps({
  row: { type: Object, required: true },
  orders: { type: Array, default: () => [] },
  canManage: { type: Boolean, default: false },
})

defineEmits(["close", "edit", "open-order", "new-plan"])

const PILDORAS = {
  "al-dia": "bg-emerald-50 text-emerald-700",
  proxima: "bg-amber-50 text-amber-700",
  vencida: "bg-rose-50 text-rose-700",
  "en-taller": "bg-blue-50 text-blue-700",
  "sin-lectura": "bg-slate-100 text-slate-600",
  "sin-configurar": "bg-slate-100 text-slate-500",
}

const ESTADO_EQUIPO = {
  moving: "En ruta",
  idle: "Motor encendido",
  stopped: "Detenido",
  offline: "Sin señal",
}

const etiqueta = computed(() => formatAssetLabel(props.row))

/* Lo urgente primero, igual que en la lista. */
const plans = computed(() => sortPlansByUrgency(props.row.plans || []))

const abiertas = computed(() => {
  return props.orders.filter((orden) => OPEN_ORDER_STATUSES.includes(orden.status))
})

const grupos = computed(() => [
  { label: "Abiertas", orders: abiertas.value },
  {
    label: "Historial",
    orders: props.orders
      .filter((orden) => !OPEN_ORDER_STATUSES.includes(orden.status))
      .sort((primera, segunda) => {
        return String(segunda.closedAt || "").localeCompare(String(primera.closedAt || ""))
      }),
  },
])

const resumen = computed(() => {
  const estado = getPlanStatus(props.row.status)
  const lectura = [formatOdometer(props.row.odometerKm), formatEngineHours(props.row.engineHours)]
    .filter(Boolean)
    .join(" · ")

  const gastado = props.orders
    .filter((orden) => orden.status === "finalizada")
    .reduce((total, orden) => total + (Number(orden.total) || 0), 0)

  return [
    { label: "Estado", value: estado.label, class: estado.textClass },
    {
      label: "Ahora",
      value: props.row.onRoute
        ? `En ruta · ${props.row.speed} km/h`
        : ESTADO_EQUIPO[props.row.state] || "Sin reporte",
      class: props.row.onRoute ? "text-emerald-700" : "text-slate-500",
    },
    { label: "Lectura del equipo", value: lectura || "Sin lectura" },
    { label: "Planes", value: String(props.row.plans.length) },
    { label: "Gastado en OT cerradas", value: formatCurrency(gastado) },
  ]
})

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
