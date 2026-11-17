<!--
  EQUIPOS SIN REPORTE (paquete 7, 11-11-2026): la forma del diseño de
  Sebastián --filtros a la izquierda, la tabla con paginas y el detalle
  del equipo encima, como su ventana de operacion--.

  DESDE EL 13-11-2026 TAMBIEN SU ESTILO VISUAL, copiado tal cual de su
  `UnreportedView.vue`: su letra (16 px los nombres, 17 px el tiempo),
  sus encabezados «Equipo / patente ⌄», sus botones blancos con borde,
  sus badges, su paginacion y la imagen del vehiculo segun su tipo. Las
  clases compartidas viven en `assets/styles/diseno-sebastian.css`.

  EL ACOMODO DEL TELEFONO ES EL NUESTRO (decision del usuario,
  13-11-2026): debajo de `lg` cada equipo es una tarjeta y se desplaza la
  PAGINA. El suyo ponia la tabla con ancho minimo y desplazamiento
  lateral, y en el telefono no se podia usar.

  Un equipo desconectado hace diez minutos y uno mudo hace tres dias no
  se ven igual, y lo primero de la lista es lo mas grave: un corte de
  alimentacion va arriba de todo aunque lleve menos tiempo callado,
  porque es la senal mas fuerte de que alguien desconecto el equipo o se
  corto un cable. La clase la decide el servidor.

  EL HISTORIAL DE DESCONEXIONES (12-11-2026) sale de la API, de la misma
  cuenta que la condicion «sin reportar» de las alertas, sin tabla nueva.

  LO QUE EL DISEÑO TIENE Y ACA NO ESTA, a proposito: las consultas a la
  empresa y la revision en terreno viven en el navegador del diseño
  (`localStorage`) y no tienen donde guardarse en la API. Quedan para
  despues del paquete 8, junto con Soporte: una consulta que se borra al
  cambiar de computador no es un registro.
