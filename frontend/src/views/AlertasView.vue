<!--
  LA BANDEJA DE ALERTAS CON LOS ARCHIVOS DE SEBASTIÁN (vista previa el 18-11-2026,
  LA bandeja desde el 19-11-2026; `/alertas-previa` redirige aca).

  Su `AlarmsView` y sus `AlarmList`, `AlarmDetailPanel`, `AlarmFilters` y
  `AlarmAttentionForm` (en `components/bandeja/`) TAL CUAL; lo que cambia es
  la FUENTE DE DATOS y nada del motor:

    los GRUPOS          los arma el SERVIDOR (`/api/alertas/grupos`: un
                        vehiculo, una regla, un dia) y su paginador pide
                        cada pagina al servidor; su repo agrupaba un mock
                        en el navegador. `utils/bandeja/grupoComoAlarma.js`
                        traduce, con las frases de `alertaTextos.js`
    BUSCAR y FECHA      los filtros de la API (`buscar`, `periodo`), dentro
                        del filtro unico: «atender todas» atiende lo que la
                        lista muestra y nada mas
    la TIRA             el resumen del servidor (`/api/alertas/resumen`)
    ATENDER             nuestras cuatro acciones con la consecuencia que
                        manda el servidor; varias piden confirmacion aparte.
                        Su seleccion de grupos atiende las alertas
                        PENDIENTES de esos grupos (por id); y se suma
                        «Atender todas las del filtro», que la bandeja
                        actual ya tenia
    lo que NO se puede  «Reabrir» (la API no lo tiene) y el selector de
                        Empresa (la bandeja va por la empresa de la
                        direccion) no se muestran; sin permiso de reglas no
                        hay «Las reglas»
    la HORA en 24 h     y en hora de Chile
    la CAPA RESPONSIVA

  Solo el administrador de plataforma, hasta que el usuario la apruebe.
