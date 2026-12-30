<!--
  ELEGIR VEHICULOS EN EL CELULAR (diseño de dos pasos, 04-12-2026): la
  pantalla completa que abre la tarjeta «Vehículos». Filas de 56 px, casilla
  de 22 px, y «Listo · N vehículos» fijo abajo. La seleccion se aplica en
  vivo: «Volver» y «Listo» vuelven con lo elegido.
-->
<template>
  <div class="fixed inset-0 z-10 flex flex-col bg-white" role="dialog" aria-label="Elegir vehículos" data-prueba="elegir-vehiculos">
    <header class="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[#e3e8f0] px-2">
      <button type="button" class="flex h-11 items-center gap-1 rounded-lg px-2 text-[13px] font-semibold text-[#102372]" @click="$emit('cerrar')">
        <span aria-hidden="true" class="text-[18px] leading-none">←</span> Volver
      </button>
      <h3 class="text-[15px] font-bold text-[#102372]">Elegir vehículos</h3>
      <button type="button" class="h-11 rounded-lg px-3 text-[13px] font-semibold text-[#ff6600]" @click="$emit('update:seleccion', [])">
        Limpiar
      </button>
    </header>

    <div class="shrink-0 space-y-2 border-b border-[#e3e8f0] bg-[#f6f8fb] px-4 py-3">
      <input
        :value="busqueda"
        type="search"
        placeholder="Buscar patente, nombre o conductor"
        class="h-11 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[14px] text-[#172033] outline-none focus:border-[#ff6600]"
        data-prueba="buscar-vehiculo"
        @input="$emit('update:busqueda', $event.target.value)"
      />
      <div class="flex flex-wrap gap-2">
        <select
          v-if="grupos.length"
          :value="grupo"
          class="h-11 min-w-0 flex-1 rounded-lg border border-[#d8dee8] bg-white px-2 text-[14px] text-[#102372]"
          aria-label="Grupo"
          data-prueba="grupo-vehiculos"
          @change="$emit('update:grupo', $event.target.value)"
        >
          <option v-for="g in grupos" :key="g.id" :value="String(g.id)">{{ g.nombre }} ({{ g.cuenta }})</option>
        </select>
        <select
          v-if="etiquetas.length"
          :value="etiqueta"
          class="h-11 min-w-0 flex-1 rounded-lg border border-[#d8dee8] bg-white px-2 text-[14px] text-[#102372]"
          aria-label="Etiqueta"
          data-prueba="etiqueta-vehiculos"
          @change="$emit('update:etiqueta', $event.target.value)"
        >
          <option value="all">Todas las etiquetas</option>
          <option v-for="t in etiquetas" :key="t.id" :value="String(t.id)">{{ t.nombre }} ({{ t.cuenta }})</option>
        </select>
        <button
          v-if="!unSolo"
          type="button"
          class="h-11 shrink-0 rounded-lg border border-[#d8dee8] bg-white px-3 text-[13px] font-semibold text-[#102372]"
          data-prueba="marcar-todos"
          @click="marcarTodos"
        >
          Marcar todos
        </button>
      </div>
    </div>

    <ul ref="caja" class="min-h-0 flex-1 overflow-y-auto" data-prueba="lista-vehiculos-movil">
      <li
        v-for="f in filas"
        :key="f.id"
        :data-id="f.id"
        class="flex h-14 items-center gap-3 border-b border-[#eef1f6] px-4"
        :class="elegidos.has(String(f.id)) ? 'bg-[#fff4ea]' : ''"
        data-prueba="fila-vehiculo"
        @click="alternar(f.id)"
      >
        <input
          :type="unSolo ? 'radio' : 'checkbox'"
          name="activo-del-informe-movil"
          class="h-[22px] w-[22px] shrink-0 accent-[#ff6600]"
          :checked="elegidos.has(String(f.id))"
          :aria-label="`Elegir ${f.titulo}`"
          data-prueba="casilla-vehiculo"
          @click.stop
          @change="alternar(f.id)"
        />
        <span class="min-w-0 flex-1">
          <span class="block truncate text-[14px] font-bold text-[#102372]">{{ f.titulo }}</span>
          <span class="block truncate text-[12px] text-slate-500" data-prueba="lugar-vehiculo">{{ [f.geocerca, f.lugar, f.ultimo].filter(Boolean).join(" · ") }}</span>
        </span>
      </li>
      <li v-if="!filas.length" class="px-4 py-8 text-center text-[13px] text-slate-500">No hay vehículos que coincidan.</li>
    </ul>

    <div class="shrink-0 border-t border-[#e3e8f0] bg-white p-3">
      <button
        type="button"
        class="h-12 w-full rounded-lg bg-[#ff6600] text-[14px] font-bold text-white"
        data-prueba="listo-vehiculos"
        @click="$emit('cerrar')"
      >
        {{ textoDeListo(seleccion.length) }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from "vue"

import { useFilasVisibles } from "../../../composables/ui/useFilasVisibles.js"

import { textoDeListo } from "../../../utils/reports/ejecutar/seleccionDeVehiculos.js"

const props = defineProps({
  filas: { type: Array, default: () => [] },
  seleccion: { type: Array, default: () => [] },
  busqueda: { type: String, default: "" },
  grupo: { type: String, default: "all" },
  grupos: { type: Array, default: () => [] },
  /** Las etiquetas de activos de la empresa: [{ id, nombre, cuenta }] (28-12-2026). */
  etiqueta: { type: String, default: "all" },
  etiquetas: { type: Array, default: () => [] },
  unSolo: { type: Boolean, default: false },
})
const emit = defineEmits(["update:seleccion", "update:busqueda", "update:grupo", "update:etiqueta", "cerrar", "visibles"])

// Las filas en pantalla, para pedir solo sus direcciones.
const caja = ref(null)
const { observar } = useFilasVisibles(caja, (ids) => emit("visibles", ids))
watch(() => props.filas.map((f) => f.id).join(","), observar)

const elegidos = computed(() => new Set(props.seleccion.map(String)))
const alternar = (id) => {
  const clave = String(id)
  if (props.unSolo) return emit("update:seleccion", [clave])
  const s = new Set(elegidos.value)
  if (s.has(clave)) s.delete(clave)
  else s.add(clave)
  emit("update:seleccion", [...s])
}
const marcarTodos = () => {
  const s = new Set(elegidos.value)
  props.filas.forEach((f) => s.add(String(f.id)))
  emit("update:seleccion", [...s])
}
</script>
