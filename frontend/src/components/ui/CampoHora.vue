<!--
  LA HORA EN 24 H, SIEMPRE (10-12-2026): dos listas --hora 00 a 23 y
  minutos de 5 en 5-- en vez de un `<input type="time">`, que muestra AM/PM
  segun el navegador. El valor es «HH:MM», igual que antes.
-->
<template>
  <div class="mt-1 flex items-center gap-1" data-prueba="campo-hora">
    <select
      :value="partes.hora"
      :class="clase"
      aria-label="Hora"
      data-prueba="hora"
      @change="emitir($event.target.value, partes.minuto)"
    >
      <option v-for="h in HORAS" :key="h" :value="h">{{ h }}</option>
    </select>
    <span class="text-[13px] font-bold text-[#102372]">:</span>
    <select
      :value="partes.minuto"
      :class="clase"
      aria-label="Minutos"
      data-prueba="minutos"
      @change="emitir(partes.hora, $event.target.value)"
    >
      <option v-for="m in minutos" :key="m" :value="m">{{ m }}</option>
    </select>
  </div>
</template>

<script setup>
import { computed } from "vue"

import { HORAS, minutosOfrecidos, partesDeHora, unirHora } from "../../utils/horaDe24.js"

const props = defineProps({ modelValue: { type: String, default: "08:00" } })
const emit = defineEmits(["update:modelValue"])

const clase =
  "h-9 min-w-0 flex-1 rounded-lg border border-[#d8dee8] bg-white px-2 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
const partes = computed(() => partesDeHora(props.modelValue))
const minutos = computed(() => minutosOfrecidos(partes.value.minuto))
const emitir = (hora, minuto) => emit("update:modelValue", unirHora(hora, minuto))
</script>
