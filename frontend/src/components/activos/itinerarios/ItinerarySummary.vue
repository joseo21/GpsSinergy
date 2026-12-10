<template>
  <!--
    Cuatro columnas en un panel de 320 px daban "DI...", "M...", "4...".
    El corte lo decide el ancho del PANEL, no el de la pantalla: antes
    esto decia `lg:grid-cols-4` y en un monitor grande se quedaba en
    cuatro por angosto que estuviera el panel.
  -->
  <section
    class="grid grid-cols-2 gap-2 @max-[360px]/panel:grid-cols-1 @lg/panel:grid-cols-4"
    :aria-busy="cargando ? 'true' : 'false'"
    :data-prueba="cargando ? 'kpi-cargando' : 'kpi-listos'"
  >
    <article
      v-for="item in summaryItems"
      :key="item.label"
      class="rounded-xl border border-[#d8dee8] bg-white p-3 shadow-sm"
    >
      <div class="flex items-center justify-between gap-2">
        <p class="truncate text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">
          {{ item.label }}
        </p>

        <span class="h-2.5 w-2.5 rounded-full" :class="item.dot"></span>
      </div>

      <p
        class="mt-2 truncate text-[20px] font-black leading-none @max-md/panel:text-[16px]"
        :class="item.valueClass"
      >
        {{ cargando ? "…" : item.value }}
      </p>

      <p class="mt-1 truncate text-[10px] font-semibold text-slate-500">
        {{ cargando ? "calculando el período" : item.footer }}
      </p>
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
