<template>
  <!--
    Las tarjetas SON el filtro.
    Un jefe de flota que ve "3 vencidas" quiere los tres camiones, no el
    numero. Antes esto llevaba a otra solapa y habia que volver a
    filtrar; ahora el clic deja la lista de abajo en esos tres.
  -->
  <div class="grid shrink-0 gap-2 [grid-template-columns:repeat(auto-fit,minmax(180px,1fr))]">
    <button
      v-for="card in cards"
      :key="card.id"
      type="button"
      class="group flex items-start gap-2.5 rounded-lg border bg-white px-3 py-2.5 text-left transition"
      :class="[
        activeId === card.id
          ? 'border-[#ff6600] ring-1 ring-[#ff6600]'
          : 'border-[#d8dee8] hover:border-[#ff6600]',
      ]"
      :aria-pressed="activeId === card.id"
      @click="$emit('select', activeId === card.id ? null : card.id)"
    >
      <span
        class="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded"
        :class="TONOS[card.tone].icono"
      >
        <MaintenanceTabIcon :name="card.icon" class="h-4 w-4" />
      </span>

      <span class="min-w-0 flex-1">
        <span class="block text-[10px] font-black uppercase tracking-wide text-slate-500">
          {{ card.label }}
        </span>

        <span class="flex items-baseline gap-1.5">
          <span class="text-[26px] font-black leading-none" :class="TONOS[card.tone].numero">
            {{ card.value }}
          </span>
          <span class="text-[10px] font-bold text-slate-400">
            {{ card.value === 1 ? "vehículo" : "vehículos" }}
          </span>
        </span>

        <!-- La linea que hace que el numero sirva para decidir. -->
        <span class="mt-0.5 block truncate text-[10.5px] font-semibold text-slate-500">
          {{ card.support }}
        </span>
      </span>
    </button>
  </div>
</template>

<script setup>
import MaintenanceTabIcon from "./MaintenanceTabIcon.vue"

defineProps({
  cards: { type: Array, default: () => [] },
  activeId: { type: String, default: null },
})

defineEmits(["select"])

/*
 * Los mismos colores que valido el resto del modulo. El icono lleva el
 * color en un cuadrado tenue y el numero en pleno: dos superficies del
 * mismo tono se pelean, y el que tiene que ganar es el numero.
 */
const TONOS = {
  ok: { icono: "bg-emerald-50 text-emerald-600", numero: "text-emerald-700" },
  warning: { icono: "bg-amber-50 text-amber-600", numero: "text-amber-700" },
  critical: { icono: "bg-rose-50 text-rose-600", numero: "text-rose-700" },
  info: { icono: "bg-blue-50 text-blue-600", numero: "text-blue-700" },
  neutral: { icono: "bg-slate-100 text-slate-500", numero: "text-[#102372]" },
  muted: { icono: "bg-slate-100 text-slate-400", numero: "text-slate-500" },
}

/*
 * Cuatro tarjetas o seis, segun haya equipos en taller o sin lectura, y
 * en un telefono las que entren. Por eso el grid es auto-fit y no una
 * grilla de cuatro: las dos extra caian en una segunda fila medio vacia.
 */
</script>
