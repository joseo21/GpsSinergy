<template>
  <div class="relative shrink-0">
    <button
      ref="boton"
      type="button"
      class="flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-lg border bg-[#f8fafc] text-[#102372] transition hover:bg-white hover:text-[#FF6600]"
      :class="isOpen ? 'border-[#FF6600] bg-[#fff7ed] text-[#FF6600]' : 'border-[#d8dee8]'"
      :title="buttonTitle"
      data-prueba="boton-columnas"
      @pointerdown.stop
      @click.stop="$emit('toggle')"
    >
      <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" aria-hidden="true">
        <path
          d="M4.75 6.75h14.5L14 12.5v4.75l-4 1.75v-6.5L4.75 6.75Z"
          stroke="currentColor"
          stroke-width="2"
          stroke-linejoin="round"
        />
      </svg>
    </button>

    <!-- ABRIR DONDE SE HIZO CLIC (29-12-2026): con `posicion` (clic derecho en el
         encabezado, o mantener presionado en el telefono) el panel va al `body`,
         fijo junto al punto y dentro de la pantalla; sin ella, bajo el boton. -->
    <Teleport to="body" :disabled="!posicionUsada">
    <div
      v-if="isOpen"
      ref="panel"
      class="z-50 flex w-[270px] max-w-[calc(100vw-16px)] flex-col overflow-hidden rounded-xl border border-[#d8dee8] bg-white shadow-2xl"
      :class="posicionUsada ? 'fixed' : ['absolute right-0', haciaArriba ? 'bottom-[42px]' : 'top-[42px]']"
      :style="[estiloFijo, altoMaximo ? { maxHeight: `${altoMaximo}px` } : null]"
      data-prueba="panel-columnas"
      @click.stop
      @pointerdown.stop
      @contextmenu.prevent
    >
      <div class="border-b border-[#edf1f5] bg-[#f8fafc] px-3 py-2">
        <div class="flex items-center justify-between gap-2">
          <div class="min-w-0">
            <p class="truncate text-[10px] font-black uppercase tracking-[0.12em] text-[#102372]">
              {{ title }}
            </p>

            <p class="mt-0.5 text-[10px] font-semibold text-slate-500">
              {{ visibleColumns.length }} de {{ configurableColumns.length }} activas
            </p>
          </div>

          <div class="flex shrink-0 items-center gap-1">
            <button
              v-if="puedeSeleccionarTodas"
              type="button"
              class="cursor-pointer rounded-md px-2 py-1 text-[10px] font-black text-[#102372] transition hover:bg-white hover:text-[#FF6600] disabled:cursor-default disabled:text-slate-300"
              title="Muestra todas las columnas"
              data-prueba="columnas-todas"
              :disabled="visibleColumns.length >= configurableColumns.length"
              @click="$emit('select-all')"
            >
              Seleccionar todas
            </button>
            <button
              type="button"
              class="cursor-pointer rounded-md px-2 py-1 text-[10px] font-black text-[#102372] transition hover:bg-white hover:text-[#FF6600]"
              title="Devuelve el orden y el ancho originales sin cambiar que columnas estan activas"
              @click="$emit('tidy')"
            >
              Acomodar
            </button>

            <button
              type="button"
              class="cursor-pointer rounded-md px-2 py-1 text-[10px] font-black text-[#FF6600] transition hover:bg-white hover:text-[#102372]"
              title="Vuelve a las columnas predeterminadas"
              @click="$emit('reset')"
            >
              Restaurar
            </button>
          </div>
        </div>

        <div class="relative mt-2">
          <span
            class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
          >
            <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" aria-hidden="true">
              <path
                d="m20 20-4.35-4.35M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
              />
            </svg>
          </span>

          <input
            :value="search"
            type="text"
            placeholder="Buscar variable o columna..."
            class="h-8 w-full rounded-lg border border-[#d8dee8] bg-white pl-8 pr-7 text-[11px] font-semibold text-[#172033] outline-none placeholder:text-slate-400 focus:border-[#FF6600] focus:ring-2 focus:ring-[#FF6600]/10"
            @input="$emit('update-search', $event.target.value)"
          />

          <button
            v-if="search"
            type="button"
            class="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-[14px] leading-none text-slate-400 transition hover:text-[#FF6600]"
            @click="$emit('update-search', '')"
          >
            &times;
          </button>
        </div>
      </div>

      <div class="max-h-[250px] min-h-0 flex-1 overflow-auto p-2">
        <label
          v-for="column in filteredConfigurableColumns"
          :key="column.key"
          class="flex cursor-pointer items-center gap-2 rounded-lg border border-transparent px-2 py-1.5 text-[11px] font-bold text-slate-600 transition hover:border-[#FF6600]/30 hover:bg-[#fff7ed] hover:text-[#102372]"
          :class="column.locked ? 'opacity-80' : ''"
        >
          <input
            :checked="visibleColumnKeys.includes(column.key)"
            type="checkbox"
            :value="column.key"
            class="h-3.5 w-3.5 cursor-pointer accent-[#FF6600]"
            :disabled="column.locked"
            @change="$emit('toggle-column', column.key)"
          />

          <span class="min-w-0 flex-1 truncate">
            {{ column.label }}
          </span>

          <span
            v-if="column.locked"
            class="shrink-0 rounded-md bg-[#eef3ff] px-1.5 py-0.5 text-[9px] font-black text-[#102372]"
          >
            fija
          </span>
        </label>

        <div v-if="!filteredConfigurableColumns.length" class="px-2 py-5 text-center">
          <p class="text-[11px] font-black text-[#102372]">Sin columnas encontradas</p>

          <p class="mt-1 text-[10px] font-semibold text-slate-500">
            Prueba buscando por nombre de variable.
          </p>
        </div>
      </div>
    </div>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue"

