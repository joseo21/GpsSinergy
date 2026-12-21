<!--
  «EJECUTAR INFORME» EN DOS PASOS (diseño elegido por el usuario; vista
  previa el 04-12-2026, ES la pantalla desde el 10-12-2026, cuando reemplazo
  a `ReportExecutionModal`).

  Adentro, lo de siempre: el mismo composable, los mismos filtros de cada
  informe y la misma vista previa con sus exportaciones. La forma:

    computador (desde 768 px)   1 Configurar: periodo y opciones a la
                                izquierda, la tabla de vehiculos a la
                                derecha y el pie con la seleccion y
                                «Generar · N vehículos». 2 Vista previa a
                                todo el ancho, con «Volver a configurar».
    celular (y acostado)        una pantalla con el periodo, la tarjeta
                                «Vehículos», «Más filtros» y la barra fija;
                                la tarjeta abre «Elegir vehículos».

  NINGUNO ELEGIDO ES TODOS (`ningunoEsTodos` del composable): el cuadro abre
  sin vehiculos marcados y el boton dice «Generar · todos los vehículos».
-->
<template>
  <div
    v-if="modelValue"
    class="fixed inset-0 z-[2140] flex items-stretch justify-center bg-slate-950/55 md:items-center md:p-4"
    v-cuadro="closeModal"
  >
    <section
      class="relative flex h-full w-full flex-col overflow-hidden bg-white shadow-[0_24px_80px_rgba(15,23,42,0.34)]"
      :class="esMovil ? '' : 'h-[min(780px,100%)] max-w-[1180px] rounded-xl'"
      data-prueba="dialogo-ejecutar"
      :data-paso="paso"
    >
      <header class="flex shrink-0 items-start justify-between gap-3 border-b border-[#e3e8f0] bg-white px-5 py-3 md:px-7 md:py-4">
        <div class="min-w-0">
          <p class="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">Ejecutar informe</p>
          <h2 class="mt-0.5 truncate text-[17px] font-bold text-[#102372] md:text-[19px]">
            {{ template?.name || "Informe de activos" }}
          </h2>
        </div>
        <div class="flex shrink-0 items-center gap-4">
          <ol v-if="!esMovil" class="flex items-center gap-2" aria-label="Pasos" data-prueba="pasos">
            <li v-for="(nombrePaso, i) in ['Configurar', 'Vista previa']" :key="nombrePaso" class="flex items-center gap-2">
              <span v-if="i" class="h-px w-6 bg-slate-300" aria-hidden="true" />
              <span
                class="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold"
                :class="paso === i + 1 ? 'bg-[#102372] text-white' : 'bg-slate-200 text-slate-500'"
              >{{ i + 1 }}</span>
              <span class="text-[12px] font-semibold" :class="paso === i + 1 ? 'text-[#102372]' : 'text-slate-400'"
                :aria-current="paso === i + 1 ? 'step' : undefined">{{ nombrePaso }}</span>
            </li>
          </ol>
          <button
            type="button"
            class="rounded-lg px-2 py-1 text-[20px] leading-none text-slate-400 transition hover:bg-[#f6f8fb] hover:text-[#ff6600]"
            aria-label="Cerrar"
            data-cerrar-cuadro @click="closeModal"
          >
            ×
          </button>
        </div>
      </header>

      <!-- ── PASO 1 EN EL COMPUTADOR ─────────────────────────────────── -->
      <template v-if="paso === 1 && !esMovil">
        <div class="grid min-h-0 flex-1 grid-cols-[280px_minmax(0,1fr)]">
          <aside class="min-h-0 overflow-y-auto border-r border-[#e3e8f0] bg-[#f6f8fb] px-5 py-4" data-prueba="columna-periodo">
            <h3 class="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">Periodo</h3>
            <div class="mt-2 space-y-3">
              <label class="block">
                <span :class="etiquetaDeFiltro">Desde</span>
                <CampoFecha v-model="dateFrom" required :class="campoDeFiltro" data-prueba="desde" />
              </label>
              <label class="block">
                <span :class="etiquetaDeFiltro">Hasta</span>
                <CampoFecha v-model="dateTo" required :max="topeDeFecha || undefined" :class="campoDeFiltro" data-prueba="hasta" />
                <span v-if="topeDeFecha" :class="ayudaDeFiltro">Hay datos hasta el {{ topeDeFecha }}.</span>
              </label>
              <div class="flex flex-wrap gap-1.5" data-prueba="atajos-periodo">
                <button
                  v-for="a in ATAJOS"
                  :key="a.id"
                  type="button"
                  class="h-7 rounded-full px-3 text-[11px] font-semibold transition"
                  :class="atajoActual === a.id ? 'bg-[#102372] text-white' : 'border border-[#d8dee8] bg-white text-[#102372] hover:border-[#102372]'"
                  @click="usarAtajo(a.id)"
                >{{ a.rotulo }}</button>
              </div>
              <p v-if="dateRangeError" class="text-[11px] font-semibold text-[#ff6600]">{{ dateRangeError }}</p>
            </div>

            <template v-if="hayOpciones">
              <hr class="my-4 border-[#e3e8f0]" />
              <h3 class="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">Opciones del informe</h3>
              <div class="mt-2 space-y-3" data-prueba="opciones-del-informe">
          <label v-if="pideParametrosDeVelocidad" class="block">
            <span :class="etiquetaDeFiltro">Límite km/h</span>
            <CampoNumero
              v-model="limiteVelocidad"
              :decimales="0"
              min="10"
              max="200"
              placeholder="por tipo"
              title="Dejalo vacío para usar los límites configurados por tipo de vehículo"
              :class="campoDeFiltro"
            />
          </label>

          <label v-if="pideParametrosDeVelocidad" class="block">
            <span :class="etiquetaDeFiltro">Duración mínima</span>
            <select v-model.number="duracionMinima" :class="campoDeFiltro">
              <option v-for="d in DURACIONES" :key="d.valor" :value="d.valor">
                {{ d.etiqueta }}
              </option>
            </select>
          </label>

          <label v-if="pideUmbralDeRalenti" class="block">
            <span :class="etiquetaDeFiltro">Ralentí desde</span>
            <select v-model="umbralElegido" :class="campoDeFiltro">
              <option v-for="u in UMBRALES" :key="u.valor" :value="String(u.valor)">
                {{ u.etiqueta }}
              </option>
              <option value="otro">Otro…</option>
            </select>
          </label>

          <label v-if="pideUmbralDeRalenti && umbralElegido === 'otro'" class="block">
            <span :class="etiquetaDeFiltro">Minutos</span>
            <CampoNumero
              v-model.number="umbralLibreMin"
              :decimales="0"
              min="0"
              max="1440"
              title="Desde cuántos minutos seguidos cuenta como ralentí"
              :class="campoDeFiltro"
            />
          </label>

          <!--
            El precio del litro: OPCIONAL. Vacio = el informe muestra los
            litros estimados y no el costo. No lo fija la plataforma --
            cambia todas las semanas y cada empresa paga distinto -- y se
            precarga con el ultimo que uso esta empresa.
          -->
          <label v-if="pidePrecioDelLitro" class="block">
            <span :class="etiquetaDeFiltro">Precio del litro</span>
            <CampoNumero
              v-model="precioLitro"
              :decimales="0"
              min="1"
              placeholder="sin costo"
              title="Opcional. Vacío: el informe muestra sólo los litros estimados."
              :class="campoDeFiltro"
            />
            <span v-if="ultimoPrecio" :class="ayudaDeFiltro">
              Último usado: ${{ ultimoPrecio.precioLitro }}
            </span>
          </label>

          <!--
            EL RANGO DE TEMPERATURA, opcional y para las sondas que no lo
            tienen en su ficha. El aviso de cuantas lo van a usar no es
            decoracion: un vehiculo puede llevar una sonda de congelado y
            otra de refrigerado --HXHR49 anda con una en -13 y la otra en
            +4-- y un rango unico le inventa excursiones a una de las dos.
          -->
          <template v-if="pideRangoDeTemperatura">
            <label class="block">
              <span :class="etiquetaDeFiltro">Rango mínimo (°C)</span>
              <CampoNumero
                v-model="temperaturaMinima"
                :decimales="1"
                placeholder="sin rango"
                title="Opcional. Se usa sólo en las sondas sin rango propio en su ficha."
                :class="campoDeFiltro"
              />
            </label>

            <label class="block">
              <span :class="etiquetaDeFiltro">Rango máximo (°C)</span>
              <CampoNumero
                v-model="temperaturaMaxima"
                :decimales="1"
                placeholder="sin rango"
                :class="campoDeFiltro"
              />
              <span v-if="avisoDelRango" :class="ayudaDeFiltro">{{ avisoDelRango }}</span>
            </label>

            <label v-if="pidePisoDeExcursion" class="block">
              <span :class="etiquetaDeFiltro">Excursión desde</span>
              <select v-model.number="pisoExcursion" :class="campoDeFiltro">
                <option :value="0">Sin mínimo</option>
                <option :value="5">5 minutos</option>
                <option :value="10">10 minutos</option>
                <option :value="15">15 minutos</option>
                <option :value="30">30 minutos</option>
                <option :value="60">60 minutos</option>
              </select>
            </label>
          </template>

          <!--
            EL PASO DEL REGISTRO del informe basico. Con el aviso de
            cuanto va a pesar: las filas son un intervalo por vehiculo,
            asi que pasar de 60 a 5 minutos multiplica el informe por
            doce y el servidor lo rechaza arriba de 20.000 filas.
          -->
          <label v-if="pideIntervaloDeRegistro" class="block">
            <span :class="etiquetaDeFiltro">Intervalo del registro</span>
            <select v-model.number="intervaloRegistro" :class="campoDeFiltro">
              <option :value="5">5 minutos</option>
              <option :value="15">15 minutos</option>
              <option :value="30">30 minutos</option>
              <option :value="60">60 minutos</option>
            </select>
            <span v-if="avisoDelIntervalo" :class="ayudaDeFiltro">
              {{ avisoDelIntervalo }}
            </span>
          </label>

          <!--
            LA PRESENTACION DEL PDF de viajes y detenciones. El aviso de
            cuantas paginas va a tener sale debajo, con el de lo que hay
            que calcular.
          -->
          <label v-if="esViajes" class="block">
            <span :class="etiquetaDeFiltro">Presentación del PDF</span>
            <select
              :value="presentacionViajes"
              :class="campoDeFiltro"
              data-prueba="presentacion-viajes"
              @change="elegirPresentacionViajes($event.target.value)"
            >
              <option value="resumen">
                Resumen: una fila por vehículo y día{{ presentacionSugeridaDeViajes === "resumen" ? " (sugerida)" : "" }}
              </option>
              <option value="vehiculo">
                Por vehículo: una fila por vehículo{{ presentacionSugeridaDeViajes === "vehiculo" ? " (sugerida)" : "" }}
              </option>
              <option value="detalle">Detalle: cada viaje y detención</option>
            </select>
            <span :class="ayudaDeFiltro">El Excel lleva cada día, cada vehículo y, si entran, cada tramo.</span>
          </label>
          <!--
            CUANTO PESA EL PEDIDO, antes de apretar Generar. Cuando no
            entra, el boton queda deshabilitado: el 09-10-2026 un pedido
            de 204.246 lecturas congelo la pestaña, y la unica senal que
            tuvo el usuario fue el cartel de Firefox.
          -->
          <p
            v-if="avisoDelVolumen"
            class="w-full text-[10px] font-black"
            :class="registroNoEntra ? 'text-[#b32e2e]' : 'text-slate-500'"
          >
            {{ avisoDelVolumen }}
          </p>

          <!--
            LAS REGLAS DEL INFORME DE EVENTOS, activas o no. Una inactiva
            dice que lo de esos dias lo calcula el motor: es lo que la fila
            va a decir, y conviene saberlo antes de generar.
          -->
          <div v-if="esEventosDeReglas" class="w-full space-y-1.5" data-prueba="reglas-del-informe">
            <span :class="etiquetaDeFiltro">
              Reglas · {{ reglasElegidas.length }}
              {{ reglasElegidas.length === 1 ? "elegida" : "elegidas" }}
            </span>
            <div class="flex flex-wrap gap-1.5">
              <label
                v-for="r in opcionesDeEventos?.reglas || []"
                :key="r.id"
                class="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[10px] font-black transition"
                :class="reglasElegidas.includes(r.id)
                  ? 'border-[#ff6600] bg-[#fff7ed] text-[#102372]'
                  : 'border-[#d8dee8] bg-white text-[#102372] hover:border-[#ff6600]'"
              >
                <input
                  type="checkbox"
                  class="h-3.5 w-3.5 accent-[#ff6600]"
                  :checked="reglasElegidas.includes(r.id)"
                  :data-prueba="`regla-${r.id}`"
                  @change="alternarRegla(r.id)"
                />
                <span class="truncate">{{ r.nombre }}</span>
                <span class="font-semibold text-slate-400">
                  {{ r.tipoRotulo }}{{ r.activa ? "" : " · inactiva: esos días se calculan" }}
                </span>
              </label>
              <p
                v-if="opcionesDeEventos && !opcionesDeEventos.reglas.length"
                class="text-[10px] font-semibold text-slate-400"
              >
                Esta empresa no tiene reglas: se crean en Configuración → Alertas y reglas.
              </p>
            </div>
            <p
              v-if="avisoDeEventos"
              class="text-[10px] font-black"
              :class="eventosNoEntran ? 'text-[#b32e2e]' : 'text-slate-500'"
              data-prueba="aviso-de-eventos"
            >
              {{ avisoDeEventos }}
            </p>
          </div>

          <!--
            LAS GEOCERCAS DEL INFORME DE VISITAS: los grupos primero --son
            los que se eligen cuando hay doscientas bodegas-- y despues las
            geocercas, con un buscador. Sin elegir ninguna entran todas las
            que la persona ve, y el texto lo dice.
          -->
          <div v-if="esVisitasDeGeocercas" class="w-full space-y-1.5" data-prueba="geocercas-del-informe">
            <span :class="etiquetaDeFiltro">
              Geocercas ·
              {{ geocercasElegidas.length || gruposElegidos.length
                ? `${geocercasElegidas.length} elegidas, ${gruposElegidos.length} grupos`
                : `todas (${(opcionesDeVisitas?.geocercas || []).length})` }}
            </span>
            <div v-if="opcionesDeVisitas?.grupos?.length" class="flex flex-wrap gap-1.5">
              <label
                v-for="g in opcionesDeVisitas.grupos"
                :key="`grupo-${g.id}`"
                class="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[10px] font-black transition"
                :class="gruposElegidos.includes(g.id)
                  ? 'border-[#ff6600] bg-[#fff7ed] text-[#102372]'
                  : 'border-[#d8dee8] bg-white text-[#102372] hover:border-[#ff6600]'"
              >
                <input
                  type="checkbox"
                  class="h-3.5 w-3.5 accent-[#ff6600]"
                  :checked="gruposElegidos.includes(g.id)"
                  :data-prueba="`grupo-${g.id}`"
                  @change="alternarGrupo(g.id)"
                />
                <span>Grupo {{ g.nombre }}</span>
                <span class="font-semibold text-slate-400">{{ g.cuantas }}</span>
              </label>
            </div>
            <input
              v-if="(opcionesDeVisitas?.geocercas || []).length > 12"
              v-model="buscarGeocerca"
              type="search"
              placeholder="Buscar geocerca"
              class="h-8 w-full max-w-xs rounded-md border border-[#d8dee8] px-2.5 text-[11px] text-[#102372] outline-none focus:border-[#ff6600]"
              data-prueba="buscar-geocerca"
            />
            <div class="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
              <label
                v-for="g in geocercasVisibles"
                :key="`geo-${g.id}`"
                class="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[10px] font-black transition"
                :class="geocercasElegidas.includes(g.id)
                  ? 'border-[#ff6600] bg-[#fff7ed] text-[#102372]'
                  : 'border-[#d8dee8] bg-white text-[#102372] hover:border-[#ff6600]'"
              >
                <input
                  type="checkbox"
                  class="h-3.5 w-3.5 accent-[#ff6600]"
                  :checked="geocercasElegidas.includes(g.id)"
                  :data-prueba="`geocerca-${g.id}`"
                  @change="alternarGeocerca(g.id)"
                />
                <span class="truncate">{{ g.nombre }}</span>
                <span class="font-semibold text-slate-400">
                  {{ g.tipo === "route" ? "ruta" : "área" }}{{ g.activa ? "" : " · desactivada" }}
                </span>
              </label>
              <p
                v-if="opcionesDeVisitas && !opcionesDeVisitas.geocercas.length"
                class="text-[10px] font-semibold text-slate-400"
              >
                Esta empresa no tiene geocercas: se dibujan en Flota → Geocercas.
              </p>
            </div>
            <p
              v-if="avisoDeVisitas"
              class="text-[10px] font-black"
              :class="visitasNoEntran ? 'text-[#b32e2e]' : 'text-slate-500'"
              data-prueba="aviso-de-visitas"
            >
              {{ avisoDeVisitas }}
            </p>
          </div>

          <p
            v-if="esViajes && avisoDeViajes"
            class="w-full text-[10px] font-black"
            :class="viajesNoEntran ? 'text-[#b32e2e]' : 'text-slate-500'"
            data-prueba="aviso-de-viajes"
          >
            {{ avisoDeViajes }}
          </p>

          <label
            v-if="fleetMileageReport"
            class="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#d8dee8] bg-white px-2.5 py-1.5 text-[10px] font-black text-[#102372] transition hover:border-[#ff6600]"
          >
            <input
              v-model="incluirSinMovimiento"
              type="checkbox"
              class="h-3.5 w-3.5 accent-[#ff6600]"
            />
            Incluir los que no se movieron
          </label>
              </div>
            </template>
          </aside>

          <div class="flex min-h-0 flex-col px-5 py-4">
            <TablaDeVehiculos
              :filas="filasDeVehiculos"
              :seleccion="selectedAssetIds"
              :busqueda="assetSearch"
              :grupo="String(selectedGroupId)"
              :grupos="gruposDeVehiculos"
              :un-solo="singleAssetReport"
              @update:seleccion="aplicarSeleccion"
              @update:busqueda="assetSearch = $event"
              @update:grupo="selectedGroupId = $event"
              @visibles="idsVisibles = $event"
            />
          </div>
        </div>

        <footer class="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#e3e8f0] bg-white px-7 py-3">
          <p class="min-w-0 flex-1 text-[12px] text-slate-600" data-prueba="pie-seleccion">
            <span>{{ textoDelPie }}</span>
            <button
              v-if="elegidosVisibles.length"
              type="button"
              class="ml-2 font-semibold text-[#ff6600] hover:underline"
              data-prueba="limpiar-seleccion"
              @click="aplicarSeleccion([])"
            >Limpiar</button>
          </p>
          <p
            v-if="faltaRegla"
            class="text-[12px] font-bold text-[#b32e2e]"
            role="status"
            data-prueba="falta-regla"
          >Elige al menos una regla para generar el informe.</p>
          <div class="flex shrink-0 items-center gap-2">
            <button
              type="button"
              class="h-10 rounded-lg border border-[#d8dee8] bg-white px-5 text-[13px] font-semibold text-[#102372] transition hover:border-[#102372]"
              data-cerrar-cuadro @click="closeModal"
            >Cancelar</button>
            <button
              type="button"
              class="h-10 rounded-lg bg-[#ff6600] px-6 text-[13px] font-bold text-white transition hover:bg-[#e65c00] disabled:cursor-not-allowed disabled:bg-slate-300"
              :disabled="!canExecuteReport || isExecutingReport"
              data-prueba="generar"
              @click="generar"
            >{{ textoDelBoton }}</button>
          </div>
        </footer>
      </template>

      <!-- ── PASO 1 EN EL CELULAR ────────────────────────────────────── -->
      <template v-if="paso === 1 && esMovil">
        <div class="min-h-0 flex-1 space-y-4 overflow-y-auto bg-[#f6f8fb] px-4 py-4" data-prueba="pantalla-movil">
          <div class="grid grid-cols-4 gap-1.5" data-prueba="atajos-periodo">
            <button
              v-for="a in [...ATAJOS, { id: 'otro', rotulo: 'Otro' }]"
              :key="a.id"
              type="button"
              class="h-9 rounded-full text-[12px] font-semibold"
              :class="atajoActual === a.id ? 'bg-[#102372] text-white' : 'border border-[#d8dee8] bg-white text-[#102372]'"
              @click="a.id === 'otro' ? enfocarDesde() : usarAtajo(a.id)"
            >{{ a.rotulo }}</button>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <label class="block">
              <span :class="etiquetaDeFiltro">Desde</span>
              <CampoFecha ref="campoDesde" v-model="dateFrom" required :class="campoDeFiltro" data-prueba="desde" />
            </label>
            <label class="block">
              <span :class="etiquetaDeFiltro">Hasta</span>
              <CampoFecha v-model="dateTo" required :max="topeDeFecha || undefined" :class="campoDeFiltro" data-prueba="hasta" />
            </label>
          </div>
          <p v-if="dateRangeError" class="text-[12px] font-semibold text-[#ff6600]">{{ dateRangeError }}</p>

          <div>
            <span :class="etiquetaDeFiltro">Vehículos</span>
            <button
              type="button"
              class="flex w-full items-center justify-between gap-3 rounded-xl border border-[#d8dee8] bg-white px-4 py-3 text-left"
              data-prueba="tarjeta-vehiculos"
              @click="eligiendo = true"
            >
              <span class="min-w-0">
                <span class="block text-[14px] font-bold text-[#102372]">{{ tarjeta.titulo }}</span>
                <span v-if="tarjeta.detalle" class="block truncate text-[12px] text-slate-500">{{ tarjeta.detalle }}</span>
              </span>
              <span class="shrink-0 text-[13px] font-semibold text-[#ff6600]">Cambiar ›</span>
            </button>
          </div>

          <div v-if="hayOpciones" class="rounded-xl border border-[#d8dee8] bg-white">
            <button
              type="button"
              class="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
              :aria-expanded="masFiltros ? 'true' : 'false'"
              data-prueba="mas-filtros"
              @click="masFiltros = !masFiltros"
            >
              <span class="text-[14px] font-semibold text-[#102372]">Más filtros</span>
              <span class="min-w-0 truncate text-[12px] text-slate-500">{{ resumenDeOpciones }} {{ masFiltros ? "▴" : "▾" }}</span>
            </button>
            <div v-show="masFiltros" class="space-y-3 border-t border-[#e3e8f0] px-4 py-3" data-prueba="opciones-del-informe">
          <label v-if="pideParametrosDeVelocidad" class="block">
            <span :class="etiquetaDeFiltro">Límite km/h</span>
            <CampoNumero
              v-model="limiteVelocidad"
              :decimales="0"
              min="10"
              max="200"
              placeholder="por tipo"
              title="Dejalo vacío para usar los límites configurados por tipo de vehículo"
              :class="campoDeFiltro"
            />
          </label>

          <label v-if="pideParametrosDeVelocidad" class="block">
            <span :class="etiquetaDeFiltro">Duración mínima</span>
            <select v-model.number="duracionMinima" :class="campoDeFiltro">
              <option v-for="d in DURACIONES" :key="d.valor" :value="d.valor">
                {{ d.etiqueta }}
              </option>
            </select>
          </label>

          <label v-if="pideUmbralDeRalenti" class="block">
            <span :class="etiquetaDeFiltro">Ralentí desde</span>
            <select v-model="umbralElegido" :class="campoDeFiltro">
              <option v-for="u in UMBRALES" :key="u.valor" :value="String(u.valor)">
                {{ u.etiqueta }}
              </option>
              <option value="otro">Otro…</option>
            </select>
          </label>

          <label v-if="pideUmbralDeRalenti && umbralElegido === 'otro'" class="block">
            <span :class="etiquetaDeFiltro">Minutos</span>
            <CampoNumero
              v-model.number="umbralLibreMin"
              :decimales="0"
              min="0"
              max="1440"
              title="Desde cuántos minutos seguidos cuenta como ralentí"
              :class="campoDeFiltro"
            />
          </label>

          <!--
            El precio del litro: OPCIONAL. Vacio = el informe muestra los
            litros estimados y no el costo. No lo fija la plataforma --
            cambia todas las semanas y cada empresa paga distinto -- y se
            precarga con el ultimo que uso esta empresa.
          -->
          <label v-if="pidePrecioDelLitro" class="block">
            <span :class="etiquetaDeFiltro">Precio del litro</span>
            <CampoNumero
              v-model="precioLitro"
              :decimales="0"
              min="1"
              placeholder="sin costo"
              title="Opcional. Vacío: el informe muestra sólo los litros estimados."
              :class="campoDeFiltro"
            />
            <span v-if="ultimoPrecio" :class="ayudaDeFiltro">
              Último usado: ${{ ultimoPrecio.precioLitro }}
            </span>
          </label>

          <!--
            EL RANGO DE TEMPERATURA, opcional y para las sondas que no lo
            tienen en su ficha. El aviso de cuantas lo van a usar no es
            decoracion: un vehiculo puede llevar una sonda de congelado y
            otra de refrigerado --HXHR49 anda con una en -13 y la otra en
            +4-- y un rango unico le inventa excursiones a una de las dos.
          -->
          <template v-if="pideRangoDeTemperatura">
            <label class="block">
              <span :class="etiquetaDeFiltro">Rango mínimo (°C)</span>
              <CampoNumero
                v-model="temperaturaMinima"
                :decimales="1"
                placeholder="sin rango"
                title="Opcional. Se usa sólo en las sondas sin rango propio en su ficha."
                :class="campoDeFiltro"
              />
            </label>

            <label class="block">
              <span :class="etiquetaDeFiltro">Rango máximo (°C)</span>
              <CampoNumero
                v-model="temperaturaMaxima"
                :decimales="1"
                placeholder="sin rango"
                :class="campoDeFiltro"
              />
              <span v-if="avisoDelRango" :class="ayudaDeFiltro">{{ avisoDelRango }}</span>
            </label>

            <label v-if="pidePisoDeExcursion" class="block">
              <span :class="etiquetaDeFiltro">Excursión desde</span>
              <select v-model.number="pisoExcursion" :class="campoDeFiltro">
                <option :value="0">Sin mínimo</option>
                <option :value="5">5 minutos</option>
                <option :value="10">10 minutos</option>
                <option :value="15">15 minutos</option>
                <option :value="30">30 minutos</option>
                <option :value="60">60 minutos</option>
              </select>
            </label>
          </template>

          <!--
            EL PASO DEL REGISTRO del informe basico. Con el aviso de
            cuanto va a pesar: las filas son un intervalo por vehiculo,
            asi que pasar de 60 a 5 minutos multiplica el informe por
            doce y el servidor lo rechaza arriba de 20.000 filas.
          -->
          <label v-if="pideIntervaloDeRegistro" class="block">
            <span :class="etiquetaDeFiltro">Intervalo del registro</span>
            <select v-model.number="intervaloRegistro" :class="campoDeFiltro">
              <option :value="5">5 minutos</option>
              <option :value="15">15 minutos</option>
              <option :value="30">30 minutos</option>
              <option :value="60">60 minutos</option>
            </select>
            <span v-if="avisoDelIntervalo" :class="ayudaDeFiltro">
              {{ avisoDelIntervalo }}
            </span>
          </label>

          <!--
            LA PRESENTACION DEL PDF de viajes y detenciones. El aviso de
            cuantas paginas va a tener sale debajo, con el de lo que hay
            que calcular.
          -->
          <label v-if="esViajes" class="block">
            <span :class="etiquetaDeFiltro">Presentación del PDF</span>
            <select
              :value="presentacionViajes"
              :class="campoDeFiltro"
              data-prueba="presentacion-viajes"
              @change="elegirPresentacionViajes($event.target.value)"
            >
              <option value="resumen">
                Resumen: una fila por vehículo y día{{ presentacionSugeridaDeViajes === "resumen" ? " (sugerida)" : "" }}
              </option>
              <option value="vehiculo">
                Por vehículo: una fila por vehículo{{ presentacionSugeridaDeViajes === "vehiculo" ? " (sugerida)" : "" }}
              </option>
              <option value="detalle">Detalle: cada viaje y detención</option>
            </select>
            <span :class="ayudaDeFiltro">El Excel lleva cada día, cada vehículo y, si entran, cada tramo.</span>
          </label>
          <!--
            CUANTO PESA EL PEDIDO, antes de apretar Generar. Cuando no
            entra, el boton queda deshabilitado: el 09-10-2026 un pedido
            de 204.246 lecturas congelo la pestaña, y la unica senal que
            tuvo el usuario fue el cartel de Firefox.
          -->
          <p
            v-if="avisoDelVolumen"
            class="w-full text-[10px] font-black"
            :class="registroNoEntra ? 'text-[#b32e2e]' : 'text-slate-500'"
          >
            {{ avisoDelVolumen }}
          </p>

          <!--
            LAS REGLAS DEL INFORME DE EVENTOS, activas o no. Una inactiva
            dice que lo de esos dias lo calcula el motor: es lo que la fila
            va a decir, y conviene saberlo antes de generar.
          -->
          <div v-if="esEventosDeReglas" class="w-full space-y-1.5" data-prueba="reglas-del-informe">
            <span :class="etiquetaDeFiltro">
              Reglas · {{ reglasElegidas.length }}
              {{ reglasElegidas.length === 1 ? "elegida" : "elegidas" }}
            </span>
            <div class="flex flex-wrap gap-1.5">
              <label
                v-for="r in opcionesDeEventos?.reglas || []"
                :key="r.id"
                class="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[10px] font-black transition"
                :class="reglasElegidas.includes(r.id)
                  ? 'border-[#ff6600] bg-[#fff7ed] text-[#102372]'
                  : 'border-[#d8dee8] bg-white text-[#102372] hover:border-[#ff6600]'"
              >
                <input
                  type="checkbox"
                  class="h-3.5 w-3.5 accent-[#ff6600]"
                  :checked="reglasElegidas.includes(r.id)"
                  :data-prueba="`regla-${r.id}`"
                  @change="alternarRegla(r.id)"
                />
                <span class="truncate">{{ r.nombre }}</span>
                <span class="font-semibold text-slate-400">
                  {{ r.tipoRotulo }}{{ r.activa ? "" : " · inactiva: esos días se calculan" }}
                </span>
              </label>
              <p
                v-if="opcionesDeEventos && !opcionesDeEventos.reglas.length"
                class="text-[10px] font-semibold text-slate-400"
              >
                Esta empresa no tiene reglas: se crean en Configuración → Alertas y reglas.
              </p>
            </div>
            <p
              v-if="avisoDeEventos"
              class="text-[10px] font-black"
              :class="eventosNoEntran ? 'text-[#b32e2e]' : 'text-slate-500'"
              data-prueba="aviso-de-eventos"
            >
              {{ avisoDeEventos }}
            </p>
          </div>

          <!--
            LAS GEOCERCAS DEL INFORME DE VISITAS: los grupos primero --son
            los que se eligen cuando hay doscientas bodegas-- y despues las
            geocercas, con un buscador. Sin elegir ninguna entran todas las
            que la persona ve, y el texto lo dice.
          -->
          <div v-if="esVisitasDeGeocercas" class="w-full space-y-1.5" data-prueba="geocercas-del-informe">
            <span :class="etiquetaDeFiltro">
              Geocercas ·
              {{ geocercasElegidas.length || gruposElegidos.length
                ? `${geocercasElegidas.length} elegidas, ${gruposElegidos.length} grupos`
                : `todas (${(opcionesDeVisitas?.geocercas || []).length})` }}
            </span>
            <div v-if="opcionesDeVisitas?.grupos?.length" class="flex flex-wrap gap-1.5">
              <label
                v-for="g in opcionesDeVisitas.grupos"
                :key="`grupo-${g.id}`"
                class="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[10px] font-black transition"
                :class="gruposElegidos.includes(g.id)
                  ? 'border-[#ff6600] bg-[#fff7ed] text-[#102372]'
                  : 'border-[#d8dee8] bg-white text-[#102372] hover:border-[#ff6600]'"
              >
                <input
                  type="checkbox"
                  class="h-3.5 w-3.5 accent-[#ff6600]"
                  :checked="gruposElegidos.includes(g.id)"
                  :data-prueba="`grupo-${g.id}`"
                  @change="alternarGrupo(g.id)"
                />
                <span>Grupo {{ g.nombre }}</span>
                <span class="font-semibold text-slate-400">{{ g.cuantas }}</span>
              </label>
            </div>
            <input
              v-if="(opcionesDeVisitas?.geocercas || []).length > 12"
              v-model="buscarGeocerca"
              type="search"
              placeholder="Buscar geocerca"
              class="h-8 w-full max-w-xs rounded-md border border-[#d8dee8] px-2.5 text-[11px] text-[#102372] outline-none focus:border-[#ff6600]"
              data-prueba="buscar-geocerca"
            />
            <div class="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
              <label
                v-for="g in geocercasVisibles"
                :key="`geo-${g.id}`"
                class="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[10px] font-black transition"
                :class="geocercasElegidas.includes(g.id)
                  ? 'border-[#ff6600] bg-[#fff7ed] text-[#102372]'
                  : 'border-[#d8dee8] bg-white text-[#102372] hover:border-[#ff6600]'"
              >
                <input
                  type="checkbox"
                  class="h-3.5 w-3.5 accent-[#ff6600]"
                  :checked="geocercasElegidas.includes(g.id)"
                  :data-prueba="`geocerca-${g.id}`"
                  @change="alternarGeocerca(g.id)"
                />
                <span class="truncate">{{ g.nombre }}</span>
                <span class="font-semibold text-slate-400">
                  {{ g.tipo === "route" ? "ruta" : "área" }}{{ g.activa ? "" : " · desactivada" }}
                </span>
              </label>
              <p
                v-if="opcionesDeVisitas && !opcionesDeVisitas.geocercas.length"
                class="text-[10px] font-semibold text-slate-400"
              >
                Esta empresa no tiene geocercas: se dibujan en Flota → Geocercas.
              </p>
            </div>
            <p
              v-if="avisoDeVisitas"
              class="text-[10px] font-black"
              :class="visitasNoEntran ? 'text-[#b32e2e]' : 'text-slate-500'"
              data-prueba="aviso-de-visitas"
            >
              {{ avisoDeVisitas }}
            </p>
          </div>

          <p
            v-if="esViajes && avisoDeViajes"
            class="w-full text-[10px] font-black"
            :class="viajesNoEntran ? 'text-[#b32e2e]' : 'text-slate-500'"
            data-prueba="aviso-de-viajes"
          >
            {{ avisoDeViajes }}
          </p>

          <label
            v-if="fleetMileageReport"
            class="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#d8dee8] bg-white px-2.5 py-1.5 text-[10px] font-black text-[#102372] transition hover:border-[#ff6600]"
          >
            <input
              v-model="incluirSinMovimiento"
              type="checkbox"
              class="h-3.5 w-3.5 accent-[#ff6600]"
            />
            Incluir los que no se movieron
          </label>
            </div>
          </div>

          <p class="text-[13px] text-slate-600" data-prueba="frase-resumen">{{ fraseResumen }}</p>
          <p
            v-if="faltaRegla"
            class="text-[13px] font-bold text-[#b32e2e]"
            role="status"
            data-prueba="falta-regla"
          >Elige al menos una regla para generar el informe.</p>
        </div>

        <div class="grid shrink-0 grid-cols-3 gap-2 border-t border-[#e3e8f0] bg-white p-3" data-prueba="acciones-ejecutar">
          <button
            type="button"
            class="col-span-1 h-12 rounded-lg border border-[#d8dee8] bg-white text-[14px] font-semibold text-[#102372]"
            data-cerrar-cuadro @click="closeModal"
          >Cancelar</button>
          <button
            type="button"
            class="col-span-2 h-12 rounded-lg bg-[#ff6600] px-2 text-[14px] font-bold text-white disabled:bg-slate-300"
            :disabled="!canExecuteReport || isExecutingReport"
            data-prueba="generar"
            @click="generar"
          >{{ textoDelBoton }}</button>
        </div>

        <ElegirVehiculosMovil
          v-if="eligiendo"
          :filas="filasDeVehiculos"
          :seleccion="selectedAssetIds"
          :busqueda="assetSearch"
          :grupo="String(selectedGroupId)"
          :grupos="gruposDeVehiculos"
          :un-solo="singleAssetReport"
          @update:seleccion="aplicarSeleccion"
          @update:busqueda="assetSearch = $event"
          @update:grupo="selectedGroupId = $event"
          @visibles="idsVisibles = $event"
          @cerrar="eligiendo = false"
        />
      </template>

      <!-- ── PASO 2: LA VISTA PREVIA, la de siempre, a todo el ancho ──── -->
      <main
        v-show="paso === 2"
        class="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#f6f8fb]"
        :aria-busy="isReportBusy ? 'true' : 'false'"
        data-prueba="paso-vista-previa"
      >
        <div class="shrink-0 border-b border-[#e3e8f0] bg-white px-5 py-3 md:px-7">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="min-w-0">
              <p class="truncate text-[14px] font-bold text-[#102372]">{{ template?.name }}</p>
              <p class="text-[12px] text-slate-500" data-prueba="resumen-vista-previa">
                {{ periodoDelInforme }} · {{ cuantosEnElInforme }}
              </p>
              <p
                v-if="hayArchivo && !hasReport && reportEmptyReason"
                class="mt-0.5 text-[12px] font-bold text-[#b32e2e]"
                role="status"
                data-prueba="informe-sin-datos"
              >{{ reportEmptyReason }}</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <div
                v-if="hayArchivo && previewFormatOptions.length > 1"
                class="grid grid-cols-2 rounded-lg border border-[#d8dee8] bg-[#f8fafc] p-1"
                aria-label="Formato de vista previa"
              >
                <button
                  v-for="mode in previewFormatOptions"
                  :key="mode.id"
                  type="button"
                  class="h-7 rounded-md px-3 text-[11px] font-semibold transition"
                  :class="activePreviewMode === mode.id ? 'bg-[#102372] text-white' : 'text-[#102372] hover:bg-white'"
                  :disabled="isReportBusy"
                  @click="setActivePreviewFormat(mode.id)"
                >{{ mode.label }}</button>
              </div>
              <button
                type="button"
                class="h-9 rounded-lg border border-[#d8dee8] bg-white px-4 text-[12px] font-semibold text-[#102372] hover:border-[#102372]"
                data-prueba="volver-a-configurar"
                @click="paso = 1"
              >Volver a configurar</button>
              <button
                v-if="shouldAllowPdfExport"
                type="button"
                class="h-9 rounded-lg bg-[#ff6600] px-4 text-[12px] font-bold text-white hover:bg-[#e65c00] disabled:bg-slate-300"
                data-prueba="exportar-pdf"
                :disabled="!hayArchivo || isReportBusy || Boolean(dateRangeError)"
                @click="handleExportPdf"
              >{{ isExportingPdf ? "Generando…" : "Exportar PDF" }}</button>
              <button
                v-if="shouldAllowExcelExport"
                type="button"
                class="h-9 rounded-lg bg-[#ff6600] px-4 text-[12px] font-bold text-white hover:bg-[#e65c00] disabled:bg-slate-300"
                data-prueba="exportar-excel"
                :disabled="!hayArchivo || isReportBusy || Boolean(dateRangeError)"
                @click="handleExportExcel"
              >{{ isExportingExcel ? "Generando…" : "Exportar Excel" }}</button>
            </div>
          </div>
          <p
            v-if="errorDeDescarga"
            class="mt-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-[11px] font-bold leading-relaxed text-red-800"
            role="alert"
            data-prueba="error-de-descarga"
          >{{ errorDeDescarga }}</p>
        </div>

          <div class="min-h-0 flex-1 overflow-auto bg-[#e8edf5] p-3 sm:p-4">
            <!--
              KILOMETRAJE DIARIO: la pantalla muestra EL ARCHIVO GENERADO.

              No una tabla armada aparte. Antes eran dos caminos y
              terminaron distintos: la pantalla mostraba 100 filas, una por
              vehiculo y sin direcciones, y el archivo descargado traia 573,
              una por dia y vehiculo. Lo que se ve aca son exactamente los
              bytes que se bajan.
            -->
            <!--
              EL AVISO DEL TOPE del registro de lecturas. Va antes del
              visor porque explica lo que se va a ver: un PDF sin tabla.
            -->
            <p
              v-if="avisoDelRegistro"
              class="mb-3 rounded-lg border border-[#ff6600]/30 bg-[#fff7f0] px-3 py-2 text-[11px] font-semibold text-[#8a4a12]"
            >
              {{ avisoDelRegistro }}
            </p>

            <template v-if="esKilometraje && dedicatedArtifacts">
              <!--
                EL VISOR DEL PDF.

                Sigue siendo el MISMO archivo que se descarga: el `src` es
                el blob de `pdfBytes`, no un segundo render. Lo que se
                agrega son controles, porque antes era un marco de 70% del
                alto sin zoom ni forma de agrandarlo.

                El zoom viaja en el `#` de la URL, que es lo que entienden
                los visores de PDF de Firefox y Chrome. No dibujamos
                nosotros el PDF.
              -->
              <div
                v-if="!isExcelPreview"
                ref="visorPdf"
                class="flex flex-col overflow-hidden rounded-lg border border-[#d8dee8] bg-white"
                :class="aPantallaCompleta ? 'fixed inset-0 z-[2180] rounded-none' : ''"
                :style="aPantallaCompleta ? {} : { height: altoDelVisor }"
              >
                <div
                  class="flex shrink-0 flex-wrap items-center gap-1 border-b border-[#edf1f5] bg-[#f8fafc] px-2 py-1.5"
                >
                  <button type="button" :class="botonDelVisor" title="Alejar" @click="alejar">
                    −
                  </button>
                  <button type="button" :class="botonDelVisor" title="Acercar" @click="acercar">
                    +
                  </button>
                  <span class="px-1 text-[10px] font-black tabular-nums text-[#102372]">
                    {{ etiquetaDeZoom }}
                  </span>

                  <button type="button" :class="botonDelVisor" @click="zoomA('page-width')">
                    Ajustar al ancho
                  </button>
                  <button type="button" :class="botonDelVisor" @click="zoomA(100)">
                    100 %
                  </button>

                  <span class="ml-auto flex items-center gap-1">
                    <button type="button" :class="botonDelVisor" @click="abrirEnPestana">
                      Abrir en pestaña nueva
                    </button>
                    <button
                      type="button"
                      :class="[botonDelVisor, 'disabled:opacity-50']"
                      data-prueba="visor-descargar-pdf"
                      :disabled="isReportBusy"
                      @click="handleExportPdf"
                    >
                      {{ isExportingPdf ? "Generando…" : "Descargar PDF" }}
                    </button>
                    <button
                      type="button"
                      :class="botonDelVisor"
                      @click="alternarPantallaCompleta"
                    >
                      {{ aPantallaCompleta ? "Salir de pantalla completa (Esc)" : "Pantalla completa" }}
                    </button>
                  </span>
                </div>

                <!-- `flex-1` y no una altura fija: el PDF usa lo que haya
                     y el scroll entre páginas lo pone el visor. -->
                <iframe
                  :src="urlConZoom"
                  class="min-h-0 w-full flex-1 bg-white"
                  title="Vista previa del PDF"
                />
              </div>

              <div v-else class="space-y-4">
                <section
                  v-for="hoja in dedicatedArtifacts.hojas"
                  :key="hoja.nombre"
                  class="overflow-hidden rounded-lg border border-[#d8dee8] bg-white"
                >
                  <h4 class="bg-[#102372] px-3 py-2 text-[11px] font-black text-white">
                    {{ hoja.nombre }}
                  </h4>

                  <div class="max-h-[50vh] overflow-auto">
                    <table class="min-w-full border-collapse text-left text-[10px]">
                      <tbody>
                        <tr
                          v-for="(filaHoja, i) in hoja.filas"
                          :key="i"
                          class="border-b border-[#eef2f7]"
                        >
                          <td
                            v-for="(celda, j) in filaHoja"
                            :key="j"
                            class="whitespace-nowrap px-3 py-1.5"
                            :class="
                              celda.encabezado
                                ? 'bg-[#102372] font-black text-white'
                                : celda.numero
                                  ? 'text-right tabular-nums text-slate-700'
                                  : 'font-semibold text-slate-700'
                            "
                          >
                            {{ celda.valor }}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <!--
                    La previa muestra las primeras filas; el archivo las
                    trae todas. Decirlo es obligatorio: si no, se lee
                    como que el Excel tambien viene recortado.
                  -->
                  <p
                    v-if="hoja.total > hoja.filas.length"
                    class="border-t border-[#eef2f7] bg-[#f8fafc] px-3 py-2 text-[10px] font-bold text-slate-500"
                  >
                    Se muestran las primeras {{ hoja.filas.length.toLocaleString("es-CL") }}
                    de {{ hoja.total.toLocaleString("es-CL") }} filas. El archivo que se
                    descarga las trae todas.
                  </p>
                </section>
              </div>
            </template>

            <template v-else>
            <!--
              El informe de recorrido es de UN vehiculo. Con varios
              elegidos hay que decir cual sale, no elegir en silencio.
            -->
            <p
              v-if="hasReport && dedicatedPdfRenderer === 'route-detail' && selectedAssetCount > 1"
              class="mb-3 rounded-lg border border-[#c7d7f0] bg-[#f1f6fe] px-3 py-2 text-[11px] font-bold leading-relaxed text-[#102372]"
            >
              El informe de recorrido se arma por vehículo. El PDF va a salir con el primero de los
              {{ selectedAssetCount }} seleccionados; para los demás, generalos de a uno.
            </p>

            <!--
              Con una flota mixta salen filas de los equipos que si miden
              la variable, y los que no quedan invisibles. Eso es peor que
              un informe vacio: parece completo. El aviso va arriba de la
              tabla, no en el estado vacio.
            -->
            <p
              v-if="hasReport && reportEmptyReason"
              class="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] font-bold leading-relaxed text-amber-900"
            >
              {{ reportEmptyReason }}
            </p>

            <article
              v-if="hasReport"
              class="w-full overflow-hidden bg-white shadow-[0_18px_55px_rgba(15,23,42,0.18)] ring-1 ring-slate-200"
              :class="isPdfPreview ? 'mx-auto max-w-[900px]' : 'min-w-[1180px]'"
            >
              <header class="px-5 pb-4 pt-6 text-center sm:px-7">
                <img
                  :src="reportBrandLogo"
                  alt="Sinergy Group"
                  class="mx-auto h-auto w-[220px] max-w-full object-contain"
                />

                <p class="mt-2 text-[10px] font-semibold italic text-slate-500">
                  Monitoreo GPS y Telemetria IoT
                </p>

                <div class="mt-3 border-t-2 border-[#ff6600]"></div>

                <h3 class="mt-4 text-[18px] font-black uppercase text-[#102372]">
                  {{ activePreviewHeaderTitle }}
                </h3>

                <p class="mt-1 text-[11px] font-semibold text-slate-600">
                  {{ activePreviewSubtitle }}
                </p>
              </header>

              <section class="px-5 py-3 sm:px-7">
                <template v-if="isExcelPreview">
                  <div class="border-l-4 border-[#ff6600] bg-[#102372] px-3 py-2">
                    <h4 class="text-[11px] font-black text-white">Datos generales</h4>
                  </div>

                  <div class="grid border-x border-b border-[#d8dee8] text-center md:grid-cols-4">
                    <div
                      v-for="detail in excelPreviewDetails"
                      :key="detail.label"
                      class="border-b border-r border-[#d8dee8] last:border-r-0 md:border-b-0"
                    >
                      <p class="bg-white px-2 py-2 text-[9px] font-bold text-slate-500">
                        {{ detail.label }}
                      </p>

                      <p
                        class="min-h-[34px] bg-[#f8fafc] px-2 py-2 text-[11px] font-black text-[#102372]"
                      >
                        {{ detail.value }}
                      </p>
                    </div>
                  </div>
                </template>

                <template v-else>
                  <div class="border-b-2 border-[#ff6600] pb-1">
                    <h4 class="text-[12px] font-black text-[#102372]">Datos generales</h4>
                  </div>

                  <dl class="mt-2 overflow-hidden border border-[#d8dee8] text-[10px]">
                    <div
                      v-for="detail in reportPreviewDetails"
                      :key="detail.label"
                      class="grid grid-cols-[150px_minmax(0,1fr)] border-b border-[#d8dee8] last:border-b-0"
                    >
                      <dt class="bg-[#f3f4f6] px-2 py-2 font-black text-[#102372]">
                        {{ detail.label }}
                      </dt>

                      <dd class="min-w-0 px-2 py-2 font-semibold text-slate-700">
                        {{ detail.value }}
                      </dd>
                    </div>
                  </dl>
                </template>
              </section>

              <section
                v-if="shouldShowSummary && previewSummaryCards.length"
                class="px-5 py-3 sm:px-7"
              >
                <template v-if="isExcelPreview">
                  <div class="border-l-4 border-[#ff6600] bg-[#102372] px-3 py-2">
                    <h4 class="text-[11px] font-black text-white">Resumen del periodo</h4>
                  </div>

                  <div class="grid border-x border-b border-[#d8dee8] text-center md:grid-cols-4">
                    <div
                      v-for="card in excelPreviewSummaryCards"
                      :key="card.label"
                      class="border-b border-r border-[#d8dee8] last:border-r-0 md:border-b-0"
                    >
                      <p
                        class="px-2 py-2 text-[10px] font-black text-white"
                        :class="card.labelClass"
                      >
                        {{ card.label }}
                      </p>

                      <p
                        class="bg-[#eff6ff] px-2 py-3 text-[15px] font-black"
                        :class="card.valueClass"
                      >
                        {{ card.value }}
                      </p>
                    </div>
                  </div>
                </template>

                <template v-else>
                  <div class="border-b-2 border-[#ff6600] pb-1">
                    <h4 class="text-[12px] font-black text-[#102372]">Resumen del periodo</h4>
                  </div>

                  <div class="mt-2 grid border border-[#d8dee8] sm:grid-cols-2 xl:grid-cols-4">
                    <div
                      v-for="card in previewSummaryCards"
                      :key="card.label"
                      class="border-b border-r border-[#d8dee8] px-3 py-3 last:border-r-0 sm:[&:nth-child(2n)]:border-r-0 xl:border-b-0 xl:[&:nth-child(2n)]:border-r xl:[&:last-child]:border-r-0"
                    >
                      <p class="text-center text-[9px] font-bold text-slate-500">
                        {{ card.label }}
                      </p>

                      <p class="mt-1 text-center text-[18px] font-black" :class="card.valueClass">
                        {{ card.value }}
                      </p>
                    </div>
                  </div>
                </template>
              </section>

              <section v-if="fleetComparison" class="px-5 py-3 sm:px-7">
                <div class="border-b-2 border-[#ff6600] pb-1">
                  <div class="flex flex-wrap items-baseline justify-between gap-2">
                    <h4 class="text-[12px] font-black text-[#102372]">
                      Comparación con el período anterior
                    </h4>

                    <p class="text-[10px] font-bold text-slate-500">
                      {{ fleetComparison.periodLabel }}
                    </p>
                  </div>
                </div>

                <div class="mt-2 grid border border-[#d8dee8] sm:grid-cols-2 xl:grid-cols-4">
                  <div class="border-b border-r border-[#d8dee8] px-3 py-3 xl:border-b-0">
                    <p class="text-center text-[9px] font-bold text-slate-500">Período anterior</p>

                    <p class="mt-1 text-center text-[16px] font-black text-slate-600">
                      {{ fleetComparison.previous }}
                    </p>
                  </div>

                  <div class="border-b border-[#d8dee8] px-3 py-3 xl:border-b-0 xl:border-r">
                    <p class="text-center text-[9px] font-bold text-slate-500">Este período</p>

                    <p class="mt-1 text-center text-[16px] font-black text-[#102372]">
                      {{ fleetComparison.current }}
                    </p>
                  </div>

                  <div class="border-b border-r border-[#d8dee8] px-3 py-3 sm:border-b-0">
                    <p class="text-center text-[9px] font-bold text-slate-500">Diferencia</p>

                    <p
                      class="mt-1 text-center text-[16px] font-black"
                      :class="fleetComparison.changeClass"
                    >
                      {{ fleetComparison.delta }}
                    </p>
                  </div>

                  <div class="px-3 py-3">
                    <p class="text-center text-[9px] font-bold text-slate-500">Variación</p>

                    <p
                      class="mt-1 text-center text-[18px] font-black"
                      :class="fleetComparison.changeClass"
                    >
                      {{ fleetComparison.change }}
                    </p>
                  </div>
                </div>
              </section>

              <section v-if="fleetChartImages.length" class="px-5 py-3 sm:px-7">
                <div class="border-b-2 border-[#ff6600] pb-1">
                  <h4 class="text-[12px] font-black text-[#102372]">Tendencia y ranking</h4>
                </div>

                <div class="mt-2 grid gap-3 xl:grid-cols-2">
                  <figure
                    v-for="grafico in fleetChartImages"
                    :key="grafico.id"
                    class="border border-[#d8dee8] bg-white p-2"
                  >
                    <figcaption class="mb-1 text-[10px] font-black text-[#102372]">
                      {{ grafico.title }}
                    </figcaption>

                    <img :src="grafico.image" :alt="grafico.title" class="block w-full" />
                  </figure>
                </div>
              </section>

              <section v-if="fleetAttention.length" class="px-5 py-3 sm:px-7">
                <div class="border-b-2 border-[#ff6600] pb-1">
                  <h4 class="text-[12px] font-black text-[#102372]">Requiere atención</h4>
                </div>

                <div class="mt-2 grid gap-2 sm:grid-cols-2">
                  <article
                    v-for="bloque in fleetAttention"
                    :key="bloque.id"
                    class="border border-[#d8dee8] bg-white px-3 py-2"
                  >
                    <p class="text-[11px] font-black text-[#102372]">
                      {{ bloque.title }} ({{ bloque.rows.length }})
                    </p>

                    <p class="mt-1 text-[11px] font-bold leading-4 text-slate-700">
                      {{ bloque.names }}
                    </p>

                    <p class="mt-1 text-[9px] font-semibold text-slate-500">{{ bloque.detail }}</p>
                  </article>
                </div>
              </section>

              <section v-if="isMapReport && shouldShowTripMap" class="px-5 py-3 sm:px-7">
                <div
                  :class="
                    isExcelPreview
                      ? 'border-l-4 border-[#ff6600] bg-[#102372] px-3 py-2'
                      : 'border-b-2 border-[#ff6600] pb-1'
                  "
                >
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h4
                      class="text-[12px] font-black"
                      :class="isExcelPreview ? 'text-white' : 'text-[#102372]'"
                    >
                      {{ previewMapTitle }}
                    </h4>

                    <div
                      class="flex flex-wrap items-center gap-2 text-[9px] font-black"
                      :class="isExcelPreview ? 'text-white/80' : 'text-slate-500'"
                    >
                      <span class="inline-flex items-center gap-1">
                        <span class="h-2 w-2 rounded-full bg-emerald-500"></span>
                        Inicio
                      </span>

                      <span class="inline-flex items-center gap-1">
                        <span class="h-2 w-2 rounded-full bg-[#ff6600]"></span>
                        Recorrido
                      </span>

                      <span class="inline-flex items-center gap-1">
                        <span class="h-2 w-2 rounded-full bg-sky-500"></span>
                        Fin
                      </span>

                      <span v-if="isStopsReportTemplate" class="inline-flex items-center gap-1">
                        <span class="h-2 w-2 rounded-full bg-rose-500"></span>
                        Detenciones
                      </span>
                    </div>
                  </div>
                </div>

                <div
                  class="mt-3 overflow-hidden bg-[#dbe5f0]"
                  :class="isPdfPreview ? 'mx-auto max-w-[620px]' : 'w-full'"
                >
                  <img
                    v-if="previewMapImage"
                    :src="previewMapImage"
                    :alt="routeMapPreviewAlt"
                    class="block w-full object-contain"
                  />

                  <div
                    v-else-if="isBuildingTripMap && !dedicatedPreview"
                    class="flex h-[300px] items-center justify-center px-5 text-center text-[12px] font-black text-[#102372]"
                  >
                    Preparando imagen del mapa...
                  </div>

                  <div
                    v-else
                    class="flex h-[300px] items-center justify-center px-5 text-center text-[12px] font-black text-[#102372]"
                  >
                    {{ routeMapPreviewEmptyText }}
                  </div>
                </div>

                <p
                  class="mt-2 text-[9px] italic text-slate-500"
                  :class="isPdfPreview ? 'mx-auto max-w-[620px]' : ''"
                >
                  {{ routeMapPreviewTitle }}
                </p>
              </section>

              <section
                v-if="shouldShowCharts && reportChartRecommendations.length"
                class="px-5 py-3 sm:px-7"
              >
                <div
                  :class="
                    isExcelPreview
                      ? 'border-l-4 border-[#ff6600] bg-[#102372] px-3 py-2'
                      : 'border-b-2 border-[#ff6600] pb-1'
                  "
                >
                  <h4
                    class="text-[12px] font-black"
                    :class="isExcelPreview ? 'text-white' : 'text-[#102372]'"
                  >
                    Graficos recomendados
                  </h4>
                </div>

                <div class="mt-2 grid gap-2 md:grid-cols-2">
                  <article
                    v-for="chart in reportChartRecommendations"
                    :key="chart.id"
                    class="border border-[#d8dee8] bg-[#f8fafc] px-3 py-2"
                  >
                    <div class="flex items-center justify-between gap-2">
                      <p class="truncate text-[10px] font-black text-[#102372]">
                        {{ chart.label }}
                      </p>

                      <span
                        class="shrink-0 bg-white px-1.5 py-0.5 text-[8px] font-black uppercase text-slate-500"
                      >
                        {{ chart.chartTypeLabel }}
                      </span>
                    </div>

                    <p class="mt-1 line-clamp-2 text-[9px] font-semibold text-slate-500">
                      {{ chart.detail }}
                    </p>
                  </article>
                </div>
              </section>

              <section v-if="shouldShowCharts" class="px-5 py-3 sm:px-7">
                <ReportCharts
                  ref="reportChartsRef"
                  title="Graficos del informe"
                  records-label="filas del informe"
                  empty-label="No hay graficos agregados al informe"
                  :rows="reportChartRows"
                  :total-records="reportRows.length"
                  :revision="reportRevision"
                  :summary="reportSummary"
                  @update:chart-count="handleChartCountUpdate"
                />
              </section>

              <section
                v-if="isExcelPreview && excelPreviewAssetRows.length"
                class="px-5 py-3 sm:px-7"
              >
                <div class="border-l-4 border-[#ff6600] bg-[#102372] px-3 py-2">
                  <h4 class="text-[11px] font-black text-white">Activos incluidos</h4>
                </div>

                <div class="overflow-auto border-x border-b border-[#d8dee8]">
                  <table class="min-w-full border-collapse text-left text-[10px]">
                    <thead class="bg-[#102372] text-white">
                      <tr>
                        <th
                          v-for="column in excelPreviewAssetColumns"
                          :key="column.key"
                          class="whitespace-nowrap px-3 py-2 font-black"
                        >
                          {{ column.label }}
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      <tr
                        v-for="asset in excelPreviewAssetRows"
                        :key="asset.key"
                        class="border-b border-[#d8dee8] odd:bg-white even:bg-[#f3f4f6]"
                      >
                        <td
                          v-for="column in excelPreviewAssetColumns"
                          :key="column.key"
                          class="whitespace-nowrap px-3 py-2"
                          :class="getAssetCellClass(column)"
                        >
                          {{ asset[column.key] ?? "-" }}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              <section v-if="shouldShowTable" class="px-5 py-3 sm:px-7">
                <div
                  :class="
                    isExcelPreview
                      ? 'border-l-4 border-[#ff6600] bg-[#102372] px-3 py-2'
                      : 'border-b-2 border-[#ff6600] pb-1'
                  "
                >
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h4
                      class="text-[12px] font-black"
                      :class="isExcelPreview ? 'text-white' : 'text-[#102372]'"
                    >
                      {{ isExcelPreview ? reportDetailTitle : "Detalle del informe" }}
                    </h4>

                    <span
                      class="text-[9px] font-bold"
                      :class="isExcelPreview ? 'text-white/80' : 'text-slate-500'"
                    >
                      {{ activePreviewTableLabel }}
                    </span>
                  </div>
                </div>

                <div class="mt-2 overflow-auto border border-[#d8dee8]">
                  <table class="min-w-full border-collapse text-left text-[10px]">
                    <thead class="bg-[#102372] text-white">
                      <tr>
                        <th
                          v-for="column in previewTableColumns"
                          :key="column.key"
                          class="whitespace-nowrap px-3 py-2 font-black"
                        >
                          {{ column.label }}
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      <tr
                        v-for="(row, rowIndex) in previewReportRowsWithAddresses"
                        :key="row.id"
                        class="border-b border-[#d8dee8] odd:bg-white even:bg-[#f3f4f6]"
                      >
                        <td
                          v-for="column in previewTableColumns"
                          :key="column.key"
                          class="whitespace-nowrap px-3 py-2 font-semibold text-slate-700"
                        >
                          {{ getPreviewTableCellValue(row, column, rowIndex) }}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <div
                    v-if="shouldResolvePreviewAddresses"
                    class="border-t border-[#d8dee8] bg-[#f8fafc] px-3 py-1.5 text-[9px] font-bold text-slate-400"
                  >
                    {{ reverseGeocodingAttribution }}
                  </div>

                  <div
                    v-if="isPdfPreview && hiddenPdfPreviewColumnsCount"
                    class="border-t border-[#d8dee8] bg-[#f8fafc] px-3 py-2 text-[10px] font-bold text-slate-500"
                  >
                    PDF compacto: {{ hiddenPdfPreviewColumnsCount }} columnas adicionales se veran
                    en Detalle adicional. Excel conserva todas las columnas.
                  </div>

                  <div
                    v-else-if="isExcelPreview"
                    class="border-t border-[#d8dee8] bg-[#f8fafc] px-3 py-2 text-[10px] font-bold text-slate-500"
                  >
                    Excel muestra todas las columnas seleccionadas y mantiene hojas auxiliares para
                    analisis.
                  </div>

                  <div
                    v-if="hiddenReportRowsCount"
                    class="border-t border-[#d8dee8] bg-[#f8fafc] px-3 py-2 text-[10px] font-bold text-slate-500"
                  >
                    {{ hiddenReportRowsCount }} filas adicionales no se muestran en la vista previa
                    para mantener fluida la pantalla. La exportacion incluye el informe completo.
                  </div>
                </div>
              </section>

              <footer
                class="mt-4 flex items-center justify-between border-t border-[#d8dee8] px-5 py-3 text-[8px] font-semibold text-slate-500 sm:px-7"
              >
                <span>Sinergy Group Chile</span>
                <span>{{ activePreviewFooterLabel }}</span>
              </footer>
            </article>

            <template v-else>
              <div
                v-if="hasExecutedReport && !hasReport"
                class="flex min-h-[260px] items-center justify-center rounded-xl border border-dashed border-[#cbd5e1] bg-white p-6 text-center"
              >
                <div class="max-w-[360px]">
                  <div
                    class="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#fff3e8] text-[#ff6600]"
                  >
                    <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" aria-hidden="true">
                      <path
                        d="M5 5l14 14M9.5 9.5A4.8 4.8 0 0 1 12 9c3.8 0 7 3 8.2 4.3a1 1 0 0 1 0 1.4 15.6 15.6 0 0 1-3.2 2.5M14.5 14.5A3.5 3.5 0 0 1 8.8 11M6.7 8A15.4 15.4 0 0 0 3.8 10.3a1 1 0 0 0 0 1.4C5 13 8.2 16 12 16c.7 0 1.4-.1 2-.3"
                        stroke="currentColor"
                        stroke-width="1.8"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      />
                    </svg>
                  </div>

                  <p class="mt-3 text-[13px] font-black text-[#102372]">
                    {{ emptyReportHeading }}
                  </p>

                  <p class="mt-1 text-[11px] font-semibold leading-relaxed text-slate-500">
                    {{ emptyReportDetail }}
                  </p>
                </div>
              </div>

              <div
                v-else
                class="flex min-h-[260px] items-center justify-center rounded-xl border border-dashed border-[#cbd5e1] bg-white p-6 text-center"
              >
                <div>
                  <p class="text-[13px] font-black text-[#102372]">
                    Configura y genera la vista previa
                  </p>

                  <p
                    class="mt-1 max-w-[280px] text-[11px] font-semibold leading-relaxed text-slate-500"
                  >
                    Selecciona activos y presiona generar para revisar el informe antes de
                    exportarlo.
                  </p>
                </div>
              </div>
            </template>
            </template>
          </div>

          <div
            v-if="isReportBusy"
            class="absolute inset-0 z-20 flex items-center justify-center bg-white/75 px-4 backdrop-blur-[1px]"
            role="status"
            aria-live="polite"
          >
            <div
              class="flex min-w-[230px] max-w-[320px] flex-col items-center rounded-xl bg-white px-5 py-4 text-center shadow-[0_18px_50px_rgba(15,23,42,0.24)] ring-1 ring-slate-200/70"
            >
              <span
                class="h-8 w-8 animate-spin rounded-full border-2 border-[#d8dee8] border-t-[#ff6600]"
                aria-hidden="true"
              ></span>

              <p class="mt-3 text-[12px] font-black text-[#102372]">
                {{ reportBusyTitle }}
              </p>

              <p class="mt-1 text-[10px] font-semibold leading-relaxed text-slate-500">
                {{ avanceDelInforme ? avanceDelInforme.etapa : reportBusyDetail }}
              </p>

              <!--
                Barra por ETAPAS y no por porcentaje: el trabajo real no se
                puede medir de antemano, y un porcentaje inventado que se
                queda en 80 % es peor que no mostrar nada.
              -->
              <div
                v-if="avanceDelInforme"
                class="mt-2 h-1 w-full overflow-hidden rounded-full bg-[#e8edf5]"
              >
                <div
                  class="h-full rounded-full bg-[#ff6600] transition-all duration-300"
                  :style="{ width: `${(avanceDelInforme.parte / avanceDelInforme.de) * 100}%` }"
                />
              </div>

              <p v-if="avanceDelInforme" class="mt-1 text-[9px] font-bold text-slate-400">
                paso {{ avanceDelInforme.parte }} de {{ avanceDelInforme.de }}
              </p>
            </div>
          </div>
      </main>
    </section>
  </div>
