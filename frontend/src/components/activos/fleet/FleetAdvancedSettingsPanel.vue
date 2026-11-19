<!--
  AJUSTES AVANZADOS: lo que no elige el cliente.

  Los siete umbrales que vivían en «Límites» mezclados con la velocidad
  máxima y el consumo en ralentí. No son lo mismo: la velocidad máxima la
  decide quien maneja la flota, y estos SALIERON DE UNA MEDICIÓN NUESTRA
  sobre esta flota. Un cliente que mueve el margen de vuelta no está
  configurando su operación: está cambiando cuántas excursiones le marca
  un informe de cadena de frío.

  Sección aparte y no un acordeón dentro de Límites: si está en la misma
  pantalla, el cliente ve que hay algo que no puede abrir.

  Y el candado está en la API --`exigir_admin_plataforma`-- no acá.
  Esconder la solapa no es seguridad; hasta el 15-10-2026 el PUT pedía
  `assets-manage:edit`, el mismo permiso que editar la ficha de un
  vehículo.

  Cada ajuste dice las cuatro cosas que antes no decía ninguna: qué
  informe cambia, el valor de fábrica, DE DÓNDE SALIÓ ESE NÚMERO y si
  esta empresa lo cambió.
-->
<template>
  <section class="flex h-full min-h-0 flex-col overflow-hidden bg-[#f6f8fb]">
    <!--
      REDISEÑO (paquete 5, 11-11-2026, diseño de Sebastian): una fila por
      ajuste --que es y de donde salio a la izquierda, los campos a la
      derecha-- y GUARDAR ES UN ACTO CON REVISION: se ve que cambia antes
      de escribirlo. Hasta esa fecha cada campo se guardaba al salir de el
      y un error recargaba desde el servidor, borrando lo escrito.
    -->
    <header class="flex shrink-0 flex-wrap items-center gap-3 border-b border-[#d8dee8] bg-white px-4 py-3">
      <div class="min-w-0 flex-[999_1_240px]">
        <div class="flex items-center gap-2">
          <h2 class="m-0 text-[15px] font-black text-[#102372]">Ajustes avanzados</h2>
          <span class="rounded-md bg-[#eef2ff] px-2 py-0.5 text-[9px] font-black uppercase tracking-[0.04em] text-[#102372]">
            Plataforma
          </span>
        </div>
        <p class="m-0 mt-0.5 text-[11px] font-semibold text-slate-500">
          Cada valor de fábrica salió de medir esta flota, no de una preferencia.
          <span v-if="a" class="font-black" :class="propio ? 'text-[#c2410c]' : 'text-slate-600'">
            {{ propio ? "Esta empresa tiene ajustes propios." : "Los siete en valor de fábrica." }}
          </span>
        </p>
      </div>

      <span
        v-if="a"
        data-prueba="avanzado-estado"
        class="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-black"
        :class="cambios.length ? 'bg-[#fff4ec] text-[#c2410c]' : 'bg-[#ecfdf5] text-[#166534]'"
      >
        <span class="h-1.5 w-1.5 rounded-full" :class="cambios.length ? 'bg-[#ff6600]' : 'bg-[#22c55e]'" />
        {{ cambios.length ? `${cambios.length} sin guardar` : "Sin cambios" }}
      </span>
      <button
        v-if="a"
        type="button"
        data-prueba="avanzado-restablecer"
        :disabled="todoDeFabrica"
        class="h-9 rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-black text-[#102372] transition hover:border-[#ff6600] disabled:cursor-not-allowed disabled:opacity-40"
        title="Pone los siete en su valor de fábrica. No se guarda hasta apretar Guardar."
        @click="restablecerTodo"
      >
        Restablecer todo
      </button>
      <button
        v-if="a"
        type="button"
        data-prueba="avanzado-guardar"
        :disabled="!cambios.length || hayErrores || guardando"
        class="h-9 rounded-lg bg-[#ff6600] px-4 text-[12px] font-black text-white transition hover:bg-[#e65c00] disabled:cursor-not-allowed disabled:opacity-40"
        @click="revisando = true"
      >
        Guardar cambios
      </button>

      <p
        v-if="estado"
        class="m-0 w-full rounded-lg px-3 py-2 text-[11px] font-bold"
        :class="estadoEsError ? 'bg-[#fef2f2] text-[#b91c1c]' : 'bg-[#f8fafc] text-[#102372]'"
      >
        {{ estado }}
      </p>
    </header>

    <div v-if="a" class="min-h-0 flex-1 overflow-auto p-3.5">
      <div class="mx-auto max-w-[1100px] overflow-hidden rounded-xl border border-[#d8dee8] bg-white shadow-sm">
        <section
          v-for="g in GRUPOS"
          :key="g.titulo"
          :data-prueba="`avanzado-${g.campos[0].clave}`"
          class="grid gap-3 border-b border-[#edf1f5] px-4 py-4 last:border-b-0 @3xl/panel:grid-cols-[minmax(0,1fr)_auto_40px]"
        >
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="m-0 text-[13px] font-black text-[#102372]">{{ g.titulo }}</h3>
              <span class="rounded-md bg-[#fff3e8] px-2 py-0.5 text-[9px] font-black uppercase tracking-[0.04em] text-[#c2410c]">
                {{ g.informe }}
              </span>
              <span
                v-if="g.campos.some((c) => cambiado(c.clave))"
                class="rounded-md bg-[#fff4ec] px-2 py-0.5 text-[9px] font-black uppercase text-[#c2410c]"
              >sin guardar</span>
              <span
                v-else-if="!g.campos.every((c) => esDeFabrica(c.clave))"
                class="rounded-md bg-[#eef2ff] px-2 py-0.5 text-[9px] font-black uppercase text-[#102372]"
              >cambiado</span>
            </div>
            <p class="m-0 mt-1 text-[11px] font-semibold leading-[17px] text-slate-600">{{ g.explicacion }}</p>
            <!--
              DE DÓNDE SALIÓ EL NÚMERO: el que lo va a mover tiene que
              ver contra qué discute.
            -->
            <p class="m-0 mt-1.5 flex items-start gap-1.5 text-[11px] font-bold leading-[16px] text-[#102372]">
              <svg viewBox="0 0 24 24" class="mt-px h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                <path d="M3 17h4l3-11 4 16 3-9h4" />
              </svg>
              <span>{{ g.medicion }}</span>
            </p>
          </div>

          <div class="flex flex-wrap items-start gap-3 @3xl/panel:justify-end">
            <label v-for="c in g.campos" :key="c.clave" class="grid gap-1">
              <span class="text-[11px] font-bold text-slate-600">{{ c.antes }}</span>
              <span class="flex items-center gap-1.5">
                <input
                  v-model.number="a[c.clave]"
                  :data-prueba="`campo-${c.clave}`"
                  type="number"
                  :min="c.min"
                  :max="c.max"
                  :step="c.paso || 1"
                  class="h-9 w-[84px] rounded-lg border bg-white px-2 text-right text-[13px] font-black tabular-nums text-[#102372] outline-none focus:border-[#FF6600]"
                  :class="errorDe(c) ? 'border-[#dc2626]' : cambiado(c.clave) ? 'border-[#ff6600]' : 'border-[#d8dee8]'"
                />
                <span class="text-[11px] font-bold text-slate-500">{{ c.despues }}</span>
              </span>
              <span v-if="errorDe(c)" class="text-[10px] font-bold text-[#dc2626]">{{ errorDe(c) }}</span>
              <span v-else-if="!esDeFabrica(c.clave)" class="text-[10px] font-semibold text-slate-400">fábrica: {{ fabrica[c.clave] }}</span>
            </label>
          </div>

          <button
            type="button"
            class="flex h-9 w-9 items-center justify-center rounded-lg border border-[#d8dee8] text-slate-500 transition hover:border-[#ff6600] hover:text-[#ff6600] disabled:cursor-not-allowed disabled:opacity-30"
            :disabled="g.campos.every((c) => esDeFabrica(c.clave))"
            :title="`Volver a fábrica: ${g.campos.map((c) => `${c.antes} ${fabrica[c.clave]}`).join(', ')}. No se guarda hasta apretar Guardar.`"
            :aria-label="`Volver ${g.titulo.toLowerCase()} a su valor de fábrica`"
            @click="g.campos.forEach((c) => (a[c.clave] = fabrica[c.clave]))"
          >
            <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5" />
            </svg>
          </button>
        </section>
      </div>

      <!--
        LO QUE NO SE CONFIGURA ACÁ. La polaridad de la puerta y los
        rangos son POR EQUIPO: cada rampla tiene el sensor donde se lo
        pusieron, y quien abre la puerta para verificarlo está mirando
        esa ficha.
      -->
      <section class="mx-auto mt-3 max-w-[1100px] rounded-xl border border-dashed border-[#cbd5e1] bg-white p-3.5">
        <h3 class="m-0 text-[12px] font-black text-[#102372]">Lo que no se configura acá</h3>
        <div class="mt-2.5 grid grid-cols-1 gap-2.5 lg:grid-cols-3">
          <div v-for="x in AFUERA" :key="x.que" class="rounded-lg border border-[#e5eaf1] bg-[#f8fafc] px-2.5 py-2">
            <p class="m-0 text-[11px] font-black text-[#172033]">{{ x.que }}</p>
            <p class="m-0 mt-1 text-[11px] font-semibold leading-[16px] text-slate-500">{{ x.donde }}</p>
          </div>
        </div>
      </section>
    </div>

    <!-- LA REVISION ANTES DE GUARDAR -->
    <div
      v-if="revisando"
      class="fixed inset-0 z-[900] flex items-center justify-center bg-[#0f172a]/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Revisar los cambios"
      @keydown.esc="revisando = false"
    >
      <div class="w-full max-w-[520px] rounded-xl border border-[#d8dee8] bg-white p-4 shadow-xl" data-prueba="avanzado-revision">
        <h3 class="m-0 text-[15px] font-black text-[#102372]">Revisá antes de guardar</h3>
        <p class="m-0 mt-1 text-[11px] font-semibold text-slate-600">
          Los informes que se generen desde ahora usan estos valores. Lo ya calculado no cambia.
        </p>
        <ul class="m-0 mt-3 space-y-1.5 p-0">
          <li v-for="c in cambios" :key="c.clave" class="flex flex-wrap items-baseline gap-2 rounded-lg bg-[#f8fafc] px-3 py-2 text-[12px] list-none">
            <span class="min-w-0 flex-1 font-bold text-slate-600">{{ c.rotulo }}</span>
            <span class="font-black tabular-nums text-slate-400 line-through">{{ c.antes }}</span>
            <span class="font-black text-slate-400">→</span>
            <span class="font-black tabular-nums text-[#102372]">{{ c.despues }}</span>
            <span class="text-[11px] font-semibold text-slate-500">{{ c.unidad }}</span>
          </li>
        </ul>
        <div class="mt-4 flex justify-end gap-2">
          <button type="button" class="h-9 rounded-lg border border-[#d8dee8] px-3 text-[12px] font-black text-[#102372]" @click="revisando = false">
            Volver
          </button>
          <button
            type="button"
            data-prueba="avanzado-confirmar"
            :disabled="guardando"
            class="h-9 rounded-lg bg-[#ff6600] px-4 text-[12px] font-black text-white disabled:opacity-40"
            @click="guardar"
          >
            {{ guardando ? "Guardando…" : `Guardar ${cambios.length} ${cambios.length === 1 ? "cambio" : "cambios"}` }}
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue"
import { onBeforeRouteLeave } from "vue-router"

