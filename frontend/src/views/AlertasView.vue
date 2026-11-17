<!--
  LA BANDEJA DE ALERTAS. Va en OPERACION, no en Configuracion.

  Configurar una regla es de quien administra la flota
  (`assets-manage:edit`); MIRAR lo que disparo es de quien mira la flota
  (`assets-view`). Es la misma division que los umbrales de informe: los
  fija la plataforma, el resultado lo lee el cliente -- y el que ve el
  camion en el mapa es el que puede decir si la alerta era real.

  AGRUPADA, PAGINADA Y CON ATENCION DE VARIAS (23-10-2026), y las tres
  salen del mismo numero: la regla de 100 km/h dejo **1.070 alertas
  pendientes en un dia y medio**, que son 107 grupos. Una lista plana de
  1.070 filas no se lee, atenderlas de a una son 1.070 clics, y el tope
  de 200 del servidor las escondia sin decirlo.

  EL ALTO: la pantalla es una COLUMNA de alto fijo y la lista es lo
  unico que se desplaza. `<main>` de `App.vue` lleva `overflow-hidden` y
  NO es un contenedor flex, asi que un `flex-1` en la raiz de la vista no
  recibe ningun alto: la seccion crecia con su contenido y lo que
  sobraba quedaba CORTADO, sin barra de desplazamiento. Es la razon por
  la que las otras ocho vistas arrancan con `h-full`.
