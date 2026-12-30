<!--
  «PROGRAMAR» CON EL DISEÑO DE «EJECUTAR INFORME» (vista previa el
  04-12-2026, la pantalla desde el 10-12-2026): la MISMA columna de periodo y
  opciones y la MISMA tabla de vehiculos (`ejecutar/TablaDeVehiculos.vue`,
  y en el celular `ejecutar/ElegirVehiculosMovil.vue`).

  Lo de adentro es el formulario de siempre copiado tal cual --los mismos
  campos y el mismo `saveDraft`, que guarda lo mismo-- con otra forma.
  Sin elegir vehiculos entran todos los de la empresa.
-->
<template>
  <Teleport to="body">
    <div
      v-if="modelValue"
      class="fixed inset-0 z-[2160] flex items-stretch justify-center bg-slate-950/55 md:items-center md:p-4"
      v-cuadro="closeModal"
    >
      <section
        class="flex h-full w-full flex-col overflow-hidden bg-white shadow-[0_24px_80px_rgba(15,23,42,0.34)]"
        :class="esMovil ? '' : 'h-[min(780px,100%)] max-w-[1180px] rounded-xl'"
        data-prueba="dialogo-programar"
      >
        <header class="flex shrink-0 items-start justify-between gap-3 border-b border-[#e3e8f0] bg-white px-5 py-3 md:px-7 md:py-4">
          <div class="min-w-0">
            <p class="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">Programar informe</p>
            <h2 class="mt-0.5 truncate text-[17px] font-bold text-[#102372] md:text-[19px]">
              {{ schedule?.id ? "Editar programación" : (selectedTemplate?.name || "Nueva programación") }}
            </h2>
          </div>
          <button
            type="button"
            class="rounded-lg px-2 py-1 text-[20px] leading-none text-slate-400 transition hover:bg-[#f6f8fb] hover:text-[#ff6600]"
            aria-label="Cerrar"
            data-cerrar-cuadro @click="closeModal"
          >
            ×
          </button>
        </header>

        <!-- ── EN EL COMPUTADOR: periodo y opciones | vehiculos ──────── -->
        <div v-if="!esMovil" class="grid min-h-0 flex-1 grid-cols-[280px_minmax(0,1fr)]">
          <aside class="min-h-0 space-y-3 overflow-y-auto border-r border-[#e3e8f0] bg-[#f6f8fb] px-5 py-4" data-prueba="columna-periodo">
            <h3 class="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">Periodo</h3>
            <div class="grid gap-3">
              <!-- UNA VEZ (en segundo plano, 30-12-2026): fechas fijas en vez del rango. -->
              <div v-if="draft.frequency === 'once'" class="grid grid-cols-2 gap-2" data-prueba="una-vez-fechas">
                <label class="block min-w-0">
                  <span class="text-[10px] font-black uppercase text-slate-400">Desde</span>
                  <CampoFecha v-model="draft.fromDate" :max="hoyDeChile" class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372]" />
                </label>
                <label class="block min-w-0">
                  <span class="text-[10px] font-black uppercase text-slate-400">Hasta</span>
                  <CampoFecha v-model="draft.toDate" :max="hoyDeChile" class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372]" />
                </label>
                <p v-if="errorDeFechas" class="col-span-2 text-[11px] font-bold text-rose-700" role="alert">{{ errorDeFechas }}</p>
              </div>
              <label v-else class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">Rango</span>
                <select
                  v-model="draft.rangeType"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                >
                  <option
                    v-for="range in REPORT_SCHEDULE_RANGE_OPTIONS"
                    :key="range.id"
                    :value="range.id"
                  >
                    {{ range.label }}
                  </option>
                </select>
              </label>

              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">Formato</span>
                <select
                  v-model="draft.format"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                >
                  <option
                    v-for="format in REPORT_SCHEDULE_FORMAT_OPTIONS"
                    :key="format.id"
                    :value="format.id"
                  >
                    {{ format.label }}
                  </option>
                </select>
              </label>

              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">Grupo</span>
                <select
                  v-model="draft.groupId"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                >
                  <option value="">Todos los grupos</option>
                  <option v-for="group in gruposDelSelector" :key="group.id" :value="String(group.id)">
                    {{ group.name }}
                  </option>
                </select>
              </label>
            </div>

            <hr class="border-[#e3e8f0]" />
            <h3 class="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">Envío</h3>
            <div class="grid gap-3">
              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">Frecuencia</span>
                <select
                  v-model="draft.frequency"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                >
                  <option
                    v-for="frequency in FRECUENCIAS"
                    :key="frequency.id"
                    :value="frequency.id"
                  >
                    {{ frequency.label }}
                  </option>
                </select>
              </label>

              <label v-if="draft.frequency !== 'once'" class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">Hora</span>
                <CampoHora v-model="draft.time" />
              </label>

              <label v-if="draft.frequency === 'weekly'" class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">Dia</span>
                <select
                  v-model.number="draft.weekday"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                >
                  <option
                    v-for="weekday in REPORT_SCHEDULE_WEEKDAY_OPTIONS"
                    :key="weekday.id"
                    :value="weekday.id"
                  >
                    {{ weekday.label }}
                  </option>
                </select>
              </label>

              <label v-else-if="draft.frequency === 'monthly'" class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">Dia del mes</span>
                <CampoNumero
                  v-model.number="draft.monthDay"
                  :decimales="0"
                  min="1"
                  max="31"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                />
              </label>

              <div
                v-else
                class="rounded-lg bg-[#f6f8fb] px-3 py-2 ring-1 ring-inset ring-slate-200/70"
              >
                <p class="text-[10px] font-black uppercase text-slate-400">Ejecucion</p>
                <p class="mt-1 text-[12px] font-black text-[#102372]">{{ draft.frequency === "once" ? "Ahora, en segundo plano: queda en «Generados» en unos minutos" : "Todos los dias" }}</p>
              </div>
            </div>

            <template v-if="hayOpciones">
              <hr class="border-[#e3e8f0]" />
              <h3 class="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">Opciones del informe</h3>
              <div class="space-y-3" data-prueba="opciones-del-informe">
            <!--
              Los parametros del informe, solo si la plantilla los pide.
              Se guardan CON la programacion: sin ellos el generador usaria
              los limites de fabrica y mandaria un informe con otros
              umbrales que los que se pidieron.
            -->
            <div v-if="pideVelocidad" class="grid gap-3">
              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">
                  Límite km/h
                </span>
                <CampoNumero
                  v-model="draft.parametros.limite"
                  :decimales="0"
                  min="10"
                  max="200"
                  placeholder="por tipo de vehículo"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                />
                <span class="mt-1 block text-[9px] font-semibold text-slate-400">
                  Vacío usa los límites configurados por tipo de vehículo.
                </span>
              </label>

              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">
                  Duración mínima
                </span>
                <select
                  v-model.number="draft.parametros.duracion"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                >
                  <option v-for="d in DURACIONES" :key="d.valor" :value="d.valor">
                    {{ d.etiqueta }}
                  </option>
                </select>
                <span
                  v-if="draft.parametros.duracion === 0"
                  class="mt-1 block text-[9px] font-semibold text-[#b32e2e]"
                >
                  Sin mínimo pueden entrar lecturas aisladas del GPS.
                </span>
              </label>
            </div>

            <!--
              EL RANGO Y EL PISO DE LA EXCURSION viajan con la
              programacion. Al reves que el precio del litro --que cambia
              todas las semanas y se toma el ultimo-- estos son la
              decision de quien programo el informe: si el programado
              usara otros, diria otra cosa que el manual sobre el mismo
              periodo.
            -->
            <div v-if="pideRangoTemperatura" class="grid gap-3">
              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">
                  Rango mínimo (°C)
                </span>
                <CampoNumero
                  v-model.number="draft.parametros.minimo"
                  :decimales="1"
                  placeholder="sin rango"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                />
                <span class="mt-1 block text-[9px] font-semibold text-slate-400">
                  Sólo para las sondas sin rango propio en su ficha.
                </span>
              </label>

              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">
                  Rango máximo (°C)
                </span>
                <CampoNumero
                  v-model.number="draft.parametros.maximo"
                  :decimales="1"
                  placeholder="sin rango"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                />
              </label>

              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">
                  Excursión desde
                </span>
                <select
                  v-model.number="draft.parametros.piso"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                >
                  <option :value="0">Sin mínimo</option>
                  <option :value="5">5 minutos</option>
                  <option :value="10">10 minutos</option>
                  <option :value="15">15 minutos</option>
                  <option :value="30">30 minutos</option>
                  <option :value="60">60 minutos</option>
                </select>
              </label>
            </div>

            <!--
              EL PASO DEL REGISTRO, que tambien viaja con la
              programacion: es la grilla de la tabla del informe basico.
              Si el programado usara otro paso, el mismo periodo daria
              una tabla distinta que la del manual.
            -->
            <div v-if="pideIntervaloRegistro" class="grid gap-3">
              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">
                  Intervalo del registro
                </span>
                <select
                  v-model.number="draft.parametros.intervalo"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                >
                  <option :value="5">5 minutos</option>
                  <option :value="15">15 minutos</option>
                  <option :value="30">30 minutos</option>
                  <option :value="60">60 minutos</option>
                </select>
                <span class="mt-1 block text-[9px] font-semibold text-slate-400">
                  Una fila por intervalo y vehículo, con su mínima y su máxima.
                </span>
              </label>
            </div>

            <!--
              LAS REGLAS Y LOS VEHICULOS DEL INFORME DE EVENTOS. Viajan con
              la programacion: si el generador los eligiera solo, el
              programado diria otra cosa que el manual del mismo periodo.
            -->
            <div v-if="pideReglasDeEvento" class="space-y-2" data-prueba="programacion-reglas">
              <span class="text-[10px] font-black uppercase text-slate-400">
                Reglas del informe
              </span>
              <div class="max-h-40 overflow-auto rounded-lg border border-[#d8dee8] bg-white p-2">
                <label
                  v-for="r in opcionesDeEventos.reglas"
                  :key="r.id"
                  class="flex items-center gap-2 py-0.5 text-[11px] font-semibold text-[#102372]"
                >
                  <input
                    type="checkbox"
                    :checked="(draft.parametros.reglas || []).includes(r.id)"
                    @change="alternarEn('reglas', r.id)"
                  />
                  <span>{{ r.nombre }}</span>
                  <span class="text-slate-400">
                    {{ r.tipoRotulo }}{{ r.activa ? "" : " · inactiva" }}
                  </span>
                </label>
                <p
                  v-if="!opcionesDeEventos.reglas.length"
                  class="py-1 text-[11px] font-semibold text-slate-400"
                >
                  Esta empresa no tiene reglas.
                </p>
              </div>
              <span
                class="block text-[9px] font-semibold"
                :class="(draft.parametros.reglas || []).length ? 'text-slate-400' : 'text-[#b32e2e]'"
              >
                {{ (draft.parametros.reglas || []).length
                  ? `${(draft.parametros.reglas || []).length} elegidas. Las inactivas se calculan con la regla de hoy.`
                  : "Elegí al menos una regla para poder guardar." }}
              </span>
            </div>

            <!--
              LAS GEOCERCAS Y LOS VEHICULOS DEL INFORME DE VISITAS. Un GRUPO
              se guarda como grupo: una bodega que se agrega despues entra
              sola en la proxima corrida. Sin elegir nada, todas.
            -->
            <div v-if="pideGeocercasDeVisitas" class="space-y-2" data-prueba="programacion-geocercas">
              <span class="text-[10px] font-black uppercase text-slate-400">
                Geocercas del informe
              </span>
              <ElegirGeocercas
                :geocercas="opcionesDeVisitas.geocercas || []"
                :grupos="opcionesDeVisitas.grupos || []"
                :seleccion="draft.parametros.geocercas || []"
                :grupos-elegidos="draft.parametros.grupos || []"
                elegir-grupos
                @update:seleccion="(ids) => (draft.parametros.geocercas = ids)"
                @quitar-grupo="(id) => alternarEn('grupos', id)"
              />
              <span class="block text-[9px] font-semibold text-slate-400">
                Un grupo elegido se guarda como grupo: las geocercas que se le agreguen después entran solas. Sin elegir nada entran todas, también las que se dibujen después.
              </span>
            </div>

            <!-- LA PRESENTACION DEL PDF de viajes, que viaja con la programacion. -->
            <div v-if="pideVehiculosDeViajes" class="grid gap-3">
              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">
                  Presentación del PDF
                </span>
                <select
                  :value="draft.parametros.presentacion"
                  data-prueba="programacion-presentacion-viajes"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                  @change="elegirPresentacion($event.target.value)"
                >
                  <option value="resumen">
                    Resumen: una fila por vehículo y día{{ presentacionSugeridaDeRango(draft.rangeType) === "resumen" ? " (sugerida)" : "" }}
                  </option>
                  <option value="vehiculo">
                    Por vehículo: una fila por vehículo{{ presentacionSugeridaDeRango(draft.rangeType) === "vehiculo" ? " (sugerida)" : "" }}
                  </option>
                  <option value="detalle">Detalle: cada viaje y detención</option>
                </select>
                <span class="mt-1 block text-[9px] font-semibold text-slate-400">
                  Con más de 7 días se sugiere «Por vehículo». El Excel lleva cada día y cada vehículo.
                </span>
              </label>
            </div>

            <div v-if="pideUmbralRalenti" class="grid gap-3">
              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">
                  Ralentí desde
                </span>
                <select
                  v-model.number="draft.parametros.umbral"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                >
                  <option v-for="u in UMBRALES" :key="u.valor" :value="u.valor">
                    {{ u.etiqueta }}
                  </option>
                </select>
                <span class="mt-1 block text-[9px] font-semibold text-slate-400">
                  Desde cuántos minutos seguidos cuenta un rato quieto como ralentí.
                </span>
              </label>

              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">
                  O un valor propio (minutos)
                </span>
                <CampoNumero
                  v-model.number="umbralLibreMin"
                  :decimales="0"
                  min="0"
                  max="1440"
                  placeholder="usar la lista"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                />
                <span class="mt-1 block text-[9px] font-semibold text-slate-400">
                  Si lo completás, manda este y no el de la lista.
                </span>
              </label>
            </div>

              </div>
            </template>
            <hr class="border-[#e3e8f0]" />
            <!--
              EL CORREO. Hasta el 29-10-2026 aca habia un campo de texto
              «Destinatarios» que la API no guardaba en ninguna parte: se
              escribia una direccion y no le llegaba nada a nadie. Ahora son
              USUARIOS de la plataforma, y quien no puede ver todos los
              vehiculos del informe queda marcado antes de guardar.
            -->
            <div class="rounded-lg bg-[#f6f8fb] px-3 py-2.5 ring-1 ring-inset ring-slate-200/70">
              <CorreoDeObjeto
                v-if="draft.frequency !== 'once'"
                ref="correoDeLaProgramacion"
                objeto="programacion"
                :objeto-id="schedule?.id || ''"
                :empresa-id="companyId"
                :equipos="pideVehiculos || pideVehiculosDeEventos || pideVehiculosDeVisitas
                  || pideListaDeVehiculos
                  ? draft.parametros?.vehiculos || [] : []"
              />
            </div>

            <label
              class="flex items-center gap-2 rounded-lg bg-[#f6f8fb] px-3 py-2 ring-1 ring-inset ring-slate-200/70"
            >
              <input v-model="draft.active" type="checkbox" class="h-4 w-4 accent-[#ff6600]" />
              <span class="text-[11px] font-black text-[#102372]">Programacion activa</span>
            </label>
          </aside>

          <div class="flex min-h-0 flex-col gap-3 overflow-y-auto px-5 py-4">
            <div class="grid gap-3 md:grid-cols-2">
              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">Nombre</span>
                <input
                  v-model="draft.name"
                  type="text"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                />
              </label>

              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">Informe</span>
                <select
                  v-model="draft.templateId"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                  @change="syncTemplateName"
                >
                  <option value="" disabled>Selecciona informe</option>
                  <option v-for="item in templates" :key="item.id" :value="String(item.id)">
                    {{ item.name }}
                  </option>
                </select>
              </label>
            </div>

            <div class="rounded-lg bg-[#f6f8fb] p-2 ring-1 ring-inset ring-slate-200/70">
              <div class="mb-2 flex items-center justify-between gap-2">
                <span class="text-[10px] font-black uppercase tracking-[0.12em] text-slate-400">
                  Plantillas rapidas
                </span>

                <span class="text-[9px] font-black uppercase text-slate-400">
                  {{ REPORT_SCHEDULE_QUICK_PRESETS.length }}
                </span>
              </div>

              <div class="grid gap-2 md:grid-cols-2">
                <button
                  v-for="preset in REPORT_SCHEDULE_QUICK_PRESETS"
                  :key="preset.id"
                  type="button"
                  class="rounded-lg px-3 py-2 text-left transition"
                  :class="
                    activeQuickPresetId === preset.id
                      ? 'bg-[#102372] text-white shadow-sm'
                      : 'bg-white text-[#102372] ring-1 ring-inset ring-slate-200/80 hover:ring-[#ff6600]/50'
                  "
                  :disabled="!templates.length"
                  @click="applyQuickPreset(preset)"
                >
                  <span class="block text-[10px] font-black uppercase tracking-[0.04em]">
                    {{ preset.label }}
                  </span>

                  <span
                    class="mt-1 block truncate text-[9px] font-bold"
                    :class="activeQuickPresetId === preset.id ? 'text-white/65' : 'text-slate-400'"
                  >
                    {{ preset.detail }}
                  </span>
                </button>
              </div>
            </div>

            <TablaDeVehiculos
              v-if="pideAlgunaListaDeVehiculos"
              class="min-h-[260px]"
              :filas="filasDeVehiculos"
              :seleccion="seleccionDeVehiculos"
              :busqueda="busquedaDeVehiculos"
              :grupo="grupoDeVehiculos"
              :grupos="gruposDeLaTabla"
              @update:grupo="grupoDeVehiculos = $event"
              @update:seleccion="elegirVehiculos"
              @update:busqueda="busquedaDeVehiculos = $event"
              @visibles="idsVisibles = $event"
            />
            <p v-if="pideAlgunaListaDeVehiculos" class="text-[12px] text-slate-600" data-prueba="pie-seleccion">
              {{ textoDelPie }}
              <button
                v-if="seleccionDeVehiculos.length"
                type="button"
                class="ml-2 font-semibold text-[#ff6600] hover:underline"
                @click="elegirVehiculos([])"
              >Limpiar</button>
            </p>
          </div>
        </div>

        <!-- ── EN EL CELULAR: una pantalla que se desplaza ──────────────── -->
        <div v-else class="min-h-0 flex-1 space-y-4 overflow-y-auto bg-[#f6f8fb] px-4 py-4" data-prueba="pantalla-movil">
            <div class="grid gap-3 md:grid-cols-2">
              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">Nombre</span>
                <input
                  v-model="draft.name"
                  type="text"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                />
              </label>

              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">Informe</span>
                <select
                  v-model="draft.templateId"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                  @change="syncTemplateName"
                >
                  <option value="" disabled>Selecciona informe</option>
                  <option v-for="item in templates" :key="item.id" :value="String(item.id)">
                    {{ item.name }}
                  </option>
                </select>
              </label>
            </div>

            <div class="grid gap-3">
              <!-- UNA VEZ (en segundo plano, 30-12-2026): fechas fijas en vez del rango. -->
              <div v-if="draft.frequency === 'once'" class="grid grid-cols-2 gap-2" data-prueba="una-vez-fechas">
                <label class="block min-w-0">
                  <span class="text-[10px] font-black uppercase text-slate-400">Desde</span>
                  <CampoFecha v-model="draft.fromDate" :max="hoyDeChile" class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372]" />
                </label>
                <label class="block min-w-0">
                  <span class="text-[10px] font-black uppercase text-slate-400">Hasta</span>
                  <CampoFecha v-model="draft.toDate" :max="hoyDeChile" class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372]" />
                </label>
                <p v-if="errorDeFechas" class="col-span-2 text-[11px] font-bold text-rose-700" role="alert">{{ errorDeFechas }}</p>
              </div>
              <label v-else class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">Rango</span>
                <select
                  v-model="draft.rangeType"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                >
                  <option
                    v-for="range in REPORT_SCHEDULE_RANGE_OPTIONS"
                    :key="range.id"
                    :value="range.id"
                  >
                    {{ range.label }}
                  </option>
                </select>
              </label>

              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">Formato</span>
                <select
                  v-model="draft.format"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                >
                  <option
                    v-for="format in REPORT_SCHEDULE_FORMAT_OPTIONS"
                    :key="format.id"
                    :value="format.id"
                  >
                    {{ format.label }}
                  </option>
                </select>
              </label>

              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">Grupo</span>
                <select
                  v-model="draft.groupId"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                >
                  <option value="">Todos los grupos</option>
                  <option v-for="group in gruposDelSelector" :key="group.id" :value="String(group.id)">
                    {{ group.name }}
                  </option>
                </select>
              </label>
            </div>

          <div v-if="pideAlgunaListaDeVehiculos">
            <span class="text-[10px] font-black uppercase text-slate-400">Vehículos</span>
            <button
              type="button"
              class="mt-1 flex w-full items-center justify-between gap-3 rounded-xl border border-[#d8dee8] bg-white px-4 py-3 text-left"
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
              <span class="text-[12px] text-slate-500">{{ masFiltros ? "▴" : "▾" }}</span>
            </button>
            <div v-show="masFiltros" class="space-y-3 border-t border-[#e3e8f0] px-4 py-3" data-prueba="opciones-del-informe">
            <!--
              Los parametros del informe, solo si la plantilla los pide.
              Se guardan CON la programacion: sin ellos el generador usaria
              los limites de fabrica y mandaria un informe con otros
              umbrales que los que se pidieron.
            -->
            <div v-if="pideVelocidad" class="grid gap-3">
              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">
                  Límite km/h
                </span>
                <CampoNumero
                  v-model="draft.parametros.limite"
                  :decimales="0"
                  min="10"
                  max="200"
                  placeholder="por tipo de vehículo"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                />
                <span class="mt-1 block text-[9px] font-semibold text-slate-400">
                  Vacío usa los límites configurados por tipo de vehículo.
                </span>
              </label>

              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">
                  Duración mínima
                </span>
                <select
                  v-model.number="draft.parametros.duracion"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                >
                  <option v-for="d in DURACIONES" :key="d.valor" :value="d.valor">
                    {{ d.etiqueta }}
                  </option>
                </select>
                <span
                  v-if="draft.parametros.duracion === 0"
                  class="mt-1 block text-[9px] font-semibold text-[#b32e2e]"
                >
                  Sin mínimo pueden entrar lecturas aisladas del GPS.
                </span>
              </label>
            </div>

            <!--
              EL RANGO Y EL PISO DE LA EXCURSION viajan con la
              programacion. Al reves que el precio del litro --que cambia
              todas las semanas y se toma el ultimo-- estos son la
              decision de quien programo el informe: si el programado
              usara otros, diria otra cosa que el manual sobre el mismo
              periodo.
            -->
            <div v-if="pideRangoTemperatura" class="grid gap-3">
              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">
                  Rango mínimo (°C)
                </span>
                <CampoNumero
                  v-model.number="draft.parametros.minimo"
                  :decimales="1"
                  placeholder="sin rango"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                />
                <span class="mt-1 block text-[9px] font-semibold text-slate-400">
                  Sólo para las sondas sin rango propio en su ficha.
                </span>
              </label>

              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">
                  Rango máximo (°C)
                </span>
                <CampoNumero
                  v-model.number="draft.parametros.maximo"
                  :decimales="1"
                  placeholder="sin rango"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                />
              </label>

              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">
                  Excursión desde
                </span>
                <select
                  v-model.number="draft.parametros.piso"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                >
                  <option :value="0">Sin mínimo</option>
                  <option :value="5">5 minutos</option>
                  <option :value="10">10 minutos</option>
                  <option :value="15">15 minutos</option>
                  <option :value="30">30 minutos</option>
                  <option :value="60">60 minutos</option>
                </select>
              </label>
            </div>

            <!--
              EL PASO DEL REGISTRO, que tambien viaja con la
              programacion: es la grilla de la tabla del informe basico.
              Si el programado usara otro paso, el mismo periodo daria
              una tabla distinta que la del manual.
            -->
            <div v-if="pideIntervaloRegistro" class="grid gap-3">
              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">
                  Intervalo del registro
                </span>
                <select
                  v-model.number="draft.parametros.intervalo"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                >
                  <option :value="5">5 minutos</option>
                  <option :value="15">15 minutos</option>
                  <option :value="30">30 minutos</option>
                  <option :value="60">60 minutos</option>
                </select>
                <span class="mt-1 block text-[9px] font-semibold text-slate-400">
                  Una fila por intervalo y vehículo, con su mínima y su máxima.
                </span>
              </label>
            </div>

            <!--
              LAS REGLAS Y LOS VEHICULOS DEL INFORME DE EVENTOS. Viajan con
              la programacion: si el generador los eligiera solo, el
              programado diria otra cosa que el manual del mismo periodo.
            -->
            <div v-if="pideReglasDeEvento" class="space-y-2" data-prueba="programacion-reglas">
              <span class="text-[10px] font-black uppercase text-slate-400">
                Reglas del informe
              </span>
              <div class="max-h-40 overflow-auto rounded-lg border border-[#d8dee8] bg-white p-2">
                <label
                  v-for="r in opcionesDeEventos.reglas"
                  :key="r.id"
                  class="flex items-center gap-2 py-0.5 text-[11px] font-semibold text-[#102372]"
                >
                  <input
                    type="checkbox"
                    :checked="(draft.parametros.reglas || []).includes(r.id)"
                    @change="alternarEn('reglas', r.id)"
                  />
                  <span>{{ r.nombre }}</span>
                  <span class="text-slate-400">
                    {{ r.tipoRotulo }}{{ r.activa ? "" : " · inactiva" }}
                  </span>
                </label>
                <p
                  v-if="!opcionesDeEventos.reglas.length"
                  class="py-1 text-[11px] font-semibold text-slate-400"
                >
                  Esta empresa no tiene reglas.
                </p>
              </div>
              <span
                class="block text-[9px] font-semibold"
                :class="(draft.parametros.reglas || []).length ? 'text-slate-400' : 'text-[#b32e2e]'"
              >
                {{ (draft.parametros.reglas || []).length
                  ? `${(draft.parametros.reglas || []).length} elegidas. Las inactivas se calculan con la regla de hoy.`
                  : "Elegí al menos una regla para poder guardar." }}
              </span>
            </div>

            <!--
              LAS GEOCERCAS Y LOS VEHICULOS DEL INFORME DE VISITAS. Un GRUPO
              se guarda como grupo: una bodega que se agrega despues entra
              sola en la proxima corrida. Sin elegir nada, todas.
            -->
            <div v-if="pideGeocercasDeVisitas" class="space-y-2" data-prueba="programacion-geocercas">
              <span class="text-[10px] font-black uppercase text-slate-400">
                Geocercas del informe
              </span>
              <ElegirGeocercas
                :geocercas="opcionesDeVisitas.geocercas || []"
                :grupos="opcionesDeVisitas.grupos || []"
                :seleccion="draft.parametros.geocercas || []"
                :grupos-elegidos="draft.parametros.grupos || []"
                elegir-grupos
                @update:seleccion="(ids) => (draft.parametros.geocercas = ids)"
                @quitar-grupo="(id) => alternarEn('grupos', id)"
              />
              <span class="block text-[9px] font-semibold text-slate-400">
                Un grupo elegido se guarda como grupo: las geocercas que se le agreguen después entran solas. Sin elegir nada entran todas, también las que se dibujen después.
              </span>
            </div>

            <!-- LA PRESENTACION DEL PDF de viajes, que viaja con la programacion. -->
            <div v-if="pideVehiculosDeViajes" class="grid gap-3">
              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">
                  Presentación del PDF
                </span>
                <select
                  :value="draft.parametros.presentacion"
                  data-prueba="programacion-presentacion-viajes"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                  @change="elegirPresentacion($event.target.value)"
                >
                  <option value="resumen">
                    Resumen: una fila por vehículo y día{{ presentacionSugeridaDeRango(draft.rangeType) === "resumen" ? " (sugerida)" : "" }}
                  </option>
                  <option value="vehiculo">
                    Por vehículo: una fila por vehículo{{ presentacionSugeridaDeRango(draft.rangeType) === "vehiculo" ? " (sugerida)" : "" }}
                  </option>
                  <option value="detalle">Detalle: cada viaje y detención</option>
                </select>
                <span class="mt-1 block text-[9px] font-semibold text-slate-400">
                  Con más de 7 días se sugiere «Por vehículo». El Excel lleva cada día y cada vehículo.
                </span>
              </label>
            </div>

            <div v-if="pideUmbralRalenti" class="grid gap-3">
              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">
                  Ralentí desde
                </span>
                <select
                  v-model.number="draft.parametros.umbral"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                >
                  <option v-for="u in UMBRALES" :key="u.valor" :value="u.valor">
                    {{ u.etiqueta }}
                  </option>
                </select>
                <span class="mt-1 block text-[9px] font-semibold text-slate-400">
                  Desde cuántos minutos seguidos cuenta un rato quieto como ralentí.
                </span>
              </label>

              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">
                  O un valor propio (minutos)
                </span>
                <CampoNumero
                  v-model.number="umbralLibreMin"
                  :decimales="0"
                  min="0"
                  max="1440"
                  placeholder="usar la lista"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                />
                <span class="mt-1 block text-[9px] font-semibold text-slate-400">
                  Si lo completás, manda este y no el de la lista.
                </span>
              </label>
            </div>

            </div>
          </div>
            <div class="grid gap-3">
              <label class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">Frecuencia</span>
                <select
                  v-model="draft.frequency"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                >
                  <option
                    v-for="frequency in FRECUENCIAS"
                    :key="frequency.id"
                    :value="frequency.id"
                  >
                    {{ frequency.label }}
                  </option>
                </select>
              </label>

              <label v-if="draft.frequency !== 'once'" class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">Hora</span>
                <CampoHora v-model="draft.time" />
              </label>

              <label v-if="draft.frequency === 'weekly'" class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">Dia</span>
                <select
                  v-model.number="draft.weekday"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                >
                  <option
                    v-for="weekday in REPORT_SCHEDULE_WEEKDAY_OPTIONS"
                    :key="weekday.id"
                    :value="weekday.id"
                  >
                    {{ weekday.label }}
                  </option>
                </select>
              </label>

              <label v-else-if="draft.frequency === 'monthly'" class="block">
                <span class="text-[10px] font-black uppercase text-slate-400">Dia del mes</span>
                <CampoNumero
                  v-model.number="draft.monthDay"
                  :decimales="0"
                  min="1"
                  max="31"
                  class="mt-1 h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                />
              </label>

              <div
                v-else
                class="rounded-lg bg-[#f6f8fb] px-3 py-2 ring-1 ring-inset ring-slate-200/70"
              >
                <p class="text-[10px] font-black uppercase text-slate-400">Ejecucion</p>
                <p class="mt-1 text-[12px] font-black text-[#102372]">{{ draft.frequency === "once" ? "Ahora, en segundo plano: queda en «Generados» en unos minutos" : "Todos los dias" }}</p>
              </div>
            </div>

            <!--
              EL CORREO. Hasta el 29-10-2026 aca habia un campo de texto
              «Destinatarios» que la API no guardaba en ninguna parte: se
              escribia una direccion y no le llegaba nada a nadie. Ahora son
              USUARIOS de la plataforma, y quien no puede ver todos los
              vehiculos del informe queda marcado antes de guardar.
            -->
            <div class="rounded-lg bg-[#f6f8fb] px-3 py-2.5 ring-1 ring-inset ring-slate-200/70">
              <CorreoDeObjeto
                v-if="draft.frequency !== 'once'"
                ref="correoDeLaProgramacion"
                objeto="programacion"
                :objeto-id="schedule?.id || ''"
                :empresa-id="companyId"
                :equipos="pideVehiculos || pideVehiculosDeEventos || pideVehiculosDeVisitas
                  || pideListaDeVehiculos
                  ? draft.parametros?.vehiculos || [] : []"
              />
            </div>

            <label
              class="flex items-center gap-2 rounded-lg bg-[#f6f8fb] px-3 py-2 ring-1 ring-inset ring-slate-200/70"
            >
              <input v-model="draft.active" type="checkbox" class="h-4 w-4 accent-[#ff6600]" />
              <span class="text-[11px] font-black text-[#102372]">Programacion activa</span>
            </label>
        </div>

        <ElegirVehiculosMovil
          v-if="esMovil && eligiendo"
          :filas="filasDeVehiculos"
          :seleccion="seleccionDeVehiculos"
          :busqueda="busquedaDeVehiculos"
          :grupo="grupoDeVehiculos"
          :grupos="gruposDeLaTabla"
          @update:grupo="grupoDeVehiculos = $event"
          @update:seleccion="elegirVehiculos"
          @update:busqueda="busquedaDeVehiculos = $event"
          @visibles="idsVisibles = $event"
          @cerrar="eligiendo = false"
        />

        <footer
          class="flex shrink-0 items-center justify-between gap-2 border-t border-[#e3e8f0] bg-white px-5 py-3 md:px-7"
        >
          <button
            v-if="schedule?.id"
            type="button"
            class="h-9 rounded-lg border border-red-200 bg-white px-4 text-[10px] font-black uppercase tracking-[0.08em] text-red-600 transition hover:bg-red-50"
            @click="emit('delete', schedule.id)"
          >
            Eliminar
          </button>

          <span v-else></span>

          <div class="flex items-center gap-2">
            <button
              type="button"
              class="h-10 rounded-lg border border-[#d8dee8] bg-white px-5 text-[13px] font-semibold text-[#102372] transition hover:border-[#102372]"
              data-cerrar-cuadro @click="closeModal"
            >
              Cancelar
            </button>

            <button
              type="button"
              class="h-10 rounded-lg bg-[#ff6600] px-6 text-[13px] font-bold text-white transition hover:bg-[#e65c00] disabled:cursor-not-allowed disabled:bg-slate-300"
              data-prueba="guardar-programacion"
              :disabled="!canSave"
              @click="saveDraft"
            >
              {{ draft.frequency === "once" ? "Generar en segundo plano" : "Guardar" }}
            </button>
          </div>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import ElegirGeocercas from "./ejecutar/ElegirGeocercas.vue"
