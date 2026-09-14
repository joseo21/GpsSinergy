<template>
  <!--
    Análisis.
    Lo que no contesta la lista: qué se viene, a qué flota le falta plan,
    cuánto se usa cada equipo, cómo está armada la estrategia y cuánto
    cuesta. La distribución por estado no está acá a propósito: las
    tarjetas de arriba ya son eso, y además filtran. Va sólo en el PDF.

    Los paneles se pueden reordenar. Cada jefe de flota mira primero una
    cosa distinta -- al de taller le urge qué vence, al dueño el costo --
    y el orden se guarda por usuario, no por empresa.
  -->
  <div class="flex min-h-0 flex-col gap-2 overflow-auto pb-1">
    <div
      v-if="canReorder"
      class="flex shrink-0 flex-wrap items-center justify-between gap-2 px-0.5"
    >
      <p class="text-[9.5px] font-bold leading-4 text-slate-500">
        Arrastrá un panel por su manija <span aria-hidden="true">⠿</span> para reordenar el tablero,
        o movelo con
        <kbd class="rounded bg-white px-1 font-black text-slate-600 ring-1 ring-slate-300">
          Alt
        </kbd>
        +
        <kbd class="rounded bg-white px-1 font-black text-slate-600 ring-1 ring-slate-300">↑</kbd>
        <kbd class="rounded bg-white px-1 font-black text-slate-600 ring-1 ring-slate-300">↓</kbd>
      </p>

      <button
        v-if="reordenado"
        type="button"
        class="h-6 rounded border border-[#cfd8e6] bg-white px-2.5 text-[9.5px] font-black text-slate-600 transition hover:border-[#ff6600] hover:text-[#ff6600]"
        @click="restablecer"
      >
        Volver al orden original
      </button>
    </div>

    <p
      v-if="errorDeOrden"
      class="shrink-0 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[10px] font-bold text-amber-800"
    >
      {{ errorDeOrden }}
    </p>

    <div class="grid min-h-0 gap-2.5 xl:grid-cols-2" @dragover.prevent @drop.prevent="soltar">
      <!-- QUÉ SE VIENE -->
      <MaintenancePanel
        v-bind="panelProps('proyeccion')"
        :title="`Qué vence en ${rangeLabel}`"
        @grab="tomar('proyeccion')"
        @move="moverPanel('proyeccion', $event)"
        @dragstart="empezar('proyeccion')"
        @dragover.prevent="sobrevolar('proyeccion')"
        @dragend="terminar"
      >
        <template #subtitle>
          {{ projection.total }}
          {{ projection.total === 1 ? "mantención ubicada" : "mantenciones ubicadas" }} en la
          ventana<span v-if="projection.beyond">
            · {{ projection.beyond }} más allá de {{ rangeLabel }}</span
          >
        </template>

        <template #actions>
          <!--
            El rango es de este panel y no del tablero: los otros no miran
            hacia adelante. "El costo de los próximos 90 días" no quiere
            decir nada.
          -->
          <div class="flex shrink-0 overflow-hidden rounded-lg border border-[#dfe5ee]">
            <button
              v-for="rango in PROJECTION_RANGES"
              :key="rango.id"
              type="button"
              class="h-6 border-l border-[#dfe5ee] px-2 text-[9.5px] font-black transition first:border-l-0"
              :class="
                rango.id === range
                  ? 'bg-[#102372] text-white'
                  : 'bg-white text-slate-500 hover:bg-[#f1f5fb] hover:text-[#102372]'
              "
              @click="$emit('update:range', rango.id)"
            >
              {{ rango.label }}
            </button>
          </div>
        </template>

        <MaintenanceChartCanvas
          v-if="projection.total"
          :definition="projectionDefinition"
          :height="210"
        />

        <p v-else class="py-12 text-center text-[11px] font-bold text-slate-400">
          Ninguna mantención vence en {{ rangeLabel }}.
        </p>

        <!--
          Lo que no se puede proyectar se dice, y se dice QUÉ falta. Un
          plan por tiempo nunca cae acá: no necesita que el equipo reporte
          nada. El aviso viejo sonaba a que la flota estaba rota cuando lo
          único que pasaba era que un camión se controla por calendario.
        -->
        <p
          v-if="projection.unknown"
          class="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[10px] font-bold leading-4 text-amber-800"
        >
          {{ unknownLabel }}. Hasta que el equipo reporte esa lectura no se puede estimar cuándo
          vence; los planes por tiempo no dependen de esto.
        </p>
      </MaintenancePanel>

      <!-- COBERTURA -->
      <MaintenancePanel
        v-bind="panelProps('cobertura')"
        title="Vehículos con cada plan configurado"
        :subtitle="`La barra entera son los ${fleetSize} vehículos; el gris es lo que falta configurar`"
        @grab="tomar('cobertura')"
        @move="moverPanel('cobertura', $event)"
        @dragstart="empezar('cobertura')"
        @dragover.prevent="sobrevolar('cobertura')"
        @dragend="terminar"
      >
        <MaintenanceChartCanvas
          v-if="coverage.length"
          :definition="coverageDefinition"
          :height="Math.max(150, coverage.length * 42 + 60)"
        />

        <p v-else class="py-12 text-center text-[11px] font-bold text-slate-400">
          Ningún vehículo tiene mantenciones configuradas todavía.
        </p>
      </MaintenancePanel>

      <!-- RITMO DE USO -->
      <MaintenancePanel
        v-bind="panelProps('ritmo')"
        title="Ritmo de uso"
        subtitle="Promedio de los últimos 30 días, cada equipo en su unidad"
        @grab="tomar('ritmo')"
        @move="moverPanel('ritmo', $event)"
        @dragstart="empezar('ritmo')"
        @dragover.prevent="sobrevolar('ritmo')"
        @dragend="terminar"
      >
        <!--
          Dos series separadas: kilómetros y horas no comparten escala.
          Una retroexcavadora hace 12 km y trabaja 6 horas; en un eje de
          kilómetros queda última cuando es la que más trabaja.
        -->
        <div v-if="usage.km.items.length" class="mb-2">
          <p class="mb-1 text-[10.5px] font-black text-slate-600">
            Kilómetros por día
            <span v-if="usage.km.truncated" class="font-semibold text-slate-400">
              · los {{ usage.km.items.length }} que más andan
            </span>
          </p>
          <MaintenanceChartCanvas
            :definition="usageKmDefinition"
            :height="Math.max(110, usage.km.items.length * 30 + 44)"
          />
        </div>

        <div
          v-if="usage.hours.items.length"
          :class="usage.km.items.length ? 'border-t border-[#eef2f7] pt-2' : ''"
        >
          <p class="mb-1 text-[10.5px] font-black text-slate-600">
            Horas de motor por día
            <span v-if="usage.hours.truncated" class="font-semibold text-slate-400">
              · las {{ usage.hours.items.length }} que más trabajan
            </span>
          </p>
          <MaintenanceChartCanvas
            :definition="usageHoursDefinition"
            :height="Math.max(110, usage.hours.items.length * 30 + 44)"
          />
        </div>

        <p
          v-if="!usage.km.items.length && !usage.hours.items.length"
          class="py-10 text-center text-[11px] font-bold text-slate-400"
        >
          Ningún equipo reporta odómetro ni horómetro todavía.
        </p>

        <!--
          Sólo se cuenta como carencia el equipo que TIENE un plan de ese
          criterio. Un vehículo con todo por tiempo y sin odómetro está
          perfectamente cubierto.
        -->
        <p v-if="gaps.count" class="mt-2 text-[10px] font-semibold leading-4 text-slate-500">
          {{ gapsLabel }}
        </p>
      </MaintenancePanel>

      <!-- CÓMO ESTÁ ARMADA LA ESTRATEGIA -->
      <MaintenancePanel
        v-bind="panelProps('criterio')"
        title="Planes por criterio"
        subtitle="Con qué se cuenta el vencimiento de cada mantención"
        @grab="tomar('criterio')"
        @move="moverPanel('criterio', $event)"
        @dragstart="empezar('criterio')"
        @dragover.prevent="sobrevolar('criterio')"
        @dragend="terminar"
      >
        <MaintenanceChartCanvas
          v-if="criterionMix.length"
          :definition="criterionMixDefinition"
          :height="120"
        />

        <p v-else class="py-10 text-center text-[11px] font-bold text-slate-400">
          Todavía no hay planes cargados.
        </p>

        <dl v-if="criterionMix.length" class="mt-2 grid gap-1.5 sm:grid-cols-3">
          <div
            v-for="criterio in criterionMix"
            :key="criterio.id"
            class="rounded-lg border border-[#eef2f7] px-2.5 py-1.5"
          >
            <dt
              class="flex items-center gap-1.5 text-[9.5px] font-black uppercase tracking-wide text-slate-500"
            >
              <span class="h-2 w-2 rounded-sm" :style="{ backgroundColor: criterio.color }"></span>
              {{ criterio.label }}
            </dt>
            <dd class="mt-0.5 text-[11px] font-bold text-slate-600">
              {{ criterio.value }}
              {{ criterio.value === 1 ? "plan" : "planes" }} en
              {{ criterio.assetCount }}
              {{ criterio.assetCount === 1 ? "vehículo" : "vehículos" }}
              <span v-if="criterio.blind" class="font-black text-amber-700">
                · {{ criterio.blind }} sin lectura
              </span>
            </dd>
          </div>
        </dl>
      </MaintenancePanel>

      <!-- COSTOS -->
      <MaintenancePanel
        v-bind="panelProps('costos')"
        title="Costo de mantención"
        subtitle="Sobre órdenes finalizadas: una abierta todavía puede sumar repuestos"
        @grab="tomar('costos')"
        @move="moverPanel('costos', $event)"
        @dragstart="empezar('costos')"
        @dragover.prevent="sobrevolar('costos')"
        @dragend="terminar"
      >
        <template v-if="costByMonth.hasData">
          <MaintenanceChartCanvas :definition="costByMonthDefinition" :height="190" />

          <div v-if="costByAsset.hasData" class="mt-3 border-t border-[#eef2f7] pt-3">
            <p class="mb-1.5 text-[10.5px] font-black text-slate-600">Acumulado por vehículo</p>
            <MaintenanceChartCanvas
              :definition="costByAssetDefinition"
              :height="Math.max(120, costByAsset.items.length * 32 + 40)"
            />
          </div>
        </template>

        <!--
          Cero órdenes cerradas es cero, no "poco". Una línea plana en $0
          durante seis meses no enseña que se gasta poco: enseña que el
          módulo no funciona.
        -->
        <div v-else class="py-10 text-center">
          <p class="text-[11px] font-black text-slate-600">Todavía no hay costos que graficar</p>
          <p class="mx-auto mt-1 max-w-[320px] text-[10px] font-semibold leading-4 text-slate-500">
            Los dos gráficos aparecen solos cuando se cierre la primera orden de trabajo con sus
            repuestos y su mano de obra cargados.
          </p>
        </div>
      </MaintenancePanel>
    </div>

    <!-- Lo que acaba de pasar, para quien no ve la pantalla -->
    <p aria-live="polite" class="sr-only">{{ anuncio }}</p>
  </div>