-->
<template>
  <section class="flex h-full min-h-0 flex-col gap-3 overflow-hidden bg-[#f5f8fc] p-4 sm:p-5">
    <!--
      REDISEÑO (11-11-2026, diseño de Sebastián): las solapas arriba,
      subrayadas, y debajo la tira de números -- sin la tarjeta de título,
      que repetia lo que ya dice la cabecera de la plataforma. Los cinco
      números van en 3 + 2 en el teléfono: en una fila de cinco el último
      quedaba cortado fuera de la pantalla (visto en producción).
    -->
    <header class="shrink-0 rounded-xl border border-[#d8dee8] bg-white">
      <h1 class="sr-only">Bandeja de alertas</h1>

      <div class="flex items-end gap-2 border-b border-[#edf1f5] px-3 pt-1.5 sm:px-4">
        <nav
          class="flex min-w-0 flex-1 gap-1 overflow-x-auto"
          aria-label="Qué alertas mostrar"
        >
          <button
            v-for="f in FILTROS"
            :key="f.id"
            type="button"
            :data-prueba="`filtro-${f.id}`"
            :aria-pressed="filtro === f.id"
            class="h-10 shrink-0 border-b-2 px-2.5 text-[13px] font-black whitespace-nowrap transition sm:px-3"
            :class="
              filtro === f.id
                ? 'border-[#102372] text-[#102372]'
                : 'border-transparent text-slate-500 hover:text-[#102372]'
            "
            @click="cambiarFiltro(f.id)"
          >
            {{ f.rotulo }}
          </button>
        </nav>

        <RouterLink
          v-if="rutaDeLasReglas"
          :to="rutaDeLasReglas"
          class="mb-1.5 flex h-8 shrink-0 items-center rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-black text-[#102372] no-underline transition hover:border-[#FF6600] hover:text-[#FF6600]"
        >
          Las reglas
        </RouterLink>
      </div>

      <dl class="m-0 grid grid-cols-3 sm:grid-cols-5">
        <div class="tira-celda">
          <dt class="tira-rotulo">Sin atender</dt>
          <dd class="tira-numero" :class="resumen.sinAtender ? 'text-[#991b1b]' : 'text-[#166534]'">
            {{ resumen.sinAtender }}
          </dd>
        </div>
        <div class="tira-celda">
          <dt class="tira-rotulo">En curso</dt>
          <dd class="tira-numero text-[#b45309]">{{ resumen.enCurso }}</dd>
        </div>
        <div class="tira-celda">
          <dt class="tira-rotulo">Hoy</dt>
          <dd class="tira-numero text-[#102372]">{{ resumen.hoy }}</dd>
        </div>
        <div class="tira-celda">
          <dt class="tira-rotulo">Más vieja</dt>
          <dd class="tira-numero text-[#ff6600]">
            {{ resumen.masViejaS ? antiguedadEnPalabras(resumen.masViejaS).replace("hace ", "") : "—" }}
          </dd>
        </div>
        <!--
          CON ATRASO: las que se supieron tarde. Va en la tira y no sólo
          en cada fila porque es la pregunta que se hace al abrir la
          bandeja --«¿me estoy enterando a tiempo?»-- y fila por fila no
          se contesta.
        -->
        <div class="tira-celda">
          <dt class="tira-rotulo">Con atraso</dt>
          <dd
            data-prueba="resumen-tarde"
            class="tira-numero"
            :class="resumen.tarde ? 'text-[#92400e]' : 'text-[#166534]'"
          >
            {{ resumen.tarde || 0 }}
          </dd>
        </div>
      </dl>
    </header>

    <div v-if="equipoFiltrado" class="flex shrink-0">
      <span
        data-prueba="filtro-equipo"
        class="flex items-center gap-2 rounded-lg border border-[#FF6600]/40 bg-[#fff4ec] px-2.5 py-1.5 text-[11px] font-black text-[#9a3412]"
      >
        Un solo vehículo
        <button
          type="button"
          class="cursor-pointer text-[13px] leading-none text-[#9a3412]"
          title="Ver todos los vehículos"
          @click="sacarFiltroDeEquipo"
        >
          ×
        </button>
      </span>
    </div>

    <!--
      CUANTAS HAY EN TOTAL, y no sólo cuántas se ven. Una bandeja que
      muestra 50 filas sin decir que hay 107 grupos y 1.070 alertas se
      lee como que eso es todo lo que pasó.
    -->
    <div
      v-if="totales.grupos"
      class="flex shrink-0 flex-wrap items-center gap-2 rounded-xl border border-[#d8dee8] bg-white px-3 py-2"
    >
      <p data-prueba="cuenta-bandeja" class="m-0 text-[11px] font-bold text-[#102372]">
        {{ grupos.length }} de {{ totales.grupos }}
        {{ totales.grupos === 1 ? "grupo" : "grupos" }} ·
        {{ totales.alertas }} {{ totales.alertas === 1 ? "alerta" : "alertas" }}
      </p>

      <span class="flex-1"></span>

      <button
        v-if="marcadas.size"
        type="button"
        data-prueba="bandeja-marcadas"
        class="h-8 rounded-lg bg-[#FF6600] px-3 text-[9px] font-black uppercase tracking-[0.06em] text-white transition hover:bg-[#e65c00]"
        @click="destino = { tipo: 'ids', ids: [...marcadas] }"
      >
        Atender las {{ marcadas.size }} marcadas
      </button>

      <!--
        TODAS LAS DEL FILTRO. Es el botón que escribe sobre mil filas, así
        que dice CUÁNTAS antes de abrir el panel, y el panel lo repite.
      -->
      <button
        v-if="puedeAtenderTodas"
        type="button"
        data-prueba="bandeja-todas"
        class="h-8 rounded-lg border border-[#FF6600] bg-white px-3 text-[9px] font-black uppercase tracking-[0.06em] text-[#9a3412] transition hover:bg-[#fff4ec]"
        @click="destino = { tipo: 'filtro', cuantas: totales.alertas }"
      >
        Atender todas ({{ totales.alertas }})
      </button>
    </div>

    <div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto lg:flex-row lg:overflow-hidden">
      <!--
        LA LISTA ES LO QUE SE DESPLAZA. En pantalla angosta se desplaza
        el contenedor --el panel de atender queda debajo y tiene que
        poder alcanzarse-- y en pantalla ancha cada columna tiene su
        propio desplazamiento, así que elegir una alerta del final no
        deja el panel fuera de la vista.
      -->
      <div
        ref="caja"
        data-prueba="lista-alertas"
        class="min-w-0 flex-[999_1_520px] lg:min-h-0 lg:overflow-y-auto"
        @scroll="alDesplazar"
      >
        <p v-if="cargando" class="m-0 py-8 text-center text-[11px] font-bold text-slate-500">
          Cargando alertas…
        </p>

        <div
          v-else-if="error"
          class="rounded-xl border border-[#fed7aa] bg-[#fff4ec] p-3 text-[11px] font-bold text-[#9a3412]"
        >
          {{ error }}
        </div>

        <!--
          SIN ALERTAS NO SE DIBUJA UNA LISTA VACIA. Y el texto distingue
          las dos razones: que no haya reglas activas no es lo mismo que
          que no haya pasado nada.
        -->
        <!--
          CADA PESTAÑA VACÍA DICE LO SUYO. Decía lo mismo en las cinco
          --«si no hay ninguna regla configurada no hay nada que avisar»--
          así que «Atendidas» vacía con una regla activa y emitiendo
          mandaba a configurar algo que ya estaba configurado: el único
          texto que daba era falso justo cuando todo funcionaba.
        -->
        <div
          v-else-if="!grupos.length"
          data-prueba="sin-alertas"
          class="rounded-xl border border-[#d8dee8] bg-white p-6 text-center"
        >
          <p class="m-0 text-[12px] font-black text-[#102372]">{{ vacio.titulo }}</p>
          <p class="m-0 mt-1 text-[11px] font-semibold text-slate-600">
            {{ vacio.detalle }}
          </p>
          <RouterLink
            v-if="vacio.conBotonDeReglas && rutaDeLasReglas"
            :to="rutaDeLasReglas"
            class="mt-3 inline-flex h-8 items-center rounded-lg bg-[#FF6600] px-4 text-[9px] font-black uppercase tracking-[0.06em] text-white no-underline"
          >
            Configurar reglas
          </RouterLink>
        </div>

        <div v-else class="flex flex-col gap-2.5">
          <GrupoDeAlertas
            v-for="g in grupos"
            :key="g.clave"
            :grupo="g"
            :alertas="alertasDeGrupo.get(g.clave) || []"
            :abierto="abiertos.has(g.clave)"
            :marcadas="marcadas"
            @desplegar="desplegar"
            @atender="(a) => (destino = { tipo: 'una', alerta: a })"
            @atender-grupo="(gr) => (destino = { tipo: 'grupo', grupo: gr })"
            @marcar="marcar"
          />

          <!--
            CARGA PROGRESIVA: al llegar al final se pide la página
            siguiente, y queda el botón para quien no se desplaza con la
            rueda. El botón no es decoración: en un teclado o en una
            pantalla táctil larga es la única forma.
          -->
          <button
            v-if="totales.hayMas"
            type="button"
            data-prueba="cargar-mas"
            :disabled="cargandoMas"
            class="h-9 rounded-lg border border-[#d8dee8] bg-white text-[9px] font-black uppercase tracking-[0.06em] text-[#102372] transition hover:border-[#FF6600] disabled:opacity-50"
            @click="masGrupos"
          >
            {{ cargandoMas ? "Cargando…" : `Cargar más (quedan ${totales.grupos - grupos.length})` }}
          </button>

          <p
            v-else
            data-prueba="fin-de-lista"
            class="m-0 py-2 text-center text-[10px] font-bold text-slate-400"
          >
            Eso es todo: {{ totales.grupos }} {{ totales.grupos === 1 ? "grupo" : "grupos" }}
          </p>
        </div>
      </div>

      <!-- el panel de atender -->
      <aside class="min-w-[300px] flex-[1_1_320px] lg:min-h-0 lg:overflow-y-auto">
        <section
          v-if="destino"
          data-prueba="panel-atender"
          class="overflow-hidden rounded-xl border border-[#d8dee8] bg-white"
        >
          <header class="border-b border-[#eef2f7] bg-[#f8fafc] px-4 py-3">
            <p class="sg-eyebrow">Atender</p>
            <h2
              data-prueba="panel-que-atiende"
              class="m-0 mt-0.5 text-[12px] font-black text-[#102372]"
            >
              {{ queSeVaAAtender(destino) }}
            </h2>
            <p
              v-if="destino.tipo === 'una'"
              class="m-0 mt-0.5 text-[10px] font-semibold text-slate-500"
            >
              {{ destino.alerta.reglaNombre }} ·
              {{ antiguedadEnPalabras(destino.alerta.antiguedadS) }}
            </p>
            <p
              v-else
              class="m-0 mt-0.5 text-[10px] font-semibold text-slate-500"
            >
              Queda una fila de historial por alerta, igual que atendiendo de a una.
            </p>
          </header>

          <div class="flex flex-col gap-3 p-4">
            <div>
              <span class="sg-lbl">Qué se hizo — elegí una</span>
              <!--
                CADA ACCIÓN DICE QUÉ LE DEJA A LA ALERTA, y no es
                decoración: el 23-10-2026 «atender todas» con «La estoy
                viendo» dejó 1.102 alertas EN CURSO en vez de cerradas, y
                hubo que volver a atenderlas con «falsa alarma». El botón
                no decía lo que iba a pasar. La consecuencia la manda el
                servidor (`ESTADO_POR_ACCION`), que es quien la decide.
              -->
              <div class="grid grid-cols-2 gap-1.5">
                <button
                  v-for="(info, clave) in ACCIONES"
                  :key="clave"
                  type="button"
                  :data-prueba="`accion-${clave}`"
                  class="rounded-lg border px-2 py-1.5 text-left transition"
                  :class="
                    accion === clave
                      ? 'border-[#102372] bg-[#eef2ff]'
                      : 'border-[#d8dee8] bg-white hover:border-[#FF6600]'
                  "
                  @click="elegirAccion(clave)"
                >
                  <span
                    class="block text-[9px] font-black uppercase tracking-[0.05em] text-[#102372]"
                  >
                    {{ info.rotulo }}
                  </span>
                  <span
                    v-if="dejaDe(clave)"
                    class="mt-0.5 block text-[9px] font-bold normal-case tracking-normal text-slate-500"
                  >
                    quedan {{ dejaDe(clave) }}
                  </span>
                </button>
              </div>

              <p
                v-if="!accion"
                data-prueba="sin-accion"
                class="m-0 mt-1.5 text-[10px] font-bold text-[#9a3412]"
              >
                Elegí qué se hizo: no hay ninguna puesta por defecto.
              </p>
            </div>

            <label class="block">
              <span class="sg-lbl">Qué pasó, en una línea</span>
              <textarea
                v-model="nota"
                rows="3"
                data-prueba="nota-atencion"
                placeholder="El conductor cargó en una estación sin convenio; se verificó contra la boleta."
                class="w-full resize-y rounded-lg border border-[#d8dee8] bg-white px-2.5 py-2 text-[11px] font-semibold text-[#102372] outline-none focus:border-[#FF6600]"
              ></textarea>
            </label>

            <!--
              UNA CONFIRMACIÓN APARTE CUANDO SON VARIAS.
              ==========================================

              Para UNA alerta el botón registra y listo. Para un grupo o
              para todas las del filtro hay un segundo paso que repite
              QUÉ acción, CUÁNTAS alertas y EN QUÉ ESTADO quedan: es una
              escritura sobre cientos o miles de filas, y la única
              barrera que tenía era un botón que decía «Registrar».
            -->
            <p
              v-if="confirmando"
              data-prueba="confirmar-texto"
              class="m-0 rounded-lg border border-[#fed7aa] bg-[#fff4ec] px-2.5 py-2 text-[11px] font-bold text-[#9a3412]"
            >
              {{ queSeVaAAtender(destino) }} →
              <strong>{{ ACCIONES[accion]?.rotulo }}</strong>, y
              {{ dejaDe(accion) ? `quedan ${dejaDe(accion)}` : "se registra la atención" }}.
            </p>

            <button
              type="button"
              data-prueba="registrar-atencion"
              :disabled="!accion || registrando"
              class="h-[34px] rounded-lg text-[10px] font-black uppercase tracking-[0.06em] text-white transition disabled:cursor-not-allowed disabled:opacity-40"
              :class="confirmando ? 'bg-[#991b1b] hover:bg-[#7f1d1d]' : 'bg-[#FF6600] hover:bg-[#e65c00]'"
              @click="registrar"
            >
              {{ registrando ? "Registrando…" : rotuloDelBoton }}
            </button>

            <button
              type="button"
              data-prueba="cancelar-atencion"
              class="h-8 rounded-lg border border-[#d8dee8] bg-white text-[9px] font-black uppercase tracking-[0.06em] text-slate-600"
              @click="cerrarPanel"
            >
              Cancelar
            </button>

            <p v-if="errorAtencion" class="m-0 text-[10px] font-bold text-[#991b1b]">
              {{ errorAtencion }}
            </p>

            <p class="m-0 text-[10px] font-semibold text-slate-500">
              Cada atención es una fila nueva, nunca un campo que se pisa: quién, cuándo y qué
              hizo. «Falsa alarma» no borra la alerta — la marca, y ese conteo es lo que dice si
              una regla está mal calibrada.
            </p>
          </div>
        </section>

        <section v-else class="rounded-xl border border-[#d8dee8] bg-white p-4">
          <p class="sg-eyebrow">Atender</p>
          <p class="m-0 mt-1.5 text-[11px] font-semibold text-slate-600">
            Elegí una alerta de la lista para registrar quién la vio y qué hizo. Un grupo
            repetido se atiende entero con su botón, y lo marcado con la casilla se atiende
            junto.
          </p>
        </section>
      </aside>
    </div>
  </section>