import CampoHora from "../ui/CampoHora.vue"
import CampoFecha from "../ui/CampoFecha.vue"
import { diaDeChile } from "../../utils/diaDeChile.js"
import { formatearDia } from "../../utils/formatoHora.js"
import { useGruposDelInforme } from "../../composables/reports/useGruposDelInforme.js"
import CampoNumero from "../ui/CampoNumero.vue"
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"
import ElegirVehiculosMovil from "./ejecutar/ElegirVehiculosMovil.vue"
import TablaDeVehiculos from "./ejecutar/TablaDeVehiculos.vue"
import { vehiculoEnUnaLinea } from "../../utils/activos/nombreDeVehiculo.js"
import { formatearFechaHoraCorta } from "../../utils/formatoHora.js"
import { lugarVisible } from "../../utils/activos/lugarDeVehiculo.js"
import { useReverseGeocodedRows } from "../../composables/location/useReverseGeocodedRows.js"
import { nombreCorto, tarjetaDeVehiculos, textoDeSeleccion } from "../../utils/reports/ejecutar/seleccionDeVehiculos.js"
import CorreoDeObjeto from "../correo/CorreoDeObjeto.vue"
import { DURACIONES } from "../../services/reports/speedingService.js"
import { UMBRALES, UMBRAL_MAX_S } from "../../services/reports/engineHoursService.js"
import {
  presentacionSugeridaDeRango,
  presentacionValida,
} from "../../utils/reports/tripsStops/tripsStopsModel.js"

