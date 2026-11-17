<template>
  <section class="rounded-xl border border-[#d8dee8] bg-white p-3">
    <header class="mb-2 flex items-center justify-between gap-2">
      <div class="min-w-0">
        <h4 class="text-[12px] font-black text-[#102372]">Qué puede ver</h4>

        <p class="mt-0.5 text-[10px] font-semibold text-slate-500">
          Poder ver geocercas o informes no dice cuáles. Acá se elige.
        </p>
      </div>
    </header>

    <div v-if="!scopableObjects.length" class="text-[11px] font-bold text-slate-500">
      No hay nada acotable en los módulos habilitados.
    </div>

    <article
      v-for="objeto in visibleObjects"
      :key="objeto.id"
      class="mb-2 rounded-lg border border-[#e6ebf2] bg-[#f8fafc] p-2.5 last:mb-0"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="min-w-0">
          <p class="text-[11px] font-black text-[#102372]">{{ objeto.name }}</p>

          <p class="mt-0.5 text-[10px] font-bold text-slate-500">
            {{ describe(objeto) }}
            <!--
              Decir dónde se aplica cada cosa importa: para geocercas el
              alcance es una barrera de datos, para las plantillas de
              fábrica es qué se le ofrece en pantalla.
            -->
            <span v-if="!objeto.enforcedByServer" class="text-slate-400">
              · sólo cambia lo que se le ofrece
            </span>
          </p>
        </div>

        <div class="flex shrink-0 items-center gap-1">
          <button
            v-for="opcion in scopeOptions"
            :key="opcion.id"
            type="button"
            class="h-7 rounded-md border px-2.5 text-[10px] font-black transition"
            :class="
              scopeOf(objeto).type === opcion.id
                ? 'border-[#ff6600] bg-[#fff7ed] text-[#c2410c]'
                : 'border-[#cfd8e6] bg-white text-slate-600 hover:border-[#ff6600]/60'
            "
            :disabled="!canManage"
            @click="$emit('update-object-scope-type', accessId, objeto.id, opcion.id)"
          >
            {{ opcion.label }}
          </button>
        </div>
      </div>

      <div v-if="scopeOf(objeto).type === selectedType" class="mt-2">
        <input
          v-model="search[objeto.id]"
          type="search"
          class="mb-1.5 h-8 w-full rounded-md border border-[#d8dee8] bg-white px-2.5 text-[11px] font-bold text-[#102372] outline-none placeholder:text-slate-400 focus:border-[#ff6600]"
          :placeholder="`Buscar en ${objeto.name.toLowerCase()}...`"
        />

        <div v-if="itemsOf(objeto).length" class="max-h-[168px] overflow-auto rounded-md bg-white">
          <label
            v-for="item in itemsOf(objeto)"
            :key="item.id"
            class="flex cursor-pointer items-center gap-2 border-b border-[#eef2f7] px-2 py-1.5 last:border-b-0 hover:bg-[#f8fafc]"
          >
            <input
              type="checkbox"
              class="h-3.5 w-3.5 accent-[#ff6600]"
              :checked="scopeOf(objeto).itemIds.includes(String(item.id))"
              :disabled="!canManage"
              @change="$emit('toggle-object-scope-item', accessId, objeto.id, String(item.id))"
            />

            <span class="truncate text-[11px] font-bold text-slate-700">{{ item.name }}</span>
          </label>
        </div>

        <p v-else class="px-1 py-2 text-[10px] font-bold text-slate-500">
          {{
            search[objeto.id] ? "Nada coincide con la búsqueda." : "Todavía no hay ninguno cargado."
          }}
        </p>
      </div>
    </article>
  </section>
</template>

<script setup>
import { computed, reactive } from "vue"

import {
  OBJECT_SCOPE_OPTIONS,
  OBJECT_SCOPE_TYPES,
  describeObjectScope,
  getObjectScope,
} from "../../utils/users/objectScopeUtils.js"

const props = defineProps({
  accessId: {
    type: String,
    default: "",
  },
  access: {
    type: Object,
    default: () => ({}),
  },
  scopableObjects: {
    type: Array,
    default: () => [],
  },
  itemsByObject: {
    type: Object,
    default: () => ({}),
  },
  canManage: {
    type: Boolean,
    default: false,
  },
})

defineEmits(["update-object-scope-type", "toggle-object-scope-item"])

const search = reactive({})
const scopeOptions = OBJECT_SCOPE_OPTIONS
const selectedType = OBJECT_SCOPE_TYPES.selected

/*
 * Solo se ofrece acotar lo que el usuario puede ver: elegir cuales
 * geocercas para alguien que no tiene el modulo de geocercas no decide
 * nada y solo llena la pantalla.
 */
const enabledModuleIds = computed(() => {
  return new Set(
    (props.access.modules || [])
      .filter((modulo) => modulo.enabled !== false)
      .map((modulo) => String(modulo.moduleId)),
  )
})

const visibleObjects = computed(() => {
  return props.scopableObjects.filter((objeto) => {
    return !objeto.moduleId || enabledModuleIds.value.has(String(objeto.moduleId))
  })
})

const scopeOf = (objeto) => getObjectScope(props.access, objeto.id)

const allItemsOf = (objeto) => props.itemsByObject[objeto.id] || []

const itemsOf = (objeto) => {
  const termino = String(search[objeto.id] || "")
    .trim()
    .toLowerCase()

  if (!termino) return allItemsOf(objeto)

  return allItemsOf(objeto).filter((item) => {
    return String(item.name || "")
      .toLowerCase()
      .includes(termino)
  })
}

const describe = (objeto) => describeObjectScope(scopeOf(objeto), allItemsOf(objeto).length)
</script>
