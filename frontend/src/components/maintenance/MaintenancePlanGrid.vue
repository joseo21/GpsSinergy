<template>
  <!--
    Registro de la flota: una fila por EQUIPO, tenga planes o no.
    Listar solo planes dejaba la pantalla en blanco hasta que alguien
    cargara el primero. Un camion sin ningun plan es informacion -- la
    mas importante del tablero, probablemente -- y tiene que verse.

    Grilla, no tabla de pagina web: filas bajas, encabezado pegado
    arriba, cifras tabulares y numeros a la derecha para poder comparar
    columnas de un vistazo.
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
            v-for="fila in rows"
            :key="fila.assetId"
            class="cursor-pointer border-b border-[#eef2f7] transition"
            :class="
              String(fila.assetId) === String(selectedId)
                ? 'bg-[#fff7ed] shadow-[inset_3px_0_0_#ff6600]'
                : 'hover:bg-[#f8fafc]'
            "
            @click="$emit('select', fila)"
          >
            <td class="px-2.5 py-1.5">
              <p class="truncate font-bold text-[#102372]">{{ fila.assetName }}</p>
              <p v-if="fila.assetPatente" class="text-[9.5px] font-bold uppercase text-slate-400">
                {{ fila.assetPatente }}
              </p>
            </td>

            <td class="px-2.5 py-1.5 text-right font-semibold tabular-nums text-slate-600">
              {{ fila.planCount || "—" }}
            </td>

            <!-- La proxima que toca: el plan mas urgente del equipo. -->
            <td class="px-2.5 py-1.5">
              <template v-if="fila.nextPlan">
                <p class="truncate font-semibold text-slate-700">{{ fila.nextPlan.name }}</p>
                <p class="text-[9.5px] font-semibold text-slate-400">
                  {{ criterionLabel(fila.nextPlan.criterion) }}
                </p>
              </template>

              <span v-else class="font-semibold text-slate-300">Sin plan configurado</span>
            </td>

            <td
              class="px-2.5 py-1.5 text-right font-semibold tabular-nums"
              :class="lectura(fila) === '-' ? 'text-slate-300' : 'text-slate-600'"
            >
              {{ lectura(fila) }}
            </td>

            <td class="px-2.5 py-1.5 text-right">
              <p
                class="font-black tabular-nums"
                :class="restanteNegativo(fila) ? 'text-rose-700' : 'text-slate-700'"
              >
                {{ restante(fila) }}
              </p>
            </td>

            <td class="px-2.5 py-1.5">
              <span
                class="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9.5px] font-black"
                :class="statusChipClass(fila.status)"
              >
                <span
                  class="h-1.5 w-1.5 rounded-full"
                  :class="getPlanStatus(fila.status).dotClass"
                />
                {{ getPlanStatus(fila.status).label }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>

      <p v-if="!rows.length" class="px-4 py-10 text-center text-[11.5px] font-bold text-slate-500">
        {{ emptyLabel }}
      </p>
    </div>

    <!-- Pie con el conteo: en un ERP siempre se sabe cuantas filas hay. -->
    <footer
      class="flex shrink-0 items-center justify-between border-t border-[#d8dee8] bg-[#f8fafc] px-2.5 py-1.5 text-[9.5px] font-bold text-slate-500"
    >
      <span>{{ rows.length }} de {{ totalCount }} activos · {{ planCount }} planes</span>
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
  rows: {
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
  planCount: {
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
    default: "Sin activos.",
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

const lectura = (fila) => {
  if (!fila.nextPlan) return "-"
  if (fila.nextPlan.criterion === "fecha") return "-"

  return formatReading(fila.nextPlan.currentReading, fila.nextPlan.criterion)
}

const restanteNegativo = (fila) => {
  const valor = fila.nextPlan?.remaining

  return valor !== null && valor !== undefined && Number(valor) < 0
}

/*
 * En la grilla el restante va como numero con signo y la frase completa
 * queda en el detalle: una columna de numeros alineados se audita, una
 * de frases se lee de a una.
 */
const restante = (fila) => {
  const plan = fila.nextPlan

  if (!plan || plan.remaining === null || plan.remaining === undefined) return "-"

  return new Intl.NumberFormat("es-CL", {
    maximumFractionDigits: plan.criterion === "horometro" ? 1 : 0,
    signDisplay: "always",
  }).format(Number(plan.remaining))
}
</script>