</template>

<script setup>
import { useAccionesPermitidas } from "../composables/auth/useAccionesPermitidas.js"
import { computed, onMounted, ref, watch } from "vue"
import { RouterLink, useRoute, useRouter } from "vue-router"

import GrupoDeAlertas from "../components/alertas/GrupoDeAlertas.vue"
import {
  antiguedadEnPalabras,
  cargarResumenDeAlertas,
  useAlertas,
} from "../composables/alertas/useAlertas.js"
import { empresaActiva } from "../services/reports/empresaActiva.js"
import {
  ACCIONES,
  queSeVaAAtender,
  vacioDeLaBandeja,
} from "../utils/alertas/alertaTextos.js"

const {
  resumen, acciones, cargando, cargandoMas, error, grupos, totales,
  alertasDeGrupo, recargarGrupos, alertasDelGrupo, atender, atenderMuchas,
  cargarAcciones,
} = useAlertas()

const rutaActual = useRoute()
const router = useRouter()

const FILTROS = [
  { id: "pendientes", rotulo: "Pendientes" },
  { id: "sin_atender", rotulo: "Sin atender" },
  { id: "cerrada", rotulo: "Atendidas" },
  { id: "", rotulo: "Todas" },
  /*
   * LAS HISTORICAS SOLO ACA, y es la decisión de la propuesta: un pase
   * retroactivo sobre 94 días deja 32.584 alertas (medido), y si
   * aparecieran en «Pendientes» lo que se enseña es a no mirar la
   * bandeja nunca más. En el mapa, el itinerario y los informes se ven
   * igual que las otras, que es para lo que existen.
   */
  { id: "historicas", rotulo: "Históricas", historica: true },
]

