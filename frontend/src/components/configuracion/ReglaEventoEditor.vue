<!--
  EL EDITOR DE UNA REGLA, EN TRES PASOS, con el pie en los tres.

  Mismo molde que el editor de variables calculadas, y por la misma
  razon: que Guardar se vea siempre no es comodidad -- el requisito es
  MEDIR antes de activar, y un boton que hay que ir a buscar a otro paso
  se lee como que desde este paso no se puede guardar.

  Los pasos van con `v-show` y no con `v-if`: los campos son campos de
  verdad, y con `v-if` se destruyen al cambiar de paso y vuelven sin
  cursor ni seleccion.

  Y los tres son navegables sin candados: un asistente que obliga a pasar
  por el 2 para corregir una letra del nombre se esquiva escribiendo mal
  a proposito.
-->
<template>
  <!--
    LA VARIANTE «ASISTENTE» (19-11-2026): el MISMO editor --los mismos
    campos, el mismo `cuerpo()`, el mismo guardado-- dibujado como el
    asistente de Sebastián (su modal, su barra de pasos, sus tarjetas y su
    pie con Anterior y Siguiente). Lo que se guarda no puede cambiar con el
    dibujo: por eso es una variante y no una copia.
  -->
  <component
    :is="asistente ? 'aside' : 'section'"
    :class="asistente ? 'alarm-rule-modal alarm-rule-wizard' : 'rounded-xl border border-[#d8dee8] bg-white'"
  >
    <header v-if="asistente" class="flex items-start justify-between gap-4 border-b border-[#d8e0eb] px-6 py-5">
      <div class="min-w-0">
        <h2 class="text-[24px] font-black leading-tight text-[#102372]">
          {{ regla.id ? "Editar regla" : "Nueva regla" }}
        </h2>
        <p class="mt-1 text-[14px] font-semibold text-[#49618a]">
          {{ borrador.nombre || "Sin nombre todavia" }}
          <span v-if="!regla.id" class="ml-2 text-[12px] text-[#5f7396]">· nace inactiva</span>
        </p>
      </div>
      <button
        type="button"
        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#102372] transition hover:bg-[#eef3ff] hover:text-[#ff6600]"
        aria-label="Cerrar formulario"
        data-prueba="cerrar-asistente"
        @click="cancelar"
      >
        <SvgIcon name="close" class="h-5 w-5" />
      </button>
    </header>
    <header v-else class="flex flex-wrap items-center gap-2 border-b border-[#eef2f7] px-4 py-3">
      <div class="min-w-0 flex-[999_1_200px]">
        <p class="sg-eyebrow">{{ regla.id ? "Editar regla" : "Nueva regla" }}</p>
        <h3 class="m-0 mt-0.5 truncate text-[13px] font-black text-[#102372]">
          {{ borrador.nombre || "Sin nombre todavía" }}
        </h3>
      </div>
      <span v-if="!regla.id" class="sg-chip bg-[#eef2ff] text-[#102372]">Nace inactiva</span>
    </header>

    <!-- los tres pasos -->
    <nav v-if="asistente" class="alarm-wizard-steps" aria-label="Pasos de la regla">
      <button
        v-for="(p, i) in PASOS"
        :key="p"
        type="button"
        :data-prueba="`paso-${i + 1}`"
        :aria-current="paso === i ? 'step' : undefined"
        @click="paso = i"
      >
        <span>{{ i + 1 }}</span>{{ p }}
      </button>
    </nav>
    <div v-else class="border-b border-[#eef2f7] bg-[#f8fafc] p-1">
      <div class="flex gap-1">
        <button
          v-for="(p, i) in PASOS"
          :key="p"
          type="button"
          :data-prueba="`paso-${i + 1}`"
          class="h-9 flex-1 basis-0 rounded-lg text-[10px] font-black uppercase tracking-[0.04em] transition"
          :class="
            paso === i
              ? 'bg-[#102372] text-white shadow-sm'
              : 'bg-transparent text-[#102372] hover:bg-white'
          "
          @click="paso = i"
        >
          {{ i + 1 }} · {{ p }}
        </button>
      </div>
    </div>

    <component :is="asistente ? 'main' : 'div'" :class="asistente ? 'alarm-rule-modal-body wizard-body' : ''">
    <div class="p-4">
      <!-- ============ 1 · QUÉ DETECTAR ============ -->
      <div v-show="paso === 0">
        <label class="block">
          <span class="sg-lbl">Nombre de la regla</span>
          <input
            v-model="borrador.nombre"
            type="text"
            data-prueba="nombre-regla"
            placeholder="Exceso de velocidad sostenido"
            class="sg-in"
          />
        </label>

        <p v-if="!asistente" class="sg-lbl mt-4">Qué episodio dispara esta regla</p>
        <p class="m-0 mb-2 text-[10px] font-semibold text-slate-500">
          No se escribe una condición: se elige uno de los detectores. Es lo que hace que la
          alerta y el informe del mismo período no puedan discrepar.
        </p>

        <!--
          SUS TARJETAS en el asistente: icono, nombre, estado y para qué
          sirve. Elegir hace lo MISMO que en el panel (`elegirTipo`),
          incluido el atajo de la puerta y la ignición al preset de señal.
          La combinada se llama como la pidió el usuario: «Varias
          condiciones a la vez».
        -->
        <fieldset v-if="asistente" class="wizard-detectors">
          <legend>Que detectar</legend>
          <label
            v-for="t in tipos"
            :key="t.tipo"
            :data-prueba="`tipo-${t.tipo}`"
            :title="t.listo ? t.nota : t.motivo || t.proximamente"
            :class="{ selected: borrador.tipo === t.tipo, unavailable: !t.listo && !t.preset }"
          >
            <input
              type="radio"
              name="asistente-detector"
              :value="t.tipo"
              :checked="borrador.tipo === t.tipo"
              :disabled="!t.listo && !t.preset"
              @change="elegirTipo(t)"
            />
            <SvgIcon :name="iconoDeTipo(t.tipo)" />
            <span
              ><strong>{{ t.tipo === "combinada" ? "Varias condiciones a la vez" : t.rotulo }}</strong
              ><small v-if="!t.listo" class="wizard-detector-status" data-prueba="chip-proximamente">{{
                t.preset ? "Con una condición de señal" : "Próximamente"
              }}</small>
              <small>{{ t.listo ? t.nota || t.detector : t.proximamente }}</small>
              <small v-if="!t.listo && t.preset" class="wizard-detector-atajo">Se arma con los valores medidos →</small>
              <small v-if="!t.listo && t.motivo" data-prueba="motivo-tecnico" class="wizard-detector-motivo">{{ t.motivo }}</small>
            </span>
          </label>
        </fieldset>
        <div v-else class="grid gap-2 sm:grid-cols-2">
          <button
            v-for="t in tipos"
            :key="t.tipo"
            type="button"
            :disabled="!t.listo && !t.preset"
            :data-prueba="`tipo-${t.tipo}`"
            :title="t.listo ? t.nota : t.motivo || t.proximamente"
            class="rounded-[10px] border p-2.5 text-left transition disabled:cursor-not-allowed"
            :class="[
              borrador.tipo === t.tipo
                ? 'border-[#102372] bg-[#eef2ff]'
                : 'border-[#e2e8f0] bg-white hover:border-[#FF6600]',
              t.listo ? '' : 'opacity-60',
            ]"
            @click="elegirTipo(t)"
          >
            <span class="flex items-center gap-1.5">
              <span
                class="h-[7px] w-[7px] shrink-0 rounded-full"
                :class="t.listo ? 'bg-[#16a34a]' : 'bg-[#ea580c]'"
              ></span>
              <span class="text-[11px] font-black text-[#102372]">{{ t.rotulo }}</span>
              <!--
                EL RÓTULO «PRÓXIMAMENTE» PARA TODOS. Antes la tarjeta
                deshabilitada mostraba el motivo técnico --«vive dentro
                del resumen diario», «geofence_events tiene 0 filas»--
                que nombra archivos y tablas que un usuario de empresa no
                ve. Ahora el rótulo dice el estado y la frase dice qué va
                a poder hacer.
              -->
              <span
                v-if="!t.listo"
                data-prueba="chip-proximamente"
                class="sg-chip ml-auto bg-[#fff4ec] text-[#9a3412]"
              >
                {{ t.preset ? "Con una condición de señal" : "Próximamente" }}
              </span>
            </span>
            <span class="mt-0.5 block text-[10px] font-semibold text-slate-500">
              {{ t.listo ? t.nota || t.detector : t.proximamente }}
            </span>
            <!--
              EL ATAJO: la puerta y la ignición YA se pueden hacer con la
              condición genérica, así que la tarjeta lleva a ella con el
              preset puesto en vez de quedar como una solapa muerta.
            -->
            <span
              v-if="!t.listo && t.preset"
              class="mt-1 block text-[10px] font-black text-[#FF6600]"
            >
              Tocá acá y se arma con los valores medidos →
            </span>
            <!--
              EL MOTIVO TÉCNICO SOLO SI VIENE, y solo viene para el
              administrador de plataforma: el servidor decide a quién se
              lo manda, no un `v-if` sobre un texto que ya viajó.
            -->
            <span
              v-if="!t.listo && t.motivo"
              data-prueba="motivo-tecnico"
              class="mt-1 block border-t border-dashed border-[#e2e8f0] pt-1 text-[10px] font-semibold italic text-slate-400"
            >
              {{ t.motivo }}
            </span>
          </button>
        </div>

        <!--
          CUANDO LLEGA EL AVISO, dicho ANTES de activar.
          No es un detalle de implementación: cambia para qué sirve la
          regla. Quien configura «carga de combustible» esperando un aviso
          en el momento tiene que saber que se calcula de noche, y quien
          configura una caída tiene que saber que el aviso sale cuando el
          nivel deja de bajar --que puede ser al minuto o a las tres
          horas-- y no cuando empieza a bajar.

          Las dos frases las decide el SERVIDOR (`soloPorLote`,
          `esperaConfirmacion`): la bandeja usa los mismos dos motivos
          para explicar el atraso de cada alerta, y una regla escrita en
          los dos lados se separa sola.
        -->
        <p
          v-if="tipoElegido && tipoElegido.soloPorLote"
          data-prueba="aviso-de-noche"
          class="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-bold leading-snug text-amber-800"
        >
          El aviso de esta condición llega con el cálculo de la noche, no al instante: el
          nivel del estanque se juzga por tramos y un tramo medido sobre una ventana corta
          no es el mismo que el del informe. En la bandeja cada alerta lo dice.
        </p>

        <p
          v-else-if="tipoElegido && tipoElegido.esperaConfirmacion"
          data-prueba="aviso-espera-confirmacion"
          class="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-bold leading-snug text-amber-800"
        >
          El aviso sale cuando el nivel deja de bajar, no cuando empieza: eso se revisa cada
          10 minutos, así que una caída que termina rápido se avisa al rato y una que sigue
          bajando se avisa al terminar. En la bandeja cada alerta dice cuánto tardó.
        </p>

        <!--
          EL LIMITE, y solo para exceso de velocidad: es el unico tipo
          que hoy tiene parametros. Va en el paso 1 y no en «Ruido y
          vigencia» porque no es calibracion: es QUE detecta la regla.
        -->
        <div v-if="borrador.tipo === 'exceso_velocidad'" class="mt-4">
          <p class="sg-lbl">Contra qué límite</p>

          <div class="mt-1 grid gap-2 sm:grid-cols-2">
            <button
              v-for="m in MODOS_DE_LIMITE"
              :key="m.id"
              type="button"
              :data-prueba="`limite-${m.id}`"
              class="rounded-[10px] border p-2.5 text-left transition"
              :class="
                modoDeLimite === m.id
                  ? 'border-[#102372] bg-[#eef2ff]'
                  : 'border-[#e2e8f0] bg-white hover:border-[#FF6600]'
              "
              @click="modoDeLimite = m.id"
            >
              <span class="block text-[11px] font-black text-[#102372]">{{ m.rotulo }}</span>
              <span class="mt-0.5 block text-[10px] font-semibold text-slate-500">
                {{ m.nota }}
              </span>
            </button>
          </div>

          <label v-if="modoDeLimite === 'propio'" class="mt-2 block max-w-[220px]">
            <span class="sg-lbl">Límite de esta regla</span>
            <div class="flex items-center gap-1.5">
              <CampoNumero
                v-model.number="limitePropio"
                :decimales="0"
                :min="LIMITE_MIN"
                :max="LIMITE_MAX"
                class="sg-in"
                data-prueba="limite-kmh"
              />
              <span class="text-[11px] font-black text-slate-500">km/h</span>
            </div>
          </label>

          <p
            v-if="avisoDelLimite"
            data-prueba="aviso-limite"
            class="m-0 mt-1.5 rounded-lg border border-[#fed7aa] bg-[#fff4ec] px-2.5 py-2 text-[10px] font-bold text-[#9a3412]"
          >
            {{ avisoDelLimite }}
          </p>

          <p class="m-0 mt-1.5 text-[10px] font-semibold text-slate-500">
            {{
              modoDeLimite === "propio"
                ? `El episodio entra al pasar ${limitePropio || 0} km/h y cierra recién 5 km/h por debajo, con el mismo detector que el informe. La gravedad se calcula contra este límite.`
                : "El de Configuración → Límites según el tipo de vehículo. Un vehículo sin tipo cargado no se evalúa."
            }}
          </p>

          <!--
            AVISAR SOLO DESDE UNA GRAVEDAD, y es la palanca que de verdad
            baja el volumen de la bandeja: de las 1.070 alertas que dejó
            esta regla en un día y medio, 998 son LEVES. Desde «moderada»
            quedan 72.

            NO ES LO MISMO QUE SUBIR EL LÍMITE: con otro límite los
            episodios empiezan y terminan en otro lado --está medido,
            cero en común entre 80 y 90 km/h-- así que cambiarían la
            duración, la máxima y los kilómetros de cada aviso. Con el
            umbral, el episodio es el MISMO que muestra el informe; lo
            único que cambia es si amerita un aviso.
          -->
          <div class="mt-4">
            <p class="sg-lbl">Avisar solo desde</p>
            <div class="mt-1 grid gap-1.5 sm:grid-cols-3">
              <button
                v-for="g in gravedades"
                :key="g.id"
                type="button"
                :data-prueba="`gravedad-${g.id}`"
                class="rounded-[10px] border p-2 text-left transition"
                :class="
                  gravedadMinima === g.id
                    ? 'border-[#102372] bg-[#eef2ff]'
                    : 'border-[#e2e8f0] bg-white hover:border-[#FF6600]'
                "
                @click="gravedadMinima = g.id"
              >
                <span class="block text-[11px] font-black text-[#102372]">
                  {{ g.rotulo }}
                </span>
                <span class="mt-0.5 block text-[10px] font-semibold text-slate-500">
                  {{ g.desde }}
                </span>
              </button>
            </div>
            <p class="m-0 mt-1.5 text-[10px] font-semibold text-slate-500">
              {{
                gravedadMinima === "leve"
                  ? "Avisa de todos los excesos, de cualquier tamaño."
                  : "Los episodios más leves siguen apareciendo en el informe y en el itinerario: lo que cambia es que no avisan."
              }}
            </p>
          </div>
        </div>

        <!--
          ============ LA CONDICIÓN DE SEÑAL ============

          Es el único tipo que no trae un detector cerrado: la señal, el
          operador, el umbral y el margen los elige la regla. Por eso
          tiene más campos que los otros, y por eso arriba van los
          PRESETS: seis decisiones son seis oportunidades de equivocarse
          en silencio, y la que más duele es el margen.
        -->
        <div v-if="borrador.tipo === 'senal_umbral'" class="mt-4">
          <!--
            LA SEÑAL: el MISMO panel de «Variables disponibles» que el
            editor de scripts, en modo regla. Un clic la elige, con su
            unidad y su margen sugerido, que los calcula el servidor con
            el diccionario del modelo de ESE equipo.
          -->
          <div class="mt-4">
            <div>
              <p class="sg-lbl">Qué señal</p>

              <!--
                OCHO TARJETAS Y UNA VENTANA (28-10-2026). Antes acá
                había un panel de 420 px FIJO al lado, que ofrecía 54
                señales para una regla que usa una. Ver
                `SelectorDeSenal.vue`.
              -->
              <SelectorDeSenal
                :catalogo="catalogoDeSenales"
                :datos="senales"
                :equipos="equiposDelPanel"
                :equipo="equipoDeSenales"
                :cargando-catalogo="cargandoCatalogo"
                :cargando-equipo="cargandoSenales"
                :error="errorSenales"
                :elegida="senalElegida"
                @equipo="elegirEquipoDeSenales"
                @elegir="elegirSenal"
              />

              <!--
                EL OPERADOR Y LOS VALORES, SEGÚN LA CLASE DE LA SEÑAL
                (28-10-2026).

                Hasta esa fecha eran los mismos seis operadores
                numéricos para todo, así que «Entrada digital 2» --que
                llega como `true`/`false`-- salía con «mayor que» y un
                campo de número. Una puerta no tiene umbral: tiene dos
                estados, y el estado ES el operador.

                Qué operadores admite cada clase lo manda el SERVIDOR
                con cada señal (`detector_senal.OPERADORES_POR_CLASE`):
                una lista escrita acá ofrecería lo que la API rechaza.
              -->
              <div v-if="borrador.parametros?.senal" class="mt-3 grid gap-2 sm:grid-cols-2">
                <!--
                  UNA SEÑAL DIGITAL: DOS BOTONES, NO UN CAMPO. Y se
                  llaman por lo que son cuando la ficha dice que esa
                  entrada es la puerta de ese vehículo.
                -->
                <div v-if="esDigital" class="block sm:col-span-2">
                  <span class="sg-lbl">Condición</span>
                  <div
                    data-prueba="estados-senal"
                    class="flex flex-wrap items-center gap-1 rounded-xl border border-[#d8dee8] bg-white p-1"
                  >
                    <button
                      v-for="o in estadosDeLaSenal"
                      :key="o.id"
                      type="button"
                      :data-prueba="`estado-${o.id}`"
                      :aria-pressed="borrador.parametros.operador === o.id"
                      class="h-8 flex-1 basis-0 rounded-lg px-3 text-[10px] font-black uppercase tracking-[0.04em]"
                      :class="borrador.parametros.operador === o.id
                        ? 'bg-[#102372] text-white'
                        : 'text-[#102372] hover:bg-[#eef2ff]'"
                      @click="elegirEstado(o.id)"
                    >
                      {{ rotuloDeEstado(o) }}
                    </button>
                    <span v-if="cambiaDeLaSenal" class="mx-0.5 h-5 w-px bg-[#eef2f7]"></span>
                    <button
                      v-if="cambiaDeLaSenal"
                      type="button"
                      data-prueba="estado-cambia"
                      :aria-pressed="borrador.parametros.operador === 'cambia'"
                      class="h-8 shrink-0 rounded-lg px-3 text-[10px] font-black uppercase tracking-[0.04em]"
                      :class="borrador.parametros.operador === 'cambia'
                        ? 'bg-[#102372] text-white'
                        : 'text-[#102372] hover:bg-[#eef2ff]'"
                      @click="elegirEstado('cambia')"
                    >
                      Cambia de estado
                    </button>
                  </div>
                  <p
                    v-if="esPuerta"
                    data-prueba="aviso-puerta"
                    class="m-0 mt-1.5 text-[10px] font-semibold text-slate-500"
                  >
                    Esta entrada está configurada como «{{ puertaDeLaSenal.etiqueta }}» en
                    {{ puertaDeLaSenal.equipos }}
                    {{ puertaDeLaSenal.equipos === 1 ? "vehículo" : "vehículos" }}, con el
                    nivel que significa abierta. La regla guarda el estado y respeta la
                    polaridad de cada equipo, así que una sola sirve aunque el sensor no
                    esté cableado igual en todos.
                  </p>
                </div>

                <label v-else class="block">
                  <span class="sg-lbl">Condición</span>
                  <select
                    v-model="borrador.parametros.operador"
                    class="sg-in"
                    data-prueba="operador-senal"
                  >
                    <option v-for="o in operadoresDeLaSenal" :key="o.id" :value="o.id">
                      {{ o.rotulo }}
                    </option>
                  </select>
                </label>

                <!-- LA UNIDAD VA AL LADO DEL VALOR, no sólo en el rótulo. -->
                <label v-if="pideValor" class="block">
                  <span class="sg-lbl">{{ pideDosValores ? "Desde" : "Valor" }}</span>
                  <div class="flex items-center gap-1.5">
                    <CampoNumero
                      v-model.number="borrador.parametros.valor"
                      :decimales="3"
                      class="sg-in"
                      data-prueba="valor-senal"
                    />
                    <span
                      v-if="borrador.parametros.unidad"
                      data-prueba="unidad-senal"
                      class="shrink-0 text-[10px] font-black uppercase tracking-[0.04em] text-slate-500"
                    >{{ borrador.parametros.unidad }}</span>
                  </div>
                </label>

                <label v-if="pideDosValores" class="block">
                  <span class="sg-lbl">Hasta</span>
                  <div class="flex items-center gap-1.5">
                    <CampoNumero
                      v-model.number="borrador.parametros.valor2"
                      :decimales="3"
                      class="sg-in"
                      data-prueba="valor2-senal"
                    />
                    <span
                      v-if="borrador.parametros.unidad"
                      class="shrink-0 text-[10px] font-black uppercase tracking-[0.04em] text-slate-500"
                    >{{ borrador.parametros.unidad }}</span>
                  </div>
                </label>

                <!--
                  EL MARGEN DE SALIDA, y NO PUEDE VENIR EN CERO. Sin
                  histéresis, un valor que oscila alrededor del umbral da
                  una ristra de episodios cortos, ninguno alcanza la
                  duración mínima, y un episodio sostenido de media hora
                  DESAPARECE entero. Solo se pide donde significa algo:
                  entre 0 y 1 no hay dónde temblar.
                -->
                <label v-if="pideMargen" class="block">
                  <span class="sg-lbl">Margen de salida</span>
                  <div class="flex items-center gap-1.5">
                    <CampoNumero
                      v-model.number="borrador.parametros.margen_salida"
                      :decimales="3"
                      min="0"
                      class="sg-in"
                      data-prueba="margen-senal"
                    />
                    <button
                      v-if="margenSugerido"
                      type="button"
                      data-prueba="margen-sugerido"
                      class="h-8 shrink-0 rounded-lg border border-[#d8dee8] bg-white px-2 text-[9px] font-black uppercase tracking-[0.04em] text-[#102372] hover:bg-[#eef2ff]"
                      @click="borrador.parametros.margen_salida = margenSugerido"
                    >
                      {{ margenSugerido }}
                    </button>
                  </div>
                </label>
              </div>

              <p
                v-if="avisoDeSenal"
                data-prueba="aviso-senal"
                class="m-0 mt-2 rounded-lg border border-[#fed7aa] bg-[#fff4ec] px-2.5 py-2 text-[10px] font-bold text-[#9a3412]"
              >
                {{ avisoDeSenal }}
              </p>

              <p
                v-if="borrador.parametros?.senal && !avisoDeSenal"
                data-prueba="condicion-en-palabras"
                class="m-0 mt-2 text-[10px] font-semibold text-slate-500"
              >
                Dispara mientras {{ condicionEnPalabras }}{{
                  pideMargen
                    ? `, y cierra recién cuando se aleja ${borrador.parametros.margen_salida} ${borrador.parametros.unidad || ""}`
                    : ""
                }}.
              </p>
            </div>
          </div>

          <!--
            LOS PRESETS SON UN ATAJO, Y VAN ABAJO (27-10-2026).

            Estaban arriba y se leían como LA forma de elegir una
            condición, cuando son seis casos medidos de las 53 señales
            que esta flota manda. Arriba empujaban a elegir entre seis
            cuando lo que hay son cincuenta y tres, y --peor-- el harnés
            de pruebas configuraba la regla SIEMPRE por un preset, así
            que el camino principal no lo ejercitaba nadie: es la razón
            por la que el bug del `asset-6` llegó a producción.
          -->
          <div class="mt-5 border-t border-[#eef2f7] pt-3">
            <p class="sg-lbl">Empezar desde un ejemplo</p>
            <p class="m-0 mb-2 text-[10px] font-semibold text-slate-500">
              Seis condiciones ya medidas sobre esta flota: traen la señal, el umbral, el
              margen y la duración mínima. Son un atajo -- cualquier señal de la lista se
              puede usar igual.
            </p>

            <div class="grid gap-1.5 sm:grid-cols-2">
              <button
                v-for="pr in presets"
                :key="pr.clave"
                type="button"
                :data-prueba="`preset-${pr.clave}`"
                class="rounded-[10px] border p-2 text-left transition"
                :class="
                  presetElegido === pr.clave
                    ? 'border-[#102372] bg-[#eef2ff]'
                    : 'border-[#e2e8f0] bg-white hover:border-[#FF6600]'
                "
                @click="aplicarPreset(pr)"
              >
                <span class="block text-[11px] font-black text-[#102372]">
                  {{ pr.rotulo }}
                </span>
                <span class="mt-0.5 block text-[10px] font-semibold leading-[14px] text-slate-500">
                  {{ pr.descripcion }}
                </span>
              </button>
            </div>
          </div>
        </div>

        <!--
          EL MISMO PANEL PARA UNA COMBINADA, y es el mismo componente:
          una copia se separa sola, y es un panel que ya tiene cuatro
          reglas de validez medidas adentro --cuáles señales los informes
          no creen, y por qué--.

          LO QUE CAMBIA es a QUIÉN le habla: en una condición genérica
          hay una sola señal, y acá un clic llena la expresión EN FOCO.
          Si no hay ninguna en foco, se agrega una: así el primer clic
          hace algo en vez de no hacer nada.
        -->
        <!--
          ============ LAS GEOCERCAS ============

          SOLO AREAS. Un circulo o un poligono tienen adentro y afuera,
          asi que entrar y salir significan algo; una RUTA es un corredor
          y lo que importa de ella es SALIRSE, que es «desvio de ruta»
          --otra condicion, anotada en pendientes--. Las rutas se cuentan
          igual: una empresa que dibujo cinco corredores y ninguna area
          abriria un selector vacio y concluiria que la pantalla esta
          rota.

          Y EL MOMENTO ES UN PARAMETRO Y NO DOS TIPOS, al contrario que
          cargas y caidas: alla los dos hechos tienen urgencias distintas
          --una caida es un robo en curso-- y aca entrar y salir se miran
          igual.
        -->
        <div v-if="borrador.tipo === 'geocerca'" class="mt-4">
          <p class="sg-lbl">Cuándo avisar</p>
          <div class="mt-1 grid gap-1.5 sm:grid-cols-3">
            <button
              v-for="m in momentosDeGeocerca"
              :key="m.id"
              type="button"
              :data-prueba="`momento-${m.id}`"
              class="rounded-[10px] border p-2 text-left transition"
              :class="
                momentoElegido === m.id
                  ? 'border-[#102372] bg-[#eef2ff]'
                  : 'border-[#e2e8f0] bg-white hover:border-[#FF6600]'
              "
              @click="momentoElegido = m.id"
            >
              <span class="block text-[11px] font-black text-[#102372]">{{ m.rotulo }}</span>
            </button>
          </div>
          <p class="m-0 mt-1.5 text-[10px] font-semibold text-slate-500">
            {{
              momentoElegido === "ambas"
                ? "Dos avisos por visita: uno al llegar y uno al salir. En esta flota entrar y salir dan casi el mismo número, así que «las dos» duplica el volumen."
                : "Un aviso por cruce. El episodio es instantáneo: no hay un «mientras» que medir."
            }}
          </p>

          <p class="sg-lbl mt-4">
            {{ deRutas ? "En qué rutas" : "En qué áreas" }}
            <span class="font-sans font-semibold text-slate-400">
              (hasta {{ maximoDeGeocercas }})
            </span>
          </p>

          <p
            v-if="cargandoAreas"
            class="m-0 mt-1 text-[11px] font-semibold text-slate-500"
          >
            Leyendo las geocercas de la empresa…
          </p>

          <p
            v-else-if="errorAreas"
            data-prueba="error-areas"
            class="m-0 mt-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] font-bold text-red-700"
          >
            {{ errorAreas }}
          </p>

          <!--
            SIN AREAS LA CONDICION NO PUEDE AVISAR, y el texto DICE POR
            QUE: la empresa puede tener geocercas dibujadas y ser todas
            rutas. «No hay geocercas» seria falso y mandaria a dibujar una
            que ya existe.
          -->
          <p
            v-else-if="!areasDeLaEmpresa.length && !rutasDeLaEmpresa.length"
            data-prueba="sin-areas"
            class="m-0 mt-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-bold leading-snug text-amber-800"
          >
            Esta empresa todavía no tiene geocercas. Se dibujan en Flota → Geocercas: un
            círculo o un polígono para un patio o una bodega, una ruta para un corredor.
          </p>

          <!--
            EL SELECTOR, EN SU PROPIO COMPONENTE desde el 28-10-2026: dos
            pestañas --Grupos e Individuales-- con buscador, «seleccionar
            las visibles» y UN SOLO contador. Antes era una lista plana de
            casillas, que es lo que hacía inusable un tope de doscientas.
          -->
          <SelectorDeGeocercas
            v-else
            class="mt-1"
            :geocercas="todasLasGeocercas"
            :grupos="gruposDeLaEmpresa"
            :elegidas="geocercasElegidas"
            :grupos-elegidos="gruposElegidos"
            :clase="claseDeGeocercas || 'areas'"
            @update:elegidas="geocercasElegidas = $event"
            @update:grupos-elegidos="gruposElegidos = $event"
            @update:clase="claseDeGeocercas = $event"
          />

          <!--
            ============ LOS DOS FILTROS DE UNA EXCURSIÓN ============

            Sin ellos esta condición no se puede usar: medido sobre 7
            días, las 5 rutas de producción dan 90 excursiones por día.
            Los valores vienen SUGERIDOS por el servidor, que es quien
            midió.
          -->
          <div v-if="deRutas" class="mt-4" data-prueba="filtros-de-ruta">
            <p class="sg-lbl">Cuándo cuenta como desvío</p>
            <p class="m-0 mb-2 text-[10px] font-semibold text-slate-500">
              Un vehículo que bordea el corredor asoma y vuelve todo el tiempo. Estos dos
              filtros son los que dejan pasar sólo lo que es un desvío de verdad.
            </p>

            <div class="grid gap-2 sm:grid-cols-2">
              <label class="block">
                <span class="sg-lbl">Tiempo mínimo fuera del corredor</span>
                <select
                  v-model.number="minimoFueraS"
                  class="sg-in"
                  data-prueba="minimo-fuera"
                >
                  <option v-for="o in OPCIONES_FUERA" :key="o.s" :value="o.s">
                    {{ o.rotulo }}
                  </option>
                </select>
              </label>

              <label class="block">
                <span class="sg-lbl">Distancia mínima al eje de la ruta</span>
                <div class="flex items-center gap-1.5">
                  <CampoNumero
                    v-model.number="distanciaEjeM"
                    :decimales="0"
                    min="0"
                    :max="excursion.distanciaEjeMaxM || 5000"
                    class="sg-in"
                    data-prueba="distancia-eje"
                  />
                  <span class="text-[11px] font-black text-slate-500">m</span>
                </div>
              </label>
            </div>

            <p class="m-0 mt-1.5 text-[10px] font-semibold text-slate-500">
              Sugeridos: {{ Math.round((excursion.minimoFueraS || 300) / 60) }} minutos y
              {{ excursion.distanciaEjeM || 500 }} m, de medir las excursiones reales de
              esta flota. Los {{ excursion.distanciaEjeM || 500 }} m son cinco veces la
              tolerancia con que están dibujadas las rutas: más cerca que eso, «afuera»
              puede ser el error del GPS.
            </p>

            <!--
              EL AVISO QUE LA MEDICIÓN HIZO NECESARIO: el volumen no sale
              del ruido, sale del alcance. Ver `avisoDelAlcanceDeRuta`.
            -->
            <p
              v-if="avisoDelAlcanceDeRuta"
              data-prueba="aviso-alcance-ruta"
              class="m-0 mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-bold leading-snug text-amber-800"
            >
              Esta regla vigila el corredor en TODA la flota, y un corredor lo cruza
              cualquier vehículo que pase cerca: medido en esta flota, 27 vehículos por
              ruta y unos 70 avisos por día. Un corredor tiene sentido para los vehículos
              que hacen ESA ruta -- eso se elige en el paso 3, «Alcance», y baja los avisos
              a menos de uno por día por vehículo.
            </p>
          </div>

          <p
            v-if="avisoDeGeocercas"
            data-prueba="aviso-geocercas"
            class="m-0 mt-1.5 rounded-lg border border-[#fed7aa] bg-[#fff4ec] px-2.5 py-2 text-[10px] font-bold text-[#9a3412]"
          >
            {{ avisoDeGeocercas }}
          </p>

          <p
            v-else-if="geocercasElegidas.length"
            class="m-0 mt-1.5 text-[10px] font-semibold text-slate-500"
          >
            {{ geocercasElegidas.length }}
            {{
              deRutas
                ? geocercasElegidas.length === 1 ? "ruta elegida" : "rutas elegidas"
                : geocercasElegidas.length === 1 ? "área elegida" : "áreas elegidas"
            }}.
            El cruce lo detecta el servidor sobre las mismas posiciones del itinerario, así
            que la alerta y el historial dicen lo mismo.
          </p>
        </div>

        <!--
          ============ LA CONDICIÓN COMBINADA ============

          Varias expresiones en una sola regla. Lo que la maqueta decidió
          y acá se ve:

            - el MODO va arriba, porque cambia lo que significan todas
              las expresiones de abajo;
            - el «qué» es por FILA y son cuatro opciones que son dos
              clases: la velocidad y la ignición son señales con el
              nombre puesto;
            - la duración mínima y el margen valen para la COMBINACIÓN y
              están en el paso 2, con un aviso acá para que nadie los
              busque por expresión.
        -->
        <div v-if="borrador.tipo === 'combinada'" class="mt-4">
          <p class="sg-lbl">Empezar de una combinación ya armada</p>
          <p class="m-0 mb-2 text-[10px] font-semibold text-slate-500">
            Traen las expresiones, el modo y la duración mínima. Se pueden cambiar después.
          </p>
          <div class="grid gap-1.5 sm:grid-cols-3">
            <button
              v-for="pl in (combinada.plantillas || [])"
              :key="pl.clave"
              type="button"
              :data-prueba="`plantilla-${pl.clave}`"
              class="rounded-[10px] border border-[#e2e8f0] bg-white p-2.5 text-left transition hover:border-[#FF6600]"
              @click="aplicarPlantilla(pl)"
            >
              <span class="block text-[11px] font-black text-[#102372]">{{ pl.rotulo }}</span>
              <span class="mt-0.5 block text-[10px] font-semibold text-slate-500">
                {{ pl.descripcion }}
              </span>
              <span
                v-if="(pl.falta || []).length"
                class="mt-1 block text-[10px] font-bold text-[#9a3412]"
              >
                Falta elegir la geocerca
              </span>
            </button>
          </div>

          <p class="sg-lbl mt-4">Cómo se combinan</p>
          <div class="mt-1 grid gap-2 sm:grid-cols-2">
            <button
              v-for="m in (combinada.modos || [])"
              :key="m.id"
              type="button"
              :data-prueba="`modo-${m.id}`"
              class="rounded-[10px] border p-2.5 text-left transition"
              :class="
                modoCombinada === m.id
                  ? 'border-[#102372] bg-[#eef2ff]'
                  : 'border-[#e2e8f0] bg-white hover:border-[#FF6600]'
              "
              @click="modoCombinada = m.id"
            >
              <span class="block text-[11px] font-black text-[#102372]">{{ m.rotulo }}</span>
              <span class="mt-0.5 block text-[10px] font-semibold text-slate-500">
                {{
                  m.id === "parte"
                    ? `Avisa en cuanto se cumple cualquiera de las ${expresiones.length}.`
                    : `Avisa cuando se cumplen las ${expresiones.length} a la vez.`
                }}
              </span>
            </button>
          </div>

          <div class="mt-4 flex items-baseline gap-2">
            <p class="sg-lbl m-0">Expresiones</p>
            <span class="text-[10px] font-semibold text-slate-500">
              {{ expresiones.length }} de {{ maximoExpresiones }}
            </span>
          </div>

          <div class="mt-1 flex flex-col gap-2">
            <div
              v-for="(e, i) in expresiones"
              :key="i"
              :data-prueba="`expresion-${i}`"
              class="rounded-[10px] border border-[#e2e8f0] bg-[#fcfdff] p-2.5"
            >
              <div class="flex flex-wrap items-end gap-2">
                <label class="flex-[0_0_150px]">
                  <span class="sg-lbl">Qué</span>
                  <select
                    class="sg-in w-full"
                    :value="e.que"
                    :data-prueba="`que-${i}`"
                    @change="cambiarQue(i, $event.target.value)"
                  >
                    <option v-for="q in QUES" :key="q.id" :value="q.id">
                      {{ q.rotulo }}
                    </option>
                  </select>
                </label>

                <!-- una geocerca: dentro o fuera, y cuál -->
                <template v-if="e.que === 'geocerca'">
                  <label class="flex-[0_0_120px]">
                    <span class="sg-lbl">Está</span>
                    <select v-model="e.donde" class="sg-in w-full" :data-prueba="`donde-${i}`">
                      <option
                        v-for="d in (combinada.dondes || [{ id: 'dentro', rotulo: 'dentro de' }, { id: 'fuera', rotulo: 'fuera de' }])"
                        :key="d.id"
                        :value="d.id"
                      >
                        {{ d.rotulo }}
                      </option>
                    </select>
                  </label>
                  <label class="min-w-0 flex-[999_1_180px]">
                    <span class="sg-lbl">Cuál</span>
                    <select
                      :value="valorDeGeocercaDeExpresion(e)"
                      class="sg-in w-full"
                      :data-prueba="`geocerca-exp-${i}`"
                      @change="elegirGeocercaDeExpresion(e, $event.target.value)"
                    >
                      <option value="">Elegir…</option>
                      <!--
                        UN GRUPO O UNA GEOCERCA, EN EL MISMO SELECTOR
                        (28-10-2026), y los grupos van PRIMERO: son los
                        que se eligen cuando hay doscientas bodegas, y
                        buscar «Bodega 147» en una lista de doscientas no
                        se hace.

                        UN SOLO CONTROL Y NO DOS: la expresión vive en
                        una fila de campos, y dos selectores obligarían a
                        decidir cuál manda cuando los dos tienen algo --
                        que es justo lo que la API rechaza.
                      -->
                      <optgroup v-if="gruposDeLaEmpresa.length" label="Grupos">
                        <option
                          v-for="g in gruposDeLaEmpresa"
                          :key="`grp-${g.id}`"
                          :value="`grp-${g.id}`"
                        >
                          {{ g.nombre }} · {{ g.areas + g.rutas }}
                          {{ g.areas + g.rutas === 1 ? "geocerca" : "geocercas" }}
                        </option>
                      </optgroup>
                      <!--
                        LAS DOS CLASES EN LA MISMA LISTA, y acá SÍ se
                        pueden mezclar: cada expresión es independiente,
                        así que «dentro del patio Y fuera de la ruta» es
                        una condición legítima. En la condición de
                        geocerca no, porque allá el tipo decide qué hecho
                        mira la regla.
                      -->
                      <optgroup label="Geocercas">
                        <option
                          v-for="g in [...areasDeLaEmpresa, ...rutasDeLaEmpresa]"
                          :key="`geo-${g.id}`"
                          :value="`geo-${g.id}`"
                        >
                          {{ g.nombre }} · {{ g.esArea ? "área" : "ruta" }}
                        </option>
                      </optgroup>
                    </select>
                  </label>
                  <!--
                    QUÉ SIGNIFICA CON UN GRUPO, dicho donde se elige:
                    «dentro» es dentro de CUALQUIERA y «fuera» es fuera
                    de TODAS. Sin esta línea, «fuera de Bodegas» se lee
                    como fuera de UNA bodega -- que es lo contrario.
                  -->
                  <p
                    v-if="e.grupo != null"
                    :data-prueba="`grupo-exp-${i}`"
                    class="m-0 w-full text-[10px] font-semibold text-slate-500"
                  >
                    {{ textoDeGrupoDeExpresion(e) }}
                  </p>
                </template>

                <!-- una señal, con su operador y su valor -->
                <template v-else>
                  <!--
                    CADA EXPRESIÓN TIENE SU PROPIO SELECTOR desde el
                    28-10-2026, y eso sacó un mecanismo entero: antes
                    había UN panel compartido abajo y «un clic llena la
                    expresión EN FOCO», porque el panel no sabía a quién
                    le hablaba. Ahora el selector emite lo que eligió y
                    el `v-for` sabe de qué expresión es.
                  -->
                  <div v-if="e.que === 'senal'" class="flex-[0_0_180px]">
                    <span class="sg-lbl">Señal</span>
                    <SelectorDeSenal
                      compacto
                      :gancho="`exp-${i}`"
                      :catalogo="catalogoDeSenales"
                      :datos="senales"
                      :equipos="equiposDelPanel"
                      :equipo="equipoDeSenales"
                      :cargando-equipo="cargandoSenales"
                      :error="errorSenales"
                      :elegida="e.senal ? e : null"
                      @equipo="elegirEquipoDeSenales"
                      @elegir="(x) => elegirSenalDeExpresion(i, x)"
                    />
                  </div>

                  <!--
                    UNA EXPRESIÓN DIGITAL SON DOS BOTONES, igual que en
                    la condición de una sola señal: la ignición y una
                    entrada de puerta no tienen umbral.
                  -->
                  <div v-if="claseDeExpresion(e) === 'digital'" class="flex-[0_0_210px]">
                    <span class="sg-lbl">Estado</span>
                    <div
                      :data-prueba="`estados-${i}`"
                      class="flex h-8 items-center gap-1 rounded-lg border border-[#cbd5e1] bg-white p-0.5"
                    >
                      <button
                        v-for="o in estadosDeExpresion(e)"
                        :key="o.id"
                        type="button"
                        :data-prueba="`estado-${i}-${o.id}`"
                        :aria-pressed="e.operador === o.id"
                        class="h-7 flex-1 basis-0 rounded-[6px] px-2 text-[10px] font-black uppercase tracking-[0.04em]"
                        :class="e.operador === o.id
                          ? 'bg-[#102372] text-white'
                          : 'text-[#102372] hover:bg-[#eef2ff]'"
                        @click="elegirEstadoDeExpresion(i, o.id)"
                      >
                        {{ rotuloDeEstadoDeExpresion(e, o) }}
                      </button>
                    </div>
                  </div>

                  <template v-else>
                    <label class="flex-[0_0_120px]">
                      <span class="sg-lbl">Operador</span>
                      <select
                        v-model="e.operador"
                        class="sg-in w-full"
                        :data-prueba="`op-${i}`"
                      >
                        <option
                          v-for="o in operadoresDeExpresion(e)"
                          :key="o.id"
                          :value="o.id"
                        >
                          {{ o.rotulo }}
                        </option>
                      </select>
                    </label>

                    <label class="flex-[0_0_100px]">
                      <span class="sg-lbl">Valor</span>
                      <div class="flex items-center gap-1.5">
                        <CampoNumero
                          v-model.number="e.valor"
                          :decimales="3"
                          class="sg-in w-full"
                          :data-prueba="`valor-${i}`"
                        />
                        <span v-if="e.unidad" class="text-[11px] font-black text-slate-500">
                          {{ e.unidad }}
                        </span>
                      </div>
                    </label>

                    <label v-if="e.operador === 'entre'" class="flex-[0_0_100px]">
                      <span class="sg-lbl">Y</span>
                      <div class="flex items-center gap-1.5">
                        <CampoNumero
                          v-model.number="e.valor2"
                          :decimales="3"
                          class="sg-in w-full"
                          :data-prueba="`valor2-${i}`"
                        />
                        <span v-if="e.unidad" class="text-[11px] font-black text-slate-500">
                          {{ e.unidad }}
                        </span>
                      </div>
                    </label>
                  </template>
                </template>

                <div class="min-w-0 flex-[999_1_40px]"></div>

                <button
                  type="button"
                  :aria-label="`Quitar la expresión ${i + 1}`"
                  :data-prueba="`quitar-${i}`"
                  class="h-8 w-8 rounded-lg border border-[#cbd5e1] bg-white text-[15px] font-black leading-none text-slate-600 transition hover:border-[#FF6600]"
                  @click.stop="quitarExpresion(i)"
                >
                  −
                </button>
              </div>
            </div>
          </div>

          <div class="mt-2 flex items-center gap-2.5">
            <button
              type="button"
              data-prueba="agregar-expresion"
              class="h-8 rounded-lg border border-dashed border-[#102372] bg-white px-3 text-[9px] font-black uppercase tracking-[0.06em] text-[#102372] transition hover:bg-[#eef2ff] disabled:opacity-40"
              :disabled="expresiones.length >= maximoExpresiones"
              @click="agregarExpresion"
            >
              + Agregar expresión
            </button>
            <p class="m-0 text-[10px] font-semibold text-slate-500">
              Hasta {{ maximoExpresiones }}. Más que eso, el aviso deja de poder leerse.
            </p>
          </div>

          <p
            v-if="avisoDeCombinada"
            data-prueba="aviso-combinada"
            class="m-0 mt-1.5 rounded-lg border border-[#fed7aa] bg-[#fff4ec] px-2.5 py-2 text-[10px] font-bold text-[#9a3412]"
          >
            {{ avisoDeCombinada }}
          </p>

          <p
            class="m-0 mt-2 rounded-lg border border-[#bfdbfe] bg-[#eff6ff] px-2.5 py-2 text-[10px] font-bold leading-snug text-[#1e40af]"
          >
            La duración mínima y el margen de salida valen para la combinación ENTERA, no para
            cada expresión: el episodio empieza cuando se cumple la combinación y termina
            cuando deja de cumplirse. Se configuran en el paso 2.
          </p>
        </div>

        <!--
          EL NIVEL NO SE ELIGE DONDE SE MIDE LA GRAVEDAD.
          ==============================================

          Hasta el 23-10-2026 el nivel era un valor fijo de la regla y la
          gravedad salía del episodio, así que la bandeja decía «CRÍTICA»
          sobre un exceso de +1 km/h: las 1.070 alertas pendientes decían
          crítica y 998 eran leves. Un nivel que es siempre el mismo no
          distingue nada, y entonces no sirve para decidir qué mirar
          primero -- que es para lo único que existe.

          Ofrecerlo igual y no usarlo sería peor que esconderlo: alguien
          lo elegiría y la bandeja mostraría otra cosa.
        -->
        <div v-if="nivelLoDaLaGravedad" class="mt-4" data-prueba="nivel-por-gravedad">
          <p class="sg-lbl">Nivel de la alerta</p>
          <p class="m-0 text-[11px] font-bold text-[#102372]">
            Sale de la gravedad de cada exceso, no se elige acá.
          </p>
          <div class="mt-1.5 flex flex-wrap gap-1.5">
            <span
              v-for="g in gravedades"
              :key="g.id"
              class="rounded-lg bg-[#f8fafc] px-2 py-1 text-[10px] font-bold text-slate-600"
            >
              {{ g.rotulo }} ({{ g.desde }}) →
              <strong :class="CLASE_DE_NIVEL[NIVEL_POR_GRAVEDAD[g.id]]">
                {{ ROTULO_DE_NIVEL[NIVEL_POR_GRAVEDAD[g.id]] }}
              </strong>
            </span>
          </div>
          <p class="m-0 mt-1 text-[10px] font-semibold text-slate-500">
            Así la marca del mapa y el orden de la campana dicen algo: un exceso de
            +34 km/h se mira antes que uno de +2.
          </p>
        </div>

        <template v-else>
          <label class="mt-4 block max-w-[220px]">
            <span class="sg-lbl">Nivel de la alerta</span>
            <select v-model="borrador.nivel" class="sg-in" data-prueba="nivel-regla">
              <option value="informativa">Informativa</option>
              <option value="advertencia">Advertencia</option>
              <option value="critica">Crítica</option>
            </select>
          </label>
          <p class="m-0 mt-1 text-[10px] font-semibold text-slate-500">
            Decide el color en la bandeja. Esta condición no mide una gravedad, así que el
            nivel es lo único que ordena los avisos.
          </p>
        </template>
      </div>

      <!-- ============ 2 · RUIDO Y VIGENCIA ============ -->
      <div v-show="paso === 1">
        <div class="grid gap-3 sm:grid-cols-2">
          <!--
            «CAMBIA DE VALOR» ES INSTANTÁNEO: el episodio dura 0 s, así
            que una duración mínima mayor a cero lo filtraría ENTERO y la
            regla no avisaría nunca. No se esconde nomás: la API lo
            rechaza, porque una regla guardada por otro camino se
            activaría sin emitir nada y nadie sabría por qué.
          -->
          <p
            v-if="esInstantanea"
            data-prueba="sin-duracion-minima"
            class="m-0 rounded-lg border border-[#bfdbfe] bg-[#eff6ff] px-2.5 py-2 text-[10px] font-bold text-[#1e40af] sm:col-span-2"
          >
            «Cambia de valor» es instantáneo, así que no lleva duración mínima: no hay un
            «mientras» que medir. El silencio sí sirve, para no avisar en cada cambio de
            un sensor que oscila.
          </p>

          <!--
            Y HAY TIPOS DONDE LA DURACION MINIMA NO CAMBIA NADA. En cargas
            y caídas lo que decide cuántos avisos salen son los cuatro
            umbrales de `umbrales_informe` --puntos mínimos, ventana y
            ritmo-- que son calibración de la plataforma y se configuran
            en Ajustes avanzados. La duración del episodio no es un
            criterio: una carga dura dos minutos y una caída sospechosa
            puede durar ochenta horas, así que un mínimo filtraría justo
            las cargas, que son el caso que se cuadra contra una factura.

            Lo decide el SERVIDOR (`minimoNoAplica`): un campo que no
            cambia nada es un campo que alguien mueve esperando que cambie
            algo. La API además fuerza el cero.
          -->
          <p
            v-if="minimoNoAplica"
            data-prueba="minimo-no-aplica"
            class="m-0 rounded-lg border border-[#bfdbfe] bg-[#eff6ff] px-2.5 py-2 text-[10px] font-bold text-[#1e40af] sm:col-span-2"
          >
            <!--
              EL MOTIVO NO ES EL MISMO EN LOS DOS TIPOS, aunque el campo
              se esconda igual. En cargas y caídas la duración existe
              --una carga dura dos minutos y una caída sospechosa ochenta
              horas-- y lo que no es es un CRITERIO. Un cruce de geocerca
              no tiene duración: dura cero. Un solo texto diría algo
              falso en uno de los dos, y el que lee está decidiendo si le
              falta configurar algo.
            -->
            {{
              borrador.tipo === "geocerca"
                ? "Un cruce es instantáneo, así que no lleva duración mínima: no hay un «mientras» que medir. El silencio sí sirve, para no repetir por el mismo vehículo cuando entra y sale varias veces."
                : "Esta condición no lleva duración mínima: lo que decide cuántos avisos salen son los umbrales de nivel de la plataforma (puntos mínimos, ventana y ritmo), que se configuran en Ajustes avanzados. El silencio sí sirve, para no repetir por el mismo vehículo."
            }}
          </p>

          <!--
            EL MARGEN DE UNA COMBINADA VA EN SEGUNDOS, y es la diferencia
            con la condición genérica: allá el margen va en la unidad de
            la señal --5 km/h por debajo del límite, 20 cV de voltaje--
            y una combinación mezcla km/h con una entrada digital y con
            estar dentro de un área, así que NO HAY una unidad en la que
            medirlo. La histéresis se mide en lo único que las tres
            clases tienen en común: el tiempo.
          -->
          <label v-if="esCombinada" class="block" data-prueba="margen-combinada">
            <span class="sg-lbl">Margen de salida</span>
            <div class="flex items-center gap-1.5">
              <CampoNumero
                v-model.number="margenCombinadaS"
                :decimales="0"
                min="0"
                :max="combinada.margenMaxS || 3600"
                class="sg-in"
              />
              <span class="text-[11px] font-black text-slate-500">segundos</span>
            </div>
            <span class="mt-1 block text-[10px] font-semibold text-slate-500">
              El episodio no se cierra hasta que la combinación deje de cumplirse por más de
              ese tiempo. Sin margen, un vehículo que marca 3 y 2 km/h alternados deja una
              ristra de episodios cortos, ninguno llega al mínimo y el episodio sostenido
              desaparece entero. Sugerido: {{ combinada.margenSugeridoS || 60 }} s.
            </span>
          </label>

          <label v-if="!esInstantanea && !minimoNoAplica" class="block">
            <span class="sg-lbl">{{ rotuloDelMinimo }}</span>
            <select v-model.number="borrador.duracionMinimaS" class="sg-in" data-prueba="minimo">
              <option v-for="o in opcionesDeMinimo" :key="o.s" :value="o.s">
                {{ o.rotulo }}
              </option>
            </select>
            <!--
              EL PISO SE EXPLICA DONDE SE ELIGE. La API rechaza por debajo
              --no es una sugerencia-- y un rechazo que aparece recién al
              apretar Guardar manda a adivinar cuánto.
            -->
            <p v-if="pisoDelMinimo" class="mt-1 text-[10px] leading-snug text-slate-500">
              Menos de {{ Math.round(pisoDelMinimo / 60) }} minutos no se puede: un equipo
              estacionado reporta cada quince o veinte a propósito, así que por debajo de
              eso saldrían miles de avisos por día de vehículos que están bien.
            </p>
          </label>

          <label class="block">
            <span class="sg-lbl">No repetir por el mismo vehículo antes de</span>
            <select v-model.number="borrador.silencioS" class="sg-in" data-prueba="silencio">
              <option :value="0">Sin silencio</option>
              <option :value="900">15 minutos</option>
              <option :value="1800">30 minutos</option>
              <option :value="3600">1 hora</option>
              <option :value="14400">4 horas</option>
            </select>
          </label>
        </div>

        <p
          class="m-0 mt-2 rounded-lg bg-[#eef2ff] px-2.5 py-2 text-[10px] font-bold text-[#102372]"
        >
          El episodio repetido no hace falta frenarlo: un episodio ya es UN evento con inicio y
          fin. El silencio es para el vehículo que repite — el camión que se excede ocho veces en
          una hora no necesita ocho avisos.
        </p>

        <p class="sg-lbl mt-4">Horario de vigencia</p>
        <p class="m-0 mb-2 text-[10px] font-semibold text-slate-500">
          Se evalúa contra el instante del episodio en hora de Chile, no contra el reloj del
          servidor: un exceso que empezó a las 18:55 y se detectó a las 19:06 cae dentro de una
          vigencia que termina a las 19.
        </p>

        <div class="flex flex-wrap items-end gap-3">
          <label class="block">
            <span class="sg-lbl">Desde</span>
            <CampoHora v-model="borrador.horaDesde" opcional etiqueta="Desde" clase-campo="sg-in w-[64px]" />
          </label>
          <label class="block">
            <span class="sg-lbl">Hasta</span>
            <CampoHora v-model="borrador.horaHasta" opcional etiqueta="Hasta" clase-campo="sg-in w-[64px]" />
          </label>
          <p class="m-0 pb-2 text-[10px] font-semibold text-slate-500">
            Las dos vacías = siempre.
          </p>
        </div>

        <p class="sg-lbl mt-3">Días</p>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="d in DIAS"
            :key="d.id"
            type="button"
            class="h-8 rounded-lg border px-2.5 text-[9px] font-black uppercase tracking-[0.06em] transition"
            :class="
              borrador.diasSemana.includes(d.id)
                ? 'border-[#102372] bg-[#102372] text-white'
                : 'border-[#d8dee8] bg-white text-[#102372] hover:border-[#FF6600]'
            "
            @click="alternarDia(d.id)"
          >
            {{ d.rotulo }}
          </button>
          <span class="self-center text-[10px] font-semibold text-slate-500">
            {{ borrador.diasSemana.length ? "" : "Ninguno marcado = todos" }}
          </span>
        </div>
      </div>

      <!-- ============ 3 · ALCANCE Y ACCIONES ============ -->
      <div v-show="paso === 2">
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="a in ALCANCES"
            :key="a.id"
            type="button"
            :data-prueba="`alcance-${a.id}`"
            class="h-8 rounded-lg border px-3 text-[9px] font-black uppercase tracking-[0.06em] transition"
            :class="
              borrador.alcance === a.id
                ? 'border-[#102372] bg-[#102372] text-white'
                : 'border-[#d8dee8] bg-white text-[#102372] hover:border-[#FF6600]'
            "
            @click="borrador.alcance = a.id"
          >
            {{ a.rotulo }}
          </button>
        </div>

        <!--
          NO HAY ALCANCE POR GRUPO, y no es un olvido: `vehicle_groups`
          tiene 0 filas, asi que el unico alcance que la pantalla vieja
          ofrecia era imposible de configurar. Cuando haya grupos se
          agrega con su migracion.
        -->
        <p class="m-0 mt-1.5 text-[10px] font-semibold text-slate-500">
          Por grupo no se ofrece todavía: no hay ningún grupo de vehículos creado en la
          plataforma, así que sería un alcance imposible de configurar.
        </p>

        <div v-if="borrador.alcance === 'equipos'" class="mt-3">
          <label class="block">
            <span class="sg-lbl">Buscar vehículo</span>
            <input
              v-model="busqueda"
              type="search"
              data-prueba="buscar-vehiculo"
              placeholder="Patente o nombre…"
              class="sg-in"
            />
          </label>

          <p class="m-0 mt-2 text-[10px] font-black uppercase tracking-[0.08em] text-[#FF6600]">
            {{
              borrador.equipos.length === 1
                ? "1 vehículo elegido"
                : `${borrador.equipos.length} vehículos elegidos`
            }}
          </p>

          <div
            class="mt-1.5 max-h-[260px] overflow-auto rounded-lg border border-[#edf1f5] bg-[#f8fafc] p-1.5"
          >
            <label
              v-for="eq in equiposFiltrados"
              :key="eq.id"
              class="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-white"
            >
              <input
                type="checkbox"
                :checked="borrador.equipos.includes(String(eq.id))"
                class="h-3.5 w-3.5 accent-[#FF6600]"
                @change="alternarEquipo(eq.id)"
              />
              <span class="min-w-0 flex-1 truncate text-[11px] font-bold text-[#102372]">
                {{ eq.patente || eq.nombre || eq.id }}
              </span>
              <span v-if="eq.modelo" class="shrink-0 text-[9px] font-semibold text-slate-400">
                {{ eq.modelo }}
              </span>
            </label>
            <p
              v-if="!equiposFiltrados.length"
              class="m-0 py-3 text-center text-[10px] font-bold text-slate-400"
            >
              Ningún vehículo con ese texto.
            </p>
          </div>
        </div>

        <p class="sg-lbl mt-4">Acciones</p>
        <div class="flex flex-col gap-2">
          <label class="flex items-start gap-2">
            <input type="checkbox" checked disabled class="mt-0.5 h-3.5 w-3.5" />
            <span class="text-[11px] font-bold text-[#102372]">
              Registrar el episodio para los informes
              <span class="block text-[10px] font-semibold text-slate-500">
                No se puede apagar: el episodio lo escribe el detector, lo pida una regla o no.
                Una regla no puede hacer que un exceso exista ni que deje de existir.
              </span>
            </span>
          </label>

          <label class="flex items-start gap-2">
            <input
              v-model="borrador.avisaPlataforma"
              type="checkbox"
              data-prueba="avisa-plataforma"
              class="mt-0.5 h-3.5 w-3.5 accent-[#FF6600]"
            />
            <span class="text-[11px] font-bold text-[#102372]">Avisar en la plataforma</span>
          </label>

          <!--
            EL CORREO: NADA MANDA POR DEFECTO (29-10-2026). Se elige acá,
            por regla: aviso inmediato o resumen diario, y a qué usuarios.
            Va en un componente propio y se guarda DESPUÉS de la regla:
            una regla nueva no tiene id hasta entonces, y cambiar a quién
            le llega el aviso no cambia cuántos avisos salen, así que no
            desactiva la regla ni le escribe una versión.
          -->
          <div class="rounded-xl border border-[#d8dee8] bg-white p-3">
            <p class="m-0 mb-2 text-[11px] font-black text-[#102372]">Avisar por correo</p>
            <!--
              EN EL ASISTENTE, APAGADO SE DICE (19-11-2026, decisión del
              usuario): mientras el servidor no mande correos
              (`envioActivo` de `/api/correo/resumen`), la opción se ve
              deshabilitada con el motivo y no se ofrece elegir a quién.
              Sin el componente no se escribe ninguna suscripción; la
              regla se guarda igual (el correo nunca fue parte de su
              cuerpo).
            -->
            <p
              v-if="asistente && correoApagado"
              data-prueba="correo-apagado"
              class="m-0 rounded-lg border border-dashed border-[#d8dee8] bg-[#f8fafc] px-3 py-2 text-[11px] font-semibold text-slate-500"
            >
              No disponible todavía: el envío de correos está apagado en la plataforma. Los
              avisos llegan a la bandeja y a la campana.
            </p>
            <CorreoDeObjeto
              v-else
              ref="correoDeLaRegla"
              objeto="regla"
              :objeto-id="regla.id || ''"
              :empresa-id="empresaId"
            />
          </div>
        </div>

        <!-- ============ APLICAR A DATOS ANTERIORES ============ -->
        <div class="mt-4 rounded-xl border border-[#d8dee8] bg-[#f8fafc] p-3">
          <label class="flex cursor-pointer items-start gap-2">
            <input
              v-model="retroactivo"
              type="checkbox"
              data-prueba="retro-activar"
              :disabled="!puedeRetro"
              class="mt-0.5 h-4 w-4 cursor-pointer accent-[#FF6600]"
            />
            <span class="min-w-0">
              <span class="block text-[11px] font-black text-[#102372]">
                Aplicar también a datos anteriores
              </span>
              <span class="mt-0.5 block text-[10px] font-semibold text-slate-500">
                {{ explicacionRetro }}
              </span>
            </span>
          </label>

          <div v-if="retroactivo && puedeRetro" class="mt-2.5 flex flex-wrap items-end gap-2">
            <label class="block">
              <span class="sg-lbl">Desde</span>
              <CampoFecha
                v-model="retroDesde"
                data-prueba="retro-desde"
                :min="limitesRetro.piso || undefined"
                :max="limitesRetro.tope || undefined"
                class="sg-in"
              />
            </label>

            <p class="m-0 flex-1 text-[10px] font-semibold text-slate-500">
              Se puede ir hasta el <b>{{ fechaCorta(limitesRetro.piso) }}</b>, que es
              {{
                limitesRetro.fuente === "episodios"
                  ? "hasta donde llegan los episodios ya calculados"
                  : "hasta donde llega la telemetría"
              }}. El pase termina el
              <b>{{ fechaCorta(limitesRetro.tope) }}</b>: desde ahí lo cubre el
              cálculo nocturno.
            </p>
          </div>

          <!--
            LA BARRA ES EL ESTADO DEL SERVIDOR, no del navegador: el pase
            vive en `api-tareas` y sobrevive a cerrar la pantalla. Lo que
            se ve acá es lo que dice la tabla.
          -->
          <div
            v-if="trabajoRetro"
            data-prueba="retro-progreso"
            class="mt-3 rounded-lg border border-[#d8dee8] bg-white p-2.5"
          >
            <div class="flex flex-wrap items-center gap-2">
              <span class="sg-chip bg-[#ede9fe] text-[#5b21b6]">Histórico</span>
              <span class="text-[11px] font-black text-[#102372]">
                {{ rotuloDelTrabajo }}
              </span>
              <button
                v-if="trabajoRetro.estado === 'pendiente' || trabajoRetro.estado === 'corriendo'"
                type="button"
                data-prueba="retro-cancelar"
                class="ml-auto h-7 cursor-pointer rounded-lg border border-[#d8dee8] bg-white px-2.5 text-[9px] font-black uppercase tracking-[0.06em] text-slate-500 transition hover:border-[#FF6600] hover:text-[#FF6600]"
                @click="cancelarElPase"
              >
                Cancelar
              </button>
            </div>

            <div class="my-1.5 h-[7px] overflow-hidden rounded-full bg-[#e2e8f0]">
              <div
                class="h-full rounded-full bg-[#FF6600] transition-[width]"
                :style="{ width: `${trabajoRetro.porcentaje}%` }"
              ></div>
            </div>

            <p class="m-0 text-[10px] font-bold text-slate-500">
              {{ trabajoRetro.diasHechos }} de {{ trabajoRetro.diasTotales }} días ·
              {{ trabajoRetro.alertas }} alertas históricas
              <span v-if="trabajoRetro.error" class="text-[#991b1b]">
                · {{ trabajoRetro.error }}
              </span>
            </p>
          </div>
        </div>
      </div>
    </div>

    <!-- ============ LA PREVIA ============ -->
    <div class="border-t border-[#eef2f7] bg-[#f8fafc] px-4 py-3">
      <div class="flex flex-wrap items-center gap-2">
        <div class="min-w-0 flex-[999_1_200px]">
          <p class="sg-eyebrow">Antes de activar</p>
          <p class="m-0 text-[12px] font-black text-[#102372]">Cuántos avisos habría dado</p>
        </div>
        <button
          type="button"
          data-prueba="probar-regla"
          :disabled="probando"
          class="h-8 rounded-lg border border-[#102372] bg-white px-3 text-[9px] font-black uppercase tracking-[0.06em] text-[#102372] transition hover:bg-[#eef2ff] disabled:opacity-40"
          @click="probar"
        >
          {{ probando ? "Midiendo…" : "Probar sobre 30 días" }}
        </button>
      </div>

      <div v-if="resultado" data-prueba="previa-resultado" class="mt-2.5 grid gap-2 sm:grid-cols-4">
        <div class="sg-card">
          <p class="sg-lbl">Sin mínimo ni alcance</p>
          <p class="m-0 mt-0.5 text-[17px] font-black text-[#991b1b]">
            {{ resultado.sinMinimo }}
          </p>
          <p class="m-0 text-[10px] font-semibold text-slate-500">
            avisos en {{ resultado.dias }} {{ resultado.dias === 1 ? "día" : "días" }}
          </p>
        </div>
        <div class="sg-card">
          <p class="sg-lbl">Con lo que pusiste</p>
          <p class="m-0 mt-0.5 text-[17px] font-black text-[#166534]">{{ resultado.avisos }}</p>
          <p class="m-0 text-[10px] font-semibold text-slate-500">
            {{ resultado.porDia }} por día
          </p>
        </div>
        <div class="sg-card">
          <p class="sg-lbl">Vehículos que avisan</p>
          <p class="m-0 mt-0.5 text-[17px] font-black text-[#102372]">
            {{ resultado.vehiculos }}
          </p>
          <p class="m-0 text-[10px] font-semibold text-slate-500">
            de {{ resultado.episodios }} episodios
          </p>
        </div>
        <div class="sg-card">
          <p class="sg-lbl">El más ruidoso</p>
          <p class="m-0 mt-0.5 text-[17px] font-black text-[#102372]">
            {{ resultado.peorVehiculo?.patente || "—" }}
          </p>
          <p class="m-0 text-[10px] font-semibold text-slate-500">
            {{ resultado.peorVehiculo ? `${resultado.peorVehiculo.avisos} de los ${resultado.avisos}` : "sin avisos" }}
          </p>
        </div>
      </div>

      <!--
        LOS EQUIPOS QUE NUNCA REPORTARON. No son alertas --sin un último
        paquete no hay episodio ni clave con que no duplicarlo-- y aun así
        es lo primero que alguien quiere saber al configurar esta
        condición: un equipo que nunca habló está mal dado de alta o mal
        configurado, no se cayó. Decirlo acá es lo que evita que alguien
        espere un aviso que no puede llegar.
      -->
      <p
        v-if="resultado && resultado.nuncaReportaron"
        data-prueba="previa-nunca"
        class="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold leading-snug text-amber-800"
      >
        {{ resultado.nuncaReportaron }}
        {{ resultado.nuncaReportaron === 1 ? "equipo activo nunca reportó" : "equipos activos nunca reportaron" }}:
        esta condición no los va a avisar, porque no tienen un último paquete desde el cual
        contar el silencio. Eso se revisa en el alta del equipo, no acá.
      </p>

      <!--
        CUANTOS EQUIPOS MIDEN NIVEL. Es el número que decide si esta regla
        sirve: de 101 equipos de la flota, 14 reportan nivel de estanque, y
        una previa que dice «2 avisos» sin decir sobre cuántos vehículos se
        lee como que la flota casi no carga combustible.
      -->
      <p
        v-if="resultado && resultado.midenNivel"
        data-prueba="previa-miden-nivel"
        class="mt-2 rounded-lg border border-[#e2e8f0] bg-white px-3 py-2 text-[11px] font-semibold leading-snug text-slate-600"
      >
        {{ resultado.midenNivel.miden }} de {{ resultado.midenNivel.flota }}
        {{ resultado.midenNivel.flota === 1 ? "vehículo mide" : "vehículos miden" }}
        nivel de estanque: esta condición sólo puede avisar de esos. En los demás el equipo
        no manda nivel, y eso se resuelve en el vehículo, no acá.
      </p>

      <!--
        CUANTAS AREAS TIENE LA EMPRESA, Y CUANTAS SON RUTAS. Es el mismo
        número que «14 de 101 vehículos miden nivel»: la previa puede
        decir «0 avisos» porque la regla no sirve o porque la única área
        de la empresa es un círculo de 57 km en el desierto que nadie
        cruzó. Sin este dato las dos cosas se leen igual.
      -->
      <p
        v-if="resultado && resultado.areasDisponibles"
        data-prueba="previa-areas"
        class="mt-2 rounded-lg border border-[#e2e8f0] bg-white px-3 py-2 text-[11px] font-semibold leading-snug text-slate-600"
      >
        La empresa tiene
        <strong>{{ resultado.areasDisponibles.areas }}</strong>
        {{ resultado.areasDisponibles.areas === 1 ? "área" : "áreas" }}
        <template v-if="resultado.areasDisponibles.rutas">
          y {{ resultado.areasDisponibles.rutas }}
          {{ resultado.areasDisponibles.rutas === 1 ? "ruta" : "rutas" }}, que son
          corredores y no avisan entrada ni salida
        </template>
        . Esta condición sólo puede avisar de las áreas elegidas.
      </p>

      <!--
        CUÁNTAS VECES SE CUMPLE CADA EXPRESIÓN, por separado.

        ES EL NÚMERO QUE EXPLICA UN CERO, y sólo esta condición lo
        necesita: una combinada que no avisa nunca puede tener UNA sola
        expresión que no se cumple jamás, y sin esta fila no hay forma de
        saber cuál. Medido en esta flota: 60 de 103 vehículos no mandan
        `digital_input_2`.

        Y «nunca se cumplió» no es lo mismo que «nunca vino»: lo primero
        manda al umbral, lo segundo al vehículo.
      -->
      <div
        v-if="resultado && resultado.porExpresion && resultado.porExpresion.length"
        data-prueba="previa-por-expresion"
        class="mt-2 rounded-lg border border-[#e2e8f0] bg-white px-3 py-2"
      >
        <p class="m-0 text-[10px] font-black uppercase tracking-[0.06em] text-[#102372]">
          Cuántas veces se cumple cada expresión
        </p>
        <div class="mt-1.5 flex flex-col gap-1.5">
          <div
            v-for="(x, i) in resultado.porExpresion"
            :key="i"
            class="flex flex-wrap items-center gap-2"
          >
            <span class="flex-[0_0_200px] truncate text-[11px] font-bold text-[#0f172a]">
              {{ x.texto }}
            </span>
            <div class="h-3.5 min-w-0 flex-[999_1_80px] overflow-hidden rounded bg-[#f1f5f9]">
              <div
                class="h-full"
                :class="x.cumple ? 'bg-[#102372]' : 'bg-[#b45309]'"
                :style="{ width: `${Math.min(100, x.porcentaje)}%` }"
              ></div>
            </div>
            <span
              class="flex-[0_0_170px] text-[10px] font-bold"
              :class="x.cumple ? 'text-slate-600' : 'text-[#9a3412]'"
            >
              {{
                x.cumple
                  ? `en ${x.porcentaje} % · ${x.equipos} ${x.equipos === 1 ? "vehículo" : "vehículos"}`
                  : x.sinDato
                    ? "NUNCA, y en parte sin dato"
                    : "NUNCA se cumplió"
              }}
            </span>
          </div>
        </div>
        <p
          v-if="resultado.porExpresion.some((x) => !x.cumple)"
          class="m-0 mt-1.5 rounded-lg border border-[#fed7aa] bg-[#fff4ec] px-2.5 py-2 text-[10px] font-bold text-[#9a3412]"
        >
          Hay una expresión que no se cumplió ni una vez en el período. Con «coincidir todo»,
          eso es una regla que no puede avisar nunca: o el umbral está fuera de rango, o esos
          vehículos no mandan esa señal -- y eso se resuelve en el vehículo, no acá.
        </p>
      </div>

      <!--
        LAS DOS CUENTAS DEL MARGEN, y es la comparación que hace que un
        cero no se deje puesto: sin ella el margen es un número que nadie
        mira. Las dos salen de detectar sobre LOS MISMOS puntos --leer es
        lo caro, detectar es lo barato-- y pasan por el mismo filtro de
        mínimo, horario y alcance, así que son comparables.
      -->
      <div
        v-if="resultado?.margen?.aplica"
        data-prueba="previa-margen"
        class="mt-2 rounded-lg border border-[#e2e8f0] bg-white px-2.5 py-2"
      >
        <p class="m-0 text-[10px] font-black uppercase tracking-[0.06em] text-[#102372]">
          Lo que ahorra el margen de {{ resultado.margen.margen
            }}{{ resultado.margen.enSegundos ? " s" : "" }}
        </p>
        <p class="m-0 mt-1 text-[11px] font-bold text-slate-600">
          Con margen, <strong class="text-[#166534]">{{ resultado.margen.avisos }}</strong>
          avisos. Sin margen,
          <strong class="text-[#991b1b]">{{ resultado.margen.avisosSinMargen }}</strong
          >.
          <span v-if="resultado.margen.avisosSinMargen > resultado.margen.avisos">
            El margen junta los pedazos de un mismo episodio: sin él, ninguno llega a la
            duración mínima y el episodio largo desaparece.
          </span>
          <span v-else-if="resultado.margen.avisosSinMargen < resultado.margen.avisos">
            Sin margen saldrían menos porque los pedazos no alcanzan el mínimo: los que
            faltan son partes de un episodio que el margen mantiene entero.
          </span>
          <span v-else>
            En estos {{ resultado.dias }} días da lo mismo, así que esta señal no tiembla
            alrededor del umbral. El margen igual queda, para cuando tiemble.
          </span>
        </p>
      </div>

      <!--
        LAS TRES CUENTAS DE LA GRAVEDAD. Mismo molde que el margen y por
        la misma razón: un umbral que no se puede comparar con nada es un
        número que nadie mueve. Las tres salen del MISMO filtro que
        emite, con el mínimo, el alcance y el horario puestos, así que
        son los avisos de verdad y son comparables entre sí.
      -->
      <div
        v-if="resultado?.gravedad"
        data-prueba="previa-gravedad"
        class="mt-2 rounded-lg border border-[#e2e8f0] bg-white px-2.5 py-2"
      >
        <p class="m-0 text-[10px] font-black uppercase tracking-[0.06em] text-[#102372]">
          Lo que cambia el umbral de gravedad
        </p>
        <div class="mt-1 grid gap-1.5 sm:grid-cols-3">
          <p
            v-for="g in gravedades"
            :key="g.id"
            :data-prueba="`previa-gravedad-${g.id}`"
            class="m-0 rounded-lg px-2 py-1.5 text-[10px] font-bold"
            :class="resultado.gravedad.minima === g.id
              ? 'bg-[#eef2ff] text-[#102372]'
              : 'bg-[#f8fafc] text-slate-600'"
          >
            Desde {{ g.rotulo.toLowerCase() }}:
            <strong>{{ resultado.gravedad.avisos[g.id] }}</strong> avisos
          </p>
        </div>
        <p
          v-if="resultado.gravedad.sinGravedad"
          class="m-0 mt-1 text-[10px] font-semibold text-slate-500"
        >
          {{ resultado.gravedad.sinGravedad }} episodios no tienen la gravedad guardada
          --son anteriores a que se calculara-- y pasan con cualquier umbral: lo que no vino
          no puede ser el motivo de callar un aviso.
        </p>
      </div>

      <!--
        LA VENTANA RECORTADA SE DICE. Con limite propio la previa tiene
        que DETECTAR en vez de leer la tabla, y 30 dias de la flota a un
        limite bajo son 1,15 millones de puntos. Se mide la ventana que
        entra en el presupuesto y se dice cual fue: un «por dia» que
        parece de 30 dias y es de 6 es peor que no tenerlo.
      -->
      <p
        v-if="resultado?.recorte"
        data-prueba="previa-recorte"
        class="m-0 mt-2 rounded-lg border border-[#bfdbfe] bg-[#eff6ff] px-2.5 py-2 text-[10px] font-bold text-[#1e40af]"
      >
        Medido sobre los últimos {{ resultado.recorte.diasMedidos }} días y no
        {{ resultado.recorte.diasPedidos }}:
        {{ resultado.limiteKmh ? `a ${resultado.limiteKmh} km/h` : "esta condición" }} hay
        que detectarla, y la ventana completa son
        {{ (resultado.recorte.puntosDeLaVentanaCompleta / 1000).toFixed(0) }} mil lecturas.
        Acotá el alcance para medir más días.
      </p>

      <p
        v-if="resultado && resultado.avisos > 300"
        class="m-0 mt-2 rounded-lg border border-[#fed7aa] bg-[#fff4ec] px-2.5 py-2 text-[10px] font-bold text-[#9a3412]"
      >
        {{ Math.round(resultado.porDia) }} avisos por día es mucho para una bandeja que alguien
        tiene que mirar. Subí la duración mínima o acotá el alcance.
      </p>

      <p v-if="errorPrevia" class="m-0 mt-2 text-[10px] font-bold text-[#991b1b]">
        {{ errorPrevia }}
      </p>
    </div>

    </component>

    <!-- ============ EL PIE, en los tres pasos ============ -->
    <!--
      En el asistente, su pie: Cancelar a la izquierda y Anterior y
      Siguiente a la derecha. GUARDAR VA EN LOS TRES PASOS igual que en el
      panel: el requisito es medir antes de activar, y un botón que hay que
      ir a buscar al último paso se lee como que desde este no se puede.
    -->
    <footer v-if="asistente" class="border-t border-[#d8e0eb] px-6 py-5">
      <p class="wizard-pie-mensaje">{{ mensajeDelPie }}</p>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          data-prueba="cancelar-regla"
          class="inline-flex h-11 min-w-[7.5rem] items-center justify-center rounded-lg border border-[#cfd8e6] bg-white px-5 text-[13px] font-black text-[#102372] transition hover:border-[#ff6600] hover:text-[#ff6600]"
          @click="cancelar"
        >
          Cancelar
        </button>
        <div class="wizard-footer-actions">
          <button v-if="paso > 0" type="button" class="wizard-back" data-prueba="paso-anterior" @click="paso -= 1">
            Anterior
          </button>
          <button v-if="paso < 2" type="button" class="wizard-back" data-prueba="paso-siguiente" @click="paso += 1">
            Siguiente <SvgIcon name="chevron-right" />
          </button>
          <button
            type="button"
            data-prueba="guardar-regla"
            class="wizard-next"
            :disabled="!puedeGuardar || guardando"
            @click="guardarRegla"
          >
            {{ guardando ? "Guardando…" : regla.id ? "Guardar" : "Guardar inactiva" }}
          </button>
        </div>
      </div>
    </footer>
    <footer
      v-else
      class="flex flex-wrap items-center gap-2 border-t border-[#eef2f7] bg-white px-4 py-3"
    >
      <p class="m-0 min-w-0 flex-[999_1_200px] text-[10px] font-semibold text-slate-500">
        {{ mensajeDelPie }}
      </p>

      <button
        type="button"
        data-prueba="cancelar-regla"
        class="h-8 rounded-lg border border-[#d8dee8] bg-white px-3 text-[9px] font-black uppercase tracking-[0.06em] text-slate-500"
        @click="cancelar"
      >
        Cancelar
      </button>
      <button
        type="button"
        data-prueba="guardar-regla"
        :disabled="!puedeGuardar || guardando"
        class="h-8 rounded-lg bg-[#FF6600] px-3.5 text-[9px] font-black uppercase tracking-[0.06em] text-white transition hover:bg-[#e65c00] disabled:cursor-not-allowed disabled:opacity-40"
        @click="guardarRegla"
      >
        {{ guardando ? "Guardando…" : regla.id ? "Guardar" : "Guardar inactiva" }}
      </button>
    </footer>
  </component>
