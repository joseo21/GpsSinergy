<!--
  VARIABLES CALCULADAS: la lista y el editor de scripts.

  El valor sale de un SCRIPT sobre lo que el equipo ya manda. El dato
  crudo no se toca nunca: si el script estaba mal, se corrige la
  definición y se recalcula —medido, rehacer el día entero de la flota a
  la escala objetivo son 2,1 minutos—.

  TRES COSAS QUE LA PANTALLA HACE CUMPLIR, y por qué:

  1. **Nace inactiva y hay que verla corrida antes de activarla.** El
     botón de activar no aparece hasta que la prueba dio resultado para
     ESE script, y la marca va por el TEXTO del script y no por el id:
     una variable nueva se prueba antes de existir, y una editada cambia
     de script sin cambiar de id.
  2. **Dos maneras de probar, y las dos hacen falta.** Con valores
     escritos a mano se itera rápido; sobre LECTURAS REALES se ve lo que
     un valor inventado no tiene —los huecos, los ceros del sensor, los
     textos con espacios—. La previa real muestra también las filas que
     dan «sin dato», que son las que enseñan si el script aguanta un IO
     ausente.
  3. **El historial no se puede perder de vista.** Un informe emitido
     salió con el script que regía entonces.

  Las plantillas vienen del MOTOR y no de acá: son código que tiene que
  compilar con él, y `test_formulas.py` las corre. Una plantilla que dejó
  de compilar se ve en la prueba y no en producción.

  Sólo la ve el administrador de plataforma, y el candado está en la API.
