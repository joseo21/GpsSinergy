<!--
  VARIABLES DISPONIBLES: lo que ESTE equipo manda de verdad, al lado del
  editor.

  Existe porque escribir un script contra `var["..."]` exigía saberse los
  nombres de memoria. Ahora se elige un vehículo y se ve lo que mandó en
  los últimos 30 días, con el último valor y cuándo llegó: un nombre sin
  valor no dice si el sensor está midiendo.

  TRES COSAS QUE HACE DISTINTO DE UNA LISTA DE NOMBRES:

  1. **Muestra las señales que los informes NO creen, en gris y con el
     motivo.** El selector de alcance las saca —y ahí corresponde, porque
     está decidiendo compatibilidad—; acá hay que mostrarlas, porque el
     dato LLEGA y quien escribe el script necesita entender por qué no lo
     puede usar, y que eso se arregla en el vehículo y no en el script.
     Los motivos los escriben las funciones de los informes
     (`temperatura._valida` y `eventos_combustible.niveles_utiles`), no
     una copia de la regla.
  2. **La unidad sale del diccionario del MODELO DE ESE EQUIPO.** El
     mismo nombre puede venir con escalas distintas según el modelo, así
     que una unidad escrita en el frontend sería una segunda verdad.
  3. **Los números crudos no se ofrecen.** Un IO sin definición se guarda
     en `io_extra` bajo su número —32 de las 66 claves de esta flota son
     números— y el motor los rechaza al guardar, porque el mismo número
     significa otra cosa en otro modelo. Van juntos en una línea que dice
     que el dato está y qué hacer para usarlo.

  Un clic inserta `var["nombre"]` EN EL CURSOR del editor, sin salto de
  línea: una señal se mete en el medio de una expresión.

  UN SOLO LLAMADOR DESDE EL 28-10-2026: el editor de variables
  calculadas. Hasta esa fecha el editor de REGLAS usaba el mismo panel
  con `modo="regla"`, y se fue a `configuracion/SelectorDeSenal.vue`
  --ocho tarjetas más una ventana-- porque media pantalla fija para
  ofrecer 54 señales no se podía sostener en una columna que se arrastra.

  LO QUE NO SE DUPLICÓ es la FILA, que es donde vive lo que costó medir:
  `activos/fleet/SenalFila.vue` la dibujan las dos vistas, y las reglas
  puras --qué se puede elegir, el motivo, las palabras de un booleano--
  están en `utils/alertas/senalesSelector.js`, con su prueba de node.