</template>

<script setup>
import CampoFecha from "../ui/CampoFecha.vue"
import CampoHora from "../ui/CampoHora.vue"
import { avisarPedido } from "../../utils/red/pedidoCortado.js"
import CampoNumero from "../ui/CampoNumero.vue"
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue"
import { onBeforeRouteLeave } from "vue-router"

import CorreoDeObjeto from "../correo/CorreoDeObjeto.vue"
import SelectorDeGeocercas from "./SelectorDeGeocercas.vue"
import SelectorDeSenal from "./SelectorDeSenal.vue"
import SvgIcon from "../icons/SvgIcon.vue"
import { iconoDeTipo } from "../../utils/alertas/reglaEnLaLista.js"
import { idsVigilados } from "../../utils/alertas/geocercasSelector.js"
import { fraseDeExcluidos } from "../../utils/correo/correoTextos.js"
import { idDeEquipo } from "../../utils/activos/itineraryAlertUtils.js"
import { useReglasEvento } from "../../composables/reports/useReglasEvento.js"
import {
  cancelarRetroactivo,
  estadoRetroactivo,
  pedirRetroactivo,
  traerCatalogoDeSenales,
  traerGeocercasDeRegla,
  traerSenalesDeEquipo,
} from "../../services/alertas/reglasEventoService.js"

