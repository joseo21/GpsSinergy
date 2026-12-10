<!--
  LA HORA EN 24 H, SIEMPRE (10-12-2026): dos listas --hora 00 a 23 y
  minutos de 5 en 5-- en vez de un `<input type="time">`, que muestra AM/PM
  segun el navegador. El valor es «HH:MM», igual que antes.

  `opcional`: la hora puede quedar vacia (el horario de una regla, «las dos
  vacías = siempre»; la hora limite de una OT). Ahi las listas empiezan en
  «--», y «--» en la hora deja el valor en "".
-->
<template>
  <div class="mt-1 flex items-center gap-1" data-prueba="campo-hora">
    <select
      :value="vacio ? '' : partes.hora"
      :class="claseCampo || clase"
      :aria-label="etiqueta ? `${etiqueta}: hora` : 'Hora'"
      data-prueba="hora"
      @change="alCambiarHora($event.target.value)"
    >
      <option v-if="opcional" value="">--</option>
      <option v-for="h in HORAS" :key="h" :value="h">{{ h }}</option>
    </select>
    <span class="text-[13px] font-bold text-[#102372]">:</span>
    <select
      :value="vacio ? '' : partes.minuto"
      :class="claseCampo || clase"
      :aria-label="etiqueta ? `${etiqueta}: minutos` : 'Minutos'"
      :disabled="vacio"
      data-prueba="minutos"
      @change="emit('update:modelValue', unirHora(partes.hora, $event.target.value))"
    >
      <option v-if="opcional && vacio" value="">--</option>
      <option v-for="m in minutos" :key="m" :value="m">{{ m }}</option>
    </select>
  </div>
</template>

<script setup>
import { computed } from "vue"

import { HORAS, minutosOfrecidos, partesDeHora, unirHora } from "../../utils/horaDe24.js"

const props = defineProps({
  modelValue: { type: String, default: "08:00" },
  /** La hora puede quedar vacia: aparece «--». */
  opcional: { type: Boolean, default: false },
  /** Las clases de cada lista, para usar el estilo de la pantalla. */
  claseCampo: { type: String, default: "" },
  /** Para el nombre accesible: «Desde: hora». */
  etiqueta: { type: String, default: "" },
})
const emit = defineEmits(["update:modelValue"])

const clase =
  "h-9 min-w-0 flex-1 rounded-lg border border-[#d8dee8] bg-white px-2 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
const vacio = computed(() => props.opcional && !String(props.modelValue || "").trim())
const partes = computed(() => partesDeHora(props.modelValue))
const minutos = computed(() => minutosOfrecidos(partes.value.minuto))
const alCambiarHora = (hora) => {
  if (!hora) return emit("update:modelValue", "")
  // Desde vacia, la hora elegida arranca en punto.
  emit("update:modelValue", unirHora(hora, vacio.value ? "00" : partes.value.minuto))
}
</script>
