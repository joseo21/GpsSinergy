<template>
  <div class="relative shrink-0">
    <button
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
    <Teleport to="body" :disabled="!posicion">
    <div
      v-if="isOpen"
      ref="panel"
      class="z-50 w-[270px] max-w-[calc(100vw-16px)] overflow-hidden rounded-xl border border-[#d8dee8] bg-white shadow-2xl"
      :class="posicion ? 'fixed' : 'absolute right-0 top-[42px]'"
      :style="estiloFijo"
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

      <div class="max-h-[250px] overflow-auto p-2">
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
import { computed, onBeforeUnmount, watch } from "vue"

const props = defineProps({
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

const emit = defineEmits(["toggle", "reset", "tidy", "update-search", "toggle-column"])

const ANCHO = 270
const ALTO = 360
const estiloFijo = computed(() => {
  if (!props.posicion || typeof window === "undefined") return {}
  const x = Math.min(Math.max(8, props.posicion.x), window.innerWidth - Math.min(ANCHO, window.innerWidth - 16) - 8)
  const y = Math.min(Math.max(8, props.posicion.y), Math.max(8, window.innerHeight - ALTO - 8))
  return { left: `${x}px`, top: `${y}px`, zIndex: "var(--capa-menu-contextual)" }
})

// Esc y el clic afuera lo cierran (el que lo abre escucha `toggle`).
const alTeclado = (e) => { if (e.key === "Escape") emit("toggle") }
const alClicAfuera = () => emit("toggle")
const soltar = () => {
  window.removeEventListener("keydown", alTeclado)
  document.removeEventListener("pointerdown", alClicAfuera)
}
watch(() => props.isOpen, (abierto) => {
  soltar()
  if (abierto && typeof window !== "undefined") {
    window.addEventListener("keydown", alTeclado)
    // El clic que lo abrio no lo cierra: se escucha desde el siguiente.
    setTimeout(() => { if (props.isOpen) document.addEventListener("pointerdown", alClicAfuera) }, 0)
  }
})
onBeforeUnmount(soltar)
</script>
