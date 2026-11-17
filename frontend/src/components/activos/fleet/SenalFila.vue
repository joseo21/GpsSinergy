<!--
  UNA FILA DEL SELECTOR DE SEÑALES.

  Vive aparte desde el 28-10-2026, cuando el selector de una regla pasó a
  ser tarjetas más una ventana: la fila la dibujan DOS vistas --el panel
  «Variables disponibles» del editor de scripts y la ventana del selector
  de reglas-- y copiarla las separaría. Lo que se perdería al separarse es
  lo que costó medir:

    - las señales que los informes NO creen se MUESTRAN, en gris y con el
      motivo que escriben sus funciones (`temperatura._valida`,
      `eventos_combustible.niveles_utiles`). Esconderlas haría creer que
      el equipo no manda el dato; ofrecerlas haría escribir una condición
      contra un cero que no es una medición;
    - una de TEXTO no se puede vigilar y se dice por qué;
    - en cuántos equipos NO sirve va al lado, sin bloquear: la validez es
      del vehículo y el catálogo habla de la flota.

  LAS DOS MITADES DE LA DERECHA no son cosméticas: con catálogo lo que
  importa es EN CUÁNTOS EQUIPOS llega --el número que decide si sirve
  para una regla de flota-- y el valor del vehículo va debajo, como
  ejemplo. Sin catálogo --una fórmula se escribe contra UN equipo-- lo que
  importa es el último valor y hace cuánto llegó.
-->
<template>
  <!-- SE PUEDE ELEGIR -->
  <button
    v-if="elegible"
    type="button"
    data-prueba="senal-elegible"
    :data-senal="senal.nombre"
    class="flex w-full cursor-pointer items-center gap-2.5 border-0 border-b border-[#f1f5f9] bg-transparent px-3 py-1.5 text-left transition hover:bg-[#f8fafc]"
    :title="esRegla
      ? `Usar ${senal.etiqueta || senal.nombre} como condición`
      : `Insertar var[&quot;${senal.nombre}&quot;] en el editor`"
    @click="$emit('elegir', senal)"
  >
    <span class="min-w-0 flex-1">
      <span class="block truncate text-[11px] font-extrabold text-[#172033]">
        {{ senal.etiqueta || senal.nombre }}
      </span>
      <span class="block truncate font-mono text-[10px] font-bold text-slate-500">
        {{ esRegla ? senal.nombre : `var["${senal.nombre}"]` }}
        <span v-if="esRegla && senal.unidad" class="font-sans">· {{ senal.unidad }}</span>
        <span
          v-if="chip"
          data-prueba="clase-senal"
          class="ml-1 rounded border border-[#c7d2fe] bg-[#eef2ff] px-1 py-px font-sans text-[9px] font-black uppercase tracking-[0.04em] text-[#102372]"
        >{{ chip }}</span>
      </span>
      <span
        v-if="porCatalogo && senal.descartados"
        class="mt-px block text-[10px] font-semibold leading-[14px] text-[#9a4b00]"
      >
        en {{ senal.descartados }}
        {{ senal.descartados === 1 ? "equipo" : "equipos" }} no sirve{{
          senal.motivo ? `: ${senal.motivo}` : ""
        }}
      </span>
    </span>

    <span v-if="porCatalogo" class="shrink-0 text-right">
      <span class="block text-[11px] font-black tabular-nums text-[#102372]">
        {{ cuantos || "—" }}
      </span>
      <span class="block text-[10px] font-semibold text-slate-500">
        {{ senal.calculada ? "equipos alcanzados" : "equipos la mandan" }}
      </span>
      <span
        v-if="ejemplo"
        data-prueba="valor-de-ejemplo"
        class="mt-0.5 block text-[10px] font-bold text-slate-600"
      >
        ej.: {{ valorDelEjemplo }}
      </span>
    </span>

    <span v-else class="shrink-0 text-right">
      <span class="block text-[12px] font-black tabular-nums text-[#102372]">
        {{ valorPropio }}
      </span>
      <span class="block text-[10px] font-semibold text-slate-500">
        {{ hace(senal.segundos) }}
      </span>
    </span>
  </button>

  <!--
    NO SE PUEDE ELEGIR: se muestra igual, con el motivo. El dato LLEGA, y
    lo que hay que entender es por qué no se puede usar -- y que eso se
    arregla en el vehículo o en el diccionario, no acá.
  -->
  <div
    v-else
    data-prueba="senal-no-elegible"
    :data-senal="senal.nombre"
    class="flex items-start gap-2.5 border-b border-[#f1f5f9] bg-[#fbfcfe] px-3 py-2"
  >
    <svg viewBox="0 0 24 24" class="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" /><path d="m7 7 10 10" />
    </svg>
    <div class="min-w-0 flex-1">
      <p class="m-0 text-[11px] font-extrabold text-slate-600">
        {{ senal.etiqueta || senal.nombre }}
      </p>
      <p class="m-0 mt-px font-mono text-[10px] font-bold text-slate-500">
        {{ esRegla ? senal.nombre : `var["${senal.nombre}"]` }}
        <span v-if="!porCatalogo">= {{ valorPropio }}</span>
        <span
          v-if="chip"
          data-prueba="clase-senal"
          class="ml-1 rounded border border-[#d8dee8] bg-[#eef2f7] px-1 py-px font-sans text-[9px] font-black uppercase tracking-[0.04em] text-slate-600"
        >{{ chip }}</span>
      </p>
      <p class="m-0 mt-1 text-[10px] font-semibold leading-[15px] text-slate-600">
        {{ motivo }}
      </p>
    </div>
    <span
      class="shrink-0 rounded-md border border-[#d8dee8] bg-[#eef2f7] px-1.5 py-0.5 text-[9px] font-black uppercase tracking-[0.04em] text-slate-600"
    >
      {{ esRegla ? "No se puede vigilar" : "No se inserta" }}
    </span>
  </div>