const props = defineProps({
  regla: { type: Object, required: true },
  tipos: { type: Array, default: () => [] },
  equipos: { type: Array, default: () => [] },
  /** Los operadores y los presets, como los manda el catálogo. */
  operadores: { type: Array, default: () => [] },
  presets: { type: Array, default: () => [] },
  /**
   * LAS GRAVEDADES CON SUS CORTES, como las manda el catálogo. Los km/h
   * son calibración de la plataforma (`excesos_velocidad.MODERADO_DESDE`
   * y `GRAVE_DESDE`): escritos acá, el día que cambien el rótulo
   * mentiría.
   */
  gravedades: { type: Array, default: () => [] },
  /**
   * LO DE LA CONDICIÓN COMBINADA, como lo manda el catálogo: los modos,
   * los atajos, los operadores que sirven, el máximo de expresiones, el
   * margen sugerido y las plantillas. Todo eso lo valida el servidor,
   * así que una copia acá ofrecería lo que la API rechaza.
   */
  combinada: { type: Object, default: () => ({}) },
  empresaId: { type: [String, Number], default: "" },
  /** «panel» (Configuración) o «asistente» (la forma de Sebastián). Solo cambia el dibujo. */
  variante: { type: String, default: "panel" },
  /** El envío de correos está apagado (`envioActivo: false` del servidor). Solo lo usa el asistente. */
  correoApagado: { type: Boolean, default: false },
})