</template>

<script setup>
import CampoFecha from "../ui/CampoFecha.vue"
import { useGruposDelInforme } from "../../composables/reports/useGruposDelInforme.js"
import CampoNumero from "../ui/CampoNumero.vue"
import ElegirVehiculosMovil from "./ejecutar/ElegirVehiculosMovil.vue"
import TablaDeVehiculos from "./ejecutar/TablaDeVehiculos.vue"
import { vehiculoEnUnaLinea } from "../../utils/activos/nombreDeVehiculo.js"
import { formatearFechaHoraCorta } from "../../utils/formatoHora.js"
import { lugarVisible } from "../../utils/activos/lugarDeVehiculo.js"
import {
  ATAJOS,
  atajoDelPeriodo,
  atajosDePeriodo,
  fraseDeResumen,
  nombreCorto,
  periodoEnPalabras,
  tarjetaDeVehiculos,
  textoDeGenerar,
  textoDeSeleccion,
} from "../../utils/reports/ejecutar/seleccionDeVehiculos.js"
import { patenteDeVehiculo } from "../../utils/activos/nombreDeVehiculo.js"
import {
  computed,
  defineAsyncComponent,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  toRef,
  watch,
} from "vue"

import { DURACIONES } from "../../services/reports/speedingService.js"
import {
  UMBRALES,
  UMBRAL_MAX_S,
  ultimoDiaDisponible,
} from "../../services/reports/engineHoursService.js"
import reportBrandLogo from "../../assets/branding/sinergy-group-report.png"
import { useAuditTrail } from "../../composables/audit/useAuditTrail.js"
import { useReverseGeocodedRows } from "../../composables/location/useReverseGeocodedRows.js"
import { useAssetReportExecution } from "../../composables/reports/useAssetReportExecution.js"
import { useRouteTripMapPreview } from "../../composables/reports/useRouteTripMapPreview.js"
import {
  REPORT_BEHAVIOR_OPTION_IDS,
  normalizeReportBehaviorOptions,
} from "../../utils/reports/config/reportBehaviorOptions.js"
import { getReportChartRecommendations } from "../../utils/reports/config/reportChartRecommendations.js"
import {
  buildReportChartRows,
  sampleReportRows,
} from "../../utils/reports/export/reportChartRowUtils.js"
import {
  REPORT_OUTPUT_OPTION_IDS,
  normalizeReportOutputOptions,
} from "../../utils/reports/config/reportOutputOptions.js"
import {
  ASSET_REPORT_PREVIEW_FORMAT_IDS,
  buildAssetReportRenderModel,
  getReportRenderCellValue,
} from "../../utils/reports/execution/assetReportRenderModelUtils.js"
import {
  REPORT_ADDRESS_PREVIEW_RESOLVE_LIMIT,
  REPORT_CHART_LIMIT,
  REPORT_PREVIEW_LIMIT,
  getEmptyExportCharts,
  getEmptyReportContext,
  getReportBusyDetail,
  getReportBusyTitle,
  isRouteMapReport,
  isStopsReport,
} from "../../utils/reports/views/reportExecutionModalUtils.js"
import {
  REPORT_WIDGET_IDS,
  normalizeReportWidgets,
} from "../../utils/reports/config/reportWidgetUtils.js"