-->
<template>
  <section class="h-full min-h-0 overflow-y-auto bg-[#f5f8fc] p-4 sm:p-5 lg:p-6 xl:overflow-hidden">
    <div class="flex min-h-full flex-col xl:h-full">
      <h1 class="sr-only">Equipos sin reporte</h1>

      <button
        type="button"
        class="module-button mb-3 inline-flex items-center self-start xl:hidden"
        :aria-expanded="filtrosAbiertos"
        aria-controls="sin-reporte-filtros"
        data-prueba="sin-reporte-mostrar-filtros"
        @click="filtrosAbiertos = !filtrosAbiertos"
      >
        {{ filtrosAbiertos ? "Ocultar filtros" : (solapa === "ahora" ? hayFiltro : historial.hayFiltro.value) ? "Mostrar filtros · Aplicados" : "Mostrar filtros" }}
      </button>

      <div class="grid min-h-0 flex-1 gap-4 xl:grid-cols-[315px_minmax(0,1fr)]">
        <!-- FILTROS -->
        <aside
          id="sin-reporte-filtros"
          class="min-h-0 rounded-lg border border-[#dbe3ee] bg-white shadow-sm xl:block"
          :class="filtrosAbiertos ? 'block' : 'hidden'"
          data-prueba="sin-reporte-filtros"
        >
          <div class="flex items-center justify-between border-b border-[#e5eaf1] px-4 py-3">
            <h2 class="flex items-center gap-2 text-[16px] font-black text-[#102372]">
              <svg class="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 4h18l-7 8v6l-4 2v-8L3 4z" />
              </svg>
              Filtros
            </h2>
            <button
              type="button"
              class="module-button flex h-10 items-center gap-2"
              data-prueba="sin-reporte-limpiar"
              @click="limpiarTodo"
            >
              Limpiar filtros
            </button>
          </div>

          <div class="unreported-filter-fields">
            <label class="filter-field">
              <span>Buscar</span>
              <span class="relative">
                <SvgIcon name="search" class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
                <input
                  v-model="busqueda"
                  class="filter-search"
                  type="search"
                  placeholder="Equipo, patente o IMEI"
                  data-prueba="sin-reporte-buscar"
                />
              </span>
            </label>

            <template v-if="solapa === 'ahora'">
              <!-- Las cuentas son SOBRE LO BUSCADO, igual que antes en los botones. -->
              <label class="filter-field">
                <span>Estado</span>
                <select v-model="filtro" data-prueba="sin-reporte-estado">
                  <option value="">Todos los estados</option>
                  <option
                    v-for="grupo in GRUPOS_SIN_REPORTE"
                    :key="grupo.id"
                    :value="grupo.id"
                    :data-prueba="`sin-reporte-estado-${grupo.id}`"
                  >
                    {{ grupo.label }} ({{ conteoPorGrupo[grupo.id] ?? 0 }})
                  </option>
                </select>
              </label>

              <label class="filter-field">
                <span>Sin reportar desde hace</span>
                <select v-model="plazo" data-prueba="sin-reporte-plazo">
                  <option v-for="p in PLAZOS" :key="p.clave" :value="p.clave">{{ p.rotulo }}</option>
                </select>
              </label>

              <p class="text-[14px] font-medium leading-snug text-[#526b94]">
                Entra a la lista con más de {{ resumen.normalMinutos ?? 30 }} min sin novedades.
                Requiere revisión a partir de {{ resumen.umbralHoras ?? 6 }} h.
              </p>
            </template>

            <template v-else>
              <!-- Sus filtros del historial (17-11-2026). El motivo informado y
                   la revision en terreno salen de las consultas, que no tienen
                   backend: van deshabilitados, con el motivo. -->
              <label class="filter-field">
                <span>Fecha de desconexión</span>
                <select v-model="historial.periodo.value" data-prueba="historial-periodo">
                  <option v-for="p in PERIODOS_HISTORIAL" :key="p.clave" :value="p.clave">{{ p.rotulo }}</option>
                </select>
              </label>
              <template v-if="historial.periodo.value === 'fechas'">
                <label class="filter-field">
                  <span>Desde</span>
                  <input v-model="historial.desde.value" type="date" :min="fechaMinima" :max="historial.hasta.value || hoy" data-prueba="historial-desde" />
                </label>
                <label class="filter-field">
                  <span>Hasta</span>
                  <input v-model="historial.hasta.value" type="date" :min="historial.desde.value || fechaMinima" :max="hoy" data-prueba="historial-hasta" />
                </label>
                <p v-if="historial.fechasInvalidas.value" role="alert" class="text-[15px] text-red-700">
                  Desde debe ser anterior o igual a Hasta.
                </p>
              </template>
              <details class="extra-filters history-extra-filters" data-prueba="historial-mas-filtros">
                <summary>
                  Más filtros<span v-if="historial.minDias.value"> · Aplicados</span>
                </summary>
                <div class="mt-4 grid gap-5">
                  <label class="filter-field" title="Integración pendiente: las consultas a la empresa no se guardan todavía">
                    <span>Motivo informado <small class="integracion">Integración pendiente</small></span>
                    <select disabled>
                      <option>Todos los motivos</option>
                    </select>
                  </label>
                  <label class="filter-field">
                    <span>Duración de la desconexión</span>
                    <select v-model.number="historial.minDias.value" data-prueba="historial-duracion">
                      <option v-for="d in DURACIONES_HISTORIAL" :key="d.dias" :value="d.dias">{{ d.rotulo }}</option>
                    </select>
                  </label>
                  <label class="filter-field" title="Integración pendiente: la revisión en terreno no se guarda todavía">
                    <span>Requirió revisión en terreno <small class="integracion">Integración pendiente</small></span>
                    <select disabled>
                      <option>Todos</option>
                    </select>
                  </label>
                </div>
              </details>
              <p class="text-[14px] font-medium leading-snug text-[#526b94]">
                Silencios de {{ historial.datos.value?.pisoMinutos ?? 30 }} minutos o más que ya terminaron:
                la misma cuenta que la alerta «equipo sin reportar». Más atrás de 90 días la telemetría está archivada.
              </p>
            </template>
          </div>
        </aside>

        <!-- LA LISTA -->
        <main class="flex min-h-0 min-w-0 flex-col">
          <p
            v-if="solapa === 'ahora' ? error : historial.error.value"
            role="alert"
            class="mb-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700"
          >
            No se pudo traer {{ solapa === "ahora" ? "la lista" : "el historial" }}: {{ solapa === "ahora" ? error : historial.error.value }}
          </p>

          <nav class="flex shrink-0 flex-wrap items-end gap-1 border-b border-[#d8e0eb]" aria-label="Seguimiento de equipos">
            <button
              type="button"
              class="unreported-tab"
              :class="{ 'is-active': solapa === 'ahora' }"
              :aria-pressed="solapa === 'ahora'"
              data-prueba="solapa-ahora"
              @click="solapa = 'ahora'"
            >
              Equipos sin reportar
              <span class="cuenta" data-prueba="sin-reporte-total">{{ visibles.length }}</span>
            </button>
            <button
              type="button"
              class="unreported-tab"
              :class="{ 'is-active': solapa === 'historial' }"
              :aria-pressed="solapa === 'historial'"
              data-prueba="solapa-historial"
              @click="solapa = 'historial'"
            >
              Historial de desconexiones
              <span v-if="historial.datos.value" class="cuenta" data-prueba="historial-total">{{ historial.visibles.value.length }}</span>
            </button>
            <div class="ml-auto flex flex-wrap items-center justify-end gap-3 pb-2">
              <button
                type="button"
                class="module-button module-button--primary flex items-center justify-center gap-2"
                :disabled="!filasAExportar || exportando"
                :title="filasAExportar ? 'Lo que coincide con los filtros' : 'No hay nada para exportar'"
                data-prueba="sin-reporte-exportar"
                @click="exportar"
              >
                <SvgIcon name="download" class="h-4 w-4" />
                {{ exportando ? "Exportando..." : "Exportar a Excel" }}
              </button>
              <button
                type="button"
                class="module-button flex items-center justify-center gap-2"
                :disabled="cargandoSolapa"
                data-prueba="sin-reporte-actualizar"
                @click="solapa === 'ahora' ? cargar() : historial.cargar()"
              >
                <span
                  v-if="cargandoSolapa"
                  class="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
                  aria-hidden="true"
                />
                <span v-else aria-hidden="true" class="text-[22px] leading-none">↻</span>
                {{ cargandoSolapa ? "Actualizando..." : "Actualizar" }}
              </button>
            </div>
          </nav>

          <div class="mt-3 min-h-0 min-w-0 flex-1">
            <HistorialSinReporte
              v-if="solapa === 'historial'"
              :grupos="historial.visibles.value"
              :cargando="historial.cargando.value"
              :recorte="historial.datos.value?.recorte || null"
              :piso-minutos="historial.datos.value?.pisoMinutos ?? 30"
              :hay-busqueda="Boolean(busqueda.trim() || historial.hayFiltro.value)"
              :imagen-de="imagenDe"
              :sin-reportar-ahora="idsSinReportar"
            />

            <section
              v-else
              class="flex min-h-[420px] min-w-0 flex-col overflow-hidden rounded-lg border border-[#dbe3ee] bg-white shadow-sm xl:h-full xl:min-h-0"
            >
              <div class="min-h-0 flex-1 overflow-auto">
                <!-- CABECERA DE LA TABLA -->
                <div
                  v-if="visibles.length"
                  class="table-grid hidden shrink-0 border-b border-[#dfe6ef] bg-[#f7f9fc] py-3 text-[14px] font-black uppercase text-slate-500 lg:grid"
                  :style="GRILLA"
                >
                  <div v-for="col in COLUMNAS" :key="col.clave" role="columnheader" :aria-sort="ariaSort(col)">
                    <span v-if="col.clave === 'acciones'" class="block text-center">Acciones</span>
                    <button
                      v-else-if="col.ordena"
                      type="button"
                      class="table-sort-button"
                      :title="`Ordenar por ${col.rotulo}`"
                      :data-prueba="`sin-reporte-orden-${col.ordena}`"
                      @click="ordenarPor(col.ordena)"
                    >
                      {{ col.rotulo }}
                      <SvgIcon
                        name="chevron-down"
                        class="h-4 w-4 shrink-0"
                        :class="[
                          orden.clave === col.ordena ? 'text-[#102372]' : 'text-slate-400',
                          orden.clave === col.ordena && orden.sentido === 'asc' ? 'rotate-180' : '',
                        ]"
                      />
                    </button>
                    <span v-else class="flex min-h-9 items-center">{{ col.rotulo }}</span>
                  </div>
                </div>

                <article
                  v-for="equipo in paginaActual.filas"
                  :key="equipo.id"
                  class="table-grid cursor-pointer items-center border-b border-[#e5eaf1] py-3 last:border-b-0 hover:bg-[#fafcff] lg:min-h-[92px]"
                  :class="elegidoId === equipo.id ? 'bg-[#f5f8ff]' : ''"
                  :style="esAncho ? GRILLA : null"
                  :data-prueba="`sin-reporte-${equipo.dbId}`"
                  @click="elegir(equipo)"
                >
                  <!-- EQUIPO -->
                  <div class="flex min-w-0 items-center gap-3 lg:pr-4">
                    <span class="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-[#edf0f5] text-[#29456f]" aria-hidden="true">
                      <img
                        v-if="imagenDe(equipo)"
                        :src="imagenDe(equipo)"
                        alt=""
                        width="48"
                        height="48"
                        class="h-12 w-12 object-contain"
                        loading="lazy"
                        decoding="async"
                      />
                      <SvgIcon v-else name="vehiculos" class="h-6 w-6" />
                    </span>
                    <div class="min-w-0 flex-1">
                      <strong class="block truncate text-[16px] font-black text-[#102372]">{{ equipo.nombre }}</strong>
                      <span class="mt-1 block truncate text-[15px] font-semibold text-[#526b94]">{{ equipo.patente || "Sin patente" }}</span>
                      <span class="mt-1 block text-[12px] font-medium text-slate-400">
                        <span class="imei-copy">
                          <span class="tabular-nums">{{ equipo.imei }}</span>
                          <button
                            type="button"
                            :title="copiadoId === equipo.id ? 'IMEI copiado' : 'Copiar IMEI'"
                            :aria-label="copiadoId === equipo.id ? 'IMEI copiado' : `Copiar el IMEI ${equipo.imei}`"
                            :data-prueba="`sin-reporte-copiar-${equipo.dbId}`"
                            @click.stop="copiarImei(equipo)"
                          >
                            <SvgIcon :name="copiadoId === equipo.id ? 'check' : 'copy'" />
                            <span class="copy-feedback" role="status">{{ copiadoId === equipo.id ? "Copiado" : "" }}</span>
                          </button>
                        </span>
                      </span>
                      <!-- telefono: lo de las otras columnas, debajo -->
                      <span class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 lg:hidden">
                        <span class="inline-flex rounded px-2 py-1 text-[12px] font-bold" :class="claseDeEstado(equipo.clase)">{{ equipo.etiqueta }}</span>
                        <strong class="text-[16px] font-black text-[#102372]">
                          {{ equipo.clase === "nunca-reporto" ? `Alta hace ${equipo.diasDesdeAlta ?? "?"} días` : equipo.tiempoMudo }}
                        </strong>
                      </span>
                      <span v-if="equipo.clase !== 'nunca-reporto'" class="mt-1 block text-[14px] text-[#526b94] lg:hidden">
                        Último reporte {{ formatearFechaHoraCorta(equipo.ultimoReporte) }}
                      </span>
                    </div>
                  </div>

                  <div class="hidden min-w-0 pr-3 lg:block">
                    <span class="inline-flex rounded px-2 py-1 text-[12px] font-bold" :class="claseDeEstado(equipo.clase)">{{ equipo.etiqueta }}</span>
                  </div>

                  <div class="hidden min-w-0 pr-4 lg:block">
                    <strong class="block text-[17px] font-black" :class="equipo.clase === 'corte-alimentacion' ? 'text-red-700' : 'text-[#102372]'">
                      {{ equipo.clase === "nunca-reporto" ? "—" : equipo.tiempoMudo }}
                    </strong>
                  </div>

                  <div class="hidden min-w-0 pr-3 text-[15px] text-[#526b94] lg:block">
                    <template v-if="equipo.clase === 'nunca-reporto'">
                      <span class="block">Nunca</span>
                      <span class="mt-1 block">alta hace {{ equipo.diasDesdeAlta ?? "?" }} días</span>
                    </template>
                    <template v-else>
                      <span class="block">{{ partesDeFecha(equipo.ultimoReporte)[0] }}</span>
                      <span class="mt-1 block">{{ partesDeFecha(equipo.ultimoReporte)[1] }}</span>
                    </template>
                  </div>

                  <div class="hidden min-w-0 pr-4 lg:block">
                    <strong class="block text-[15px] font-black text-[#102372]" :title="equipo.estadoAlCortarse">
                      {{ equipo.estadoAlCortarse === "-" ? "Sin dato" : equipo.estadoAlCortarse }}
                    </strong>
                    <span class="mt-1 block text-[15px] text-[#526b94]">
                      Alim. {{ equipo.alimentacionTexto === "-" ? "sin dato" : equipo.alimentacionTexto }}
                    </span>
                  </div>

                  <!-- ACCIONES -->
                  <div class="col-span-full mt-3 flex flex-col items-center gap-1 lg:col-span-1 lg:mt-0 lg:py-2">
                    <button
                      type="button"
                      class="module-button row-action-button"
                      :data-prueba="`sin-reporte-revisar-${equipo.dbId}`"
                      @click.stop="elegir(equipo)"
                    >
                      Revisar equipo
                    </button>
                  </div>
                </article>

                <div
                  v-if="!visibles.length && !cargando"
                  class="grid min-h-[260px] flex-1 place-items-center p-6 text-center"
                  data-prueba="sin-reporte-vacio"
                >
                  <div>
                    <p class="text-[16px] font-black text-[#102372]">
                      {{ hayFiltro ? "No se encontraron equipos" : "Toda la flota está reportando" }}
                    </p>
                    <p v-if="!hayFiltro" class="mt-1 text-[14px] text-[#526b94]">
                      Ningún equipo lleva más de {{ resumen.normalMinutos ?? 30 }} min sin novedades.
                    </p>
                    <button v-else type="button" class="module-button mt-3" @click="limpiarFiltros">Limpiar filtros</button>
                  </div>
                </div>
              </div>

              <footer
                v-if="visibles.length"
                class="mt-auto flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#dfe6ef] px-4 py-2"
              >
                <span class="text-[15px] font-medium text-[#526b94]" data-prueba="sin-reporte-mostrando">
                  Mostrando {{ paginaActual.desde }} a {{ paginaActual.hasta }} de {{ visibles.length }}
                  {{ visibles.length === 1 ? "equipo" : "equipos" }}
                </span>
                <div class="flex flex-wrap items-center gap-2">
                  <select v-model.number="porPagina" aria-label="Equipos por página" class="module-button h-8" data-prueba="sin-reporte-por-pagina">
                    <option v-for="n in POR_PAGINA" :key="n" :value="n">{{ n }} por página</option>
                  </select>
                  <button
                    type="button"
                    class="page-button"
                    aria-label="Página anterior"
                    :disabled="paginaActual.actual <= 1"
                    @click="numeroDePagina = paginaActual.actual - 1"
                  >
                    <SvgIcon name="chevron-left" class="h-4 w-4" />
                  </button>
                  <span class="text-[14px] font-semibold text-[#102372]" aria-live="polite">
                    {{ paginaActual.actual }} / {{ paginaActual.paginas }}
                  </span>
                  <button
                    type="button"
                    class="page-button"
                    aria-label="Página siguiente"
                    :disabled="paginaActual.actual >= paginaActual.paginas"
                    data-prueba="sin-reporte-siguiente"
                    @click="numeroDePagina = paginaActual.actual + 1"
                  >
                    <SvgIcon name="chevron-right" class="h-4 w-4" />
                  </button>
                </div>
              </footer>
            </section>
          </div>
        </main>
      </div>
    </div>

    <!-- EL DETALLE, encima: su ventana «Revisar equipo» -->
    <EquipoSinReporteDetalle
      v-if="elegido"
      :equipo="elegido"
      :imagen="imagenDe(elegido)"
      :tipo="tipoDe(elegido)"
      :copiado="copiadoId === elegido.id"
      @cerrar="elegidoId = null"
      @copiar="copiarImei"
      @ver-en-mapa="verEnMapa"
    />
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"

