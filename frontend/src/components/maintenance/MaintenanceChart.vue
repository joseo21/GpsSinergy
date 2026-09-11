<template>
  <figure class="flex h-full min-h-0 flex-col rounded border border-[#d8dee8] bg-white">
    <figcaption class="shrink-0 border-b border-[#eef2f7] px-3 py-2">
      <p class="text-[10px] font-black uppercase tracking-[0.09em] text-slate-500">{{ title }}</p>
      <p v-if="subtitle" class="mt-0.5 text-[10px] font-semibold text-slate-400">{{ subtitle }}</p>
    </figcaption>

    <div class="min-h-0 flex-1 px-3 py-2.5">
      <!--
        El alto incluye la banda de las etiquetas del eje. Fijarlo solo
        para el area de trazado deja las etiquetas fuera y aparece un
        scroll vertical diminuto dentro de la tarjeta.
      -->
      <div v-show="hasData" class="relative h-full w-full">
        <canvas ref="canvas"></canvas>
      </div>

      <p
        v-if="!hasData"
        class="flex h-full items-center justify-center text-center text-[10.5px] font-semibold leading-4 text-slate-400"
      >
        {{ emptyLabel }}
      </p>
    </div>

    <!--
      La leyenda con los valores al lado del color: la identidad nunca
      queda solo en el color, y de paso es la vista de tabla que exige
      la accesibilidad.
    -->
    <ul
      v-if="hasData && legend.length"
      class="flex shrink-0 flex-wrap gap-x-3 gap-y-1 border-t border-[#eef2f7] px-3 py-2"
    >
      <li v-for="item in legend" :key="item.label" class="flex items-center gap-1.5">
        <span class="h-2 w-2 shrink-0 rounded-sm" :style="{ backgroundColor: item.color }" />
        <span class="text-[10px] font-bold text-slate-600">{{ item.label }}</span>
        <span class="text-[10px] font-black tabular-nums text-[#102372]">{{ item.value }}</span>
      </li>
    </ul>
  </figure>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue"

const props = defineProps({
  title: {
    type: String,
    required: true,
  },
  subtitle: {
    type: String,
    default: "",
  },
  /** Configuracion de Chart.js ya armada por quien sabe que datos tiene. */
  config: {
    type: Object,
    default: null,
  },
  legend: {
    type: Array,
    default: () => [],
  },
  hasData: {
    type: Boolean,
    default: false,
  },
  emptyLabel: {
    type: String,
    default: "Sin datos todavía.",
  },
})

const canvas = ref(null)
const chart = shallowRef(null)

let constructorPromise = null

/* Chart.js pesa: se carga cuando hace falta, igual que en Itinerarios. */
const cargarChart = () => {
  if (!constructorPromise) {
    constructorPromise = import("chart.js/auto").then((modulo) => modulo.default || modulo.Chart)
  }

  return constructorPromise
}

const destruir = () => {
  if (chart.value) {
    chart.value.destroy()
    chart.value = null
  }
}

const dibujar = async () => {
  if (!props.hasData || !props.config) {
    destruir()

    return
  }

  const Chart = await cargarChart()

  if (!canvas.value) return

  destruir()
  chart.value = new Chart(canvas.value, props.config)
}

watch(() => [props.config, props.hasData], dibujar, { immediate: true, deep: true, flush: "post" })

onBeforeUnmount(destruir)

defineExpose({ chart: computed(() => chart.value) })
</script>