const ReportCharts = defineAsyncComponent(
  () => import("../activos/itinerarios/ItineraryCharts.vue"),
)

const props = defineProps({
  modelValue: {
    type: Boolean,
    default: false,
  },
  template: {
    type: Object,
    default: null,
  },
  assets: {
    type: Array,
    default: () => [],
  },
  companies: {
    type: Array,
    default: () => [],
  },
  geofences: {
    type: Array,
    default: () => [],
  },
  groups: {
    type: Array,
    default: () => [],
  },
  /** La empresa de la pantalla: de ahi salen los grupos de vehiculos. */
  companyId: {
    type: [String, Number],
    default: "",
  },
})

const emit = defineEmits(["update:modelValue"])
const { recordAudit } = useAuditTrail()

const reportChartsRef = ref(null)
const reportRevision = ref(0)
const reportChartCount = ref(0)
const isExecutingReport = ref(false)
const isExportingExcel = ref(false)
const isExportingPdf = ref(false)
const PREVIEW_FORMAT_IDS = ASSET_REPORT_PREVIEW_FORMAT_IDS
const PREVIEW_METRIC_VALUE_CLASSES = {
  navy: "text-[#102372]",
  teal: "text-[#14b8a6]",
  orange: "text-[#ff6600]",
  blue: "text-[#2563eb]",
}
const EXCEL_PREVIEW_METRIC_LABEL_CLASSES = {
  navy: "bg-[#102372]",
  teal: "bg-[#14b8a6]",
  orange: "bg-[#ff6600]",
  blue: "bg-[#2563eb]",
}
const activePreviewFormat = ref(PREVIEW_FORMAT_IDS.pdf)