const emit = defineEmits(["cancelar", "guardado"])
const asistente = computed(() => props.variante === "asistente")

const { guardar, previa } = useReglasEvento()

const PASOS = ["Qué detectar", "Ruido y vigencia", "Alcance y acciones"]
const DIAS = [
  { id: 1, rotulo: "Lun" },
  { id: 2, rotulo: "Mar" },
  { id: 3, rotulo: "Mié" },
  { id: 4, rotulo: "Jue" },
  { id: 5, rotulo: "Vie" },
  { id: 6, rotulo: "Sáb" },
  { id: 0, rotulo: "Dom" },
]
const ALCANCES = [
  { id: "flota", rotulo: "Toda la flota" },
  { id: "equipos", rotulo: "Una lista de vehículos" },
]

/*
 * EL LIMITE DE LA REGLA. Las dos orillas son las mismas que valida la
 * API (`reglas_evento.LIMITE_PROPIO_MIN/MAX`) y estan escritas por el
 * mismo motivo que ahi: debajo de 20 km/h cualquier vehiculo en
 * movimiento esta excedido, y arriba de 150 la regla no puede disparar
 * nunca -- la lectura mas alta de la flota en 30 dias es 147 km/h.
 *
 * La pantalla AVISA y la API RECHAZA. Repetir el rango aca es para que
 * el aviso llegue antes de apretar Guardar, no para decidirlo: el que
 * decide es el servidor.
 */