</template>

<script setup>
import { computed, onMounted, onBeforeUnmount, ref } from "vue"

import MaintenanceChartCanvas from "./MaintenanceChartCanvas.vue"
import MaintenancePanel from "./MaintenancePanel.vue"
import {
  DEFAULT_PROJECTION_RANGE,
  PROJECTION_RANGES,
  buildCostByAsset,
  buildCostByMonth,
  buildCriterionMix,
  buildDueProjection,
  buildReadingGaps,
  buildTypeCoverage,
  buildUsageSeries,
  getProjectionRange,
} from "../../utils/maintenance/maintenanceChartData.js"
import {
  costByAssetChartDefinition,
  costByMonthChartDefinition,
  coverageChartDefinition,
  criterionMixChartDefinition,
  projectionChartDefinition,
  usageChartDefinition,
} from "../../utils/maintenance/maintenanceChartDefs.js"
import {
  MAINTENANCE_PANELS,
  movePanel,
  sanitizePanelOrder,
} from "../../utils/maintenance/dashboardLayoutUtils.js"
import {
  asegurarPreferencias,
  guardarPreferencia,
  leerPreferencia,
  olvidarPreferencia,
} from "../../services/preferences/apiPreferencesAdapter.js"

const props = defineProps({
  rows: { type: Array, default: () => [] },
  orders: { type: Array, default: () => [] },
  usageRates: { type: Object, default: () => ({}) },
  typeRank: { type: Map, default: null },
  fleetSize: { type: Number, default: 0 },
  range: { type: String, default: DEFAULT_PROJECTION_RANGE },
  order: { type: Array, default: null },
  canReorder: { type: Boolean, default: true },
})