import {
  guardarAjustes,
  traerAjustes,
} from "../../../services/activos/ajustesAvanzadosService.js"

/*
 * El texto de cada ajuste en lenguaje llano, el informe que cambia y la
 * medición de donde salió el número. La medición va en la pantalla y no
 * sólo en un comentario: el que lo va a mover tiene que poder ver contra
 * qué está discutiendo.
 */
const GRUPOS = [
  {
    titulo: "Cuándo se cierra una excursión de temperatura",
    informe: "Temperatura",
    explicacion:
      "Una excursión termina cuando la temperatura vuelve adentro del rango con margen " +
      "de sobra, en los dos sentidos. Sin margen, una sonda que oscila sobre el límite " +
      "parte una misma excursión en varias.",
    medicion:
      "Medido sobre la flota: sin margen salen 303 excursiones en vez de 286, y la " +
      "mediana de duración baja de 129 a 112 minutos. No borra excursiones: junta los " +
      "pedazos de una misma.",
    campos: [
      { clave: "margenVueltaC", antes: "Vuelve adentro por", despues: "°C o más",
        min: 0, max: 10, paso: 0.1 },
    ],
  },
  {
    titulo: "Cuándo una subida de nivel es una carga de combustible",
    informe: "Consumo",
    explicacion:
      "Con el vehículo detenido y sin avanzar. Se acota por arriba en tiempo porque una " +
      "carga es rápida: una subida repartida en dos días no es una carga, es el nivel " +
      "asentándose o la temperatura.",
    medicion:
      "Medido: RHDR12 pasó de 30 % a 99 % en dos minutos. Con estos valores salen 70 " +
      "cargas en 30 días sobre los 15 equipos que reportan nivel.",
    campos: [
      { clave: "cargaMinPts", antes: "El nivel sube", despues: "puntos", min: 3, max: 100 },
      { clave: "cargaVentanaMin", antes: "en hasta", despues: "minutos", min: 1, max: 1440 },
    ],
  },
  {
    titulo: "Cuándo una bajada de nivel es sospechosa",
    informe: "Consumo",
    explicacion:
      "Tolera el ruido del GPS —hasta 3 km/h y 50 m— porque acá el error caro es el otro: " +
      "una caída perdida es un robo que no se avisa. El techo de ritmo es un techo y no " +
      "un piso: más rápido que eso es el sensor.",
    medicion:
      "Medido: HWFY29 bajó de 90 % a 42 % en un minuto, dos veces, y medio estanque no se " +
      "sifona en sesenta segundos. Con estos valores salen 4 caídas en 30 días; creyendo " +
      "los ceros del sensor salían 18, de las cuales 14 eran falsas.",
    campos: [
      { clave: "caidaMinPts", antes: "El nivel baja", despues: "puntos", min: 3, max: 100 },
      { clave: "caidaPtsMin", antes: "a no más de", despues: "puntos por minuto",
        min: 0.1, max: 100, paso: 0.1 },
    ],
  },
  {
    titulo: "Cuándo se sospecha que la ignición está mal conectada",
    informe: "Horas de motor",
    explicacion:
      "Un equipo que pasa casi todo su tiempo de motor en ralentí y casi no se mueve puede " +
      "tener la ignición mal conectada. Sólo se señalan los que no tienen contador CAN: el " +
      "que lo tiene y marca consumo real está midiendo bien.",
    medicion:
      "Conservador a propósito: con estos valores, sobre la semana del 29-09 al 05-10-2026 " +
      "no señala a ningún equipo. Prefiere no molestar al taller con falsos positivos.",
    campos: [
      { clave: "fallaRalentiPct", antes: "Más del", despues: "% en ralentí", min: 50, max: 100 },
      { clave: "fallaMarchaMin", antes: "y menos de", despues: "min en marcha", min: 0, max: 600 },
    ],
  },
]

