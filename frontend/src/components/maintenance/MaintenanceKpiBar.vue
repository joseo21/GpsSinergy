<template>
  <!--
    Franja de indicadores, no tarjetas.
    Cinco tarjetas grandes gastan un tercio de la pantalla en cinco
    numeros. Un ERP pone los numeros en una linea y deja el alto para los
    datos, que es lo que la persona vino a mirar.
  -->
  <div
    class="flex shrink-0 flex-wrap items-stretch divide-x divide-[#e2e8f0] overflow-hidden rounded border border-[#d8dee8] bg-white"
  >
    <button
      v-for="metrica in metrics"
      :key="metrica.id"
      type="button"
      class="group min-w-[104px] flex-1 px-3 py-2 text-left transition"
      :class="
        activeId === metrica.id
          ? 'bg-[#fff7ed] ring-1 ring-inset ring-[#ff6600]'
          : 'hover:bg-[#f8fafc]'
      "
      @click="$emit('select', activeId === metrica.id ? null : metrica.id)"
    >
      <div class="flex items-center gap-1.5">
        <span v-if="metrica.dotClass" class="h-1.5 w-1.5 rounded-full" :class="metrica.dotClass" />
        <span class="truncate text-[9px] font-black uppercase tracking-[0.09em] text-slate-500">
          {{ metrica.label }}
        </span>
      </div>

      <p
        class="mt-0.5 text-[19px] font-black leading-none tabular-nums"
        :class="metrica.value ? 'text-[#102372]' : 'text-slate-300'"
      >
        {{ metrica.display ?? metrica.value }}
      </p>
    </button>
  </div>
</template>

<script setup>
defineProps({
  metrics: {
    type: Array,
    default: () => [],
  },
  /** El indicador que esta filtrando la grilla, para marcarlo. */
  activeId: {
    type: String,
    default: null,
  },
})

defineEmits(["select"])
</script>