const emit = defineEmits(["update:range", "update:order"])

// ---------------------------------------------------------------------
// LOS DATOS
// ---------------------------------------------------------------------

const projection = computed(() => {
  return buildDueProjection(props.rows, { usageRates: props.usageRates, range: props.range })
})
const rangeLabel = computed(() => getProjectionRange(props.range).label.toLowerCase())
const coverage = computed(() => {
  return buildTypeCoverage(props.rows, { fleetSize: props.fleetSize, typeRank: props.typeRank })
})
const usage = computed(() => buildUsageSeries(props.rows, props.usageRates))
const gaps = computed(() => buildReadingGaps(props.rows, props.usageRates))
const criterionMix = computed(() => buildCriterionMix(props.rows, props.usageRates))
const costByMonth = computed(() => buildCostByMonth(props.orders))
const costByAsset = computed(() => buildCostByAsset(props.orders))

const projectionDefinition = computed(() => projectionChartDefinition(projection.value))
const coverageDefinition = computed(() => coverageChartDefinition(coverage.value))
const usageKmDefinition = computed(() => usageChartDefinition(usage.value.km))
const usageHoursDefinition = computed(() => usageChartDefinition(usage.value.hours))
const criterionMixDefinition = computed(() => criterionMixChartDefinition(criterionMix.value))
const costByMonthDefinition = computed(() => costByMonthChartDefinition(costByMonth.value))
const costByAssetDefinition = computed(() => costByAssetChartDefinition(costByAsset.value))

