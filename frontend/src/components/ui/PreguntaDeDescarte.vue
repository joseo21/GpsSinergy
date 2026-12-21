<template>
  <!--
    «¿DESCARTAR LOS CAMBIOS?» (tanda 5, 21-12-2026): una sola, para todos los
    cuadros con v-cuadro. Es un <dialog> modal y no un div con capa: varios
    cuadros son <dialog> nativos, que van a la capa superior del navegador, y
    una pregunta con z-index quedaria debajo de ellos. El ultimo abierto con
    showModal() queda siempre encima.
  -->
  <dialog
    ref="dialogo"
    data-prueba="pregunta-descartar"
    class="pregunta-descarte m-auto w-[min(430px,calc(100vw-32px))] overflow-hidden rounded-2xl border border-white/80 bg-white p-0 shadow-[0_22px_70px_rgba(15,23,42,0.35)]"
    aria-labelledby="pregunta-descarte-titulo"
    @cancel.prevent="responder(false)"
    @click.self="responder(false)"
  >
    <div class="flex h-1">
      <div class="w-2/3 bg-[#102372]"></div>
      <div class="w-1/3 bg-[#FF6600]"></div>
    </div>
    <div class="p-5">
      <p class="text-[10px] font-black uppercase tracking-[0.18em] text-[#FF6600]">Cambios sin guardar</p>
      <h2 id="pregunta-descarte-titulo" class="mt-1 text-[17px] font-black leading-tight text-[#172033]">
        ¿Descartar los cambios?
      </h2>
      <p class="mt-2 text-[13px] font-semibold leading-relaxed text-slate-600">
        Lo que escribiste en este cuadro todavía no se guardó y se va a perder.
      </p>
    </div>
    <footer class="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-[#f8fafc] px-5 py-4">
      <button
        type="button"
        data-prueba="seguir-editando"
        class="h-9 cursor-pointer rounded-lg border border-slate-200 bg-white px-4 text-[11px] font-black text-[#102372] transition hover:border-[#FF6600] hover:text-[#FF6600]"
        @click="responder(false)"
      >
        Seguir editando
      </button>
      <button
        type="button"
        data-prueba="descartar-cambios"
        class="h-9 cursor-pointer rounded-lg bg-red-600 px-4 text-[11px] font-black text-white shadow-sm transition hover:bg-red-700"
        @click="responder(true)"
      >
        Descartar
      </button>
    </footer>
  </dialog>
</template>

<script setup>
import { nextTick, ref, watch } from "vue"

import { preguntaDeDescarte, responderDescarte } from "../../directives/descarteDeCambios.js"

const dialogo = ref(null)

watch(preguntaDeDescarte, async (pregunta) => {
  await nextTick()
  const d = dialogo.value
  if (!d) return
  if (pregunta && !d.open) d.showModal()
  if (!pregunta && d.open) d.close()
})

const responder = (si) => responderDescarte(si)
</script>

<style scoped>
.pregunta-descarte::backdrop {
  background: rgb(2 6 23 / 45%);
}
</style>