const filtro = ref("pendientes")
const destino = ref(null)
const accion = ref("")
const nota = ref("")
const registrando = ref(false)
const errorAtencion = ref("")
const caja = ref(null)

/*
 * EL SEGUNDO PASO DE LO MASIVO. Para UNA alerta no hay: registrar una
 * atención de a una es reversible en la práctica --queda una fila más de
 * historial-- y pedir dos clics para eso enseña a apretar dos veces sin
 * leer. Para un grupo o para todas, el segundo paso repite la acción, la
 * cuenta y el estado en que quedan.
 */
const confirmando = ref(false)

/*
 * LOS GRUPOS DESPLEGADOS y LAS ALERTAS MARCADAS, como `Set` de texto.
 *
 * Se REEMPLAZAN enteros en cada cambio: un `Set` mutado por adentro no
 * dispara el repintado de Vue, y el bug sería invisible hasta mirar la
 * pantalla -- la misma trampa que `shallowRef`.
 */
const abiertos = ref(new Set())
const marcadas = ref(new Set())

/*
 * «LAS REGLAS» SOLO PARA QUIEN LAS PUEDE CONFIGURAR (11-11-2026):
 * `assets-manage:edit`, lo mismo que pide la pantalla. Antes se le
 * mostraba a todos y quien solo mira la flota llegaba a «sin acceso».
 */