-->
<template>
  <section class="bandeja-previa h-full min-h-0 bg-[#f4f7fb] text-slate-900">
    <div class="grid h-full min-h-0 grid-rows-[auto_1fr]">
      <header class="inbox-header shrink-0 px-4 pb-3 pt-3 xl:px-5">
        <div class="inbox-heading">
          <h1 class="sr-only">Bandeja de alertas</h1>
          <div class="inbox-tabs" role="tablist" aria-label="Estado de atencion">
            <button
              v-for="tab in inboxTabs"
              :key="tab.id"
              type="button"
              role="tab"
              :aria-selected="inboxTab === tab.id"
              :class="{ selected: inboxTab === tab.id }"
              :data-prueba="`pestana-${tab.id}`"
              @click="inboxTab = tab.id"
            >
              {{ tab.label }}
            </button>
          </div>
          <RouterLink v-if="rulesPath" class="inbox-rules" :to="rulesPath"
            >Las reglas</RouterLink
          >
        </div>
        <dl class="inbox-metrics">
          <div>
            <dt>Sin iniciar</dt>
            <dd data-prueba="tira-sin-iniciar">{{ cl(inboxSummary.unattended) }}</dd>
          </div>
          <div>
            <dt>En curso</dt>
            <dd>{{ cl(inboxSummary.inProgress) }}</dd>
          </div>
          <!--
            NO ES «HOY» (19-11-2026): el servidor cuenta las EMITIDAS en las
            ultimas 24 horas, de cualquier estado. El filtro de fecha, en
            cambio, es por el dia de Chile en que OCURRIERON. Son dos
            preguntas, y cada rotulo dice la suya.
          -->
          <div title="Alertas emitidas en las últimas 24 horas, de cualquier estado">
            <dt>Últimas 24 h</dt>
            <dd data-prueba="tira-24h">{{ cl(inboxSummary.today) }}</dd>
          </div>
          <div class="inbox-oldest">
            <dt>Mas antigua</dt>
            <dd>
              {{ oldestLabel }}
            </dd>
          </div>
          <div title="Alertas que se supieron tarde">
            <dt>Con atraso</dt>
            <dd data-prueba="resumen-tarde">{{ cl(inboxSummary.overdue) }}</dd>
          </div>
        </dl>
        <p v-if="hayFiltro" class="inbox-metrics-filtro" data-prueba="tira-con-filtro">
          Sin iniciar, En curso y Con atraso: con el filtro
        </p>
        <div v-if="equipoFiltrado" class="inbox-vehicle-filter">
          <span data-prueba="filtro-equipo">
            Un solo vehículo{{ patenteFiltrada ? `: ${patenteFiltrada}` : "" }}
            <button type="button" title="Ver todos los vehículos" aria-label="Ver todos los vehículos" @click="sacarFiltroDeEquipo">×</button>
          </span>
        </div>
        <AlarmFilters
          class="inbox-header-filters"
          hide-status
          hide-company
          :search-term="searchTerm"
          :type-options="TIPOS_DE_ALERTA"
          :selected-type="tipoFiltro"
          :selected-status="selectedStatus"
          :selected-company-id="selectedCompanyId"
          :selected-date-range="selectedDateRange"
          :status-options="statusFilterOptions"
          :company-options="companyOptions"
          :date-range-options="dateRangeOptions"
          with-dates
          :fecha-desde="fechaDesde"
          :fecha-hasta="fechaHasta"
          :date-error="errorDeFecha"
          with-export
          :exporting="exportando"
          :can-export="inboxEpisodeCount > 0 && !errorDeFecha"
          @update:search-term="searchTerm = $event"
          @update:selected-type="tipoFiltro = $event"
          @update:selected-status="selectedStatus = $event"
          @update:selected-company-id="selectedCompanyId = $event"
          @update:selected-date-range="elegirAtajo"
          @update:fecha-desde="escribirFecha('desde', $event)"
          @update:fecha-hasta="escribirFecha('hasta', $event)"
          @clear-filters="clearFilters"
          @export="exportarExcel"
        />

        <div v-if="alarmsWriteError" role="alert" class="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700">{{ alarmsWriteError }}</div>
        <div
          v-if="feedbackMessage && !alarmsWriteError"
          class="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-black text-emerald-700"
        >
          {{ feedbackMessage }}
        </div>

      </header>

      <main
        class="inbox-main min-h-0 overflow-hidden px-4 pb-4 xl:px-5"
        :class="{ 'inbox-showing-detail': selectedAlarm }"
      >
        <div class="inbox-layout grid h-full min-h-0 gap-3 xl:grid-cols-[minmax(0,1fr)_400px]">
          <section ref="listPane" class="inbox-list-pane flex min-h-0 flex-col gap-3">
            <div class="flex min-h-0 flex-1 flex-col gap-2">
              <div ref="selectionToolbar" class="inbox-selection">
                <span data-prueba="cuenta-bandeja"
                  >{{ cl(totalGroups) }} {{ totalGroups === 1 ? "grupo" : "grupos" }} ·
                  {{ cl(inboxEpisodeCount) }} {{ inboxEpisodeCount === 1 ? "alerta" : "alertas" }}</span
                >
                <!--
                  NINGUNA REGLA ACTIVA (20-11-2026): la bandeja no recibe nada
                  nuevo y se dice. En ESTA linea y no en una fila propia: una
                  fila mas le quitaba un grupo a la vista a 1.440 (quedaban 4).
                -->
                <span
                  v-if="resumen.reglasActivas === 0"
                  class="inbox-none-active"
                  role="status"
                  data-prueba="sin-reglas-activas"
                  >Ninguna regla activa: no se emiten alertas.</span
                >
                <div>
                  <button
                    v-if="canAttendTab"
                    type="button"
                    data-prueba="atender-seleccion"
                    :disabled="!selectedGroupKeys.length"
                    @click="attendSelected"
                  >
                    Atender seleccion ({{ selectedGroupKeys.length }})
                  </button>
                  <!--
                    TODAS LAS DEL FILTRO, que la bandeja actual ya tenia: dice
                    CUANTAS antes de abrir, y el formulario lo repite.
                  -->
                  <button
                    v-if="canAttendFilter && inboxEpisodeCount > 1"
                    type="button"
                    data-prueba="atender-todas"
                    @click="beginAttention('filter')"
                  >
                    Atender todas ({{ inboxEpisodeCount }})
                  </button>
                </div>
              </div>
              <p v-if="loadError" role="alert" class="inbox-error">{{ loadError }}</p>
              <AlarmList
                :rows="pagedRows"
                :selected-alarm-id="selectedAlarmId"
                :selected-group-keys="selectedGroupKeys"
                :can-select="canAttendTab"
                :empty-title="loading ? 'Cargando alertas…' : emptyText.titulo"
                :empty-detail="loading ? '' : emptyText.detalle"
                @toggle-group="toggleGroup"
                @toggle-all="(todas) => (todas ? selectAllGroups() : (selectedGroupKeys = []))"
                @select-alarm="selectAlarm"
              />
              <div ref="paginationToolbar" class="inbox-pagination">
                <span
                  >{{ totalGroups ? (inboxPage - 1) * inboxPageSize + 1 : 0 }}-{{
                    Math.min(inboxPage * inboxPageSize, totalGroups)
                  }}
                  de {{ totalGroups }} grupos</span
                >
                <div>
                  <label class="inbox-page-size">
                    Por pagina
                    <select v-model="pageSizeChoice" aria-label="Grupos por pagina">
                      <option v-for="size in TAMANOS_DE_PAGINA" :key="size" :value="String(size)">
                        {{ size }}
                      </option>
                    </select>
                  </label>
                  <button
                    type="button"
                    aria-label="Pagina anterior"
                    :disabled="inboxPage <= 1"
                    @click="inboxPage--"
                  >
                    <SvgIcon name="chevron-left" /></button
                  ><span>{{ inboxPage }} / {{ inboxPageCount }}</span
                  ><button
                    type="button"
                    aria-label="Pagina siguiente"
                    :disabled="inboxPage >= inboxPageCount"
                    @click="inboxPage++"
                  >
                    <SvgIcon name="chevron-right" />
                  </button>
                </div>
              </div>
            </div>
          </section>

          <div class="min-h-0" :class="selectedAlarm ? 'inbox-detail-container' : 'hidden xl:flex'">
            <AlarmDetailPanel
              class="w-full"
              :alarm="selectedAlarm"
              :can-manage="canAttendTab"
              :attention-count="attentionCount"
              :attention-options="attentionOptions"
              :saving="saving"
              :error="attentionError"
              :attending="attentionMode !== ''"
              :recorrido="recorridoDeLaElegida"
              @begin-attention="beginAttention('single')"
              @cancel-attention="cancelAttention"
              @close="clearSelectedAlarm"
              @attend-alarm="handleAttention"
            />
          </div>
        </div>
      </main>
    </div>
  </section>
</template>

