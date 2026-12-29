<!--
  QUE ACTIVOS SE VEN EN EL MAPA (28-12-2026, funcion autorizada «j»): una
  lista con buscador, «Mostrar todos» / «Ocultar todos» (sobre lo buscado) y
  una casilla por activo. Esconder es solo el dibujo: la tabla y los
  contadores siguen iguales. La regla vive en `utils/activos/activosEnElMapa.js`.
-->
<template>
  <div
    class="absolute left-[64px] top-[58px] z-[545] flex max-h-[calc(100%-70px)] w-[min(300px,calc(100%-76px))] flex-col rounded-2xl border border-[#d8dee8] bg-white shadow-2xl"
    data-prueba="activos-en-mapa"
    @click.stop
    @keydown.esc="$emit('cerrar')"
  >
    <header class="flex items-center justify-between gap-2 border-b border-[#edf1f5] px-3 py-2">
      <p class="text-[11px] font-black uppercase tracking-[0.08em] text-[#102372]">Activos en el mapa</p>
      <button type="button" class="h-7 w-7 rounded-md text-[16px] font-black text-slate-500 hover:bg-slate-100" aria-label="Cerrar" @click="$emit('cerrar')">×</button>
    </header>
    <div class="flex flex-col gap-2 px-3 py-2">
      <input
        v-model="busqueda"
        type="search"
        placeholder="Buscar activo"
        class="h-8 rounded-lg border border-[#d8dee8] px-2 text-[12px] outline-none focus:border-[#ff6600]"
        data-prueba="buscar-activo-mapa"
      />
      <div class="flex gap-1.5">
        <button type="button" class="h-8 flex-1 rounded-lg border border-[#d8dee8] text-[10px] font-black text-[#102372] hover:border-[#ff6600] hover:text-[#ff6600]" data-prueba="mostrar-todos-mapa" @click="ponerLosBuscados(true)">
          Mostrar {{ busqueda.trim() ? "estos" : "todos" }}
        </button>
        <button type="button" class="h-8 flex-1 rounded-lg border border-[#d8dee8] text-[10px] font-black text-[#102372] hover:border-[#ff6600] hover:text-[#ff6600]" data-prueba="ocultar-todos-mapa" @click="ponerLosBuscados(false)">
          Ocultar {{ busqueda.trim() ? "estos" : "todos" }}
        </button>
      </div>
      <p class="text-[10px] font-semibold text-slate-500" data-prueba="contador-activos-mapa">{{ contador }}</p>
    </div>
    <ul class="min-h-0 flex-1 overflow-auto border-t border-[#edf1f5] px-1 py-1">
      <li v-for="a in buscados" :key="a.id">
        <label class="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-[12px] font-semibold text-[#172033] hover:bg-[#f8fafc]">
          <input
            type="checkbox"
            class="h-4 w-4 shrink-0 accent-[#ff6600]"
            :checked="seVe(eleccion, a.id)"
            :data-prueba="`ver-en-mapa-${a.id}`"
            @change="$emit('update:eleccion', alternarActivo(eleccion, ids, a.id))"
          />
          <span class="min-w-0 truncate">{{ nombreDe(a) }}</span>
        </label>
      </li>
      <li v-if="!buscados.length" class="px-2 py-4 text-center text-[11px] font-semibold text-slate-500">Ningún activo coincide.</li>
    </ul>
    <p v-if="error" class="border-t border-[#edf1f5] px-3 py-2 text-[10px] font-bold text-red-700" role="alert">{{ error }}</p>
  </div>
</template>

<script setup>
import { computed, ref } from "vue"

import { alternarActivo, ponerVarios, seVe } from "../../../utils/activos/activosEnElMapa.js"

const props = defineProps({
  activos: { type: Array, default: () => [] },
  eleccion: { type: Object, default: () => ({ modo: "ocultos", ids: [] }) },
  error: { type: String, default: "" },
})
const emit = defineEmits(["update:eleccion", "cerrar"])

const busqueda = ref("")
// El primer nombre que diga algo: «-» es como la flota escribe «sin dato».
const nombreDe = (a) => [a.nombrePantalla, a.displayName, a.vehiculo, a.name, a.patente, a.plate]
  .map((v) => String(v ?? "").trim()).find((v) => v && v !== "-") || String(a.id)
const ids = computed(() => props.activos.map((a) => a.id))
const buscados = computed(() => {
  const q = busqueda.value.trim().toLowerCase()
  const lista = q ? props.activos.filter((a) => `${nombreDe(a)} ${a.patente || ""}`.toLowerCase().includes(q)) : props.activos
  return [...lista].sort((x, y) => nombreDe(x).localeCompare(nombreDe(y), "es"))
})
const visibles = computed(() => props.activos.filter((a) => seVe(props.eleccion, a.id)).length)
const contador = computed(() => `${visibles.value.toLocaleString("es-CL")} de ${props.activos.length.toLocaleString("es-CL")} en el mapa · la tabla no cambia`)
const ponerLosBuscados = (mostrar) => emit("update:eleccion", ponerVarios(props.eleccion, ids.value, buscados.value.map((a) => a.id), mostrar))
</script>
