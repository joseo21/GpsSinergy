<template>
  <div v-if="enabled" ref="raizDelBuscador">
    <form class="relative" @submit.prevent="abrir">
      <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/45">
        <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" aria-hidden="true">
          <path
            d="m20 20-4.35-4.35M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
          />
        </svg>
      </span>

      <input
        v-model="globalSearchQuery"
        type="search"
        autocomplete="off"
        :placeholder="globalSearchPlaceholder"
        class="global-search-input h-10 w-full rounded-xl border border-white/10 bg-white/[0.06] pl-9 pr-20 text-sm font-semibold text-white outline-none transition placeholder:text-white/40 focus:border-[#ff6600] focus:bg-white/[0.09] focus:ring-2 focus:ring-[#ff6600]/20"
        data-prueba="buscador-global"
        @focus="openDropdown"
        @input="openDropdown"
        @keydown.down.prevent="mover(1)"
        @keydown.up.prevent="mover(-1)"
        @keydown.esc.prevent="closeSearchPanel"
      />

      <!--
        SIN «ABRIR» (28-12-2026, search-1): Enter y el clic en un resultado
        hacen lo mismo (`queAbrir`). «Limpiar» con texto, como su diseño.
      -->
      <button
        v-if="globalSearchQuery"
        type="button"
        class="absolute right-2.5 top-1/2 -translate-y-1/2 rounded px-2 py-1 text-xs font-semibold text-white/70 transition hover:bg-white/10 hover:text-white"
        aria-label="Limpiar busqueda"
        data-prueba="buscador-global-limpiar"
        @click="clearGlobalSearch"
      >
        Limpiar
      </button>
    </form>

    <transition
      enter-active-class="transition duration-160 ease-out"
      enter-from-class="opacity-0 translate-y-1 scale-[0.98]"
      enter-to-class="opacity-100 translate-y-0 scale-100"
      leave-active-class="transition duration-120 ease-in"
      leave-from-class="opacity-100 translate-y-0 scale-100"
      leave-to-class="opacity-0 translate-y-1 scale-[0.98]"
      @before-enter="emit('before-open')"
      @before-leave="emit('before-close')"
      @after-leave="emit('after-close')"
    >
      <div
        v-show="isOpen"
        class="global-search-panel absolute left-0 right-0 top-[46px] z-50 overflow-hidden rounded-lg border border-white/15 bg-[#1b2532] text-white shadow-xl"
        data-prueba="buscador-global-panel"
        @click.stop
        @pointerdown.stop
      >
        <div class="flex items-center justify-between gap-3 border-b border-white/10 px-3 py-2">
          <div class="min-w-0">
            <p class="text-[10px] font-black uppercase tracking-[0.16em] text-white/45">
              Busqueda global
            </p>
            <span class="text-[10px] font-black text-[#ff6600]">
              {{ globalSearchResults.length }} resultados
            </span>
          </div>

        </div>

        <!-- «BUSCAR EN» COMO DESPLEGABLE (28-12-2026), como su diseño. -->
        <div class="search-filter">
          <label for="global-search-category">Buscar en</label>
          <select
            id="global-search-category"
            data-prueba="buscador-global-tipo"
            :value="globalSearchType"
            @change="selectGlobalSearchType($event.target.value)"
          >
            <option v-for="typeOption in tiposDisponibles" :key="typeOption.value" :value="typeOption.value">{{ typeOption.label }}</option>
          </select>
        </div>

        <p v-if="operacionalCargando || operacionalError" role="status" class="px-3 py-2 text-[11px] text-white/65">
          {{ operacionalCargando ? "Buscando OT y licencias..." : operacionalError }}
        </p>
        <div class="max-h-[330px] overflow-auto p-2">
          <button
            v-for="(result, indice) in displayedGlobalSearchResults"
            :key="result.id"
            :ref="(el) => (filasDeResultados[indice] = el)"
            type="button"
            data-prueba="buscador-global-resultado"
            :aria-selected="indice === resaltado ? 'true' : 'false'"
            class="group grid w-full grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-2 py-2 text-left transition hover:bg-white/10"
            :class="indice === resaltado ? 'bg-white/10' : isActiveCompany(result) ? 'bg-[#ff6600]/15' : ''"
            @mouseenter="resaltado = indice"
            @click="openGlobalSearchResult(result)"
          >
            <span
              class="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-[10px] font-black text-white group-hover:bg-[#ff6600]"
            >
              {{ getGlobalSearchResultInitial(result) }}
            </span>

            <span class="min-w-0">
              <span class="block truncate text-[12px] font-black text-white">
                {{ result.title || result.name }}
              </span>
              <span class="mt-0.5 block truncate text-[10px] font-semibold text-white/50">
                {{ result.subtitle || result.meta || "Sin detalle" }}
              </span>
            </span>

            <span
              class="shrink-0 rounded-md border border-white/10 px-2 py-1 text-[9px] font-black text-white/65 group-hover:border-[#ff6600]/40 group-hover:text-white"
            >
              {{ result.typeLabel || getCompanyStatusLabel(result.status) }}
            </span>
          </button>

          <div v-if="!displayedGlobalSearchResults.length" class="px-3 py-7 text-center">
            <p class="text-[12px] font-black text-white" data-prueba="buscador-global-vacio">
              {{ globalSearchQuery.trim() ? `Sin resultados para «${globalSearchQuery.trim()}»` : "Sin resultados" }}
            </p>
            <p class="mt-1 text-[10px] font-semibold text-white/45">
              {{ globalSearchEmptyMessage }}
            </p>
          </div>
        </div>
      </div>
    </transition>
  </div>
