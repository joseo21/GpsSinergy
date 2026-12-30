<template>
  <section ref="raizRef" class="flex h-full min-h-0 flex-col overflow-hidden bg-[#f8fafc]">
    <!-- Filtros compartidos -->
    <header class="shrink-0 border-b border-[#d8dee8] bg-white p-2">
      <!-- Menú interno: solo cambia el contenido inferior -->
      <div class="mb-2 grid grid-cols-2 gap-1 rounded-lg border border-[#d8dee8] bg-[#f8fafc] p-1">
        <button
          type="button"
          class="flex h-8 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 text-[10px] font-black transition"
          :class="
            activePanelView === 'itinerarios'
              ? 'bg-[#102372] text-white shadow-sm'
              : 'text-[#102372] hover:bg-white hover:text-[#FF6600]'
          "
          @click="activePanelView = 'itinerarios'"
        >
          <span class="truncate">Itinerarios</span>

          <span
            class="rounded px-1.5 py-0.5 text-[9px] font-black"
            :class="
              activePanelView === 'itinerarios'
                ? 'bg-white/15 text-white'
                : 'bg-[#102372]/10 text-[#102372]'
            "
          >
            {{ filteredAssets.length }}
          </span>

          <span
            v-if="selectedAssetIds.length"
            class="rounded px-1.5 py-0.5 text-[9px] font-black"
            :class="
              activePanelView === 'itinerarios'
                ? 'bg-[#FF6600] text-white'
                : 'bg-[#FF6600]/10 text-[#FF6600]'
            "
          >
            {{ selectedAssetIds.length }} sel.
          </span>
        </button>

        <button
          type="button"
          class="flex h-8 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 text-[10px] font-black transition"
          :class="
            activePanelView === 'resumen-dia'
              ? 'bg-[#102372] text-white shadow-sm'
              : 'text-[#102372] hover:bg-white hover:text-[#FF6600]'
          "
          @click="activePanelView = 'resumen-dia'"
        >
          <span class="truncate">Resumen del día</span>

          <span
            v-if="routeResult?.rows?.length"
            class="rounded px-1.5 py-0.5 text-[9px] font-black"
            :class="
              activePanelView === 'resumen-dia'
                ? 'bg-white/15 text-white'
                : 'bg-[#102372]/10 text-[#102372]'
            "
          >
            {{ routeResult.rows.length }}
          </span>
        </button>
      </div>

      <div class="space-y-2">
        <!-- Buscador + selector de dispositivos + acciones -->
        <section class="relative">
          <!--
            Era una grilla de seis columnas fijas: no podia envolver, asi
            que con el panel angosto la fila se salia del ancho y quedaba
            cortada. Ahora es flex que envuelve, el buscador se lleva la
            linea entera cuando hace falta, y las acciones secundarias se
            agrupan en un menu.
          -->
          <div class="flex flex-wrap items-center gap-1.5">
            <div
              class="flex h-8 min-w-0 flex-1 basis-[220px] overflow-hidden rounded-lg border border-[#d8dee8] bg-white transition focus-within:border-[#FF6600] focus-within:ring-2 focus-within:ring-[#FF6600]/15 @max-lg/panel:basis-full"
            >
              <div class="relative min-w-0 flex-1">
                <span
                  class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-slate-400"
                >
                  ⌕
                </span>

                <input
                  v-model="searchTerm"
                  type="text"
                  placeholder="Buscar patente, dispositivo o conductor..."
                  class="h-full w-full bg-transparent pl-8 pr-7 text-[11px] font-semibold text-[#172033] outline-none placeholder:text-slate-400"
                  @focus="openDeviceDropdown"
                  @click="openDeviceDropdown"
                  @input="openDeviceDropdown"
                />

                <button
                  v-if="searchTerm"
                  type="button"
                  class="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-base leading-none text-slate-400 transition hover:text-[#FF6600]"
                  @click="clearSearchTerm"
                >
                  ×
                </button>
              </div>

              <div class="my-1.5 w-px shrink-0 bg-[#edf1f5]"></div>

              <button
                type="button"
                class="flex h-full w-[124px] shrink-0 cursor-pointer items-center justify-between gap-1.5 px-2 text-left transition hover:bg-[#fff7ed]"
                data-prueba="abrir-vehiculos"
                :title="selectedAssetsSummary"
                @click="showDeviceList = !showDeviceList"
              >
                <span
                  class="min-w-0 truncate text-[9.5px] font-black uppercase tracking-[0.06em] text-slate-500"
                >
                  {{ selectedAssetsSummary }}
                </span>

                <span
                  class="shrink-0 text-[11px] font-black text-[#102372] transition"
                  :class="showDeviceList ? 'rotate-180' : ''"
                >
                  ▾
                </span>
              </button>
            </div>

            <button
              type="button"
              class="h-8 shrink-0 cursor-pointer rounded-lg bg-[#102372] px-3 text-[10px] font-black text-white transition hover:bg-[#0c1b59]"
              @click="searchItinerary"
            >
              Buscar
            </button>

            <button
              type="button"
              class="h-8 shrink-0 cursor-pointer rounded-lg border border-[#d8dee8] bg-white px-3 text-[10px] font-black text-[#102372] transition hover:border-[#FF6600] hover:text-[#FF6600] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-[#d8dee8] disabled:hover:text-[#102372]"
              :disabled="!canRefreshItinerary"
              @click="refreshItinerary"
            >
              Actualizar
            </button>

            <button
              type="button"
              class="h-8 shrink-0 cursor-pointer rounded-lg border border-[#d8dee8] bg-white px-3 text-[10px] font-black text-[#102372] transition hover:border-[#FF6600] hover:text-[#FF6600] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-[#d8dee8] disabled:hover:text-[#102372] @max-lg/panel:hidden"
              :disabled="!canCompareRoute"
              @click="isRouteComparisonOpen = true"
            >
              Comparar
            </button>

            <div class="relative @max-lg/panel:hidden">
              <button
                type="button"
                class="flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[#d8dee8] bg-white px-3 text-[10px] font-black text-[#102372] transition hover:border-[#FF6600] hover:text-[#FF6600] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-[#d8dee8] disabled:hover:text-[#102372]"
                :disabled="!canExportItinerary"
                @click="toggleExportMenu"
              >
                Exportar
                <span class="text-[9px]" :class="showExportMenu ? 'rotate-180' : ''">v</span>
              </button>

              <div
                v-if="showExportMenu"
                class="absolute right-0 top-[36px] z-40 w-40 overflow-hidden rounded-lg border border-[#d8dee8] bg-white shadow-xl"
              >
                <button
                  type="button"
                  class="flex h-9 w-full cursor-pointer items-center justify-between px-3 text-left text-[10px] font-black text-[#102372] transition hover:bg-[#fff7ed] hover:text-[#FF6600]"
                  @click="exportItinerary('pdf')"
                >
                  PDF
                  <span class="text-[9px] text-slate-400">print</span>
                </button>

                <button
                  type="button"
                  class="flex h-9 w-full cursor-pointer items-center justify-between border-t border-[#edf1f5] px-3 text-left text-[10px] font-black text-[#102372] transition hover:bg-[#fff7ed] hover:text-[#FF6600]"
                  @click="exportItinerary('excel')"
                >
                  Excel
                  <span class="text-[9px] text-slate-400">.xlsx</span>
                </button>

                <button
                  type="button"
                  class="flex h-9 w-full cursor-pointer items-center justify-between border-t border-[#edf1f5] px-3 text-left text-[10px] font-black text-[#102372] transition hover:bg-[#fff7ed] hover:text-[#FF6600]"
                  @click="exportItinerary('csv')"
                >
                  CSV
                  <span class="text-[9px] text-slate-400">datos</span>
                </button>

                <button
                  type="button"
                  class="flex h-9 w-full cursor-pointer items-center justify-between border-t border-[#edf1f5] px-3 text-left text-[10px] font-black text-[#102372] transition hover:bg-[#fff7ed] hover:text-[#FF6600]"
                  data-prueba="exportar-kml"
                  @click="exportItinerary('kml')"
                >
                  KML
                  <span class="text-[9px] text-slate-400">ruta</span>
                </button>
              </div>
            </div>

            <button
              type="button"
              class="h-8 shrink-0 cursor-pointer rounded-lg border border-[#d8dee8] bg-white px-3 text-[10px] font-black text-[#102372] transition hover:border-[#FF6600] hover:text-[#FF6600] @max-lg/panel:hidden"
              @click="clearResult"
            >
              Limpiar
            </button>

            <!--
              Las mismas acciones, agrupadas, cuando no entran en la fila.
              Se arman desde `accionesSecundarias` y no se escriben dos
              veces: dos copias de la misma lista se separan a la primera
              que alguien agregue una opcion en un solo lado.
            -->
            <div class="relative hidden @max-lg/panel:block">
              <button
                type="button"
                class="flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[#d8dee8] bg-white px-2.5 text-[10px] font-black text-[#102372] transition hover:border-[#FF6600] hover:text-[#FF6600]"
                title="Más acciones"
                @click="showMoreMenu = !showMoreMenu"
              >
                Más
                <span class="text-[9px]" :class="showMoreMenu ? 'rotate-180' : ''">v</span>
              </button>

              <div
                v-if="showMoreMenu"
                class="absolute right-0 top-[36px] z-40 w-44 overflow-hidden rounded-lg border border-[#d8dee8] bg-white shadow-xl"
              >
                <button
                  v-for="accion in accionesSecundarias"
                  :key="accion.id"
                  type="button"
                  class="flex h-9 w-full cursor-pointer items-center justify-between border-b border-[#edf1f5] px-3 text-left text-[10px] font-black text-[#102372] transition last:border-b-0 hover:bg-[#fff7ed] hover:text-[#FF6600] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white disabled:hover:text-[#102372]"
                  :disabled="accion.disabled"
                  @click="ejecutarAccionSecundaria(accion)"
                >
                  {{ accion.label }}
                  <span v-if="accion.detail" class="text-[9px] text-slate-400">
                    {{ accion.detail }}
                  </span>
                </button>
              </div>
            </div>
          </div>

          <div
            v-if="showDeviceList"
            class="absolute left-0 right-0 top-[36px] z-30 overflow-hidden rounded-lg border border-[#d8dee8] bg-white shadow-xl"
          >
            <div
              class="flex items-center justify-between gap-2 border-b border-[#edf1f5] bg-[#f8fafc] px-2 py-1.5"
            >
              <p class="truncate text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">
                Selección de dispositivos
              </p>

              <div class="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  class="h-7 cursor-pointer rounded-md px-2 text-[10px] font-black text-[#102372] transition hover:bg-[#102372]/10"
                  @click="selectAllVisibleAssets"
                >
                  Todos
                </button>

                <button
                  type="button"
                  class="h-7 cursor-pointer rounded-md px-2 text-[10px] font-black text-slate-500 transition hover:bg-slate-100 hover:text-[#FF6600]"
                  @click="clearSelectedAssets"
                >
                  Quitar
                </button>
              </div>
            </div>

            <div class="max-h-[180px] overflow-auto">
              <button
                v-for="asset in filteredAssets"
                :key="asset.id"
                type="button"
                :data-prueba="`vehiculo-${asset.patente || asset.id}`"
                class="grid w-full cursor-pointer grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-2 border-b border-[#edf1f5] px-2 py-1.5 text-left transition last:border-b-0 hover:bg-[#f8fafc]"
                :class="isAssetSelected(asset.id) ? 'bg-[#fff7ed]' : 'bg-white'"
                @click="toggleAsset(asset)"
              >
                <span
                  class="flex h-4 w-4 items-center justify-center rounded border text-[10px] font-black transition"
                  :class="
                    isAssetSelected(asset.id)
                      ? 'border-[#FF6600] bg-[#FF6600] text-white'
                      : 'border-[#cbd5e1] bg-white text-transparent'
                  "
                >
                  ✓
                </span>

                <span class="min-w-0">
                  <span class="flex min-w-0 items-center gap-1.5">
                    <span
                      class="h-2 w-2 shrink-0 rounded-full"
                      :class="statusDotClass(asset.estado)"
                    ></span>

                    <span class="truncate text-[11px] font-black text-[#102372]">
                      {{ asset.displayName || asset.patente }}
                    </span>
                  </span>

                  <span class="block truncate text-[10px] font-semibold text-slate-500">
                    {{ asset.deviceId }} · {{ asset.conductor || "Sin conductor" }}
                  </span>
                </span>

                <span
                  class="shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-black ring-1"
                  :class="statusChipClass(asset.estado)"
                >
                  {{ statusLabel(asset.estado) }}
                </span>
              </button>

              <div v-if="!filteredAssets.length" class="px-3 py-4 text-center">
                <p class="text-[11px] font-black text-[#102372]">Sin dispositivos</p>

                <p class="mt-1 text-[10px] font-semibold text-slate-500">No hay coincidencias.</p>
              </div>
            </div>
          </div>
        </section>

        <!-- Fechas compartidas -->
        <div class="grid grid-cols-5 gap-1 rounded-lg border border-[#d8dee8] bg-[#f8fafc] p-1">
          <button
            v-for="option in displayRangeOptions"
            :key="option.value"
            type="button"
            class="cursor-pointer rounded-md px-2 py-1.5 text-[10px] font-black transition"
            :class="
              dateRange === option.value
                ? 'bg-[#102372] text-white shadow-sm'
                : 'text-[#102372] hover:bg-white hover:text-[#FF6600]'
            "
            @click="handleDateRangeSelection(option.value)"
          >
            {{ option.label }}
          </button>
        </div>

        <div v-if="dateRange === 'custom'" class="grid grid-cols-2 gap-2">
          <CampoFecha
            v-model="fromDate"
            class="h-8 rounded-lg border border-[#d8dee8] bg-white px-2 text-[11px] font-semibold text-[#172033] outline-none transition focus:border-[#FF6600] focus:ring-2 focus:ring-[#FF6600]/15"
          />

          <CampoFecha
            v-model="toDate"
            class="h-8 rounded-lg border border-[#d8dee8] bg-white px-2 text-[11px] font-semibold text-[#172033] outline-none transition focus:border-[#FF6600] focus:ring-2 focus:ring-[#FF6600]/15"
          />
        </div>

        <div
          v-if="formError"
          class="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-bold text-red-700"
        >
          {{ formError }}
        </div>
      </div>
    </header>

    <!-- Contenido variable -->
    <!--
      EL PANEL MAS LIBRE (29-12-2026, pedido de José): con espacio, la zona de
      arriba (KPI, detenciones y viajes, alertas, «Filtrar por hora» y los
      graficos) y la tabla se reparten el alto con una division arrastrable;
      doble clic vuelve al tamaño por defecto. En el telefono no hay division:
      las secciones se pliegan y se desplaza la pagina. Se recuerda por persona.
    -->
    <main class="min-h-0 flex-1 p-2" :class="dividido ? 'flex flex-col overflow-hidden' : 'overflow-auto'" ref="cuerpoRef">
      <div v-if="routeResult && activePanelView === 'itinerarios'" :class="dividido ? 'flex min-h-0 flex-1 flex-col' : 'space-y-2'">
        <div
          class="space-y-2"
          :class="dividido ? 'min-h-0 shrink-0 overflow-y-auto overflow-x-hidden pb-1' : ''"
          :style="dividido ? estiloZonaArriba : null"
          data-prueba="zona-arriba-itinerario"
        >
        <ItinerarySummary :summary="routeResult.summary" :cargando="cargandoRecorrido" />

        <ItineraryTramos
          :routes="routeResult.routes || [routeResult]"
          :abierto="!panelPrefs.tramosPlegado"
          @update:abierto="(v) => cambiarPrefs({ tramosPlegado: !v })"
        />

        <div
          v-if="!routeResult.rows.length"
          class="rounded-lg border border-dashed border-[#cbd5e1] bg-white px-3 py-4 text-center"
        >
          <p class="text-[11px] font-black text-[#102372]">Sin puntos GPS para este rango</p>

          <p class="mt-1 text-[10px] font-semibold text-slate-500">
            Cambia la fecha o selecciona otro dispositivo.
          </p>
        </div>

        <!--
          LAS ALERTAS DEL PERIODO.
          La fila no se dibuja cuando no hubo ninguna: un interruptor y
          dos filtros para cero alertas es ruido en un panel que arranca
          en 380 px. Lo que SI se dice es cuando no se pudieron cargar.
        -->
        <div
          v-if="alertasDelPeriodo.length || errorDeAlertas"
          data-prueba="controles-alertas"
          class="rounded-xl border border-[#d8dee8] bg-white p-2"
        >
          <div class="flex flex-wrap items-center gap-2">
            <label
              class="flex cursor-pointer items-center gap-2 text-[11px] font-black text-[#102372]"
            >
              <input
                v-model="mostrarAlertas"
                type="checkbox"
                data-prueba="ver-alertas"
                class="h-4 w-4 cursor-pointer accent-[#FF6600]"
              />
              Alertas en el mapa
            </label>

            <span
              data-prueba="cuenta-alertas"
              class="ml-auto rounded-md bg-[#eef2ff] px-2 py-1 text-[9px] font-black uppercase tracking-[0.06em] text-[#102372]"
            >
              {{ alertasVisibles.length }}
              {{ alertasVisibles.length === 1 ? "alerta" : "alertas" }}
            </span>
          </div>

          <div v-if="mostrarAlertas" class="mt-2 grid gap-2">
            <!--
              LAS REGLAS SALEN DE LAS ALERTAS y no de las configuradas:
              un filtro que ofrece una regla que no disparó en este
              período se aprieta y deja el mapa vacío.
            -->
            <label v-if="reglasDeLasAlertas.length > 1" class="block">
              <select
                v-model="reglaDeAlertas"
                data-prueba="filtro-regla-alertas"
                class="h-8 w-full rounded-lg border border-[#d8dee8] bg-white px-2 text-[11px] font-bold text-[#172033] outline-none transition focus:border-[#FF6600] focus:ring-2 focus:ring-[#FF6600]/15"
              >
                <option value="todas">
                  Todas las reglas ({{ alertasDelPeriodo.length }})
                </option>
                <option v-for="r in reglasDeLasAlertas" :key="r.id" :value="r.id">
                  {{ r.nombre }} ({{ r.n }})
                </option>
              </select>
            </label>

            <div class="flex flex-wrap gap-1.5">
              <button
                type="button"
                data-prueba="nivel-todos"
                class="cursor-pointer rounded-full border px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.05em] transition"
                :class="
                  nivelDeAlertas === 'todos'
                    ? 'border-[#102372] bg-[#eef2ff] text-[#102372]'
                    : 'border-[#d8dee8] bg-white text-slate-500 hover:border-[#FF6600]'
                "
                @click="nivelDeAlertas = 'todos'"
              >
                Todos
              </button>

              <button
                v-for="n in nivelesPresentes"
                :key="n.id"
                type="button"
                :data-prueba="`nivel-${n.id}`"
                class="flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.05em] transition"
                :class="
                  nivelDeAlertas === n.id
                    ? 'border-[#102372] bg-[#eef2ff] text-[#102372]'
                    : 'border-[#d8dee8] bg-white text-slate-500 hover:border-[#FF6600]'
                "
                @click="nivelDeAlertas = n.id"
              >
                <span
                  class="h-[7px] w-[7px] shrink-0 rounded-full"
                  :style="{ background: n.color }"
                ></span>
                {{ n.rotulo }}
              </button>
            </div>
          </div>

          <p
            v-if="errorDeAlertas"
            data-prueba="error-alertas"
            class="m-0 mt-2 text-[10px] font-bold text-[#991b1b]"
          >
            {{ errorDeAlertas }}
          </p>
        </div>

        <!-- EL FILTRO POR HORA (28-12-2026, funcion autorizada «d»): deja los
             eventos de la tabla entre dos horas de Chile, en cada dia del periodo.
             Se pliega con un clic en su titulo (29-12-2026). -->
        <div
          v-if="routeResult.rows.length"
          class="rounded-xl border border-[#d8dee8] bg-white shadow-sm"
          data-prueba="filtro-hora"
        >
          <button
            type="button"
            class="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
            :aria-expanded="!panelPrefs.horaPlegado"
            data-prueba="titulo-filtro-hora"
            @click="cambiarPrefs({ horaPlegado: !panelPrefs.horaPlegado })"
          >
            <span class="text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">Filtrar por hora</span>
            <span v-if="panelPrefs.horaPlegado" class="truncate text-[11px] font-bold text-[#102372]" data-prueba="resumen-hora-plegado">{{ resumenCortoDelHorario }}</span>
          </button>
          <div v-show="!panelPrefs.horaPlegado" class="flex flex-wrap items-end gap-x-3 gap-y-1 border-t border-[#eef1f6] px-3 pb-2 pt-1">
          <label class="flex min-w-[120px] flex-col text-[10px] font-bold text-slate-500">
            Desde
            <CampoHora v-model="horaDesde" opcional etiqueta="Desde" clase-campo="h-8 min-w-0 flex-1 rounded-lg border border-[#d8dee8] bg-white px-1.5 text-[11px] font-bold text-[#102372] outline-none focus:border-[#ff6600]" />
          </label>
          <label class="flex min-w-[120px] flex-col text-[10px] font-bold text-slate-500">
            Hasta
            <CampoHora v-model="horaHasta" opcional etiqueta="Hasta" clase-campo="h-8 min-w-0 flex-1 rounded-lg border border-[#d8dee8] bg-white px-1.5 text-[11px] font-bold text-[#102372] outline-none focus:border-[#ff6600]" />
          </label>
          <button
            v-if="horaDesde || horaHasta"
            type="button"
            class="h-8 rounded-lg border border-[#d8dee8] bg-white px-2.5 text-[10px] font-black text-[#102372] hover:border-[#ff6600] hover:text-[#ff6600]"
            data-prueba="limpiar-hora"
            @click="horaDesde = ''; horaHasta = ''"
          >
            Quitar
          </button>
          <span class="min-w-0 flex-1 basis-full text-[10px] font-semibold text-slate-500" data-prueba="resumen-hora">{{ resumenDelHorario }}</span>
          </div>
        </div>

        <!-- LOS GRAFICOS AGREGADOS, sobre la tabla y plegables; se agregan con el
             boton «Gráficos» de la barra de la tabla (29-12-2026). -->
        <ItineraryCharts
          v-if="routeResult.rows.length"
          ref="itineraryChartsRef"
          compacto
          :rows="routeResult.rows"
          :summary="routeResult.summary"
          @update:chart-count="(n) => (cantidadGraficos = n)"
        />

        <p
          v-if="routeResult.rows.length && !filasDelHorario.length"
          class="rounded-xl border border-[#d8dee8] bg-white px-3 py-6 text-center text-[11px] font-semibold text-slate-500"
          data-prueba="sin-eventos-hora"
        >
          Ningún evento entre esas horas en el período.
        </p>
        </div>

        <!-- LA DIVISION: el mismo estilo que la barra naranja entre el panel y el
             mapa; mouse y dedo, y doble clic vuelve al tamaño por defecto. -->
        <div
          v-if="dividido && filasDelHorario.length"
          role="separator"
          aria-orientation="horizontal"
          aria-label="Cambiar el alto de la zona de arriba"
          title="Arrastrá para cambiar el alto · doble clic vuelve al tamaño por defecto"
          class="group relative my-1 h-2 shrink-0 cursor-row-resize touch-none rounded-full bg-[#d8dee8] transition hover:bg-[#FF6600]"
          data-prueba="division-itinerario"
          @pointerdown="empezarDivision"
          @dblclick="cambiarPrefs({ alto: null })"
        >
          <div class="absolute left-1/2 top-1/2 flex h-3 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#cbd5e1] bg-white shadow-sm">
            <span class="h-[2px] w-7 rounded-full bg-[#102372] group-hover:bg-[#FF6600]"></span>
          </div>
        </div>

        <ItineraryTable
          v-if="filasDelHorario.length"
          ref="itineraryTableRef"
          :class="dividido ? 'min-h-0 flex-1' : ''"
          :llenar="dividido"
          :cantidad-graficos="cantidadGraficos"
          :max-graficos="4"
          :tabla-completa="tablaCompleta"
          @graficos="abrirGraficos"
          @pantalla-completa="emit('alternar-tabla-completa')"
          :rows="filasDelHorario"
          :route="routeResult"
          :selected-point-id="selectedPointId"
          :alertas="alertasVisibles"
          :alerta-elegida-id="alertaElegidaId"
          :geocercas="useGeofenceLocationAddress ? geofences : []"
          @select-point="selectPoint"
          @select-alerta="elegirAlerta"
        />
      </div>

      <ItineraryDaySummary
        v-else-if="routeResult && activePanelView === 'resumen-dia'"
        :selected-assets="selectedAssets"
        :from-date="fromDate"
        :to-date="toDate"
        :dias="diasDelResumen"
        :cargando="cargandoResumen"
        :error="errorDelResumen"
        :mostrado="resumenMostrado"
      />

      <div
        v-else
        class="flex min-h-[180px] flex-col items-center justify-center rounded-lg border border-dashed border-[#cbd5e1] bg-white p-4 text-center"
      >
        <h3 class="text-[12px] font-black text-[#102372]">
          {{ activePanelView === "resumen-dia" ? "Sin resumen cargado" : "Sin recorrido cargado" }}
        </h3>

        <p class="mt-1 max-w-[230px] text-[10px] font-semibold leading-relaxed text-slate-500">
          Los filtros son compartidos. Selecciona dispositivos y presiona buscar.
        </p>

        <button
          type="button"
          class="mt-3 h-8 cursor-pointer rounded-lg bg-[#102372] px-4 text-[10px] font-black text-white transition hover:bg-[#0c1b59]"
          @click="searchItinerary"
        >
          {{ activePanelView === "resumen-dia" ? "Buscar resumen" : "Buscar recorrido" }}
        </button>
      </div>
    </main>

    <RoutePlanConfiguratorModal
      v-if="isRoutePlanConfiguratorOpen"
      v-model="isRoutePlanConfiguratorOpen"
      :routes="plannedRoutes"
      :selected-route-id="selectedPlannedRouteId"
      :current-route-points="routePlanCurrentRoutePoints"
      :current-route-asset="routePlanCurrentAsset"
      :current-route-label="activeRangeLabel"
      :corridors="corredoresDisponibles"
      @save="handleSavePlannedRoutes"
      @select-route="handleSelectPlannedRoute"
    />

    <RouteComparisonModal
      v-if="isRouteComparisonOpen"
      v-model="isRouteComparisonOpen"
      :assets="routeComparisonAssets"
      :route-result="routeResult"
      :range-label="activeRangeLabel"
      :selected-route-id="selectedPlannedRouteId"
      @open-route-configurator="openRoutePlanConfigurator"
    />

    <!-- EL PANEL DE GRAFICOS (29-12-2026): «Agregar gráfico» y los agregados. -->
    <Teleport to="body">
      <div
        v-if="graficosAbiertos"
        class="fixed w-[260px] max-w-[calc(100vw-16px)] overflow-hidden rounded-xl border border-[#d8dee8] bg-white shadow-2xl"
        :style="{ left: `${posGraficos.x}px`, top: `${posGraficos.y}px`, zIndex: 'var(--capa-menu-contextual)' }"
        data-prueba="panel-graficos"
      >
        <div class="flex items-center justify-between gap-2 border-b border-[#edf1f5] bg-[#f8fafc] px-3 py-2">
          <p class="text-[10px] font-black uppercase tracking-[0.12em] text-[#102372]">Gráficos ({{ cantidadGraficos }}/4)</p>
          <button
            type="button"
            class="rounded-md bg-[#102372] px-2.5 py-1 text-[10px] font-black text-white hover:bg-[#182f8c] disabled:cursor-not-allowed disabled:bg-slate-300"
            :disabled="cantidadGraficos >= 4"
            data-prueba="agregar-grafico"
            @click="agregarGrafico"
          >
            + Agregar gráfico
          </button>
        </div>
        <ul class="max-h-[220px] overflow-auto p-2">
          <li v-for="g in listaDeGraficos" :key="g.id" class="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-[11px] font-bold text-[#172033] hover:bg-[#f8fafc]">
            <span class="min-w-0 truncate">{{ g.titulo }}</span>
            <button type="button" class="shrink-0 rounded-md px-1.5 text-[11px] font-black text-red-600 hover:bg-red-50" :aria-label="`Quitar ${g.titulo}`" @click="quitarGrafico(g.id)">×</button>
          </li>
          <li v-if="!listaDeGraficos.length" class="px-2 py-3 text-center text-[11px] font-semibold text-slate-500">Sin gráficos. Se muestran sobre la tabla.</li>
        </ul>
      </div>
    </Teleport>
  </section>
</template>

<script setup>
import { asegurarPreferencias, guardarPreferencia, leerPreferencia } from "../../../services/preferences/apiPreferencesAdapter.js"
import CampoFecha from "../../ui/CampoFecha.vue"
import CampoHora from "../../ui/CampoHora.vue"
import { rutaEnKml, tramosParaKml } from "../../../utils/activos/rutaEnKml.js"
import { descargarArchivo } from "../../../utils/descargarArchivo.js"
import { nombreDeDescarga } from "../../../utils/reports/nombreDeDescarga.js"
import { filtrarPorHora, horarioActivo } from "../../../utils/activos/filtroPorHora.js"
import { avisarPedido } from "../../../utils/red/pedidoCortado.js"
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { useRoute } from "vue-router"

import { useGeofences } from "../../../composables/activos/geocercas/useGeofences.js"

import ItineraryDaySummary from "./ItineraryDaySummary.vue"
import ItinerarySummary from "./ItinerarySummary.vue"
import ItineraryTramos from "./ItineraryTramos.vue"
import ItineraryTable from "./ItineraryTable.vue"

import { useItineraryAlertas } from "../../../composables/activos/itinerarios/useItineraryAlertas.js"
import { useItineraryAssets } from "../../../composables/activos/itinerarios/useItineraryAssets.js"
import { useItineraryFilters } from "../../../composables/activos/itinerarios/useItineraryFilters.js"
import { useItineraryRoute } from "../../../composables/activos/itinerarios/useItineraryRoute.js"
import { useResumenDiarioFlota } from "../../../composables/activos/itinerarios/useResumenDiarioFlota.js"
import { usePlannedRouteCatalog } from "../../../composables/activos/routes/usePlannedRouteCatalog.js"
import { useRouteComparisonUiState } from "../../../composables/activos/routes/useRouteComparisonUiState.js"

import { addDays, buildItineraryResult } from "../../../data/itineraryData.js"
import {
  idDeEquipo,
  NIVELES_DE_ALERTA,
} from "../../../utils/activos/itineraryAlertUtils.js"

const ItineraryCharts = defineAsyncComponent(() => import("./ItineraryCharts.vue"))
const RouteComparisonModal = defineAsyncComponent(
  () => import("../routes/RouteComparisonModal.vue"),
)
const RoutePlanConfiguratorModal = defineAsyncComponent(
  () => import("../routes/RoutePlanConfiguratorModal.vue"),
)

const itineraryChartsRef = ref(null)
const showExportMenu = ref(false)
const isRouteComparisonOpen = ref(false)
const isRoutePlanConfiguratorOpen = ref(false)
// La empresa activa sale de la ruta del router, igual que en ActivosView.
// Se lee aca y no como prop para no atravesar tres componentes con un
// dato que ya esta en la URL.
const rutaActual = useRoute()
const empresaActiva = computed(() => String(rutaActual.params.empresaId || ""))

const { plannedRoutes, savePlannedRoutes, cargarRutasPlanificadas } = usePlannedRouteCatalog({
  companyId: empresaActiva,
})

// El plan vive en la base: hay que pedirlo. Se dispara al montar el
// panel y no al importar el catalogo, porque sin sesion abierta la
// llamada daria 401 antes de que nadie mire una ruta.
onMounted(() => {
  cargarRutasPlanificadas().catch((e) => {
    avisarPedido("[rutas esperadas] no se pudieron cargar:", e)
  })
})

const { geofences } = useGeofences({ companyId: empresaActiva })

/** Solo las de tipo ruta sirven como corredor de una ruta esperada. */
const corredoresDisponibles = computed(() => {
  return geofences.value.filter((geocerca) => geocerca.type === "route")
})
const { setRouteComparisonModalOpen } = useRouteComparisonUiState()
const selectedPlannedRouteId = ref("")
const routePlanAssetId = ref("")

const props = defineProps({
  // «Usar geocerca como dirección» de Flota (30-12-2026): la tabla del
  // recorrido muestra la geocerca y debajo la direccion real.
  useGeofenceLocationAddress: { type: Boolean, default: true },
  // La tabla en pantalla completa (la decide Flota, 29-12-2026).
  tablaCompleta: { type: Boolean, default: false },
  activos: {
    type: Array,
    default: () => [],
  },
  contextRequest: {
    type: Object,
    default: null,
  },
})

const emit = defineEmits([
  "route-selected",
  "point-selected",
  "clear-route",
  // POR UN CANAL PROPIO Y NO POR `route-selected`: ese reinicia el punto
  // seleccionado y la seccion activa (`handleItineraryRouteSelected`),
  // asi que reemitirlo al mover un filtro le borraria a la persona el
  // punto que estaba mirando. Es el mismo molde que `point-selected`.
  "alertas-itinerario",
  "alternar-tabla-completa",
])

/* ── EL PANEL MAS LIBRE (29-12-2026) ─────────────────────────────────────
 * La division entre la zona de arriba y la tabla, el plegado de «Detenciones
 * y viajes» y de «Filtrar por hora», y los graficos de la barra. Se recuerda
 * por persona en `/api/me/preferences` (`itinerario-panel`), solo al tocar.
 */
const CLAVE_PANEL = "itinerario-panel"
const panelPrefs = ref({ alto: null, tramosPlegado: false, horaPlegado: false })
asegurarPreferencias().then(() => {
  const g = leerPreferencia(CLAVE_PANEL)
  if (g && typeof g === "object") panelPrefs.value = { ...panelPrefs.value, ...g }
}).catch(() => {})
let relojPanel
const cambiarPrefs = (cambios) => {
  panelPrefs.value = { ...panelPrefs.value, ...cambios }
  clearTimeout(relojPanel)
  relojPanel = setTimeout(() => {
    guardarPreferencia(CLAVE_PANEL, panelPrefs.value).catch(() => {})
  }, 600)
}
onBeforeUnmount(() => clearTimeout(relojPanel))

// En el telefono no hay division: la pagina se desplaza.
const CONSULTA_MOVIL = "(max-width: 767.98px)"
const esMovil = ref(typeof window !== "undefined" && Boolean(window.matchMedia?.(CONSULTA_MOVIL).matches))
let consultaMovil = null
const alCambiarMovil = (e) => { esMovil.value = e.matches }
onMounted(() => {
  consultaMovil = window.matchMedia?.(CONSULTA_MOVIL)
  consultaMovil?.addEventListener?.("change", alCambiarMovil)
})
onBeforeUnmount(() => consultaMovil?.removeEventListener?.("change", alCambiarMovil))

const cuerpoRef = ref(null)
// LA DIVISION SOLO CON LUGAR: con el panel de alto fijo (por debajo de 1.280 px,
// o una ventana chata) la cabecera de Itinerarios se lleva casi todo y la tabla
// quedaria de unos pocos pixeles. Ahi se apila y se desplaza, como antes.
const raizRef = ref(null)
const altoDelPanel = ref(0)
let observadorDelPanel = null
onMounted(() => {
  if (typeof ResizeObserver === "undefined" || !raizRef.value) return
  observadorDelPanel = new ResizeObserver(([e]) => { altoDelPanel.value = Math.round(e.contentRect.height) })
  observadorDelPanel.observe(raizRef.value)
})
onBeforeUnmount(() => observadorDelPanel?.disconnect())
const ALTO_PARA_DIVIDIR = 600
const dividido = computed(() => Boolean(routeResult.value && activePanelView.value === "itinerarios" && !esMovil.value
  && altoDelPanel.value >= ALTO_PARA_DIVIDIR && routeResult.value.rows?.length))
const estiloZonaArriba = computed(() => (panelPrefs.value.alto ? { height: `${panelPrefs.value.alto}px` } : { maxHeight: "45%" }))

const empezarDivision = (e) => {
  if (e.pointerType === "mouse" && e.button !== 0) return
  const zona = cuerpoRef.value?.querySelector('[data-prueba="zona-arriba-itinerario"]')
  const cuerpo = cuerpoRef.value
  if (!zona || !cuerpo) return
  const inicioY = e.clientY
  const inicioAlto = zona.getBoundingClientRect().height
  // La tabla conserva al menos 120 px; si ya no habia mas lugar, igual se
  // puede crecer desde donde esta (la tabla se desplaza adentro).
  const tope = Math.max(inicioAlto, cuerpo.getBoundingClientRect().height - 120)
  const asa = e.currentTarget
  try { asa.setPointerCapture(e.pointerId) } catch { /* sin captura igual anda */ }
  const mover = (ev) => {
    const alto = Math.round(Math.min(Math.max(48, inicioAlto + ev.clientY - inicioY), Math.max(48, tope)))
    panelPrefs.value = { ...panelPrefs.value, alto }
  }
  const soltar = () => {
    asa.removeEventListener("pointermove", mover)
    asa.removeEventListener("pointerup", soltar)
    asa.removeEventListener("pointercancel", soltar)
    cambiarPrefs({ alto: panelPrefs.value.alto })
  }
  asa.addEventListener("pointermove", mover)
  asa.addEventListener("pointerup", soltar)
  asa.addEventListener("pointercancel", soltar)
}

// Los graficos, desde el boton de la barra de la tabla.
const cantidadGraficos = ref(0)
const graficosAbiertos = ref(false)
const posGraficos = ref({ x: 0, y: 0 })
const listaDeGraficos = computed(() => {
  void cantidadGraficos.value
  return itineraryChartsRef.value?.listaDeGraficos?.() || []
})
const abrirGraficos = (rect) => {
  const ancho = 260
  posGraficos.value = {
    x: Math.max(8, Math.min(rect.right - ancho, window.innerWidth - ancho - 8)),
    y: rect.bottom + 6 + 220 > window.innerHeight ? Math.max(8, rect.top - 6 - 220) : rect.bottom + 6,
  }
  graficosAbiertos.value = !graficosAbiertos.value
}
// Al agregar, el grafico nuevo se trae a la vista (la zona de arriba se desplaza).
const agregarGrafico = async () => {
  itineraryChartsRef.value?.addChart?.()
  await nextTick()
  const graficos = cuerpoRef.value?.querySelectorAll('[data-prueba="grafico-itinerario"]')
  graficos?.[graficos.length - 1]?.scrollIntoView?.({ block: "nearest" })
}
const quitarGrafico = (id) => itineraryChartsRef.value?.removeChart?.(id)
const cerrarGraficosConEsc = (e) => { if (e.key === "Escape") graficosAbiertos.value = false }
const cerrarGraficosAfuera = (e) => { if (!e.target.closest?.('[data-prueba="panel-graficos"]')) graficosAbiertos.value = false }
watch(graficosAbiertos, (abierto) => {
  window.removeEventListener("keydown", cerrarGraficosConEsc)
  document.removeEventListener("pointerdown", cerrarGraficosAfuera)
  if (abierto) {
    window.addEventListener("keydown", cerrarGraficosConEsc)
    setTimeout(() => document.addEventListener("pointerdown", cerrarGraficosAfuera), 0)
  }
})
onBeforeUnmount(() => {
  window.removeEventListener("keydown", cerrarGraficosConEsc)
  document.removeEventListener("pointerdown", cerrarGraficosAfuera)
})

/*
 * LAS ALERTAS DEL PERIODO, con estado LOCAL: ver el comentario de
 * `useItineraryAlertas`. La bandeja de Operacion tiene estado de modulo
 * --lo comparte con la campana-- y esto es otra pregunta.
 */
const {
  alertas: alertasDelPeriodo,
  error: errorDeAlertas,
  mostrar: mostrarAlertas,
  reglaElegida: reglaDeAlertas,
  nivelElegido: nivelDeAlertas,
  elegidaId: alertaElegidaId,
  reglas: reglasDeLasAlertas,
  visibles: alertasVisibles,
  cargar: cargarAlertasDelPeriodo,
  limpiar: limpiarAlertas,
  elegir: elegirAlerta,
} = useItineraryAlertas()

/*
 * Solo los niveles QUE APARECEN en el periodo. Ofrecer «critica» cuando
 * no hubo ninguna critica es ofrecer un filtro que vacia el mapa.
 */
const nivelesPresentes = computed(() => {
  const hay = new Set(alertasDelPeriodo.value.map((a) => a.nivel))

  return NIVELES_DE_ALERTA.filter((n) => hay.has(n.id))
})

const getLocalDateString = () => {
  const date = new Date()
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")

  return `${year}-${month}-${day}`
}

const latestDate = getLocalDateString()

const rangeOptions = [
  {
    value: "today",
    label: "Hoy",
  },
  {
    value: "yesterday",
    label: "Ayer",
  },
  {
    value: "week",
    label: "7 días",
  },
  {
    value: "last-week",
    label: "Ultima semana",
  },
  {
    value: "custom",
    label: "Fecha",
  },
]

const displayRangeOptions = computed(() => {
  return rangeOptions.map((option) => {
    if (option.value === "week") {
      return {
        ...option,
        label: "Esta semana",
      }
    }

    return option
  })
})

const normalizeText = (value) => {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
}

const normalizeAssetId = (value) => {
  if (value && typeof value === "object") {
    return String(value.id || value.activoId || value.deviceId || value.patente || "").trim()
  }

  return String(value ?? "").trim()
}

const {
  activePanelView,
  searchTerm,
  showDeviceList,
  dateRange,
  fromDate,
  toDate,
  formError,
  activeRangeLabel,

  setDateRange,
  applyDateRange,
  openDeviceDropdown,
  clearSearchTerm,
} = useItineraryFilters({
  latestDate,
  addDays,
  rangeOptions,
})

const {
  selectedAssetIds,
  normalizedAssets,
  filteredAssets,
  selectedAssets,
  selectedAssetsSummary,
  primarySelectedAsset,

  toggleAsset,
  isAssetSelected,
  selectAllVisibleAssets,
  clearSelectedAssets,
} = useItineraryAssets({
  props,
  searchTerm,
  formError,
  normalizeText,
})

const {
  routeResult,
  selectedPointId,
  cargando: cargandoRecorrido,

  handleGenerateRoute,
  handleRefreshRoute,
  handleSelectPoint,
  handleClearRoute,
} = useItineraryRoute({
  emit,
  latestDate,
  selectedAssetIds,
  filteredAssets,
  selectedAssets,
  primarySelectedAsset,
  showDeviceList,
  fromDate,
  toDate,
  formError,
  applyDateRange,
  allowFallbackPoints: false,
  buildItineraryResult,
})

// El resumen del dia: los MISMOS vehiculos y fechas que Itinerarios, pedido
// solo con la vista abierta y solo si cambio algo (useResumenDiarioFlota).
const {
  dias: diasDelResumen,
  cargando: cargandoResumen,
  error: errorDelResumen,
  mostrado: resumenMostrado,
} = useResumenDiarioFlota({
  assets: selectedAssets,
  desde: fromDate,
  hasta: toDate,
  activo: computed(() => activePanelView.value === "resumen-dia" && Boolean(routeResult.value)),
})

// El filtro por hora de la tabla de eventos (vacio = sin filtro).
const horaDesde = ref("")
const horaHasta = ref("")
const filasDelHorario = computed(() => filtrarPorHora(routeResult.value?.rows || [], horaDesde.value, horaHasta.value))
const resumenCortoDelHorario = computed(() =>
  horarioActivo(horaDesde.value, horaHasta.value) ? `${horaDesde.value} a ${horaHasta.value} · ${filasDelHorario.value.length.toLocaleString("es-CL")} eventos` : "Sin filtro")
const resumenDelHorario = computed(() => {
  const total = routeResult.value?.rows?.length || 0
  if (!horarioActivo(horaDesde.value, horaHasta.value)) {
    return horaDesde.value || horaHasta.value
      ? "Elige las dos horas (distintas) para filtrar."
      : `Sin filtro: ${total.toLocaleString("es-CL")} eventos.`
  }
  const cruza = horaDesde.value > horaHasta.value ? " (cruza la medianoche)" : ""
  return `${filasDelHorario.value.length.toLocaleString("es-CL")} de ${total.toLocaleString("es-CL")} eventos entre las ${horaDesde.value} y las ${horaHasta.value}${cruza}, cada día del período.`
})

const lastHandledContextRequestId = ref("")
// La alerta que hay que dejar MARCADA cuando lleguen las del recorrido.
const alertaPendienteId = ref("")

const normalizeContextRange = (range) => {
  const allowedRanges = new Set(["today", "yesterday", "week", "last-week", "month", "last-month"])

  return allowedRanges.has(range) ? range : "today"
}

const applyContextRequest = async (request) => {
  if (!request?.id || lastHandledContextRequestId.value === request.id) return

  const targetAssetId = normalizeAssetId(request.assetId || request.activoId || request.asset)
  const targetPlate = normalizeText(request.plate || request.patente || request.activo?.patente)

  const targetAsset = normalizedAssets.value.find((asset) => {
    return (
      (targetAssetId && normalizeAssetId(asset) === targetAssetId) ||
      (targetPlate && normalizeText(asset.patente) === targetPlate)
    )
  })

  if (!targetAsset) return

  lastHandledContextRequestId.value = request.id
  activePanelView.value = request.panelView === "resumen-dia" ? "resumen-dia" : "itinerarios"
  searchTerm.value = ""
  showDeviceList.value = false

  const selectedTargetAssetId = String(targetAsset.id)

  selectedAssetIds.value =
    request.selectionMode === "append"
      ? [...new Set([...selectedAssetIds.value, selectedTargetAssetId])]
      : [selectedTargetAssetId]

  alertaPendienteId.value = request.alertaId ? String(request.alertaId) : ""

  if (/^\d{4}-\d{2}-\d{2}$/.test(String(request.fecha || ""))) {
    // UN DIA: el de la alerta que se vino a mirar.
    dateRange.value = "custom"
    fromDate.value = request.fecha
    toDate.value = request.fecha
  } else if (!request.keepRange) {
    setDateRange(normalizeContextRange(request.range))
  }

  await nextTick()

  handleGenerateRoute()
}

watch(
  [() => props.contextRequest, normalizedAssets],
  ([request]) => {
    void applyContextRequest(request)
  },
  {
    immediate: true,
  },
)

/**
 * Las alertas del recorrido que se acaba de armar.
 *
 * UN VEHICULO POR VEZ: con seleccion multiple se piden las del primario,
 * que es el que el mapa centra y el que la tabla ordena. Pedir las de
 * todos multiplicaria la consulta por vehiculo para pintar tramos de
 * recorridos que se superponen.
 */
const traerAlertasDelRecorrido = async () => {
  const asset = routeResult.value?.asset || primarySelectedAsset.value
  const equipo = idDeEquipo(asset)

  if (!equipo || !fromDate.value || !toDate.value) {
    limpiarAlertas()
    return
  }

  const lista = await cargarAlertasDelPeriodo({
    empresaId: empresaActiva.value,
    equipo,
    desde: fromDate.value,
    hasta: toDate.value,
  })

  const pendiente = alertaPendienteId.value
  if (pendiente && (lista || []).some((a) => String(a.id) === pendiente)) {
    alertaPendienteId.value = ""
    if (alertaElegidaId.value !== pendiente) elegirAlerta(pendiente)
  }
}

const searchItinerary = handleGenerateRoute
const refreshItinerary = handleRefreshRoute
const selectPoint = handleSelectPoint
const clearResult = handleClearRoute

/*
 * LAS ALERTAS SIGUEN AL RECORRIDO, Y NO AL BOTON.
 *
 * La primera version envolvia «Buscar» y «Actualizar», y se le escapaban
 * los otros dos caminos que generan un recorrido: los botones de rango
 * rapido (`handleDateRangeSelection`) y el pedido que llega desde otra
 * pantalla (`applyContextRequest`). Por ahi quedaban las alertas del
 * periodo ANTERIOR dibujadas sobre el recorrido nuevo, que es peor que no
 * mostrarlas.
 *
 * `routeResult` se reemplaza en un solo lugar --`rebuildRouteResult`, que
 * llaman esos cuatro caminos-- asi que mirarlo cubre todos, y las fechas
 * ya estan aplicadas (`applyDateRange()` corre antes).
 */
watch(
  routeResult,
  async (actual) => {
    if (!actual) {
      limpiarAlertas()
      return
    }

    await traerAlertasDelRecorrido()
  },
  { immediate: true },
)

/*
 * EL MAPA SE ENTERA POR SU PROPIO CANAL. Se manda la lista YA FILTRADA:
 * el filtro vive en un solo lado, y si el mapa recibiera todas y
 * filtrara por su cuenta serian dos reglas que se separan solas.
 */
watch(
  [alertasVisibles, alertaElegidaId],
  () => {
    emit("alertas-itinerario", {
      alertas: alertasVisibles.value,
      elegidaId: alertaElegidaId.value,
    })
  },
  { immediate: true },
)

const handleDateRangeSelection = (range) => {
  // El atajo cambia Desde y Hasta; la busqueda la dispara el `watch` de abajo,
  // el MISMO que sigue a las fechas escritas a mano y a los vehiculos.
  setDateRange(range)
}

/*
 * LOS KPI SIGUEN AL PERIODO (10-12-2026). Hasta esa fecha solo los atajos
 * volvian a buscar: escribir Desde o Hasta en «Fecha», o cambiar de vehiculo,
 * dejaba los KPI --y la tabla-- del periodo anterior debajo de las fechas
 * nuevas. Ahora todo cambio de periodo o de vehiculos vuelve a buscar, con un
 * respiro para no pedir por cada tecla ni por cada casilla. Antes de la
 * primera busqueda no se pide nada: eso lo decide «Buscar».
 */
let relojDeBusqueda = null
watch(
  () => [fromDate.value, toDate.value, selectedAssetIds.value.join(",")],
  (ahora, antes) => {
    if (!routeResult.value || String(ahora) === String(antes)) return
    if (!fromDate.value || !toDate.value) return
    clearTimeout(relojDeBusqueda)
    relojDeBusqueda = setTimeout(() => handleRefreshRoute(), 350)
  },
)
onBeforeUnmount(() => clearTimeout(relojDeBusqueda))

const canRefreshItinerary = computed(() => {
  return Boolean(routeResult.value)
})

const canExportItinerary = computed(() => {
  return Boolean(routeResult.value?.rows?.length)
})

const routeComparisonAssets = computed(() => {
  return selectedAssets.value.length ? selectedAssets.value : filteredAssets.value
})

const canCompareRoute = computed(() => {
  return Boolean(routeComparisonAssets.value.length || routeResult.value?.rows?.length)
})

const showMoreMenu = ref(false)

/**
 * Las acciones que se esconden cuando el panel no da para toda la fila.
 *
 * La lista vive aca y la fila y el menu la leen: escritas dos veces se
 * separan a la primera que alguien agregue una opcion en un solo lado.
 *
 * Los tres formatos de exportacion van planos y no en un submenu: un
 * menu adentro de otro, en un panel de 320 px, es peor que tres lineas.
 */
const accionesSecundarias = computed(() => [
  {
    id: "comparar",
    label: "Comparar",
    disabled: !canCompareRoute.value,
    run: () => {
      isRouteComparisonOpen.value = true
    },
  },
  {
    id: "pdf",
    label: "Exportar PDF",
    detail: "print",
    disabled: !canExportItinerary.value,
    run: () => exportItinerary("pdf"),
  },
  {
    id: "excel",
    label: "Exportar Excel",
    detail: ".xlsx",
    disabled: !canExportItinerary.value,
    run: () => exportItinerary("excel"),
  },
  {
    id: "csv",
    label: "Exportar CSV",
    detail: "datos",
    disabled: !canExportItinerary.value,
    run: () => exportItinerary("csv"),
  },
  {
    id: "kml",
    label: "Exportar KML",
    detail: "ruta",
    disabled: !canExportItinerary.value,
    run: () => exportItinerary("kml"),
  },
  {
    id: "limpiar",
    label: "Limpiar",
    disabled: false,
    run: () => clearResult(),
  },
])

const ejecutarAccionSecundaria = (accion) => {
  if (accion.disabled) return

  showMoreMenu.value = false
  accion.run()
}

const routePlanAssetOptions = computed(() => {
  const options = [
    ...routeComparisonAssets.value,
    ...(Array.isArray(routeResult.value?.assets) ? routeResult.value.assets : []),
    routeResult.value?.asset,
    primarySelectedAsset.value,
  ].filter(Boolean)

  const seenIds = new Set()

  return options.filter((asset) => {
    const assetId = normalizeAssetId(asset)

    if (!assetId || seenIds.has(assetId)) return false

    seenIds.add(assetId)
    return true
  })
})

const routePlanCurrentAsset = computed(() => {
  const currentAssetId = normalizeAssetId(routePlanAssetId.value)

  return (
    routePlanAssetOptions.value.find((asset) => normalizeAssetId(asset) === currentAssetId) ||
    routeResult.value?.asset ||
    primarySelectedAsset.value ||
    routeComparisonAssets.value[0] ||
    null
  )
})

const getRouteRowsForAsset = (assetId) => {
  const result = routeResult.value
  const normalizedAssetId = normalizeAssetId(assetId)

  if (!result) return []

  const routes = Array.isArray(result.routes) ? result.routes : []
  const selectedRoute = routes.find((route) => {
    return normalizeAssetId(route.asset) === normalizedAssetId
  })

  if (selectedRoute?.rows?.length) {
    return selectedRoute.rows
  }

  const rows = Array.isArray(result.rows) ? result.rows : []

  if (!normalizedAssetId) return rows

  const rowsHaveAssetIds = rows.some((row) => normalizeAssetId(row.assetId || row.asset))

  if (rowsHaveAssetIds) {
    return rows.filter((row) => {
      return normalizeAssetId(row.assetId || row.asset) === normalizedAssetId
    })
  }

  return normalizeAssetId(result.asset) === normalizedAssetId ? rows : []
}

const routePlanCurrentRoutePoints = computed(() => {
  const currentAssetId = normalizeAssetId(routePlanCurrentAsset.value)
  const routeRows = getRouteRowsForAsset(currentAssetId)

  return routeRows.length ? routeRows : routeResult.value?.rows || []
})

const openRoutePlanConfigurator = (payload = "") => {
  const options = payload && typeof payload === "object" ? payload : { routeId: payload }
  const routeId = String(options.routeId || "").trim()

  routePlanAssetId.value = normalizeAssetId(
    options.assetId || options.asset || routePlanCurrentAsset.value,
  )
  selectedPlannedRouteId.value = routeId
  isRouteComparisonOpen.value = false
  isRoutePlanConfiguratorOpen.value = true
}

const handleSavePlannedRoutes = async (routes) => {
  try {
    await savePlannedRoutes(routes)
  } catch (e) {
    // Guardar contra la base puede fallar; en localStorage no podia. Si
    // se calla, quien acomodo diez paradas cree que quedaron guardadas.
    formError.value = "No se pudieron guardar las rutas esperadas. Revisá la conexión."
    avisarPedido("[rutas esperadas] no se pudieron guardar:", e)
  }
}

const handleSelectPlannedRoute = (routeId) => {
  selectedPlannedRouteId.value = routeId || ""
}

const toggleExportMenu = () => {
  if (!canExportItinerary.value) return

  showExportMenu.value = !showExportMenu.value
}

const getItineraryPanelExportService = () => {
  return import("../../../services/itinerarios/itineraryPanelExportService.js")
}

const itineraryTableRef = ref(null)

const getItineraryExportContextInput = (exportRows = null) => {
  return {
    routeResult: routeResult.value,
    fromDate: fromDate.value,
    toDate: toDate.value,
    selectedAssetsSummary: selectedAssetsSummary.value,
    activeRangeLabel: activeRangeLabel.value,
    exportRows,
    /*
     * Las columnas que el usuario esta viendo, con su orden y lo que
     * escondio. El exportador no las arma: las recibe, porque quien las
     * decide es la tabla.
     */
    columns: itineraryTableRef.value?.visibleColumns || null,
    getCellValue: itineraryTableRef.value?.getCellValue || null,
  }
}

const waitForAnimationFrame = () => {
  return new Promise((resolve) => {
    window.requestAnimationFrame(resolve)
  })
}

const wait = (milliseconds) => {
  return new Promise((resolve) => {
    window.setTimeout(resolve, milliseconds)
  })
}

const getExportCharts = async ({ requireImages = true } = {}) => {
  const previousPanelView = activePanelView.value

  if (previousPanelView !== "itinerarios") {
    activePanelView.value = "itinerarios"
    await nextTick()
  }

  for (let attempt = 0; attempt < 12; attempt += 1) {
    await nextTick()
    await waitForAnimationFrame()

    const charts = await itineraryChartsRef.value?.getExportCharts?.({
      includeImages: requireImages,
    })

    const chartItems = charts?.items || []
    const chartsAreDisabled = charts?.enabled === false || chartItems.length === 0
    const hasImages = chartItems.length > 0 && chartItems.every((chart) => chart.image)
    const hasNativeChartData =
      chartItems.length > 0 &&
      chartItems.every((chart) => Array.isArray(chart.values) && chart.values.length > 0)

    if (
      chartsAreDisabled ||
      (requireImages && hasImages) ||
      (!requireImages && hasNativeChartData)
    ) {
      if (previousPanelView !== "itinerarios") {
        activePanelView.value = previousPanelView
        await nextTick()
      }

      return charts
    }

    await wait(60)
  }

  if (previousPanelView !== "itinerarios") {
    activePanelView.value = previousPanelView
    await nextTick()
  }

  return {}
}

const getResolvedItineraryExportContext = async (exportService) => {
  const exportRows = await exportService.resolveItineraryExportRows(routeResult.value?.rows || [])

  return exportService.createItineraryExportContext(getItineraryExportContextInput(exportRows))
}

const exportItineraryPdf = async () => {
  const [exportService, charts] = await Promise.all([
    getItineraryPanelExportService(),
    getExportCharts(),
  ])
  const context = await getResolvedItineraryExportContext(exportService)
  const report = exportService.buildItineraryExportReportData(context, charts)

  try {
    const { exportItineraryPdfReport } =
      await import("../../../services/itinerarios/itineraryExportService.js")

    await exportItineraryPdfReport(report)
  } catch {
    formError.value = "No se pudo crear el PDF nativo. Se abrio la version imprimible."
    exportService.openPrintableItineraryReport({
      html: exportService.buildItineraryPrintableHtml(context, charts),
      fallbackFilename: exportService.buildItineraryExportFilename(context, "html"),
    })
  }
}

const exportItineraryExcel = async () => {
  const [exportService, charts] = await Promise.all([
    getItineraryPanelExportService(),
    getExportCharts({ requireImages: false }),
  ])
  const context = await getResolvedItineraryExportContext(exportService)
  const report = exportService.buildItineraryExportReportData(context, charts)

  try {
    const { exportItineraryExcelWorkbook } =
      await import("../../../services/itinerarios/itineraryExportService.js")

    await exportItineraryExcelWorkbook(report)
  } catch {
    formError.value = "No se pudo crear el XLSX. Se descargo el reporte en formato HTML."
    exportService.downloadTextFile({
      content: exportService.buildItineraryExcelFallbackHtml(context, charts),
      filename: exportService.buildItineraryExportFilename(context, "html"),
      type: "text/html;charset=utf-8;",
    })
  }
}

const exportItineraryCsv = async () => {
  const exportService = await getItineraryPanelExportService()
  const context = await getResolvedItineraryExportContext(exportService)

  exportService.downloadTextFile({
    content: exportService.buildItineraryCsvContent(context),
    filename: exportService.buildItineraryExportFilename(context, "csv"),
    type: "text/csv;charset=utf-8;",
  })
}

// LA RUTA EN KML (28-12-2026, funcion autorizada «i»): todos los puntos del
// recorrido, sin el filtro por hora de la tabla.
const exportItineraryKml = () => {
  const resultado = routeResult.value
  if (!resultado?.rows?.length) return
  const activos = resultado.assets?.length ? resultado.assets : [resultado.asset].filter(Boolean)
  const nombres = new Map(activos.map((a) => [String(a.id), a.patente || a.displayName || a.nombrePantalla || a.name || a.vehiculo || ""]))
  const nombreDe = (id) => nombres.get(String(id)) || nombres.get(String(resultado.asset?.id)) || "Vehículo"
  const tramos = tramosParaKml(resultado.rows.map((r) => ({ ...r, assetId: r.assetId || resultado.asset?.id })), nombreDe)
  const nombre = activos.length === 1 ? nombreDe(activos[0].id) : `${activos.length} vehículos`
  const kml = rutaEnKml({ titulo: `Recorrido · ${nombre} · ${fromDate.value} a ${toDate.value}`, tramos })
  descargarArchivo(
    new Blob([kml], { type: "application/vnd.google-earth.kml+xml" }),
    nombreDeDescarga({ informe: "Recorrido", empresa: nombre, desde: fromDate.value, hasta: toDate.value, extension: "kml" }),
  )
}

const exportItinerary = async (format) => {
  if (!canExportItinerary.value) return

  showExportMenu.value = false

  if (format === "kml") {
    exportItineraryKml()
    return
  }

  if (format === "csv") {
    await exportItineraryCsv()
    return
  }

  if (format === "excel") {
    await exportItineraryExcel()
    return
  }

  await exportItineraryPdf()
}

const statusLabel = (estado) => {
  const labels = {
    moving: "Ruta",
    idle: "Espera",
    stopped: "Detenido",
    offline: "Offline",
  }

  return labels[estado] || "Sin estado"
}

const statusDotClass = (estado) => {
  const classes = {
    moving: "bg-emerald-500",
    idle: "bg-sky-500",
    stopped: "bg-[#ff6600]",
    offline: "bg-slate-400",
  }

  return classes[estado] || "bg-slate-400"
}

const statusChipClass = (estado) => {
  const classes = {
    moving: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    idle: "bg-sky-50 text-sky-700 ring-sky-200",
    stopped: "bg-[#fff3eb] text-[#ff6600] ring-[#ffd7bd]",
    offline: "bg-slate-100 text-slate-500 ring-slate-200",
  }

  return classes[estado] || "bg-slate-100 text-slate-500 ring-slate-200"
}

watch(
  isRouteComparisonOpen,
  (isOpen) => {
    setRouteComparisonModalOpen(isOpen)
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  setRouteComparisonModalOpen(false)
})
</script>
