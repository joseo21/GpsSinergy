<template>
  <!--
    "Estos numeros de que son."
    Con un filtro puesto, "2 al dia" ya no quiere decir lo mismo que hace
    un segundo. Sin esta linea, dos personas leen la misma pantalla
    distinto y una de las dos toma una decision equivocada.
  -->
  <div
    v-if="summary"
    class="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-[#c7d7f0] bg-[#f1f6fe] px-3 py-2"
  >
    <p class="text-[11px] font-bold text-[#102372]">{{ summary.title }}</p>

    <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span
        v-for="parte in summary.counts"
        :key="parte.id"
        class="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-slate-600"
      >
        <span class="h-1.5 w-1.5 rounded-full" :class="getPlanStatus(parte.id).dotClass"></span>
        {{ parte.value }} {{ parte.label.toLowerCase() }}
        <span class="font-semibold text-slate-400">({{ parte.share }}%)</span>
      </span>
    </div>

    <p v-if="summary.note" class="w-full text-[10.5px] font-semibold text-slate-500">
      {{ summary.note }}
    </p>
  </div>
</template>

<script setup>
import { getPlanStatus } from "../../utils/maintenance/formatoMantencionesActual.js"

defineProps({
  summary: { type: Object, default: null },
})
</script>