/* El aviso nombra la lectura que falta, no "una lectura". */
const frase = (cantidad, singular, plural) => `${cantidad} ${cantidad === 1 ? singular : plural}`

const unknownLabel = computed(() => {
  const { odometro = 0, horometro = 0 } = projection.value.unknownByCriterion || {}
  const partes = []

  if (odometro) {
    partes.push(
      `${frase(odometro, "plan por kilometraje", "planes por kilometraje")} en equipos que no reportan odómetro`,
    )
  }

  if (horometro) {
    partes.push(
      `${frase(horometro, "plan por horómetro", "planes por horómetro")} en equipos que no reportan horas de motor`,
    )
  }

  return partes.length
    ? partes.join(" y ")
    : `${frase(projection.value.unknown, "plan", "planes")} sin lectura`
})

const gapsLabel = computed(() => {
  const { odometro = 0, horometro = 0 } = gaps.value.byCriterion
  const partes = []

  if (odometro) partes.push(`${frase(odometro, "vehículo", "vehículos")} sin odómetro`)
  if (horometro) partes.push(`${frase(horometro, "vehículo", "vehículos")} sin horómetro`)

  return `${partes.join(" y ")} que sí lo necesitan para sus planes.`
})

// ---------------------------------------------------------------------
// EL ORDEN DE LOS PANELES
// ---------------------------------------------------------------------