import SvgIcon from "../components/icons/SvgIcon.vue"
import EquipoSinReporteDetalle from "../components/offline/EquipoSinReporteDetalle.vue"
import HistorialSinReporte from "../components/offline/HistorialSinReporte.vue"
import { claseDeEstado } from "../components/offline/estadoSinReporte.js"
import { getAssetImageMarkerVariant } from "../composables/activos/map/assetMarkers/assetMarkerIcons.js"
import {
  GRUPOS_SIN_REPORTE,
  useEquiposSinReporte,
} from "../composables/offline/useEquiposSinReporte.js"
import { useHistorialSinReporte } from "../composables/offline/useHistorialSinReporte.js"
import {
  exportarEquiposSinReporte,
  exportarHistorialSinReporte,
} from "../services/offline/offlineExportService.js"
import { useActivosService } from "../services/activos/useActivosService.js"
import { getAssetTypeLabel } from "../utils/activos/assetTypeOptions.js"
import { formatearFechaHoraCorta, partesEnChile } from "../utils/formatoHora.js"
import { DURACIONES_HISTORIAL, PERIODOS_HISTORIAL, PLAZOS, POR_PAGINA, pagina } from "../utils/offline/sinReporteLista.js"

// Las columnas y sus anchos son los de su tabla (`activeTableColumns`):
// minimo en px y proporcion. «Revision en terreno» y «Ultima consulta» no
// tienen backend (ver arriba); en su lugar van el ESTADO que decide el
// servidor y lo que el equipo dijo AL CORTARSE.
const COLUMNAS = [
  { clave: "equipo", rotulo: "Equipo / patente", ordena: "equipo", ancho: 240, pista: "1.35fr" },
  { clave: "estado", rotulo: "Estado", ancho: 190, pista: "1.1fr" },
  { clave: "silencio", rotulo: "Tiempo sin reportar", ordena: "silencio", ancho: 160, pista: "0.85fr" },
  { clave: "ultimo", rotulo: "Último reporte", ordena: "ultimo", ancho: 160, pista: "0.9fr" },
  { clave: "corte", rotulo: "Al cortarse", ancho: 180, pista: "1fr" },
  { clave: "acciones", rotulo: "Acciones", ancho: 160, pista: "160px" },
]
const GRILLA = {
  gridTemplateColumns: COLUMNAS.map((c) => (c.pista.endsWith("fr") ? `minmax(${c.ancho}px, ${c.pista})` : c.pista)).join(" "),
}

