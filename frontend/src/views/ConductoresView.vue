<!--
  CONDUCTORES (paquete 8, 12-11-2026). La forma del diseño de Sebastián
  --los estados de la licencia arriba, que filtran; busqueda y clase;
  la tabla con paginas, y el detalle con la licencia actual y el
  historial--, como pantalla propia y no como solapa de Mantenciones.

  En su repo los conductores vivian en el navegador (IndexedDB); aca son
  de la empresa y viven en la base (migracion 0064), con un permiso
  propio que se concede por rol. Primero lo que pide atencion: vencidas,
  despues por vencer --la mas proxima primero--.

  Sin fotos de la licencia en esta etapa: son datos personales, y donde
  se guardan y quien las ve se decide aparte (decision del 12-11-2026).

  DESDE EL 13-11-2026 CON SU DISEÑO NUEVO (commit 8257b44): «Licencias de
  conducir» con un solo filtro de vencimiento, la tabla con dias
  restantes y ultima renovacion, y las ventanas «Licencia actual»,
  «Registrar renovacion» e «Historial de renovaciones». El CSS es el suyo
  (`assets/styles/conductores-sebastian.css`). Lo que no tiene backend
  --fotos, comprobante, seguimiento de renovacion, anticipacion por
  conductor y canales de aviso-- se muestra como el lo muestra,
  deshabilitado con «Integración pendiente» (decision del 13-11-2026).