-->
<template>
  <aside
    data-prueba="senales-del-equipo"
    class="flex min-h-0 w-full flex-col overflow-hidden rounded-xl border border-[#e5eaf1] bg-white shadow-sm @4xl/panel:w-[460px]"
  >
    <div class="flex shrink-0 items-center gap-2 border-b border-[#e5eaf1] px-3 py-2.5">
      <h3 class="text-[12px] font-black text-[#102372]">Variables disponibles</h3>
      <span
        class="ml-auto rounded-md bg-[#eef2ff] px-1.5 py-0.5 text-[9px] font-black uppercase tracking-[0.05em] text-[#102372]"
      >
        Últimos {{ datos?.dias || 30 }} días
      </span>
    </div>

    <!--
      EL VEHÍCULO, arriba. CON CATÁLOGO ES OPCIONAL: la lista de abajo es
      la de la flota y el vehículo sirve para ver valores de ejemplo.
      Sin catálogo --el editor de scripts-- todo lo de abajo es de ese
      equipo, porque una fórmula se escribe contra uno.
    -->
    <div class="shrink-0 space-y-2 border-b border-[#e5eaf1] px-3 py-2.5">
      <label class="flex flex-col gap-1">
        <span class="text-[9px] font-black uppercase tracking-[0.07em] text-slate-400">
          Vehículo
        </span>
        <select
          :value="equipo"
          data-prueba="panel-equipo"
          class="h-8 cursor-pointer rounded-lg border border-[#d8dee8] bg-[#f8fafc] px-2.5 text-[11px] font-black text-[#102372] outline-none focus:border-[#FF6600]"
          @change="$emit('equipo', $event.target.value)"
        >
          <option value="">
            elegí un vehículo
          </option>
          <!-- LOS ELEGIDOS JUNTOS (tanda 6): lo que mandan, con en cuántos. -->
          <option v-if="elegidos.length > 1" :value="OPCION_ELEGIDOS" data-prueba="panel-elegidos">
            Los {{ elegidos.length }} vehículos elegidos
          </option>
          <option v-for="e in equipos" :key="e.deviceId" :value="e.deviceId">
            {{ e.vehiculo }}{{ e.modelo ? ` — ${e.modelo}` : "" }}{{ e.lecturas === 0 ? " · sin lecturas en 30 días" : "" }}
          </option>
        </select>
      </label>

      <!--
        EL AVISO DE INCOMPATIBILIDAD. Si el equipo elegido no manda algo
        que el script ya lee, decirlo acá ahorra la vuelta entera: el
        guardado lo rechazaría recién al final.
      -->
      <p
        v-if="faltantes.length"
        class="flex items-start gap-2 rounded-lg border border-[#FF6600]/30 bg-[#fff7ed] px-2.5 py-2 text-[10px] font-bold leading-[15px] text-[#9a4b00]"
      >
        <svg viewBox="0 0 24 24" class="mt-px h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <path d="M12 9v4" /><path d="M12 17h.01" />
          <path d="M10.3 3.9 2.5 17.4A1.8 1.8 0 0 0 4 20h16a1.8 1.8 0 0 0 1.5-2.6L13.7 3.9a1.8 1.8 0 0 0-3.4 0z" />
        </svg>
        <span>
          Este vehículo <strong>no es compatible</strong> con el script abierto: no manda
          <code>{{ faltantes.join(", ") }}</code>.
        </span>
      </p>

      <label v-if="hayAlgo || (modoElegidos && deLosElegidos.cantidad)" class="relative flex items-center">
        <span class="sr-only">Buscar señal</span>
        <svg viewBox="0 0 24 24" class="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
        </svg>
        <input
          v-model="busqueda"
          type="search"
          placeholder="Buscar señal…"
          class="h-8 w-full rounded-lg border border-[#d8dee8] bg-[#f8fafc] pl-7 pr-2.5 text-[11px] font-bold text-[#172033] outline-none focus:border-[#FF6600]"
        />
      </label>
    </div>

    <div class="min-h-0 flex-1 overflow-auto">
      <p v-if="cargando" class="px-3 py-3 text-[10px] font-bold text-slate-500">
        leyendo lo que mandó…
      </p>

      <template v-else-if="modoElegidos">
        <p
          data-prueba="elegidos-resumen"
          class="m-0 border-b border-[#e5eaf1] bg-[#f8fafc] px-3 py-2 text-[10px] font-semibold leading-[15px] text-slate-600"
        >
          Lo que mandan los {{ deLosElegidos.total }} vehículos elegidos: {{ deLosElegidos.cantidad }}
          {{ deLosElegidos.cantidad === 1 ? "señal" : "señales" }}.
          <template v-if="deLosElegidos.sinLecturas">
            {{ deLosElegidos.sinLecturas }}
            {{ deLosElegidos.sinLecturas === 1 ? "no reportó" : "no reportaron" }} en los últimos 30 días.
          </template>
          Elegí uno arriba para ver sus valores.
        </p>
        <p v-if="!deLosElegidos.cantidad" class="px-3 py-3 text-[10px] font-semibold leading-[16px] text-slate-500">
          Ninguno de los vehículos elegidos reportó en los últimos 30 días.
        </p>
        <template v-for="g in gruposDeElegidos" :key="g.id">
          <p
            class="m-0 border-y border-[#e5eaf1] bg-[#f1f5fb] px-3 py-1.5 text-[9px] font-black uppercase tracking-[0.07em] text-[#102372]"
          >
            {{ g.nombre }}
            <span class="font-bold text-slate-400">· {{ g.senales.length }}</span>
          </p>
          <button
            v-for="s in g.senales"
            :key="s.nombre"
            type="button"
            data-prueba="senal-de-elegidos"
            class="flex w-full cursor-pointer items-center gap-2.5 border-0 border-b border-[#f1f5f9] bg-transparent px-3 py-1.5 text-left transition hover:bg-[#f8fafc]"
            @click="$emit('insertar', comoVar(s.nombre))"
          >
            <span class="min-w-0 flex-1">
              <span class="block truncate text-[11px] font-extrabold text-[#172033]">{{ s.etiqueta }}</span>
              <span class="block truncate font-mono text-[10px] font-bold text-slate-500">var["{{ s.nombre }}"]</span>
            </span>
            <span
              class="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-black"
              :class="s.enTodos ? 'bg-[#eef2ff] text-[#102372]' : 'bg-[#fff7ed] text-[#9a4b00]'"
            >
              {{ enCuantos(s) }}
            </span>
          </button>
        </template>
      </template>

      <p
        v-else-if="!equipo"
        class="px-3 py-3 text-[10px] font-semibold leading-[16px] text-slate-500"
      >
        Elegí un vehículo y acá aparece cada señal que mandó de verdad, con su último
        valor. Un clic la inserta en el editor.
      </p>

      <p v-else-if="error" class="px-3 py-3 text-[10px] font-bold text-[#b32e2e]">
        {{ error }}
      </p>

      <p v-else-if="!hayAlgo" class="px-3 py-3 text-[10px] font-semibold leading-[16px] text-slate-500">
        Este vehículo no reportó nada en los últimos {{ datos?.dias || 30 }} días,
        así que no hay con qué escribir un script.
      </p>

      <template v-else>
        <template v-for="g in gruposVisibles" :key="g.id">
          <p
            class="m-0 border-y border-[#e5eaf1] bg-[#f1f5fb] px-3 py-1.5 text-[9px] font-black uppercase tracking-[0.07em] text-[#102372]"
          >
            {{ g.nombre }}
            <span class="font-bold text-slate-400">· {{ g.senales.length }}</span>
          </p>

          <SenalFila
            v-for="s in g.senales"
            :key="s.nombre"
            :senal="s"
            :ejemplo="null"
            @elegir="(x) => $emit('insertar', comoVar(x.nombre))"
          />
        </template>

        <!--
          LOS CAMPOS DE LA FICHA, en su propio bloque: no los manda el
          equipo, los carga una persona, y por eso son fijos para todo el
          período. Eso es lo que dice el prefijo `ficha`.
        -->
        <template v-if="fichaVisible.length">
          <p
            class="m-0 border-y border-[#e5eaf1] bg-[#fff7ed] px-3 py-1.5 text-[9px] font-black uppercase tracking-[0.07em] text-[#9a4b00]"
          >
            De la ficha del vehículo
          </p>
          <button
            v-for="f in fichaVisible"
            :key="f.nombre"
            type="button"
            class="flex w-full cursor-pointer items-center gap-2.5 border-0 border-b border-[#f1f5f9] bg-transparent px-3 py-1.5 text-left transition hover:bg-[#f8fafc]"
            @click="$emit('insertar', comoFicha(f.nombre))"
          >
            <span class="min-w-0 flex-1">
              <span class="block truncate text-[11px] font-extrabold text-[#172033]">
                {{ f.etiqueta }}
              </span>
              <span class="block truncate font-mono text-[10px] font-bold text-slate-500">
                ficha["{{ f.nombre }}"]
              </span>
            </span>
            <span class="shrink-0 text-right">
              <span
                class="block text-[12px] font-black tabular-nums"
                :class="f.valor === null ? 'italic text-[#c2410c]' : 'text-[#102372]'"
              >
                {{ f.valor === null ? "sin cargar" : `${f.valor} ${f.unidad || ""}`.trim() }}
              </span>
              <span class="block text-[10px] font-semibold text-slate-500">
                fijo en el período
              </span>
            </span>
          </button>
        </template>

        <!-- LOS NÚMEROS CRUDOS, juntos y con qué hacer -->
        <div
          v-if="(datos?.sinNombre || []).length"
          class="border-t border-[#e5eaf1] bg-[#f8fafc] px-3 py-2.5"
        >
          <p class="m-0 text-[10px] font-black text-[#102372]">
            {{ datos.sinNombre.length }}
            {{ datos.sinNombre.length === 1 ? "parámetro llega" : "parámetros llegan" }}
            sin nombre
          </p>
          <p class="m-0 mt-1 font-mono text-[10px] font-bold text-slate-500">
            {{ datos.sinNombre.join(", ") }}
          </p>
          <p class="m-0 mt-1 text-[10px] font-semibold leading-[15px] text-slate-600">
            El dato está y no se pierde: queda guardado con su número. Pero un script no
            lo puede leer, porque el mismo número significa otra cosa en otro modelo. Para
            usarlo hay que ponerle nombre en el diccionario del modelo.
          </p>
        </div>

        <p
          v-if="!gruposVisibles.length && !fichaVisible.length"
          class="px-3 py-3 text-[10px] font-semibold text-slate-500"
        >
          Ninguna señal coincide con «{{ busqueda }}».
        </p>
      </template>
    </div>

    <div
      v-if="datos?.equipo?.lecturas"
      class="shrink-0 border-t border-[#e5eaf1] bg-[#f8fafc] px-3 py-2 text-[10px] font-semibold leading-[15px] text-slate-500"
    >
      Sobre las últimas {{ datos.equipo.lecturas }} lecturas de
      {{ datos.equipo.vehiculo }}. La última, {{ datos.equipo.ultima }}.
    </div>
  </aside>
