<!--
  HERRAMIENTAS -> ETIQUETAS (30-12-2026, funcion 23cb9fbb): mostrar u ocultar
  el nombre de cada vehiculo junto a su icono, que mostrar, el tamaño y los
  colores (combinaciones con buen contraste). Guardado por persona. Reemplaza al
  boton «Patentes»: la patente es una de las opciones.
-->
<template>
  <div class="relative" data-prueba="mapa-etiquetas">
    <button
      type="button"
      :title="pref.mostrar ? 'Etiquetas: encendidas' : 'Etiquetas: apagadas'"
      :aria-expanded="abierto"
      data-prueba="mapa-etiquetas-boton"
      class="group relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[12px] font-black transition"
      :class="pref.mostrar ? 'bg-[#eef3ff] text-[#102372] hover:bg-[#dbe6ff]' : 'bg-slate-100 text-slate-400 hover:bg-slate-200'"
      @click.stop="abierto = !abierto"
    >
      Aa
      <span v-if="!abierto" class="pointer-events-none absolute left-[46px] top-1/2 hidden -translate-y-1/2 whitespace-nowrap rounded-md bg-[#102372] px-2 py-1 text-[10px] font-black text-white shadow-lg group-hover:block">Etiquetas</span>
    </button>

    <div
      v-if="abierto"
      ref="panel"
      class="etiquetas-panel"
      role="dialog"
      aria-label="Etiquetas de los vehículos"
      data-prueba="mapa-etiquetas-panel"
      @click.stop
      @pointerdown.stop
      @dblclick.stop
      @wheel.stop
    >
      <label class="fila-mostrar">
        <input type="checkbox" :checked="pref.mostrar" data-prueba="etiquetas-mostrar" @change="cambiar({ mostrar: $event.target.checked })" />
        Mostrar etiquetas
      </label>
      <fieldset :disabled="!pref.mostrar">
        <legend>Qué mostrar</legend>
        <label v-for="q in QUE" :key="q.id"><input type="radio" name="etq-que" :checked="pref.que === q.id" :data-prueba="`etiquetas-que-${q.id}`" @change="cambiar({ que: q.id })" />{{ q.rotulo }}</label>
      </fieldset>
      <fieldset :disabled="!pref.mostrar">
        <legend>Tamaño</legend>
        <div class="opciones">
          <button v-for="t in TAMANOS" :key="t.id" type="button" :class="{ activo: pref.tamano === t.id }" :data-prueba="`etiquetas-tamano-${t.id}`" @click="cambiar({ tamano: t.id })">{{ t.rotulo }}</button>
        </div>
      </fieldset>
      <fieldset :disabled="!pref.mostrar">
        <legend>Colores</legend>
        <div class="opciones">
          <button
            v-for="e in ESTILOS"
            :key="e.id"
            type="button"
            class="muestra"
            :class="{ activo: pref.estilo === e.id }"
            :title="e.rotulo"
            :aria-label="e.rotulo"
            :data-prueba="`etiquetas-estilo-${e.id}`"
            @click="cambiar({ estilo: e.id })"
          >
            <span :style="muestra(e)">Abc</span>
          </button>
        </div>
      </fieldset>
      <p>Con poco zoom se ocultan solas; el vehículo elegido siempre muestra la suya.</p>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from "vue"

import { ESTILOS, QUE, TAMANOS } from "../../../utils/activos/etiquetasDelMapa.js"
import { cambiarEtiquetasDelMapa, etiquetasDelMapa } from "../../../composables/activos/map/preferenciasDelMapa.js"

const abierto = ref(false)
const panel = ref(null)
const pref = computed(() => etiquetasDelMapa.value)
const cambiar = (parcial) => cambiarEtiquetasDelMapa(parcial)
const muestra = (e) => e.fondo
  ? { color: e.texto, background: e.fondo, border: `1px solid ${e.borde}`, borderRadius: "999px", padding: "0 6px" }
  : { color: e.texto, textShadow: "0 0 2px #fff,0 0 3px #fff", background: "linear-gradient(135deg,#a7d8a0,#9cc9ef)", borderRadius: "4px", padding: "0 6px" }

const alClicAfuera = (e) => {
  if (!panel.value?.contains(e.target) && !e.target.closest?.('[data-prueba="mapa-etiquetas-boton"]')) abierto.value = false
}
const alEsc = (e) => { if (e.key === "Escape") abierto.value = false }
watch(abierto, (si) => {
  if (si) {
    document.addEventListener("pointerdown", alClicAfuera, true)
    document.addEventListener("keydown", alEsc)
  } else {
    document.removeEventListener("pointerdown", alClicAfuera, true)
    document.removeEventListener("keydown", alEsc)
  }
})
onBeforeUnmount(() => { abierto.value = false })
</script>

<style scoped>
.etiquetas-panel { position: absolute; left: 46px; top: 0; z-index: 10; width: 230px; max-width: calc(100vw - 80px); display: grid; gap: 8px; padding: 10px; border: 1px solid #d8dee8; border-radius: 12px; background: #fff; box-shadow: 0 12px 30px rgba(16, 35, 114, 0.18); color: #172033; font-size: 12px; }
.fila-mostrar { display: flex; align-items: center; gap: 6px; font-weight: 800; color: #102372; }
fieldset { display: grid; gap: 4px; margin: 0; padding: 0; border: 0; }
fieldset:disabled { opacity: 0.5; }
legend { margin-bottom: 2px; font-size: 10px; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; color: #5f7396; }
fieldset label { display: flex; align-items: center; gap: 6px; font-weight: 600; }
.opciones { display: flex; flex-wrap: wrap; gap: 4px; }
.opciones button { min-height: 28px; padding: 0 8px; border: 1px solid #d8dee8; border-radius: 8px; background: #fff; font-size: 11px; font-weight: 800; color: #102372; }
.opciones button.activo { border-color: #ff6600; box-shadow: 0 0 0 1px #ff6600; }
.opciones .muestra span { font-size: 11px; font-weight: 800; }
p { margin: 0; font-size: 10px; color: #5f7396; }
</style>