import {
  REPORT_SCHEDULE_FORMAT_OPTIONS,
  REPORT_SCHEDULE_FREQUENCIES,
  REPORT_SCHEDULE_QUICK_PRESETS,
  REPORT_SCHEDULE_RANGE_OPTIONS,
  REPORT_SCHEDULE_WEEKDAY_OPTIONS,
} from "../../utils/reports/schedules/reportScheduleUtils.js"

const props = defineProps({
  // Lo que viene precargado desde «Ejecutar» (30-12-2026): «Una vez» con sus fechas.
  inicial: { type: Object, default: null },
  modelValue: {
    type: Boolean,
    default: false,
  },
  schedule: {
    type: Object,
    default: null,
  },
  template: {
    type: Object,
    default: null,
  },
  templates: {
    type: Array,
    default: () => [],
  },
  groups: {
    type: Array,
    default: () => [],
  },
  companyId: {
    type: [String, Number],
    default: "",
  },
  /** Los activos de la empresa: el grupo, el ultimo reporte y el lugar de cada fila. */
  assets: {
    type: Array,
    default: () => [],
  },
})

const emit = defineEmits(["update:modelValue", "save", "delete"])

const draft = ref(createDraft())
/*
 * LA PRESENTACION DE VIAJES SIGUE AL RANGO hasta que la persona la elige:
 * «Ultimos 30 dias» y «Mes actual» sugieren «Por vehiculo». Una
 * programacion que ya la tenia guardada cuenta como elegida. Va aca arriba
 * y no al lado del selector: `hydrateDraft` la escribe, y si corre en el
 * setup antes de la declaracion revienta por TDZ.
 */