const props = defineProps({
  // «Seleccionar todas» (30-12-2026, Itinerarios).
  puedeSeleccionarTodas: { type: Boolean, default: false },
  isOpen: {
    type: Boolean,
    default: false,
  },
  visibleColumns: {
    type: Array,
    default: () => [],
  },
  configurableColumns: {
    type: Array,
    default: () => [],
  },
  filteredConfigurableColumns: {
    type: Array,
    default: () => [],
  },
  visibleColumnKeys: {
    type: Array,
    default: () => [],
  },
  search: {
    type: String,
    default: "",
  },
  title: {
    type: String,
    default: "Columnas visibles",
  },
  buttonTitle: {
    type: String,
    default: "Filtrar columnas visibles",
  },
  /** { x, y } en la pantalla: el panel se abre ahi en vez de bajo el boton. */
  posicion: {
    type: Object,
    default: null,
  },
})

const emit = defineEmits(["toggle", "reset", "tidy", "update-search", "toggle-column", "select-all"])

/*
 * NUNCA CORTADO POR EL BORDE (29-12-2026, Itinerarios 3.5): se mide al abrir.
 * Si no cabe hacia abajo se abre hacia arriba; si tampoco, usa el lado con mas
 * lugar con alto maximo y la lista se desplaza adentro. Con `posicion`, lo
 * mismo alrededor del punto del clic.
 */
const ANCHO = 270
const MARGEN = 8
const panel = ref(null)
const haciaArriba = ref(false)
const altoMaximo = ref(0)
const yFija = ref(0)
/*
 * DESDE EL BOTON TAMBIEN VA FIJO Y AL `body` (30-12-2026): en Itinerarios el
 * boton queda cerca del borde izquierdo del panel y el menu, alineado a su
 * derecha, se cortaba contra el borde del contenedor y casi no se veia. Ahora
 * se ubica junto al boton y siempre dentro de la pantalla, igual que con el
 * clic derecho.
 */
const posicionDelBoton = ref(null)
const posicionUsada = computed(() => props.posicion || posicionDelBoton.value)
const estiloFijo = computed(() => {
  const posicion = posicionUsada.value
  if (!posicion || typeof window === "undefined") return {}
  const x = Math.min(Math.max(MARGEN, posicion.x), window.innerWidth - Math.min(ANCHO, window.innerWidth - 16) - MARGEN)
  return { left: `${x}px`, top: `${yFija.value}px`, zIndex: "var(--capa-menu-contextual)" }
})
const boton = ref(null)
const acomodar = async () => {
  altoMaximo.value = 0
  haciaArriba.value = false
  posicionDelBoton.value = null
  if (!props.posicion && boton.value && typeof window !== "undefined") {
    const r = boton.value.getBoundingClientRect()
    posicionDelBoton.value = { x: r.right - ANCHO, y: r.bottom + 6, arriba: r.top - 6 }
  }
  const posicion = posicionUsada.value
  yFija.value = posicion ? posicion.y : 0
  await nextTick()
  const el = panel.value
  if (!el || typeof window === "undefined") return
  const alto = el.scrollHeight
  const ancla = posicion
    ? { top: posicion.arriba ?? posicion.y, bottom: posicion.y }
    : (() => { const r = el.parentElement.getBoundingClientRect(); return { top: r.top, bottom: r.bottom + 6 } })()
  const abajo = window.innerHeight - ancla.bottom - MARGEN
  const arriba = ancla.top - MARGEN
  const subir = alto > abajo && arriba > abajo
  const lugar = subir ? arriba : abajo
  if (alto > lugar) altoMaximo.value = Math.max(160, lugar)
  if (posicion) yFija.value = subir ? Math.max(MARGEN, ancla.top - Math.min(alto, lugar)) : ancla.bottom
  else haciaArriba.value = subir
}

// Esc y el clic afuera lo cierran (el que lo abre escucha `toggle`).
const alTeclado = (e) => { if (e.key === "Escape") emit("toggle") }
const alClicAfuera = () => emit("toggle")
const soltar = () => {
  window.removeEventListener("keydown", alTeclado)
  document.removeEventListener("pointerdown", alClicAfuera)
}
watch(() => [props.isOpen, props.posicion], ([abierto]) => {
  soltar()
  if (abierto) acomodar()
  if (abierto && typeof window !== "undefined") {
    window.addEventListener("keydown", alTeclado)
    // El clic que lo abrio no lo cierra: se escucha desde el siguiente.
    setTimeout(() => { if (props.isOpen) document.addEventListener("pointerdown", alClicAfuera) }, 0)
  }
})
onBeforeUnmount(soltar)
</script>