const permitidas = useAccionesPermitidas(computed(() => empresaActiva() || ""))
const rutaDeLasReglas = computed(() => {
  const e = empresaActiva()
  return e && permitidas.value.configurarReglas ? `/app/${e}/configuracion/alertas` : ""
})

/*
 * «TODAS LAS DEL FILTRO» NO SE OFRECE DONDE NO HARIA NADA: en
 * «Atendidas» ya están cerradas y en «Históricas» no se atienden, y un
 * botón que avisa que no hizo nada es peor que no tenerlo.
 */
const puedeAtenderTodas = computed(
  () => totales.value.alertas > 1
    && filtro.value !== "cerrada"
    && filtro.value !== "historicas",
)

/*
 * QUE DEJA CADA ACCION, desde el catálogo del servidor. Si el catálogo no
 * llegó, la frase no se muestra: es mejor que mentirla.
 */
const dejaDe = (clave) =>
  acciones.value.find((a) => a.id === clave)?.dejaRotulo || ""

const cuantasAtiende = computed(() => {
  const d = destino.value

  if (!d) return 0
  if (d.tipo === "una") return 1
  if (d.tipo === "ids") return d.ids.length
  if (d.tipo === "grupo") return d.grupo.pendientes

  return d.cuantas
})

const rotuloDelBoton = computed(() => {
  if (!accion.value) return "Elegí qué se hizo"
  if (confirmando.value) return `Sí, registrar en ${cuantasAtiende.value}`
  if (destino.value?.tipo === "una") return "Registrar la atención"

  return `Registrar en ${cuantasAtiende.value}…`
})