const presentacionElegida = ref(false)
const correoDeLaProgramacion = ref(null)

const selectedTemplate = computed(() => {
  return (
    props.templates.find((template) => String(template.id) === String(draft.value.templateId)) ||
    props.template ||
    null
  )
})

// «UNA VEZ, AHORA (EN SEGUNDO PLANO)» (30-12-2026): un informe largo lo arma
// el generador de los programados y queda en «Generados».
const FRECUENCIAS = [...REPORT_SCHEDULE_FREQUENCIES, { id: "once", label: "Una vez, ahora (en segundo plano)" }]
const hoyDeChile = diaDeChile()
const errorDeFechas = computed(() => {
  if (draft.value.frequency !== "once") return ""
  const { fromDate: d, toDate: h } = draft.value
  if (!d || !h) return "Elegí Desde y Hasta."
  if (d > h) return "«Desde» va antes que «Hasta»."
  if (h > hoyDeChile) return "El periodo no puede terminar después de hoy."
  if ((Date.parse(h) - Date.parse(d)) / 86400000 + 1 > 400) return "El periodo puede tener hasta 400 días."
  return ""
})

const canSave = computed(() => {
  if (draft.value.frequency === "once" && errorDeFechas.value) return false
  if (draft.value.frequency !== "once" && correoDeLaProgramacion.value?.motivo) return false
  // Un informe de eventos sin reglas no es «todas»: no es nada.
  if (pideReglasDeEvento.value && !(draft.value.parametros?.reglas || []).length) return false
  return Boolean(String(draft.value.name || "").trim() && draft.value.templateId)
})