</template>

<script setup>
import { computed } from "vue"

import {
  chipDeClase,
  comoValor,
  cuantosEquipos,
  motivoDeLaFila,
  puedeElegirse,
} from "../../../utils/alertas/senalesSelector.js"

const props = defineProps({
  senal: { type: Object, required: true },
  /** `regla` elige la señal; `script` inserta `var["..."]` en el cursor. */
  modo: { type: String, default: "script" },
  /** Si la lista sale del catálogo de la flota y no de un vehículo. */
  porCatalogo: { type: Boolean, default: false },
  /** Cuántos equipos tiene la flota, para decir «13 de 102». */
  flota: { type: [Number, String], default: 0 },
  /** La fila del vehículo elegido, cuando hay uno: su último valor. */
  ejemplo: { type: Object, default: null },
})

defineEmits(["elegir"])

const esRegla = computed(() => props.modo === "regla")

const elegible = computed(() => puedeElegirse(props.senal, {
  esRegla: esRegla.value,
  porCatalogo: props.porCatalogo,
}))

const chip = computed(() => chipDeClase(props.senal, esRegla.value))
const motivo = computed(() => motivoDeLaFila(props.senal))
const cuantos = computed(() => cuantosEquipos(props.senal, props.flota))
const valorPropio = computed(() => comoValor(props.senal))
const valorDelEjemplo = computed(() => comoValor(props.ejemplo))

/*
 * CUÁNTO HACE, contra la ÚLTIMA lectura del equipo y no contra el reloj
 * del navegador. Es la pregunta que importa: si una señal llegó en el
 * último paquete, el sensor está contestando. Medir contra «ahora»
 * mezclaría dos cosas --que el sensor no conteste y que el equipo entero
 * esté callado-- y el segundo ya lo dice el pie del panel.
 */
const hace = (segundos) => {
  const s = Number(segundos || 0)
  if (s < 60) return "en la última lectura"
  if (s < 3600) return `${Math.round(s / 60)} min antes`
  if (s < 86400) return `${Math.round(s / 3600)} h antes`

  return `${Math.round(s / 86400)} días antes`
}
</script>