const MODOS_DE_LIMITE = [
  {
    id: "tipo",
    rotulo: "El límite de cada tipo de vehículo",
    nota: "Camión 90, bus 100, auto 120. El de Configuración → Límites.",
  },
  {
    id: "propio",
    rotulo: "Un límite propio de esta regla",
    nota: "El mismo número para todos los vehículos del alcance.",
  },
]
const LIMITE_MIN = 20
const LIMITE_MAX = 150
const LIMITE_SUGERIDO = 80

/*
 * ── LA CONDICIÓN DE SEÑAL ──────────────────────────────────────────
 *
 * TRES COSAS QUE NO SE DECIDEN ACÁ, y es a propósito:
 *
 *   1. **qué operadores hay y cuáles llevan margen**: viene del catálogo
 *      (`detector_senal.OPERADORES_CON_MARGEN`), porque es el detector el
 *      que decide dónde la histéresis significa algo;
 *   2. **el margen sugerido de cada señal**: lo calcula el servidor con
 *      la unidad del diccionario del modelo de ESE equipo. El mismo
 *      nombre llega con escalas distintas según el modelo, así que una
 *      tabla acá sería una segunda verdad;
 *   3. **los presets**: viven en el motor (`reglas_evento.PRESETS_DE_SENAL`)
 *      y los valida `test_reglas_evento.py`. Un preset escrito en la
 *      pantalla puede dejar de validar y nadie se entera hasta que
 *      alguien lo aprieta.
 */
const paso = ref(0)
const busqueda = ref("")
const equipoDeSenales = ref("")
const senales = ref(null)
const cargandoSenales = ref(false)
const errorSenales = ref("")
const presetElegido = ref("")
const probando = ref(false)
const guardando = ref(false)
const resultado = ref(null)
const errorPrevia = ref("")
const errorGuardar = ref("")
const correoDeLaRegla = ref(null)

const borrador = reactive({ ...props.regla, equipos: [...(props.regla.equipos || [])] })

const modoDeLimite = ref(props.regla.parametros?.limite === "propio" ? "propio" : "tipo")
const limitePropio = ref(Number(props.regla.parametros?.limite_kmh) || LIMITE_SUGERIDO)

/*
 * «LEVE» ES EL VALOR POR DEFECTO Y SIGNIFICA TODAS. Una regla que ya
 * existe no tiene la clave --el servidor no la escribe cuando vale
 * «leve», para que `parametros` no cambie y no la desactive al
 * editarla-- así que la ausencia se lee como «leve».
 */
const gravedadMinima = ref(props.regla.parametros?.gravedad_minima || "leve")

/*
 * ── LAS GEOCERCAS DE UNA REGLA ─────────────────────────────────────
 *
 * El catálogo de áreas se pide APARTE y no viene con los tipos: depende
 * de la empresa, cambia cuando alguien dibuja una geocerca, y las otras
 * nueve condiciones no lo necesitan. Es el mismo criterio que el panel
 * de señales, que se pide por equipo.
 *
 * EL TOPE Y LOS MOMENTOS LOS MANDA EL SERVIDOR (`GEOCERCAS_MAX`,
 * `MOMENTOS_DE_GEOCERCA`): los valida `_parametros_de_geocerca`, así que
 * una copia acá ofrecería lo que la API rechaza. Las listas de abajo son
 * el respaldo para antes de que la respuesta llegue.
 */
const MOMENTOS_RESPALDO = [
  { id: "entrada", rotulo: "Cuando entra" },
  { id: "salida", rotulo: "Cuando sale" },
  { id: "ambas", rotulo: "Entrada y salida" },
]
// EL RESPALDO para mientras el catálogo no llegó, como `CON_MARGEN`:
// los que mandan son los del servidor (`reglas_evento.AREAS_MAX`).
const AREAS_MAX_RESPALDO = 1000
const RUTAS_MAX_RESPALDO = 25

/*
 * EL TIEMPO FUERA DEL CORREDOR, en opciones y no en un campo libre: los
 * valores que importan son pocos y la medición dice cuáles. El cero se
 * OFRECE --«avisar en cuanto se sale»-- porque para un corredor corto y
 * un solo vehículo puede ser lo que alguien quiere; lo que no puede
 * pasar es que quede en cero sin que nadie lo haya elegido, y para eso
 * está el sugerido.
 */
const OPCIONES_FUERA = [
  { s: 0, rotulo: "En cuanto se sale" },
  { s: 60, rotulo: "1 minuto" },
  { s: 120, rotulo: "2 minutos" },
  { s: 300, rotulo: "5 minutos" },
  { s: 600, rotulo: "10 minutos" },
  { s: 1800, rotulo: "30 minutos" },
  { s: 3600, rotulo: "1 hora" },
]

/*
 * EL CATALOGO DE SEÑALES DE LA FLOTA. Se pide UNA vez al elegir un tipo
 * que lo necesita, y no al abrir el editor: cuesta ~1 s --mira una
 * muestra de la telemetría de los 30 días-- y las reglas de exceso,
 * ralentí o geocerca no lo usan.
 */
const catalogoDeSenales = ref(null)
const cargandoCatalogo = ref(false)

const traerCatalogo = async () => {
  if (catalogoDeSenales.value || cargandoCatalogo.value) return

  cargandoCatalogo.value = true
  try {
    catalogoDeSenales.value = await traerCatalogoDeSenales(props.empresaId)
  } catch (e) {
    // Sin catálogo el panel cae en su forma vieja --elegir un vehículo--
    // en vez de quedar vacío: lo que no se puede es no poder elegir.
    errorSenales.value = e?.message || "No se pudo leer el catálogo de señales"
  } finally {
    cargandoCatalogo.value = false
  }
}

const catalogoDeAreas = ref(null)
const cargandoAreas = ref(false)
const errorAreas = ref("")

const momentoElegido = ref(props.regla.parametros?.cuando || "entrada")
const geocercasElegidas = ref(
  (props.regla.parametros?.geocercas || []).map((g) => Number(g)),
)
const gruposElegidos = ref((props.regla.parametros?.grupos || []).map((g) => Number(g)))

const areasDeLaEmpresa = computed(() => catalogoDeAreas.value?.areas || [])
const rutasDeLaEmpresa = computed(() => catalogoDeAreas.value?.rutas || [])
const gruposDeLaEmpresa = computed(() => catalogoDeAreas.value?.grupos || [])
const todasLasGeocercas = computed(() => [
  ...areasDeLaEmpresa.value,
  ...rutasDeLaEmpresa.value,
])

/*
 * UNA REGLA ES DE ÁREAS O DE RUTAS, NO DE LAS DOS.
 *
 * No es una restricción de la pantalla: la API la rechaza, y por un
 * motivo que se ve en los textos. De un ÁREA se entra y se sale; de una
 * RUTA el vehículo SE SALE del corredor y después vuelve, y eso se
 * filtra por cuánto tiempo estuvo fuera y cuánto se alejó del eje -- dos
 * cosas que en un área no significan nada. Una regla mezclada tendría
 * que decir dos cosas en la misma frase.
 *
 * HASTA EL 28-10-2026 LA CLASE SE DEDUCÍA de la primera que se marcaba y
 * la otra se escondía. **Con GRUPOS eso no alcanza**: un grupo es una
 * bolsa que puede tener las dos cosas, así que si la clase saliera de lo
 * que el grupo contiene hoy, agregarle una ruta a un grupo de bodegas
 * convertiría la regla en otra cosa sin que nadie la toque. Ahora está
 * ESCRITA en `parametros.clase` y el servidor la valida.
 *
 * SE DEDUCE UNA SOLA VEZ, al abrir una regla vieja: las de antes de hoy
 * no la tienen, y lo que mira ya lo dicen sus geocercas.
 */
const claseDeGeocercas = ref(
  props.regla.parametros?.clase ||
    ((props.regla.parametros?.geocercas || []).length &&
    !(props.regla.parametros?.grupos || []).length
      ? null
      : "areas"),
)
const deRutas = computed(() => claseDeGeocercas.value === "rutas")

/*
 * CUÁNTAS VIGILA HOY, exacto: la unión de las elegidas una por una y las
 * de los grupos, sin contar dos veces la que está en las dos cosas. El
 * endpoint manda a qué grupos pertenece cada geocerca justamente para
 * que este número no tenga que aproximar -- es el que se compara contra
 * el tope.
 */
const geocercasVigiladas = computed(
  () =>
    idsVigilados({
      geocercas: todasLasGeocercas.value,
      elegidas: geocercasElegidas.value,
      gruposElegidos: gruposElegidos.value,
      clase: claseDeGeocercas.value || "areas",
    }).size,
)

const momentosDeGeocerca = computed(() =>
  (deRutas.value
    ? catalogoDeAreas.value?.momentosDeRuta
    : catalogoDeAreas.value?.momentos) || MOMENTOS_RESPALDO,
)
/*
 * EL TOPE ES DISTINTO POR TIPO desde el 28-10-2026, y el servidor manda
 * los dos. Una RUTA cuesta 34 veces un área --no por el test de adentro
 * sino por el muestreo de la distancia al eje, que el índice espacial no
 * ayuda-- así que con doscientas una sola regla se lleva el 28 % de un
 * procesador. Las áreas pasaron de 25 a 1.000.
 */
const maximoDeGeocercas = computed(() => {
  const c = catalogoDeAreas.value
  const tope = deRutas.value
    ? Number(c?.maximoRutas) || RUTAS_MAX_RESPALDO
    : Number(c?.maximoAreas) || Number(c?.maximo) || AREAS_MAX_RESPALDO

  return tope
})

/*
 * LOS DOS CORTES DE UNA EXCURSIÓN DE RUTA, con el valor que la medición
 * del servidor sugiere. Vienen del motor: el día que alguien remida las
 * excursiones, el sugerido cambia solo.
 */
const EXCURSION_RESPALDO = { minimoFueraS: 300, distanciaEjeM: 500 }
const excursion = computed(() => catalogoDeAreas.value?.excursion || EXCURSION_RESPALDO)

const minimoFueraS = ref(props.regla.parametros?.minimo_fuera_s ?? null)
const distanciaEjeM = ref(props.regla.parametros?.distancia_eje_m ?? null)

/*
 * SE PONEN LOS SUGERIDOS AL ELEGIR LA PRIMERA RUTA, y no al abrir el
 * editor: con los campos en cero una regla de ruta daría 90 avisos por
 * día --medido-- y el cero se deja puesto porque nadie sabe qué poner.
 * Es la misma decisión que el margen de salida de la condición genérica,
 * que la API además RECHAZA en cero.
 */
watch(deRutas, (esRuta) => {
  if (!esRuta) {
    minimoFueraS.value = null
    distanciaEjeM.value = null
    return
  }
  if (minimoFueraS.value === null) minimoFueraS.value = excursion.value.minimoFueraS
  if (distanciaEjeM.value === null) distanciaEjeM.value = excursion.value.distanciaEjeM
})

/*
 * LAS DOS ORILLAS, avisadas antes de apretar Guardar. La API RECHAZA las
 * dos: una regla de geocerca SIN geocercas no es «todas» --no dejaría
 * pasar nada y nadie sabría por qué-- y arriba del tope la bandeja deja
 * de poder leerse, porque cada alerta diría otro lugar.
 */
const avisoDeGeocercas = computed(() => {
  if (borrador.tipo !== "geocerca") return ""
  if (!areasDeLaEmpresa.value.length && !rutasDeLaEmpresa.value.length) return ""

  const n = geocercasVigiladas.value

  if (!geocercasElegidas.value.length && !gruposElegidos.value.length) {
    return "Hay que elegir al menos una geocerca o un grupo: una regla sin ninguna de las dos cosas no avisa de nada."
  }
  /*
   * UN GRUPO VACÍO HOY NO ES UN ERROR, Y SE DICE: el grupo existe y
   * mañana puede tener diez. Lo que no puede pasar es que la regla quede
   * activa sin avisar y nadie sepa por qué, así que el aviso lo nombra.
   */
  if (!n) {
    return gruposElegidos.value.length
      ? "Los grupos elegidos no tienen ninguna geocerca de esta clase hoy, así que la regla no avisaría de nada. Se les agregan geocercas en Flota → Geocercas, y la regla se amplía sola."
      : "Hay que elegir al menos una geocerca o un grupo: una regla sin ninguna de las dos cosas no avisa de nada."
  }
  if (n > maximoDeGeocercas.value) {
    return deRutas.value
      ? `Son ${n} rutas y el máximo es ${maximoDeGeocercas.value}. Una ruta se mide mientras el vehículo está fuera del corredor, y eso cuesta 34 veces más que un área: con doscientas, una sola regla se lleva el 28 % de un procesador. Mejor varias reglas.`
      : `Son ${n} áreas y el máximo es ${maximoDeGeocercas.value}: con tantas, cada alerta dice otro lugar y la bandeja deja de poder leerse. Mejor varias reglas.`
  }

  return ""
})

/*
 * EL AVISO QUE LA MEDICIÓN HIZO NECESARIO.
 *
 * Los dos cortes sacan el ruido --89,9 avisos por día pasan a 70,1-- y
 * NO sacan el volumen, porque el volumen no es ruido: son 27 o 28
 * vehículos cruzando cada corredor. La mediana por par ruta/vehículo es
 * 5 excursiones en 7 días, así que una regla de UNA ruta sobre LOS
 * VEHÍCULOS QUE LA HACEN da del orden de 0,7 avisos por día y la misma
 * regla sobre la flota entera da 70.
 *
 * La palanca es el ALCANCE, y si la pantalla no lo dice, alguien activa
 * la regla sobre toda la flota y la bandeja se llena. Se dice acá, al
 * lado de la ruta, y no en el paso 3: acá es donde se está decidiendo.
 */
const avisoDelAlcanceDeRuta = computed(
  () => borrador.tipo === "geocerca" && deRutas.value && borrador.alcance === "flota",
)

/*
 * SE PIDEN AL ELEGIR EL TIPO, y una sola vez: el catálogo no cambia
 * mientras alguien escribe una regla. Si falla, el selector lo DICE en
 * vez de quedar vacío -- un selector vacío se lee como «esta empresa no
 * tiene geocercas», que es otra cosa.
 */
const traerAreas = async () => {
  if (catalogoDeAreas.value || cargandoAreas.value) return

  cargandoAreas.value = true
  errorAreas.value = ""

  try {
    catalogoDeAreas.value = await traerGeocercasDeRegla(props.empresaId)
  } catch (e) {
    errorAreas.value = e?.message || "No se pudieron leer las geocercas de la empresa"
  } finally {
    cargandoAreas.value = false
  }
}

watch(
  () => borrador.tipo,
  (t) => {
    // LA COMBINADA PIDE LAS DOS COSAS: puede tener expresiones de
    // geocerca y de señal en la misma regla.
    if (t === "geocerca" || t === "combinada") traerAreas()
    if (t === "senal_umbral" || t === "combinada") traerCatalogo()
  },
  { immediate: true },
)


/*
 * ── EL PASE RETROACTIVO ────────────────────────────────────────────
 *
 * Lo corre `api-tareas` y la pantalla lo sigue. Tres cosas que no son
 * obvias:
 *
 *   1. SE PIDE DESPUES DE GUARDAR. El pase necesita el id de la regla y
 *      su version, y una regla nueva no tiene ninguno de los dos hasta
 *      que el servidor la escribe.
 *   2. LOS LIMITES DEL CALENDARIO LOS DA EL SERVIDOR, y dependen del
 *      limite de la regla: con el limite del tipo se leen EPISODIOS, que
 *      sobreviven al archivado de la telemetria, asi que se llega mas
 *      atras que con un limite propio, que tiene que detectar.
 *   3. LA BARRA ES EL ESTADO DE LA TABLA, no del navegador: cerrar la
 *      pantalla no para el pase, y volver a abrirla lo encuentra.
 */
const retroactivo = ref(false)
const retroDesde = ref("")
const limitesRetro = ref({ piso: "", tope: "", fuente: "episodios" })
const trabajoRetro = ref(null)
let relojRetro = null

// Mientras la regla no exista no hay a que aplicarle nada hacia atras.
const puedeRetro = computed(() => Boolean(borrador.id))

const explicacionRetro = computed(() => {
  if (!puedeRetro.value) {
    return "Se puede pedir una vez que la regla esté guardada: el pase necesita su id."
  }

  return (
    "Calcula qué habría avisado esta regla en el período que elijas. Esas alertas " +
    "se ven en el mapa, el itinerario y los informes, y NO piden atención: no " +
    "entran en «sin atender» ni en la campana."
  )
})

const fechaCorta = (iso) => {
  const texto = String(iso || "")

  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return "—"

  const [a, m, d] = texto.split("-")

  return `${d}-${m}-${a}`
}

const ROTULO_DE_ESTADO = {
  pendiente: "En cola",
  corriendo: "Calculando",
  listo: "Listo",
  error: "Falló",
  cancelado: "Cancelado",
}

const rotuloDelTrabajo = computed(() => {
  const t = trabajoRetro.value

  if (!t) return ""

  return `${ROTULO_DE_ESTADO[t.estado] || t.estado} · ${fechaCorta(t.desde)} a ${fechaCorta(t.tope || t.hasta)}`
})

const traerEstadoRetro = async () => {
  if (!borrador.id) return

  try {
    const r = await estadoRetroactivo(borrador.id)

    limitesRetro.value = { piso: r.piso, tope: r.tope, fuente: r.fuente }
    trabajoRetro.value = r.trabajo

    if (!retroDesde.value && r.piso) retroDesde.value = r.piso

    /*
     * SE PREGUNTA MIENTRAS CORRE Y NO SIEMPRE. Un reloj que sigue
     * andando con el pase terminado es una consulta por segundo que no
     * dice nada nuevo.
     */
    const vivo = r.trabajo && ["pendiente", "corriendo"].includes(r.trabajo.estado)

    if (vivo && relojRetro === null) {
      relojRetro = setInterval(traerEstadoRetro, 1500)
    } else if (!vivo && relojRetro !== null) {
      clearInterval(relojRetro)
      relojRetro = null
    }
  } catch (e) {
    avisarPedido("[regla] estado del pase retroactivo:", e)
  }
}