-->
<template>
  <section class="h-full min-h-0 overflow-y-auto bg-[#f5f8fc] p-4 sm:p-5 lg:overflow-hidden lg:p-6">
    <div class="drivers-tab" aria-label="Conductores y licencias">
      <p v-if="error" class="driver-error" role="alert">No se pudo traer la lista: {{ error }}</p>
      <div class="drivers-controls">
        <div class="drivers-list-header">
          <div>
            <h2 class="drivers-list-title"><SvgIcon name="reporte" />Licencias de conducir</h2>
            <p class="drivers-list-subtitle">Control de vigencias y registro de renovaciones de las licencias de los conductores.</p>
          </div>
          <div class="drivers-toolbar">
            <button
              v-if="acciones.conductorCrear"
              type="button"
              title="Agregar conductor"
              data-prueba="conductores-nuevo"
              @click="editor = { modo: 'alta' }"
            >
              <SvgIcon name="user" />Agregar conductor
            </button>
          </div>
        </div>
        <div class="driver-filters">
          <label class="driver-search">
            <span class="driver-search-label">Buscar conductor</span>
            <span class="driver-search-input">
              <SvgIcon name="search" />
              <input v-model="busqueda" type="search" placeholder="Buscar conductor o RUT..." data-prueba="conductores-buscar" />
            </span>
          </label>
          <label class="driver-status-filter">
            <span class="driver-search-label">Vencimiento</span>
            <select v-model="estado" aria-label="Filtrar licencias por vencimiento" data-prueba="conductores-estados">
              <option
                v-for="f in FILTROS_DE_VENCIMIENTO"
                :key="f.clave"
                :value="f.clave"
                :data-prueba="f.clave === 'baja' ? 'conductores-bajas' : `conductores-estado-${f.clave || 'todos'}`"
              >
                {{ f.rotulo }} ({{ conteo[f.clave] ?? 0 }})
              </option>
            </select>
          </label>
          <label class="driver-license-filter">
            <span class="driver-search-label">Clase de licencia</span>
            <select v-model="clase" title="Clase de licencia" data-prueba="conductores-clase">
              <option value="">Todas las clases</option>
              <option v-for="c in CLASES" :key="c.clave" :value="c.clave">{{ c.clave }}</option>
            </select>
          </label>
          <button type="button" class="driver-clear-filters" data-prueba="conductores-limpiar" @click="limpiarFiltros">
            <SvgIcon name="filter-clear" />Limpiar filtros
          </button>
          <div v-if="acciones.conductoresExportar" ref="controlExportar" class="driver-export-control" @keydown.esc.stop="menuExportar = false">
            <button
              type="button"
              :disabled="!visibles.length || exportando"
              :aria-expanded="menuExportar"
              data-prueba="conductores-exportar"
              @click="menuExportar = !menuExportar"
            >
              <SvgIcon name="download" />{{ exportando ? "Exportando..." : "Exportar" }}<SvgIcon name="chevron-down" />
            </button>
            <div v-if="menuExportar" class="driver-export-menu" role="group" aria-label="Formato de exportación">
              <button type="button" data-prueba="conductores-excel" @click="exportar('excel')"><SvgIcon name="download" />Excel (.xlsx)</button>
              <button type="button" data-prueba="conductores-pdf" @click="exportar('pdf')"><SvgIcon name="reporte" />PDF (.pdf)</button>
            </div>
          </div>
        </div>
      </div>

      <div class="driver-table-scroll">
        <table class="driver-license-table">
          <colgroup>
            <col style="width: 16%" /><col style="width: 10%" /><col style="width: 5%" /><col style="width: 9%" />
            <col style="width: 8%" /><col style="width: 10%" /><col style="width: 9%" /><col style="width: 33%" />
          </colgroup>
          <thead>
            <tr>
              <template v-for="col in COLUMNAS" :key="col.clave">
                <th :aria-sort="ariaSort(col.clave)">
                  <button type="button" class="driver-sort-button" @click="ordenarPor(col.clave)">
                    {{ col.rotulo }}<SvgIcon
                      name="chevron-down"
                      :class="{ 'sort-active': orden.clave === col.clave, 'sort-up': orden.clave === col.clave && orden.sentido === 'asc' }"
                    />
                  </button>
                </th>
                <th v-if="col.clave === 'nombre'">RUT</th>
                <template v-if="col.clave === 'vence'">
                  <th>Días restantes</th>
                  <th>Última renovación</th>
                </template>
              </template>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in paginaActual.filas" :key="c.id" :data-prueba="`conductor-${c.id}`">
              <td>
                <div class="driver-identity">
                  <span class="driver-avatar" :data-tone="tonoDe(c)" aria-hidden="true">{{ iniciales(c.nombre) }}</span>
                  <div><strong class="driver-name">{{ c.nombre }}</strong></div>
                </div>
              </td>
              <td data-label="RUT">{{ c.rut }}</td>
              <td data-label="Clase de licencia">
                <span v-for="k in c.licencia?.clases || []" :key="k" class="driver-class-tag">{{ k }}</span>
                <template v-if="!c.licencia">-</template>
              </td>
              <td data-label="Vencimiento"><strong>{{ c.licencia ? formatearDia(c.licencia.vence) : "-" }}</strong></td>
              <td data-label="Días restantes" :class="{ 'expired-text': estadoVisible(c) === 'vencida' }">
                {{ c.activo && c.licencia && c.diasParaVencer !== null && c.diasParaVencer !== undefined ? `${c.diasParaVencer} días` : "-" }}
              </td>
              <td data-label="Última renovación">{{ ultimaRenovacion(c) ? formatearDia(ultimaRenovacion(c)) : "-" }}</td>
              <td data-label="Estado">
                <span class="driver-state" :class="claveDeDiseno(estadoVisible(c))">{{ ESTADOS[estadoVisible(c)].rotulo }}</span>
              </td>
              <td class="driver-row-actions">
                <div class="driver-action-buttons">
                  <button
                    type="button"
                    class="driver-view-button"
                    :aria-label="`Ver licencia de ${c.nombre}`"
                    :data-prueba="`conductor-ver-${c.id}`"
                    @click="abrirFicha(c, 'actual')"
                  >
                    <SvgIcon name="reporte" />Ver licencia
                  </button>
                  <button
                    v-if="acciones.conductorEditar && c.activo && c.licencia"
                    type="button"
                    class="driver-renew-button"
                    :data-prueba="`conductor-renovar-${c.id}`"
                    @click="editor = { modo: 'renovar', conductor: c }"
                  >
                    <SvgIcon name="maintenance-calendar" />Registrar renovación
                  </button>
                  <button type="button" class="driver-history-button" :data-prueba="`conductor-historial-${c.id}`" @click="abrirFicha(c, 'historial')">
                    <SvgIcon name="maintenance-time" />Historial
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="!visibles.length && !cargando">
              <td colspan="8" class="driver-empty" data-prueba="conductores-vacio">
                <SvgIcon name="user" />
                {{
                  conductores.length
                    ? "No hay conductores para estos filtros."
                    : acciones.conductorCrear
                      ? "Sin conductores registrados en esta empresa. Cargá el primero con «Agregar conductor»."
                      : "Sin conductores registrados en esta empresa."
                }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <footer class="driver-pagination">
        <span data-prueba="conductores-mostrando">
          {{ paginaActual.desde }} a {{ paginaActual.hasta }} de {{ visibles.length }} {{ visibles.length === 1 ? "conductor" : "conductores" }}
        </span>
        <div>
          <select v-model.number="porPagina" aria-label="Conductores por página">
            <option v-for="n in POR_PAGINA" :key="n" :value="n">{{ n }} por página</option>
          </select>
          <button type="button" title="Página anterior" aria-label="Página anterior" :disabled="paginaActual.actual <= 1" @click="numero = paginaActual.actual - 1">
            <SvgIcon name="chevron-left" />
          </button><button
            v-for="n in numerosDePagina"
            :key="n"
            type="button"
            class="driver-page-number"
            :class="{ selected: paginaActual.actual === n }"
            :aria-label="`Página ${n}`"
            :aria-current="paginaActual.actual === n ? 'page' : undefined"
            @click="numero = n"
          >
            {{ n }}</button><button
            type="button"
            title="Página siguiente"
            aria-label="Página siguiente"
            :disabled="paginaActual.actual >= paginaActual.paginas"
            data-prueba="conductores-siguiente"
            @click="numero = paginaActual.actual + 1"
          >
            <SvgIcon name="chevron-right" />
          </button>
        </div>
      </footer>
    </div>

    <!--
      SU AVISO FLOTANTE de licencias que requieren atencion. Se calcula al
      cargar, sobre los datos del servidor, y cerrarlo dura lo que dura la
      pagina abierta: no se guarda en el navegador. Es un aviso dentro de
      Conductores, no un correo ni una tarea en el servidor, igual que el suyo.
    -->
    <Teleport to="body">
      <aside v-if="avisos.length && !avisoCerrado" class="driver-alert-toast" role="status" aria-live="polite" data-prueba="conductores-aviso">
        <SvgIcon name="maintenance-calendar" />
        <div>
          <strong>Licencias de conducir</strong>
          <p>{{ avisos.length }} {{ avisos.length === 1 ? "licencia requiere" : "licencias requieren" }} atención</p>
          <small v-for="a in avisos.slice(0, 3)" :key="a.id">{{ a.nombre }}: {{ textoDelAviso(a.diasParaVencer) }}</small>
          <button type="button" data-prueba="conductores-aviso-ver" @click="verAvisos">Ver licencias que requieren atención</button>
        </div>
        <button type="button" title="Cerrar aviso" aria-label="Cerrar aviso de licencias" @click="avisoCerrado = true"><SvgIcon name="close" /></button>
      </aside>
    </Teleport>

    <ConductorDetalle
      v-if="elegido && !editor"
      :key="`${elegido.id}-${seccionDeFicha}`"
      :conductor="elegido"
      :seccion-inicial="seccionDeFicha"
      :por-vencer-dias="porVencerDias"
      :puede-editar="acciones.conductorEditar"
      :puede-dar-de-baja="acciones.conductorBaja"
      :cambiando-estado="cambiandoEstado"
      :error-de-estado="errorDeEstado"
      @cerrar="elegidoId = null"
      @editar="editor = { modo: 'editar', conductor: $event, desdeFicha: true }"
      @renovar="editor = { modo: 'renovar', conductor: $event, desdeFicha: true }"
      @alternar-baja="alternarBaja"
    />

    <ConductorEditor
      v-if="editor"
      :key="`${editor.modo}-${editor.conductor?.id || 'nuevo'}`"
      :modo="editor.modo"
      :conductor="editor.conductor"
      :company-id="companyId"
      :desde-ficha="Boolean(editor.desdeFicha)"
      :por-vencer-dias="porVencerDias"
      :guardar="guardarDelEditor"
      @cerrar="cerrarEditor"
    />
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { useRoute } from "vue-router"

import SvgIcon from "../components/icons/SvgIcon.vue"
import ConductorDetalle from "../components/conductores/ConductorDetalle.vue"
import ConductorEditor from "../components/conductores/ConductorEditor.vue"
import { useAccionesPermitidas } from "../composables/auth/useAccionesPermitidas.js"
import { useConductores } from "../composables/conductores/useConductores.js"
import { exportarConductoresExcel, exportarConductoresPdf } from "../services/conductores/conductoresExportService.js"
import {
  CLASES,
  ESTADOS,
  FILTROS_DE_VENCIMIENTO,
  claveDeDiseno,
  cumpleVencimiento,
  estadoVisible,
  ultimaRenovacion,
} from "../utils/conductores/conductores.js"
import "../assets/styles/conductores-sebastian.css"
import { formatearDia } from "../utils/formatoHora.js"
import { pagina } from "../utils/offline/sinReporteLista.js"

// Sus cuatro columnas que ordenan (`sortableColumns`); RUT, dias
// restantes y ultima renovacion van entre ellas sin orden, como las suyas.
const COLUMNAS = [
  { clave: "nombre", rotulo: "Conductor" },
  { clave: "clase", rotulo: "Clase" },
  { clave: "vence", rotulo: "Vencimiento" },
  { clave: "estado", rotulo: "Vigencia" },
]
// La vigencia ordena por lo que pide atencion, no por el abecedario.
const RANGO_DE_ESTADO = { vencida: 0, "por-vencer": 1, "sin-licencia": 2, vigente: 3, baja: 4 }

const route = useRoute()
// La ruta ya trae «company-001», que es lo que la API espera.
const companyId = computed(() => String(route.params.empresaId || ""))
const acciones = useAccionesPermitidas(companyId)

const {
  conductores,
  visibles,
  conteo,
  porVencerDias,
  cargando,
  error,
  busqueda,
  estado,
  clase,
  limpiarFiltros,
  crear,
  editar,
  renovar,
} = useConductores(companyId)

// SIN ORDEN ELEGIDO manda el del servidor: primero lo que pide atencion.
// Apretar un encabezado ordena por esa columna, y otra vez lo da vuelta.
const orden = ref({ clave: "", sentido: "asc" })
const ordenarPor = (clave) => {
  orden.value =
    orden.value.clave === clave
      ? { clave, sentido: orden.value.sentido === "asc" ? "desc" : "asc" }
      : { clave, sentido: "asc" }
}
const ariaSort = (clave) =>
  orden.value.clave !== clave ? "none" : orden.value.sentido === "asc" ? "ascending" : "descending"
const valorParaOrden = (c, clave) => {
  if (clave === "nombre") return (c.nombre || "").toLocaleLowerCase("es")
  if (clave === "clase") return c.licencia?.clases?.[0] || "~"
  if (clave === "vence") return c.licencia?.vence || "9999"
  return RANGO_DE_ESTADO[estadoVisible(c)] ?? 9
}
const ordenados = computed(() => {
  const { clave, sentido } = orden.value
  if (!clave) return visibles.value
  const signo = sentido === "asc" ? 1 : -1
  return [...visibles.value].sort((a, b) => {
    const x = valorParaOrden(a, clave)
    const y = valorParaOrden(b, clave)
    return (x < y ? -1 : x > y ? 1 : 0) * signo
  })
})

// Los de siempre: su tabla de conductores calcula las filas por el alto.
const POR_PAGINA = [10, 25, 50]
const porPagina = ref(POR_PAGINA[0])
const numero = ref(1)
const paginaActual = computed(() => pagina(ordenados.value, numero.value, porPagina.value))
// Los numeros de pagina, como los suyos: hasta cinco alrededor de la actual.
const numerosDePagina = computed(() => {
  const { actual, paginas } = paginaActual.value
  const desde = Math.max(1, Math.min(actual - 2, paginas - 4))
  return Array.from({ length: Math.min(5, paginas) }, (_, i) => desde + i)
})
watch([busqueda, estado, clase, porPagina, orden], () => {
  numero.value = 1
})

// Por id: cada escritura reemplaza la fila, y la ficha tiene que
// mostrar la nueva y no la que estaba abierta.
const elegidoId = ref(null)
const seccionDeFicha = ref("actual")
const elegido = computed(() => conductores.value.find((c) => c.id === elegidoId.value) || null)
const abrirFicha = (c, seccion) => {
  seccionDeFicha.value = seccion
  elegidoId.value = c.id
}

// Desde la ficha, cancelar o guardar VUELVE a la ficha, como el suyo:
// `elegidoId` sigue puesto mientras el formulario esta abierto.
const editor = ref(null)
const guardarDelEditor = async (cuerpo) => {
  const { modo, conductor } = editor.value
  const fila = modo === "alta" ? await crear(cuerpo) : modo === "renovar" ? await renovar(conductor.id, cuerpo) : await editar(conductor.id, cuerpo)
  seccionDeFicha.value = "actual"
  elegidoId.value = fila.id
}
const cerrarEditor = () => {
  editor.value = null
}

const cambiandoEstado = ref(false)
const errorDeEstado = ref("")
const alternarBaja = async (c) => {
  const pregunta = c.activo
    ? `¿Dar de baja a ${c.nombre}? Deja de aparecer en la lista; su licencia y su historial se conservan.`
    : `¿Reactivar a ${c.nombre}?`
  if (!window.confirm(pregunta)) return
  cambiandoEstado.value = true
  errorDeEstado.value = ""
  try {
    await editar(c.id, { activo: !c.activo })
  } catch (e) {
    errorDeEstado.value = e?.message || "No se pudo cambiar"
  } finally {
    cambiandoEstado.value = false
  }
}

// EL AVISO FLOTANTE: las que requieren atencion, de las activas.
const avisoCerrado = ref(false)
const avisos = computed(() =>
  conductores.value
    .filter((c) => cumpleVencimiento(c, "atencion"))
    .sort((a, b) => (a.diasParaVencer ?? 0) - (b.diasParaVencer ?? 0)),
)
const textoDelAviso = (dias) => (dias < 0 ? "vencida" : dias === 0 ? "vence hoy" : `vence en ${dias} ${dias === 1 ? "día" : "días"}`)
const verAvisos = () => {
  estado.value = "atencion"
  avisoCerrado.value = true
}

// El tono del avatar sale del id: el mismo conductor, el mismo color.
const tonoDe = (c) => Number(c?.id || 0) % 6

const iniciales = (nombre = "") =>
  nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("")

const menuExportar = ref(false)
const controlExportar = ref(null)
// El menu se cierra al apretar afuera, como el suyo.
const alApretarAfuera = (e) => {
  if (menuExportar.value && controlExportar.value && !controlExportar.value.contains(e.target)) menuExportar.value = false
}
onMounted(() => document.addEventListener("pointerdown", alApretarAfuera))
onBeforeUnmount(() => document.removeEventListener("pointerdown", alApretarAfuera))

const exportando = ref(false)
const exportar = async (formato) => {
  menuExportar.value = false
  exportando.value = true
  try {
    const empresa = route.params.empresaId || ""
    if (formato === "excel") await exportarConductoresExcel(visibles.value, { empresa })
    else await exportarConductoresPdf(visibles.value, { empresa })
  } finally {
    exportando.value = false
  }
}
</script>
