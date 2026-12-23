<template>
  <Teleport to="body">
    <div
      v-if="abierto"
      class="fixed inset-0 z-[var(--capa-confirmacion)] flex items-center justify-center bg-slate-950/45 px-4 backdrop-blur-[2px]"
      data-prueba="quitar-acceso"
      @click.self="cerrar"
    >
      <section
        class="flex max-h-[calc(100dvh-32px)] w-full max-w-[460px] flex-col overflow-hidden rounded-2xl border border-white/80 bg-white shadow-[0_22px_70px_rgba(15,23,42,0.35)]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="quitar-acceso-titulo"
      >
        <div class="flex h-1 shrink-0">
          <div class="w-2/3 bg-[#102372]"></div>
          <div class="w-1/3 bg-[#FF6600]"></div>
        </div>

        <div class="min-h-0 overflow-y-auto p-5">
          <p class="text-[10px] font-black uppercase tracking-[0.18em] text-[#FF6600]">Quitar acceso</p>

          <h2 id="quitar-acceso-titulo" class="mt-1 text-[17px] font-black leading-tight text-[#172033]">
            ¿Quitar a {{ persona }} el acceso a «{{ empresa }}»?
          </h2>

          <p v-if="cargando" class="mt-3 text-[12px] font-semibold text-slate-500">
            Revisando lo que implica…
          </p>

          <p
            v-else-if="esElUltimo"
            class="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] font-bold leading-relaxed text-amber-800"
            data-prueba="quitar-acceso-ultimo"
          >
            {{ MOTIVO_ULTIMO_ACCESO }}
          </p>

          <ul v-else class="mt-3 grid gap-1.5" data-prueba="quitar-acceso-consecuencias">
            <li
              v-for="linea in lineas"
              :key="linea"
              class="rounded-xl border border-slate-200 bg-[#f8fafc] px-3 py-2 text-[12px] font-semibold leading-relaxed text-slate-600"
            >
              {{ linea }}
            </li>
          </ul>

          <p
            v-if="error"
            class="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-bold text-red-700"
            data-prueba="quitar-acceso-error"
          >
            {{ error }}
          </p>
        </div>

        <footer class="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-[#f8fafc] px-5 py-4">
          <button
            type="button"
            class="h-9 cursor-pointer rounded-lg border border-slate-200 bg-white px-4 text-[11px] font-black text-[#102372] transition hover:border-[#FF6600] hover:text-[#FF6600]"
            :disabled="quitando"
            @click="cerrar"
          >
            Cancelar
          </button>

          <button
            v-if="esElUltimo && puedeSuspender"
            type="button"
            class="h-9 cursor-pointer rounded-lg bg-[#102372] px-4 text-[11px] font-black text-white transition hover:bg-[#0b1a57]"
            data-prueba="quitar-acceso-suspender"
            @click="suspender"
          >
            Suspender usuario
          </button>

          <button
            v-if="!esElUltimo"
            type="button"
            class="h-9 cursor-pointer rounded-lg bg-red-600 px-4 text-[11px] font-black text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            :disabled="cargando || quitando"
            data-prueba="quitar-acceso-confirmar"
            @click="confirmar"
          >
            {{ quitando ? "Quitando…" : "Quitar acceso" }}
          </button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from "vue"

import { consecuenciasDeQuitar, MOTIVO_ULTIMO_ACCESO } from "../../utils/usuarios/quitarAcceso.js"

/*
 * LA CONFIRMACION DE QUITAR UN ACCESO (multiempresa, 23-12-2026). Pregunta a
 * la API lo que implica ANTES de confirmar, y si es su ultimo acceso no
 * ofrece quitarlo: ofrece suspender al usuario, que es lo que la API pide.
 */
const props = defineProps({
  abierto: { type: Boolean, default: false },
  persona: { type: String, default: "" },
  empresa: { type: String, default: "" },
  // () => Promise<{reglas, programaciones, avisosPorCorreo, esElUltimo}>
  pedirConsecuencias: { type: Function, required: true },
  // () => Promise: quita el acceso. Si tira, el mensaje se muestra.
  quitar: { type: Function, required: true },
  puedeSuspender: { type: Boolean, default: false },
})

const emit = defineEmits(["cerrar", "suspender"])

const cargando = ref(false)
const quitando = ref(false)
const error = ref("")
const consecuencias = ref(null)

const esElUltimo = computed(() => Boolean(consecuencias.value?.esElUltimo))
const lineas = computed(() => consecuenciasDeQuitar(props.empresa, consecuencias.value || {}))

watch(
  () => props.abierto,
  async (abierto) => {
    error.value = ""
    consecuencias.value = null
    if (!abierto) return
    cargando.value = true
    try {
      consecuencias.value = await props.pedirConsecuencias()
    } catch (e) {
      error.value = e?.message || "No se pudo revisar lo que implica."
    } finally {
      cargando.value = false
    }
  },
  { immediate: true },
)

const cerrar = () => {
  if (quitando.value) return
  emit("cerrar")
}

const confirmar = async () => {
  quitando.value = true
  error.value = ""
  try {
    await props.quitar()
    quitando.value = false
    emit("cerrar")
  } catch (e) {
    error.value = e?.message || "No se pudo quitar el acceso."
    quitando.value = false
  }
}

const suspender = () => {
  emit("suspender")
  emit("cerrar")
}

const alTeclado = (evento) => {
  if (evento.key === "Escape" && props.abierto) cerrar()
}
window.addEventListener("keydown", alTeclado)
onBeforeUnmount(() => window.removeEventListener("keydown", alTeclado))
</script>