</template>

<script setup>
import { elegirEmpresa } from "../../composables/empresa/empresaElegida.js"
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue"
import { useRouter } from "vue-router"

import { useReportTemplates } from "../../composables/reports/useReportTemplates.js"
import { moverResaltado, queAbrir } from "../../utils/search/queAbrir.js"

import {
  globalSearchTypeOptions,
  useAppHeaderGlobalSearchState,
} from "../../composables/layout/useAppHeaderGlobalSearchState.js"
import { useGlobalSearch } from "../../composables/search/useGlobalSearch.js"
import { getCompanyInitials, getCompanyStatusLabel } from "../../utils/companies/companyUtils.js"

const props = defineProps({
  enabled: {
    type: Boolean,
    default: false,
  },
  isOpen: {
    type: Boolean,
    default: false,
  },
  activeCompanyId: {
    type: [String, Number],
    default: "",
  },
  auditRecords: {
    type: Array,
    default: () => [],
  },
  canAccessFunction: {
    type: Function,
    default: null,
  },
  canAccessModule: {
    type: Function,
    default: null,
  },
  companies: {
    type: Array,
    default: () => [],
  },
  getAccessibleCompanyEntryPath: {
    type: Function,
    default: null,
  },
  reportTypes: {
    type: Array,
    default: () => [],
  },
  users: {
    type: Array,
    default: () => [],
  },
  visibleAssets: {
    type: Array,
    default: () => [],
  },
  workspaces: {
    type: Array,
    default: () => [],
  },
})

const emit = defineEmits(["open", "close", "before-open", "before-close", "after-close"])

const router = useRouter()

const openDropdown = () => {
  emit("open")
}

// CERRAR AL TOCAR AFUERA (28-12-2026, search-1, como su diseño): antes habia
// un boton «Cerrar». Esc sigue cerrando.
const raizDelBuscador = ref(null)
const cerrarSiTocaAfuera = (evento) => {
  if (props.isOpen && raizDelBuscador.value && !raizDelBuscador.value.contains(evento.target)) emit("close")
}
onMounted(() => document.addEventListener("pointerdown", cerrarSiTocaAfuera))
onBeforeUnmount(() => document.removeEventListener("pointerdown", cerrarSiTocaAfuera))

