<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#f4f7fb]">
    <div class="shrink-0 border-b border-[#d8dee8] bg-white px-4 py-3">
      <div class="flex items-center justify-between gap-4">
        <div class="min-w-0">
          <h3 class="text-[14px] font-black text-[#102372]">Etiquetas</h3>

          <p class="mt-0.5 text-[10px] font-semibold text-slate-500">
            Organiza los activos mediante etiquetas.
          </p>
        </div>

        <button
          v-if="acciones.etiquetaCrear"
          type="button"
          class="flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-lg bg-[#FF6600] px-3.5 text-[10px] font-black text-white transition hover:bg-[#e95d00]"
          @click="openCreateModal"
        >
          <span class="text-[16px] font-medium leading-none">+</span>
          Nueva etiqueta
        </button>
      </div>
    </div>

    <div
      class="flex min-h-[42px] shrink-0 items-center justify-between gap-3 border-b border-[#e7ebf0] bg-[#f8fafc] px-4"
    >
      <div class="flex min-w-0 items-center gap-2">
        <p class="text-[10px] font-bold text-slate-500">
          {{ filteredAssetTags.length }}
          {{ filteredAssetTags.length === 1 ? "etiqueta" : "etiquetas" }}
        </p>

        <template v-if="normalizedAssetTagSearch">
          <span class="text-slate-300">-</span>

          <p class="truncate text-[9px] font-semibold text-slate-400">
            Resultados para "{{ search.trim() }}"
          </p>
        </template>
      </div>

      <p class="shrink-0 text-[9px] font-semibold text-slate-400">
        {{ availableAssetCount }}
        {{ availableAssetCount === 1 ? "activo disponible" : "activos disponibles" }}
      </p>
    </div>

    <!--
      LISTA Y DETALLE (paquete 5, 11-11-2026, diseño de Sebastian): las
      etiquetas a la izquierda y la elegida a la derecha, con sus activos
      asignados y un buscador. Antes la lista era todo: para saber que
      activos tenia una etiqueta habia que abrir el editor.
    -->
    <div class="min-h-0 flex-1 overflow-auto p-3">
      <p
        v-if="errorEtiqueta && !editorOpen"
        data-prueba="etiqueta-error-panel"
        class="mb-3 rounded-xl border border-[#fecaca] bg-[#fef2f2] p-3 text-[12px] font-bold text-[#b91c1c]"
      >
        {{ errorEtiqueta }}
      </p>
      <div class="grid gap-3 @3xl/panel:grid-cols-[minmax(260px,340px)_minmax(0,1fr)]">
      <div class="min-w-0">
      <div v-if="paginatedAssetTags.length" class="space-y-2">
        <article
          v-for="tag in paginatedAssetTags"
          :key="tag.id"
          :data-prueba="`etiqueta-${tag.id}`"
          role="button"
          tabindex="0"
          class="cursor-pointer rounded-xl border bg-white px-3.5 py-3 transition hover:border-[#bec8d8] hover:shadow-[0_4px_16px_rgba(15,23,42,0.05)]"
          :class="tagElegida?.id === tag.id ? 'border-[#102372] shadow-[inset_3px_0_0_#102372]' : 'border-[#d8dee8]'"
          @click="elegirTag(tag)"
          @keydown.enter="elegirTag(tag)"
        >
          <div class="flex items-center gap-3">
            <div
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eef3ff] text-[14px] font-black text-[#102372]"
            >
              #
            </div>

            <div class="min-w-0 flex-1">
              <div class="flex min-w-0 items-center gap-2">
                <h4 class="truncate text-[11px] font-black text-[#102372]">
                  {{ tag.name }}
                </h4>

                <span
                  class="shrink-0 rounded-full px-2 py-0.5 text-[8px] font-black"
                  :class="
                    tag.active !== false
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-500'
                  "
                >
                  {{ tag.active !== false ? "Activa" : "Inactiva" }}
                </span>
              </div>

              <p class="mt-0.5 text-[9px] font-black text-[#102372]">
                {{ getAssetTagAssetCount(tag.id) }}
                {{ getAssetTagAssetCount(tag.id) === 1 ? "activo asignado" : "activos asignados" }}
              </p>
            </div>

            <span class="shrink-0 text-[16px] text-slate-300" aria-hidden="true">›</span>
          </div>
        </article>
      </div>

      <div
        v-else
        class="flex min-h-[260px] items-center justify-center rounded-xl border border-dashed border-[#cbd5e1] bg-white p-6 text-center"
      >
        <div class="max-w-[280px]">
          <div
            class="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#eef3ff] text-[18px] font-black text-[#102372]"
          >
            #
          </div>

          <p class="mt-3 text-[12px] font-black text-[#102372]">
            {{ assetTags.length ? "No encontramos etiquetas" : "Aun no hay etiquetas" }}
          </p>

          <p class="mt-1 text-[10px] font-semibold leading-4 text-slate-500">
            {{
              assetTags.length
                ? "Prueba utilizando otro termino de busqueda."
                : "Crea una etiqueta para comenzar a organizar tus activos."
            }}
          </p>

          <button
            v-if="!assetTags.length && acciones.etiquetaCrear"
            type="button"
            class="mt-4 h-9 cursor-pointer rounded-lg bg-[#FF6600] px-4 text-[10px] font-black text-white transition hover:bg-[#e95d00]"
            @click="openCreateModal"
          >
            Crear primera etiqueta
          </button>
        </div>
      </div>
      </div>

      <aside
        v-if="tagElegida"
        data-prueba="etiqueta-detalle"
        class="min-w-0 rounded-xl border border-[#d8dee8] bg-white"
      >
        <header class="flex flex-wrap items-start gap-3 border-b border-[#edf1f5] px-4 py-3">
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="m-0 truncate text-[17px] font-black text-[#102372]">{{ tagElegida.name }}</h3>
              <span
                class="rounded-full px-2 py-0.5 text-[10px] font-black"
                :class="tagElegida.active !== false ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'"
              >{{ tagElegida.active !== false ? "Activa" : "Inactiva" }}</span>
            </div>
            <p class="m-0 mt-0.5 text-[12px] font-semibold text-slate-500">
              {{ activosDeLaElegida.length }}
              {{ activosDeLaElegida.length === 1 ? "activo asignado" : "activos asignados" }}
            </p>
          </div>
          <button
            v-if="acciones.etiquetaEditar"
            type="button"
            data-prueba="etiqueta-editar"
            class="h-9 rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-black text-[#102372] transition hover:border-[#102372]"
            @click="openEditModal(tagElegida)"
          >
            Editar
          </button>
          <button
            v-if="acciones.etiquetaBorrar"
            type="button"
            data-prueba="etiqueta-eliminar"
            class="h-9 rounded-lg border border-red-200 bg-white px-3 text-[12px] font-black text-red-600 transition hover:bg-red-50"
            @click="handleDeleteAssetTag(tagElegida)"
          >
            Eliminar
          </button>
        </header>

        <div class="p-4">
          <label class="relative block">
            <span class="sr-only">Buscar en los activos de la etiqueta</span>
            <input
              v-model="busquedaDeActivos"
              type="search"
              data-prueba="etiqueta-buscar-activo"
              placeholder="Buscar por nombre, patente o modelo…"
              class="h-9 w-full rounded-lg border border-[#cfd8e6] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none placeholder:text-slate-400 focus:border-[#ff6600]"
            />
          </label>

          <div class="mt-3 overflow-hidden rounded-lg border border-[#edf1f5]">
            <div class="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.8fr)] gap-2 bg-[#f8fafc] px-3 py-2 text-[11px] font-bold text-slate-500">
              <span>Activo</span><span>Detalle</span><span>Tipo</span>
            </div>
            <div
              v-for="activo in activosVisiblesDeLaElegida"
              :key="activo.id"
              class="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.8fr)] gap-2 border-t border-[#edf1f5] px-3 py-2 text-[12px]"
            >
              <span class="truncate font-black text-[#102372]">{{ getAssetDisplayName(activo) }}</span>
              <span class="truncate font-semibold text-slate-500">{{ getAssetSecondaryLabel(activo) || "—" }}</span>
              <span class="truncate font-semibold text-slate-500">{{ getAssetTypeLabel(activo) || "—" }}</span>
            </div>
            <p v-if="!activosVisiblesDeLaElegida.length" class="m-0 border-t border-[#edf1f5] p-4 text-center text-[12px] font-semibold text-slate-500">
              {{ activosDeLaElegida.length ? "Ningún activo de esta etiqueta coincide con la búsqueda." : "Esta etiqueta todavía no tiene activos." }}
            </p>
          </div>
        </div>
      </aside>
      </div>
    </div>

    <div
      v-if="filteredAssetTags.length"
      class="flex min-h-[48px] shrink-0 items-center justify-between gap-3 border-t border-[#d8dee8] bg-white px-4"
    >
      <p class="text-[9px] font-semibold text-slate-400">
        Mostrando
        {{ firstVisibleTagNumber }}-{{ lastVisibleTagNumber }} de {{ filteredAssetTags.length }}
      </p>

      <div v-if="totalPages > 1" class="flex items-center gap-1">
        <button
          type="button"
          class="flex h-7 w-7 items-center justify-center rounded-lg border border-[#d8dee8] bg-white text-[14px] font-bold text-[#102372] transition hover:border-[#102372] disabled:cursor-not-allowed disabled:opacity-30"
          :disabled="currentPage <= 1"
          @click="previousPage"
        >
          &lt;
        </button>

        <div
          class="flex h-7 min-w-[58px] items-center justify-center rounded-lg bg-[#eef3ff] px-2 text-[9px] font-black text-[#102372]"
        >
          {{ currentPage }} / {{ totalPages }}
        </div>

        <button
          type="button"
          class="flex h-7 w-7 items-center justify-center rounded-lg border border-[#d8dee8] bg-white text-[14px] font-bold text-[#102372] transition hover:border-[#102372] disabled:cursor-not-allowed disabled:opacity-30"
          :disabled="currentPage >= totalPages"
          @click="nextPage"
        >
          &gt;
        </button>
      </div>
    </div>

    <FleetAssetTagModal
      :open="editorOpen"
      :mode="editorMode"
      :tag-name="editorAssetTagName"
      :assets="editorAssetCatalog"
      :selected-asset-ids="editorSelectedAssetIds"
      :guardando="guardandoEtiqueta"
      :error="errorEtiqueta"
      @close="closeEditor"
      @save="handleSaveAssetTag"
    />
  </div>
</template>

<script setup>
import { useRoute } from "vue-router"
import { useAccionesPermitidas } from "../../../composables/auth/useAccionesPermitidas.js"
import { computed, markRaw, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue"

import FleetAssetTagModal from "./FleetAssetTagModal.vue"

const TAGS_PER_PAGE = 6
const TAG_INDEX_REFRESH_INTERVAL_MS = 1000

const props = defineProps({
  activos: {
    type: Array,
    default: () => [],
  },
  allActivos: {
    type: Array,
    default: () => [],
  },
  assetTags: {
    type: Array,
    default: () => [],
  },
  canManageAssetTags: {
    type: Boolean,
    default: false,
  },
  search: {
    type: String,
    default: "",
  },
})

const emit = defineEmits(["create-asset-tag", "update-asset-tag", "delete-asset-tag"])

const currentPage = ref(1)

const editorOpen = ref(false)
const editorMode = ref("create")
const editingAssetTagId = ref(null)
const editorAssetTagName = ref("")
const editorAssetCatalog = shallowRef([])
const editorSelectedAssetIds = shallowRef([])

const assetTagAssetCounts = shallowRef(new Map())

let tagIndexRefreshTimer = null
let tagIndexRefreshPending = false

const normalizeValue = (value) => {
  return String(value ?? "").trim()
}

const normalizeSearchValue = (value) => {
  return normalizeValue(value).toLowerCase()
}

const normalizeAssetTagIds = (assetTagIds) => {
  if (!Array.isArray(assetTagIds)) return []

  return [...new Set(assetTagIds.map((tagId) => normalizeValue(tagId)).filter(Boolean))]
}

const sourceActivos = computed(() => {
  return props.allActivos.length ? props.allActivos : props.activos
})

const availableAssetCount = computed(() => {
  return sourceActivos.value.length
})

const getAssetDisplayName = (activo) => {
  return (
    normalizeValue(activo?.displayName) ||
    normalizeValue(activo?.name) ||
    normalizeValue(activo?.nombre) ||
    normalizeValue(activo?.patente) ||
    normalizeValue(activo?.plate) ||
    `Activo ${normalizeValue(activo?.id)}`
  )
}

const getAssetSecondaryLabel = (activo) => {
  const values = [
    activo?.patente || activo?.plate,
    activo?.imei,
    activo?.trackerModelLabel || activo?.trackerModel,
  ]
    .map((value) => normalizeValue(value))
    .filter(Boolean)

  return [...new Set(values)].join(" - ")
}

const getAssetTypeLabel = (activo) => {
  return normalizeValue(activo?.vehicleType || activo?.assetType || activo?.tipo || activo?.type)
}

const buildEditorAssetCatalog = () => {
  const activosById = new Map()

  sourceActivos.value.forEach((activo) => {
    const id = normalizeValue(activo?.id)

    if (!id || activosById.has(id)) return

    const displayName = getAssetDisplayName(activo)
    const secondaryLabel = getAssetSecondaryLabel(activo)
    const typeLabel = getAssetTypeLabel(activo)
    const assetTagIds = normalizeAssetTagIds(activo?.assetTagIds)

    activosById.set(
      id,
      markRaw({
        id,
        displayName,
        secondaryLabel,
        typeLabel,
        assetTagIds,
        searchText: normalizeSearchValue(
          [
            displayName,
            secondaryLabel,
            typeLabel,
            activo?.patente,
            activo?.plate,
            activo?.imei,
            activo?.trackerModel,
            activo?.trackerModelLabel,
          ]
            .filter(Boolean)
            .join(" "),
        ),
      }),
    )
  })

  editorAssetCatalog.value = markRaw(Array.from(activosById.values()))
}

const rebuildAssetTagIndexes = () => {
  const counts = new Map()
  const processedAssetIds = new Set()

  sourceActivos.value.forEach((activo) => {
    const assetId = normalizeValue(activo?.id)

    if (!assetId || processedAssetIds.has(assetId)) return

    processedAssetIds.add(assetId)

    normalizeAssetTagIds(activo?.assetTagIds).forEach((tagId) => {
      counts.set(tagId, (counts.get(tagId) || 0) + 1)
    })
  })

  assetTagAssetCounts.value = counts
}

const scheduleAssetTagIndexRefresh = () => {
  if (tagIndexRefreshTimer !== null) {
    tagIndexRefreshPending = true
    return
  }

  tagIndexRefreshTimer = setTimeout(() => {
    tagIndexRefreshTimer = null

    rebuildAssetTagIndexes()

    if (tagIndexRefreshPending) {
      tagIndexRefreshPending = false
      scheduleAssetTagIndexRefresh()
    }
  }, TAG_INDEX_REFRESH_INTERVAL_MS)
}

const getAssetTagAssetCount = (tagId) => {
  return assetTagAssetCounts.value.get(normalizeValue(tagId)) || 0
}

/*
 * LA ELEGIDA (paquete 5, 11-11-2026). Arranca en la primera de la lista
 * y sigue a la busqueda: si la elegida deja de coincidir, se pasa a la
 * primera que coincide en vez de mostrar una etiqueta que la lista ya no
 * tiene.
 */
const tagElegidaId = ref("")
const busquedaDeActivos = ref("")
const tagElegida = computed(() => {
  const lista = filteredAssetTags.value
  return lista.find((t) => normalizeValue(t.id) === tagElegidaId.value) || lista[0] || null
})
const elegirTag = (tag) => {
  tagElegidaId.value = normalizeValue(tag?.id)
  busquedaDeActivos.value = ""
}
const activosDeLaElegida = computed(() => {
  const id = normalizeValue(tagElegida.value?.id)
  if (!id) return []
  const vistos = new Set()
  return sourceActivos.value.filter((activo) => {
    const aid = normalizeValue(activo?.id)
    if (!aid || vistos.has(aid)) return false
    vistos.add(aid)
    return normalizeAssetTagIds(activo?.assetTagIds).includes(id)
  })
})
const activosVisiblesDeLaElegida = computed(() => {
  const q = normalizeSearchValue(busquedaDeActivos.value)
  if (!q) return activosDeLaElegida.value
  return activosDeLaElegida.value.filter((activo) =>
    normalizeSearchValue(`${getAssetDisplayName(activo)} ${getAssetSecondaryLabel(activo)} ${getAssetTypeLabel(activo)}`).includes(q))
})

/* Crear, editar y borrar son tres permisos en la API: `utils/auth/accionesPermitidas.js`. */
const rutaActual = useRoute()
const acciones = useAccionesPermitidas(computed(() => String(rutaActual.params.empresaId || "")))

const normalizedAssetTagSearch = computed(() => {
  return normalizeSearchValue(props.search)
})

const filteredAssetTags = computed(() => {
  const term = normalizedAssetTagSearch.value

  if (!term) return props.assetTags

  return props.assetTags.filter((tag) => {
    return normalizeSearchValue(tag?.name).includes(term)
  })
})

const totalPages = computed(() => {
  return Math.max(1, Math.ceil(filteredAssetTags.value.length / TAGS_PER_PAGE))
})

const paginatedAssetTags = computed(() => {
  const start = (currentPage.value - 1) * TAGS_PER_PAGE

  return filteredAssetTags.value.slice(start, start + TAGS_PER_PAGE)
})

const firstVisibleTagNumber = computed(() => {
  if (!filteredAssetTags.value.length) return 0

  return (currentPage.value - 1) * TAGS_PER_PAGE + 1
})

const lastVisibleTagNumber = computed(() => {
  return Math.min(currentPage.value * TAGS_PER_PAGE, filteredAssetTags.value.length)
})

const previousPage = () => {
  if (currentPage.value <= 1) return

  currentPage.value -= 1
}

const nextPage = () => {
  if (currentPage.value >= totalPages.value) return

  currentPage.value += 1
}

const resetEditor = () => {
  editorMode.value = "create"
  editingAssetTagId.value = null
  editorAssetTagName.value = ""
  editorAssetCatalog.value = []
  editorSelectedAssetIds.value = []
}

const openCreateModal = () => {
  if (!props.canManageAssetTags) return

  resetEditor()
  buildEditorAssetCatalog()

  editorMode.value = "create"
  editorOpen.value = true
}

const openEditModal = (tag) => {
  if (!props.canManageAssetTags) return

  resetEditor()
  buildEditorAssetCatalog()

  const tagId = normalizeValue(tag?.id)

  editorMode.value = "edit"
  editingAssetTagId.value = tagId
  editorAssetTagName.value = normalizeValue(tag?.name)

  editorSelectedAssetIds.value = editorAssetCatalog.value
    .filter((activo) => {
      return activo.assetTagIds.includes(tagId)
    })
    .map((activo) => activo.id)

  editorOpen.value = true
}

const closeEditor = () => {
  editorOpen.value = false
  resetEditor()
}

/*
 * GUARDAR ESPERA LA RESPUESTA (11-11-2026): el editor se cierra solo si
 * salio bien. Si fallo la etiqueta o algun activo, queda abierto con lo
 * escrito y el motivo, para corregir o reintentar.
 */
const guardandoEtiqueta = ref(false)
const errorEtiqueta = ref("")

const alResultado = (resultado) => {
  guardandoEtiqueta.value = false
  scheduleAssetTagIndexRefresh()
  if (resultado?.ok) {
    errorEtiqueta.value = ""
    closeEditor()
    return
  }
  errorEtiqueta.value = resultado?.mensaje || "No se pudo guardar."
  // Una etiqueta NUEVA que se creo y fallo al asignar ya existe: el
  // reintento tiene que editarla, no crear otra con el mismo nombre.
  if (resultado?.creada) closeEditor()
}

// Abrir el editor de nuevo limpia el aviso anterior.
watch(editorOpen, (abierto) => {
  if (abierto) errorEtiqueta.value = ""
})

const handleSaveAssetTag = ({ name, assetIds }) => {
  if (!props.canManageAssetTags) return

  guardandoEtiqueta.value = true
  errorEtiqueta.value = ""

  if (editorMode.value === "create") {
    emit("create-asset-tag", { name, assetIds, onResultado: alResultado })
    return
  }

  if (!editingAssetTagId.value) return

  emit("update-asset-tag", {
    id: editingAssetTagId.value,
    changes: { name },
    assetIds,
    onResultado: alResultado,
  })
}

const handleDeleteAssetTag = (tag) => {
  if (!props.canManageAssetTags) return

  const tagId = normalizeValue(tag?.id)

  emit("delete-asset-tag", tagId)

  const nextCounts = new Map(assetTagAssetCounts.value)

  nextCounts.delete(tagId)

  assetTagAssetCounts.value = nextCounts

  if (editorOpen.value && editingAssetTagId.value === tagId) {
    closeEditor()
  }
}

watch(normalizedAssetTagSearch, () => {
  currentPage.value = 1
})

watch(totalPages, (nextTotalPages) => {
  if (currentPage.value > nextTotalPages) {
    currentPage.value = nextTotalPages
  }
})

watch(sourceActivos, () => {
  scheduleAssetTagIndexRefresh()
})

watch(
  () =>
    props.assetTags
      .map((tag) => normalizeValue(tag?.id))
      .filter(Boolean)
      .join("|"),
  () => {
    scheduleAssetTagIndexRefresh()

    if (!editorOpen.value || editorMode.value !== "edit" || !editingAssetTagId.value) {
      return
    }

    const editingTagExists = props.assetTags.some((tag) => {
      return normalizeValue(tag?.id) === editingAssetTagId.value
    })

    if (!editingTagExists) {
      closeEditor()
    }
  },
)

onMounted(() => {
  rebuildAssetTagIndexes()
})

onBeforeUnmount(() => {
  if (tagIndexRefreshTimer !== null) {
    clearTimeout(tagIndexRefreshTimer)
    tagIndexRefreshTimer = null
  }
})
</script>
