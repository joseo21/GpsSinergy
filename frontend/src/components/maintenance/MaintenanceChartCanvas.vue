<template>
  <!--
    Un canvas de chart.js y nada mas.
    La libreria se carga a pedido, como en Itinerarios: pesa mas que la
    pantalla y no todos entran a mirar graficos.
  -->
  <div class="relative w-full" :style="{ height: `${height}px` }">
    <canvas ref="lienzo"></canvas>

    <p
      v-if="error"
      class="absolute inset-0 grid place-items-center text-[10px] font-bold text-slate-400"
    >
      No se pudo dibujar el gráfico.
    </p>
  </div>
</template>

<script setup>
import { onBeforeUnmount, ref, watch } from "vue"

const props = defineProps({
  definition: { type: Object, required: true },
  height: { type: Number, default: 220 },
})

const lienzo = ref(null)
const error = ref(false)

let chart = null
let constructor = null
let constructorPromise = null

const getChartConstructor = () => {
  if (constructor) return Promise.resolve(constructor)

  if (!constructorPromise) {
    constructorPromise = import("chart.js/auto").then((modulo) => {
      constructor = modulo.default || modulo.Chart

      return constructor
    })
  }

  return constructorPromise
}

const dibujar = async () => {
  try {
    const Chart = await getChartConstructor()

    if (!lienzo.value) return

    chart?.destroy()
    chart = new Chart(lienzo.value, props.definition)
    error.value = false
  } catch (e) {
    error.value = true
    console.error("[mantenciones] no se pudo dibujar el gráfico:", e)
  }
}

watch(() => props.definition, dibujar, { immediate: true, deep: true, flush: "post" })

onBeforeUnmount(() => {
  chart?.destroy()
  chart = null
})

/* El PDF se lleva la misma imagen que se ve en pantalla. */
defineExpose({
  toImage: () => chart?.toBase64Image("image/png", 1) || "",
})
</script>