const activeQuickPresetId = computed(() => {
  const activePreset = REPORT_SCHEDULE_QUICK_PRESETS.find((preset) => {
    return Object.entries(preset.values || {}).every(([key, value]) => {
      return String(draft.value[key]) === String(value)
    })
  })

  return activePreset?.id || ""
})

watch(
  () => props.modelValue,
  (isOpen) => {
    if (!isOpen) return

    hydrateDraft()
  },
  {
    immediate: true,
  },
)

watch(
  () => [props.schedule?.id, props.template?.id, props.companyId],
  () => {
    if (!props.modelValue) return

    hydrateDraft()
  },
)

function createDraft() {
  return {
    id: null,
    name: "",
    templateId: "",
    templateName: "",
    companyId: "",
    groupId: "",
    frequency: "daily",
    time: "08:00",
    weekday: 1,
    monthDay: 1,
rangeType: "previous-day",
    // «Una vez» (en segundo plano): el mes pasado completo, como punto de partida.
    fromDate: diaDeChile(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1, 12)),
    toDate: diaDeChile(new Date(new Date().getFullYear(), new Date().getMonth(), 0, 12)),
    format: "pdf",
    active: true,
    /*
     * Los que elige el cliente para el informe de excesos. Se guardan con
     * la programacion porque sin ellos el generador usaria los de fabrica
     * y mandaria un informe con otros umbrales que los pedidos.
     */
    parametros: { limite: null, duracion: 30, umbral: 0,
                  minimo: null, maximo: null, piso: 15, intervalo: 60,
                  presentacion: "resumen",
                  vehiculos: [], reglas: [], geocercas: [], grupos: [] },
  }
}