-->
<template>
  <section
    class="flex h-full min-h-0 flex-col overflow-hidden bg-[#f6f8fb]"
    :class="{ 'variables-page': sebastian, 'variables-page-editor': sebastian && editando }"
  >
    <!--
      LA VARIANTE «SEBASTIAN» (19-11-2026, vista previa de Variables): su
      cabecera y su lista, sobre el MISMO estado y las MISMAS acciones de
      este panel. El editor no cambia --su diseño tiene los mismos tres
      pasos--, así que lo que se guarda es lo mismo por construcción.
    -->
    <header v-if="sebastian" class="variables-toolbar">
      <div class="variables-heading">
        <button
          v-if="editando"
          class="variables-back"
          type="button"
          aria-label="Volver a variables calculadas"
          title="Volver"
          data-prueba="variables-volver"
          @click="cerrarEditor"
        >
          <SvgIcon name="chevron-left" /></button
        ><span v-else class="variables-heading-icon"><SvgIcon name="variable-code" /></span>
        <div>
          <h1>
            Variables calculadas <span class="platform-tag">{{ editando ? "PLAT" : "PLATAFORMA" }}</span>
          </h1>
          <p>El valor sale de un script sobre lo que el equipo ya manda. El dato crudo no se toca.</p>
        </div>
      </div>
      <div class="variables-tools">
        <label class="variables-search"
          ><SvgIcon name="search" /><input
            v-model="busqueda"
            type="search"
            aria-label="Buscar variable o señal"
            placeholder="Buscar variable o señal..."
        /></label>
        <label class="variables-filter"
          ><span>{{ editando ? "Variable" : "VARIABLE" }}</span
          ><select
            aria-label="Elegir variable"
            :value="editando?.id || ''"
            @change="elegirDelSelector($event.target.value)"
          >
            <option value="">— elegir —</option>
            <option v-for="v in variables" :key="v.id" :value="v.id">{{ v.clave }}</option>
          </select></label
        >
        <button
          class="variables-clear"
          type="button"
          :disabled="!hayFiltro"
          aria-label="Limpiar filtros"
          title="Limpiar filtros"
          data-prueba="variables-limpiar"
          @click="limpiarFiltros"
        >
          <SvgIcon name="filter-clear" />
        </button>
        <button class="variable-primary" type="button" data-prueba="variables-nueva" @click="nueva">
          <SvgIcon name="plus" />Nueva variable
        </button>
      </div>
      <p v-if="estado" class="variables-estado" data-prueba="variables-estado">{{ estado }}</p>
    </header>
    <!-- ── CABECERA ──────────────────────────────────────────────── -->
    <header v-else class="shrink-0 border-b border-[#d8dee8] bg-white px-4 py-3">
      <div class="flex flex-wrap items-center gap-3">
        <span
          class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#eef2ff] text-[#102372]"
        >
          <svg viewBox="0 0 24 24" class="h-[18px] w-[18px]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <path d="M8 6 3 12l5 6" />
            <path d="m16 6 5 6-5 6" />
          </svg>
        </span>

        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <h2 class="text-[14px] font-black text-[#102372]">Variables calculadas</h2>
            <span class="rounded-md bg-[#eef2ff] px-2 py-0.5 text-[9px] font-black uppercase tracking-[0.04em] text-[#102372]">
              Plataforma
            </span>
          </div>
          <p class="mt-0.5 text-[10px] font-semibold text-slate-500">
            El valor sale de un script sobre lo que el equipo ya manda. El dato crudo no se toca.
          </p>
        </div>

        <label class="relative ml-auto flex items-center">
          <span class="sr-only">Buscar variable</span>
          <svg viewBox="0 0 24 24" class="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            v-model="busqueda"
            type="search"
            placeholder="Buscar variable o señal…"
            class="h-8 w-[220px] rounded-lg border border-[#d8dee8] bg-[#f8fafc] pl-7 pr-2.5 text-[11px] font-bold text-[#172033] outline-none transition focus:border-[#FF6600] focus:ring-2 focus:ring-[#FF6600]/10"
          />
        </label>

        <label v-if="variables.length" class="flex items-center gap-2">
          <span class="text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">Variable</span>
          <select
            class="h-8 min-w-[170px] cursor-pointer rounded-lg border border-[#d8dee8] bg-[#f8fafc] px-2.5 text-[11px] font-black text-[#102372] outline-none focus:border-[#FF6600]"
            :value="editando?.id || ''"
            @change="elegirDelSelector($event.target.value)"
          >
            <option value="">— elegir —</option>
            <option v-for="v in variables" :key="v.id" :value="v.id">{{ v.clave }}</option>
          </select>
        </label>

        <button
          type="button"
          class="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-[#FF6600] px-3 text-[10px] font-black text-white transition hover:bg-[#e65c00]"
          @click="nueva"
        >
          <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">
            <path d="M12 5v14" />
            <path d="M5 12h14" />
          </svg>
          Nueva variable
        </button>
      </div>

      <p v-if="estado" class="mt-2 rounded-lg bg-[#f8fafc] px-3 py-2 text-[10px] font-bold text-[#102372]">
        {{ estado }}
      </p>

      <!--
        EL AVISO NO ES UN ERROR. Rechazar por un campo de la ficha sin
        cargar obligaría a juntar los datos antes de poder guardar el
        script; mientras falten, la variable dice «sin dato» y queda
        visible como pendiente.
      -->
      <p
        v-for="(a, i) in avisos"
        :key="i"
        class="mt-2 flex items-start gap-2 rounded-lg border border-[#FF6600]/30 bg-[#fff7ed] px-3 py-2 text-[10px] font-bold text-[#9a4b00]"
      >
        <svg viewBox="0 0 24 24" class="mt-px h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <path d="M12 9v4" /><path d="M12 17h.01" /><circle cx="12" cy="12" r="9" />
        </svg>
        <span>{{ a }}</span>
      </p>
    </header>

    <!--
      ── EL EDITOR, EN TRES PASOS Y CON UN PIE FIJO ─────────────────

      Antes todo entraba en una pantalla: el editor a la izquierda, las
      solapas de prueba cortadas arriba a la derecha, y abajo los filtros
      y la lista de vehículos en dos columnas angostas que truncaban las
      patentes. «Probar script» y «Guardar» quedaban abajo a la derecha,
      lejos del editor.

      Ahora son tres pasos —el script, probarlo, a qué vehículos— y el
      pie con las tres acciones ESTÁ EN LOS TRES. Que Guardar se vea
      siempre no es comodidad: el requisito es probar antes de guardar, y
      un botón que hay que ir a buscar a otro paso se lee como que el
      paso donde no está no se puede guardar.

      LOS PASOS VAN CON `v-show` Y NO CON `v-if`, a propósito: el editor
      es un `<textarea>` de verdad: con `v-if` se destruye al cambiar de
      paso y vuelve sin cursor, sin selección y sin historial de deshacer.
    -->
    <div v-if="editando" class="flex min-h-0 flex-1 flex-col overflow-hidden">
      <nav class="flex shrink-0 gap-1 border-b border-[#d8dee8] bg-white px-3.5">
        <button
          v-for="p in PASOS"
          :key="p.n"
          type="button"
          class="flex h-10 cursor-pointer items-center gap-2 border-0 border-b-2 bg-transparent px-3 text-[11px] font-black transition"
          :class="paso === p.n
            ? 'border-[#FF6600] text-[#102372]'
            : 'border-transparent text-slate-400 hover:text-[#102372]'"
          @click="paso = p.n"
        >
          <span
            class="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-black"
            :class="paso === p.n ? 'bg-[#FF6600] text-white' : 'bg-[#eef2f7] text-slate-500'"
          >{{ p.n }}</span>
          <!--
            A 320 PX NO ENTRAN LOS TRES NOMBRES COMPLETOS NI LOS CHIPS, y
            una pestaña cortada —«A qué vehícul…»— es exactamente lo que
            esta pantalla vino a arreglar. Con el panel angosto el paso 3
            se llama «Vehículos» y los chips no se dibujan; el número
            sigue estando, que es lo que dice dónde se está.
          -->
          <span class="@md/panel:hidden">{{ p.corto }}</span>
          <span class="hidden @md/panel:inline">{{ p.nombre }}</span>
          <span
            v-if="chipDePaso(p.n)"
            class="hidden rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase tracking-[0.04em] @2xl/panel:inline"
            :class="chipDePaso(p.n).clase"
          >{{ chipDePaso(p.n).texto }}</span>
        </button>
      </nav>

      <!--
        ── PASO 1 · EL SCRIPT ────────────────────────────────────────

        EL ANCHO LO DECIDE EL PANEL, NO LA PANTALLA, así que las medidas
        son `@.../panel` y no `lg:`. Este panel vive en la barra
        izquierda de Activos, que se arrastra entre 320 y 1.600 px: en un
        monitor grande `lg:` dice «pantalla ancha» mientras la barra está
        en 380 y el editor y las variables quedan uno encima del otro en
        media columna. Es el mismo motivo por el que la lista de flota
        usa `@container/panel`.

        Y POR DEBAJO DE 896 PX NO ES UNA FILA DE DOS COLUMNAS SINO UNA
        SOLA QUE SE DESPLAZA. Con `flex-1` en columna, el editor se
        quedaba en CERO de alto —basis 0 y el panel de al lado empujando—
        y la primera corrida mostró la pantalla sin editor.
      -->
      <div
        v-show="paso === 1"
        class="min-h-0 flex-1 overflow-auto p-3.5 @4xl/panel:flex @4xl/panel:gap-2.5 @4xl/panel:overflow-hidden"
      >
        <div class="flex flex-col gap-2.5 @4xl/panel:min-w-0 @4xl/panel:flex-1 @4xl/panel:overflow-auto">
          <!-- Nombre, etiqueta y unidad -->
          <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <label class="flex flex-col gap-1">
              <span class="text-[9px] font-black uppercase tracking-[0.07em] text-slate-400">
                Nombre interno *
              </span>
              <input
                v-model="editando.clave"
                type="text"
                maxlength="40"
                placeholder="litros_estanque"
                class="h-8 rounded-lg border border-[#d8dee8] bg-white px-2.5 font-mono text-[11px] font-bold text-[#172033] outline-none focus:border-[#FF6600]"
              />
            </label>
            <label class="flex flex-col gap-1">
              <span class="text-[9px] font-black uppercase tracking-[0.07em] text-slate-400">
                Cómo se llama para el cliente *
              </span>
              <input
                v-model="editando.etiqueta"
                type="text"
                maxlength="60"
                placeholder="Litros en el estanque"
                data-prueba="campo-etiqueta"
                class="h-8 rounded-lg border bg-white px-2.5 text-[11px] font-bold text-[#172033] outline-none focus:border-[#FF6600]"
                :class="problemaEtiqueta ? 'border-[#e0a0a0]' : 'border-[#d8dee8]'"
              />
              <!--
                El aviso va PEGADO al campo y no al pie: es sobre ESTE
                campo, y un texto gris al final del formulario no se
                asocia con él. Mismo criterio que el «sin rango» de
                Sensores, que vive en la tarjeta de SU sonda.
              -->
              <span
                v-if="problemaEtiqueta"
                data-prueba="aviso-etiqueta"
                class="text-[10px] font-semibold leading-relaxed text-[#b32e2e]"
              >{{ problemaEtiqueta }}</span>
            </label>
            <label class="flex flex-col gap-1">
              <span class="text-[9px] font-black uppercase tracking-[0.07em] text-slate-400">Unidad</span>
              <input
                v-model="editando.unidad"
                type="text"
                maxlength="12"
                placeholder="L"
                class="h-8 rounded-lg border border-[#d8dee8] bg-white px-2.5 text-[11px] font-bold text-[#172033] outline-none focus:border-[#FF6600]"
              />
            </label>
          </div>

          <!--
            MOSTRAR EN EL DETALLE DEL VEHÍCULO.

            Activa y visible no son lo mismo: ACTIVA decide si la
            variable se calcula —es lo que separa probar de publicar— y
            esto decide si además aparece en la tarjeta del mapa. Sin la
            casilla, la única forma de sacar una variable de la tarjeta
            es desactivarla, o sea apagarla para todo.

            Viene MARCADA: agregar una opción no puede cambiar lo que ya
            se veía.
          -->
          <label
            class="flex cursor-pointer items-start gap-2 rounded-lg border border-[#d8dee8] bg-white px-2.5 py-2"
          >
            <input
              v-model="editando.mostrarEnDetalle"
              type="checkbox"
              data-prueba="campo-mostrar-detalle"
              class="mt-0.5 h-3.5 w-3.5 shrink-0 cursor-pointer accent-[#FF6600]"
            />
            <span class="min-w-0">
              <span class="block text-[11px] font-black text-[#102372]">
                Mostrar en el detalle del vehículo
              </span>
              <span class="block text-[10px] font-semibold leading-relaxed text-slate-500">
                Aparece en la tarjeta del mapa al elegir un vehículo alcanzado.
                Desmarcarla no la apaga: se sigue calculando.
              </span>
            </span>
          </label>

          <!-- PLANTILLAS: insertan código listo en el cursor -->
          <div>
            <div class="flex items-baseline gap-2">
              <span class="text-[9px] font-black uppercase tracking-[0.07em] text-slate-400">
                Plantillas
              </span>
              <span class="text-[10px] font-semibold text-slate-400">
                insertan código listo en el cursor
              </span>
            </div>
            <div class="mt-1.5 flex flex-wrap gap-1.5">
              <button
                v-for="p in catalogo.plantillas || []"
                :key="p.id"
                type="button"
                class="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#d8dee8] bg-white px-2.5 text-[10px] font-black text-[#102372] transition hover:border-[#102372] hover:bg-[#f8fafc]"
                @click="usarPlantilla(p)"
              >
                <svg viewBox="0 0 24 24" class="h-3 w-3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">
                  <path d="M12 5v14" /><path d="M5 12h14" />
                </svg>
                {{ p.nombre }}
              </button>
            </div>
          </div>

          <!--
            PANTALLA COMPLETA: SE MUEVE EL EDITOR, NO SE HACE OTRO.
            `<Teleport>` MUDA el nodo al `body` sin desmontar el
            componente, así que el `<textarea>` es el mismo de siempre y
            el texto, el historial de deshacer y el resaltado siguen ahí.
            Un segundo editor dentro de un modal sería otro campo: habría
            que copiarle el texto a la ida y a la vuelta, y el deshacer
            se perdería en cada viaje.

            Hace falta salir del panel —y no basta con `position: fixed`—
            porque la barra lleva `@container/panel`, o sea
            `container-type: inline-size`, que implica `contain: layout`
            y CREA UN BLOQUE CONTENEDOR para los descendientes fijos: un
            `fixed inset-0` adentro se recorta a los 380 px de la barra
            en vez de ocupar la pantalla.

            Sin expandir, el envoltorio va en `display: contents` para no
            meter una caja de más en la columna.
          -->
          <Teleport to="body" :disabled="!expandido">
            <div
              :class="expandido
                ? 'fixed inset-0 z-[2100] flex flex-col gap-2.5 bg-[#0b1020] p-3'
                : 'contents'"
              @keydown.esc="expandir(false)"
            >
              <div v-if="expandido" class="flex shrink-0 items-center gap-2">
                <span class="text-[10px] font-black uppercase tracking-[0.07em] text-[#9fb4e8]">
                  Script de {{ editando.clave || "la variable nueva" }}
                </span>
                <span class="text-[10px] font-semibold text-[#6b7aa3]">
                  Ctrl+Enter prueba · Esc vuelve al panel
                </span>
              </div>

              <div :class="expandido ? 'flex min-h-0 flex-1 gap-2.5' : 'contents'">
                <FleetScriptEditor
                  ref="editor"
                  v-model="editando.formula"
                  :nombre="editando.clave"
                  :funciones="catalogo.funciones || []"
                  :expandido="expandido"
                  @probar="probarAhora(true)"
                  @expandir="expandir"
                />

                <!--
                  «SI CABE», y acá sí se mide la PANTALLA y no el panel:
                  el overlay vive en el `body`, fuera del
                  `@container/panel`, así que la referencia correcta es
                  el viewport. Es la única parte de esta vista donde un
                  `xl:` dice la verdad.

                  Es OTRA instancia a propósito, y no cuesta nada: este
                  panel es de presentación —los datos los trae el padre—
                  así que no dispara ninguna consulta de más. Lo que no
                  se puede duplicar es el editor, que tiene estado.
                -->
                <!--
                  VA ENVUELTO, y el ancho lo pone el envoltorio. La raíz
                  del panel trae `w-full`, que es una utilidad de ancho
                  igual que un `w-[400px]` pasado desde acá: las dos
                  salen en la misma capa de CSS y gana el orden del
                  archivo, no quién la escribió. Pasándole la clase
                  directo, el panel se quedaba con los 1.576 px y el
                  editor con 2 —medido, no supuesto—.
                -->
                <div
                  v-if="expandido"
                  data-prueba="senales-expandido"
                  class="hidden w-[400px] shrink-0 xl:block"
                >
                  <FleetSignalsPanel
                    class="h-full"
                    :datos="senalesDelEquipo"
                    :equipos="catalogo.equipos || []"
                    :equipo="equipoDelPanel"
                    :cargando="cargandoSenales"
                    :error="errorSenales"
                    :faltantes="faltantesDelPanel"
                    :elegidos="editando?.alcance === 'equipos' ? editando.equipos : []"
                    :meta="catalogo.senales || {}"
                    :grupos-de-senal="catalogo.grupos || []"
                    @equipo="elegirEquipoDelPanel"
                    @insertar="insertarSenal"
                  />
                </div>
              </div>
            </div>
          </Teleport>

          <!--
            EL RESULTADO EN VIVO, al lado del editor y no en otro paso.
            Es la respuesta a lo que se está escribiendo; la prueba de
            verdad —con valores a mano y sobre lecturas reales— es el
            paso 2. Correr automáticamente NO marca «probado».
          -->
          <div
            v-if="resultado"
            class="flex flex-wrap items-center gap-2 rounded-lg border border-[#d8dee8] bg-white px-2.5 py-2"
          >
            <span class="text-[9px] font-black uppercase tracking-[0.07em] text-slate-400">
              En vivo
            </span>
            <template v-if="resultado.error">
              <span class="text-[10px] font-bold text-[#b32e2e]">{{ resultado.error }}</span>
            </template>
            <template v-else>
              <span
                v-for="(v, k) in resultado.valores"
                :key="k"
                class="rounded-md bg-[#f8fafc] px-1.5 py-0.5 font-mono text-[10px] font-bold"
                :class="v === null ? 'italic text-slate-400' : 'text-[#102372]'"
              >{{ k }} = {{ v === null ? "sin dato" : v }}</span>
              <span class="text-[10px] font-semibold text-slate-400">
                {{ resultado.pasos }} {{ resultado.pasos === 1 ? "paso" : "pasos" }}
              </span>
            </template>
          </div>

          <!-- AL PIE: lo que se puede usar -->
          <details class="rounded-lg border border-[#d8dee8] bg-white px-3 py-2">
            <summary class="cursor-pointer text-[10px] font-black text-[#102372]">
              Lo que se puede usar · {{ (catalogo.funciones || []).length }} funciones,
              3 entradas y los topes
            </summary>
            <div class="mt-2 flex flex-wrap gap-1.5">
              <span
                v-for="c in ayudaDelMotor"
                :key="c"
                class="rounded-md border border-[#e5eaf1] bg-[#f8fafc] px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700"
              >{{ c }}</span>
            </div>
            <p class="mt-2 text-[10px] font-medium leading-relaxed text-slate-500">
              Un dato que no llegó da «sin dato» y no cero; para que una condición dé «sin
              dato» se escribe <code>else None</code>. Un texto no se puede repetir con
              <code>*</code>. Topes: {{ catalogo.topes?.pasos }} pasos,
              {{ catalogo.topes?.iteraciones }} vueltas por <code>for</code>,
              {{ catalogo.topes?.texto }} caracteres y {{ catalogo.topes?.lista }} elementos.
              <template v-if="(catalogo.ficha || []).length">
                Los campos de la ficha —<code>{{ (catalogo.ficha || []).join(", ") }}</code>— son
                fijos para todo el período y <strong>se leen al calcular</strong>.
              </template>
            </p>
          </details>
        </div>

        <FleetSignalsPanel
          class="mt-2.5 @4xl/panel:mt-0"
          :datos="senalesDelEquipo"
          :equipos="catalogo.equipos || []"
          :equipo="equipoDelPanel"
          :cargando="cargandoSenales"
          :error="errorSenales"
          :faltantes="faltantesDelPanel"
          :elegidos="editando?.alcance === 'equipos' ? editando.equipos : []"
          :meta="catalogo.senales || {}"
          :grupos-de-senal="catalogo.grupos || []"
          @equipo="elegirEquipoDelPanel"
          @insertar="insertarSenal"
        />
      </div>

      <!-- ── PASO 2 · PROBAR ────────────────────────────────────── -->
      <div
        v-show="paso === 2"
        class="min-h-0 flex-1 overflow-auto p-3.5"
      >
        <!--
          LAS DOS FORMAS, UNA AL LADO DE LA OTRA Y LAS DOS A LA VISTA.
          Antes eran solapas y la segunda —la que corre sobre lecturas
          REALES— quedaba escondida detrás de la primera. Hacen falta las
          dos y preguntan cosas distintas: con valores escritos a mano se
          itera rápido, y sobre lecturas reales se ve lo que un valor
          inventado no tiene: los huecos, los ceros del sensor y los
          textos con espacios.
        -->
        <div class="grid gap-2.5 @3xl/panel:grid-cols-[340px_minmax(0,1fr)]">
          <!-- A MANO -->
          <section class="rounded-xl border border-[#d8dee8] bg-white p-3.5 shadow-sm">
            <h3 class="text-[12px] font-black text-[#102372]">Con valores escritos a mano</h3>
            <p class="mt-0.5 text-[10px] font-semibold text-slate-500">
              Un campo por cada señal que el script lee. Vacío entra como «no llegó».
            </p>

            <p v-if="!nombresDelScript.length" class="mt-2.5 text-[10px] font-semibold text-slate-500">
              Escribí un script en el paso 1 y acá aparece un campo por cada señal que lee.
            </p>

            <div v-else class="mt-2.5 space-y-2">
              <label v-for="n in nombresDelScript" :key="n" class="block">
                <span class="font-mono text-[10px] font-black text-slate-500">{{ n }}</span>
                <input
                  v-model="valoresDePrueba[n]"
                  type="text"
                  placeholder="vacío = no llegó"
                  class="mt-1 h-8 w-full rounded-lg border border-[#d8dee8] bg-[#f8fafc] px-2.5 font-mono text-[11px] font-bold text-[#172033] outline-none focus:border-[#FF6600]"
                  @keyup.enter="probarAhora(true)"
                />
              </label>
            </div>

            <div v-if="resultado" class="mt-2.5 overflow-hidden rounded-lg border border-[#d8dee8]">
              <div class="border-b border-[#edf1f5] bg-[#f8fafc] px-2.5 py-1.5 text-[10px] font-black text-[#102372]">
                Resultado
              </div>
              <p v-if="resultado.error" class="px-2.5 py-2 text-[10px] font-bold text-[#b32e2e]">
                {{ resultado.error }}
              </p>
              <table v-else class="w-full text-[11px]">
                <tbody>
                  <tr
                    v-for="(v, k) in resultado.valores"
                    :key="k"
                    class="border-b border-[#f1f5f9] last:border-0"
                  >
                    <td class="px-2.5 py-1.5 font-mono text-slate-500">out["{{ k }}"]</td>
                    <td
                      class="px-2.5 py-1.5 text-right font-black tabular-nums"
                      :class="v === null ? 'italic text-slate-400' : 'text-[#102372]'"
                    >{{ v === null ? "sin dato" : v }}</td>
                  </tr>
                </tbody>
              </table>
              <div
                v-if="!resultado.error"
                class="border-t border-[#edf1f5] bg-[#f8fafc] px-2.5 py-1.5 text-[10px] font-bold text-slate-500"
              >
                {{ resultado.pasos }} {{ resultado.pasos === 1 ? "paso" : "pasos" }}
              </div>
            </div>
          </section>

          <!-- SOBRE LECTURAS REALES -->
          <section class="min-w-0 rounded-xl border border-[#d8dee8] bg-white p-3.5 shadow-sm">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="text-[12px] font-black text-[#102372]">Sobre lecturas reales</h3>
              <label class="ml-auto flex items-center gap-2">
                <span class="text-[9px] font-black uppercase tracking-[0.07em] text-slate-400">
                  Vehículo
                </span>
                <select
                  v-model="equipoDePrueba"
                  data-prueba="prueba-real-equipo"
                  class="h-8 min-w-[200px] cursor-pointer rounded-lg border border-[#d8dee8] bg-[#f8fafc] px-2.5 text-[11px] font-black text-[#102372] outline-none focus:border-[#FF6600]"
                >
                  <option value="">elegí un vehículo</option>
                  <option v-for="e in catalogo.equipos || []" :key="e.deviceId" :value="e.deviceId">
                    {{ e.vehiculo }}
                  </option>
                </select>
              </label>
            </div>
            <p class="mt-0.5 text-[10px] font-semibold text-slate-500">
              Muestra también las filas que dan «sin dato»: son las que enseñan si el
              script aguanta un IO ausente.
            </p>

            <p v-if="probando" class="mt-2.5 text-[10px] font-bold text-slate-500">probando…</p>

            <p v-if="previa?.error" class="mt-2.5 rounded-lg bg-[#fef2f2] px-2.5 py-2 text-[10px] font-bold text-[#b32e2e]">
              {{ previa.error }}
            </p>

            <template v-else-if="previa?.filas?.length">
              <p
                v-if="previa.corte"
                class="mt-2.5 rounded-lg border border-[#b32e2e]/30 bg-[#fef2f2] px-2.5 py-2 text-[10px] font-bold text-[#b32e2e]"
              >
                El script se cortó: {{ previa.corte }}
              </p>
              <p
                v-if="previa.faltan?.length"
                class="mt-2.5 rounded-lg bg-[#fef2f2] px-2.5 py-2 text-[10px] font-bold text-[#b32e2e]"
              >
                Este vehículo no manda: {{ previa.faltan.join(", ") }}.
              </p>
              <p
                v-if="previa.sinCargar?.length"
                class="mt-2.5 rounded-lg border border-[#FF6600]/30 bg-[#fff7ed] px-2.5 py-2 text-[10px] font-bold text-[#9a4b00]"
              >
                Sin cargar en la ficha de este vehículo:
                <code>{{ previa.sinCargar.join(", ") }}</code> — por eso dice «sin dato».
              </p>

              <!--
                LA TABLA COMPLETA Y SIN CORTAR. En la pantalla vieja
                entraba en una columna de 420 px y las entradas quedaban
                ilegibles, que es justo la columna que dice por qué una
                fila dio «sin dato».
              -->
              <div class="mt-2.5 overflow-x-auto">
                <table class="w-full text-left text-[10px]">
                  <thead>
                    <tr class="font-black uppercase tracking-[0.06em] text-slate-400">
                      <th class="pb-1 pr-3">Cuándo</th>
                      <th class="pb-1 pr-3">Lo que usó</th>
                      <th class="pb-1 pr-3 text-right">Dio</th>
                      <th class="pb-1 text-right">Pasos</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="(f, i) in previa.filas" :key="i" class="border-t border-[#f1f5f9]">
                      <td class="whitespace-nowrap py-1 pr-3 tabular-nums text-slate-500">
                        {{ f.cuando }}
                      </td>
                      <td class="py-1 pr-3 font-mono text-slate-500">{{ entradasDe(f) }}</td>
                      <td
                        class="whitespace-nowrap py-1 pr-3 text-right font-black tabular-nums"
                        :class="f.valor === null ? 'italic text-slate-400' : 'text-[#102372]'"
                      >{{ f.valor === null ? "sin dato" : f.valor }}</td>
                      <td class="py-1 text-right tabular-nums text-slate-400">{{ f.pasos }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p class="mt-2 text-[10px] font-semibold text-slate-500">
                Las últimas {{ previa.lecturas }} lecturas de ese vehículo.
                <strong>{{ previa.sinDato }}</strong> dan «sin dato».
              </p>
            </template>

            <p v-else-if="equipoDePrueba" class="mt-2.5 text-[10px] font-semibold text-slate-500">
              Ese vehículo no tiene lecturas de los últimos 60 días.
            </p>
            <p v-else class="mt-2.5 text-[10px] font-semibold text-slate-500">
              Elegí un vehículo y el script corre sobre sus últimas lecturas.
            </p>
          </section>
        </div>
      </div>

      <!-- ── PASO 3 · A QUÉ VEHÍCULOS ───────────────────────────── -->
      <div v-show="paso === 3" class="min-h-0 flex-1 overflow-auto p-3.5">
        <div class="rounded-xl border border-[#d8dee8] bg-white shadow-sm">
          <!-- Los dos niveles de alcance -->
          <div class="flex flex-wrap items-center gap-3 border-b border-[#edf1f5] px-3.5 py-2.5">
            <label class="flex cursor-pointer items-center gap-1.5">
              <input v-model="editando.alcance" type="radio" value="equipos" />
              <span class="text-[11px] font-bold text-[#172033]">Por lista de vehículos</span>
            </label>
            <label class="flex cursor-pointer items-center gap-1.5">
              <input v-model="editando.alcance" type="radio" value="modelo" />
              <span class="text-[11px] font-bold text-[#172033]">Por modelo</span>
            </label>
            <p class="text-[10px] font-medium text-slate-500">
              Si un vehículo queda alcanzado por las dos, manda la de vehículos.
            </p>
          </div>

          <div v-if="editando.alcance === 'modelo'" class="flex flex-wrap gap-1.5 p-3.5">
            <label
              v-for="m in catalogo.modelos || []"
              :key="m"
              class="flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#f8fafc] px-2 py-1 text-[11px] font-bold text-[#172033]"
            >
              <input
                type="checkbox"
                :checked="editando.modelos.includes(m)"
                @change="alternar(editando.modelos, m)"
              />
              {{ m }}
            </label>
          </div>

          <template v-else>
            <!--
              LOS FILTROS, EN UNA SOLA FILA ARRIBA. «Compatibles con este
              script» viene PRENDIDO: sin filtro hay que buscar los
              vehículos a mano entre 101, que es la manera más segura de
              que nadie complete el alcance.

              Y UN FILTRO DE SENSOR A LA VEZ, no varios combinados con Y:
              «Con CAN» y «Con temperatura» son conjuntos casi disjuntos
              en esta flota —15 y 13 de 101— así que combinarlos daría
              cero vehículos y se leería como que la pantalla está rota.
            -->
            <div class="flex flex-wrap items-center gap-1.5 border-b border-[#edf1f5] px-3.5 py-2.5">
              <button
                type="button"
                class="flex h-7 items-center gap-1.5 rounded-lg border px-2 text-[10px] font-black transition"
                :class="soloCompatibles && puedeFiltrarCompatibles
                  ? 'cursor-pointer border-[#FF6600] bg-[#fff7ed] text-[#9a4b00]'
                  : puedeFiltrarCompatibles
                    ? 'cursor-pointer border-[#d8dee8] bg-white text-[#102372]'
                    : 'cursor-not-allowed border-[#e5eaf1] bg-[#f8fafc] text-slate-400'"
                :disabled="!puedeFiltrarCompatibles"
                :title="puedeFiltrarCompatibles
                  ? `Mandan todas las señales que el script lee: ${nombresDeSenales.join(', ')}`
                  : 'Escribí un script que compile y acá se filtra por lo que lee'"
                @click="soloCompatibles = !soloCompatibles"
              >
                <svg viewBox="0 0 24 24" class="h-3 w-3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                Compatibles con este script
                <span class="rounded bg-black/5 px-1 tabular-nums">{{ compatibles.length }}</span>
              </button>

              <span class="h-5 w-px bg-[#e5eaf1]" aria-hidden="true" />

              <button
                v-for="f in FILTROS"
                :key="f.id"
                type="button"
                class="flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border px-2 text-[10px] font-black transition"
                :class="porSensor === f.id
                  ? 'border-[#102372] bg-[#eef2ff] text-[#102372]'
                  : 'border-[#d8dee8] bg-white text-slate-600 hover:border-[#b8c5d8]'"
                @click="porSensor = porSensor === f.id ? '' : f.id"
              >
                {{ f.nombre }}
                <span class="rounded bg-black/5 px-1 tabular-nums">{{ cuantosCon(f.id) }}</span>
              </button>

              <label class="relative ml-auto flex items-center">
                <span class="sr-only">Buscar vehículo</span>
                <svg viewBox="0 0 24 24" class="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
                </svg>
                <input
                  v-model="buscaVehiculo"
                  type="search"
                  placeholder="Buscar vehículo…"
                  class="h-7 w-[190px] rounded-lg border border-[#d8dee8] bg-[#f8fafc] pl-7 pr-2.5 text-[10px] font-bold text-[#172033] outline-none focus:border-[#FF6600]"
                />
              </label>
            </div>

            <!-- EL CONTADOR, grande y arriba de la lista -->
            <div class="flex flex-wrap items-center gap-2 border-b border-[#edf1f5] bg-[#f8fafc] px-3.5 py-2">
              <span class="text-[13px] font-black text-[#102372]">
                {{ editando.equipos.length }}
                {{ editando.equipos.length === 1 ? "vehículo elegido" : "vehículos elegidos" }}
              </span>
              <span class="text-[10px] font-semibold text-slate-500">
                de {{ visibles.length }} en la lista
              </span>
              <!-- LOS QUE NO ESTAN EN ESTA LISTA (pendiente e979de0a): una variable
                   alcanza equipos de cualquier empresa; se nombran, no son un numero. -->
              <span
                v-if="elegidosFuera.length"
                class="text-[10px] font-bold text-amber-700"
                data-prueba="variables-elegidos-fuera"
                :title="elegidosFuera.map((e) => `${e.nombre} (${e.empresa})`).join('\n')"
              >
                · {{ elegidosFuera.length }} de {{ empresasFuera }}: {{ elegidosFuera.slice(0, 3).map((e) => e.nombre).join(", ") }}{{ elegidosFuera.length > 3 ? "…" : "" }}
              </span>
              <button
                type="button"
                class="ml-auto h-7 cursor-pointer rounded-lg bg-[#102372] px-2.5 text-[9px] font-black text-white disabled:cursor-not-allowed disabled:bg-slate-300"
                :disabled="!compatibles.length"
                @click="elegirCompatibles"
              >
                Elegir los {{ compatibles.length }} compatibles
              </button>
              <button
                type="button"
                class="h-7 cursor-pointer rounded-lg border border-[#d8dee8] bg-white px-2.5 text-[9px] font-black text-[#102372]"
                @click="elegirVisibles"
              >
                Los {{ visibles.length }} de la lista
              </button>
              <button
                type="button"
                class="h-7 cursor-pointer rounded-lg border border-[#d8dee8] bg-white px-2.5 text-[9px] font-black text-[#102372]"
                @click="editando.equipos = []"
              >
                Ninguno
              </button>
            </div>

            <!--
              UNA FILA POR VEHÍCULO Y EL NOMBRE COMPLETO. En dos columnas
              angostas las patentes salían cortadas —«HWFY29 - C…»— y el
              nombre es lo único que identifica al vehículo.
            -->
            <table class="w-full text-left">
              <thead>
                <tr class="text-[9px] font-black uppercase tracking-[0.06em] text-slate-400">
                  <th class="w-8 py-1.5 pl-3.5"><span class="sr-only">Elegir</span></th>
                  <th class="py-1.5">Vehículo</th>
                  <th class="hidden py-1.5 @xl/panel:table-cell">Modelo</th>
                  <th class="py-1.5">Sensores</th>
                  <th class="hidden py-1.5 pr-3.5 text-right @2xl/panel:table-cell">
                    Señales
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="e in visibles"
                  :key="e.deviceId"
                  class="cursor-pointer border-t border-[#f1f5f9] transition hover:bg-[#f8fafc]"
                  :class="editando.equipos.includes(e.deviceId) ? 'bg-[#f6f8ff]' : ''"
                  @click="alternar(editando.equipos, e.deviceId)"
                >
                  <td class="py-1.5 pl-3.5">
                    <input
                      type="checkbox"
                      class="cursor-pointer"
                      :checked="editando.equipos.includes(e.deviceId)"
                      @click.stop
                      @change="alternar(editando.equipos, e.deviceId)"
                    />
                  </td>
                  <td class="py-1.5 text-[11px] font-extrabold text-[#172033]">
                    {{ e.vehiculo }}
                  </td>
                  <td class="hidden py-1.5 text-[10px] font-bold text-slate-500 @xl/panel:table-cell">
                    {{ e.modelo }}
                  </td>
                  <td class="py-1.5">
                    <span class="flex flex-wrap gap-1">
                      <span
                        v-for="c in chipsDe(e)"
                        :key="c.texto"
                        class="rounded px-1 py-px text-[8px] font-black uppercase tracking-[0.03em]"
                        :class="c.clase"
                      >{{ c.texto }}</span>
                    </span>
                  </td>
                  <td
                    class="hidden py-1.5 pr-3.5 text-right text-[10px] font-bold tabular-nums text-slate-500 @2xl/panel:table-cell"
                  >
                    {{ (e.senales || []).length }}
                  </td>
                </tr>

                <tr v-if="!visibles.length">
                  <td colspan="5" class="px-3.5 py-3 text-[10px] font-semibold text-slate-500">
                    Ningún vehículo pasa estos filtros. Apagá «Compatibles» para ver el resto.
                  </td>
                </tr>
              </tbody>
            </table>

            <!--
              LO QUE QUEDÓ AFUERA POR LA REGLA DE LOS INFORMES, aparte y
              con el motivo. Estos vehículos MANDAN la clave, así que
              decir solamente «no es compatible» se lee como un error de
              la pantalla. El motivo lo escriben las funciones de los
              informes, no una copia de la regla.
            -->
            <div
              v-if="porLaRegla.length"
              class="border-t border-[#e5eaf1] bg-[#fbfcfe] px-3.5 py-2.5"
            >
              <p class="m-0 text-[10px] font-black uppercase tracking-[0.06em] text-slate-500">
                Quedó afuera por la regla de los informes · {{ porLaRegla.length }}
              </p>
              <div
                v-for="e in porLaRegla"
                :key="e.deviceId"
                class="mt-1.5 flex items-start gap-2"
              >
                <svg viewBox="0 0 24 24" class="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" /><path d="m7 7 10 10" />
                </svg>
                <p class="m-0 text-[10px] font-semibold leading-[15px] text-slate-600">
                  <strong class="text-slate-700">{{ e.vehiculo }}</strong> —
                  manda <code>{{ Object.keys(e.descartadas).join(", ") }}</code> y los
                  informes no lo cuentan como medición.
                  {{ Object.values(e.descartadas)[0] }}
                </p>
              </div>
            </div>
          </template>
        </div>
      </div>

      <!--
        ── EL PIE, EN LOS TRES PASOS ───────────────────────────────

        Probar script, Guardar y Cancelar siempre a la vista. Guardar
        sigue habilitándose SÓLO con una prueba explícita: el botón, el
        Ejecutar del paso 2 o Ctrl+Enter. La corrida automática del
        editor no cuenta, porque si contara Guardar se habilitaría al
        abrir —sobre un resultado que es «sin dato» por construcción— y
        el requisito quedaría en un adorno.
      -->
      <footer class="shrink-0 border-t border-[#d8dee8] bg-white px-3.5 py-2.5">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-[9px] font-black uppercase tracking-[0.07em] text-slate-400">
            Se aplica a
          </span>
          <span class="rounded-full bg-[#eef2ff] px-2.5 py-0.5 text-[9px] font-black text-[#102372]">
            {{ alcanceEnPalabras }}
          </span>
          <p class="text-[10px] font-bold text-slate-400">
            {{ probado
              ? "Queda inactiva: activarla es otro paso."
              : "Guardar se habilita cuando la prueba corrió sin error." }}
          </p>

          <div class="ml-auto flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-prueba="pie-cancelar"
              class="h-9 cursor-pointer rounded-lg border border-[#d8dee8] bg-white px-3 text-[11px] font-black text-slate-500"
              @click="cerrarEditor"
            >
              Cancelar
            </button>
            <button
              type="button"
              data-prueba="pie-probar"
              class="h-9 cursor-pointer rounded-lg border border-[#102372] bg-white px-3.5 text-[11px] font-black text-[#102372] disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400"
              :disabled="probando"
              @click="probarAhora(true)"
            >
              {{ probando ? "Probando…" : "Probar script" }}
            </button>
            <button
              type="button"
              data-prueba="pie-guardar"
              class="h-9 rounded-lg border-0 px-5 text-[11px] font-black text-white transition"
              :class="puedeGuardar ? 'cursor-pointer bg-[#102372]' : 'cursor-not-allowed bg-slate-300'"
              :disabled="!puedeGuardar || guardando"
              :title="problemaEtiqueta || (probado ? '' : 'Probá el script antes de guardar')"
              @click="guardar"
            >
              {{ guardando ? "Guardando…" : "Guardar" }}
            </button>
          </div>
        </div>
      </footer>
    </div>

    <!--
      ── SU LISTA (variante «sebastian») ────────────────────────────
      Las tarjetas a la izquierda, con el script en su consola, y a la
      derecha el «Resumen global» (los mismos cuatro indicadores) y los
      PENDIENTES DE ACTIVAR (decisión del 19-11-2026): su diseño decía
      «pendientes de prueba», y la API no guarda pruebas; lo que sí sabe es
      cuáles están inactivas. «Probar» abre el editor en el paso 2, que es
      donde se activa.
    -->
    <div v-else-if="sebastian" class="variables-content variables-content-overview">
      <div class="variables-home" :class="{ 'variables-home-single': paginaDeVariables.length === 1 }">
        <div class="variables-console-list">
          <article v-for="v in paginaDeVariables" :key="v.id" class="variable-console" :data-prueba="`variable-${v.clave}`">
            <header class="variable-console-header">
              <span class="variable-row-icon"><SvgIcon name="variable-activity" /></span>
              <div class="variable-title">
                <code>{{ v.clave }}</code><span>{{ v.etiqueta }}</span
                ><span class="variable-status" :class="{ paused: !v.activa }">{{ v.activa ? "ACTIVA" : "INACTIVA" }}</span>
              </div>
              <div class="variable-actions">
                <button type="button" :aria-label="`Editar ${v.clave}`" title="Editar variable" @click="abrir(v)">
                  <SvgIcon name="pencil" />
                </button>
                <button
                  v-if="v.activa"
                  type="button"
                  :aria-label="`Pausar ${v.clave}`"
                  title="Pausar variable"
                  class="pause-action"
                  :data-prueba="`pausar-${v.clave}`"
                  @click="cambiarEstado(v, false)"
                >
                  <SvgIcon name="variable-pause" />
                </button>
                <button
                  v-else
                  type="button"
                  :aria-label="`Activar ${v.clave}`"
                  :title="probadas.has(v.formula.trim()) ? 'Activar variable' : 'Para activarla, abrila y probala'"
                  :disabled="!probadas.has(v.formula.trim())"
                  :data-prueba="`activar-${v.clave}`"
                  @click="cambiarEstado(v, true)"
                >
                  <SvgIcon name="variable-play" />
                </button>
                <button
                  type="button"
                  :aria-label="`Historial del script de ${v.clave}`"
                  title="Historial del script"
                  :data-prueba="`historial-${v.clave}`"
                  @click="verVersiones(v)"
                >
                  <SvgIcon name="variable-history" />
                </button>
                <button
                  class="delete-action"
                  type="button"
                  :aria-label="`Eliminar ${v.clave}`"
                  title="Eliminar variable"
                  :data-prueba="`borrar-${v.clave}`"
                  @click="borrar(v)"
                >
                  <SvgIcon name="trash" />
                </button>
              </div>
            </header>
            <pre class="variable-code"><code>{{ v.formula }}</code></pre>
            <p v-if="leeFicha(v)" class="variable-ficha">
              Lee <code>{{ leeFicha(v).join(", ") }}</code> de la ficha del vehículo: se lee al calcular, y sin
              cargar la variable dice «sin dato».
            </p>
            <div class="variable-metadata"><span v-for="d in datosDe(v)" :key="d">{{ d }}</span></div>
            <div v-if="versionesDe === v.id" class="variable-history-inline">
              <p>Historial — un informe emitido salió con el script que regía entonces</p>
              <table>
                <tbody>
                  <tr v-for="h in versiones" :key="h.version">
                    <td><strong>v{{ h.version }}</strong></td>
                    <td>{{ h.evento }}</td>
                    <td>{{ h.cuando }}</td>
                    <td>{{ h.quien }}</td>
                    <td>{{ h.cambios || "—" }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </article>
          <p v-if="!filtradas.length" class="variables-empty">
            {{ variables.length ? "No hay variables que coincidan con la búsqueda." : "No hay variables definidas." }}
          </p>
          <nav v-if="paginasDeVariables > 1" class="variables-pagination" aria-label="Páginas de variables">
            <button type="button" :disabled="paginaVariables === 1" aria-label="Página anterior" @click="paginaVariables--">
              <SvgIcon name="chevron-left" /></button
            ><span>{{ paginaVariables }} / {{ paginasDeVariables }}</span
            ><button
              type="button"
              :disabled="paginaVariables === paginasDeVariables"
              aria-label="Página siguiente"
              @click="paginaVariables++"
            >
              <SvgIcon name="chevron-right" />
            </button>
          </nav>
        </div>
        <aside class="variables-global-summary">
          <h2>Resumen global</h2>
          <div class="variables-metrics" aria-label="Resumen global de variables">
            <div v-for="t in indicadores" :key="t.titulo">
              <span>{{ t.titulo.toUpperCase() }}</span><strong :class="t.clase">{{ t.valor }}</strong><small>{{ t.pie }}</small>
            </div>
          </div>
          <section class="variables-recent" aria-labelledby="variables-recent-title" data-prueba="variables-pendientes">
            <header>
              <h2 id="variables-recent-title">Pendientes de activar</h2>
              <span>{{ inactivas.length }} {{ inactivas.length === 1 ? "pendiente" : "pendientes" }}</span>
            </header>
            <ul v-if="inactivas.length">
              <li v-for="v in inactivas" :key="v.id">
                <span class="variables-recent-marker" aria-hidden="true"></span>
                <div>
                  <strong>{{ v.etiqueta || v.clave }}</strong><code>{{ v.clave }}</code
                  ><span class="pending-test-status">Inactiva: se activa después de probarla</span>
                </div>
                <button class="pending-test-button" type="button" :aria-label="`Probar ${v.clave}`" @click="abrirParaProbar(v)">
                  <SvgIcon name="variable-play" />Probar
                </button>
              </li>
            </ul>
            <p v-else>{{ variables.length ? "Todas las variables están activas." : "Todavía no hay variables registradas." }}</p>
          </section>
        </aside>
      </div>
    </div>

    <!-- ── LA LISTA ──────────────────────────────────────────────── -->
    <div v-else class="min-h-0 flex-1 overflow-auto p-3.5">
      <!-- Cuatro indicadores: el estado de un vistazo -->
      <div class="grid grid-cols-2 gap-2.5 @2xl/panel:grid-cols-4">
        <div
          v-for="t in indicadores"
          :key="t.titulo"
          class="rounded-xl border border-[#d8dee8] bg-white px-3 py-2.5 shadow-sm"
        >
          <p class="text-[9px] font-black uppercase tracking-[0.07em] text-slate-400">
            {{ t.titulo }}
          </p>
          <p class="mt-1 text-[22px] font-black tabular-nums" :class="t.clase">{{ t.valor }}</p>
          <p class="text-[10px] font-semibold text-slate-500">{{ t.pie }}</p>
        </div>
      </div>

      <div v-if="filtradas.length" class="mt-2.5 space-y-2.5">
        <article
          v-for="v in filtradas"
          :key="v.id"
          class="rounded-xl border border-[#d8dee8] bg-white p-3.5 shadow-sm transition hover:border-[#b8c5d8]"
        >
          <div class="flex items-start gap-3">
            <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#e5eaf1] bg-[#f8fafc] text-[#102372]">
              <svg viewBox="0 0 24 24" class="h-[17px] w-[17px]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                <path d="M3 17h4l3-11 4 16 3-9h4" />
              </svg>
            </span>

            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-mono text-[13px] font-black text-[#102372]">{{ v.clave }}</span>
                <span v-if="v.etiqueta" class="text-[12px] font-bold text-slate-500">
                  {{ v.etiqueta }}
                </span>
                <span
                  v-if="v.unidad"
                  class="rounded-md border border-[#e5eaf1] bg-[#f8fafc] px-1.5 py-0.5 text-[9px] font-black text-slate-600"
                >{{ v.unidad }}</span>
                <span
                  class="rounded-full px-2.5 py-0.5 text-[9px] font-black uppercase tracking-[0.04em]"
                  :class="v.activa ? 'bg-[#ecfdf5] text-[#047857]' : 'bg-slate-100 text-slate-500'"
                >{{ v.activa ? "Activa" : "Inactiva" }}</span>
              </div>

              <pre class="mt-1.5 overflow-x-auto rounded-lg bg-[#0d142b] px-2.5 py-2 font-mono text-[11px] leading-[17px] text-[#dfe6f5]">{{ v.formula }}</pre>

              <!--
                LA NOTA DE LA FICHA, derivada del script y no escrita a
                mano. No hay campo «descripción» a propósito: una nota
                derivada no se puede olvidar ni contradecir al script.
              -->
              <p
                v-if="leeFicha(v)"
                class="mt-2 flex items-start gap-2 rounded-lg border border-[#FF6600]/30 bg-[#fff7ed] px-2.5 py-2 text-[10px] font-bold leading-[15px] text-[#9a4b00]"
              >
                <svg viewBox="0 0 24 24" class="mt-px h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                  <path d="M12 9v4" /><path d="M12 17h.01" /><circle cx="12" cy="12" r="9" />
                </svg>
                <span>
                  Lee <code>{{ leeFicha(v).join(", ") }}</code> de la ficha del vehículo. Ese
                  valor <strong>se lee al calcular</strong>: si se corrige, un informe
                  regenerado usa el nuevo. Sin cargar, la variable dice «sin dato».
                </span>
              </p>

              <div class="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-slate-500">
                <span
                  v-for="d in datosDe(v)"
                  :key="d"
                  class="rounded-md border border-[#e5eaf1] bg-[#f8fafc] px-1.5 py-0.5"
                >{{ d }}</span>
              </div>
            </div>

            <div class="flex shrink-0 gap-1.5">
              <button
                type="button"
                aria-label="Editar"
                title="Editar"
                class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#d8dee8] bg-white text-[#102372] transition hover:bg-[#f8fafc]"
                @click="abrir(v)"
              >
                <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                  <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z" />
                </svg>
              </button>
              <button
                v-if="v.activa"
                type="button"
                aria-label="Desactivar"
                title="Desactivar"
                class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#d8dee8] bg-white text-[#b32e2e] transition hover:bg-red-50"
                @click="cambiarEstado(v, false)"
              >
                <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                  <rect x="6" y="5" width="4" height="14" /><rect x="14" y="5" width="4" height="14" />
                </svg>
              </button>
              <button
                v-else-if="probadas.has(v.formula.trim())"
                type="button"
                aria-label="Activar"
                title="Activar"
                class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-[#0f7b3f] text-white"
                @click="cambiarEstado(v, true)"
              >
                <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
                  <path d="M8 5v14l11-7z" />
                </svg>
              </button>
              <button
                type="button"
                aria-label="Historial"
                title="Historial"
                class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#d8dee8] bg-white text-[#102372] transition hover:bg-[#f8fafc]"
                @click="verVersiones(v)"
              >
                <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                  <path d="M12 8v4l3 2" /><path d="M3 12a9 9 0 1 0 9-9" />
                </svg>
              </button>
              <button
                type="button"
                aria-label="Borrar"
                title="Borrar"
                class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-transparent text-slate-400 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                @click="borrar(v)"
              >
                <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                  <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
                </svg>
              </button>
            </div>
          </div>

          <p
            v-if="!v.activa && !probadas.has(v.formula.trim())"
            class="mt-2 text-[10px] font-semibold text-slate-400"
          >
            Para activarla, abrila y probala.
          </p>

          <div v-if="versionesDe === v.id" class="mt-2.5 border-t border-[#edf1f5] pt-2">
            <p class="text-[9px] font-black uppercase tracking-[0.07em] text-slate-400">
              Historial — un informe emitido salió con el script que regía entonces
            </p>
            <table class="mt-1.5 w-full text-left text-[10px]">
              <tbody>
                <tr v-for="h in versiones" :key="h.version" class="border-t border-[#f1f5f9]">
                  <td class="py-1 pr-2 font-black text-[#102372]">v{{ h.version }}</td>
                  <td class="py-1 pr-2">
                    <span class="rounded-md bg-[#f1f5f9] px-1.5 py-0.5 text-[9px] font-black uppercase text-slate-600">
                      {{ h.evento }}
                    </span>
                  </td>
                  <td class="py-1 pr-2 tabular-nums text-slate-500">{{ h.cuando }}</td>
                  <td class="py-1 pr-2 text-slate-500">{{ h.quien }}</td>
                  <!--
                    QUÉ cambió. Desde que una edición puede NO desactivar
                    la variable, dos filas «editada» seguidas pueden ser
                    una corrección de nombre o un cambio de fórmula, y el
                    script sale igual en las dos cuando no se tocó. Las
                    filas anteriores al 19-10-2026 no lo tienen y se
                    muestran sin el detalle: no se registraba, y rellenarlo
                    sería inventarlo.
                  -->
                  <td class="py-1 pr-2 text-slate-500">{{ h.cambios || "—" }}</td>
                  <td class="py-1 font-mono text-slate-500">{{ h.alcance }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </article>
      </div>

      <!-- EL VACÍO -->
      <div
        v-else
        class="mt-2.5 rounded-xl border border-dashed border-[#cbd5e1] bg-white p-7 text-center"
      >
        <span class="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#e5eaf1] bg-[#f8fafc] text-slate-400">
          <svg viewBox="0 0 24 24" class="h-[19px] w-[19px]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <path d="M8 6 3 12l5 6" /><path d="m16 6 5 6-5 6" />
          </svg>
        </span>
        <p class="mt-2 text-[12px] font-black text-[#102372]">
          {{ busqueda ? "Ninguna variable coincide" : "Todavía no hay ninguna variable" }}
        </p>
        <p class="mx-auto mt-1 max-w-[420px] text-[10px] font-semibold leading-[16px] text-slate-500">
          {{ busqueda
            ? "Probá con otro texto."
            : "Nace inactiva, y hay que verla corrida sobre lecturas reales antes de activarla." }}
        </p>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue"
import SvgIcon from "../../icons/SvgIcon.vue"

import FleetScriptEditor from "./FleetScriptEditor.vue"
import FleetSignalsPanel from "./FleetSignalsPanel.vue"
import { OPCION_ELEGIDOS } from "../../../utils/variables/senalesDeElegidos.js"
import {
  activarVariable,
  borrarVariable,
  crearVariable,
  editarVariable,
  probarAMano,
  probarVariable,
  traerSenalesDeEquipo,
  traerVariables,
  traerVersiones,
} from "../../../services/activos/variablesCalculadasService.js"
import { useRoute } from "vue-router"
import { empresaActiva } from "../../../services/reports/empresaActiva.js"

/*
 * `shallowRef` no hace falta acá: son unas pocas definiciones y el editor
 * muta sus campos de a uno, que es el caso en que `shallowRef` deja de
 * repintar. La regla es para lo grande que se reemplaza entero.
 */
const variables = ref([])
const catalogo = ref({})
const editando = ref(null)
const estado = ref("")
const avisos = ref([])
const guardando = ref(false)
const probando = ref(false)
const previa = ref(null)
const resultado = ref(null)
const equipoDePrueba = ref("")
const versionesDe = ref(null)
const versiones = ref([])
const busqueda = ref("")
/* Como se abrio la variable: para saber si hay cambios sin guardar. */
const abiertoComo = ref("")
const buscaVehiculo = ref("")
const valoresDePrueba = reactive({})

/*
 * LOS TRES PASOS. El orden es el del trabajo: se escribe el script, se
 * prueba y se elige a quién se le aplica. No se puede probar lo que no
 * está escrito ni elegir vehículos compatibles con un script que no
 * compila, así que ese orden no es una preferencia de diseño.
 *
 * Los tres son NAVEGABLES en cualquier momento, sin candados: una
 * variable que se está editando se vuelve al paso 1 cien veces, y un
 * asistente que obliga a pasar por el 2 para corregir una letra del
 * script se esquiva escribiendo mal a propósito.
 */
const paso = ref(1)

/*
 * PANTALLA COMPLETA DEL EDITOR.
 *
 * El `<Teleport>` del template MUDA el nodo del editor al `body`; lo que
 * una mudanza se lleva es el FOCO y la SELECCIÓN, no el texto —el texto
 * vive en `editando.formula`—. Así que se anota dónde estaba el cursor
 * antes de mover y se restituye después, o expandir para mirar de cerca
 * una línea larga te deja el cursor al principio.
 *
 * Esc sale, y el escucha se pone y se saca con el estado: un `keydown`
 * global permanente en una vista que vive dentro de Activos se come el
 * Esc de los modales de al lado.
 */
const expandido = ref(false)

const alTeclearGlobal = (ev) => {
  if (ev.key === "Escape" && expandido.value) {
    ev.preventDefault()
    expandir(false)
  }
}

const expandir = async (quiero) => {
  const donde = editor.value?.posicion?.()
  expandido.value = Boolean(quiero)
  if (expandido.value) {
    paso.value = 1
    window.addEventListener("keydown", alTeclearGlobal)
  } else {
    window.removeEventListener("keydown", alTeclearGlobal)
  }
  await nextTick()
  editor.value?.restaurar?.(donde)
}

onBeforeUnmount(() => window.removeEventListener("keydown", alTeclearGlobal))

/*
 * SI EL EDITOR SE CIERRA, EL OVERLAY SE CIERRA CON ÉL.
 *
 * Va con un `watch` sobre `editando` y no tocando `cerrarEditor`,
 * Guardar y Cancelar uno por uno: son tres caminos hoy y el que se
 * agregue mañana se olvida. Sin esto, guardar en pantalla completa
 * dejaba el overlay vacío encima de la pantalla y el escucha de Esc
 * puesto.
 */
watch(editando, (v) => {
  if (!v && expandido.value) expandir(false)
})

const PASOS = [
  { n: 1, nombre: "Script", corto: "Script" },
  { n: 2, nombre: "Probar", corto: "Probar" },
  { n: 3, nombre: "A qué vehículos", corto: "Vehículos" },
]

/*
 * EL CHIP DE CADA PASO dice en qué estado está sin tener que entrar.
 * El del paso 2 es el que importa: es el requisito de probar antes de
 * guardar, dicho donde se decide.
 */
/* En singular cuando es uno: «1 vehículos» se lee como un descuido y
 * hace dudar del resto de los números de la pantalla. */
const alcanceEnPalabras = computed(() => {
  const e = editando.value
  if (!e) return ""
  if (e.alcance === "modelo") {
    const n = e.modelos.length
    return `${n} ${n === 1 ? "modelo" : "modelos"}`
  }
  const n = e.equipos.length
  return `${n} ${n === 1 ? "vehículo" : "vehículos"}`
})

const chipDePaso = (n) => {
  if (n === 1) {
    if (resultado.value?.error) {
      return { texto: "no compila", clase: "bg-[#fef2f2] text-[#b32e2e]" }
    }
    const cuantas = nombresDeSenales.value.length
    if (!cuantas) return null
    return {
      texto: `${cuantas} ${cuantas === 1 ? "señal" : "señales"}`,
      clase: "bg-[#eef2f7] text-slate-600",
    }
  }
  if (n === 2) {
    return probado.value
      ? { texto: "probado", clase: "bg-[#ecfdf5] text-[#047857]" }
      : { texto: "sin probar", clase: "bg-[#fff7ed] text-[#9a4b00]" }
  }
  const cuantos = editando.value?.alcance === "modelo"
    ? (editando.value?.modelos || []).length
    : (editando.value?.equipos || []).length
  return cuantos
    ? { texto: `${cuantos} elegidos`, clase: "bg-[#eef2ff] text-[#102372]" }
    : { texto: "ninguno", clase: "bg-[#fff7ed] text-[#9a4b00]" }
}

/*
 * ── EL PANEL «VARIABLES DISPONIBLES» ───────────────────────────────
 *
 * Lo que mandó UN equipo, con su último valor y su unidad. Se pide por
 * equipo y no para toda la flota: son 500 lecturas de ese vehículo
 * —medido, 31 a 49 ms— y para los 101 juntos sería traer la telemetría
 * de la flota para mostrar una columna.
 */
const senalesDelEquipo = ref(null)
const equipoDelPanel = ref("")
const cargandoSenales = ref(false)
const errorSenales = ref("")

const cargarSenales = async (id) => {
  if (!id || String(id) === OPCION_ELEGIDOS) {
    senalesDelEquipo.value = null
    return
  }
  cargandoSenales.value = true
  errorSenales.value = ""
  try {
    senalesDelEquipo.value = await traerSenalesDeEquipo(id)
  } catch (error) {
    senalesDelEquipo.value = null
    errorSenales.value = `No se pudo leer lo que manda: ${error?.message || error}`
  } finally {
    cargandoSenales.value = false
  }
}

const elegirEquipoDelPanel = (id) => {
  equipoDelPanel.value = id
  /*
   * El mismo vehículo para el panel y para la prueba sobre lecturas
   * reales, mientras no se haya elegido otro a mano. Son la misma
   * pregunta —«¿cómo se ve esto en este camión?»— y dos selectores
   * independientes hacen mirar las señales de uno y el resultado del
   * otro sin notarlo.
   */
  if (!equipoDePrueba.value && String(id) !== OPCION_ELEGIDOS) equipoDePrueba.value = id
  cargarSenales(id)
}

const insertarSenal = (texto) => {
  editor.value?.insertarEnCursor(texto)
}

/*
 * Las señales que el script lee y que el equipo del panel NO manda.
 * Sale de la MISMA lista que el filtro de compatibilidad, así que el
 * aviso del panel y el filtro del paso 3 no pueden contradecirse.
 */
const faltantesDelPanel = computed(() => {
  const e = (catalogo.value.equipos || []).find(
    (x) => String(x.deviceId) === String(equipoDelPanel.value))
  if (!e) return []
  return nombresDeSenales.value.filter((n) => !(e.senales || []).includes(n))
})

/* Lo que el script LEE, que lo devuelve el servidor en cada prueba. Va
 * declarado antes de los filtros que lo usan, y no noventa lineas mas
 * abajo. */
const nombresDelScript = ref([])

/*
 * LOS FILTROS DEL ALCANCE.
 *
 * «Compatibles con este script» arranca PRENDIDO: lo normal es querer
 * los vehículos que pueden dar un valor, y sin filtro hay que buscarlos
 * a mano entre 101.
 */
const soloCompatibles = ref(true)
const porSensor = ref("")

const FILTROS = [
  { id: "can", nombre: "Con CAN" },
  { id: "sondas", nombre: "Con temperatura" },
  { id: "entradas", nombre: "Con entradas digitales" },
  { id: "nivel", nombre: "Con nivel de combustible" },
]

const tieneSensor = (e, id) => {
  const s = e.sensores || {}
  if (id === "can" || id === "nivel") return Boolean(s[id])
  return (s[id] || 0) > 0
}

const cuantosCon = (id) =>
  (catalogo.value.equipos || []).filter((e) => tieneSensor(e, id)).length

/*
 * Las señales que el script lee Y que tiene que mandar el equipo. Los
 * campos de la ficha se sacan: no los manda el equipo, los carga una
 * persona, así que exigirlos dejaría la lista vacía.
 */
const nombresDeSenales = computed(() =>
  (nombresDelScript.value || []).filter((n) => !n.startsWith("ficha_")))

/*
 * Sin un script que compile no hay nombres, y entonces «compatible» no
 * se puede calcular: el filtro se deshabilita y lo dice, en vez de
 * mostrar cero vehículos y parecer roto.
 */
const puedeFiltrarCompatibles = computed(
  () => Boolean(nombresDelScript.value?.length) && !resultado.value?.error,
)

/*
 * COMPATIBLE = manda TODAS las señales que el script lee. Sale de lo que
 * el equipo reportó de verdad en los últimos 30 días, igual que la
 * validación del servidor, y no del diccionario del modelo: dos equipos
 * del mismo modelo mandan cosas distintas según cómo esté cableado cada
 * uno.
 */
const esCompatible = (e) =>
  nombresDeSenales.value.every((n) => (e.senales || []).includes(n))

const compatibles = computed(() =>
  puedeFiltrarCompatibles.value
    ? (catalogo.value.equipos || []).filter(esCompatible)
    : [],
)

const visibles = computed(() => {
  let lista = catalogo.value.equipos || []
  if (soloCompatibles.value && puedeFiltrarCompatibles.value) {
    lista = lista.filter(esCompatible)
  }
  if (porSensor.value) lista = lista.filter((e) => tieneSensor(e, porSensor.value))
  const q = buscaVehiculo.value.trim().toLowerCase()
  if (q) {
    lista = lista.filter((e) =>
      `${e.vehiculo} ${e.modelo || ""}`.toLowerCase().includes(q))
  }
  return lista
})

/*
 * LOS QUE QUEDARON AFUERA POR LA REGLA DE LOS INFORMES, que no es lo
 * mismo que «no manda esa señal». Estos MANDAN la clave y la función del
 * informe no la cuenta como medición: cuatro equipos mandan
 * `dallas_temp_1` siempre en cero y sin el ID de la sonda, y uno manda
 * el nivel siempre en 0 %. Decir sólo «no es compatible» sobre un
 * vehículo que manda la clave se lee como un error de la pantalla, así
 * que van aparte y con el motivo que escribe la función.
 */
const porLaRegla = computed(() => {
  if (!puedeFiltrarCompatibles.value) return []
  const lee = new Set(nombresDeSenales.value)
  return (catalogo.value.equipos || []).filter((e) => {
    const descartadas = Object.keys(e.descartadas || {})
    return descartadas.some((n) => lee.has(n)) && !esCompatible(e)
  })
})

const chipsDe = (e) => {
  const s = e.sensores || {}
  const chips = []
  if (s.can) chips.push({ texto: "CAN", clase: "bg-[#eef2ff] text-[#102372]" })
  if (s.sondas) {
    chips.push({ texto: `${s.sondas}×T°`, clase: "bg-[#e0f2fe] text-[#075985]" })
  }
  if (s.entradas) {
    chips.push({ texto: `${s.entradas}×IN`, clase: "bg-[#f1f5f9] text-slate-600" })
  }
  if (s.nivel) chips.push({ texto: "Nivel", clase: "bg-[#fff3e8] text-[#c2410c]" })
  if (!e.lecturas) {
    chips.push({ texto: "sin reportar", clase: "bg-[#fef2f2] text-[#b32e2e]" })
  }
  return chips
}

/* Se SUMAN a lo ya elegido, no reemplazan: elegir por tandas es el uso. */
const sumar = (ids) => {
  const e = editando.value
  e.equipos = [...new Set([...e.equipos, ...ids])]
}

const elegirCompatibles = () => sumar(compatibles.value.map((e) => e.deviceId))
const elegirVisibles = () => sumar(visibles.value.map((e) => e.deviceId))
const editor = ref(null)

/*
 * LOS SCRIPTS PROBADOS en esta sesión, por su TEXTO y no por el id de la
 * definición. Es lo que de verdad se probó: una variable nueva se prueba
 * antes de existir, y una editada cambia de script sin cambiar de id.
 */
const probadas = ref(new Set())
const comoClave = (f) => String(f || "").trim()
const probado = computed(() => probadas.value.has(comoClave(editando.value?.formula)))

const EJEMPLO = `# Un script lee lo que el equipo manda y escribe variables nuevas.
# El dato crudo no se toca: si esto estaba mal, se corrige y se recalcula.
#
#   var["fuel_level"]                 una señal de este paquete
#   ficha["capacidad_estanque_l"]     un campo de la ficha del vehículo
#   out["mi_variable"] = ...          lo que se guarda
#
# Un dato que no llegó da «sin dato», nunca cero.

out["mi_variable"] = var["fuel_level"]
`

const indicadores = computed(() => {
  const activas = variables.value.filter((v) => v.activa).length
  const equipos = new Set()
  variables.value.forEach((v) => (v.equipos || []).forEach((e) => equipos.add(e)))
  const deFicha = variables.value.filter((v) => leeFicha(v)).length
  return [
    { titulo: "Definiciones", valor: variables.value.length, pie: "de plataforma",
      clase: "text-[#102372]" },
    { titulo: "Activas", valor: activas, pie: activas ? "calculando" : "ninguna todavía",
      clase: activas ? "text-[#047857]" : "text-slate-500" },
    { titulo: "Vehículos alcanzados", valor: equipos.size, pie: "por lista de equipos",
      clase: "text-[#102372]" },
    { titulo: "Leen la ficha", valor: deFicha,
      pie: deFicha ? "dependen de un campo cargado" : "ninguna",
      clase: deFicha ? "text-[#c2410c]" : "text-slate-500" },
  ]
})

const filtradas = computed(() => {
  const q = busqueda.value.trim().toLowerCase()
  if (!q) return variables.value
  return variables.value.filter((v) =>
    `${v.clave} ${v.etiqueta || ""} ${v.formula}`.toLowerCase().includes(q))
})

const ayudaDelMotor = computed(() => [
  'var["…"]', 'ficha["…"]', 'out["…"] =',
  ...(catalogo.value.funciones || []).map((f) => `${f}()`),
  "if / elif / else", "for … in …", "None",
])

/* Los campos de la ficha que este script lee, por su prefijo. */
const leeFicha = (v) => {
  const nombres = (catalogo.value.ficha || []).filter(
    (n) => v.formula.includes(n) || v.formula.includes(n.replace("ficha_", 'ficha["')))
  return nombres.length ? nombres : null
}

const datosDe = (v) => [
  v.alcance === "modelo"
    ? `modelos: ${v.modelos.join(", ")}`
    : `${v.equipos.length} ${v.equipos.length === 1 ? "vehículo" : "vehículos"}`,
  v.destino === "informe" ? "se calcula al consultar" : v.destino,
  `${v.versiones} ${v.versiones === 1 ? "versión" : "versiones"}`,
  ...(v.actualizadoPor ? [`último cambio: ${v.actualizadoPor}`] : []),
]

const alternar = (lista, valor) => {
  const i = lista.indexOf(valor)
  if (i === -1) lista.push(valor)
  else lista.splice(i, 1)
}

const entradasDe = (f) =>
  Object.entries(f.entradas || {})
    .map(([k, v]) => `${k}=${v === null ? "—" : v}`)
    .join("  ") || "—"

// Los elegidos que no estan en la lista de esta empresa, con su nombre y empresa.
const elegidosFuera = computed(() => {
  const enLista = new Set((catalogo.value?.equipos || []).map((e) => String(e.deviceId)))
  const datos = catalogo.value?.equiposElegidos || {}
  return (editando.value?.alcance === "equipos" ? editando.value.equipos : [])
    .filter((id) => !enLista.has(String(id)))
    .map((id) => ({ id, nombre: datos[String(id)]?.nombre || `equipo ${id}`, empresa: datos[String(id)]?.empresa || "otra empresa" }))
})
const empresasFuera = computed(() => {
  const nombres = [...new Set(elegidosFuera.value.map((e) => e.empresa))]
  return nombres.length === 1 ? nombres[0] : `${nombres.length} empresas`
})

const cargar = async () => {
  try {
    const r = await traerVariables(empresaActiva())
    variables.value = r.variables || []
    catalogo.value = r
  } catch (error) {
    estado.value = `No se pudieron leer las variables: ${error?.message || error}`
  }
}

const vacia = () => ({
  id: null, claveOriginal: "", clave: "", etiqueta: "", unidad: "", formula: EJEMPLO,
  conTabla: false, tablaX: "", tablaY: "", alcance: "equipos", modelos: [], equipos: [],
  /* Marcada: agregar una opción no puede cambiar lo que ya se veía. */
  mostrarEnDetalle: true,
})

const nueva = () => {
  editando.value = vacia()
  abiertoComo.value = JSON.stringify(editando.value)
  previa.value = null
  resultado.value = null
  avisos.value = []
  paso.value = 1
  /*
   * EL PANEL ARRANCA EN UN VEHÍCULO, no en «elegí uno». Un panel vacío
   * al abrir es lo mismo que no tenerlo: hay que saber que hay que
   * elegir algo para que aparezca lo que se puede usar. Se elige el
   * primero compatible con el script y, si no hay script todavía, el
   * primero de la flota que esté reportando.
   */
  elegirEquipoDelPanel(equipoSugerido())
}

const abrir = (v) => {
  editando.value = {
    id: v.id, claveOriginal: v.clave, clave: v.clave, etiqueta: v.etiqueta || "",
    unidad: v.unidad || "", formula: v.formula,
    conTabla: Boolean(v.tabla),
    tablaX: (v.tabla?.x || []).join(", "),
    tablaY: (v.tabla?.y || []).join(", "),
    alcance: v.alcance, modelos: [...v.modelos], equipos: [...v.equipos],
    /* `!== false` y no `|| true`: una guardada en false tiene que
       abrirse en false, y `false || true` daria true. */
    mostrarEnDetalle: v.mostrarEnDetalle !== false,
  }
  abiertoComo.value = JSON.stringify(editando.value)
  previa.value = null
  resultado.value = null
  avisos.value = []
  versionesDe.value = null
  paso.value = 1
  /*
   * Al editar, el panel arranca en un vehículo QUE YA TIENE la variable:
   * es el que muestra si el script sigue teniendo sentido ahí. Si el
   * alcance es por modelo, cae en el sugerido.
   */
  /*
   * TANDA 6: con varios vehiculos elegidos, el panel arranca en «los N
   * elegidos» (lo que mandan juntos, con en cuantos). Antes arrancaba en el
   * PRIMERO de la lista, que en produccion no reporta desde el 07-10, y el
   * panel salia vacio. Con uno solo, ese si tiene lecturas; si no, el sugerido.
   */
  const conLecturas = (id) => (catalogo.value.equipos || []).some((e) => String(e.deviceId) === String(id) && e.lecturas)
  elegirEquipoDelPanel(
    v.alcance === "equipos" && (v.equipos || []).length > 1
      ? OPCION_ELEGIDOS
      : (v.equipos || []).find(conLecturas) || equipoSugerido(),
  )
}

/*
 * El vehículo con que arranca el panel: el primero compatible con el
 * script, y si todavía no hay script —o no compila— el primero que esté
 * reportando. Nunca uno sin lecturas: su panel saldría vacío y parecería
 * que el panel está roto.
 */
const equipoSugerido = () => {
  const conLecturas = (catalogo.value.equipos || []).filter((e) => e.lecturas)
  const elegido = compatibles.value.find((e) => e.lecturas) || conLecturas[0]
  return elegido?.deviceId || ""
}

/*
 * «LIMPIAR FILTROS» (16-12-2026): activo con la busqueda O con una variable
 * elegida en el selector «VARIABLE», y deja la lista completa. Hasta esa
 * fecha miraba solo la busqueda: con una variable elegida quedaba bloqueado
 * y no habia forma de volver a la lista desde la barra. Si el editor tiene
 * cambios sin guardar, pregunta antes de cerrarlo.
 */
const hayFiltro = computed(() => Boolean(busqueda.value.trim()) || Boolean(editando.value?.id))
const editadoSinGuardar = () =>
  Boolean(editando.value) && JSON.stringify(editando.value) !== abiertoComo.value
const limpiarFiltros = () => {
  if (editando.value) {
    if (editadoSinGuardar() && !window.confirm(`Hay cambios sin guardar en «${editando.value.clave || "la variable"}». ¿Descartarlos?`)) return
    cerrarEditor()
  }
  busqueda.value = ""
}

const elegirDelSelector = (id) => {
  const v = variables.value.find((x) => String(x.id) === String(id))
  if (v) abrir(v)
}

const cerrarEditor = () => {
  editando.value = null
  previa.value = null
  resultado.value = null
  senalesDelEquipo.value = null
  equipoDelPanel.value = ""
}

const usarPlantilla = (p) => {
  editor.value?.insertar(p.guion)
  /*
   * El nombre interno se completa desde la plantilla SOLO si está
   * vacío: la API exige que `out["x"]` y el nombre coincidan, y pisar
   * un nombre que alguien escribió sería peor que dejarlo desalineado.
   */
  const m = /out\["([a-z0-9_]+)"\]/.exec(p.guion)
  if (m && !editando.value.clave.trim()) editando.value.clave = m[1]
}

const tablaDelEditor = () => {
  const e = editando.value
  if (!e?.conTabla) return null
  const numeros = (t) => String(t || "").split(/[,\s]+/).filter(Boolean).map(Number)
  return { x: numeros(e.tablaX), y: numeros(e.tablaY) }
}

/*
 * La prueba viaja con un respiro: se llama mientras se escribe, para dar
 * la respuesta en vivo.
 *
 * PERO LA CORRIDA AUTOMATICA NO MARCA «PROBADO». Si contara, Guardar se
 * habilitaría solo al abrir el editor --sin que nadie haya mirado nada, y
 * con todos los campos vacíos, o sea sobre un resultado que es «sin
 * dato» por construcción-- y el requisito de probar antes de guardar
 * quedaría en un adorno. Sólo marca una acción EXPLÍCITA: el botón
 * Ejecutar, Probar script o Ctrl+Enter.
 */
let reloj = null
const probarAhora = (explicita = false) => {
  if (reloj) clearTimeout(reloj)
  reloj = setTimeout(() => correrPrueba(explicita), explicita ? 0 : 350)
}

/*
 * LAS DOS PRUEBAS CORREN JUNTAS, no una según la solapa que esté
 * abierta. Eran dos solapas y la de lecturas reales quedaba escondida
 * detrás de la otra: se iteraba con valores inventados y nadie veía lo
 * que el script hace con los huecos y los ceros del sensor, que es lo
 * único que no se puede inventar.
 *
 * La de valores a mano corre SIEMPRE, también mientras se escribe: es la
 * que da la respuesta en vivo del paso 1 y la que devuelve `nombres`,
 * de donde salen los campos del paso 2 y el filtro de compatibles del
 * paso 3. La de lecturas reales corre cuando hay un vehículo elegido y
 * se está mirando el paso 2, o cuando la prueba es EXPLÍCITA -- así
 * escribir en el editor no dispara una consulta a la telemetría por cada
 * tecla.
 */
const correrPrueba = async (explicita = false) => {
  const e = editando.value
  if (!e?.formula?.trim()) return
  const comun = {
    formula: e.formula,
    clave: e.clave || "valor",
    tabla: tablaDelEditor(),
  }
  const conLecturas = Boolean(equipoDePrueba.value) && (explicita || paso.value === 2)
  probando.value = true
  try {
    resultado.value = await probarAMano({ ...comun, valores: { ...valoresDePrueba } })
    nombresDelScript.value = resultado.value.nombres || []

    if (conLecturas) {
      previa.value = await probarVariable({
        ...comun,
        deviceId: Number(equipoDePrueba.value),
      })
      if (previa.value.nombres?.length) nombresDelScript.value = previa.value.nombres
    } else if (!equipoDePrueba.value) {
      previa.value = null
    }

    /*
     * «PROBADO» PIDE LAS DOS, cuando las dos corrieron. Marcarlo con el
     * script compilando sobre valores escritos a mano dejaría activar
     * una variable que nadie vio funcionar sobre un dato de verdad; y
     * exigir siempre la previa real impediría probar un script antes de
     * tener a qué vehículo aplicarlo.
     */
    const aManoBien = !resultado.value.error
    const realBien = !conLecturas
      || (!previa.value?.error && previa.value?.lecturas > 0 && !previa.value?.corte)
    if (explicita && aManoBien && realBien) {
      probadas.value = new Set([...probadas.value, comoClave(e.formula)])
    }
  } catch (error) {
    const msj = { error: String(error?.message || error), filas: [] }
    resultado.value = msj
    if (conLecturas) previa.value = msj
  } finally {
    probando.value = false
  }
}

watch(
  () => [editando.value?.formula, editando.value?.clave, equipoDePrueba.value, paso.value],
  () => probarAhora(false),
)

/*
 * EL NOMBRE PARA EL CLIENTE: OBLIGATORIO Y DISTINTO DE LA CLAVE.
 *
 * El 19-10-2026 la primera variable de producción salió con
 * `etiqueta = "estado_vehiculo"`: el campo estaba LLENO, con el nombre
 * técnico adentro, así que la tarjeta del mapa mostraba una clave con
 * guión bajo. No había ningún defecto de dibujo —mostraba lo guardado—;
 * lo que faltaba era que algo lo impidiera.
 *
 * Las DOS reglas, porque ninguna sola alcanza: obligatorio a secas se
 * cumple pegando la clave, que es justo lo que pasó; y prohibir la copia
 * sin obligar deja el campo vacío.
 *
 * La misma regla está en la API y ahí es donde manda: esto es para que
 * se vea ANTES de apretar Guardar, no para reemplazarla.
 */
const peladoParaComparar = (x) =>
  String(x || "")
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .trim()
    .replace(/\s+/g, " ")

const problemaEtiqueta = computed(() => {
  const e = editando.value
  if (!e) return ""
  const etiqueta = String(e.etiqueta || "").trim()
  if (!etiqueta) {
    return "Hace falta: es el nombre que ve el cliente en la tarjeta del vehículo."
  }
  if (e.clave && peladoParaComparar(etiqueta) === peladoParaComparar(e.clave)) {
    return "Ese es el nombre interno con otra cara. Poné uno que entienda alguien "
      + `que no sabe que adentro se llama «${e.clave}».`
  }
  return ""
})

/* Guardar pide las DOS cosas: el script probado y el nombre del
   cliente. Antes solo miraba `probado`. */
const puedeGuardar = computed(() => probado.value && !problemaEtiqueta.value)

const cuerpo = () => {
  const e = editando.value
  return {
    clave: e.clave, etiqueta: e.etiqueta, unidad: e.unidad, formula: e.formula,
    tabla: tablaDelEditor(), destino: "informe", alcance: e.alcance,
    modelos: e.modelos, equipos: e.equipos,
    mostrarEnDetalle: e.mostrarEnDetalle,
  }
}

const guardar = async () => {
  guardando.value = true
  estado.value = ""
  try {
    const e = editando.value
    const r = e.id ? await editarVariable(e.id, cuerpo()) : await crearVariable(cuerpo())
    avisos.value = r.avisos || []
    /*
     * EL MENSAJE LO DECIDE EL SERVIDOR, no la pantalla: la regla de qué
     * obliga a volver a probar vive del otro lado, y dos versiones de la
     * misma regla se separan solas.
     *
     * Tres finales distintos, porque son tres situaciones distintas y
     * decir «queda inactiva» en las tres —como hasta el 19-10-2026— era
     * mentir en dos de ellas.
     */
    if (r.huboQueDesactivar) {
      estado.value =
        `«${r.clave}» guardada. Cambió ${r.cambios?.join(" y ") || "el script"}, `
        + "así que quedó INACTIVA: hay que probarla y activarla de nuevo."
    } else if (r.activa) {
      estado.value =
        `«${r.clave}» guardada y SIGUE ACTIVA: ${r.cambios?.join(" y ") || "el cambio"} `
        + "no cambia ningún valor calculado."
    } else {
      estado.value =
        `«${r.clave}» guardada y queda inactiva. Ya la viste corrida, así que el botón `
        + "de activar está disponible en la lista."
    }
    editando.value = null
    previa.value = null
    await cargar()
  } catch (error) {
    estado.value = `No se pudo guardar: ${error?.message || error}`
  } finally {
    guardando.value = false
  }
}

const cambiarEstado = async (v, activa) => {
  try {
    await activarVariable(v.id, activa)
    estado.value = activa
      ? `«${v.clave}» activada. Los informes que la pidan la calculan al consultar.`
      : `«${v.clave}» desactivada.`
    await cargar()
  } catch (error) {
    estado.value = `No se pudo cambiar: ${error?.message || error}`
  }
}

const borrar = async (v) => {
  if (!window.confirm(`¿Borrar «${v.clave}» y su historial?`)) return
  try {
    await borrarVariable(v.id)
    estado.value = `«${v.clave}» borrada.`
    await cargar()
  } catch (error) {
    estado.value = `No se pudo borrar: ${error?.message || error}`
  }
}

/* ── LA VARIANTE «SEBASTIAN»: solo dibujo, sobre este mismo estado ── */
const props = defineProps({
  /** «panel» (Configuración) o «sebastian» (su pantalla, vista previa). */
  variante: { type: String, default: "panel" },
})
const sebastian = computed(() => props.variante === "sebastian")
// Sus páginas: de a diez.
const POR_PAGINA_DE_VARIABLES = 10
const paginaVariables = ref(1)
const paginasDeVariables = computed(() => Math.max(1, Math.ceil(filtradas.value.length / POR_PAGINA_DE_VARIABLES)))
const paginaDeVariables = computed(() =>
  filtradas.value.slice((paginaVariables.value - 1) * POR_PAGINA_DE_VARIABLES, paginaVariables.value * POR_PAGINA_DE_VARIABLES))
watch(busqueda, () => {
  paginaVariables.value = 1
})
const inactivas = computed(() => variables.value.filter((v) => !v.activa))
/* «Probar» de sus pendientes: el editor de esa variable, en el paso 2. */
const abrirParaProbar = (v) => {
  abrir(v)
  paso.value = 2
}

const verVersiones = async (v) => {
  if (versionesDe.value === v.id) {
    versionesDe.value = null
    return
  }
  try {
    const r = await traerVersiones(v.id)
    versiones.value = r.versiones || []
    versionesDe.value = v.id
  } catch (error) {
    estado.value = `No se pudo leer el historial: ${error?.message || error}`
  }
}

onMounted(cargar)
// Otra empresa en la direccion: otra flota (pendiente e979de0a).
const rutaActual = useRoute()
watch(() => rutaActual?.params?.empresaId, (nueva, vieja) => { if (nueva && nueva !== vieja) cargar() })
</script>

<style scoped>
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border-width: 0;
}

/*
 * SU PANTALLA DE VARIABLES (variante «sebastian», vista previa
 * 19-11-2026): sus estilos, copiados de su `ConfigurationVariablesView.vue`.
 * Sus clases solo existen en esa variante, y las reglas genéricas
 * (`button`, `select`, la casilla, el foco) quedan acotadas a su cabecera y
 * su lista: sin eso le cambiaban el dibujo a los botones de nuestro editor.
 */
.variables-page { display: flex; flex-direction: column; height: 100%; min-height: 0; padding: 12px; color: #00165c; background: #f5f7fb; box-sizing: border-box; font-size: 12px; }
.variables-toolbar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 16px; flex-shrink: 0; padding: 14px 16px; border: 1px solid #d5deed; border-radius: 8px 8px 0 0; background: white; }
.variables-heading { display: flex; align-items: center; gap: 12px; min-width: 0; }
.variables-heading-icon, .variable-row-icon { display: grid; place-items: center; width: 34px; height: 34px; flex-shrink: 0; border-radius: 6px; background: #eef2ff; }
.variables-heading h1 { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin: 0; font-size: 18px; font-weight: 800; }
.platform-tag { padding: 3px 6px; border-radius: 3px; background: #edf2ff; font-size: 10px; }
.variables-heading p { margin: 5px 0 0; color: #526585; font-size: 12px; line-height: 1.5; }
.variables-tools { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; flex: 1; min-width: 480px; }
.variables-search { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 180px; padding: 0 10px; border: 1px solid #ccd8eb; border-radius: 5px; background: #f9fbfe; color: #8498b8; }
.variables-search input { width: 100%; min-width: 0; height: 36px; padding: 0; border: 0; background: transparent; color: #102372; font: inherit; font-size: 13px; outline: none; }
.variables-page .variables-clear { width: 38px; height: 38px; padding: 8px; flex-shrink: 0; }
.variables-filter { display: flex; align-items: center; gap: 8px; }
.variables-filter > span { font-size: 12px; font-weight: 600; color: #526585; }
.variables-filter select { min-width: 160px; }
.variables-page :is(.variables-toolbar, .variables-content) select { height: 38px; padding: 0 10px; border: 1px solid #ccd8eb; border-radius: 5px; background: #f9fbfe; color: #102372; font: inherit; }
.variables-page :is(.variables-toolbar, .variables-content) button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 32px; padding: 7px 10px; border: 1px solid #ccd8eb; border-radius: 5px; background: white; color: #102372; font: inherit; cursor: pointer; }
.variables-page :is(.variables-toolbar, .variables-content) .variable-primary { min-height: 38px; background: #ff6600; border-color: #ff6600; color: white; font-size: 13px; font-weight: 700; }
.variables-content { flex: 1; min-height: 0; overflow: auto; padding: 14px; border: 1px solid #d5deed; border-top: 0; border-radius: 0 0 8px 8px; }
.variables-metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 12px; }
.variables-metrics > div { padding: 14px 16px; border: 1px solid #d5deed; border-radius: 7px; background: white; box-shadow: 0 1px 2px #10237214; }
.variables-metrics span { display: block; color: #8198bd; font-size: 9px; font-weight: 800; }
.variables-metrics strong { display: block; margin: 8px 0 5px; font-size: 24px; line-height: 1; }
.variables-metrics small { font-size: 10px; color: #526585; }
.variables-metrics .metric-active { color: #008a6a; }
.variables-metrics .metric-muted { color: #647a9e; }
.variables-list { display: grid; gap: 12px; }
.variable-row { display: flex; align-items: flex-start; gap: 12px; padding: 14px; border: 1px solid #d5deed; border-radius: 7px; background: white; box-shadow: 0 1px 2px #10237214; }
.variable-row-icon { width: 32px; height: 32px; border: 1px solid #dce4ef; background: #f8faff; }
.variable-main { flex: 1; min-width: 0; }
.variable-title { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin: 1px 0 8px; }
.variable-title > code { font-weight: 700; font-size: 12px; overflow-wrap: anywhere; }
.variable-title > span:not(.variable-status) { color: #526585; }
.variable-status { padding: 3px 8px; border-radius: 4px; background: #e7faf3; color: #008364; font-size: 9px; font-weight: 800; }
.variable-status.paused { background: #fff1e5; color: #a64c00; }
.variable-code { margin: 0; padding: 14px 16px; border-radius: 6px; background: #0e152b; color: #b8dfff; font-family: Consolas, monospace; font-size: 12px; line-height: 1.7; white-space: pre-wrap; overflow-wrap: anywhere; tab-size: 4; }
.variable-metadata { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.variable-metadata span { padding: 3px 6px; border: 1px solid #dce4ef; border-radius: 3px; background: #f8faff; color: #526585; font-size: 10px; }
.variable-actions { display: flex; align-items: center; gap: 5px; flex-shrink: 0; }
.variable-actions button { width: 30px; height: 30px; min-height: 30px; padding: 6px; }
.variable-actions .pause-action { color: #d43c45; }
.variable-actions .delete-action { border-color: transparent; color: #8b9db9; }
.variables-footer { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 12px; margin-top: 14px; color: #8495b1; font-size: 10px; }
.variables-footer nav, .variable-picker-pagination { display: flex; align-items: center; gap: 10px; }
.variables-empty { padding: 40px 12px; text-align: center; color: #647a9e; }
.variables-error { padding: 10px 12px; margin: 0 0 12px; border: 1px solid #f0b6bf; border-radius: 5px; background: #fff0f1; color: #a31f32; line-height: 1.5; }
.variables-page :is(.variables-toolbar, .variables-content) :deep(.svg-icon-wrapper) { width: 17px; height: 17px; flex-shrink: 0; }
.variable-dialog { width: min(860px, calc(100vw - 32px)); height: min(820px, calc(100dvh - 32px)); max-width: none; max-height: none; box-sizing: border-box; padding: 0; border: 1px solid #d5deed; border-radius: 8px; color: #102372; font-size: 13px; }
.variable-dialog[open] { display: flex; flex-direction: column; }
.variable-dialog::backdrop { background: #14203199; }
.variable-dialog > header { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-shrink: 0; padding: 18px 22px; border-bottom: 1px solid #d5deed; }
.variable-dialog h2 { margin: 4px 0 0; font-size: 20px; }
.variable-dialog header small { font-size: 10px; color: #647a9e; }
.variable-dialog > form { display: flex; flex-direction: column; flex: 1; min-height: 0; }
.variable-dialog-body { flex: 1; min-height: 0; padding: 18px 22px; overflow: auto; }
.variable-form-fields { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 16px; }
.variable-form-fields label, .variable-script-field { display: flex; flex-direction: column; gap: 8px; font-weight: 600; }
.variable-form-fields input { min-width: 0; height: 36px; border: 1px solid #ccd8eb; border-radius: 5px; padding: 0 10px; font: inherit; font-weight: 400; }
.variable-script-field textarea { width: 100%; height: 200px; box-sizing: border-box; resize: vertical; padding: 12px; border: 1px solid #ccd8eb; border-radius: 5px; background: #0e152b; color: #b8dfff; font: 12px/1.7 Consolas, monospace; }
.variable-profile { display: flex; align-items: center; gap: 8px; margin: 14px 0; }
.variable-asset-picker { padding-top: 14px; border-top: 1px solid #d5deed; }
.variable-picker-heading { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; }
.variable-picker-heading h3 { margin: 0; font-size: 14px; }
.variable-picker-heading h3 span { margin-left: 8px; color: #647a9e; font-size: 11px; font-weight: 400; }
.variable-picker-tools { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 12px 0 6px; }
.variable-picker-tools label { display: flex; gap: 8px; align-items: center; }
.variable-asset-rows { max-height: 220px; overflow: auto; }
.variable-asset-rows label { display: grid; grid-template-columns: 18px minmax(100px, 1fr) minmax(0, 2fr); gap: 10px; padding: 10px 0; border-bottom: 1px solid #edf2f8; overflow-wrap: anywhere; }
.variable-asset-rows span { color: #647a9e; }
.variable-picker-pagination { justify-content: flex-end; margin-top: 10px; }
.variable-dialog footer { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 10px; flex-shrink: 0; padding: 14px 22px; border-top: 1px solid #d5deed; }
.variable-dialog footer > span { flex: 1; font-size: 11px; color: #647a9e; }
.variable-history-select { display: flex; flex-direction: column; gap: 8px; margin-bottom: 16px; }
.variable-history-select select { width: 100%; }
:is(.variables-toolbar, .variables-content) button:disabled { opacity: .45; cursor: not-allowed; }
:is(.variables-toolbar, .variables-content) input[type=checkbox] { accent-color: #ff6600; }
:is(.variables-toolbar, .variables-content) :is(button, input, select, textarea):focus-visible { outline: 2px solid #ff6600; outline-offset: 2px; }
.variables-search:focus-within { border-color: #102372; background: white; outline: none; }
.variables-search input:focus-visible { border: 0; outline: none; box-shadow: none; }
@media (max-width: 1000px) { .variables-toolbar { align-items: flex-start; } .variables-tools { width: 100%; } .variables-search { flex: 1; } .variables-search input { width: 100%; } .variable-row { flex-wrap: wrap; } .variable-main { flex-basis: calc(100% - 48px); } .variable-actions { margin-left: 44px; } }
@media (max-width: 600px) { .variables-page { padding: 8px; } .variables-toolbar { padding: 12px; } .variables-heading p { line-height: 1.5; } .variables-heading h1 { font-size: 14px; } .variables-tools { gap: 8px; } .variables-tools > .variables-search { flex-basis: 100%; } .variables-filter { flex: 1; min-width: 0; } .variables-filter select { min-width: 0; width: 100%; } .variables-content { padding: 10px; } .variables-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; } .variables-metrics > div { padding: 12px; } .variable-row { padding: 10px; gap: 8px; } .variable-row-icon { display: none; } .variable-main { flex-basis: 100%; } .variable-actions { margin-left: 0; } .variable-code { font-size: 11px; padding: 12px; } .variable-form-fields { grid-template-columns: 1fr; } .variable-dialog-body, .variable-dialog > header { padding: 16px; } .variable-asset-rows label { grid-template-columns: 18px minmax(0, 1fr); } .variable-asset-rows span { grid-column: 2; } }
.variables-content-editing { padding: 0; overflow: hidden; }
.variables-page-editor { background: white; }
.variables-page-editor .variables-toolbar { border-bottom-color: #e2e8f2; padding: 14px 16px; }
.variables-page-editor .variables-heading h1 { font-size: 18px; }
.variables-page-editor .variables-heading p { font-size: 12px; line-height: 1.5; }
.variables-page-editor .platform-tag { font-size: 10px; padding: 3px 6px; }
.variables-page .variables-back { width: 38px; height: 38px; padding: 9px; border: 0; background: #eef2ff; flex-shrink: 0; }
.variables-page-editor .variables-tools { gap: 12px; }
.variables-page-editor .variables-filter > span { font-size: 12px; font-weight: 600; }
.variables-page-editor .variables-filter select { height: 38px; font-size: 12px; }
.variables-page-editor .variables-search input { height: 36px; font-size: 13px; }
.variables-page-editor .variable-primary { height: 38px; font-size: 13px; }
.variables-page-editor .variables-clear { height: 38px; width: 38px; }
@media(max-width:600px) { .variables-page-editor .variables-toolbar { padding: 14px 12px; } .variables-page-editor .variables-heading h1 { font-size: 17px; } .variables-page-editor .variables-heading p { font-size: 11px; } .variables-page-editor .variables-tools { gap: 8px; } }
@media(max-width:1000px) { .variables-tools { min-width: 0; flex-basis: 100%; } }
.variables-content-overview { display: flex; flex-direction: column; padding: 20px; background: white; }
.variables-content-overview > .variables-footer { flex-shrink: 0; }
.variables-home { display: grid; grid-template-columns: minmax(0, 2.3fr) minmax(300px, 1fr); grid-template-rows: minmax(0, 1fr); gap: 20px; flex: 1; min-height: 380px; padding: 0; background: white; border: 0; border-radius: 0; }
.variables-console-list { min-width: 0; min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: 22px; }
.variable-console { min-width: 0; }
.variables-home-single .variable-console { display: flex; flex-direction: column; flex: 1; min-height: 0; }
.variables-home-single .variable-console > .variable-code { flex: 1; max-height: none; min-height: 220px; }
.variables-home-single .variable-console-header, .variables-home-single .variable-metadata { flex-shrink: 0; }
.variable-console-header { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; min-height: 54px; box-sizing: border-box; padding-bottom: 16px; margin-bottom: 16px; border-bottom: 1px solid #d5deed; }
.variable-console-header .variable-title { flex: 1; min-width: 0; }
.variable-console-header .variable-actions { margin: 0; }
.variable-console > .variable-code { min-height: 300px; max-height: 520px; overflow: auto; white-space: pre; font-size: 13px; padding: 22px; line-height: 1.9; }
.variable-console + .variable-console { border-top: 1px solid #d5deed; padding-top: 22px; }
.variables-pagination { display: flex; align-items: center; justify-content: flex-end; gap: 12px; }
@media(max-width:600px) { .variable-console > .variable-code { min-height: 230px; padding: 14px; font-size: 11px; } .variable-console-header .variable-actions { flex-basis: 100%; justify-content: flex-end; } }
.variable-unselected { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px; min-width: 0; background: #f8faff; border: 1px dashed #ccd8eb; border-radius: 6px; }
.variable-unselected-icon { display: grid; place-items: center; width: 52px; height: 52px; background: #edf2ff; border-radius: 8px; color: #647a9e; }
.variable-unselected h2 { margin: 0; font-size: 17px; font-weight: 600; color: #647a9e; }
.variables-global-summary { display: flex; flex-direction: column; min-width: 0; min-height: 0; border-left: 1px solid #d5deed; padding-left: 20px; }
.variables-global-summary h2 { margin: 0 0 16px; color: #526585; font-size: 12px; font-weight: 700; }
.variables-global-summary > h2 { display: flex; align-items: center; min-height: 54px; box-sizing: border-box; padding-bottom: 16px; border-bottom: 1px solid #d5deed; flex-shrink: 0; }
.variables-global-summary .variables-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: auto auto; flex: none; margin-bottom: 0; gap: 10px; }
.variables-global-summary .variables-metrics > div { display: flex; flex-direction: column; justify-content: flex-start; min-width: 0; padding: 12px 14px; }
.variables-global-summary .variables-metrics strong { font-size: 24px; margin: 8px 0 5px; }
.variables-global-summary .variables-metrics span { overflow-wrap: anywhere; line-height: 1.5; }
.variables-recent { display: flex; flex-direction: column; flex: 1; min-height: 0; margin-top: 24px; padding-top: 18px; border-top: 1px solid #d5deed; }
.variables-recent > header, .variables-recent > p { flex-shrink: 0; }
.variables-recent > .variables-pagination { flex-shrink: 0; padding-top: 10px; border-top: 1px solid #e8edf5; background: white; }
.variables-recent > header { display: flex; align-items: baseline; flex-wrap: wrap; justify-content: space-between; gap: 8px; margin-bottom: 4px; }
.variables-recent header h2 { margin: 0; }
.variables-recent header > span, .variables-recent > p { color: #8495b1; font-size: 10px; }
.variables-recent ul { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; scrollbar-gutter: stable; margin: 0; padding: 0; list-style: none; }
.variables-recent li { display: flex; align-items: flex-start; gap: 10px; padding: 16px 0; border-bottom: 1px solid #e8edf5; }
.variables-recent-marker { width: 7px; height: 7px; border-radius: 50%; background: #ff6600; margin-top: 5px; flex-shrink: 0; }
.variables-recent li > div { display: grid; gap: 5px; min-width: 0; flex: 1; }
.variables-recent strong { font-size: 12px; overflow-wrap: anywhere; }
.variables-recent code { color: #647a9e; font-size: 10px; overflow-wrap: anywhere; }
.variables-recent li div > span, .variables-recent time { color: #647a9e; font-size: 10px; overflow-wrap: anywhere; }
.variables-recent li button { width: 30px; height: 30px; padding: 6px; flex-shrink: 0; }
.variables-recent li .pending-test-button { width: auto; padding: 6px 10px; color: #a34200; background: #fff5ed; border-color: #ffd6b8; font-size: 11px; }
.variables-recent li div > .pending-test-status { color: #a66a22; font-size: 10px; }
.variables-recent li div > .pending-test-error { color: #b42335; }
.variables-test-error { color: #b42335; line-height: 1.5; }
@media(max-width: 900px) { .variables-home { grid-template-columns: minmax(0, 1fr); padding: 16px; } .variable-unselected { min-height: 240px; } .variables-global-summary { border-left: 0; padding-left: 0; } }
.variable-row { display: grid; grid-template-columns: 34px minmax(0, 1fr) auto; align-items: center; gap: 14px; padding: 20px; }
.variable-main { display: contents; }
.variable-title { margin: 0; min-width: 0; }
.variables-page .variable-open { padding: 0; min-height: 28px; border: 0; background: transparent; font-size: 15px; font-weight: 800; text-align: left; overflow-wrap: anywhere; }
.variables-page .variable-open:hover { text-decoration: underline; }
.variable-title > code { font-family: inherit; font-size: 18px; font-weight: 800; }
.variable-title > span:not(.variable-status) { font-size: 13px; }
.variable-actions { margin: 0; }
.variable-actions button { width: 36px; height: 36px; }
.variable-overview { grid-column: 1 / -1; display: grid; grid-template-columns: minmax(0, 2fr) minmax(300px, 1fr); gap: 22px; padding-top: 20px; border-top: 1px solid #d5deed; align-items: stretch; }
.variable-overview > .variable-code { min-width: 0; min-height: 340px; max-height: 520px; overflow: auto; white-space: pre; padding: 22px; font-size: 13px; line-height: 1.9; }
.variable-information { min-width: 0; border-left: 1px solid #d5deed; padding-left: 22px; }
.variable-information h2, .variable-inputs h3 { margin: 0 0 12px; color: #647a9e; font-size: 11px; font-weight: 700; }
.variable-facts { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.variable-facts > div { padding: 14px; background: #f5f8fd; border: 1px solid #dce4ef; border-radius: 6px; }
.variable-facts span, .variable-facts small { display: block; color: #647a9e; font-size: 10px; }
.variable-facts strong { display: block; margin: 8px 0; font-size: 25px; line-height: 1; }
.variable-facts .variable-fact-status { font-size: 20px; color: #a64c00; }
.variable-facts .variable-fact-status.is-active { color: #008364; }
.variable-picker-list { background: white; border: 1px solid #d5deed; border-radius: 7px; padding: 16px; }
.variable-picker-list h2 { margin: 0 0 12px; font-size: 14px; }
.variables-page .variable-picker-list button { width: 100%; display: flex; justify-content: flex-start; gap: 12px; padding: 14px 10px; border: 0; border-top: 1px solid #e2e9f3; border-radius: 0; text-align: left; }
.variable-picker-list button strong, .variable-picker-list button span { overflow-wrap: anywhere; min-width: 0; }
.variable-picker-list button span { color: #647a9e; }
.variable-picker-list button :deep(.svg-icon-wrapper:last-child) { margin-left: auto; }
.variables-page .variable-picker-list button:hover { background: #f5f8fd; }
.variable-information dl { margin: 16px 0; }
.variable-information dl > div { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); gap: 12px; padding: 9px 0; border-bottom: 1px solid #e2e9f3; }
.variable-information dt { color: #647a9e; }
.variable-information dd { margin: 0; overflow-wrap: anywhere; }
.variable-information dd small { display: block; margin-top: 4px; color: #647a9e; font-size: 10px; }
.variable-inputs code { display: inline-block; margin: 0 6px 6px 0; padding: 4px 7px; border-radius: 3px; background: #edf2ff; font-size: 11px; overflow-wrap: anywhere; max-width: 100%; box-sizing: border-box; }
.variable-inputs > span { color: #647a9e; font-size: 11px; }
.variable-execution { display: flex; align-items: flex-start; gap: 7px; margin: 12px 0 0; color: #647a9e; font-size: 10px; line-height: 1.5; }
@media (max-width: 1000px) { .variable-overview { grid-template-columns: minmax(0, 1fr); } .variable-information { border-left: 0; border-top: 1px solid #d5deed; padding: 18px 0 0; } .variable-overview > .variable-code { min-height: 220px; max-height: 360px; } }
@media (max-width: 600px) { .variable-row { grid-template-columns: minmax(0, 1fr); padding: 14px; } .variable-title > code { font-size: 16px; } .variable-actions { grid-row: 2; justify-content: flex-end; } .variable-overview { gap: 14px; padding-top: 14px; } .variable-overview > .variable-code { padding: 14px; font-size: 11px; } }
@media (max-width: 760px) { .variables-content-editing { overflow: auto; } }
@media(max-width: 900px) { .variables-home { flex: initial; grid-template-rows: auto; } .variables-console-list { overflow: visible; } .variables-global-summary { padding-left: 0; } .variables-recent { flex: none; } .variables-recent ul { flex: none; max-height: 360px; } .variables-global-summary .variables-metrics { grid-template-rows: auto auto; } .variables-home-single .variable-console > .variable-code { min-height: 260px; max-height: 480px; } }
@media(max-width:600px) {
  .variables-heading h1, .variables-page-editor .variables-heading h1 { font-size: 16px; }
  .variables-heading p, .variables-page-editor .variables-heading p { font-size: 11px; }
  .variables-toolbar, .variables-page-editor .variables-toolbar { padding: 12px; }
  .variables-content-overview { padding: 12px; }
  .variables-home { padding: 0; }
}
/* Lo nuestro que su diseño no tenía con clase propia. */
.variables-estado { flex-basis: 100%; margin: 8px 0 0; border-radius: 8px; background: #f8fafc; padding: 8px 12px; font-size: 12px; font-weight: 700; color: #102372; }
.variable-ficha { margin: 8px 0 0; border: 1px solid rgb(255 102 0 / 30%); border-radius: 8px; background: #fff7ed; padding: 8px 10px; font-size: 12px; font-weight: 700; color: #9a4b00; }
.variable-history-inline { margin-top: 10px; border-top: 1px solid #edf1f5; padding-top: 8px; font-size: 12px; color: #526585; }
.variable-history-inline p { margin: 0 0 6px; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #94a3b8; }
.variable-history-inline table { width: 100%; border-collapse: collapse; }
.variable-history-inline td { border-top: 1px solid #f1f5f9; padding: 4px 8px 4px 0; }
/* EN UNA SOLA COLUMNA (900 px o menos) su `.variables-home` queda con
   `flex: initial` y se ENCOGE hasta su mínimo de 380 px dentro de una
   columna de alto fijo: las tarjetas que no entraban se derramaban por
   encima del «Resumen global». Ahí mide lo que su contenido y se desplaza
   la caja de afuera. `variables_previa.mjs` lo mide. */
@media (max-width: 900px) {
  .variables-home { flex: none; }
}
.variable-console { flex-shrink: 0; }
</style>
