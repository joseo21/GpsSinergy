<!--
  LA FECHA EN dd-mm-aaaa, SIEMPRE (17-12-2026, pedido del usuario), con o sin
  el navegador en castellano: un campo de texto que acepta 17-12-2026 (o
  17/12/2026, 17122026) y abre un calendario al hacer clic o con ↓. El valor
  sigue siendo «AAAA-MM-DD», igual que el campo de fecha nativo del navegador que reemplaza,
  asi que `v-model` no cambia.

  LA RAIZ ES EL MISMO `<input>`: las clases, `data-prueba` y el CSS con
  alcance de cada pantalla caen sobre el campo igual que antes. El calendario
  es uno solo (`calendarioFlotante.js` + `CalendarioFlotante.vue`).
-->
<template>
  <input
    ref="campo"
    type="text"
    inputmode="numeric"
    autocomplete="off"
    :value="texto"
    :placeholder="placeholder"
    :aria-invalid="error ? 'true' : undefined"
    :title="error || undefined"
    :style="error ? { ...ICONO, ...CON_ERROR } : ICONO"
    data-campo-fecha
    @input="alEscribir($event.target.value, $event)"
    @change="alConfirmar"
    @blur="alConfirmar"
    @click="abrir"
    @keydown="alTecla"
  />
</template>

<script setup>
import { ref, watch } from "vue"

import { conGuionesAlEscribir, isoAChileno, leerFechaChilena } from "../../utils/fechaChilena.js"
import { abrirCalendario, calendarioAbierto, cerrarCalendario } from "./calendarioFlotante.js"

const props = defineProps({
  modelValue: { type: String, default: "" },
  min: { type: String, default: "" },
  max: { type: String, default: "" },
  placeholder: { type: String, default: "dd-mm-aaaa" },
})
const emit = defineEmits(["update:modelValue", "change"])

/* El icono del calendario, al final del campo, sin tocar su caja. */
const ICONO = {
  backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2364748b' stroke-width='2' stroke-linecap='round'%3E%3Crect x='3' y='5' width='18' height='16' rx='2'/%3E%3Cpath d='M3 10h18M8 3v4M16 3v4'/%3E%3C/svg%3E\")",
  backgroundRepeat: "no-repeat",
  backgroundPosition: "right 8px center",
  backgroundSize: "14px 14px",
  paddingRight: "28px",
}

/* Lo que no es una fecha (o se sale del minimo/maximo) se marca y dice por que
   en su globo, como `CampoNumero`. */
const CON_ERROR = { borderColor: "#dc2626", boxShadow: "0 0 0 1px #dc2626" }

const campo = ref(null)
const texto = ref(isoAChileno(props.modelValue))
const error = ref("")

watch(() => props.modelValue, (v) => {
  // Lo que llega de afuera (un atajo, «Limpiar») reemplaza lo escrito.
  if (leerFechaChilena(texto.value).iso !== (v || "")) texto.value = isoAChileno(v)
  error.value = ""
})

const fijar = (iso) => {
  if (iso !== (props.modelValue || "")) {
    emit("update:modelValue", iso)
    emit("change", iso)
  }
}
/*
 * LO ESCRITO NO SE RECHAZA POR EL MINIMO O EL MAXIMO, igual que el campo
 * nativo: al mover un periodo hacia adelante, el «Desde» nuevo queda un rato
 * despues del «Hasta» viejo, y rechazarlo bloquearia el cambio. El calendario
 * no ofrece esos dias y cada pantalla valida su periodo («Hasta no puede ser
 * anterior a Desde»).
 */
const alEscribir = (valor, evento) => {
  // Al tipear (no al borrar ni pegar), los guiones se ponen solos.
  if (evento?.inputType === "insertText") valor = conGuionesAlEscribir(valor)
  if (evento?.target && evento.target.value !== valor) evento.target.value = valor
  texto.value = valor
  const r = leerFechaChilena(valor)
  error.value = r.completo ? r.error : ""
  campo.value?.setCustomValidity(error.value)
  if (!r.error) fijar(r.iso)
}
const alConfirmar = () => {
  const r = leerFechaChilena(texto.value)
  error.value = r.error
  campo.value?.setCustomValidity(r.error)
  if (!r.error) texto.value = isoAChileno(r.iso)
}
const abrir = () => {
  if (campo.value?.disabled || campo.value?.readOnly) return
  abrirCalendario({
    ancla: campo.value, valor: props.modelValue, min: props.min, max: props.max,
    elegir: (iso) => {
      texto.value = isoAChileno(iso)
      error.value = ""
      campo.value?.setCustomValidity("")
      fijar(iso)
    },
  })
}
/* Como el `<input>` de antes: quien lo tenia por `ref` le pedia foco o el
   selector («Ejecutar informe»). */
defineExpose({ focus: () => campo.value?.focus(), showPicker: () => abrir(), $el: campo })

const alTecla = (e) => {
  if (e.key === "ArrowDown" || (e.altKey && e.key === "ArrowDown")) { e.preventDefault(); abrir() }
  else if (e.key === "Escape" && calendarioAbierto.value?.ancla === campo.value) cerrarCalendario()
  else if (e.key === "Tab") cerrarCalendario()
}
</script>