// La grilla de columnas solo desde `lg`: debajo cada fila es una tarjeta.
const esAncho = ref(typeof window === "undefined" ? true : window.matchMedia("(min-width: 1024px)").matches)
let consultaAncho = null
const alCambiarAncho = (e) => {
  esAncho.value = e.matches
}

const ariaSort = (col) => {
  if (!col.ordena) return undefined
  if (orden.value.clave !== col.ordena) return "none"
  return orden.value.sentido === "asc" ? "ascending" : "descending"
}

// «11-10-2026, 02:38» en dos lineas, como la suya.
const partesDeFecha = (iso) => String(formatearFechaHoraCorta(iso) || "").split(/,?\s+(?=\d{1,2}:\d{2})/)

const route = useRoute()
const router = useRouter()

// La ruta YA trae el id que espera la API («company-001»). Hasta el
// paquete 7 se le volvia a poner el prefijo --«company-company-001»-- y
// andaba solo porque la API pela todos los prefijos: el mismo error que
// dejo al contador del menu sin aparecer nunca para un usuario de empresa.
const companyId = computed(() => String(route.params.empresaId || ""))

const {
  equipos,
  visibles,
  resumen,
  conteoPorGrupo,
  cargando,
  error,
  filtro,
  busqueda,
  plazo,
  orden,
  ordenarPor,
  hayFiltro,
  limpiarFiltros,
  cargar,
} = useEquiposSinReporte(companyId)