function hydrateDraft() {
  const source = props.schedule || {}
  const template = props.template || props.templates[0] || null
  const templateId = source.templateId || template?.id || ""
  const templateName = source.templateName || template?.name || ""

  draft.value = {
    ...createDraft(),
    ...source,
    templateId: String(templateId),
    templateName,
    companyId: String(source.companyId || props.companyId || ""),
    name: source.name || `Programacion ${templateName || "informe"}`,
    // Siempre presente: `v-model` sobre undefined no escribe nada y el
    // formulario quedaria mudo al editar una programacion vieja.
    parametros: {
      limite: null, duracion: 30, umbral: 0, minimo: null, maximo: null, piso: 15,
      intervalo: 60, presentacion: presentacionSugeridaDeRango(source.rangeType || "previous-day"),
      vehiculos: [], reglas: [], geocercas: [], grupos: [],
      ...(source.parametros || {}),
    },
  }
  presentacionElegida.value = Boolean(source.parametros?.presentacion)
  if (!props.schedule && props.inicial) {
    draft.value = {
      ...draft.value,
      ...props.inicial,
      parametros: { ...draft.value.parametros, ...(props.inicial.parametros || {}) },
      name: props.inicial.frequency === "once" ? `${templateName || "Informe"} (${formatearDia(props.inicial.fromDate)} a ${formatearDia(props.inicial.toDate)})` : draft.value.name,
    }
  }

}

/*
 * Las plantillas declaran QUE parametros piden, y el formulario muestra
 * los que correspondan. Antes `pideParametros` encendia el bloque entero
 * de velocidad: con un tercer informe que pide otra cosa, eso le habria
 * mostrado "Límite km/h" a un informe de horas de motor.
 */
const pideParametro = (nombre) =>
  computed(() => Boolean(selectedTemplate.value?.parametros?.includes(nombre)))

const pideVelocidad = pideParametro("limiteVelocidad")
const pideUmbralRalenti = pideParametro("umbralRalenti")
const pideRangoTemperatura = pideParametro("rangoTemperatura")
const pideIntervaloRegistro = pideParametro("intervaloRegistro")
const pideVehiculos = pideParametro("vehiculos")
const pideReglasDeEvento = pideParametro("reglasDeEvento")
const pideVehiculosDeEventos = pideParametro("vehiculosDeEventos")
const pideGeocercasDeVisitas = pideParametro("geocercasDeVisitas")
const pideVehiculosDeVisitas = pideParametro("vehiculosDeVisitas")
const pideVehiculosDeViajes = pideParametro("vehiculosDeViajes")
// Kilometraje, excesos, horas de motor, consumo y temperatura (01-12-2026):
// la misma lista que viajes, los vehiculos que la persona ve.
const pideVehiculosDelInforme = pideParametro("vehiculosDelInforme")
const pideListaDeVehiculos = computed(() => pideVehiculosDeViajes.value || pideVehiculosDelInforme.value)

const elegirPresentacion = (valor) => {
  presentacionElegida.value = true
  draft.value.parametros.presentacion = presentacionValida(valor)
}
watch(() => draft.value?.rangeType, (rango) => {
  if (!presentacionElegida.value && draft.value?.parametros) {
    draft.value.parametros.presentacion = presentacionSugeridaDeRango(rango)
  }
})

/*
 * LAS OPCIONES DEL INFORME DE EVENTOS: las reglas de la empresa, activas
 * o no, y sus vehiculos. Las da el servidor, que es quien sabe cuales ve
 * esta persona.
 */
const opcionesDeEventos = ref({ reglas: [], vehiculos: [] })

const cargarOpcionesDeEventos = async () => {
  if (opcionesDeEventos.value.reglas.length) return
  try {
    const { traerOpcionesDeEventos } = await import(
      "../../services/reports/ruleEventsService.js"
    )
    opcionesDeEventos.value = await traerOpcionesDeEventos({ empresa: props.companyId })
  } catch {
    opcionesDeEventos.value = { reglas: [], vehiculos: [] }
  }
}

