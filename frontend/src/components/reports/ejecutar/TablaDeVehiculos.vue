<!--
  LA TABLA DE VEHICULOS de «Ejecutar informe» y de «Programar» en el
  computador (diseño de dos pasos elegido por el usuario, 04-12-2026).

  Presentacional: recibe las filas ya filtradas por el buscador y el grupo
  --en «Ejecutar» los filtra el composable de siempre-- y devuelve la
  seleccion. Lo unico propio es «Mostrar todos / Solo seleccionados».
-->
<template>
  <div class="flex min-h-0 flex-1 flex-col gap-3">
    <div class="flex flex-wrap items-center gap-2" data-prueba="herramientas-vehiculos">
      <h3 class="mr-1 text-[13px] font-bold text-[#102372]">Vehículos</h3>
      <input
        :value="busqueda"
        type="search"
        placeholder="Buscar patente, nombre o conductor"
        class="h-9 min-w-[180px] flex-1 rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] text-[#172033] outline-none placeholder:text-slate-400 focus:border-[#ff6600]"
        data-prueba="buscar-vehiculo"
        @input="$emit('update:busqueda', $event.target.value)"
      />
      <select
        v-if="grupos.length"
        :value="grupo"
        class="h-9 rounded-lg border border-[#d8dee8] bg-white px-2 text-[12px] text-[#102372] outline-none focus:border-[#ff6600]"
        aria-label="Grupo"
        data-prueba="grupo-vehiculos"
        @change="$emit('update:grupo', $event.target.value)"
      >
        <option v-for="g in grupos" :key="g.id" :value="String(g.id)">{{ g.nombre }} ({{ g.cuenta }})</option>
      </select>
      <select
        v-if="etiquetas.length"
        :value="etiqueta"
        class="h-9 rounded-lg border border-[#d8dee8] bg-white px-2 text-[12px] text-[#102372] outline-none focus:border-[#ff6600]"
        aria-label="Etiqueta"
        data-prueba="etiqueta-vehiculos"
        @change="$emit('update:etiqueta', $event.target.value)"
      >
        <option value="all">Todas las etiquetas</option>
        <option v-for="t in etiquetas" :key="t.id" :value="String(t.id)">{{ t.nombre }} ({{ t.cuenta }})</option>
      </select>
      <select
        v-model="mostrar"
        class="h-9 rounded-lg border border-[#d8dee8] bg-white px-2 text-[12px] text-[#102372] outline-none focus:border-[#ff6600]"
        aria-label="Mostrar"
        data-prueba="mostrar-vehiculos"
      >
        <option value="todos">Mostrar todos</option>
        <option value="seleccionados">Solo seleccionados</option>
      </select>
    </div>

    <div ref="caja" class="min-h-0 flex-1 overflow-auto rounded-xl border border-[#d8dee8] bg-white" data-prueba="tabla-vehiculos">
      <table class="w-full border-collapse text-left text-[12px]">
        <thead class="sticky top-0 z-[1] bg-[#f6f8fb] text-[10px] font-bold uppercase tracking-[0.08em] text-slate-500">
          <tr>
            <th class="w-10 border-b border-[#e3e8f0] px-3 py-2.5">
              <input
                v-if="!unSolo"
                ref="casillaTodos"
                type="checkbox"
                class="h-4 w-4 accent-[#ff6600]"
                :checked="todosVisiblesElegidos"
                aria-label="Marcar todos los visibles"
                data-prueba="casilla-todos"
                @change="alternarVisibles"
              />
            </th>
            <th class="border-b border-[#e3e8f0] px-3 py-2.5">Patente / nombre</th>
            <th class="border-b border-[#e3e8f0] px-3 py-2.5 max-lg:hidden">Grupo</th>
            <th class="border-b border-[#e3e8f0] px-3 py-2.5">Último reporte</th>
            <th class="border-b border-[#e3e8f0] px-3 py-2.5 max-xl:hidden">Lugar</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="f in visibles"
            :key="f.id"
            :data-id="f.id"
            class="cursor-pointer border-b border-[#eef1f6] last:border-b-0"
            :class="elegidos.has(String(f.id)) ? 'bg-[#fff4ea]' : 'hover:bg-[#f8fafc]'"
            data-prueba="fila-vehiculo"
            @click="alternar(f.id)"
          >
            <td class="px-3 py-2" @click.stop>
              <input
                :type="unSolo ? 'radio' : 'checkbox'"
                name="activo-del-informe"
                class="h-4 w-4 accent-[#ff6600]"
                :checked="elegidos.has(String(f.id))"
                :aria-label="`Elegir ${f.titulo}`"
                data-prueba="casilla-vehiculo"
                @change="alternar(f.id)"
              />
            </td>
            <td class="px-3 py-2">
              <span class="block truncate font-bold text-[#102372]">{{ f.titulo }}</span>
              <span class="block truncate text-[11px] text-slate-500 lg:hidden">{{ f.grupo }}</span>
            </td>
            <td class="px-3 py-2 text-slate-600 max-lg:hidden">{{ f.grupo }}</td>
            <td class="whitespace-nowrap px-3 py-2 text-slate-600">{{ f.ultimo }}</td>
            <td class="max-w-[280px] px-3 py-2 text-slate-600 max-xl:hidden" :title="f.geocerca ? `${f.geocerca} · ${f.lugar}` : f.lugar" data-prueba="lugar-vehiculo">
              <template v-if="f.geocerca">
                <span class="block truncate font-semibold text-[#172033]" data-prueba="lugar-geocerca">{{ f.geocerca }}</span>
                <span class="block truncate text-[11px] text-slate-400">{{ f.lugar }}</span>
              </template>
              <span v-else class="block truncate">{{ f.lugar }}</span>
            </td>
          </tr>
          <tr v-if="!visibles.length">
            <td colspan="5" class="px-3 py-8 text-center text-[12px] font-semibold text-slate-500">
              {{ mostrar === "seleccionados" ? "Ningún vehículo elegido." : "No hay vehículos que coincidan." }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch, watchEffect } from "vue"