<script setup>
import { TIPOS_DE_ALERTA } from "../utils/alertas/tiposDeAlerta.js"
import { claveDePersona } from "../services/storage/claveDePersona.js"
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from "vue"
import { RouterLink, useRoute, useRouter } from "vue-router"

import AlarmDetailPanel from "../components/bandeja/AlarmDetailPanel.vue"
import AlarmFilters from "../components/bandeja/AlarmFilters.vue"
import AlarmList from "../components/bandeja/AlarmList.vue"
import SvgIcon from "../components/icons/SvgIcon.vue"
import { useAccionesPermitidas } from "../composables/auth/useAccionesPermitidas.js"
import { useAccessControl } from "../composables/auth/useAccessControl.js"
import { cargarResumenDeAlertas, useAlertas } from "../composables/alertas/useAlertas.js"
import { useDebouncedValue } from "../composables/ui/useDebouncedValue.js"
import { atenderVarias, traerAlertas, traerGruposDeAlertas, traerResumenConFiltro } from "../services/alertas/alertasService.js"
import { ATAJOS as ATAJOS_DE_FECHA, atajoDeLasFechas, errorDelPeriodo, fechasDelAtajo } from "../utils/bandeja/periodoDeLaBandeja.js"
import { exportarAlertasExcel } from "../services/alertas/alertasExcel.js"
import { buscarEnCacheCompartido } from "../services/location/sharedGeocodeCache.js"
import { ACCIONES, vacioDeLaBandeja } from "../utils/alertas/alertaTextos.js"
import { grupoComoAlarma } from "../utils/bandeja/grupoComoAlarma.js"

const route = useRoute()
const router = useRouter()

/*
 * UN SOLO VEHICULO (`?equipo=`, 19-11-2026): es como llega la marca del
 * contador del mapa. Su diseño no lo tenia y la bandeja actual si; sin
 * esto, reemplazarla rompia ese camino. El id viaja DESNUDO (regla de los
 * ids): `?equipo=asset-6` daba cero alertas en silencio.
 */
/* Los numeros en formato chileno (16-12-2026): «1.070», no «1070». */
const cl = (n) => Number(n || 0).toLocaleString("es-CL")
const equipoFiltrado = computed(() => String(route.query.equipo || "").replace(/^asset-/, ""))
// El vehiculo filtrado se nombra como en Flota (`equipo`); la patente si no.
const patenteFiltrada = computed(() => {
  const g = grupos.value.find((x) => String(x.equipoId) === equipoFiltrado.value)
  return g?.equipo || g?.patente || ""
})
const sacarFiltroDeEquipo = () => {
  const { equipo, ...resto } = route.query
  router.replace({ query: resto })
}
const companyId = computed(() => String(route.params.empresaId || ""))

const { resumen, acciones, cargarAcciones } = useAlertas()
const { accessibleCompanies } = useAccessControl()

// «Las reglas» solo para quien las puede configurar (`assets-manage:edit`).
const permitidas = useAccionesPermitidas(companyId)
const rulesPath = computed(() =>
  companyId.value && permitidas.value.configurarReglas
    ? `/app/${companyId.value}/configuracion/alertas`
    : "",
)

/*
 * «VER RECORRIDO»: Flota → Itinerarios con el vehiculo y el DIA de la alerta
 * (el dia de Chile del grupo), y la alerta marcada cuando es una sola. El
 * equipo viaja DESNUDO, igual que `?equipo=` de esta misma pantalla.
 */
const recorridoDeLaElegida = computed(() => {
  const alarma = selectedAlarm.value
  const g = alarma?.grupo
  const equipo = String(g?.equipoId || alarma?.alerta?.equipoId || "").replace(/^asset-/, "")
  const dia = g?.dia || String(alarma?.alerta?.inicio || "").slice(0, 10)
  if (!permitidas.value.verRecorrido || !companyId.value || !equipo || !/^\d{4}-\d{2}-\d{2}$/.test(dia)) return null
  return {
    path: `/app/${companyId.value}/activos`,
    query: { ver: "itinerario", equipo, fecha: dia, ...(alarma?.alerta?.id ? { alerta: String(alarma.alerta.id) } : {}) },
  }
})

const companyName = computed(
  () => (accessibleCompanies.value || []).find((c) => String(c.id) === companyId.value)?.name || "",
)

// ── SUS CINCO PESTAÑAS, con nuestro estado ─────────────────────────────
const inboxTabs = [
  { id: "unattended", label: "Sin iniciar", estado: "sin_atender" },
  { id: "in-progress", label: "En curso", estado: "en_curso" },
  { id: "attended", label: "Atendidas", estado: "cerrada" },
  { id: "all", label: "Todas", estado: "" },
  // Las historicas solo aca: no piden atencion y no se atienden.
  { id: "historical", label: "Historicas", estado: "", historicas: true },
]
// DESDE UNA NOTIFICACION DE LA CAMPANA (30-12-2026): `?pestana=` elige la
// pestaña del estado de la alerta y `?grupo=` (vehiculo|regla|dia) la abre.
const inboxTab = ref(inboxTabs.some((t) => t.id === route.query.pestana) ? String(route.query.pestana) : "unattended")
const tabActual = computed(() => inboxTabs.find((t) => t.id === inboxTab.value) || inboxTabs[0])
// Atendidas ya estan cerradas y las historicas no se atienden: ahi no hay
// casillas ni botones de atender (un boton que no haria nada no aparece).
const canAttendTab = computed(() => !["attended", "historical"].includes(inboxTab.value))
// «Atender todas» solo donde la cuenta de la lista es la de las que se
// atenderian: en «Todas» entran tambien las ya atendidas.
const canAttendFilter = computed(() => ["unattended", "in-progress"].includes(inboxTab.value))