// LA IMAGEN SEGUN EL TIPO DE VEHICULO sale de la flota que el adaptador
// de activos ya tiene en memoria --una sola carga para toda la app--,
// cruzando por el id. Es como lo hace el diseño, y `/api/offline` no
// tiene que cambiar. Mientras la flota no llego, el icono generico.
const { activos } = useActivosService()
const activoPorId = computed(() => new Map((activos.value || []).map((a) => [a.id, a])))
const imagenDe = (equipo) => {
  const activo = activoPorId.value.get(equipo?.id)
  return activo ? getAssetImageMarkerVariant(activo)?.url || "" : ""
}
const tipoDe = (equipo) => {
  const activo = activoPorId.value.get(equipo?.id)
  return activo?.assetType ? getAssetTypeLabel(activo.assetType) : ""
}

const solapa = ref("ahora")
// La busqueda la comparten las dos solapas: se busca un equipo, no una lista.
const historial = useHistorialSinReporte(companyId, {
  activo: computed(() => solapa.value === "historial"),
  busqueda,
})
const cargandoSolapa = computed(() => (solapa.value === "ahora" ? cargando.value : historial.cargando.value))
const filasAExportar = computed(() =>
  solapa.value === "ahora" ? visibles.value.length : historial.visibles.value.length,
)