import { useFilasVisibles } from "../../../composables/ui/useFilasVisibles.js"

const props = defineProps({
  /** [{ id, titulo, grupo, ultimo, lugar }], ya filtradas. */
  filas: { type: Array, default: () => [] },
  seleccion: { type: Array, default: () => [] },
  busqueda: { type: String, default: "" },
  grupo: { type: String, default: "all" },
  /** [{ id, nombre, cuenta }] */
  grupos: { type: Array, default: () => [] },
  /** Las etiquetas de activos de la empresa: [{ id, nombre, cuenta }] (28-12-2026). */
  etiqueta: { type: String, default: "all" },
  etiquetas: { type: Array, default: () => [] },
  /** Un informe de un solo vehiculo: elegir otro reemplaza. */
  unSolo: { type: Boolean, default: false },
})
const emit = defineEmits(["update:seleccion", "update:busqueda", "update:grupo", "update:etiqueta", "visibles"])

const mostrar = ref("todos")
const casillaTodos = ref(null)
const elegidos = computed(() => new Set(props.seleccion.map(String)))
const visibles = computed(() =>
  mostrar.value === "seleccionados" ? props.filas.filter((f) => elegidos.value.has(String(f.id))) : props.filas)
const todosVisiblesElegidos = computed(() =>
  visibles.value.length > 0 && visibles.value.every((f) => elegidos.value.has(String(f.id))))
const algunoVisibleElegido = computed(() => visibles.value.some((f) => elegidos.value.has(String(f.id))))
watchEffect(() => {
  if (casillaTodos.value) casillaTodos.value.indeterminate = algunoVisibleElegido.value && !todosVisiblesElegidos.value
})

// Las filas en pantalla, para pedir solo sus direcciones.
const caja = ref(null)
const { observar } = useFilasVisibles(caja, (ids) => emit("visibles", ids))
watch(() => visibles.value.map((f) => f.id).join(","), observar)

const alternar = (id) => {
  const clave = String(id)
  if (props.unSolo) return emit("update:seleccion", [clave])
  const s = new Set(props.seleccion.map(String))
  if (s.has(clave)) s.delete(clave)
  else s.add(clave)
  emit("update:seleccion", [...s])
}

/* La casilla del encabezado marca o desmarca TODOS LOS VISIBLES. */
const alternarVisibles = () => {
  const s = new Set(props.seleccion.map(String))
  if (todosVisiblesElegidos.value) visibles.value.forEach((f) => s.delete(String(f.id)))
  else visibles.value.forEach((f) => s.add(String(f.id)))
  emit("update:seleccion", [...s])
}
</script>