const equipoFiltrado = computed(() => String(rutaActual.query.equipo || ""))

/*
 * EL TEXTO DEL VACIO, por pestaña. Lo decide una función pura con su
 * prueba de node: son seis casos y el que estaba equivocado --el de «no
 * hay reglas configuradas» cuando sí las hay-- no lo veía nadie.
 *
 * `reglasActivas` arranca en `null` («todavía no se preguntó») y hasta
 * que llegue se asume que hay: decir «no hay reglas activas» mientras se
 * carga es volver a mostrar el texto equivocado.
 */
const vacio = computed(() => vacioDeLaBandeja({
  filtro: filtro.value,
  reglasActivas: resumen.value.reglasActivas === null
    ? 1
    : resumen.value.reglasActivas,
  unVehiculo: !!equipoFiltrado.value,
}))

const estadoPedido = computed(() => (filtro.value === "historicas" ? "" : filtro.value))
const historicasPedidas = computed(() => (filtro.value === "historicas" ? "solo" : "no"))

const recargar = async (pagina = 0) => {
  if (pagina === 0) {
    abiertos.value = new Set()
    marcadas.value = new Set()
  }

  await recargarGrupos(
    estadoPedido.value,
    { historicas: historicasPedidas.value, equipo: equipoFiltrado.value || undefined },
    pagina,
  )
}

const masGrupos = () => recargar(totales.value.pagina + 1)

/*
 * AL LLEGAR AL FINAL SE PIDE LA PAGINA SIGUIENTE. El margen de 240 px es
 * para que la lista no se quede en blanco mientras llega: a 50 grupos
 * por página, el desplazamiento es más rápido que la consulta.
 */
const alDesplazar = () => {
  const e = caja.value

  if (!e || !totales.value.hayMas || cargandoMas.value || cargando.value) return
  if (e.scrollTop + e.clientHeight >= e.scrollHeight - 240) masGrupos()
}

const desplegar = async (grupo) => {
  const abierto = abiertos.value.has(grupo.clave)
  const copia = new Set(abiertos.value)

  if (abierto) copia.delete(grupo.clave)
  else copia.add(grupo.clave)
  abiertos.value = copia

  if (!abierto) {
    await alertasDelGrupo(grupo, estadoPedido.value, historicasPedidas.value)
  }
}

const marcar = (alerta) => {
  const id = String(alerta.id)
  const copia = new Set(marcadas.value)

  if (copia.has(id)) copia.delete(id)
  else copia.add(id)
  marcadas.value = copia
}

