<!--
  EL SELECTOR DE SEÑALES DE UNA REGLA (28-10-2026).

  **El panel «Variables disponibles» ocupaba media pantalla FIJA** al lado
  del editor para ofrecer 54 señales, de las cuales una regla usa casi
  siempre media docena. Y como el editor vive en una columna angosta, el
  panel y los campos se peleaban el ancho todo el tiempo.

  Ahora el campo «Qué señal» son OCHO TARJETAS --las que más equipos de
  esta flota mandan, ordenadas por el servidor-- y el resto vive en una
  VENTANA que se abre cuando hace falta: buscador arriba, categorías a la
  izquierda, señales a la derecha.

  DOS PRESENTACIONES, UN COMPONENTE (`compacto`):

    normal     la condición «valor de una señal»: tarjetas + «Ver las N
               señales» + la elegida con su «Cambiar»
    compacto   una expresión de la combinada, que vive en una fila de
               campos: sólo el nombre elegido y el botón que abre la
               ventana

  Y ESO SACÓ UN MECANISMO ENTERO: antes había UN panel compartido abajo y
  «un clic llena la expresión EN FOCO», porque el panel no sabía a quién
  le hablaba. Ahora cada expresión tiene su propio selector y emite lo que
  eligió; el foco no existe.

  LA VENTANA VA POR `Teleport` AL `body` (o al MODAL abierto que la
  contenga, ver `destino`), y no es decoración: el editor
  vive dentro de `@container/panel`, o sea `container-type: inline-size`,
  que implica `contain: layout` y **crea un bloque contenedor para los
  descendientes fijos**. Un `fixed inset-0` adentro se recortaría al ancho
  de esa columna. Es la misma razón por la que el editor de scripts a
  pantalla completa se teletransporta.