// «Limpiar filtros» limpia los de las dos solapas: es un solo panel.
const limpiarTodo = () => {
  limpiarFiltros()
  historial.limpiar()
}
// «Actualmente sin reportar» bajo el equipo del historial: los que estan
// HOY en la lista de ahora.
const idsSinReportar = computed(() => new Set(equipos.value.map((e) => e.id)))
// Las fechas elegibles: los 90 dias que la API puede mirar.
const diaDe = (fecha) => {
  const p = partesEnChile(fecha)
  return `${p.year}-${p.month}-${p.day}`
}
const hoy = diaDe(new Date())
const fechaMinima = diaDe(new Date(Date.now() - 90 * 86400000))

const filtrosAbiertos = ref(false)
const porPagina = ref(POR_PAGINA[0])
const numeroDePagina = ref(1)
const paginaActual = computed(() => pagina(visibles.value, numeroDePagina.value, porPagina.value))

// Filtrar u ordenar vuelve a la primera pagina: quedarse en la 3 de una
// lista que ahora tiene una sola se lee como que no hay nada.
watch([filtro, busqueda, plazo, orden, porPagina], () => {
  numeroDePagina.value = 1
})

// El elegido se guarda por id y se busca en la lista: el refresco de cada
// minuto trae objetos nuevos, y uno viejo dejaria el detalle congelado.
const elegidoId = ref(null)
const elegido = computed(() => equipos.value.find((e) => e.id === elegidoId.value) || null)
const elegir = (equipo) => {
  elegidoId.value = elegidoId.value === equipo.id ? null : equipo.id
}