watch(pideReglasDeEvento, (pide) => {
  if (pide) cargarOpcionesDeEventos()
}, { immediate: true })

/* LAS OPCIONES DEL INFORME DE VISITAS: geocercas, grupos y vehiculos. */
const opcionesDeVisitas = ref({ geocercas: [], grupos: [], vehiculos: [] })

const cargarOpcionesDeVisitas = async () => {
  if (opcionesDeVisitas.value.geocercas.length) return
  try {
    const { traerOpcionesDeVisitas } = await import(
      "../../services/reports/geofenceVisitsService.js"
    )
    opcionesDeVisitas.value = await traerOpcionesDeVisitas({ empresa: props.companyId })
  } catch {
    opcionesDeVisitas.value = { geocercas: [], grupos: [], vehiculos: [] }
  }
}

watch(pideGeocercasDeVisitas, (pide) => {
  if (pide) cargarOpcionesDeVisitas()
}, { immediate: true })

/* LOS VEHICULOS DE VIAJES Y DETENCIONES, los que la persona ve. */
const opcionesDeViajes = ref({ vehiculos: [] })

watch(pideListaDeVehiculos, async (pide) => {
  if (!pide || opcionesDeViajes.value.vehiculos.length) return
  try {
    const { traerOpcionesDeViajes } = await import("../../services/reports/tripsStopsService.js")
    opcionesDeViajes.value = await traerOpcionesDeViajes({ empresa: props.companyId })
  } catch {
    opcionesDeViajes.value = { vehiculos: [] }
  }
}, { immediate: true })

const alternarEn = (clave, id) => {
  const actuales = new Set(draft.value.parametros[clave] || [])
  if (actuales.has(id)) actuales.delete(id)
  else actuales.add(id)
  draft.value.parametros[clave] = [...actuales]
}

/*
 * LOS VEHICULOS DEL REGISTRO DE TEMPERATURA.
 *
 * Es el unico informe que se pide por vehiculo, asi que la programacion
 * tiene que guardar cuales. Sin ninguno elegido el generador toma todos
 * los que miden temperatura, y para un periodo largo eso choca contra
 * el tope de 250.000 lecturas -- que es lo que tiene que pasar, pero el
 * formulario lo dice antes.
 */
const equiposConTemperatura = ref([])

const cargarEquiposConTemperatura = async () => {
  if (equiposConTemperatura.value.length) return
  try {
    const { traerEquiposConTemperatura } = await import(
      "../../services/reports/temperatureLogService.js"
    )
    equiposConTemperatura.value = await traerEquiposConTemperatura()
  } catch {
    // Sin la lista el formulario sigue: la programacion queda sin
    // vehiculos y el generador los toma todos.
    equiposConTemperatura.value = []
  }
}

watch(pideVehiculos, (pide) => {
  if (pide) cargarEquiposConTemperatura()
}, { immediate: true })

const alternarVehiculo = (deviceId) => {
  const actuales = new Set(draft.value.parametros.vehiculos || [])
  if (actuales.has(deviceId)) actuales.delete(deviceId)
  else actuales.add(deviceId)
  draft.value.parametros.vehiculos = [...actuales]
}

/*
 * El valor libre en minutos. Vacio = usar el de la lista; con algo
 * escrito, gana. Un solo numero sale hacia la programacion, asi que la
 * regla de cual gana vive en un lugar y no en dos.
 */
const umbralLibreMin = ref(null)

const umbralEnSegundos = computed(() => {
  const libre = Number(umbralLibreMin.value)
  if (umbralLibreMin.value !== null && umbralLibreMin.value !== "" && Number.isFinite(libre)) {
    return Math.round(Math.max(0, Math.min(UMBRAL_MAX_S / 60, libre)) * 60)
  }
  return Number(draft.value.parametros?.umbral) || 0
})

/* Las plantillas que piden parametros los declaran en el catalogo. */
const pideParametros = computed(() =>
  Boolean(selectedTemplate.value?.parametros?.length),
)

function closeModal() {
  emit("update:modelValue", false)
}

function syncTemplateName() {
  const template = selectedTemplate.value

  if (!template) return

  draft.value = {
    ...draft.value,
    templateName: template.name || "Reporte",
    name:
      draft.value.name && !draft.value.name.startsWith("Programacion ")
        ? draft.value.name
        : `Programacion ${template.name || "reporte"}`,
  }
}

function applyQuickPreset(preset) {
  const template =
    findTemplateForPreset(preset) || selectedTemplate.value || props.templates[0] || null
  const templateName = template?.name || draft.value.templateName || "reporte"

  draft.value = {
    ...draft.value,
    ...preset.values,
    templateId: template?.id ? String(template.id) : draft.value.templateId,
    templateName,
    name: `Programacion ${preset.label}`,
  }
}

function findTemplateForPreset(preset) {
  return (
    props.templates
      .map((template) => ({
        template,
        score: getTemplatePresetScore(template, preset),
      }))
      .filter((item) => item.score > 0)
      .sort((firstItem, secondItem) => secondItem.score - firstItem.score)[0]?.template || null
  )
}

function getTemplatePresetScore(template, preset) {
  const reportTypeId = normalizePresetText(template?.reportTypeId)
  const templateText = normalizePresetText(
    [template?.id, template?.name, template?.description, template?.category].join(" "),
  )
  const eventRuleIds = Array.isArray(template?.eventRuleIds)
    ? template.eventRuleIds
    : template?.eventRuleId
      ? [template.eventRuleId]
      : []
  const eventRuleSet = new Set(eventRuleIds.map(normalizePresetText))
  let score = 0

  if ((preset.reportTypeIds || []).map(normalizePresetText).includes(reportTypeId)) {
    score += 10
  }

  for (const ruleId of preset.eventRuleIds || []) {
    if (eventRuleSet.has(normalizePresetText(ruleId))) {
      score += 5
    }
  }

  for (const keyword of preset.keywords || []) {
    if (templateText.includes(normalizePresetText(keyword))) {
      score += 2
    }
  }

  return score
}

function normalizePresetText(value = "") {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
}

/* Vacio = sin rango. Un cero NO es vacio: cero grados es un limite. */
const numeroOVacio = (v) =>
  v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v)