const cancelarElPase = async () => {
  try {
    trabajoRetro.value = await cancelarRetroactivo(borrador.id)
  } catch (e) {
    avisarPedido("[regla] cancelar el pase:", e)
  }
}

onMounted(traerEstadoRetro)
onBeforeUnmount(() => {
  if (relojRetro !== null) clearInterval(relojRetro)
  relojRetro = null
})

/*
 * EL PANEL PIDE `{ deviceId, vehiculo, modelo }` y la lista de la regla
 * viene con la forma del ADAPTADOR DE ACTIVOS. Se adapta acá en vez de
 * cambiar el panel: el panel ya lo usa el editor de scripts con esa
 * forma, y dos formas en el mismo componente se separan solas.
 *
 * ── EL BUG DEL 27-10-2026, Y POR QUÉ ERA SILENCIOSO ────────────────
 *
 * Esto decía `deviceId: e.id ?? e.deviceId` y `vehiculo: e.patente ||
 * e.nombre`, y los dos campos estaban mal:
 *
 *   `e.id` es `"asset-6"`, no el `device_id`. El endpoint pide un
 *   entero, así que elegir un vehículo daba **«Input should be a valid
 *   integer, unable to parse string as an integer»** y el panel quedaba
 *   vacío: en la combinada, «Elegir del panel» no mostraba nada. Y
 *   `e.deviceId` tampoco sirve --en esta plataforma es el IMEI-- que es
 *   exactamente lo que `idDeEquipo` existe para evitar desde el
 *   22-10-2026, cuando el mismo error dejó el itinerario sin alertas.
 *   Ahí no dio error: dio CERO. Acá dio un 422, que es la versión
 *   ruidosa del mismo error.
 *
 *   `e.nombre` no existe en un activo: la API manda `vehiculo`, `name` y
 *   `nombrePantalla`. Y `patente` está en NULL en los 103 equipos de
 *   producción, así que el rótulo caía en el respaldo y el selector
 *   decía **«Equipo asset-6»** -- que de paso es lo que delató el id.
 *
 * Se usa `idDeEquipo`, que ya está probada y vive en un solo lugar.
 */
const equiposDelPanel = computed(() =>
  props.equipos
    .map((e) => ({
      deviceId: idDeEquipo(e),
      vehiculo: e.vehiculo || e.name || e.nombrePantalla || e.patente
        || e.nombre || `Equipo ${idDeEquipo(e) || "?"}`,
      modelo: e.modelo || e.trackerModel,
    }))
    // Un activo sin `device_id` no se puede consultar: ofrecerlo sería
    // ofrecer una opción que devuelve un 422.
    .filter((e) => e.deviceId),
)

const elegirEquipoDeSenales = async (id) => {
  equipoDeSenales.value = String(id || "")
  senales.value = null
  errorSenales.value = ""

  if (!equipoDeSenales.value) return

  cargandoSenales.value = true

  try {
    senales.value = await traerSenalesDeEquipo(equipoDeSenales.value, props.empresaId)
  } catch (e) {
    errorSenales.value = e?.message || "No se pudieron leer las señales de ese vehículo"
  } finally {
    cargandoSenales.value = false
  }
}

/*
 * ── LA CONDICIÓN COMBINADA ─────────────────────────────────────────
 *
 * Varias expresiones en una sola regla. Lo que NO se decide acá, y es la
 * mayor parte:
 *
 *   1. **qué clases de expresión hay y qué operadores sirven**: viene del
 *      catálogo (`combinada.clases`, `combinada.operadores`), y ahí
 *      falta `cambia` a propósito -- es instantáneo, así que combinado
 *      con «Y» pediría que el valor cambie en el mismo instante en que
 *      otra cosa se sostiene;
 *   2. **el máximo de expresiones y el margen sugerido**: los valida
 *      `_parametros_de_combinada`, así que una copia acá ofrecería lo
 *      que el servidor rechaza;
 *   3. **las plantillas**: viven en el motor y las corre
 *      `test_reglas_evento.py`. Dos de las tres nacen incompletas --les
 *      falta la geocerca-- porque no sabemos cuál es su patio, y poner
 *      una cualquiera sería peor que dejarla vacía.
 */
const combinada = computed(() => props.combinada || {})
const modoCombinada = ref(props.regla.parametros?.modo || "todo")
const margenCombinadaS = ref(
  props.regla.parametros?.margen_salida_s ?? null,
)
const expresiones = ref(
  (props.regla.parametros?.expresiones || []).map((e) => ({ ...e })),
)
const maximoExpresiones = computed(
  () => Number(combinada.value.maximo) || 6,
)
const esCombinada = computed(() => borrador.tipo === "combinada")

const CLASES_RESPALDO = [
  { id: "geocerca", rotulo: "Geocerca" },
  { id: "velocidad", rotulo: "Velocidad" },
  { id: "ignicion", rotulo: "Ignición" },
  { id: "senal", rotulo: "Señal o variable" },
]

/*
 * LAS CUATRO OPCIONES DE «QUÉ», que son dos clases: la velocidad y la
 * ignición son expresiones de SEÑAL con el nombre puesto. En la pantalla
 * son atajos --no hay que pasar por el panel y no fuerzan la lectura del
 * jsonb-- y en el detector no son un caso aparte.
 */
const QUES = computed(() => {
  const atajos = (combinada.value.atajos || []).map((a) => ({
    id: a.id, rotulo: a.rotulo, senal: a.senal, unidad: a.unidad,
    // LA CLASE Y EL OPERADOR POR DEFECTO VIENEN DEL MOTOR: la ignición
    // es DIGITAL --una columna booleana-- así que su expresión nace con
    // los dos botones y no con un campo de número.
    clase: a.clase, operador: a.operador, operadores: a.operadores,
  }))

  if (!atajos.length) return CLASES_RESPALDO

  return [
    { id: "geocerca", rotulo: "Geocerca" },
    ...atajos,
    { id: "senal", rotulo: "Señal o variable" },
  ]
})

/*
 * LA CLASE DE UNA EXPRESIÓN (28-10-2026). Es la misma pregunta que en la
 * condición de una sola señal y se contesta igual: del catálogo, por
 * nombre. Un atajo la trae puesta, porque el motor ya la declara.
 */
const claseDeExpresion = (e) => {
  if (!e || e.que === "geocerca") return "geocerca"

  const atajo = (combinada.value.atajos || []).find((a) => a.id === e.que)
  if (atajo?.clase) return atajo.clase

  const fila = (catalogoDeSenales.value?.senales || [])
    .find((x) => x.nombre === e.senal)

  return fila?.clase || "numerica"
}

const operadoresDeExpresion = (e) => {
  const clase = claseDeExpresion(e)
  const atajo = (combinada.value.atajos || []).find((a) => a.id === e?.que)
  const fila = (catalogoDeSenales.value?.senales || [])
    .find((x) => x.nombre === e?.senal)
  const ids = atajo?.operadores || fila?.operadores
    || OPERADORES_POR_CLASE[clase] || []

  // `cambia` NO ENTRA en una combinada: es instantáneo, así que con «Y»
  // pediría que el valor cambie en el mismo instante en que otra cosa se
  // sostiene. Lo decide el catálogo (`combinada.operadores`) y esto lo
  // respeta.
  const admitidos = combinada.value.operadores
  return ids
    .filter((id) => !admitidos || admitidos.includes(id))
    .map((id) => props.operadores.find((o) => o.id === id) || { id, rotulo: id })
}

const estadosDeExpresion = (e) => operadoresDeExpresion(e).filter((o) => o.estado)

/** Si la ficha dice que esa entrada es la puerta, los botones lo dicen. */
const puertaDeExpresion = (e) => (catalogoDeSenales.value?.senales || [])
  .find((x) => x.nombre === e?.senal)?.puerta || null

const rotuloDeEstadoDeExpresion = (e, o) =>
  (puertaDeExpresion(e)?.equipos ? o.estadoPuerta : o.estado) || o.rotulo

const elegirEstadoDeExpresion = (i, id) => {
  const e = expresiones.value[i]
  if (!e) return

  const puerta = puertaDeExpresion(e)
  expresiones.value[i] = {
    que: e.que, senal: e.senal, etiqueta: e.etiqueta, unidad: e.unidad,
    operador: id,
    ...(puerta?.equipos ? { puerta: true } : {}),
  }
}

const agregarExpresion = () => {
  if (expresiones.value.length >= maximoExpresiones.value) return
  expresiones.value.push({ que: "velocidad", operador: "menor", valor: 3,
                           unidad: "km/h", senal: "speed" })
}

const quitarExpresion = (i) => {
  expresiones.value.splice(i, 1)
}

/*
 * AL CAMBIAR EL «QUÉ» SE LIMPIA LO QUE NO APLICA. Sin esto, una
 * expresión que pasó de velocidad a geocerca se llevaría el operador y
 * el valor, y el servidor los descarta igual -- pero `parametros` está
 * en `CAMPOS_QUE_DESACTIVAN`, así que esa basura desactivaría la regla
 * por un cambio que no mueve ningún aviso.
 */
const cambiarQue = (i, que) => {
  const atajo = (combinada.value.atajos || []).find((a) => a.id === que)

  if (que === "geocerca") {
    expresiones.value[i] = { que, donde: "dentro", geocerca: null }
  } else if (atajo) {
    // EL OPERADOR Y SI LLEVA VALOR LOS DECIDE LA CLASE DEL ATAJO, que
    // viene del motor: la ignición es digital, así que nace en «está
    // activa» y SIN valor. Antes se escribía `igual 1`, que funciona
    // --`_num(true)` es 1-- y se lee como un umbral sobre algo que no
    // tiene umbral.
    const op = atajo.operador || "menor"
    expresiones.value[i] = {
      que, senal: atajo.senal, unidad: atajo.unidad, operador: op,
      ...(SIN_VALOR.includes(op) ? {} : { valor: 3 }),
    }
  } else {
    expresiones.value[i] = { que: "senal", operador: "mayor", valor: null }
  }
}

const aplicarPlantilla = (pl) => {
  borrador.tipo = "combinada"
  modoCombinada.value = pl.parametros.modo
  margenCombinadaS.value = pl.parametros.margen_salida_s
  /*
   * LA SEÑAL DE UN ATAJO SE COMPLETA COMO AL ELEGIRLO A MANO (19-11-2026).
   * La plantilla trae `que: "velocidad"` sin `senal`, y el control de la
   * pantalla pedia la señal: «Ralentí» y «Fuera de zona con motor» no se
   * podian guardar nunca («la expresión 1 no tiene señal elegida»). Lo
   * encontro `reglas_previa.mjs`, que recorre cada tipo en las dos
   * pantallas. `cambiarQue` ya lo hacia; la plantilla no.
   */
  expresiones.value = pl.parametros.expresiones.map((e) => {
    const atajo = (combinada.value.atajos || []).find((a) => a.id === e.que)
    return {
      ...e,
      ...(atajo ? { senal: e.senal ?? atajo.senal, unidad: e.unidad ?? atajo.unidad } : {}),
      geocerca: e.que === "geocerca" ? null : e.geocerca,
    }
  })
  borrador.duracionMinimaS = pl.duracionMinimaS ?? borrador.duracionMinimaS
  borrador.nivel = pl.nivel || borrador.nivel
  if (!borrador.nombre.trim()) borrador.nombre = pl.rotulo
  // LA QUE NECESITA UNA GEOCERCA la nombra el pie: la API rechaza la
  // regla hasta que se elija.
}

/*
 * LAS DOS ORILLAS DE UNA COMBINADA, avisadas antes de apretar Guardar.
 * La API rechaza las mismas: una combinada sin expresiones no puede
 * avisar de nada, dos iguales no cambian ningún aviso, y una expresión a
 * medias dejaría la regla activa sin emitir.
 */
const avisoDeCombinada = computed(() => {
  if (!esCombinada.value) return ""

  const n = expresiones.value.length

  if (!n) return "Hay que escribir al menos una expresión: una condición combinada sin expresiones no avisa de nada."
  if (n > maximoExpresiones.value) {
    return `Son ${n} expresiones y el máximo es ${maximoExpresiones.value}: un aviso que nombra más condiciones que eso no se puede leer.`
  }

  for (const [i, e] of expresiones.value.entries()) {
    if (e.que === "geocerca") {
      // UNA DE LAS DOS, Y NO LAS DOS: la API rechaza una expresión que
      // nombre una geocerca Y un grupo, porque son dos condiciones.
      if (e.geocerca == null && e.grupo == null) {
        return `La expresión ${i + 1} no tiene geocerca ni grupo elegido.`
      }
      if (e.geocerca != null && e.grupo != null) {
        return `La expresión ${i + 1} nombra una geocerca y un grupo: son dos condiciones, y una combinada sabe tener dos.`
      }
      continue
    }
    if (!e.senal) return `La expresión ${i + 1} no tiene señal elegida: se elige en «Elegir del panel».`
    if (!e.operador) return `La expresión ${i + 1} no tiene operador.`
    if (claseDeExpresion(e) === "texto") {
      return `La expresión ${i + 1} usa una señal que llega como texto, y una condición compara números.`
    }
    if (!operadoresDeExpresion(e).some((o) => o.id === e.operador)) {
      return `La expresión ${i + 1} tiene una condición que no sirve para esa señal.`
    }
    // UN ESTADO NO PIDE VALOR: el estado es el operador.
    if (!SIN_VALOR.includes(e.operador) && vacio(e.valor)) {
      return `La expresión ${i + 1} no tiene valor.`
    }
    if (e.operador === "entre"
        && (e.valor2 === null || e.valor2 === undefined || e.valor2 === "")) {
      return `La expresión ${i + 1} necesita los dos valores del rango.`
    }
  }

  // LA FIRMA LLEVA EL GRUPO APARTE DE LA GEOCERCA: son ids de dos
  // tablas, así que «dentro de 9» y «dentro del grupo 9» no son la misma
  // expresión y no se pueden confundir. Es la misma firma que el motor.
  const firmas = expresiones.value.map((e) => JSON.stringify([
    e.que, e.senal || "", e.operador || "", e.valor ?? "", e.valor2 ?? "",
    e.geocerca ?? "", e.grupo ?? "", e.donde || "",
  ]))
  if (new Set(firmas).size !== firmas.length) {
    return "Hay dos expresiones iguales: repetir una no cambia ningún aviso."
  }

  return ""
})

/*
 * EL MARGEN SUGERIDO SE PONE AL ELEGIR EL TIPO, no al abrir el editor:
 * con el campo en cero, un valor que oscila alrededor del umbral deja
 * una ristra de episodios cortos y el sostenido DESAPARECE.
 */
watch(esCombinada, (es) => {
  if (!es) return
  if (margenCombinadaS.value === null) {
    margenCombinadaS.value = Number(combinada.value.margenSugeridoS) || 60
  }
  if (!expresiones.value.length) agregarExpresion()
})

/*
 * EL MARGEN SUGERIDO SE GUARDA CON LA SEÑAL, no se vuelve a pedir: viene
 * del servidor junto con ella y hace falta cuando alguien cambia de
 * operador --de `igual` a `mayor`, donde el margen pasa a ser
 * obligatorio-- y el panel ya no está mostrando esa fila.
 */
const margenDeLaSenal = ref(0)

const margenSugerido = computed(() => margenDeLaSenal.value || 0)

/*
 * LA SEÑAL DE UNA EXPRESIÓN DE LA COMBINADA. Recibe el ÍNDICE desde el
 * `v-for`, porque cada expresión tiene su propio selector desde el
 * 28-10-2026: antes había un panel compartido y la expresión se
 * resolvía por «la que está en foco», que es la clase de estado que se
 * desincroniza sin que nada falle.
 */
/*
 * UN GRUPO O UNA GEOCERCA EN UNA EXPRESIÓN DE LA COMBINADA.
 *
 * El `<select>` lleva un valor COMPUESTO --«grp-9» o «geo-4»-- porque
 * son ids de dos tablas distintas y el mismo número puede existir en las
 * dos. Lo que se guarda es una clave o la otra, nunca las dos: la API
 * rechaza una expresión que nombre ambas, porque «dentro del patio Y
 * dentro de cualquier bodega» son DOS condiciones -- que es justo lo que
 * una combinada sabe tener.
 */
const valorDeGeocercaDeExpresion = (e) => {
  if (e.grupo != null) return `grp-${e.grupo}`
  if (e.geocerca != null) return `geo-${e.geocerca}`

  return ""
}

const elegirGeocercaDeExpresion = (e, valor) => {
  const texto = String(valor || "")

  if (texto.startsWith("grp-")) {
    e.grupo = Number(texto.slice(4))
    e.geocerca = null

    return
  }
  e.grupo = null
  e.geocerca = texto.startsWith("geo-") ? Number(texto.slice(4)) : null
}

/** Qué significa «dentro» y «fuera» con un grupo, con su cuenta de hoy. */
const textoDeGrupoDeExpresion = (e) => {
  const g = gruposDeLaEmpresa.value.find((x) => Number(x.id) === Number(e.grupo))
  const n = g ? g.areas + g.rutas : 0
  const cuantas = `${n} ${n === 1 ? "geocerca" : "geocercas"} hoy`

  return e.donde === "fuera"
    ? `Se cumple cuando el vehículo está fuera de TODAS las del grupo (${cuantas}).`
    : `Se cumple cuando el vehículo está dentro de CUALQUIERA del grupo (${cuantas}).`
}

const elegirSenalDeExpresion = (i, s) => {
  const antes = expresiones.value[i]
  if (!antes) return

  /*
   * EL OPERADOR TIENE QUE SER UNO QUE LA CLASE ADMITA, igual que en la
   * condición de una sola señal: arrastrar «mayor que» a una entrada
   * digital deja la expresión pidiendo un umbral a algo de dos estados.
   * `cambia` no entra en una combinada, así que la lista ya viene
   * filtrada.
   */
  const admitidos = operadoresDeExpresion({ que: "senal", senal: s.nombre })
    .map((o) => o.id)
  const op = admitidos.includes(antes.operador)
    ? antes.operador
    : (admitidos[0] || "mayor")

  expresiones.value[i] = {
    que: "senal", senal: s.nombre, etiqueta: s.etiqueta || s.nombre,
    operador: op,
    unidad: s.unidad || "",
    ...(SIN_VALOR.includes(op) ? {} : { valor: antes.valor ?? null }),
    ...(s.puerta?.equipos ? { puerta: true } : {}),
  }
}

const elegirSenal = (s) => {
  presetElegido.value = ""
  margenDeLaSenal.value = Number(s.margenSugerido) || 0

  /*
   * EL OPERADOR TIENE QUE SER UNO QUE LA CLASE ADMITA. Se conserva el
   * que estaba sólo si sirve: pasar de una señal numérica a una entrada
   * digital con «mayor que» puesto dejaba la pantalla pidiendo un umbral
   * a algo que tiene dos estados -- que es el defecto que esto arregla.
   */
  const admitidos = s.operadores || OPERADORES_POR_CLASE[s.clase || "numerica"] || []
  const previo = borrador.parametros?.operador
  const operador = previo && admitidos.includes(previo) ? previo : (admitidos[0] || "mayor")
  const mismo = borrador.parametros?.senal === s.nombre

  borrador.parametros = {
    senal: s.nombre,
    etiqueta: s.etiqueta || s.nombre,
    operador,
    unidad: s.unidad || "",
    // UN ESTADO NO LLEVA VALOR, así que no se arrastra uno: el campo
    // deja de existir y guardarlo igual dejaría un número que el
    // servidor descarta y que la frase podría llegar a mostrar.
    ...(SIN_VALOR.includes(operador)
      ? {}
      : { valor: mismo ? borrador.parametros.valor : null }),
    ...(CON_MARGEN.includes(operador) ? { margen_salida: margenDeLaSenal.value } : {}),
    // LA PUERTA SE DECIDE POR LA FICHA y no se pregunta: si alguien
    // configuró esa entrada como la puerta de su vehículo, la regla
    // habla de la puerta y respeta la polaridad de cada equipo.
    ...(s.puerta?.equipos ? { puerta: true } : {}),
  }
}

/*
 * LA CLASE DE LA SEÑAL: DIGITAL, NUMÉRICA O DE TEXTO (28-10-2026).
 *
 * No se guarda en `parametros` --el detector la decide él mismo, del
 * diccionario y de lo que llega-- así que se busca por NOMBRE, que es lo
 * único que la regla guarda. Al editar una regla que ya existe eso es
 * todo lo que hay.
 *
 * El catálogo de la flota primero y el panel del vehículo después: el
 * primero es el que está cargado cuando se elige del buscador, y el
 * segundo cubre una señal que un equipo manda y el catálogo no alcanzó a
 * ver (la muestra son las últimas lecturas).
 */
const esSenal = computed(() => borrador.tipo === "senal_umbral")

