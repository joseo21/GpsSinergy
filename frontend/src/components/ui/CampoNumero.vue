<!--
  UN CAMPO NUMERICO EN FORMATO CHILENO (23-11-2026).

  Reemplaza a `<input type="number">` en toda la plataforma: el navegador
  toma el punto como decimal, asi que «78.540» llegaba como 78,54. Aca se
  escribe con o sin puntos de miles y con coma decimal, se muestra formateado
  al salir del campo («78.540», «1.234,5»), y nunca con restos de punto
  flotante. La regla vive en `utils/numeros/numeroChileno.js`.

  Se comporta como el `v-model` de un campo numerico nativo: emite un NUMERO,
  o "" si queda vacio. Lo que no es un numero NO se emite: el campo queda
  marcado (`aria-invalid`, `setCustomValidity`) con el motivo en su `title`,
  y avisa con `@motivo` por si la pantalla quiere mostrarlo.

  Es UN `<input>` sin envoltorio, asi que las clases y los atributos que se
  le pasen (class, required, data-prueba, aria-*) caen en el input, y los
  estilos de cada pantalla le siguen aplicando igual.
-->
<template>
  <input
    ref="campo"
    type="text"
    :inputmode="decimales > 0 ? 'decimal' : 'numeric'"
    autocomplete="off"
    :value="texto"
    :aria-invalid="motivo || invalido ? 'true' : undefined"
    :title="motivo || titulo || undefined"
    @input="alEscribir"
    @focus="enfocado = true"
    @blur="alSalir"
  />
</template>

<script setup>
import { nextTick, ref, watch } from "vue"

import { formatearNumero, leerNumero, motivoDeNumero } from "../../utils/numeros/numeroChileno.js"

const props = defineProps({
  modelValue: { type: [Number, String], default: "" },
  // El MAXIMO de decimales que se muestran. 0 para km, dias, pesos.
  decimales: { type: Number, default: 0 },
  // Marcado como invalido por la pantalla (por ejemplo, menor que la lectura).
  invalido: { type: Boolean, default: false },
  titulo: { type: String, default: "" },
})
const emit = defineEmits(["update:modelValue", "motivo"])

const campo = ref(null)
const enfocado = ref(false)
const motivo = ref("")
// Lo que llega por `modelValue` es un dato del programa, no algo escrito: un
// texto «155000.5» es la forma de JavaScript (punto decimal), no la chilena.
const comoNumero = (v) => (typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : v)
const formatear = (v) =>
  v === "" || v === null || v === undefined ? "" : formatearNumero(comoNumero(v), { decimales: props.decimales })
const texto = ref(formatear(props.modelValue))

const marcar = (m) => {
  motivo.value = m
  campo.value?.setCustomValidity?.(m)
  emit("motivo", m)
}

const alEscribir = (evento) => {
  texto.value = evento.target.value
  if (!String(texto.value).trim()) {
    marcar("")
    emit("update:modelValue", "")
    return
  }
  const n = leerNumero(texto.value)
  if (n === null) {
    marcar(motivoDeNumero(texto.value))
    return
  }
  marcar("")
  emit("update:modelValue", n)
}

const alSalir = async () => {
  enfocado.value = false
  if (motivo.value) return
  await nextTick()
  texto.value = formatear(props.modelValue)
}

// Lo que cambia desde afuera (un valor calculado, un borrador que se carga)
// se muestra formateado, salvo mientras la persona escribe.
watch(
  () => props.modelValue,
  (v) => {
    if (enfocado.value) return
    texto.value = formatear(v)
    marcar("")
  },
)
watch(() => props.decimales, () => {
  if (!enfocado.value) texto.value = formatear(props.modelValue)
})
</script>