-->
<template>
  <div ref="raiz">
    <!-- ── LA ELEGIDA, con su «Cambiar» ─────────────────────────── -->
    <div
      v-if="elegida && !compacto"
      data-prueba="senal-elegida"
      class="flex items-center gap-2 rounded-[10px] border border-[#102372] bg-[#eef2ff] p-2.5"
    >
      <div class="min-w-0 flex-1">
        <p class="m-0 truncate text-[11px] font-black text-[#102372]">
          {{ elegida.etiqueta || elegida.nombre }}
        </p>
        <p class="m-0 mt-px truncate font-mono text-[10px] font-bold text-slate-500">
          {{ elegida.nombre }}
          <span v-if="unidad" class="font-sans">· {{ unidad }}</span>
        </p>
      </div>
      <button
        type="button"
        data-prueba="cambiar-senal"
        class="shrink-0 rounded-lg border border-[#102372] bg-white px-2 py-1 text-[9px] font-black uppercase tracking-[0.05em] text-[#102372] hover:bg-[#eef2ff]"
        @click="abrir"
      >
        Cambiar
      </button>
    </div>

    <!-- ── LAS OCHO TARJETAS ────────────────────────────────────── -->
    <template v-else-if="!compacto">
      <!--
        DOS COLUMNAS EN TELÉFONO Y CUATRO DESDE `@xl`, y la referencia es
        el CONTENEDOR y no la pantalla: este campo vive en una columna
        que se arrastra, así que con `sm:` las cuatro columnas entrarían
        en un monitor grande aunque la columna midiera 380 px.
      -->
      <div
        v-if="tarjetas.length"
        data-prueba="tarjetas-senal"
        class="grid grid-cols-2 gap-1.5 @xl/panel:grid-cols-4"
      >
        <button
          v-for="s in tarjetas"
          :key="s.nombre"
          type="button"
          :data-prueba="`tarjeta-${s.nombre}`"
          class="flex min-w-0 flex-col gap-0.5 rounded-[10px] border border-[#d8dee8] bg-white px-2 py-1.5 text-left transition hover:border-[#102372] hover:bg-[#eef2ff]"
          @click="$emit('elegir', s)"
        >
          <span class="line-clamp-2 text-[10px] font-black leading-[13px] text-[#172033]">
            {{ s.etiqueta || s.nombre }}
          </span>
          <span class="truncate text-[9px] font-bold uppercase tracking-[0.04em] text-slate-500">
            {{ unidadDe(s) || "—" }}
          </span>
          <span class="truncate text-[9px] font-semibold text-slate-400">
            {{ s.equipos }} {{ s.equipos === 1 ? "equipo" : "equipos" }}
          </span>
        </button>
      </div>

      <p
        v-else
        class="m-0 rounded-[10px] border border-dashed border-[#d8dee8] bg-[#f8fafc] p-2.5 text-[10px] font-semibold text-slate-500"
      >
        {{ cargandoCatalogo
          ? "leyendo las señales que la flota mandó…"
          : "Ningún equipo de esta empresa reportó señales en los últimos 30 días." }}
      </p>

      <button
        v-if="cuantasEnTotal"
        type="button"
        data-prueba="abrir-ventana-senales"
        class="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-[10px] border border-[#d8dee8] bg-[#f8fafc] px-2.5 py-2 text-[10px] font-black uppercase tracking-[0.05em] text-[#102372] transition hover:border-[#102372] hover:bg-[#eef2ff]"
        @click="abrir"
      >
        <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
        </svg>
        Ver las {{ cuantasEnTotal }} señales
      </button>
    </template>

    <!-- ── COMPACTO: una expresión de la combinada ───────────────── -->
    <button
      v-else
      type="button"
      :data-prueba="`abrir-ventana-${gancho}`"
      class="flex h-8 w-full items-center gap-1.5 rounded-lg border bg-white px-2 text-left"
      :class="elegida ? 'border-[#102372]' : 'border-[#FF6600]/60'"
      @click="abrir"
    >
      <span
        v-if="elegida"
        class="min-w-0 flex-1 truncate text-[11px] font-bold text-[#0f172a]"
      >{{ elegida.etiqueta || elegida.nombre }}</span>
      <span v-else class="min-w-0 flex-1 truncate text-[10px] font-bold text-[#9a3412]">
        Elegir del panel →
      </span>
      <svg viewBox="0 0 24 24" class="h-3 w-3 shrink-0 text-slate-400" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">
        <path d="m6 9 6 6 6-6" />
      </svg>
    </button>

    <!-- ══ LA VENTANA ═══════════════════════════════════════════ -->
    <Teleport :to="destino">
      <div
        v-if="abierta"
        class="fixed inset-0 z-[90] flex items-stretch justify-center bg-[#0f172a]/45 sm:items-center sm:p-6"
        v-cuadro="cerrar"
        data-sin-cambios
      >
        <section
          data-prueba="ventana-senales"
          role="dialog"
          aria-modal="true"
          aria-label="Elegir una señal"
          class="flex h-full w-full flex-col overflow-hidden bg-white shadow-2xl sm:h-[min(640px,88vh)] sm:max-w-[920px] sm:rounded-2xl"
        >
          <header class="flex shrink-0 items-center gap-2 border-b border-[#e5eaf1] px-4 py-3">
            <div class="min-w-0 flex-1">
              <h2 class="m-0 text-[13px] font-black text-[#102372]">Elegir una señal</h2>
              <p class="m-0 text-[10px] font-semibold text-slate-500">
                {{ cuantasEnTotal }} señales que esta flota mandó en los últimos
                {{ catalogo?.dias || 30 }} días
              </p>
            </div>
            <button
              type="button"
              data-prueba="cerrar-ventana"
              aria-label="Cerrar"
              class="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#d8dee8] bg-white text-slate-500 hover:border-[#FF6600]"
              data-cerrar-cuadro @click="cerrar"
            >
              <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </header>

          <!-- EL BUSCADOR Y EL VEHÍCULO, que es OPCIONAL -->
          <div class="flex shrink-0 flex-col gap-2 border-b border-[#e5eaf1] px-4 py-2.5 sm:flex-row">
            <label class="relative flex flex-1 items-center">
              <span class="sr-only">Buscar señal</span>
              <svg viewBox="0 0 24 24" class="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
              </svg>
              <input
                ref="buscador"
                v-model="busqueda"
                type="search"
                data-prueba="buscar-senal"
                :placeholder="`Buscar entre ${cuantasEnTotal} señales…`"
                class="h-8 w-full rounded-lg border border-[#d8dee8] bg-[#f8fafc] pl-7 pr-2.5 text-[11px] font-bold text-[#172033] outline-none focus:border-[#FF6600]"
              />
            </label>
            <label class="flex items-center gap-1.5 sm:w-[300px]">
              <span class="sr-only">Vehículo para ver valores de ejemplo</span>
              <select
                :value="equipo"
                data-prueba="ventana-equipo"
                class="h-8 w-full cursor-pointer rounded-lg border border-[#d8dee8] bg-[#f8fafc] px-2 text-[11px] font-black text-[#102372] outline-none focus:border-[#FF6600]"
                @change="$emit('equipo', $event.target.value)"
              >
                <option value="">vehículo (para ver valores de ejemplo)</option>
                <option v-for="e in equipos" :key="e.deviceId" :value="e.deviceId">
                  {{ e.vehiculo }}{{ e.modelo ? ` — ${e.modelo}` : "" }}
                </option>
              </select>
            </label>
          </div>

          <p
            v-if="error"
            data-prueba="error-de-senales"
            class="shrink-0 border-b border-[#fecaca] bg-[#fef2f2] px-4 py-2 text-[10px] font-bold text-[#b32e2e]"
          >
            {{ error }}
          </p>
          <p
            v-else-if="cargandoEquipo"
            class="shrink-0 border-b border-[#e5eaf1] bg-[#f8fafc] px-4 py-2 text-[10px] font-bold text-slate-500"
          >
            leyendo lo que mandó ese vehículo…
          </p>

          <div class="flex min-h-0 flex-1 flex-col sm:flex-row">
            <!--
              LAS CATEGORÍAS. En teléfono pasan a una fila que se desliza
              arriba: un rail vertical de 180 px se come la mitad de una
              pantalla de 380.
            -->
            <nav
              data-prueba="categorias-senal"
              class="flex shrink-0 gap-1 overflow-x-auto border-b border-[#e5eaf1] bg-[#f8fafc] px-2 py-2 sm:w-[190px] sm:flex-col sm:overflow-y-auto sm:border-b-0 sm:border-r"
            >
              <button
                v-for="g in categorias"
                :key="g.id"
                type="button"
                :data-prueba="`categoria-${g.id}`"
                class="flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-[10px] font-black transition sm:w-full"
                :class="categoria === g.id
                  ? 'bg-[#102372] text-white'
                  : 'text-[#102372] hover:bg-[#eef2ff]'"
                @click="categoria = g.id"
              >
                <span class="min-w-0 flex-1 truncate">{{ g.nombre }}</span>
                <span
                  class="shrink-0 tabular-nums"
                  :class="categoria === g.id ? 'text-white/70' : 'text-slate-400'"
                >{{ g.cuantas }}</span>
              </button>
            </nav>

            <!-- LAS SEÑALES DE LA CATEGORÍA -->
            <div data-prueba="senales-de-la-ventana" class="min-h-0 flex-1 overflow-auto">
              <SenalFila
                v-for="s in visibles"
                :key="s.nombre"
                :senal="s"
                modo="regla"
                por-catalogo
                :flota="catalogo?.flota || 0"
                :ejemplo="valorDelEquipo.get(s.nombre) || null"
                @elegir="elegirYCerrar"
              />
              <p
                v-if="!visibles.length"
                class="px-4 py-4 text-[10px] font-semibold text-slate-500"
              >
                Ninguna señal coincide con «{{ busqueda }}».
              </p>
            </div>
          </div>

          <!--
            DE DÓNDE SALE EL CONTEO, que hace falta decirlo: sale de una
            MUESTRA de las últimas lecturas de cada equipo y no de los 30
            días enteros, así que una señal que llega muy de vez en cuando
            puede aparecer en menos equipos de los que la mandan.
          -->
          <footer
            data-prueba="catalogo-de-senales"
            class="shrink-0 border-t border-[#e5eaf1] bg-[#f8fafc] px-4 py-2 text-[10px] font-semibold leading-[15px] text-slate-600"
          >
            {{ cuantasEnTotal }} señales que esta flota mandó en los últimos
            {{ catalogo?.dias || 30 }} días. El conteo sale de las últimas
            {{ catalogo?.muestra || 30 }} lecturas de cada equipo, así que una señal que
            llega muy de vez en cuando puede aparecer en menos equipos de los que la
            mandan.
            <template v-if="(catalogo?.crudas || []).length">
              Hay {{ catalogo.crudas.length }} claves más que llegan sin nombre (su
              número de AVL) y no se pueden elegir: el mismo número significa otra cosa
              en cada modelo, y se nombra en <code>db/semillas</code>.
            </template>
          </footer>
        </section>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue"