const AFUERA = [
  {
    que: "La puerta y su polaridad",
    donde: "Es por vehículo —cada rampla tiene el sensor donde se lo pusieron— y está en " +
           "la sección Sensores de su ficha.",
  },
  {
    que: "Los rangos de temperatura",
    donde: "Son por sonda, también en la ficha. Un rango por vehículo dejaría una de las " +
           "dos sondas siempre fuera.",
  },
  {
    que: "Velocidad máxima y consumo con el motor detenido",
    donde: "Los decide el cliente, y están en Límites.",
  },
]

const a = ref(null)
const guardado = ref({})
const fabrica = ref({})
const propio = ref(false)
const estado = ref("")
const estadoEsError = ref(false)
const guardando = ref(false)
const revisando = ref(false)

const CAMPOS = GRUPOS.flatMap((g) => g.campos.map((c) => ({ ...c, grupo: g.titulo })))

const esDeFabrica = (clave) => Number(a.value?.[clave]) === Number(fabrica.value?.[clave])
const cambiado = (clave) => Number(a.value?.[clave]) !== Number(guardado.value?.[clave])
const todoDeFabrica = computed(() => CAMPOS.every((c) => esDeFabrica(c.clave)))

/* El rango de cada campo es el del formulario; la API vuelve a validar. */
const errorDe = (c) => {
  const v = a.value?.[c.clave]
  if (v === "" || v === null || v === undefined || !Number.isFinite(Number(v))) return "Escribí un número"
  if (Number(v) < c.min || Number(v) > c.max) return `Entre ${c.min} y ${c.max}`
  return ""
}
const hayErrores = computed(() => CAMPOS.some((c) => errorDe(c)))