const filaDeLaSenal = computed(() => {
  const nombre = borrador.parametros?.senal
  if (!nombre) return null

  const delCatalogo = (catalogoDeSenales.value?.senales || [])
    .find((x) => x.nombre === nombre)
  if (delCatalogo) return delCatalogo

  return [...(senales.value?.senales || []), ...(senales.value?.calculadas || [])]
    .find((x) => x.nombre === nombre) || null
})

/*
 * EL RESPALDO, igual que `CON_MARGEN`: es la misma lista que
 * `detector_senal.OPERADORES_POR_CLASE` y sirve para cuando el catálogo
 * todavía no llegó. **El que decide es el servidor**, que la manda con
 * cada señal; esto es para que la pantalla no ofrezca nada raro mientras
 * carga.
 */
const OPERADORES_POR_CLASE = {
  digital: ["activa", "inactiva", "cambia"],
  numerica: ["mayor", "menor", "igual", "distinto", "entre", "cambia"],
  texto: [],
}

const claseDeLaSenal = computed(() => filaDeLaSenal.value?.clase || "numerica")
const esDigital = computed(() => esSenal.value && claseDeLaSenal.value === "digital")
const esTexto = computed(() => esSenal.value && claseDeLaSenal.value === "texto")

/*
 * LA PUERTA, CON SU POLARIDAD. Cuando alguien configuró esa entrada como
 * la puerta en la ficha de su vehículo, los dos estados se llaman por lo
 * que son y la regla guarda el estado NOMBRADO: el detector lo resuelve
 * con la polaridad de cada equipo, así que una sola regla sirve para una
 * flota donde el sensor no está cableado igual en todos.
 */
const puertaDeLaSenal = computed(() => filaDeLaSenal.value?.puerta || null)
const esPuerta = computed(() => !!puertaDeLaSenal.value?.equipos)

const operadoresDeLaSenal = computed(() => {
  const ids = filaDeLaSenal.value?.operadores
    || OPERADORES_POR_CLASE[claseDeLaSenal.value]
    || []

  return ids
    .map((id) => props.operadores.find((o) => o.id === id) || { id, rotulo: id })
})

/** El rótulo de cada botón de estado: «Abierta» si es la puerta. */
const rotuloDeEstado = (o) =>
  (esPuerta.value ? o.estadoPuerta : o.estado) || o.rotulo

const estadosDeLaSenal = computed(
  () => operadoresDeLaSenal.value.filter((o) => o.estado))
const cambiaDeLaSenal = computed(
  () => operadoresDeLaSenal.value.find((o) => o.id === "cambia") || null)

/*
 * ELEGIR UN ESTADO LIMPIA LO QUE YA NO APLICA. Un estado no lleva valor
 * ni margen, y dejarlos puestos mandaría al servidor un umbral que
 * descarta -- y, peor, la frase podría llegar a mostrarlo. Es la misma
 * razón por la que `elegirClase` de una expresión combinada tira el
 * operador y el valor al cambiar de clase.
 */
const elegirEstado = (id) => {
  const p = borrador.parametros || {}

  p.operador = id
  delete p.valor
  delete p.valor2
  delete p.margen_salida
}

/*
 * CUÁLES LLEVAN MARGEN Y CUÁLES NO LLEVAN VALOR lo dice el catálogo; la
 * lista de abajo es el respaldo para cuando el catálogo todavía no
 * llegó, y es la misma de `detector_senal`. La pantalla AVISA y la API
 * RECHAZA: repetirlo acá es para que el aviso llegue antes de apretar
 * Guardar, no para decidirlo.
 */
const CON_MARGEN = ["mayor", "menor", "entre"]
const DOS_VALORES = ["entre"]
// LOS QUE NO PIDEN VALOR SON TRES desde el 28-10-2026: `cambia` y los
// dos estados de una señal digital.
const SIN_VALOR = ["cambia", "activa", "inactiva"]

const operadorActual = computed(() => props.operadores.find(
  (o) => o.id === borrador.parametros?.operador) || null)

const conMargen = computed(() =>
  operadorActual.value?.conMargen ?? CON_MARGEN.includes(borrador.parametros?.operador))
const dosValores = computed(() =>
  operadorActual.value?.dosValores ?? DOS_VALORES.includes(borrador.parametros?.operador))
const sinValor = computed(() =>
  operadorActual.value?.sinValor ?? SIN_VALOR.includes(borrador.parametros?.operador))

const pideValor = computed(() => esSenal.value && !sinValor.value)

/*
 * UN VALOR VACÍO NO ES UN CERO, y es la razón por la que la pantalla
 * decía «es igual a null» con Guardar habilitado: `Number(null)` y
 * `Number("")` son **0** en JavaScript, así que
 * `Number.isFinite(Number(p.valor))` daba verdadero sobre un campo sin
 * llenar. Hay que preguntar por el campo ANTES de convertirlo.
 */
const vacio = (v) => v === null || v === undefined || v === ""
    || !Number.isFinite(Number(v))
const pideDosValores = computed(() => esSenal.value && dosValores.value)
const pideMargen = computed(() => esSenal.value && conMargen.value)
const esInstantanea = computed(() => esSenal.value && sinValor.value)

/*
 * LO DECIDE EL SERVIDOR, no una lista de tipos escrita acá. Es la misma
 * regla que `conGravedad` y por el mismo motivo: el día que un tipo nuevo
 * no lleve duración mínima, entrar en `TIPOS_SIN_MINIMO` del motor tiene
 * que ser lo único que haya que hacer.
 */
const minimoNoAplica = computed(() => !!tipoElegido.value?.minimoNoAplica)

const etiquetaDeSenal = computed(() =>
  borrador.parametros?.etiqueta || borrador.parametros?.senal || "")

/*
 * LA ELEGIDA, como la quiere el selector. Sale de `parametros` y no de un
 * estado aparte: lo guardado es la verdad --al editar una regla que ya
 * existe es lo único que hay-- y la CLASE se busca en el catálogo por
 * nombre, que es lo que hace `filaDeLaSenal`.
 */
const senalElegida = computed(() => {
  const p = borrador.parametros || {}
  if (!p.senal) return null

  return {
    nombre: p.senal,
    etiqueta: etiquetaDeSenal.value,
    unidad: p.unidad || "",
    clase: claseDeLaSenal.value,
  }
})

const condicionEnPalabras = computed(() => {
  const p = borrador.parametros || {}
  const u = p.unidad ? ` ${p.unidad}` : ""
  const op = props.operadores.find((o) => o.id === p.operador)
  const rotulo = (esPuerta.value && op?.id && op.estadoPuerta
    ? { activa: "está abierta", inactiva: "está cerrada" }[op.id]
    : null) || op?.rotulo || p.operador

  // LOS DOS ESTADOS NO LLEVAN VALOR: el estado es el operador.
  if (p.operador === "activa" || p.operador === "inactiva") {
    return `${etiquetaDeSenal.value} ${rotulo}`
  }
  if (sinValor.value) return `${etiquetaDeSenal.value} cambia de valor`

  // Y NUNCA SE ESCRIBE UN VALOR QUE NO ESTÁ. El aviso de arriba ya
  // esconde esta frase cuando falta, pero la frase no puede depender de
  // eso: un `null` a la vista se lee como un dato del sistema.
  if (vacio(p.valor) || (dosValores.value && vacio(p.valor2))) {
    return `${etiquetaDeSenal.value}, falta elegir con qué valor comparar`
  }
  if (dosValores.value) {
    return `${etiquetaDeSenal.value} está ${rotulo} ${p.valor}${u} y ${p.valor2}${u}`
  }

  return `${etiquetaDeSenal.value} es ${rotulo} ${p.valor}${u}`
})

/*
 * EL AVISO ANTES DE GUARDAR. Los mismos rechazos que `_parametros_de_senal`,
 * dichos antes de apretar el botón. El que decide sigue siendo el servidor.
 */
const avisoDeSenal = computed(() => {
  if (!esSenal.value) return ""

  const p = borrador.parametros || {}

  // EL TEXTO NOMBRA LO QUE SE VE. Decía «del panel de la derecha», y
  // ese panel se fue el 28-10-2026: ahora son tarjetas y una ventana.
  if (!p.senal) return "Elegí una señal: tocá una tarjeta o abrí la lista completa."
  if (esTexto.value) {
    return filaDeLaSenal.value?.motivoClase
      || "Esa señal llega como texto y una condición compara números."
  }
  if (!p.operador) return "Elegí la condición."
  if (!operadoresDeLaSenal.value.some((o) => o.id === p.operador)) {
    return esDigital.value
      ? "Esa señal tiene dos estados, así que la condición tiene que ser uno "
        + "de ellos y no un umbral."
      : "Esa condición no se puede usar con esta señal."
  }
  if (!sinValor.value && vacio(p.valor)) {
    return "Falta elegir el valor con el que comparar."
  }
  if (dosValores.value && vacio(p.valor2)) {
    return "Falta el segundo valor del rango."
  }
  if (dosValores.value && !(Number(p.valor2) > Number(p.valor))) {
    return "En «entre», el segundo valor tiene que ser mayor que el primero."
  }
  if (conMargen.value && !(Number(p.margen_salida) > 0)) {
    return (
      "El margen de salida no puede ser cero: es lo único que evita que una señal " +
      "temblando en el umbral parta un episodio en pedazos, y entonces ninguno " +
      "alcanza la duración mínima y el episodio largo desaparece entero" +
      (margenSugerido.value ? `. Para esta señal se sugiere ${margenSugerido.value}.` : ".")
    )
  }

  return ""
})

/*
 * UN PRESET ES UNA REGLA ARMADA, no un valor sugerido: trae el nivel, la
 * duración mínima y el horario, porque «encendido fuera de horario» sin
 * horario no es la condición que dice el rótulo.
 */
const aplicarPreset = (pr) => {
  presetElegido.value = pr.clave
  borrador.tipo = "senal_umbral"
  borrador.parametros = { ...pr.parametros }
  margenDeLaSenal.value = Number(pr.parametros.margen_salida) || 0

  if (!borrador.nombre.trim()) borrador.nombre = pr.rotulo
  if (pr.nivel) borrador.nivel = pr.nivel
  if (pr.duracionMinimaS !== undefined) borrador.duracionMinimaS = pr.duracionMinimaS
  if (pr.horaDesde) borrador.horaDesde = pr.horaDesde
  if (pr.horaHasta) borrador.horaHasta = pr.horaHasta
}

/*
 * CAMBIAR DE OPERADOR MUEVE LOS CAMPOS: `entre` necesita el segundo
 * valor, `cambia` ninguno, y los tres continuos el margen. Arrastrar una
 * clave que el operador nuevo no usa se leería como un cambio que
 * desactiva la regla, porque `parametros` está entre los campos que la
 * desactivan.
 */
watch(
  () => borrador.parametros?.operador,
  (op) => {
    if (!esSenal.value || !op) return

    const p = borrador.parametros

    if (SIN_VALOR.includes(op)) {
      delete p.valor
      delete p.valor2
      borrador.duracionMinimaS = 0
    }
    if (!DOS_VALORES.includes(op)) delete p.valor2
    if (!CON_MARGEN.includes(op)) delete p.margen_salida
    else if (!(Number(p.margen_salida) > 0)) p.margen_salida = margenSugerido.value
  },
)

const avisoDelLimite = computed(() => {
  if (modoDeLimite.value !== "propio") return ""

  const v = Number(limitePropio.value)

  if (!Number.isFinite(v) || !v) return "Escribí el límite en km/h."
  if (v < LIMITE_MIN) {
    return `Por debajo de ${LIMITE_MIN} km/h cualquier vehículo en movimiento queda excedido.`
  }
  if (v > LIMITE_MAX) {
    return `Por encima de ${LIMITE_MAX} km/h la regla no puede disparar nunca: la lectura más alta de la flota en 30 días es 147 km/h.`
  }

  return ""
})

/*
 * LA PREVIA SE INVALIDA CUANDO CAMBIA LO QUE MIDE. Dejarla en pantalla
 * despues de cambiar la duracion minima mostraria un numero que ya no
 * corresponde, y es el numero con el que alguien decide activar.
 */
watch(
  () => [
    borrador.tipo,
    modoDeLimite.value,
    limitePropio.value,
    // EL UMBRAL DE GRAVEDAD TAMBIEN, y faltaba: cambia cuantos avisos
    // salen --de 1.070 a 72 en produccion-- asi que dejar la previa
    // anterior en pantalla muestra el numero de OTRO umbral, que es
    // justo el numero con el que alguien decide activar. Lo encontro el
    // arnes contra la API de verdad.
    gravedadMinima.value,
    borrador.parametros?.senal,
    borrador.parametros?.operador,
    borrador.parametros?.valor,
    borrador.parametros?.valor2,
    borrador.parametros?.margen_salida,
    borrador.duracionMinimaS,
    borrador.alcance,
    borrador.equipos.length,
    borrador.horaDesde,
    borrador.horaHasta,
    borrador.diasSemana.length,
  ],
  () => {
    resultado.value = null
  },
)

const tipoElegido = computed(() => props.tipos.find((t) => t.tipo === borrador.tipo) || null)
/*
 * DONDE EL NIVEL SALE DE LA GRAVEDAD, el selector no se ofrece.
 *
 * La lista de tipos con gravedad la manda el servidor con cada tipo
 * (`conGravedad`), que es quien la mide: escrita acá, el día que ralentí
 * o temperatura midan la suya habría que acordarse de agregarla en dos
 * lados -- y el que decide es el otro.
 */
const nivelLoDaLaGravedad = computed(() => !!tipoElegido.value?.conGravedad)

/*
 * AL ELEGIR EL TIPO, LA DURACION MINIMA QUE CONVIENE PROBAR.
 *
 * Solo en una regla NUEVA: pisarle el valor a una regla que ya existe
 * sería cambiarle cuántos avisos da por haber abierto el editor.
 *
 * El número lo manda el servidor (`minimoSugeridoS`), que es donde está
 * medido: para el ralentí son 5 minutos, y la diferencia con el 30 s que
 * la pantalla ofrecía por defecto es 418 avisos por día contra 4.533.
 * Escrito acá sería un 300 que nadie puede explicar.
 */
watch(() => borrador.tipo, () => {
  if (props.regla.id) return

  const sugerido = tipoElegido.value?.minimoSugeridoS

  if (sugerido != null) borrador.duracionMinimaS = sugerido
})

const NIVEL_POR_GRAVEDAD = {
  leve: "informativa", moderado: "advertencia", grave: "critica",
}
const ROTULO_DE_NIVEL = {
  informativa: "Informativa", advertencia: "Advertencia", critica: "Crítica",
}
const CLASE_DE_NIVEL = {
  informativa: "text-[#3730a3]",
  advertencia: "text-[#92400e]",
  critica: "text-[#991b1b]",
}

const equiposFiltrados = computed(() => {
  const q = busqueda.value.trim().toLowerCase()

  if (!q) return props.equipos

  return props.equipos.filter((eq) => {
    return [eq.patente, eq.nombre, eq.modelo]
      .map((v) => String(v || "").toLowerCase())
      .some((v) => v.includes(q))
  })
})

/*
 * LAS OPCIONES DE DURACION MINIMA DEPENDEN DEL TIPO, y no es cosmética.
 *
 * Para «sin reportar» el piso son 30 minutos --por debajo detecta
 * vehículos estacionados, no equipos caídos-- y lo que conviene elegir
 * son horas: el valor que el servidor sugiere son 6. Con la lista fija de
 * antes, ese sugerido no coincidía con ninguna opción y el campo quedaba
 * en blanco; y las cinco opciones de abajo eran valores que la API
 * rechaza, o sea ofrecer algo que no se puede guardar.
 *
 * El piso lo manda el servidor (`minimoPisoS`), que es donde está medido.
 */
const OPCIONES_DE_MINIMO = [
  { s: 0, rotulo: "Sin mínimo" },
  { s: 30, rotulo: "30 segundos" },
  { s: 60, rotulo: "1 minuto" },
  { s: 300, rotulo: "5 minutos" },
  { s: 600, rotulo: "10 minutos" },
  { s: 1800, rotulo: "30 minutos" },
  { s: 3600, rotulo: "1 hora" },
  { s: 7200, rotulo: "2 horas" },
  { s: 21600, rotulo: "6 horas" },
  { s: 43200, rotulo: "12 horas" },
  { s: 86400, rotulo: "1 día" },
]

const pisoDelMinimo = computed(() => Number(tipoElegido.value?.minimoPisoS || 0))

const opcionesDeMinimo = computed(() => {
  const piso = pisoDelMinimo.value

  if (piso) return OPCIONES_DE_MINIMO.filter((o) => o.s >= piso)

  /*
   * Sin piso, las horas largas tampoco se ofrecen: un ralentí de doce
   * horas no es una regla, y una lista de once opciones esconde las
   * cinco que importan.
   */
  return OPCIONES_DE_MINIMO.filter((o) => o.s <= 1800)
})

const rotuloDelMinimo = computed(() => {
  return tipoElegido.value?.tipo === "sin_reportar"
    ? "Tiempo sin reportar"
    : "Duración mínima del episodio"
})

/*
 * Una regla que YA EXISTE puede traer un mínimo por debajo del piso --si
 * se guardó antes de que el piso existiera-- y entonces no se puede
 * guardar hasta corregirlo. Es a propósito: es la única forma de que las
 * que ya están se arreglen, igual que la etiqueta igual a la clave en
 * variables calculadas.
 */
const avisoDelMinimo = computed(() => {
  const piso = pisoDelMinimo.value

  if (!piso || Number(borrador.duracionMinimaS || 0) >= piso) return ""

  return `El tiempo sin reportar no puede ser menor a ${Math.round(piso / 60)} minutos.`
})

const puedeGuardar = computed(() => {
  if (borrador.nombre.trim().length < 3) return false
  if (!tipoElegido.value?.listo) return false
  if (borrador.alcance === "equipos" && !borrador.equipos.length) return false
  if (avisoDelLimite.value) return false
  if (avisoDeSenal.value) return false
  if (avisoDelMinimo.value) return false
  if (avisoDeGeocercas.value) return false
  if (avisoDeCombinada.value) return false
  if (correoDeLaRegla.value?.motivo) return false
  /*
   * SIN AREAS EN LA EMPRESA no se puede guardar, y el texto de arriba
   * dice por qué --puede tener cinco rutas y ninguna área--. Mientras el
   * catálogo no llegó no se bloquea: una pantalla que arranca con
   * Guardar apagado se lee como que algo está mal escrito.
   */
  if (borrador.tipo === "geocerca" && catalogoDeAreas.value
      && !areasDeLaEmpresa.value.length && !rutasDeLaEmpresa.value.length) return false

  return true
})

const mensajeDelPie = computed(() => {
  if (errorGuardar.value) return errorGuardar.value
  if (borrador.nombre.trim().length < 3) return "La regla necesita un nombre de al menos 3 letras."
  if (!tipoElegido.value?.listo) return tipoElegido.value?.motivo || "Elegí un detector."
  if (borrador.alcance === "equipos" && !borrador.equipos.length) {
    return "El alcance por lista necesita al menos un vehículo."
  }
  if (avisoDelLimite.value) return avisoDelLimite.value
  if (avisoDeSenal.value) return avisoDeSenal.value
  if (avisoDelMinimo.value) return avisoDelMinimo.value
  if (avisoDeGeocercas.value) return avisoDeGeocercas.value
  if (avisoDeCombinada.value) return avisoDeCombinada.value
  if (correoDeLaRegla.value?.motivo) return correoDeLaRegla.value.motivo
  if (borrador.tipo === "geocerca" && catalogoDeAreas.value
      && !areasDeLaEmpresa.value.length && !rutasDeLaEmpresa.value.length) {
    return "Esta empresa todavía no tiene geocercas: se dibujan en Flota → Geocercas."
  }

  return "Nace inactiva: primero se mide cuántos avisos daría, después se activa."
})

const elegirTipo = (t) => {
  /*
   * UN TIPO SIN DETECTOR PERO CON PRESET NO ES UN BOTÓN MUERTO: lleva a
   * la condición genérica con los valores medidos puestos. La puerta y la
   * ignición ya se pueden hacer así, y dejar la tarjeta apagada mandaría
   * a armarlas a mano -- que es exactamente donde el margen queda en
   * cero.
   */
  if (!t.listo) {
    const pr = props.presets.find((p) => p.clave === t.preset)

    if (pr) aplicarPreset(pr)

    return
  }

  borrador.tipo = t.tipo
}

const alternarDia = (id) => {
  const i = borrador.diasSemana.indexOf(id)
  if (i === -1) borrador.diasSemana.push(id)
  else borrador.diasSemana.splice(i, 1)
}

const alternarEquipo = (id) => {
  const texto = String(id)
  const i = borrador.equipos.indexOf(texto)
  if (i === -1) borrador.equipos.push(texto)
  else borrador.equipos.splice(i, 1)
}

