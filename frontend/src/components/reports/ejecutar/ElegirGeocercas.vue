<!--
  LAS GEOCERCAS DEL INFORME, COMO LOS VEHICULOS (28-12-2026, asset-reports-6,
  decision de Jose): una tabla con buscador, filtro por grupo, «Mostrar todas /
  Solo elegidas», la casilla del encabezado para marcar las visibles y el
  contador «N de M seleccionadas». Sin elegir ninguna entran todas.

  Antes eran fichas sueltas: los grupos arriba y las geocercas debajo, con el
  buscador solo desde 12. Un grupo elegido en una programacion anterior se
  sigue mostrando como ficha, con su ×, para no perder ese dato.
-->
<template>
  <!-- Las columnas se acomodan al ancho de SU caja (@container): en «Opciones
       del informe» la columna es angosta aunque la pantalla sea ancha. -->
  <div class="@container/geocercas flex w-full flex-col gap-2" data-prueba="elegir-geocercas">
    <div class="flex flex-wrap items-center gap-2">
      <input
        v-model="busqueda"
        type="search"
        placeholder="Buscar geocerca"
        class="h-9 min-w-[160px] flex-1 rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] text-[#172033] outline-none placeholder:text-slate-400 focus:border-[#ff6600]"
        data-prueba="buscar-geocerca"
      />
      <select
        v-if="grupos.length"
        v-model="grupo"
        class="h-9 rounded-lg border border-[#d8dee8] bg-white px-2 text-[12px] text-[#102372] outline-none focus:border-[#ff6600]"
        aria-label="Grupo de geocercas"
        data-prueba="grupo-geocercas"
      >
        <option value="all">Todos los grupos</option>
        <option v-for="g in grupos" :key="g.id" :value="String(g.id)">{{ g.nombre }} ({{ g.cuantas }})</option>
      </select>
      <select
        v-model="mostrar"
        class="h-9 rounded-lg border border-[#d8dee8] bg-white px-2 text-[12px] text-[#102372] outline-none focus:border-[#ff6600]"
        aria-label="Mostrar"
        data-prueba="mostrar-geocercas"
      >
        <option value="todas">Mostrar todas</option>
        <option value="elegidas">Solo elegidas</option>
      </select>
    </div>

    <!--
      EN «PROGRAMAR» UN GRUPO SE ELIGE COMO GRUPO (`elegirGrupos`): una bodega
      que se agregue despues entra sola en la proxima corrida.
    -->
    <div v-if="elegirGrupos && grupos.length" class="flex flex-wrap gap-1.5" data-prueba="grupos-a-elegir">
      <label
        v-for="g in grupos"
        :key="`grupo-${g.id}`"
        class="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[10px] font-black transition"
        :class="gruposElegidos.map(String).includes(String(g.id)) ? 'border-[#ff6600] bg-[#fff7ed] text-[#102372]' : 'border-[#d8dee8] bg-white text-[#102372] hover:border-[#ff6600]'"
      >
        <input
          type="checkbox"
          class="h-3.5 w-3.5 accent-[#ff6600]"
          :checked="gruposElegidos.map(String).includes(String(g.id))"
          :data-prueba="`grupo-${g.id}`"
          @change="$emit('quitar-grupo', g.id)"
        />
        <span>Grupo {{ g.nombre }}</span>
        <span class="font-semibold text-slate-400">{{ g.cuantas }}</span>
      </label>
    </div>
    <div v-else-if="gruposElegidos.length" class="flex flex-wrap gap-1.5" data-prueba="grupos-elegidos">
      <span
        v-for="id in gruposElegidos"
        :key="`grupo-${id}`"
        class="inline-flex items-center gap-1.5 rounded-md border border-[#ff6600] bg-[#fff7ed] px-2.5 py-1 text-[10px] font-black text-[#102372]"
      >
        Grupo {{ nombreDeGrupo(id) }} (todas sus geocercas)
        <button type="button" class="font-black text-slate-500 hover:text-[#b32e2e]" :aria-label="`Quitar el grupo ${nombreDeGrupo(id)}`" @click="$emit('quitar-grupo', id)">×</button>
      </span>
    </div>

    <div class="max-h-64 min-h-0 overflow-auto rounded-xl border border-[#d8dee8] bg-white" data-prueba="tabla-geocercas">
      <table class="w-full border-collapse text-left text-[12px]">
        <thead class="sticky top-0 z-[1] bg-[#f6f8fb] text-[10px] font-bold uppercase tracking-[0.08em] text-slate-500">
          <tr>
            <th class="w-10 border-b border-[#e3e8f0] px-3 py-2">
              <input
                ref="casillaTodas"
                type="checkbox"
                class="h-4 w-4 accent-[#ff6600]"
                :checked="todasVisiblesElegidas"
                :disabled="!visibles.length"
                aria-label="Marcar todas las visibles"
                data-prueba="casilla-todas-geocercas"
                @change="alternarVisibles"
              />
            </th>
            <th class="border-b border-[#e3e8f0] px-3 py-2">Geocerca</th>
            <th class="hidden border-b border-[#e3e8f0] px-3 py-2 @xs/geocercas:table-cell">Tipo</th>
            <th class="hidden border-b border-[#e3e8f0] px-3 py-2 @md/geocercas:table-cell">Grupos</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="g in visibles"
            :key="g.id"
            class="cursor-pointer border-b border-[#eef1f6] last:border-b-0"
            :class="elegidas.has(String(g.id)) ? 'bg-[#fff4ea]' : 'hover:bg-[#f8fafc]'"
            data-prueba="fila-geocerca"
            @click="alternar(g.id)"
          >
            <td class="px-3 py-1.5" @click.stop>
              <input
                type="checkbox"
                class="h-4 w-4 accent-[#ff6600]"
                :checked="elegidas.has(String(g.id))"
                :aria-label="`Elegir ${g.nombre}`"
                :data-prueba="`geocerca-${g.id}`"
                @change="alternar(g.id)"
              />
            </td>
            <td class="px-3 py-1.5">
              <span class="block truncate font-bold text-[#102372]">{{ g.nombre }}</span>
              <span class="block truncate text-[11px] text-slate-500 @md/geocercas:hidden">{{ tipoDe(g) }}<template v-if="(g.grupos || []).length"> · {{ gruposDe(g) }}</template></span>
            </td>
            <td class="hidden whitespace-nowrap px-3 py-1.5 text-slate-600 @xs/geocercas:table-cell">{{ tipoDe(g) }}</td>
            <td class="hidden max-w-[220px] truncate px-3 py-1.5 text-slate-600 @md/geocercas:table-cell">{{ gruposDe(g) }}</td>
          </tr>
          <tr v-if="!visibles.length">
            <td colspan="4" class="px-3 py-6 text-center text-[12px] font-semibold text-slate-500">
              {{ !geocercas.length ? "Esta empresa no tiene geocercas: se dibujan en Flota → Geocercas." : mostrar === "elegidas" ? "Ninguna geocerca elegida." : "No hay geocercas que coincidan." }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="text-[11px] font-semibold text-slate-500" data-prueba="contador-geocercas">{{ contador }}</p>
  </div>
</template>

<script setup>
import { computed, ref, watchEffect } from "vue"

const props = defineProps({
  geocercas: { type: Array, default: () => [] },
  grupos: { type: Array, default: () => [] },
  seleccion: { type: Array, default: () => [] },
  gruposElegidos: { type: Array, default: () => [] },
  // En «Programar» los grupos se eligen como grupo; el evento alterna.
  elegirGrupos: { type: Boolean, default: false },
})
const emit = defineEmits(["update:seleccion", "quitar-grupo"])

const busqueda = ref("")
const grupo = ref("all")
const mostrar = ref("todas")
const casillaTodas = ref(null)

const elegidas = computed(() => new Set(props.seleccion.map(String)))
const nombresDeGrupo = computed(() => new Map(props.grupos.map((g) => [String(g.id), g.nombre])))
const nombreDeGrupo = (id) => nombresDeGrupo.value.get(String(id)) || String(id)
const gruposDe = (g) => (g.grupos || []).map(nombreDeGrupo).join(", ") || "—"
const tipoDe = (g) => `${g.tipo === "route" ? "Ruta" : "Área"}${g.activa === false ? " · desactivada" : ""}`

const visibles = computed(() => {
  const q = busqueda.value.trim().toLowerCase()
  return props.geocercas.filter((g) => {
    if (mostrar.value === "elegidas" && !elegidas.value.has(String(g.id))) return false
    if (grupo.value !== "all" && !(g.grupos || []).map(String).includes(grupo.value)) return false
    return !q || String(g.nombre || "").toLowerCase().includes(q)
  })
})
const elegidasVisibles = computed(() => visibles.value.filter((g) => elegidas.value.has(String(g.id))).length)
const todasVisiblesElegidas = computed(() => visibles.value.length > 0 && elegidasVisibles.value === visibles.value.length)
watchEffect(() => {
  if (casillaTodas.value) casillaTodas.value.indeterminate = elegidasVisibles.value > 0 && !todasVisiblesElegidas.value
})

const alternar = (id) => {
  const s = new Set(elegidas.value)
  s.has(String(id)) ? s.delete(String(id)) : s.add(String(id))
  emit("update:seleccion", [...s])
}
const alternarVisibles = () => {
  const s = new Set(elegidas.value)
  const marcar = !todasVisiblesElegidas.value
  for (const g of visibles.value) marcar ? s.add(String(g.id)) : s.delete(String(g.id))
  emit("update:seleccion", [...s])
}

const contador = computed(() => {
  const n = props.seleccion.length
  const total = props.geocercas.length
  if (!n && !props.gruposElegidos.length) return `Ninguna elegida: entran todas (${total})`
  return `${n} de ${total} ${total === 1 ? "seleccionada" : "seleccionadas"}${props.gruposElegidos.length ? ` · y ${props.gruposElegidos.length} ${props.gruposElegidos.length === 1 ? "grupo" : "grupos"}` : ""}`
})
</script>