</template>

<script setup>
import { computed, ref } from "vue"

import SenalFila from "./SenalFila.vue"
import { OPCION_ELEGIDOS, enCuantos, senalesDeElegidos } from "../../../utils/variables/senalesDeElegidos.js"

const props = defineProps({
  /** Lo que devolvió `GET /api/variables-calculadas/senales`. */
  datos: { type: Object, default: null },
  equipos: { type: Array, default: () => [] },
  equipo: { type: [String, Number], default: "" },
  cargando: { type: Boolean, default: false },
  error: { type: String, default: "" },
  /** Las señales que el script lee y este equipo no manda. */
  faltantes: { type: Array, default: () => [] },
  /** Los vehiculos elegidos en el paso 3 (sus deviceId). */
  elegidos: { type: Array, default: () => [] },
  /** Nombre y grupo de cada señal, del catalogo: { nombre: { etiqueta, grupo } }. */
  meta: { type: Object, default: () => ({}) },
  gruposDeSenal: { type: Array, default: () => [] },
})

defineEmits(["equipo", "insertar"])

const busqueda = ref("")

/*
 * LA FORMA CANÓNICA, armada en un solo lugar. El editor sólo genera
 * `var["..."]` y `ficha["..."]` —el nombre a secas se sigue aceptando
 * para no romper lo que ya está guardado, pero no se ofrece— porque esa
 * forma dice DE DÓNDE sale cada valor, que es lo único que distingue una
 * señal del equipo de un campo que cargó una persona.
 */