const withPreviewMetricClasses = (metrics = [], { includeLabelClass = false } = {}) => {
  return metrics.map((metric) => ({
    ...metric,
    valueClass: PREVIEW_METRIC_VALUE_CLASSES[metric.colorKey] || PREVIEW_METRIC_VALUE_CLASSES.navy,
    ...(includeLabelClass
      ? {
          labelClass:
            EXCEL_PREVIEW_METRIC_LABEL_CLASSES[metric.colorKey] ||
            EXCEL_PREVIEW_METRIC_LABEL_CLASSES.navy,
        }
      : {}),
  }))
}

const templateWidgets = computed(() => {
  return new Set(normalizeReportWidgets(props.template?.widgets))
})

const templateOutputOptions = computed(() => {
  return normalizeReportOutputOptions(props.template?.outputOptions)
})

const templateBehaviorOptions = computed(() => {
  return normalizeReportBehaviorOptions(props.template?.behaviorOptions)
})

const shouldShowSummary = computed(() => {
  return templateWidgets.value.has(REPORT_WIDGET_IDS.summaryCards)
})

const shouldShowTable = computed(() => {
  return templateWidgets.value.has(REPORT_WIDGET_IDS.table)
})

const shouldShowCharts = computed(() => {
  return templateWidgets.value.has(REPORT_WIDGET_IDS.charts)
})