/*
 * Los parametros que entiende el tipo elegido, y NADA MAS. `parametros`
 * esta entre los campos que desactivan la regla, asi que arrastrar una
 * clave de un tipo anterior se leeria como un cambio que obliga a volver
 * a probarla. El servidor normaliza igual; esto es para no mandarle
 * basura.
 */
const parametrosDelTipo = () => {
  if (borrador.tipo === "senal_umbral") {
    const p = borrador.parametros || {}
    /*
     * `etiqueta` NO VIAJA: es el nombre en castellano que el panel usa
     * para dibujar, y el servidor lo descarta igual --`_parametros_de_senal`
     * se queda con las claves que entiende--. Mandarlo haría que una
     * regla guardada antes y otra guardada ahora difirieran en
     * `parametros` sin que nada cambie en lo que calculan, y `parametros`
     * está entre los campos que desactivan la regla.
     */
    const salida = { senal: p.senal, operador: p.operador }

    if (!sinValor.value) salida.valor = Number(p.valor)
    if (dosValores.value) salida.valor2 = Number(p.valor2)
    if (conMargen.value) salida.margen_salida = Number(p.margen_salida)
    if (p.unidad) salida.unidad = p.unidad

    return salida
  }

  if (borrador.tipo === "combinada") {
    /*
     * LAS EXPRESIONES VAN COMO LAS PIDE EL SERVIDOR, y nada más: la
     * `etiqueta` y la unidad de una señal son para dibujar --el servidor
     * las descarta-- así que mandarlas haría que dos reglas iguales
     * difirieran en `parametros`, que está entre los campos que
     * desactivan la regla.
     */
    return {
      modo: modoCombinada.value,
      margen_salida_s: Number(margenCombinadaS.value) || 0,
      expresiones: expresiones.value.map((e) => {
        if (e.que === "geocerca") {
          /*
           * UNA CLAVE O LA OTRA, NUNCA LAS DOS: la API rechaza una
           * expresión que nombre una geocerca Y un grupo. Y la que no se
           * usa NO viaja en null: `parametros` está entre los campos que
           * desactivan la regla, así que una clave de más haría que una
           * regla guardada antes y otra guardada ahora difieran sin que
           * cambie ningún aviso.
           */
          const donde = e.donde || "dentro"

          return e.grupo != null
            ? { que: "geocerca", grupo: Number(e.grupo), donde }
            : { que: "geocerca", geocerca: Number(e.geocerca), donde }
        }
        const fuera = { que: e.que || "senal", senal: e.senal,
                        operador: e.operador, valor: Number(e.valor) }
        if (e.operador === "entre") fuera.valor2 = Number(e.valor2)
        if (e.unidad) fuera.unidad = e.unidad

        return fuera
      }),
    }
  }

  if (borrador.tipo === "geocerca") {
    /*
     * ORDENADAS, igual que el servidor: `parametros` está entre los
     * campos que DESACTIVAN la regla, así que las mismas áreas en otro
     * orden se leerían como un cambio que obliga a volver a probarla.
     */
    const salida = {
      geocercas: [...geocercasElegidas.value].sort((a, b) => a - b),
      cuando: momentoElegido.value,
    }

    /*
     * LOS GRUPOS Y LA CLASE SÓLO VIAJAN SI HAY GRUPOS, y es la misma
     * precaución que los dos cortes de abajo: `parametros` está entre
     * los campos que DESACTIVAN la regla, así que escribir dos claves
     * nuevas en toda regla que ya existe la desactivaría la primera vez
     * que alguien la edite -- por un cambio que no mueve ningún aviso.
     * El servidor hace exactamente lo mismo.
     */
    if (gruposElegidos.value.length) {
      salida.grupos = [...gruposElegidos.value].sort((a, b) => a - b)
      salida.clase = claseDeGeocercas.value || "areas"
    }

    /*
     * LOS DOS CORTES SÓLO VIAJAN EN UNA REGLA DE RUTA, y el servidor los
     * RECHAZA en una de área: un área no tiene eje del que alejarse ni
     * un «mientras» que medir, y dos números guardados que no filtran
     * nada son dos números que alguien va a mover esperando que cambie
     * algo.
     */
    if (deRutas.value) {
      salida.minimo_fuera_s = Number(minimoFueraS.value) || 0
      salida.distancia_eje_m = Number(distanciaEjeM.value) || 0
    }

    return salida
  }

  if (borrador.tipo !== "exceso_velocidad") return borrador.parametros || {}

  /*
   * LA GRAVEDAD «leve» NO VIAJA, igual que `etiqueta` en una señal: el
   * servidor tampoco la escribe, así que mandarla haría que una regla
   * guardada antes y otra guardada ahora difieran en `parametros` sin
   * que cambie ningún aviso -- y `parametros` está entre los campos que
   * desactivan la regla.
   */
  const gravedad = (gravedadMinima.value && gravedadMinima.value !== "leve"
    ? { gravedad_minima: gravedadMinima.value }
    : {})

  if (modoDeLimite.value !== "propio") return { limite: "tipo", ...gravedad }

  return { limite: "propio", limite_kmh: Number(limitePropio.value), ...gravedad }
}

const cuerpo = () => ({
  ...(borrador.id ? { id: borrador.id } : {}),
  nombre: borrador.nombre.trim(),
  tipo: borrador.tipo,
  nivel: borrador.nivel,
  parametros: parametrosDelTipo(),
  duracionMinimaS: Number(borrador.duracionMinimaS) || 0,
  silencioS: Number(borrador.silencioS) || 0,
  alcance: borrador.alcance,
  equipos: borrador.alcance === "equipos" ? borrador.equipos : [],
  horaDesde: borrador.horaDesde || null,
  horaHasta: borrador.horaHasta || null,
  diasSemana: borrador.diasSemana,
  avisaPlataforma: borrador.avisaPlataforma !== false,
})

/**
 * Pide el pase con la regla ya guardada.
 *
 * NO FRENA EL GUARDADO SI FALLA: la regla quedó escrita, que es lo que
 * la persona pidió primero. El error se muestra y el pase se puede
 * volver a pedir.
 */
const pedirElPase = async (reglaId) => {
  if (!retroactivo.value || !retroDesde.value || !reglaId) return

  try {
    trabajoRetro.value = await pedirRetroactivo(reglaId, retroDesde.value)

    if (relojRetro === null) relojRetro = setInterval(traerEstadoRetro, 1500)
  } catch (e) {
    errorGuardar.value = e?.message || "La regla se guardó, pero el pase no arrancó"
  }
}

const probar = async () => {
  probando.value = true
  errorPrevia.value = ""

  try {
    resultado.value = await previa(cuerpo())
  } catch (e) {
    errorPrevia.value = e?.message || "No se pudo medir"
    resultado.value = null
  } finally {
    probando.value = false
  }
}

const guardarRegla = async () => {
  guardando.value = true
  errorGuardar.value = ""

  try {
    const guardada = await guardar(cuerpo())
    // Lo guardado es la nueva referencia: si despues falla el correo, la
    // regla ya quedo y salir no pierde nada de ella.
    fotoGuardada.value = fotoDelBorrador()

    // EL PASE VA DESPUES DE GUARDAR y antes de cerrar el editor: necesita
    // el id de la regla, que una regla nueva no tiene hasta ahora.
    await pedirElPase(guardada?.id || borrador.id)

    // EL CORREO VA DESPUÉS DE LA REGLA, por lo mismo que el pase. Si
    // falla, la regla ya quedó: se dice y se puede volver a intentar.
    let avisoCorreo = ""
    try {
      const r = await correoDeLaRegla.value?.guardar(guardada?.id || borrador.id, props.empresaId)
      avisoCorreo = fraseDeExcluidos(r?.excluidos)
    } catch (e) {
      errorGuardar.value = `La regla se guardó, pero el correo no: ${e?.message || e}`
      borrador.id = guardada?.id || borrador.id
      return
    }

    emit("guardado", { ...guardada, avisoCorreo })
  } catch (e) {
    errorGuardar.value = e?.message || "No se pudo guardar"
  } finally {
    guardando.value = false
  }
}

/*
 * CAMBIOS SIN GUARDAR (11-11-2026, de `CAMBIOS_PENDIENTES.md` de
 * Sebastián): Cancelar, cambiar de pantalla o cerrar la pestaña con la
 * regla a medio editar avisa antes. La referencia es `cuerpo()` --lo que
 * Guardar mandaria-- y no el formulario, asi que «hay cambios» significa
 * exactamente «se perderia algo»: abrir un selector o mover una pestaña
 * del editor no cuenta. La foto se saca despues del primer dibujo, cuando
 * los valores por defecto ya se aplicaron.
 */
const fotoDelBorrador = () => {
  try {
    return JSON.stringify(cuerpo())
  } catch {
    return null
  }
}
const fotoGuardada = ref(null)
onMounted(async () => {
  await nextTick()
  fotoGuardada.value = fotoDelBorrador()
})
const haySinGuardar = () => {
  if (fotoGuardada.value === null) return false
  return fotoDelBorrador() !== fotoGuardada.value
}
const PREGUNTA_SALIR = "Esta regla tiene cambios sin guardar. ¿Salir y descartarlos?"
const cancelar = () => {
  if (haySinGuardar() && !window.confirm(PREGUNTA_SALIR)) return
  emit("cancelar")
}
onBeforeRouteLeave(() => {
  if (haySinGuardar() && !window.confirm(PREGUNTA_SALIR)) return false
  return true
})
const alCerrarLaPestana = (evento) => {
  if (!haySinGuardar()) return
  evento.preventDefault()
  evento.returnValue = ""
}
window.addEventListener("beforeunload", alCerrarLaPestana)
onBeforeUnmount(() => window.removeEventListener("beforeunload", alCerrarLaPestana))

defineExpose({ haySinGuardar })
</script>

<style scoped>
.sg-chip {
  border-radius: 6px;
  padding: 2px 6px;
  font-size: 9px;
  font-weight: 900;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  white-space: nowrap;
}

.sg-eyebrow {
  margin: 0;
  font-size: 9px;
  font-weight: 900;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #ff6600;
}

.sg-lbl {
  display: block;
  margin-bottom: 4px;
  font-size: 9px;
  font-weight: 900;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: #64748b;
}

.sg-in {
  height: 32px;
  width: 100%;
  box-sizing: border-box;
  border-radius: 8px;
  border: 1px solid #d8dee8;
  background: #ffffff;
  padding: 0 10px;
  font-size: 11px;
  font-weight: 700;
  color: #102372;
  outline: none;
}

.sg-in:focus {
  border-color: #ff6600;
  box-shadow: 0 0 0 2px rgb(255 102 0 / 0.1);
}

.sg-card {
  border-radius: 10px;
  border: 1px solid #eef2f7;
  background: #ffffff;
  padding: 9px 11px;
}

/*
 * EL ASISTENTE DE SEBASTIÁN: su modal, su barra de pasos, sus tarjetas y su
 * pie, copiados de su `AlarmConfigPanel.vue` (19-11-2026). Solo aplican en
 * la variante «asistente»: esas clases no existen en el panel.
 */
.alarm-rule-modal {
  display: grid;
  width: min(70rem, calc(100vw - 2.5rem));
  max-height: min(60rem, calc(100vh - 2.5rem));
  min-height: 0;
  grid-template-rows: auto minmax(0, 1fr) auto;
  overflow: hidden;
  border-radius: 0.75rem;
  border: 1px solid #d8e0eb;
  background: #ffffff;
  box-shadow: 0 20px 56px rgb(15 23 42 / 0.24);
  contain: layout paint;
}

.alarm-rule-modal-body {
  display: grid;
  min-height: 0;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
  overflow-y: auto;
  padding: 1rem 1.25rem 0.875rem;
}

@media (max-width: 767px) {
  .alarm-rule-modal {
    width: calc(100vw - 1rem);
    max-height: calc(100vh - 1rem);
  }

  .alarm-rule-modal-body {
    grid-template-columns: minmax(0, 1fr);
    padding: 0.875rem;
  }
}

.alarm-rule-wizard {
  height: min(810px, calc(100dvh - 40px));
  grid-template-rows: auto auto minmax(0, 1fr) auto;
  border-radius: 8px;
}
.alarm-wizard-steps {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  padding: 12px 24px;
  gap: 8px;
  border-bottom: 1px solid #d8e0eb;
}
.alarm-wizard-steps button {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 12px;
  border-radius: 6px;
  background: #f3f6fb;
  color: #49618a;
  font-size: 13px;
  font-weight: 800;
  text-align: left;
}
.alarm-wizard-steps button[aria-current="step"] {
  background: #102372;
  color: white;
}
.alarm-wizard-steps button > span {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  border: 1px solid currentColor;
  border-radius: 50%;
}
.wizard-body {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 20px 24px;
}
.wizard-fleet-body {
  gap: 12px;
  padding-top: 16px;
  padding-bottom: 16px;
}
.wizard-fleet-body :deep(.scope-segments) {
  margin-top: 0;
}
.wizard-fleet-body :deep(.wizard-rule-actions) {
  gap: 10px;
}
.wizard-fleet-body :deep(.historical) {
  padding: 10px 14px;
}
.wizard-fleet-body :deep(.actions-preview) {
  padding-top: 12px;
}
.wizard-fleet-body .wizard-save-note {
  margin: 0;
  padding: 8px 12px;
}
.wizard-body :deep(.alarm-modal-card) {
  border: 0;
  border-radius: 0;
  padding: 0;
}
.wizard-body :deep(.alarm-step-number) {
  display: none;
}
.alarm-wizard-detection {
  display: grid;
  gap: 16px;
}
.wizard-field {
  display: block;
  min-width: 0;
  font-size: 13px;
  color: #102372;
}
.wizard-field > span,
.wizard-detectors legend,
.wizard-days legend {
  display: block;
  margin-bottom: 8px;
  font-weight: 800;
  font-size: 13px;
}
.wizard-field input,
.wizard-field select {
  height: 42px;
  width: 100%;
  min-width: 0;
  border: 1px solid #cfd8e6;
  border-radius: 6px;
  padding: 0 12px;
  background: white;
  color: #102372;
  font-size: 14px;
}
.wizard-field small {
  display: block;
  margin-top: 6px;
  color: #5f7396;
}
.wizard-detectors {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.wizard-detectors label {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px;
  border: 1px solid #d8e0eb;
  border-radius: 6px;
  cursor: pointer;
  min-width: 0;
  color: #102372;
}
.wizard-detectors label.selected {
  border-color: #102372;
  background: #eef3ff;
}
.wizard-detectors label.unavailable {
  cursor: not-allowed;
  background: #f8fafc;
  color: #7f93b3;
}
.wizard-detectors label.unavailable strong,
.wizard-detectors label.unavailable small:not(.wizard-detector-status) {
  color: #7f93b3;
}
.wizard-detectors input {
  accent-color: #102372;
  flex-shrink: 0;
}
.wizard-detectors :deep(.svg-icon-wrapper) {
  width: 22px;
  height: 22px;
  flex-shrink: 0;
}
.wizard-detectors :deep(svg) {
  width: 22px;
  height: 22px;
  transform: none;
}
.wizard-detectors strong {
  display: inline;
  color: #102372;
  font-size: 13px;
}
.wizard-detectors small {
  display: block;
  color: #5f7396;
  font-size: 12px;
  line-height: 1.45;
  margin-top: 4px;
}
.wizard-detectors .wizard-detector-status {
  display: inline-block;
  margin: 0 0 0 6px;
  color: #ad5500;
  background: #fff4e8;
  padding: 2px 6px;
  font-size: 10px;
  border-radius: 4px;
}
.wizard-timing {
  display: grid;
  gap: 20px;
}
.wizard-days-note {
  margin: -10px 0 0;
  color: #5f7396;
  font-size: 12px;
}
.wizard-unit {
  display: flex;
  align-items: center;
  gap: 12px;
}
.wizard-unit input {
  max-width: 180px;
}
.wizard-days {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.wizard-days legend {
  float: left;
  width: 100%;
}
.wizard-days label {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px;
  border: 1px solid #d8e0eb;
  border-radius: 6px;
  font-size: 13px;
  color: #102372;
}
.wizard-days label.selected {
  background: #eef3ff;
  border-color: #102372;
}
.wizard-days input {
  accent-color: #102372;
}
.wizard-save-note {
  padding: 12px;
  border-left: 3px solid #ff6600;
  background: #fff7ed;
  font-size: 13px;
  color: #49618a;
}
.wizard-body :deep(.alarm-notification-card small) {
  overflow: visible;
  white-space: normal;
  line-height: 1.4;
}
.wizard-error {
  color: #c02626;
  font-size: 13px;
  margin-bottom: 10px;
}
.wizard-footer-actions {
  display: flex;
  gap: 8px;
}
.wizard-back,
.wizard-next {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 44px;
  padding: 0 20px;
  font-size: 13px;
  font-weight: 800;
  border-radius: 6px;
}
.wizard-back {
  border: 1px solid #cfd8e6;
  color: #102372;
}
.wizard-next {
  background: #ff6600;
  color: white;
}
.wizard-next:disabled {
  background: #cbd5e1;
  cursor: not-allowed;
}
@media (max-width: 767px) {
  .alarm-rule-wizard {
    height: calc(100dvh - 16px);
    max-height: calc(100dvh - 16px);
  }
  .alarm-wizard-steps {
    padding: 10px;
    gap: 4px;
  }
  .alarm-wizard-steps button {
    flex-direction: column;
    gap: 6px;
    padding: 8px 4px;
    font-size: 11px;
    text-align: center;
  }
  .wizard-body {
    padding: 16px;
  }
  .wizard-detectors {
    grid-template-columns: minmax(0, 1fr);
  }
  .alarm-rule-wizard > header,
  .alarm-rule-wizard > footer {
    padding: 16px;
  }
  .alarm-rule-wizard > footer button {
    min-width: 0;
    padding: 0 12px;
  }
}
.wizard-pie-mensaje {
  margin: 0 0 10px;
  font-size: 12px;
  font-weight: 600;
  color: #5f7396;
}
.wizard-detectors .wizard-detector-atajo {
  color: #ff6600;
  font-weight: 800;
}
.wizard-detectors .wizard-detector-motivo {
  font-style: italic;
  color: #94a3b8;
}
/*
 * CON POCA ALTURA (zoom de Windows 150 %, 911 x 512): la cabecera, los pasos
 * y el pie de su diseño se comian la mitad del modal y el paso quedaba en
 * una franja de 190 px. Se compactan, sin cambiar que dicen.
 */
@media (max-height: 640px) {
  .alarm-rule-wizard {
    height: calc(100dvh - 16px);
  }
  .alarm-rule-wizard > header {
    padding: 8px 24px;
  }
  .alarm-rule-wizard > header h2 {
    font-size: 18px;
  }
  .alarm-rule-wizard > header p {
    margin-top: 0;
    font-size: 12px;
  }
  .alarm-wizard-steps {
    padding: 6px 24px;
  }
  .alarm-wizard-steps button {
    padding: 6px 10px;
  }
  .alarm-rule-wizard > footer {
    padding: 8px 24px;
  }
  .alarm-rule-wizard > footer button {
    height: 36px;
  }
  .wizard-pie-mensaje {
    margin-bottom: 6px;
  }
}
/*
 * SU TAMAÑO DE LETRA ADENTRO DEL ASISTENTE (19-11-2026, pedido del usuario).
 * Los campos de cada paso son los nuestros --los mismos de Configuración--
 * y venían en nuestra escala chica (rótulos de 9 px en mayúsculas, entradas
 * de 11 px y 32 de alto). En el asistente usan la de su `.wizard-field`:
 * rótulo 13 px en negrita, entrada 14 px y 42 de alto, y el texto corrido
 * sube un escalón. Solo dibujo: ningún campo cambia lo que guarda. Alcanza
 * también a los selectores de señal, de geocercas y al correo, que viven
 * adentro; la ventana de señales se abre en el `body` y queda como está.
 */
.alarm-rule-wizard :deep(.sg-lbl) {
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0;
  text-transform: none;
  color: #102372;
}
.alarm-rule-wizard :deep(.sg-in) {
  height: 42px;
  border-color: #cfd8e6;
  border-radius: 6px;
  padding: 0 12px;
  font-size: 14px;
  font-weight: 600;
}
.alarm-rule-wizard :deep(textarea.sg-in) {
  height: auto;
  padding: 10px 12px;
}
.alarm-rule-wizard :deep(.text-\[9px\]) {
  font-size: 11px;
}
.alarm-rule-wizard :deep(.text-\[10px\]) {
  font-size: 12px;
  line-height: 1.45;
}
.alarm-rule-wizard :deep(.text-\[11px\]),
.alarm-rule-wizard :deep(.text-\[12px\]) {
  font-size: 13px;
  line-height: 1.45;
}
.alarm-rule-wizard :deep(.h-8) {
  height: 36px;
}
</style>