const comoVar = (nombre) => `var["${nombre}"]`
const comoFicha = (nombre) => `ficha["${nombre}"]`

const hayAlgo = computed(() => Boolean(props.datos?.senales?.length))

const coincide = (texto) => {
  const q = busqueda.value.trim().toLowerCase()
  return !q || String(texto).toLowerCase().includes(q)
}

/*
 * Los grupos llegan EN ORDEN DESDE EL SERVIDOR y las señales ya
 * ordenadas: el orden es parte del contrato del catálogo
 * (`senales_catalogo.GRUPOS`) y no una decisión de esta pantalla, así
 * que el panel del editor y cualquier otra vista no pueden mostrarlo
 * distinto.
 */
const gruposVisibles = computed(() => {
  const senales = (props.datos?.senales || []).filter(
    (s) => coincide(`${s.etiqueta || ""} ${s.nombre} ${s.unidad || ""}`))

  return (props.datos?.grupos || [])
    .map((g) => ({ ...g, senales: senales.filter((s) => s.grupo === g.id) }))
    .filter((g) => g.senales.length)
})

const modoElegidos = computed(() => String(props.equipo) === OPCION_ELEGIDOS)
const deLosElegidos = computed(() =>
  senalesDeElegidos(props.equipos, props.elegidos, props.meta, props.gruposDeSenal))
const gruposDeElegidos = computed(() =>
  deLosElegidos.value.grupos
    .map((g) => ({ ...g, senales: g.senales.filter((s) => coincide(`${s.etiqueta} ${s.nombre}`)) }))
    .filter((g) => g.senales.length))

const fichaVisible = computed(() =>
  (props.datos?.ficha || []).filter((f) => coincide(`${f.etiqueta} ${f.nombre}`)))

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