const shouldAllowExcelExport = computed(() => {
  return templateOutputOptions.value[REPORT_OUTPUT_OPTION_IDS.excelExport] === true
})

const shouldAllowPdfExport = computed(() => {
  return templateOutputOptions.value[REPORT_OUTPUT_OPTION_IDS.pdfExport] === true
})

const previewFormatOptions = computed(() => {
  return [
    {
      id: PREVIEW_FORMAT_IDS.pdf,
      label: "PDF",
      enabled: shouldAllowPdfExport.value,
    },
    {
      id: PREVIEW_FORMAT_IDS.excel,
      label: "Excel",
      enabled: shouldAllowExcelExport.value,
    },
  ].filter((option) => option.enabled)
})

const activePreviewMode = computed(() => {
  const activeOption = previewFormatOptions.value.find((option) => {
    return option.id === activePreviewFormat.value
  })

  return activeOption?.id || previewFormatOptions.value[0]?.id || PREVIEW_FORMAT_IDS.pdf
})

// La vista previa en Excel arma el libro (16-12-2026).
watch(activePreviewFormat, (formato) => {
  if (formato === PREVIEW_FORMAT_IDS.excel) asegurarExcel()
})

const isPdfPreview = computed(() => {
  return activePreviewMode.value === PREVIEW_FORMAT_IDS.pdf
})