const {
  globalSearchType,
  globalSearchQuery,
  debouncedGlobalSearchQuery,
  globalSearchPlaceholder,
  globalSearchEmptyMessage,
  selectGlobalSearchType,
  clearGlobalSearch,
  confirmarBusqueda,
} = useAppHeaderGlobalSearchState({
  openDropdown,
})

const activeCompanyId = computed(() => props.activeCompanyId)
const auditRecords = computed(() => props.auditRecords)
const companies = computed(() => props.companies)
const reportTypes = computed(() => props.reportTypes)
const users = computed(() => props.users)
const visibleAssets = computed(() => props.visibleAssets)
const workspaces = computed(() => props.workspaces)

const canAccessFunction = (...args) => {
  return typeof props.canAccessFunction === "function" ? props.canAccessFunction(...args) : false
}

const canAccessModule = (...args) => {
  return typeof props.canAccessModule === "function" ? props.canAccessModule(...args) : false
}

const getAccessibleCompanyEntryPath = (...args) => {
  return typeof props.getAccessibleCompanyEntryPath === "function"
    ? props.getAccessibleCompanyEntryPath(...args)
    : ""
}

// Los informes de la biblioteca, para abrir UNO listo para ejecutar.
const { reportTemplates } = useReportTemplates()

/*
 * OT Y LICENCIAS (28-12-2026, search-1): de la API y de la empresa elegida,
 * solo con el permiso de cada modulo y solo cuando la busqueda las necesita
 * (2 letras o el tipo elegido). Sin el permiso, el tipo no se ofrece.
 */
const puedeVerOT = computed(() => Boolean(props.activeCompanyId) && canAccessFunction("maintenance-view", String(props.activeCompanyId), "view"))
const puedeVerConductores = computed(() => Boolean(props.activeCompanyId) && canAccessFunction("drivers-view", String(props.activeCompanyId), "view"))
const tiposDisponibles = computed(() => globalSearchTypeOptions.filter((t) =>
  (t.value !== "order" || puedeVerOT.value) && (t.value !== "driver" || puedeVerConductores.value)))
const operacional = shallowRef({ empresaId: "", ordenes: [], conductores: [] })
const operacionalCargando = ref(false)
const operacionalError = ref("")
let pedidoOperacional = 0
let operacionalDe = ""
watch(
  [() => props.isOpen && props.enabled, () => String(props.activeCompanyId || ""), puedeVerOT, puedeVerConductores,
    () => debouncedGlobalSearchQuery.value.trim().length >= 2 || ["order", "driver"].includes(globalSearchType.value)],
  async ([abierto, empresa, ot, conductores, hace]) => {
    if (!abierto || !hace || !empresa || (!ot && !conductores)) return
    const firma = `${empresa}|${ot}|${conductores}`
    if (firma === operacionalDe) return
    const pedido = ++pedidoOperacional
    operacionalCargando.value = true
    operacionalError.value = ""
    try {
      const { traerDatosOperacionales } = await import("../../services/search/datosOperacionalesDeBusqueda.js")
      const r = await traerDatosOperacionales({ empresaId: empresa, puedeVerOT: ot, puedeVerConductores: conductores })
      if (pedido !== pedidoOperacional) return
      operacional.value = r
      operacionalDe = firma
      if (r.errores.length) operacionalError.value = `No se pudieron consultar: ${r.errores.join(" y ")}.`
    } catch {
      if (pedido === pedidoOperacional) operacionalError.value = "No se pudieron consultar las OT ni las licencias."
    } finally {
      if (pedido === pedidoOperacional) operacionalCargando.value = false
    }
  },
  { immediate: true },
)
// Al cambiar de empresa, lo de la anterior ya no vale.
watch(() => props.activeCompanyId, () => {
  operacional.value = { empresaId: "", ordenes: [], conductores: [] }
  operacionalDe = ""
})