const cambiarFiltro = async (id) => {
  filtro.value = id
  cerrarPanel()
  await recargar()
}

const sacarFiltroDeEquipo = () => {
  router.replace({ path: rutaActual.path, query: {} })
}

const cerrarPanel = () => {
  destino.value = null
  accion.value = ""
  nota.value = ""
  errorAtencion.value = ""
  confirmando.value = false
}

/*
 * CAMBIAR DE ACCION DESARMA LA CONFIRMACION. Si no, se confirma «falsa
 * alarma», se cambia a «la estoy viendo» y el segundo clic registra otra
 * cosa que la que se confirmó.
 */
const elegirAccion = (clave) => {
  accion.value = clave
  confirmando.value = false
}

/*
 * ABRIR EL PANEL EMPIEZA DE CERO, SIEMPRE.
 *
 * Es el defecto que encontró el usuario: el panel no limpiaba la acción
 * al abrirse, así que arrastraba la elegida la vez anterior y «Registrar»
 * aparecía habilitado sin que nadie hubiera elegido nada en ESTA tanda.
 * Con «atender todas» eso son mil alertas en un estado que nadie pidió.
 */
watch(destino, () => {
  accion.value = ""
  nota.value = ""
  errorAtencion.value = ""
  confirmando.value = false
})

const registrar = async () => {
  const d = destino.value

  if (!d || !accion.value) return

  // VARIAS PIDEN UN SEGUNDO CLIC, con lo que va a pasar escrito al lado.
  if (d.tipo !== "una" && !confirmando.value) {
    confirmando.value = true
    return
  }

  registrando.value = true
  errorAtencion.value = ""

  try {
    if (d.tipo === "una") {
      await atender(d.alerta.id, { accion: accion.value, nota: nota.value })
    } else {
      await atenderMuchas({
        accion: accion.value,
        nota: nota.value,
        ids: d.tipo === "ids" ? d.ids : undefined,
        todasDelFiltro: d.tipo !== "ids",
        // EL MISMO FILTRO QUE LA LISTA, y el del grupo cuando es un
        // grupo: el servidor vuelve a armar la condición con esos
        // campos, así que no puede alcanzar nada que la lista no mostró.
        estado: d.tipo === "grupo" ? "pendientes" : estadoPedido.value,
        equipo: d.tipo === "grupo" ? d.grupo.equipoId : (equipoFiltrado.value || undefined),
        regla: d.tipo === "grupo" ? d.grupo.reglaId : undefined,
        dia: d.tipo === "grupo" ? d.grupo.dia : undefined,
      })
    }

    cerrarPanel()
    // LA PANTALLA RECARGA, no el composable: es la que sabe qué filtro
    // tiene puesto. Recargar con los valores por defecto reemplazaría la
    // lista por la de «pendientes» estando en otra solapa.
    await recargar()
  } catch (e) {
    errorAtencion.value = e?.message || "No se pudo registrar"
  } finally {
    registrando.value = false
  }
}

watch(equipoFiltrado, () => {
  cerrarPanel()
  recargar()
})

onMounted(async () => {
  await Promise.all([recargar(), cargarResumenDeAlertas(), cargarAcciones()])
})
</script>

<style scoped>
/* La tira de numeros: una celda por cifra, separadas por una linea. */
.tira-celda {
  min-width: 0;
  padding: 10px 16px 12px;
  border-left: 1px solid #edf1f5;
}
.tira-celda:first-child,
.tira-celda:nth-child(4) {
  border-left: 0;
}
@media (min-width: 640px) {
  .tira-celda:nth-child(4) {
    border-left: 1px solid #edf1f5;
  }
}
.tira-rotulo {
  font-size: 12px;
  font-weight: 700;
  color: #64748b;
}
.tira-numero {
  margin: 2px 0 0;
  font-size: 22px;
  font-weight: 900;
  line-height: 1.15;
  white-space: nowrap;
}
.sg-eyebrow {
  margin: 0;
  font-size: 9px;
  font-weight: 900;
  letter-spacing: 0.16em;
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
  color: #94a3b8;
}
</style>