const isExcelPreview = computed(() => {
  return activePreviewMode.value === PREVIEW_FORMAT_IDS.excel
})

const setActivePreviewFormat = (formatId) => {
  const nextOption = previewFormatOptions.value.find((option) => {
    return option.id === formatId
  })

  if (nextOption) {
    activePreviewFormat.value = nextOption.id
  }
}

const reportChartRecommendations = computed(() => {
  return getReportChartRecommendations({
    reportTypeId: props.template?.reportTypeId,
    eventRuleIds: props.template?.eventRuleIds || props.template?.eventRuleId,
    columnIds: props.template?.columns,
    category: props.template?.category,
  })
})

const emptyReportContext = computed(() => {
  return getEmptyReportContext(props.template)
})

const emptyReportTitle = computed(() => {
  return emptyReportContext.value.title
})

/**
 * Si el reporte quedo vacio porque el equipo no reporta la variable, eso
 * es lo que hay que decir: explica por que nunca va a aparecer nada, en
 * vez de dejar creer que el periodo estuvo tranquilo.
 */
const emptyReportDetail = computed(() => {
  return reportEmptyReason.value || emptyReportContext.value.detail
})

/**
 * Las dos razones por las que un informe sale vacio dicen cosas
 * distintas. "Este reporte no puede detectar nada" es cierto cuando los
 * equipos no miden la variable; sobre un periodo archivado es falso y
 * manda a buscar el problema al lado equivocado.
 */
const emptyReportHeading = computed(() => {
  const estado = coberturaDelRango?.value?.estado

  if (estado === "archivado") return "Este período ya fue archivado"
  if (estado === "parcial") return "Parte de este período ya fue archivada"

  return reportEmptyReason.value ? "Este reporte no puede detectar nada" : emptyReportTitle.value
})

const isReportBusy = computed(() => {
  return isExecutingReport.value || isExportingExcel.value || isExportingPdf.value
})

const reportBusyTitle = computed(() => {
  return getReportBusyTitle({
    isExportingExcel: isExportingExcel.value,
    isExportingPdf: isExportingPdf.value,
  })
})

const reportBusyDetail = computed(() => {
  return getReportBusyDetail({
    isExportingExcel: isExportingExcel.value,
    isExportingPdf: isExportingPdf.value,
  })
})

const templateRef = toRef(props, "template")
/* Los grupos se piden al ABRIR (15-12-2026): uno recien creado aparece sin
 * recargar. Ver `useGruposDelInforme`. */
const { grupos: gruposDeLaEmpresa, assetsConGrupos } = useGruposDelInforme({
  companyId: computed(() => props.companyId),
  assets: computed(() => props.assets),
})
const assetsRef = computed(() => (props.groups.length ? props.assets : assetsConGrupos.value))
const companiesRef = computed(() => props.companies)
const geofencesRef = computed(() => props.geofences)
const groupsRef = computed(() => (props.groups.length ? props.groups : gruposDeLaEmpresa.value))

const {
  dateFrom,
  dateTo,
  assetSearch,
  selectedGroupId,
  selectedAssetIdSet,
  selectedAssetIds,
  aplicarSeleccion,
  vehiculosDelPedido,
  assetsDelInforme,
  groupOptions,
  groupAssetCount,
  selectedAssetCount,
  selectedGroupLabel,
  filteredAssets,
  reportColumns,
  reportRows,
  reportEmptyReason,
  coberturaDelRango,
  reportSummary,
  dedicatedPdfRenderer,
  dedicatedPreview,
  dedicatedRenderer,
  dedicatedArtifacts,
  avanceDelInforme,
  limiteVelocidad,
  duracionMinima,
  pideParametrosDeVelocidad,
  pidePrecioDelLitro,
  pideRangoDeTemperatura,
  pidePisoDeExcursion,
  esRegistroDeTemperatura,
  esEventosDeReglas,
  opcionesDeEventos,
  reglasElegidas,
  alternarRegla,
  avisoDeEventos,
  eventosNoEntran,
  esVisitasDeGeocercas,
  opcionesDeVisitas,
  geocercasElegidas,
  gruposElegidos,
  alternarGeocerca,
  alternarGrupo,
  avisoDeVisitas,
  visitasNoEntran,
  esViajes,
  presentacionViajes,
  elegirPresentacionViajes,
  presentacionSugeridaDeViajes,
  avisoDeViajes,
  viajesNoEntran,
  avisoDelRegistro,
  avisoDelVolumen,
  registroNoEntra,
  cargarEquiposConSonda,
  temperaturaMinima,
  temperaturaMaxima,
  pisoExcursion,
  pideIntervaloDeRegistro,
  intervaloRegistro,
  avisoDelIntervalo,
  sondasSinRango,
  cargarSondasSinRango,
  avisoDelRango,
  pideUmbralDeRalenti,
  umbralRalenti,
  precioLitro,
  ultimoPrecio,
  cargarCombustible,
  singleAssetReport,
  fleetMileageReport,
  incluirSinMovimiento,
  hasReport,
  hayArchivo,
  asegurarExcel,
  hasExecutedReport,
  dateRangeError,
  errorDeDescarga,
  canExecuteReport,

  getAssetLabel,
  getAssetGroupLabel,
  toggleAsset,
  selectFilteredAssets,
  clearSelectedAssets,
  executeReport,
  exportExcel,
  exportPdf,
  resetExecution,
} = useAssetReportExecution({
  template: templateRef,
  assets: assetsRef,
  companies: companiesRef,
  geofences: geofencesRef,
  groups: groupsRef,
  // El cuadro nuevo abre sin vehiculos marcados, y eso es «todos».
  ningunoEsTodos: true,
})

/* ── EL DISEÑO DE DOS PASOS (04-12-2026) ─────────────────────────────── */
const paso = ref(1)
const eligiendo = ref(false)
const campoDesde = ref(null)

// El celular, y el telefono ACOSTADO (la misma variante `acostado` de
// style.css): con 390 px de alto las dos columnas no entran.
const CONSULTA_MOVIL =
  "(max-width: 767.98px), (orientation: landscape) and (max-height: 500px) and (max-width: 1023.98px)"
const esMovil = ref(typeof window !== "undefined" && Boolean(window.matchMedia?.(CONSULTA_MOVIL).matches))
let consultaMovil = null
const alCambiarMovil = (e) => {
  esMovil.value = e.matches
}
onMounted(() => {
  consultaMovil = window.matchMedia?.(CONSULTA_MOVIL)
  if (!consultaMovil) return
  esMovil.value = consultaMovil.matches
  consultaMovil.addEventListener?.("change", alCambiarMovil)
})
onBeforeUnmount(() => consultaMovil?.removeEventListener?.("change", alCambiarMovil))


// LA COLUMNA «LUGAR» (10-12-2026): la direccion real de nuestro
// geocodificador (/api/geocode/lookup, con su cache), pedida SOLO para las
// filas que estan en pantalla; mientras no llega, o si no hay, «—».
const idsVisibles = ref([])
const filasAGeocodificar = computed(() => {
  const vistas = new Set(idsVisibles.value.map(String))
  return filteredAssets.value.filter((a) => vistas.has(String(a.id)))
    .map((a) => ({ id: String(a.id), lat: a.lat, lng: a.lng, direccion: a.direccion }))
})
const { rowsWithResolvedAddresses: lugaresVisibles } = useReverseGeocodedRows(filasAGeocodificar)
const lugarPorId = computed(() => new Map(lugaresVisibles.value.map((r) => [r.id, r.address])))
const filasDeVehiculos = computed(() =>
  filteredAssets.value.map((a) => ({
    id: String(a.id),
    titulo: vehiculoEnUnaLinea(a),
    grupo: getAssetGroupLabel(a),
    ultimo: formatearFechaHoraCorta(a.lastReport || a.timestamp || a.lastTelemetryAt, "—"),
    lugar: lugarVisible(lugarPorId.value.get(String(a.id))),
  })),
)
const gruposDeVehiculos = computed(() =>
  groupOptions.value.map((g) => ({ id: g.id, nombre: g.name, cuenta: g.assetCount })),
)
const elegidosVisibles = computed(() =>
  assetsDelInforme.value.filter((a) => selectedAssetIdSet.value.has(String(a.id))),
)
const nombresElegidos = computed(() => elegidosVisibles.value.map(nombreCorto))
const totalDelInforme = computed(() => assetsDelInforme.value.length)
const textoDelPie = computed(() => textoDeSeleccion(nombresElegidos.value, totalDelInforme.value))
const textoDelBoton = computed(() =>
  isExecutingReport.value
    ? "Generando..."
    : textoDeGenerar(elegidosVisibles.value.length, totalDelInforme.value),
)
const tarjeta = computed(() => tarjetaDeVehiculos(nombresElegidos.value, totalDelInforme.value))
const fraseResumen = computed(() =>
  fraseDeResumen({
    n: elegidosVisibles.value.length,
    total: totalDelInforme.value,
    desde: dateFrom.value,
    hasta: dateTo.value,
  }),
)
const atajoActual = computed(() => atajoDelPeriodo(dateFrom.value, dateTo.value))
const usarAtajo = (id) => {
  const a = atajosDePeriodo()[id]
  if (!a) return
  dateFrom.value = a.desde
  dateTo.value = a.hasta
}
const enfocarDesde = () => {
  const c = campoDesde.value
  if (!c) return
  try {
    c.showPicker?.()
  } catch {
    // Sin selector propio: el foco alcanza.
  }
  c.focus()
}
const periodoDelInforme = computed(() => {
  const t = periodoEnPalabras(dateFrom.value, dateTo.value)
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : ""
})
const cuantosEnElInforme = computed(() => {
  const n = vehiculosDelPedido.value.length
  return `${n.toLocaleString("es-CL")} vehículo${n === 1 ? "" : "s"}`
})

// La seccion «Opciones del informe» aparece solo si el informe tiene.
const hayOpciones = computed(() =>
  Boolean(
    pideParametrosDeVelocidad.value ||
      pideUmbralDeRalenti.value ||
      pidePrecioDelLitro.value ||
      pideRangoDeTemperatura.value ||
      pidePisoDeExcursion.value ||
      pideIntervaloDeRegistro.value ||
      esViajes.value ||
      esEventosDeReglas.value ||
      esVisitasDeGeocercas.value ||
      fleetMileageReport.value,
  ),
)

// Lo que dice «Más filtros» plegado, en el celular.
const resumenDeOpciones = computed(() => {
  const partes = []
  if (pideParametrosDeVelocidad.value) {
    const limite = limiteVelocidad.value ? `${limiteVelocidad.value} km/h` : "por tipo"
    partes.push(`Límite: ${limite} · ${duracionMinima.value} s`)
  }
  if (pideUmbralDeRalenti.value) {
    partes.push(`Ralentí desde ${Math.round(Number(umbralRalenti.value || 0) / 60)} min`)
  }
  if (pidePrecioDelLitro.value) partes.push(precioLitro.value ? `Litro $${precioLitro.value}` : "Sin precio")
  if (pideRangoDeTemperatura.value) {
    partes.push(
      temperaturaMinima.value === "" || temperaturaMaxima.value === ""
        ? "Sin rango"
        : `${temperaturaMinima.value} a ${temperaturaMaxima.value} °C`,
    )
  }
  if (pideIntervaloDeRegistro.value) partes.push(`cada ${intervaloRegistro.value} min`)
  if (esViajes.value) partes.push(`Presentación: ${presentacionViajes.value}`)
  if (esEventosDeReglas.value) {
    const n = reglasElegidas.value.length
    partes.push(`${n} regla${n === 1 ? "" : "s"}`)
  }
  if (esVisitasDeGeocercas.value) {
    partes.push(
      geocercasElegidas.value.length || gruposElegidos.value.length ? "Geocercas elegidas" : "Todas las geocercas",
    )
  }
  if (fleetMileageReport.value) {
    partes.push(incluirSinMovimiento.value ? "Con los que no se movieron" : "Solo los que se movieron")
  }
  return partes.join(" · ")
})

/* EVENTOS DE REGLAS SIN REGLA ELEGIDA (15-12-2026): el cuadro abre sin
 * ninguna marcada y «Generar» quedaba deshabilitado sin decir por que. */
const faltaRegla = computed(() =>
  esEventosDeReglas.value && Boolean(opcionesDeEventos.value?.reglas?.length) && !reglasElegidas.value.length)

const generar = async () => {
  if (!canExecuteReport.value || isExecutingReport.value) return
  paso.value = 2
  await handleExecuteReport()
}

// Otro informe, o volver a abrir: se empieza por configurar.
watch(
  () => [props.modelValue, props.template?.id],
  () => {
    paso.value = 1
    eligiendo.value = false
  },
)

/*
 * El buscador de geocercas: sobre el nombre, y las elegidas siempre a la
 * vista aunque no coincidan, para que se puedan desmarcar. DESPUES de la
 * desestructuracion por la misma razon que el umbral de ralenti de abajo.
 */
const buscarGeocerca = ref("")
const geocercasVisibles = computed(() => {
  const todas = opcionesDeVisitas.value?.geocercas || []
  const q = buscarGeocerca.value.trim().toLowerCase()
  if (!q) return todas
  return todas.filter((g) => geocercasElegidas.value.includes(g.id)
    || String(g.nombre).toLowerCase().includes(q))
})

/*
 * EL UMBRAL DE RALENTI Y EL TOPE DE FECHA.
 *
 * TIENE QUE IR DESPUES de `useAssetReportExecution(...)`: usa `dateTo`,
 * `umbralRalenti` y `pideUmbralDeRalenti`, que salen de esa
 * desestructuracion. Arriba de ella son zona muerta temporal y el
 * `setup` lanza `ReferenceError` -- con los dos `watch` en
 * `immediate: true` revienta al construir el componente, asi que el
 * modal no se dibuja y "Ejecutar" no hace nada. Paso el 06-10-2026.
 *
 * Ni el lint ni las pruebas de node lo ven: la variable existe, solo que
 * mas abajo, y nada monta el componente.
 *
 * El umbral se elige en DOS controles --una lista y, si se elige "Otro",
 * un numero en minutos-- pero el composable guarda UN valor en segundos.
 * La traduccion vive aca: lo que la API recibe es un numero, y que haya
 * dos cajas para escribirlo es asunto de la pantalla.
 *
 * `umbralElegido` es texto y no numero porque `<select>` devuelve texto y
 * una de las opciones es la palabra "otro".
 */