const alTeclear = (e) => {
  if (e.key === "Escape") elegidoId.value = null
}
onMounted(() => {
  window.addEventListener("keydown", alTeclear)
  consultaAncho = window.matchMedia("(min-width: 1024px)")
  esAncho.value = consultaAncho.matches
  consultaAncho.addEventListener("change", alCambiarAncho)
})
onBeforeUnmount(() => {
  window.removeEventListener("keydown", alTeclear)
  consultaAncho?.removeEventListener("change", alCambiarAncho)
})

const copiadoId = ref(null)
let copiadoTimer = null
const copiarImei = async (equipo) => {
  try {
    await navigator.clipboard.writeText(String(equipo.imei))
  } catch {
    // Sin permiso de portapapeles (http, o el navegador lo niega): se
    // copia por la seleccion, que no pide permiso.
    const campo = document.createElement("textarea")
    campo.value = String(equipo.imei)
    document.body.appendChild(campo)
    campo.select()
    document.execCommand("copy")
    campo.remove()
  }
  copiadoId.value = equipo.id
  clearTimeout(copiadoTimer)
  copiadoTimer = setTimeout(() => {
    copiadoId.value = null
  }, 1500)
}
onBeforeUnmount(() => clearTimeout(copiadoTimer))

const verEnMapa = (equipo) => {
  const base = route.params.empresaId ? `/app/${route.params.empresaId}/activos` : "/activos"

  router.push({ path: base, query: { activo: equipo.id, lat: equipo.lat, lng: equipo.lng } })
}

const exportando = ref(false)
const exportar = async () => {
  exportando.value = true
  try {
    const empresa = route.params.empresaId || ""
    if (solapa.value === "ahora") await exportarEquiposSinReporte(visibles.value, { empresa })
    else await exportarHistorialSinReporte(historial.visibles.value, { empresa, periodo: historial.periodo.value === "fechas" ? `${historial.desde.value || "inicio"}-a-${historial.hasta.value || "hoy"}` : `${historial.dias.value}-dias` })
  } finally {
    exportando.value = false
  }
}
</script>

<style scoped>
/* La marca de lo que espera integracion, la de sus avisos. */
.integracion {
  margin-left: 6px;
  padding: 2px 6px;
  border-radius: 5px;
  background: #e8eeff;
  color: #63748e;
  font-size: 11px;
  font-weight: 400;
}
/* La cuenta de la solapa: su `rounded-full bg-slate-100 px-1 text-[12px]`. */
.cuenta {
  margin-left: 0.5rem;
  display: inline-flex;
  min-width: 1.25rem;
  align-items: center;
  justify-content: center;
  border-radius: 9999px;
  background: #f1f5f9;
  padding: 0 0.25rem;
  font-size: 12px;
}
</style>