function saveDraft() {
  if (!canSave.value) return

  emit("save", {
    ...draft.value,
    ...(draft.value.frequency === "once" ? { rangeType: "fixed", time: "00:00" } : {}),
    templateName: selectedTemplate.value?.name || draft.value.templateName,
    // El correo se guarda DESPUES de la programacion, que es la que le
    // da el id. Quien guarda llama a esta funcion con el id que volvio.
    guardarCorreo: (id, empresa) => correoDeLaProgramacion.value?.guardar(id, empresa),
    // Solo si la plantilla los pide: una programacion de kilometraje con
    // un limite de velocidad guardado seria ruido que alguien leeria como
    // si significara algo.
    parametros: {
      ...(pideVelocidad.value
        ? {
            limite: Number(draft.value.parametros?.limite) || null,
            duracion: Number(draft.value.parametros?.duracion ?? 30),
          }
        : {}),
      ...(pideUmbralRalenti.value ? { umbral: umbralEnSegundos.value } : {}),
      /*
       * EL RANGO, EL PISO, EL INTERVALO Y LOS VEHICULOS TAMBIEN. Hasta el
       * 29-10-2026 esta funcion guardaba solo la velocidad y el ralenti:
       * una programacion del registro o de la temperatura perdia el rango
       * y los vehiculos al guardarse, y el generador usaba los de fabrica
       * sobre toda la flota. No mordio porque no habia ninguna
       * programacion; lo encontro el informe de eventos, que necesita
       * guardar sus reglas por el mismo camino.
       */
      ...(pideRangoTemperatura.value
        ? {
            minimo: numeroOVacio(draft.value.parametros?.minimo),
            maximo: numeroOVacio(draft.value.parametros?.maximo),
            piso: Number(draft.value.parametros?.piso ?? 15),
          }
        : {}),
      ...(pideIntervaloRegistro.value
        ? { intervalo: Number(draft.value.parametros?.intervalo) || 60 }
        : {}),
      ...(pideVehiculos.value || pideVehiculosDeEventos.value || pideVehiculosDeVisitas.value
          || pideListaDeVehiculos.value
        ? { vehiculos: [...(draft.value.parametros?.vehiculos || [])] }
        : {}),
      ...(pideReglasDeEvento.value
        ? { reglas: [...(draft.value.parametros?.reglas || [])] }
        : {}),
      // La presentacion del PDF de viajes: si el programado usara otra,
      // el mismo periodo saldria con otra tabla que el pedido a mano.
      ...(pideVehiculosDeViajes.value
        ? { presentacion: presentacionValida(draft.value.parametros?.presentacion) }
        : {}),
      ...(pideGeocercasDeVisitas.value
        ? { geocercas: [...(draft.value.parametros?.geocercas || [])],
            grupos: [...(draft.value.parametros?.grupos || [])] }
        : {}),
    },
  })
}

/* ── EL DISEÑO DE «EJECUTAR INFORME» (04-12-2026) ────────────────────── */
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

const eligiendo = ref(false)
const masFiltros = ref(false)
const busquedaDeVehiculos = ref("")

/* LOS GRUPOS SE PIDEN AL ABRIR (15-12-2026): la biblioteca pasaba `groups =
 * []`, asi que «Grupo» solo ofrecia «Todos los grupos» y la tabla no tenia
 * filtro. Ver `useGruposDelInforme`. */
const { grupos: gruposDeLaEmpresa } = useGruposDelInforme({
  companyId: computed(() => props.companyId),
  assets: computed(() => props.assets),
})
const gruposDelSelector = computed(() => (props.groups.length ? props.groups : gruposDeLaEmpresa.value))
const grupoDeVehiculos = ref("all")
const miembrosDelGrupo = computed(() => {
  const g = gruposDeLaEmpresa.value.find((x) => String(x.id) === grupoDeVehiculos.value)
  return g ? new Set((g.assetIds || []).map((id) => String(id).replace(/^asset-/, ""))) : null
})
const gruposDeLaTabla = computed(() => {
  if (!gruposDeLaEmpresa.value.length) return []
  const ids = new Set(listaDeVehiculos.value.map((v) => String(v.deviceId)))
  return [
    { id: "all", nombre: "Todos los grupos", cuenta: ids.size },
    ...gruposDeLaEmpresa.value.map((g) => ({
      id: g.id, nombre: g.name,
      cuenta: (g.assetIds || []).filter((id) => ids.has(String(id).replace(/^asset-/, ""))).length,
    })),
  ]
})

// La lista de cada informe es la MISMA que ofrecia el formulario: el
// registro, los que miden temperatura; eventos y visitas, las suyas; el
// resto, los vehiculos que la persona ve.
const pideAlgunaListaDeVehiculos = computed(() =>
  Boolean(pideVehiculos.value || pideVehiculosDeEventos.value || pideVehiculosDeVisitas.value
    || pideListaDeVehiculos.value))
const listaDeVehiculos = computed(() => {
  if (pideVehiculos.value) return equiposConTemperatura.value || []
  if (pideVehiculosDeEventos.value) return opcionesDeEventos.value?.vehiculos || []
  if (pideVehiculosDeVisitas.value) return opcionesDeVisitas.value?.vehiculos || []
  if (pideListaDeVehiculos.value) return opcionesDeViajes.value?.vehiculos || []
  return []
})
const activoPorEquipo = computed(() =>
  new Map((props.assets || []).map((a) => [String(a.dbId ?? String(a.id).replace(/^asset-/, "")), a])))

// LA COLUMNA «LUGAR» (10-12-2026): la direccion real de nuestro
// geocodificador (/api/geocode/lookup, con su cache), pedida SOLO para las
// filas que estan en pantalla; mientras no llega, o si no hay, «—».
const idsVisibles = ref([])
const filasAGeocodificar = computed(() => {
  const vistas = new Set(idsVisibles.value.map(String))
  return listaDeVehiculos.value.map((v) => ({ ...(activoPorEquipo.value.get(String(v.deviceId)) || {}), deviceId: v.deviceId })).filter((a) => vistas.has(String(a.deviceId)))
    .map((a) => ({ id: String(a.deviceId), lat: a.lat, lng: a.lng, direccion: a.direccion }))
})
const { rowsWithResolvedAddresses: lugaresVisibles } = useReverseGeocodedRows(filasAGeocodificar)
const lugarPorId = computed(() => new Map(lugaresVisibles.value.map((r) => [r.id, r.address])))
const todasLasFilas = computed(() => listaDeVehiculos.value.map((v) => {
  const a = activoPorEquipo.value.get(String(v.deviceId)) || {}
  return {
    id: String(v.deviceId),
    titulo: v.vehiculo || vehiculoEnUnaLinea(a),
    grupo: gruposDeLaEmpresa.value
      .filter((g) => (g.assetIds || []).some((id) => String(id).replace(/^asset-/, "") === String(v.deviceId)))
      .map((g) => g.name).join(" · ") || a.grupo || a.groupName || "",
    ultimo: formatearFechaHoraCorta(a.lastReport || a.timestamp, "—"),
    lugar: lugarVisible(lugarPorId.value.get(String(v.deviceId))),
  }
}))
const filasDeVehiculos = computed(() => {
  const q = busquedaDeVehiculos.value.trim().toLowerCase()
  const delGrupo = miembrosDelGrupo.value
    ? todasLasFilas.value.filter((f) => miembrosDelGrupo.value.has(f.id))
    : todasLasFilas.value
  return q ? delGrupo.filter((f) => `${f.titulo} ${f.lugar}`.toLowerCase().includes(q)) : delGrupo
})
const seleccionDeVehiculos = computed(() => (draft.value?.parametros?.vehiculos || []).map(String))
const elegirVehiculos = (ids) => {
  // Se guardan como los guardaba el formulario: el `deviceId` de la lista.
  const porId = new Map(listaDeVehiculos.value.map((v) => [String(v.deviceId), v.deviceId]))
  draft.value.parametros.vehiculos = ids.map((id) => porId.get(String(id)) ?? id)
}
const nombresElegidos = computed(() =>
  todasLasFilas.value.filter((f) => seleccionDeVehiculos.value.includes(f.id)).map((f) => nombreCorto(f.titulo)))
const textoDelPie = computed(() => textoDeSeleccion(nombresElegidos.value, todasLasFilas.value.length))
const tarjeta = computed(() => tarjetaDeVehiculos(nombresElegidos.value, todasLasFilas.value.length))
const hayOpciones = computed(() => Boolean(
  pideVelocidad.value || pideRangoTemperatura.value || pideIntervaloRegistro.value || pideReglasDeEvento.value
  || pideGeocercasDeVisitas.value || pideVehiculosDeViajes.value || pideUmbralRalenti.value))
</script>