// ── LA TIRA, del servidor ─────────────────────────────────────────────
/* CON FILTRO (16-12-2026, decision del usuario): Sin iniciar, En curso y Con
 * atraso siguen al filtro de fecha, busqueda y vehiculo; «Últimas 24 h» y «Más
 * antigua» son de la bandeja entera. El resumen compartido con la campana no
 * se toca: el filtrado se pide aparte. */
// El tipo de alerta (28-12-2026): uno del catalogo, o «all».
const tipoFiltro = ref("all")
const tipoDelFiltro = computed(() => (tipoFiltro.value && tipoFiltro.value !== "all" ? tipoFiltro.value : undefined))
const hayFiltro = computed(() => Boolean(fechaDesde.value || fechaHasta.value || debouncedSearchTerm.value.trim() || equipoFiltrado.value || tipoDelFiltro.value))
const conFiltro = ref(null)
const inboxSummary = computed(() => {
  const f = hayFiltro.value && conFiltro.value ? conFiltro.value : null
  return {
    unattended: (f ? f.sinAtender : resumen.value.sinAtender) || 0,
    inProgress: (f ? f.enCurso : resumen.value.enCurso) || 0,
    today: resumen.value.hoy || 0,
    overdue: (f ? f.tarde : resumen.value.tarde) || 0,
  }
})
let pedidoDeResumen = 0
const cargarResumenConFiltro = async () => {
  if (!hayFiltro.value || errorDeFecha.value) { conFiltro.value = null; return }
  const este = ++pedidoDeResumen
  try {
    const r = await traerResumenConFiltro(companyId.value, {
      buscar: debouncedSearchTerm.value.trim() || undefined, equipo: equipoFiltrado.value || undefined,
      fechaDesde: fechaDesde.value || undefined, fechaHasta: fechaHasta.value || undefined,
      tipo: tipoDelFiltro.value,
    })
    if (este === pedidoDeResumen) conFiltro.value = r?.conFiltro || null
  } catch {
    if (este === pedidoDeResumen) conFiltro.value = null
  }
}
const oldestLabel = computed(() => {
  const s = Number(resumen.value.masViejaS)
  if (!Number.isFinite(s) || s <= 0) return "-"
  const minutes = Math.floor(s / 60)
  if (minutes < 60) return `${minutes} min`
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h`
  return `${Math.floor(minutes / 1440)} dias`
})

// ── LOS FILTROS: buscar y fecha, que viajan a la API ──────────────────
const searchTerm = ref("")
const selectedStatus = ref("all")
const selectedCompanyId = ref("all")
const selectedDateRange = ref("all")
const statusFilterOptions = []
const companyOptions = []
/*
 * EL FILTRO DE FECHA (16-12-2026, decision del usuario): atajos que llenan
 * Desde y Hasta, y los dos campos a mano. Por el dia de Chile en que OCURRIO
 * la alerta (no cuando se emitio), con «Hasta» entero; ver
 * `utils/bandeja/periodoDeLaBandeja.js`. Antes eran tres periodos fijos.
 */
const fechaDesde = ref("")
const fechaHasta = ref("")
const dateRangeOptions = computed(() =>
  ATAJOS_DE_FECHA.filter((a) => a.id !== "personalizado" || selectedDateRange.value === "personalizado"))
const errorDeFecha = computed(() => errorDelPeriodo(fechaDesde.value, fechaHasta.value))
const elegirAtajo = (atajo) => {
  if (atajo === "personalizado") return
  const f = fechasDelAtajo(atajo)
  fechaDesde.value = f.desde
  fechaHasta.value = f.hasta
  selectedDateRange.value = atajo
}
const escribirFecha = (cual, valor) => {
  if (cual === "desde") fechaDesde.value = valor || ""
  else fechaHasta.value = valor || ""
  selectedDateRange.value = atajoDeLasFechas(fechaDesde.value, fechaHasta.value)
}
const debouncedSearchTerm = useDebouncedValue(searchTerm, 250)
const clearFilters = () => {
  tipoFiltro.value = "all"
  searchTerm.value = ""
  elegirAtajo("all")
}

// El filtro con que se pide la lista ES el que usa «atender todas».
const filtro = computed(() => ({
  estado: tabActual.value.historicas ? "" : tabActual.value.estado,
  historicas: tabActual.value.historicas ? "solo" : "no",
  buscar: debouncedSearchTerm.value.trim() || undefined,
  fechaDesde: fechaDesde.value || undefined,
  fechaHasta: fechaHasta.value || undefined,
  equipo: equipoFiltrado.value || undefined,
  tipo: tipoDelFiltro.value,
}))

// ── LAS PAGINAS: su paginador, pidiendo cada pagina al servidor ───────
const inboxPage = ref(1)
/*
 * CUANTOS GRUPOS POR PAGINA (19-11-2026, pedido del usuario): 10, 20, 50 o
 * 100, con 20 por defecto, y la lista se desplaza en su panel. Su
 * «Automatico» calculaba cuantos entraban SIN desplazar y tenia un tope de
 * 4: con 442 grupos eran 221 paginas de 2. Se saco.
 *
 * La eleccion se recuerda EN ESTE NAVEGADOR (`localStorage`): es una
 * comodidad de quien mira, no un dato. Si el almacenamiento no esta --una
 * ventana privada, los datos borrados-- vuelve a 20 sin romper nada.
 */
const TAMANOS_DE_PAGINA = [10, 20, 50, 100]
const TAMANO_POR_DEFECTO = 20
const CLAVE_TAMANO = "sinergy.bandeja.porPagina"
const tamanoGuardado = () => {
  try {
    const n = Number(window.localStorage.getItem(claveDePersona(CLAVE_TAMANO)))
    return TAMANOS_DE_PAGINA.includes(n) ? n : TAMANO_POR_DEFECTO
  } catch {
    return TAMANO_POR_DEFECTO
  }
}
const pageSizeChoice = ref(String(tamanoGuardado()))
const inboxPageSize = computed(() => Number(pageSizeChoice.value) || TAMANO_POR_DEFECTO)
watch(pageSizeChoice, (valor) => {
  try {
    window.localStorage.setItem(claveDePersona(CLAVE_TAMANO), String(valor))
  } catch {
    /* sin almacenamiento: se usa igual, solo no se recuerda */
  }
})
const listPane = ref(null)
const selectionToolbar = ref(null)
const paginationToolbar = ref(null)

// Los grupos de la pagina y sus totales; se reemplazan enteros.
const grupos = shallowRef([])
const totalGroups = ref(0)
const inboxEpisodeCount = ref(0)
const loading = ref(false)
const loadError = ref("")
const direcciones = shallowRef(new Map())
const miembros = shallowRef(new Map())

const inboxPageCount = computed(() => Math.max(1, Math.ceil(totalGroups.value / inboxPageSize.value)))

let pedido = 0
const loadPage = async () => {
  const este = ++pedido
  loading.value = true
  loadError.value = ""
  try {
    const r = await traerGruposDeAlertas({
      empresaId: companyId.value,
      ...filtro.value,
      pagina: inboxPage.value - 1,
      limite: inboxPageSize.value,
    })
    if (este !== pedido) return
    grupos.value = r?.grupos || []
    totalGroups.value = Number(r?.grupos_total) || 0
    inboxEpisodeCount.value = Number(r?.alertas_total) || 0
    resolverDirecciones(grupos.value)
  } catch (e) {
    if (este !== pedido) return
    loadError.value = e?.message || "No se pudieron cargar las alertas"
    grupos.value = []
    totalGroups.value = 0
    inboxEpisodeCount.value = 0
  } finally {
    if (este === pedido) loading.value = false
  }
}

// LA DIRECCION del inicio, del cache compartido de la plataforma: lo que no
// esta queda encolado y aparece la proxima vez.
const resolverDirecciones = async (lista) => {
  const coords = lista
    .map((g) => grupoComoAlarma(g).posicion)
    .filter(Boolean)
  if (!coords.length) return
  const halladas = await buscarEnCacheCompartido(coords)
  if (halladas.size) direcciones.value = new Map([...direcciones.value, ...halladas])
}

const visibleRows = computed(() =>
  grupos.value.map((g) =>
    grupoComoAlarma(g, {
      empresa: companyName.value,
      direcciones: direcciones.value,
      filtroDeEstado: filtro.value.estado,
    }),
  ),
)
const pagedRows = visibleRows

watch([inboxTab, debouncedSearchTerm, fechaDesde, fechaHasta, equipoFiltrado, tipoFiltro], () => {
  cargarResumenConFiltro()
  if (errorDeFecha.value) return
  cancelAttention()
  selectedGroupKeys.value = []
  selectedAlarmId.value = ""
  if (inboxPage.value !== 1) inboxPage.value = 1
  else loadPage()
})
watch([inboxPage, inboxPageSize], () => loadPage())
watch(pageSizeChoice, () => {
  inboxPage.value = 1
})
watch(inboxPageCount, (count) => {
  inboxPage.value = Math.min(inboxPage.value, count)
})

// El texto de la lista vacia, el de la bandeja actual: cada pestaña dice lo suyo.
const emptyText = computed(() =>
  vacioDeLaBandeja({
    filtro: tabActual.value.historicas ? "historicas" : tabActual.value.estado,
    reglasActivas: resumen.value.reglasActivas === null ? 1 : resumen.value.reglasActivas,
    unVehiculo: !!equipoFiltrado.value,
  }),
)

// ── LA SELECCION y EL DETALLE ─────────────────────────────────────────
const selectedGroupKeys = ref([])
const selectedAlarmId = ref("")
const toggleGroup = (key) => {
  selectedGroupKeys.value = selectedGroupKeys.value.includes(key)
    ? selectedGroupKeys.value.filter((item) => item !== key)
    : [...selectedGroupKeys.value, key]
}
const selectAllGroups = () => {
  selectedGroupKeys.value = visibleRows.value.map((group) => group.groupKey)
}

// Los episodios de un grupo de varias, al elegirlo.
const cargarMiembros = async (fila) => {
  if (!fila || fila.cuantas <= 1 || miembros.value.has(fila.groupKey)) return
  const g = fila.grupo
  const lista = await traerAlertas({
    empresaId: companyId.value,
    equipo: g.equipoId,
    regla: g.reglaId,
    dia: g.dia,
    historicas: filtro.value.historicas === "solo" ? "solo" : "todas",
    limite: 1000,
  }).catch(() => [])
  miembros.value = new Map([...miembros.value, [fila.groupKey, lista || []]])
}

const selectedAlarm = computed(() => {
  const fila = visibleRows.value.find((row) => row.id === selectedAlarmId.value)
  if (!fila) return null
  return { ...fila, groupMembers: miembros.value.get(fila.groupKey) || [] }
})

const selectAlarm = (id) => {
  cancelAttention()
  selectedAlarmId.value = id
  cargarMiembros(visibleRows.value.find((row) => row.id === id))
}
// El grupo pedido por la direccion se abre UNA vez, cuando llega su fila.
let grupoPedido = String(route.query.grupo || "")
watch(() => route.query.grupo, (g) => { grupoPedido = String(g || "") })
watch(() => route.query.pestana, (p) => { if (inboxTabs.some((t) => t.id === p)) inboxTab.value = String(p) })
watch(visibleRows, (filas) => {
  if (!grupoPedido) return
  const fila = filas.find((row) => row.groupKey === grupoPedido)
  if (!fila) return
  grupoPedido = ""
  selectAlarm(fila.id)
})
const clearSelectedAlarm = () => {
  cancelAttention()
  selectedAlarmId.value = ""
}

// ── ATENDER ───────────────────────────────────────────────────────────
// Las cuatro acciones de la API, con lo que le dejan a la alerta.
const attentionOptions = computed(() =>
  Object.entries(ACCIONES).map(([id, info]) => {
    const deja = acciones.value.find((a) => a.id === id)?.dejaRotulo
    return { id, label: info.rotulo, consequence: deja ? `Quedan ${deja}` : "" }
  }),
)

// 'single' la elegida (sus pendientes); 'bulk' los grupos marcados; 'filter'
// todas las del filtro, con el MISMO filtro que la lista.
const attentionMode = ref("")
const saving = ref(false)
const attentionError = ref("")
const feedbackMessage = ref("")
const alarmsWriteError = ref("")
let feedbackTimeoutId = null

const pendientesDe = (fila) => (fila ? (fila.cuantas === 1 ? (fila.attentionState !== "attended" ? 1 : 0) : fila.pendientes) : 0)
const attentionCount = computed(() => {
  if (attentionMode.value === "filter") return inboxEpisodeCount.value
  if (attentionMode.value === "bulk") {
    return visibleRows.value
      .filter((row) => selectedGroupKeys.value.includes(row.groupKey))
      .reduce((n, row) => n + pendientesDe(row), 0)
  }
  return pendientesDe(selectedAlarm.value)
})

const cancelAttention = () => {
  attentionMode.value = ""
  attentionError.value = ""
}
const beginAttention = (mode) => {
  if (!canAttendTab.value) return
  if (mode !== "single" && !selectedAlarmId.value && visibleRows.value.length) {
    // El formulario vive en el panel de detalle, como en su diseño.
    selectedAlarmId.value = visibleRows.value[0].id
  }
  attentionError.value = ""
  attentionMode.value = mode
}
const attendSelected = () => {
  const primera = visibleRows.value.find((row) => selectedGroupKeys.value.includes(row.groupKey))
  if (!primera) return
  selectedAlarmId.value = primera.id
  beginAttention("bulk")
}

// Los ids PENDIENTES de unos grupos: una alerta suelta viaja en el grupo; los
// de varias se piden.
const idsPendientes = async (filas) => {
  const ids = []
  for (const fila of filas) {
    if (fila.cuantas === 1) {
      if (fila.alerta && fila.alerta.estado !== "cerrada") ids.push(fila.alerta.id)
      continue
    }
    await cargarMiembros(fila)
    for (const a of miembros.value.get(fila.groupKey) || []) {
      if (a.estado !== "cerrada" && !a.historica) ids.push(a.id)
    }
  }
  return ids
}

const showFeedback = (message) => {
  feedbackMessage.value = message
  if (feedbackTimeoutId) window.clearTimeout(feedbackTimeoutId)
  feedbackTimeoutId = window.setTimeout(() => {
    feedbackMessage.value = ""
    feedbackTimeoutId = null
  }, 2400)
}

const handleAttention = async ({ action, note } = {}) => {
  if (!canAttendTab.value || !attentionMode.value || saving.value) return
  saving.value = true
  attentionError.value = ""
  try {
    let resultado
    if (attentionMode.value === "filter") {
      resultado = await atenderVarias({
        empresaId: companyId.value,
        todasDelFiltro: true,
        estado: filtro.value.estado || "pendientes",
        buscar: filtro.value.buscar,
        fechaDesde: filtro.value.fechaDesde,
        fechaHasta: filtro.value.fechaHasta,
        equipo: filtro.value.equipo,
        tipo: filtro.value.tipo,
        accion: action,
        nota: note,
      })
    } else {
      const filas =
        attentionMode.value === "bulk"
          ? visibleRows.value.filter((row) => selectedGroupKeys.value.includes(row.groupKey))
          : [selectedAlarm.value]
      const ids = await idsPendientes(filas)
      if (!ids.length) throw new Error("Esas alertas ya están atendidas.")
      resultado = await atenderVarias({ empresaId: companyId.value, ids, accion: action, nota: note })
    }
    const n = Number(resultado?.atendidas) || 0
    cancelAttention()
    selectedGroupKeys.value = []
    selectedAlarmId.value = ""
    miembros.value = new Map()
    showFeedback(`Atencion registrada en ${n} ${n === 1 ? "alerta" : "alertas"}.`)
    await Promise.all([loadPage(), cargarResumenDeAlertas(), cargarResumenConFiltro()])
  } catch (e) {
    // El formulario queda abierto con lo elegido y el motivo.
    attentionError.value = e?.message || "No se pudo registrar la atención"
  } finally {
    saving.value = false
  }
}

watch(visibleRows, (rows) => {
  const keys = new Set(rows.map((row) => row.groupKey))
  selectedGroupKeys.value = selectedGroupKeys.value.filter((key) => keys.has(key))
  if (selectedAlarmId.value && !keys.has(selectedAlarmId.value)) selectedAlarmId.value = ""
})

/* «EXPORTAR EXCEL» (16-12-2026): lo que muestra el filtro, todas las paginas. */
const exportando = ref(false)
const exportarExcel = async () => {
  if (exportando.value || errorDeFecha.value) return
  exportando.value = true
  const empezo = Date.now()
  try {
    const r = await exportarAlertasExcel({
      empresaId: companyId.value, empresa: companyName.value,
      filtro: { ...filtro.value, estado: filtro.value.estado || "" }, total: inboxEpisodeCount.value,
    })
    showFeedback(`Excel con ${r.cuantas.toLocaleString("es-CL")} ${r.cuantas === 1 ? "alerta" : "alertas"}.`)
  } catch (e) {
    alarmsWriteError.value = `No se pudo exportar: ${e?.message || e}`
  } finally {
    await new Promise((listo) => setTimeout(listo, Math.max(0, 1500 - (Date.now() - empezo))))
    exportando.value = false
  }
}

// La tira se refresca con el pase en vivo (cada 60 s).
const resumenTimer = window.setInterval(() => { cargarResumenDeAlertas(); cargarResumenConFiltro() }, 60000)

onMounted(() => {
  loadPage()
  cargarResumenDeAlertas()
  cargarAcciones()
})
onUnmounted(() => {
  window.clearInterval(resumenTimer)
  if (feedbackTimeoutId) window.clearTimeout(feedbackTimeoutId)
})
</script>

<style scoped>
.inbox-metrics-filtro { margin: 2px 0 0; font-size: 10px; font-weight: 800; color: #5f7396; }
/*
 * CON POCO ALTO SE DESPLAZA LA PAGINA (zoom de Windows al 150 %: 911 x 512),
 * igual que Auditoria y Usuarios: repartido el alto, la lista quedaba con
 * una fila. La pagina automatica se recalcula con el alto nuevo.
 */
/* Y EN EL TELEFONO (23-12-2026): el encabezado y los filtros se llevaban casi
   todo el alto y la lista quedaba de unos 40 px. Con la misma regla, se
   desplaza la pagina y la lista tiene su alto. */
@media (max-height: 640px), (max-width: 767px) {
  .bandeja-previa {
    overflow-y: auto;
  }
  .bandeja-previa > div {
    height: auto;
    min-height: 100%;
  }
  .bandeja-previa .inbox-main {
    height: max(560px, 90vh);
  }
}
.inbox-error {
  border: 1px solid #fecaca;
  border-radius: 8px;
  background: #fef2f2;
  padding: 8px 12px;
  color: #b91c1c;
  font-size: 12px;
}
.inbox-list-pane {
  /* 90 y no sus 112 (19-11-2026): la tarjeta compacta, para que a 1.440 px
     entren cinco grupos sin desplazar. Sin el «Automatico» ya no se usa
     para calcular cuantos entran, solo para el alto de la fila. */
  --inbox-row-height: 90px;
}
@media (max-width: 767px) {
  .inbox-list-pane {
    --inbox-row-height: 240px;
  }
}
.inbox-heading,
.inbox-selection,
.inbox-pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.inbox-heading {
  padding-bottom: 0;
  margin-bottom: 14px;
  border-bottom: 1px solid #e4eaf2;
  gap: 16px;
}
.inbox-header {
  padding-top: 8px;
  padding-bottom: 16px;
  margin-bottom: 16px;
  border-bottom: 1px solid #d8e0eb;
  background: #ffffff;
}
.inbox-header-filters {
  padding: 0;
  border: 0;
  background: transparent;
  box-shadow: none;
}
/* Buscar · Tipo · Fecha · Limpiar · Exportar. La fecha es UN control desde el
   29-12-2026 (alerts-0): antes Fecha, Desde y Hasta eran tres columnas. */
.inbox-header-filters :deep(> div) {
  grid-template-columns: minmax(0, 1fr) 170px 240px 88px 128px;
  gap: 10px;
}
.inbox-header-filters :deep(input[type="search"]),
.inbox-header-filters :deep(.alarm-filter-field),
.inbox-header-filters :deep(button) {
  height: 40px;
  border-radius: 6px;
  background: white;
  font-size: 13px;
}
.inbox-header-filters :deep(button) {
  border-color: #d8e0eb;
}
.inbox-header-filters :deep(button[data-prueba="bandeja-exportar"]) {
  border: 0;
  background: #102372;
  color: white;
}
.inbox-header-filters :deep(button[data-prueba="bandeja-exportar"]:hover) { background: #ff6600; }
.inbox-header-filters :deep(button[data-prueba="bandeja-exportar"]:disabled) { background: #cbd5e1; }
.inbox-header-filters :deep(button[data-prueba="bandeja-fecha-listo"]) {
  height: 36px;
  border: 0;
  background: #102372;
  color: white;
}
.inbox-header-filters :deep(button[data-prueba="bandeja-fecha-listo"]:hover) { background: #ff6600; }
.inbox-header-filters :deep(.alarm-filter-field) {
  padding: 0 12px;
}
.inbox-header-filters :deep(input[type="search"]),
.inbox-header-filters :deep(select) {
  font-weight: 500;
}
.inbox-detail-container {
  display: flex;
  min-height: 0;
}
@media (max-width: 1279px) {
  .inbox-showing-detail {
    overflow-y: auto;
  }
  .inbox-showing-detail .inbox-layout {
    display: block;
    height: auto;
    min-height: 100%;
  }
  .inbox-showing-detail .inbox-list-pane {
    display: none;
  }
  .inbox-detail-container {
    position: static;
    min-width: 0;
  }
  .inbox-detail-container :deep(aside > main) {
    overflow: visible;
  }
  .inbox-detail-container :deep(aside > footer) {
    margin-top: 20px;
  }
}
.inbox-metrics {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0;
  width: 100%;
  margin-bottom: 16px;
}
.inbox-metrics > div {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-width: 0;
  padding: 0 20px;
  border-right: 1px solid #e4eaf2;
}
.inbox-metrics > div:first-child {
  padding-left: 0;
}
.inbox-metrics > div:last-child {
  border-right: 0;
}
.inbox-metrics dt {
  font-size: 12px;
  color: #5f7396;
  font-weight: 500;
}
.inbox-metrics dd {
  margin: 3px 0 0;
  font-size: 22px;
  color: #102372;
  font-weight: 700;
}
.inbox-oldest dd {
  color: #c95000;
}
.inbox-tabs {
  display: flex;
  gap: 24px;
  flex-wrap: wrap;
  padding: 0;
}
.inbox-tabs button {
  min-height: 44px;
  padding: 0 2px;
  border-bottom: 2px solid transparent;
  font-size: 13px;
  font-weight: 700;
  color: #5f7396;
}
.inbox-tabs button.selected {
  border-bottom-color: #ff6600;
  color: #102372;
}
.inbox-rules {
  color: #102372;
  font-size: 12px;
  font-weight: 700;
  padding: 8px 14px;
  border: 1px solid #d8e0eb;
  border-radius: 6px;
  text-align: center;
  flex-shrink: 0;
}
.inbox-selection,
.inbox-pagination {
  color: #49658f;
  font-size: 12px;
}
.inbox-selection > div,
.inbox-pagination > div {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
}
.inbox-selection button,
.inbox-pagination button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 32px;
  border: 1px solid #d8e0eb;
  border-radius: 6px;
  padding: 0 10px;
  background: white;
  color: #102372;
  font-size: 12px;
  font-weight: 600;
}
.inbox-selection button:disabled,
.inbox-pagination button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.inbox-selection button:hover:not(:disabled),
.inbox-pagination button:hover:not(:disabled) {
  border-color: #102372;
  background: #eef3ff;
}
.inbox-pagination :deep(svg) {
  width: 16px;
  height: 16px;
}
.inbox-page-size {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: #49658f;
}
.inbox-page-size select {
  min-width: 90px;
  height: 32px;
  border: 1px solid #d8e0eb;
  border-radius: 6px;
  background: white;
  padding: 0 8px;
  color: #102372;
  font-size: 12px;
}
@media (max-width: 1199px) {
  .inbox-metrics {
    width: 100%;
  }
  .inbox-header-filters :deep(> div) {
    grid-template-columns: minmax(0, 1fr) 150px 210px 88px 128px;
  }
}
@media (max-width: 767px) {
  .inbox-header {
    padding-top: 12px;
    padding-bottom: 12px;
    margin-bottom: 12px;
  }
  .inbox-heading {
    gap: 10px;
    padding-bottom: 12px;
  }
  .inbox-tabs {
    gap: 14px;
    width: 100%;
    justify-content: space-between;
  }
  .inbox-tabs button {
    padding: 0;
    font-size: 12px;
    min-height: 34px;
  }
  .inbox-metrics {
    gap: 0;
  }
  .inbox-metrics > div {
    padding: 0 7px;
  }
  .inbox-metrics dt {
    font-size: 10px;
  }
  .inbox-metrics dd {
    font-size: 18px;
  }
  .inbox-oldest dd {
    font-size: 16px;
    white-space: nowrap;
  }
  .inbox-rules {
    margin-left: auto;
    padding: 7px 12px;
  }
  .inbox-header-filters :deep(> div) {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 8px;
  }
  .inbox-header-filters :deep(> div > label:first-child) {
    grid-column: 1 / -1;
  }
  /* Con el Tipo (28-12-2026) Limpiar y Exportar comparten la ultima fila: asi
     la cabecera sigue con las mismas cuatro filas que antes. */
}
.inbox-none-active {
  min-width: 0;
  border: 1px solid #fecaca;
  border-radius: 999px;
  background: #fef2f2;
  padding: 0.15rem 0.6rem;
  color: #b91c1c;
  font-size: 0.7rem;
  font-weight: 800;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.inbox-vehicle-filter {
  display: flex;
}
.inbox-vehicle-filter span {
  display: flex;
  align-items: center;
  gap: 8px;
  border: 1px solid rgb(255 102 0 / 40%);
  border-radius: 8px;
  background: #fff4ec;
  padding: 4px 10px;
  color: #9a3412;
  font-size: 11px;
  font-weight: 800;
}
.inbox-vehicle-filter button {
  cursor: pointer;
  font-size: 14px;
  line-height: 1;
  color: #9a3412;
}
</style>