import SenalFila from "../activos/fleet/SenalFila.vue"
import {
  categoriasConCuenta,
  senalesDeCategoria,
  tarjetasDelCatalogo,
  unidadEnPalabras,
} from "../../utils/alertas/senalesSelector.js"

const props = defineProps({
  /** `GET /api/reglas-evento/catalogo-senales`: la lista de la flota. */
  catalogo: { type: Object, default: null },
  /** `GET /api/reglas-evento/senales?equipo=`: los valores de ejemplo. */
  datos: { type: Object, default: null },
  equipos: { type: Array, default: () => [] },
  equipo: { type: [String, Number], default: "" },
  cargandoCatalogo: { type: Boolean, default: false },
  /** Mientras se leen los valores de ejemplo del vehículo elegido. */
  cargandoEquipo: { type: Boolean, default: false },
  /**
   * EL ERROR DE LEER ESE VEHÍCULO, y se muestra: sin esto, elegir un
   * vehículo que falla deja la ventana sin valores de ejemplo y sin
   * decir por qué -- que es exactamente el 422 que dejó el panel vacío
   * en producción el 27-10-2026.
   */
  error: { type: String, default: "" },
  /** La señal ya elegida: `{ nombre, etiqueta, unidad }`. */
  elegida: { type: Object, default: null },
  /** La forma de una fila de expresión combinada. */
  compacto: { type: Boolean, default: false },
  /** Sufijo del gancho de prueba, para distinguir las expresiones. */
  gancho: { type: String, default: "senal" },
})

