<template>
  <!--
    Grilla, no tabla de pagina web.
    Filas bajas, encabezado pegado arriba, numeros a la derecha y con
    cifras tabulares para que las columnas se puedan comparar de un
    vistazo. Es la diferencia entre leer una lista y auditarla.
  -->
  <div
    class="flex h-full min-h-0 flex-col overflow-hidden rounded border border-[#d8dee8] bg-white"
  >
    <div class="min-h-0 flex-1 overflow-auto">
      <table class="min-w-full border-collapse text-left text-[11.5px]">
        <thead class="sticky top-0 z-10 bg-[#f1f5f9] text-[9px] uppercase tracking-[0.07em]">
          <tr class="border-b border-[#cbd5e1]">
            <th
              v-for="columna in columns"
              :key="columna.id"
              class="whitespace-nowrap px-2.5 py-1.5 font-black text-slate-600"
              :class="[columna.align === 'right' ? 'text-right' : '', columna.width]"
            >
              <button
                v-if="columna.sortable !== false"
                type="button"
                class="inline-flex items-center gap-1 hover:text-[#102372]"
                @click="$emit('sort', columna.id)"
              >
                {{ columna.label }}
                <span
                  class="text-[8px]"
                  :class="sortKey === columna.id ? 'text-[#ff6600]' : 'text-slate-300'"
                >
                  {{ sortKey === columna.id && sortDir === "asc" ? "▲" : "▼" }}
                </span>
              </button>

              <span v-else>{{ columna.label }}</span>
            </th>
          </tr>
        </thead>

        <tbody>
          <tr
            v-for="plan in plans"
            :key="plan.id"
            class="cursor-pointer border-b border-[#eef2f7] transition"
            :class="
              String(plan.id) === String(selectedId)
                ? 'bg-[#fff7ed] shadow-[inset_3px_0_0_#ff6600]'
                : 'hover:bg-[#f8fafc]'
            "
            @click="$emit('select', plan)"
          >
            <td class="px-2.5 py-1.5">
              <p class="truncate font-bold text-[#102372]">{{ plan.assetName }}</p>
              <p v-if="plan.assetPatente" class="text-[9.5px] font-bold uppercase text-slate-400">
                {{ plan.assetPatente }}
              </p>
            </td>

            <td class="px-2.5 py-1.5 font-semibold text-slate-700">
              <p class="truncate">{{ plan.name }}</p>
              <p class="text-[9.5px] font-semibold text-slate-400">
                {{ criterionLabel(plan.criterion) }}
              </p>
            </td>

            <td class="px-2.5 py-1.5 text-right font-semibold tabular-nums text-slate-600">
              {{ formatReading(plan.interval, plan.criterion) }}
            </td>

            <td
              class="px-2.5 py-1.5 text-right font-semibold tabular-nums"
              :class="plan.currentReading === null ? 'text-slate-300' : 'text-slate-600'"
            >
              {{ formatReading(plan.currentReading, plan.criterion) }}
            </td>

            <td
              class="px-2.5 py-1.5 text-right font-bold tabular-nums"
              :class="plan.nextAt === null ? 'text-slate-300' : 'text-slate-700'"
            >
              {{ nextLabel(plan) }}
            </td>

            <td class="px-2.5 py-1.5 text-right">
              <p
                class="font-black tabular-nums"
                :class="
                  plan.remaining !== null && plan.remaining < 0 ? 'text-rose-700' : 'text-slate-700'
                "
              >
                {{ remainingNumber(plan) }}
              </p>
            </td>

            <td class="px-2.5 py-1.5">
              <span
                class="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9.5px] font-black"
                :class="statusChipClass(plan.status)"
              >
                <span
                  class="h-1.5 w-1.5 rounded-full"
                  :class="getPlanStatus(plan.status).dotClass"
                />
                {{ getPlanStatus(plan.status).label }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>

      <p v-if="!plans.length" class="px-4 py-10 text-center text-[11.5px] font-bold text-slate-500">
        {{ emptyLabel }}
      </p>
    </div>

    <!-- Pie con el conteo: en un ERP siempre se sabe cuantas filas hay. -->
    <footer
      class="flex shrink-0 items-center justify-between border-t border-[#d8dee8] bg-[#f8fafc] px-2.5 py-1.5 text-[9.5px] font-bold text-slate-500"
    >
      <span>{{ plans.length }} de {{ totalCount }} planes</span>
      <span v-if="selectedId">1 seleccionado</span>
    </footer>
  </div>
</template>

<script setup>
import {
  CRITERIA,
  formatReading,
  getPlanStatus,
} from "../../utils/maintenance/maintenanceFormatUtils.js"

defineProps({
  plans: {
    type: Array,
    default: () => [],
  },
  columns: {
    type: Array,
    default: () => [],
  },
  totalCount: {
    type: Number,
    default: 0,
  },
  selectedId: {
    type: [String, Number],
    default: null,
  },
  sortKey: {
    type: String,
    default: "",
  },
  sortDir: {
    type: String,
    default: "asc",
  },
  emptyLabel: {
    type: String,
    default: "Sin planes.",
  },
})

defineEmits(["select", "sort"])

const CHIPS = {
  "al-dia": "bg-emerald-50 text-emerald-700",
  proxima: "bg-amber-50 text-amber-700",
  vencida: "bg-rose-50 text-rose-700",
  "en-taller": "bg-blue-50 text-blue-700",
  "sin-lectura": "bg-slate-100 text-slate-600",
}

const statusChipClass = (status) => CHIPS[status] || "bg-slate-100 text-slate-500"

const criterionLabel = (criterion) => {
  return CRITERIA.find((actual) => actual.id === criterion)?.label || criterion
}

const nf = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 })

const nextLabel = (plan) => {
  if (plan.nextAt === null || plan.nextAt === undefined) return "-"
  if (plan.criterion === "fecha") return new Date(plan.nextAt).toLocaleDateString("es-CL")

  return nf.format(Number(plan.nextAt))
}

/*
 * En la grilla el restante va como numero con signo y la palabra queda
 * para el detalle: una columna de numeros alineados se compara de un
 * vistazo, una de frases no.
 */
const remainingNumber = (plan) => {
  if (plan.remaining === null || plan.remaining === undefined) return "-"

  const valor = Number(plan.remaining)
  const decimales = plan.criterion === "horometro" ? 1 : 0
  const texto = new Intl.NumberFormat("es-CL", {
    maximumFractionDigits: decimales,
    signDisplay: "always",
  }).format(valor)

  return texto
}
</script>