/*
 * EL ESTILO DE UN CAMPO DE FILTRO, EN UN SOLO LUGAR.
 *
 * Antes cada input y cada select repetian la cadena de clases, y
 * terminaron con alturas y rellenos distintos --DESDE y HASTA, el mismo
 * tipo de campo, median distinto. Una constante compartida los obliga a
 * cambiar juntos.
 */
const campoDeFiltro =
  "mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-2 text-[11px] " +
  "font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 " +
  "focus:ring-[#ff6600]/10"

const etiquetaDeFiltro = "text-[10px] font-black uppercase text-slate-400"

/* La ayuda CUELGA del campo: fuera del flujo de alturas de la grilla. */
const ayudaDeFiltro = "mt-1 block text-[9px] font-semibold leading-tight text-slate-400"

const umbralElegido = ref("0")
const umbralLibreMin = ref(5)

watch([umbralElegido, umbralLibreMin], () => {
  if (umbralElegido.value === "otro") {
    const min = Math.max(0, Math.min(UMBRAL_MAX_S / 60, Number(umbralLibreMin.value) || 0))
    umbralRalenti.value = Math.round(min * 60)
    return
  }
  umbralRalenti.value = Number(umbralElegido.value) || 0
}, { immediate: true })

/* El ultimo dia que estos informes pueden contestar. Vacio para los
 * demas, que si llegan hasta hoy. */
const topeDeFecha = computed(() =>
  pideUmbralDeRalenti.value ? ultimoDiaDisponible() : "",
)

/* Si el rango ya venia hasta hoy, se recorta al abrir. `max` frena al que
 * elige con el calendario, no a un valor que ya estaba puesto. */
watch(topeDeFecha, (tope) => {
  if (tope && dateTo.value && dateTo.value > tope) dateTo.value = tope
}, { immediate: true })

const recordReportAudit = ({ action, description }) => {
  recordAudit({
    module: "reportes",
    action,
    entityType: "reporte",
    entityName: props.template?.name || "Reporte de activos",
    description,
    metadata: {
      templateId: props.template?.id || "",
      reportTypeId: props.template?.reportTypeId || "",
      dateFrom: dateFrom.value,
      dateTo: dateTo.value,
      groupId: selectedGroupId.value,
      selectedAssetCount: selectedAssetCount.value,
      rowCount: reportRows.value.length,
    },
  })
}

const previewReportRows = computed(() => {
  return reportRows.value.slice(0, REPORT_PREVIEW_LIMIT)
})

const isStopsReportTemplate = computed(() => {
  return isStopsReport(props.template)
})

const isMapReport = computed(() => {
  return isRouteMapReport(props.template)
})

const shouldShowTripMap = computed(() => {
  if (!isMapReport.value || !templateOutputOptions.value[REPORT_OUTPUT_OPTION_IDS.previewTripMap]) {
    return false
  }

  if (isPdfPreview.value) {
    return templateOutputOptions.value[REPORT_OUTPUT_OPTION_IDS.pdfTripMap]
  }

  return templateOutputOptions.value[REPORT_OUTPUT_OPTION_IDS.excelTripMap]
})

const routeMapPreviewTitle = computed(() => {
  return isStopsReportTemplate.value
    ? "Detenciones numeradas sobre la ruta del vehiculo"
    : "Recorridos agrupados por origen, destino y kilometraje"
})

const routeMapPreviewAlt = computed(() => {
  return isStopsReportTemplate.value
    ? "Mapa del reporte de detenciones"
    : "Mapa del reporte de viajes"
})

const routeMapPreviewEmptyText = computed(() => {
  return isStopsReportTemplate.value
    ? "No hay coordenadas suficientes para dibujar el mapa de detenciones."
    : "No hay coordenadas suficientes para dibujar el mapa de viajes."
})

const { tripMapImageDataUrl, isBuildingTripMap, resetTripMapPreview } = useRouteTripMapPreview({
  reportRows,
  shouldShowTripMap,
})

/*
 * El mapa de la vista previa.
 *
 * El informe de recorrido trae el suyo -- un vehiculo, trazado ajustado a
 * calles y pintado por velocidad -- y no el mapa de viajes de toda la
 * flota, que era justamente lo que hacia que la pantalla y el PDF
 * parecieran dos informes distintos.
 */
/*
 * La comparacion con el periodo anterior y los dos graficos, tal como
 * los imprime el PDF. Son las mismas imagenes: se dibujan una sola vez
 * en `buildDailyMileageReport` y las tres salidas muestran esa.
 */
const formatearNumero = (valor, decimales = 0) => {
  return Number(valor || 0).toLocaleString("es-CL", {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  })
}

/*
 * Las dos versiones del kilometraje diario comparten la vista previa:
 * leen EL MISMO modelo y solo se diferencian en el PDF y el Excel. Si la
 * pantalla mostrara algo distinto segun la version, el usuario tendria
 * que exportar para saber cual de las dos tiene razon.
 */
/*
 * Los informes que generan su propio archivo: la pantalla muestra ESOS
 * bytes, no una tabla armada aparte.
 */
/*
 * FALTABAN LOS DE HORAS DE MOTOR (visto el 06-10-2026).
 *
 * Sin estar en esta lista, la vista previa caia al render HTML generico
 * --"Datos generales", "Eventos / Movimiento / Detenidos"-- mientras el
 * boton descargaba el PDF de verdad. Dos cosas distintas en la misma
 * pantalla, que es exactamente lo que esta lista existe para evitar.
 *
 * El informe se GENERABA bien desde el primer dia: lo que fallaba era
 * que la pantalla no lo mostraba.
 */
const CON_ARTEFACTOS = new Set([
  "daily-km-basic", "daily-km-pro",
  "speeding-basic", "speeding-pro",
  "engine-hours-basic", "engine-hours-pro",
  "fuel-basic", "fuel-pro",
  "temperature-basic", "temperature-pro", "temperature-log",
  "rule-events-basic", "rule-events-pro",
  "geofence-visits-basic", "geofence-visits-pro",
  "trips-stops-basic", "trips-stops-pro",
])
const esKilometraje = computed(() => CON_ARTEFACTOS.has(dedicatedRenderer.value))

/*
 * La URL del PDF que la pantalla muestra. Sale de los MISMOS bytes que se
 * descargan, no de un render aparte.
 *
 * Se revoca al cambiar: cada generacion crea un objeto en memoria y el
 * navegador no los suelta solo mientras la pestaña vive.
 */
const pdfPreviewUrl = ref("")

/* ── EL VISOR DEL PDF ──────────────────────────────────────────────
 *
 * No dibuja nada: muestra el MISMO blob que se descarga y le agrega
 * controles. El zoom se pasa por el `#` de la URL, que es lo que
 * entienden los visores integrados de Firefox y Chrome.
 */
const visorPdf = ref(null)
const aPantallaCompleta = ref(false)
// En el telefono los filtros que no son esenciales van plegados.
const masFiltros = ref(false)

/* `page-width` o un porcentaje. Arranca ajustado al ancho, que es como
 * se lee un informe. */
const zoom = ref("page-width")

const PASOS_ZOOM = [50, 75, 100, 125, 150, 200, 300]

const botonDelVisor =
  "rounded-md border border-[#d8dee8] bg-white px-2 py-1 text-[10px] font-black " +
  "text-[#102372] transition hover:border-[#ff6600] hover:text-[#ff6600]"

const etiquetaDeZoom = computed(() =>
  zoom.value === "page-width" ? "Ancho" : `${zoom.value} %`,
)

const urlConZoom = computed(() => {
  if (!pdfPreviewUrl.value) return ""
  return `${pdfPreviewUrl.value}#zoom=${zoom.value}&view=FitH`
})

/*
 * Sin pantalla completa, el visor usa el alto de la ventana menos lo que
 * ocupan el encabezado, los filtros y la barra inferior del modal. Una
 * altura fija recortaba el documento y no se podía ver más.
 */
const altoDelVisor = computed(() => "max(420px, calc(100vh - 320px))")

const zoomA = (valor) => {
  zoom.value = valor
}

const pasoDeZoom = (direccion) => {
  const actual = zoom.value === "page-width" ? 100 : Number(zoom.value)
  const i = PASOS_ZOOM.findIndex((p) => p >= actual)
  const siguiente = direccion > 0 ? PASOS_ZOOM[i + 1] : PASOS_ZOOM[i - 1]
  if (siguiente) zoom.value = siguiente
}

const acercar = () => pasoDeZoom(1)
const alejar = () => pasoDeZoom(-1)

const abrirEnPestana = () => {
  if (pdfPreviewUrl.value) window.open(pdfPreviewUrl.value, "_blank", "noopener")
}

/*
 * La API de pantalla completa, con respaldo.
 *
 * Si el navegador la rechaza --pasa dentro de un iframe sin
 * `allowfullscreen`, y en algunos modos de privacidad-- queda la clase
 * `fixed inset-0`, que ocupa la ventana entera igual. Sin el respaldo, el
 * botón no haría nada y parecería roto.
 */
const alternarPantallaCompleta = async () => {
  const caja = visorPdf.value
  if (!caja) return

  try {
    if (!document.fullscreenElement) {
      aPantallaCompleta.value = true
      await caja.requestFullscreen?.()
    } else {
      await document.exitFullscreen?.()
      aPantallaCompleta.value = false
    }
  } catch {
    // El respaldo ya está aplicado por `aPantallaCompleta`.
  }
}

/* Esc: lo maneja el navegador cuando la API funcionó, y lo manejamos
 * nosotros cuando estamos en el respaldo. */
const alSalirDePantallaCompleta = () => {
  if (!document.fullscreenElement) aPantallaCompleta.value = false
}

const alPresionarTecla = (evento) => {
  if (evento.key === "Escape" && aPantallaCompleta.value && !document.fullscreenElement) {
    aPantallaCompleta.value = false
  }
}

onMounted(() => {
  document.addEventListener("fullscreenchange", alSalirDePantallaCompleta)
  window.addEventListener("keydown", alPresionarTecla)
})

onBeforeUnmount(() => {
  document.removeEventListener("fullscreenchange", alSalirDePantallaCompleta)
  window.removeEventListener("keydown", alPresionarTecla)
})

const previewRowsLabel = computed(() => {
  if (esKilometraje.value && dedicatedArtifacts.value) {
    const a = dedicatedArtifacts.value

    return isExcelPreview.value
      ? a.hojas
        ? `${a.hojas.length} ${a.hojas.length === 1 ? "hoja" : "hojas"} · ` +
          `${a.hojas.reduce((s, h) => s + h.filas.length, 0)} filas`
        : "Armando el Excel…"
      : `${a.paginas} ${a.paginas === 1 ? "página" : "páginas"}`
  }

  return `Mostrando ${previewReportRows.value.length} de ${reportRows.value.length} filas`
})

watch(
  // Por el PDF y no por el objeto: armar el Excel despues no recrea el visor.
  () => dedicatedArtifacts.value?.pdfBytes,
  async () => {
    const artefactos = dedicatedArtifacts.value
    if (pdfPreviewUrl.value) {
      const { revocarUrl } = await import("../../services/reports/dailyKmArtifacts.js")
      revocarUrl(pdfPreviewUrl.value)
      pdfPreviewUrl.value = ""
    }
    if (!artefactos) return

    const { urlDelPdf } = await import("../../services/reports/dailyKmArtifacts.js")
    pdfPreviewUrl.value = urlDelPdf(artefactos)
  },
  { immediate: true },
)

const fleetComparison = computed(() => {
  // El informe nuevo no compara contra el periodo anterior: para eso
  // haria falta otra consulta del mismo largo y no esta pedido.
  if (!esKilometraje.value) return null

  const informe = dedicatedPreview.value
  const comparacion = informe?.comparison

  if (!comparacion) return null

  const porcentaje = comparacion.changePercent
  const sinBase = porcentaje === null || porcentaje === undefined

  return {
    periodLabel: informe.previousPeriodLabel,
    previous: `${formatearNumero(comparacion.previousKm, 1)} km`,
    current: `${formatearNumero(comparacion.currentKm, 1)} km`,
    delta: `${comparacion.deltaKm >= 0 ? "+" : "−"}${formatearNumero(Math.abs(comparacion.deltaKm), 1)} km`,
    change: sinBase
      ? "sin base de comparación"
      : `${porcentaje >= 0 ? "+" : "−"}${formatearNumero(Math.abs(porcentaje), 1)} %`,
    // Verde y rojo solo cuando hay un dato que interpretar.
    changeClass: sinBase
      ? "text-slate-500"
      : porcentaje >= 0
        ? "text-emerald-600"
        : "text-[#ff6600]",
    assets: `${comparacion.currentMoved} vs ${comparacion.previousMoved}`,
  }
})

const fleetChartImages = computed(() => {
  // Los graficos se dibujan dentro del PDF con primitivas, no como
  // imagen: asi el informe programado que corre en Node sale igual.
  if (!esKilometraje.value) return []

  const informe = dedicatedPreview.value

  return [
    {
      id: "tendencia",
      title: "Kilómetros por día de la flota",
      image: informe.fleetTrendImage,
    },
    {
      id: "ranking",
      title: "Vehículos que más recorrieron",
      image: informe.rankingImage,
    },
  ].filter((grafico) => grafico.image)
})

/* Lo que pide una mirada: los mismos grupos que el PDF. */
const fleetAttention = computed(() => {
  if (!esKilometraje.value) return []

  const { attention } = dedicatedPreview.value.model

  return [
    {
      id: "anomalos",
      title: "Días muy por encima de lo habitual",
      rows: attention.anomalous,
      detail: "más de 3 veces el promedio del propio vehículo y más de 100 km",
    },
    {
      id: "ralenti",
      title: "Ralentí prolongado",
      rows: attention.prolongedIdle,
      detail: "motor encendido más de 2 h sin movimiento",
    },
    {
      id: "ignicion",
      title: "Ignición encendida sin recorrido",
      rows: attention.stuckIgnition,
      detail: "a revisar en el equipo, no en la operación",
    },
    {
      id: "quietos",
      title: "Reportaron sin moverse",
      rows: attention.parked,
      detail: "el equipo envió datos y el vehículo no salió",
    },
    {
      id: "silenciosos",
      title: "Sin un solo informe",
      rows: attention.silent,
      detail: "el equipo no envió nada en el período",
    },
  ].filter((grupo) => grupo.rows.length)
})

const previewMapImage = computed(() => {
  /*
   * Si el informe de recorrido no pudo dibujar su mapa, la pantalla
   * queda vacia igual que el PDF. Caer al mapa de viajes tapaba la falla:
   * en pantalla se veia un mapa lindo y en el PDF "Mapa no disponible",
   * y el informe parecia roto solo al exportarlo.
   */
  if (dedicatedPreview.value) return dedicatedPreview.value.mapImage || ""

  return tripMapImageDataUrl.value
})

const previewMapTitle = computed(() => {
  if (dedicatedPreview.value) return "Trazado del recorrido"

  return isStopsReportTemplate.value ? "Mapa de detenciones" : "Mapa de viajes"
})

