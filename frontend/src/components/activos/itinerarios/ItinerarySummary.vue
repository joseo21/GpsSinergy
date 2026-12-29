<template>
  <!--
    UNA FRANJA DELGADA (29-12-2026, pedido de José): Distancia, Movimiento,
    Detenido y Velocidad máxima con el valor y la etiqueta en UNA línea; el
    texto de ayuda va en el globo. Si el panel es angosto la franja se
    desplaza de costado en vez de partir en filas.
  -->
  <section
    class="flex min-w-0 items-stretch gap-1.5 overflow-x-auto rounded-xl border border-[#d8dee8] bg-white px-1.5 py-1 shadow-sm [scrollbar-width:thin]"
    :aria-busy="cargando ? 'true' : 'false'"
    :data-prueba="cargando ? 'kpi-cargando' : 'kpi-listos'"
  >
    <article
      v-for="item in summaryItems"
      :key="item.label"
      class="flex min-w-max flex-1 items-center gap-1.5 rounded-lg px-2 py-1"
      :title="cargando ? 'calculando el período' : `${item.label}: ${item.footer}`"
      data-prueba="kpi-itinerario"
      :data-rotulo="item.label"
      :data-valor="cargando ? '' : item.value"
    >
      <span class="h-2 w-2 shrink-0 rounded-full" :class="item.dot"></span>
      <span class="whitespace-nowrap text-[13px] font-black leading-none" :class="item.valueClass">
        {{ cargando ? "…" : item.value }}
      </span>
      <span class="whitespace-nowrap text-[9px] font-black uppercase tracking-[0.06em] text-slate-500">
        {{ item.label }}
      </span>
    </article>
  </section>
</template>

<script setup>
import { computed } from "vue"
import { getMaxSpeedFooter } from "../../../utils/reports/execution/assetReportRenderModelUtils.js"

const props = defineProps({
  summary: {
    type: Object,
    default: null,
  },
  /*
   * Mientras se busca el periodo nuevo (10-12-2026): «…» y «calculando el
   * período», nunca los numeros del anterior como si fueran los nuevos.
   */
  cargando: {
    type: Boolean,
    default: false,
  },
})

const summaryItems = computed(() => {
  const summary = props.summary || {}

  return [
    {
      label: "Distancia",
      value: summary.distanceLabel || "0 km",
      footer: "recorrido calculado",
      dot: "bg-[#102372]",
      valueClass: "text-[#102372]",
    },
    {
      label: "Movimiento",
      value: summary.movingLabel || "0 min",
      footer: "tiempo operativo",
      dot: "bg-emerald-500",
      valueClass: "text-emerald-600",
    },
    {
      label: "Detenido",
      value: summary.stoppedLabel || "0 min",
      footer: summary.viajesDisponibles === false ? "sin datos del servidor" : `${summary.stopsCount || 0} detenciones`,
      dot: "bg-[#FF6600]",
      valueClass: "text-[#FF6600]",
    },
    {
      // La maxima y no el promedio: el promedio de un dia entero no le dice
      // nada a nadie, y la maxima es el numero por el que preguntan los
      // clientes. El pie trae cuando y donde, porque un dato llamativo sin
      // eso no se puede verificar.
      label: "Velocidad máxima",
      value: summary.maxSpeed?.label || "0 km/h",
      footer: getMaxSpeedFooter(summary.maxSpeed),
      dot: "bg-sky-500",
      valueClass: "text-sky-600",
    },
  ]
})
</script>