const emit = defineEmits(["elegir", "equipo"])

const abierta = ref(false)
/*
 * DENTRO DE UN MODAL, LA VENTANA VA AL MODAL (19-11-2026). El asistente de
 * reglas abre el editor en un `<dialog>` modal, que el navegador pone en la
 * CAPA SUPERIOR: una ventana teletransportada al `body` quedaba DEBAJO y no
 * se podía apretar nada (lo encontró el arnés contra la API real). Si el
 * selector está dentro de un diálogo abierto, la ventana se monta en él; si
 * no, en el `body` como siempre.
 */
const raiz = ref(null)
const destino = ref("body")
const busqueda = ref("")
const categoria = ref("")
const buscador = ref(null)

const tarjetas = computed(() => tarjetasDelCatalogo(props.catalogo))
const cuantasEnTotal = computed(() => (props.catalogo?.senales || []).length)
const unidad = computed(() => unidadEnPalabras(props.elegida))
const unidadDe = (s) => unidadEnPalabras(s)

/*
 * LA CATEGORÍA ARRANCA EN LA PRIMERA QUE TENGA ALGO y no en «todas»: con
 * 54 señales en una sola lista, la ventana se abre igual de larga que el
 * panel que vino a reemplazar. El buscador es el que atraviesa las
 * categorías, y por eso ESCRIBIR cambia la categoría a la primera que
 * coincide -- si no, buscar «sonda» con «GPS» marcado deja la ventana
 * vacía y parece que el buscador no anda.
 */
const categorias = computed(() => categoriasConCuenta(props.catalogo, busqueda.value))

watch([categorias, busqueda], () => {
  const hay = categorias.value.some((g) => g.id === categoria.value)
  if (!hay) categoria.value = categorias.value[0]?.id || ""
})

const visibles = computed(
  () => senalesDeCategoria(props.catalogo, categoria.value, busqueda.value))

/*
 * LOS VALORES DEL VEHÍCULO ELEGIDO, por nombre. Es lo único que el
 * vehículo aporta cuando la lista sale del catálogo: el último valor, que
 * es lo que dice si el sensor está contestando.
 */
const valorDelEquipo = computed(() => {
  const mapa = new Map()
  for (const x of (props.datos?.senales || [])) mapa.set(x.nombre, x)
  for (const x of (props.datos?.calculadas || [])) mapa.set(x.nombre, x)

  return mapa
})

const porEsc = (e) => {
  if (e.key === "Escape") cerrar()
}

const abrir = async () => {
  destino.value = raiz.value?.closest("dialog[open]") || "body"
  abierta.value = true
  busqueda.value = ""
  window.addEventListener("keydown", porEsc)
  /*
   * EL FOCO VA AL BUSCADOR, que es para lo que la ventana existe: con 54
   * señales, abrirla y tener que ir a buscar el campo con el mouse es
   * media interacción de más.
   */
  await nextTick()
  buscador.value?.focus()
}

const cerrar = () => {
  abierta.value = false
  window.removeEventListener("keydown", porEsc)
}

/*
 * ELEGIR CIERRA. Dejarla abierta obligaría a cerrarla a mano para ver el
 * operador que acaba de aparecer, y ese operador es la decisión
 * siguiente.
 */
const elegirYCerrar = (s) => {
  emit("elegir", s)
  cerrar()
}

// El oyente no puede quedar colgado si el editor se cierra con la ventana
// abierta: queda escuchando Esc para siempre.
onBeforeUnmount(() => window.removeEventListener("keydown", porEsc))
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
</style>