const CLAVE = "mantenciones.analisis.orden"

const TITULOS = {
  proyeccion: "Qué vence",
  cobertura: "Vehículos con cada plan configurado",
  ritmo: "Ritmo de uso",
  criterio: "Planes por criterio",
  costos: "Costo de mantención",
}

const ORDEN_POR_DEFECTO = MAINTENANCE_PANELS

const ordenLocal = ref([...ORDEN_POR_DEFECTO])

/*
 * El orden puede venir de dos lados. Si el espacio de trabajo activo
 * trae uno, ese gana mientras el espacio este abierto; si no, se usa la
 * preferencia del usuario, que es "yo siempre miro asi".
 *
 * `ordenLocal` va declarado ARRIBA: el getter lo lee y un const leido
 * durante el setup en su zona muerta deja la pantalla en blanco.
 */
const orden = computed({
  get: () => (props.order?.length ? props.order : ordenLocal.value),
  set: (valor) => {
    ordenLocal.value = valor
    emit("update:order", valor)
  },
})
const tomado = ref(null)
const arrastrando = ref(null)
const encima = ref(null)
const anuncio = ref("")
const errorDeOrden = ref("")

const reordenado = computed(() => orden.value.join() !== ORDEN_POR_DEFECTO.join())

const posicion = (id) => orden.value.indexOf(id)

const panelProps = (id) => ({
  position: posicion(id),
  draggable: props.canReorder && tomado.value === id,
  dragging: arrastrando.value === id,
  over: encima.value === id && arrastrando.value !== id,
  canReorder: props.canReorder,
})

let guardadoPendiente = null

const persistir = () => {
  window.clearTimeout(guardadoPendiente)

  // Con el teclado se mueve de a un casillero por vez: sin esperar un
  // momento, tres flechas son tres PUT.
  guardadoPendiente = window.setTimeout(async () => {
    try {
      await guardarPreferencia(CLAVE, [...orden.value])
      errorDeOrden.value = ""
    } catch (e) {
      errorDeOrden.value =
        e?.message || "No se pudo guardar el orden del tablero. Va a volver al abrir de nuevo."
    }
  }, 500)
}

const mover = (id, hasta) => {
  const siguiente = movePanel(orden.value, id, hasta)

  if (siguiente === orden.value) return false

  orden.value = siguiente
  anuncio.value = `${TITULOS[id]} quedó en la posición ${hasta + 1} de ${orden.value.length}`
  persistir()

  return true
}

const tomar = (id) => {
  if (props.canReorder) tomado.value = id
}

const empezar = (id) => {
  arrastrando.value = id
  encima.value = null
}

const sobrevolar = (id) => {
  if (arrastrando.value) encima.value = id
}

const soltar = () => {
  if (arrastrando.value && encima.value && encima.value !== arrastrando.value) {
    mover(arrastrando.value, posicion(encima.value))
  }

  terminar()
}

const terminar = () => {
  arrastrando.value = null
  encima.value = null
  tomado.value = null
}

const moverPanel = (id, direccion) => mover(id, posicion(id) + direccion)

const restablecer = async () => {
  orden.value = [...ORDEN_POR_DEFECTO]
  anuncio.value = "El tablero volvió al orden original"
  window.clearTimeout(guardadoPendiente)

  try {
    await olvidarPreferencia(CLAVE)
    errorDeOrden.value = ""
  } catch (e) {
    errorDeOrden.value = e?.message || "No se pudo volver al orden original"
  }
}

onMounted(async () => {
  await asegurarPreferencias()

  // Si el espacio ya dijo como va, no se lo pisa con la preferencia.
  if (props.order?.length) return

  orden.value = sanitizePanelOrder(leerPreferencia(CLAVE, ORDEN_POR_DEFECTO), ORDEN_POR_DEFECTO)
})

onBeforeUnmount(() => window.clearTimeout(guardadoPendiente))
</script>