const cambios = computed(() =>
  CAMPOS.filter((c) => cambiado(c.clave)).map((c) => ({
    clave: c.clave,
    rotulo: `${c.grupo}: ${c.antes.toLowerCase()}`,
    antes: guardado.value[c.clave],
    despues: a.value[c.clave],
    unidad: c.despues,
  })))

const cargar = async () => {
  try {
    const r = await traerAjustes()
    a.value = { ...r.umbrales }
    guardado.value = { ...r.umbrales }
    fabrica.value = { ...r.fabrica }
    propio.value = Boolean(r.propio)
  } catch (error) {
    estadoEsError.value = true
    estado.value = `No se pudieron leer los ajustes: ${error?.message || error}`
  }
}

/*
 * GUARDAR: la fila entera, como pide el UPSERT de la API. El exito se
 * dice recien con la respuesta; si falla, LO ESCRITO QUEDA para corregir
 * o reintentar -- antes se recargaba desde el servidor y se perdia.
 */
const guardar = async () => {
  if (!a.value || !cambios.value.length) return
  guardando.value = true
  try {
    await guardarAjustes(a.value)
    const r = await traerAjustes()
    guardado.value = { ...r.umbrales }
    a.value = { ...r.umbrales }
    propio.value = Boolean(r.propio)
    estadoEsError.value = false
    estado.value = "Guardado. Los informes que se generen desde ahora lo usan."
    revisando.value = false
  } catch (error) {
    estadoEsError.value = true
    estado.value = `No se pudo guardar: ${error?.message || error}. Lo escrito sigue acá para reintentar.`
    revisando.value = false
  } finally {
    guardando.value = false
  }
}

const restablecerTodo = () => {
  CAMPOS.forEach((c) => (a.value[c.clave] = fabrica.value[c.clave]))
  estado.value = ""
}

/* SALIR CON CAMBIOS AVISA. */
const PREGUNTA_SALIR = "Hay ajustes sin guardar. ¿Salir y descartarlos?"
onBeforeRouteLeave(() => !cambios.value.length || window.confirm(PREGUNTA_SALIR))
const alCerrarLaPestana = (evento) => {
  if (!cambios.value.length) return
  evento.preventDefault()
  evento.returnValue = ""
}
window.addEventListener("beforeunload", alCerrarLaPestana)
onBeforeUnmount(() => window.removeEventListener("beforeunload", alCerrarLaPestana))

onMounted(cargar)
</script>