const reportRenderModel = computed(() => {
  return buildAssetReportRenderModel({
    template: props.template,
    reportColumns: reportColumns.value,
    reportRows: reportRows.value,
    dateFrom: dateFrom.value,
    dateTo: dateTo.value,
    selectedGroupLabel: selectedGroupLabel.value,
    selectedAssetCount: selectedAssetCount.value,
    format: activePreviewMode.value,
    previewRows: previewReportRows.value,
    routeMapImageDataUrl: tripMapImageDataUrl.value,
    generatedAt: "Al exportar",
  })
})

const reportPreviewTitle = computed(() => {
  return reportRenderModel.value.previewTitle
})

const activePreviewHeaderTitle = computed(() => {
  return reportRenderModel.value.headerTitle
})

const reportPreviewRangeLabel = computed(() => {
  return reportRenderModel.value.rangeLabel
})

const excelPreviewAssetRows = computed(() => {
  return reportRenderModel.value.assets
})

/*
 * Las columnas de esta tabla venian escritas a mano y por eso Patente y
 * Conductor salian aunque ningun activo del reporte los tuviera en su
 * ficha. Ahora las decide el modelo, igual que en el PDF y en Excel.
 */
const excelPreviewAssetColumns = computed(() => {
  return reportRenderModel.value.assetColumns
})

const ASSET_PREVIEW_CELL_CLASSES = {
  name: "font-black text-[#102372]",
  patent: "bg-[#fff7ed] font-black text-[#ff6600]",
}

const getAssetCellClass = (column = {}) => {
  return ASSET_PREVIEW_CELL_CLASSES[column.key] || "font-semibold text-slate-700"
}

const reportPreviewDetails = computed(() => {
  return reportRenderModel.value.details
})

const excelPreviewDetails = computed(() => {
  return reportRenderModel.value.excelDetails
})

const hiddenPdfPreviewColumnsCount = computed(() => {
  return reportRenderModel.value.hiddenPdfColumnCount
})

const previewTableColumns = computed(() => {
  return reportRenderModel.value.columns.visible
})

const activePreviewSubtitle = computed(() => {
  return reportRenderModel.value.subtitle
})

const activePreviewTableLabel = computed(() => {
  return reportRenderModel.value.tableLabel
})

const getPreviewTableCellValue = (row = {}, column = {}, rowIndex = 0) => {
  return getReportRenderCellValue(row, column, rowIndex)
}

const activePreviewFooterLabel = computed(() => {
  return reportRenderModel.value.footerLabel
})

const reportDetailTitle = computed(() => {
  return reportRenderModel.value.detailTitle
})

const activePreviewExportLabel = computed(() => {
  /*
   * "Preparando descarga…" y no "Exportando...": en los informes que ya
   * tienen su archivo generado el boton baja al instante y este texto no
   * llega a verse. En los demas el motor arma el documento en el momento
   * --graficos incluidos-- y ahi pueden pasar segundos, en los que hay
   * que decir que esta pasando algo.
   */
  if (isExportingExcel.value || isExportingPdf.value) return "Preparando descarga…"
  if (isExecutingReport.value) return "Generando..."

  return isPdfPreview.value ? "Exportar PDF" : "Exportar Excel"
})

const canExportActivePreview = computed(() => {
  if (!hayArchivo.value || dateRangeError.value || isReportBusy.value) return false

  return isPdfPreview.value ? shouldAllowPdfExport.value : shouldAllowExcelExport.value
})

/*
 * Las cuatro tarjetas del informe de recorrido son las MISMAS que
 * imprime el PDF, calculadas una sola vez en `buildRouteDetailReport`.
 *
 * Antes la pantalla las recalculaba con el motor generico sobre las
 * filas de la bitacora, y salia otra cosa: "Viajes 201" donde el PDF
 * decia 7.132 puntos, y un "Km total" de treinta y un millones que era
 * la suma de odometros absolutos. Dos numeros distintos del mismo
 * recorrido en la misma pantalla.
 */
const dedicatedSummaryMetrics = computed(() => {
  const informe = dedicatedPreview.value

  if (esKilometraje.value) {
    const { totals } = informe.model

    return [
      {
        label: "Vehículos",
        value: `${formatearNumero(totals.assets)} · ${formatearNumero(totals.moved)} con recorrido`,
        colorKey: "navy",
      },
      {
        label: "Distancia total",
        value: `${formatearNumero(totals.totalKm, 1)} km`,
        colorKey: "orange",
      },
      {
        label: "Promedio por vehículo activo",
        value: `${formatearNumero(totals.averageMovedKm, 1)} km`,
        colorKey: "blue",
      },
      {
        label: "Sin movimiento",
        value: formatearNumero(totals.withoutMovement),
        colorKey: "teal",
      },
    ]
  }

  const metrics = informe?.metrics

  if (!metrics) return null

  return [
    {
      label: "Velocidad máxima",
      value: `${formatearNumero(Math.round(metrics.topSpeed))} km/h`,
      colorKey: "navy",
    },
    {
      label: "Distancia GPS",
      value: `${formatearNumero(metrics.distanceKm, 1)} km`,
      colorKey: "orange",
    },
    {
      label: "Vel. promedio en marcha",
      value: `${formatearNumero(metrics.averageMovingSpeed, 1)} km/h`,
      colorKey: "blue",
    },
    {
      label: "Puntos GPS",
      value: formatearNumero(metrics.points),
      colorKey: "teal",
    },
  ]
})

const previewSummaryCards = computed(() => {
  if (!shouldShowSummary.value || !hasReport.value) return []

  return withPreviewMetricClasses(dedicatedSummaryMetrics.value || reportRenderModel.value.metrics)
})

const excelPreviewSummaryCards = computed(() => {
  if (!shouldShowSummary.value || !hasReport.value) return []

  return withPreviewMetricClasses(
    dedicatedSummaryMetrics.value || reportRenderModel.value.metrics,
    {
      includeLabelClass: true,
    },
  )
})

const shouldResolvePreviewAddresses = computed(() => {
  const canResolveAddresses =
    templateBehaviorOptions.value[REPORT_BEHAVIOR_OPTION_IDS.resolveAddresses] === true
  const canResolveTripEndpoints =
    templateBehaviorOptions.value[REPORT_BEHAVIOR_OPTION_IDS.resolveTripEndpoints] === true

  return previewTableColumns.value.some((column) => {
    if (["address", "lastPosition", "direccion"].includes(column.key)) {
      return canResolveAddresses
    }

    if (["tripOrigin", "tripDestination"].includes(column.key)) {
      return canResolveTripEndpoints
    }

    return false
  })
})

const { rowsWithResolvedAddresses: previewReportRowsWithAddresses, reverseGeocodingAttribution } =
  useReverseGeocodedRows(previewReportRows, {
    limit: REPORT_ADDRESS_PREVIEW_RESOLVE_LIMIT,
    enabled: shouldResolvePreviewAddresses,
  })

const hiddenReportRowsCount = computed(() => {
  return Math.max(0, reportRows.value.length - previewReportRows.value.length)
})

const waitForPaint = async () => {
  await nextTick()

  await new Promise((resolve) => {
    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(resolve)
      })
      return
    }

    setTimeout(resolve, 0)
  })
}

const reportChartRows = computed(() => {
  if (!shouldShowCharts.value || !hasReport.value || reportRows.value.length === 0) {
    return []
  }

  const sampledRows = sampleReportRows(reportRows.value, REPORT_CHART_LIMIT)

  return buildReportChartRows(sampledRows)
})

const handleChartCountUpdate = (chartCount) => {
  if (!shouldShowCharts.value) {
    reportChartCount.value = 0
    return
  }

  const normalizedCount = Number(chartCount)

  reportChartCount.value = Number.isFinite(normalizedCount)
    ? Math.max(0, Math.trunc(normalizedCount))
    : 0
}

const getReportExportCharts = async ({ includeImages = true } = {}) => {
  if (
    !shouldShowCharts.value ||
    reportChartCount.value === 0 ||
    !reportChartsRef.value?.getExportCharts
  ) {
    return getEmptyExportCharts()
  }

  /*
   * Esta transformación completa ocurre únicamente cuando el usuario
   * presiona Excel o PDF.
   */
  const fullData = !includeImages
  const fullReportChartRows = fullData ? buildReportChartRows(reportRows.value) : undefined

  return reportChartsRef.value.getExportCharts({
    includeImages,
    fullData,
    rows: fullReportChartRows,
  })
}

const handleExecuteReport = async () => {
  if (!canExecuteReport.value || isExecutingReport.value) return

  isExecutingReport.value = true

  try {
    await waitForPaint()
    await Promise.resolve(executeReport())
    reportRevision.value += 1
    recordReportAudit({
      action: "report:generate",
      description: "Se genero la vista previa de un informe.",
    })
  } finally {
    isExecutingReport.value = false
  }
}

const handleExportExcel = async () => {
  if (
    !shouldAllowExcelExport.value ||
    !hayArchivo.value ||
    dateRangeError.value ||
    isExportingExcel.value ||
    isExportingPdf.value
  ) {
    return
  }

  isExportingExcel.value = true
  const empezo = Date.now()

  try {
    /*
     * Los informes que ya tienen su archivo generado no esperan NADA: ni
     * un repintado ni la recoleccion de graficos. Con la vista previa
     * abierta el archivo esta en memoria, y el clic solo tiene que
     * bajarlo.
     *
     * `waitForPaint` espera dos cuadros de animacion, y con la tabla de
     * la vista previa en pantalla --miles de filas-- un cuadro puede
     * tardar cientos de ms. `getReportExportCharts` no aplica: estas
     * plantillas no declaran el widget de graficos.
     */
    if (!esKilometraje.value) {
      await waitForPaint()
    }

    const charts = esKilometraje.value
      ? getEmptyExportCharts()
      : await getReportExportCharts({ includeImages: false })

    /*
     * `salio` es lo que informa la exportacion: `false` significa que NO
     * descargo nada. Sin esto el boton podia terminar sin archivo y sin
     * una sola palabra en pantalla -- el defecto del 05-10-2026.
     */
    const salio = await Promise.resolve(exportExcel(charts))

    if (!salio) {
      if (!errorDeDescarga.value) {
        errorDeDescarga.value =
          "No se pudo preparar el archivo Excel. Volvé a generar el informe."
      }
      return
    }

    recordReportAudit({
      action: "report:export:excel",
      description: "Se exporto un informe en formato Excel.",
    })
  } catch (error) {
    // Una excepcion tampoco puede quedar solo en la consola: el usuario
    // apreto un boton y tiene que ver que paso.
    console.error("[informe] exportacion Excel:", error)
    errorDeDescarga.value =
      `No se pudo descargar el Excel: ${error?.message || error}. ` +
      "Volvé a intentarlo; si sigue fallando, avisá a soporte."
  } finally {
    await sostenerElBoton(empezo)
    isExportingExcel.value = false
  }
}

const handleExportPdf = async () => {
  if (
    !shouldAllowPdfExport.value ||
    !hayArchivo.value ||
    dateRangeError.value ||
    isExportingExcel.value ||
    isExportingPdf.value
  ) {
    return
  }

  isExportingPdf.value = true
  const empezo = Date.now()

  try {
    /*
     * Los informes que ya tienen su archivo generado no esperan NADA: ni
     * un repintado ni la recoleccion de graficos. Con la vista previa
     * abierta el archivo esta en memoria, y el clic solo tiene que
     * bajarlo.
     *
     * `waitForPaint` espera dos cuadros de animacion, y con la tabla de
     * la vista previa en pantalla --miles de filas-- un cuadro puede
     * tardar cientos de ms. `getReportExportCharts` no aplica: estas
     * plantillas no declaran el widget de graficos.
     */
    if (!esKilometraje.value) {
      await waitForPaint()
    }

    const charts = esKilometraje.value
      ? getEmptyExportCharts()
      : await getReportExportCharts({ includeImages: true })

    /*
     * `salio` es lo que informa la exportacion: `false` significa que NO
     * descargo nada. Sin esto el boton podia terminar sin archivo y sin
     * una sola palabra en pantalla -- el defecto del 05-10-2026.
     */
    const salio = await Promise.resolve(exportPdf(charts))

    if (!salio) {
      if (!errorDeDescarga.value) {
        errorDeDescarga.value =
          "No se pudo preparar el archivo PDF. Volvé a generar el informe."
      }
      return
    }

    recordReportAudit({
      action: "report:export:pdf",
      description: "Se exporto un informe en formato PDF.",
    })
  } catch (error) {
    // Una excepcion tampoco puede quedar solo en la consola: el usuario
    // apreto un boton y tiene que ver que paso.
    console.error("[informe] exportacion PDF:", error)
    errorDeDescarga.value =
      `No se pudo descargar el PDF: ${error?.message || error}. ` +
      "Volvé a intentarlo; si sigue fallando, avisá a soporte."
  } finally {
    await sostenerElBoton(empezo)
    isExportingPdf.value = false
  }
}

/*
 * DOS CLICS SEGUIDOS BAJABAN DOS ARCHIVOS (15-12-2026). Un informe ya armado
 * se baja en milisegundos, asi que el boton se liberaba antes del segundo
 * clic. Queda en «Generando…» y deshabilitado al menos este rato.
 */
const MINIMO_OCUPADO_MS = 1500
const sostenerElBoton = (empezo) =>
  new Promise((listo) => setTimeout(listo, Math.max(0, MINIMO_OCUPADO_MS - (Date.now() - empezo))))

const handleExportActivePreview = async () => {
  if (!canExportActivePreview.value) return

  if (isPdfPreview.value) {
    await handleExportPdf()
    return
  }

  await handleExportExcel()
}

watch(
  () => props.modelValue,
  (isOpen) => {
    if (!isOpen) return

    resetExecution()

    /* El ultimo precio de la empresa, para precargar el campo. No se
     * espera: si tarda o falla, el informe igual se puede generar --sale
     * con litros y sin costo. */
    if (pidePrecioDelLitro.value) cargarCombustible()
    if (pideRangoDeTemperatura.value) cargarSondasSinRango()
    /* La lista de los que miden temperatura, para que el registro ofrezca
     * solo esos. Tampoco se espera: mientras no llegue, se ofrecen todos. */
    if (esRegistroDeTemperatura.value) cargarEquiposConSonda()

    reportRevision.value = 0
    reportChartCount.value = 0
    resetTripMapPreview()
    isExecutingReport.value = false
    isExportingExcel.value = false
    isExportingPdf.value = false
    activePreviewFormat.value =
      previewFormatOptions.value.find((option) => option.id === PREVIEW_FORMAT_IDS.pdf)?.id ||
      previewFormatOptions.value[0]?.id ||
      PREVIEW_FORMAT_IDS.pdf
  },
)

const closeModal = () => {
  emit("update:modelValue", false)
}
</script>