const { globalSearchResults } = useGlobalSearch({
  activeCompanyId,
  auditRecords,
  canAccessFunction,
  canAccessModule,
  companies,
  getAccessibleCompanyEntryPath,
  query: debouncedGlobalSearchQuery,
  reportTypes,
  reportTemplates,
  typeFilter: globalSearchType,
  users,
  visibleAssets,
  workspaces,
  operationalRecords: operacional,
})

const displayedGlobalSearchResults = computed(() => {
  return globalSearchResults.value
})

const closeSearchPanel = () => {
  emit("close")

  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur()
  }
}

const getGlobalSearchResultInitial = (result) => {
  if (result?.type === "company") {
    return getCompanyInitials(result.title || result.name)
  }

  return String(result?.typeLabel || result?.title || "?")
    .charAt(0)
    .toUpperCase()
}

// Ir a OTRA empresa desde el buscador es elegirla: se recuerda para el
// próximo ingreso (17-12-2026, `elegirEmpresa`).
const recordarSiEsOtraEmpresa = (path) => {
  const id = String(path || "").match(/^\/app\/([^/]+)/)?.[1] || ""
  if (id && id !== String(props.activeCompanyId || "")) elegirEmpresa(id)
}

const openGlobalSearchResult = (result) => {
  if (!result?.path) return

  emit("close")
  recordarSiEsOtraEmpresa(result.path)
  router.push(result.path)
}

/*
 * «ABRIR» Y ENTER (11-12-2026), con la regla de `utils/search/queAbrir.js`:
 * el resaltado; si no, el unico; si hay varios, la pantalla del tipo
 * filtrada por el texto; si no hay ninguno, nada. Hasta esa fecha abrian
 * SIEMPRE el primero de la lista.
 */
const resaltado = ref(-1)
const filasDeResultados = []
watch(displayedGlobalSearchResults, () => {
  resaltado.value = -1
})
const mover = (paso) => {
  emit("open")
  resaltado.value = moverResaltado(resaltado.value, displayedGlobalSearchResults.value.length, paso)
  nextTick(() => filasDeResultados[resaltado.value]?.scrollIntoView?.({ block: "nearest" }))
}
const abrir = async () => {
  const elegido = resaltado.value
  confirmarBusqueda()
  await nextTick()
  // Si confirmar cambio la lista, el resaltado anterior ya no es de ESTA.
  const path = queAbrir({
    resultados: displayedGlobalSearchResults.value,
    resaltado: resaltado.value === -1 ? -1 : elegido,
    tipoFiltro: globalSearchType.value,
    consulta: globalSearchQuery.value,
    empresaActual: String(props.activeCompanyId || ""),
  })
  // Varios sin elegir (search-0, 29-12-2026): se muestran en el panel, con el
  // texto como esta, sin cambiar de modulo ni elegir el primero.
  if (!path) {
    if (displayedGlobalSearchResults.value.length) emit("open")
    return
  }
  emit("close")
  recordarSiEsOtraEmpresa(path)
  router.push(path)
}

const isActiveCompany = (result) => {
  if (result?.type !== "company") return false

  return String(props.activeCompanyId || "") === String(result?.sourceId || result?.id || "")
}
</script>

<style scoped>
/* SUS ESTILOS (28-12-2026, search-1, del diseño de Sebastián). */
.global-search-input::-webkit-search-cancel-button { display: none; }
.global-search-panel { letter-spacing: 0; }
.search-filter { display: flex; align-items: center; gap: 12px; padding: 10px 16px; border-bottom: 1px solid #ffffff1a; background: #17212d; }
.search-filter label { flex-shrink: 0; color: #a9b6c6; font-size: 12px; }
.search-filter select { min-width: 0; flex: 1; height: 34px; border: 1px solid #ffffff26; border-radius: 4px; background: #263240; padding: 0 10px; color: #edf2f7; font-size: 12px; color-scheme: dark; }
.search-filter select:focus-visible { outline: 2px solid #ff6600; outline-offset: 2px; }
.global-search-panel [data-prueba="buscador-global-resultado"] { min-height: 62px; border-radius: 4px; }
.global-search-panel [role="status"] { color: #a9b6c6; }
</style>
