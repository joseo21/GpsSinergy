<template>
  <!--
    `contadores` y `contador` son para el CSS de abajo: cuando el mapa es
    mas bajo que la columna, los seis pasan a una fila. Ver el
    envoltorio en `ActivosMapPanel.vue`.
  -->
  <div class="contadores absolute bottom-3 left-3 flex flex-col gap-1.5">
    <button
      v-for="item in statsVisibles"
      :key="item.label"
      type="button"
      :title="`${item.label}: ${item.value}`"
      :data-prueba="`contador-${item.filter}`"
      class="contador group relative flex h-[48px] w-[48px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border-2 bg-white text-center shadow-[0_12px_28px_rgba(15,23,42,0.34)] transition hover:-translate-y-[1px] hover:scale-[1.03] hover:bg-white hover:shadow-[0_16px_36px_rgba(15,23,42,0.42)]"
      :class="
        activeFilter === item.filter
          ? 'border-[#FF6600] ring-4 ring-[#FF6600]/25 shadow-[0_0_0_1px_rgba(255,102,0,0.35),0_16px_36px_rgba(15,23,42,0.42)]'
          : 'border-white ring-2 ring-slate-900/20'
      "
      @click="$emit('select-filter', item.filter)"
    >
      <span
        class="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full shadow-[0_0_0_2px_rgba(255,255,255,1),0_2px_8px_rgba(15,23,42,0.35)]"
        :class="item.dot"
      ></span>

      <strong
        class="text-[17px] font-black leading-none drop-shadow-[0_1px_0_rgba(255,255,255,1)]"
        :class="item.valueClass"
      >
        {{ item.value }}
      </strong>

      <span
        class="mt-1 max-w-[42px] truncate text-[7.5px] font-black uppercase leading-none tracking-[0.05em] text-slate-800"
      >
        {{ item.shortLabel }}
      </span>
    </button>
  </div>
</template>

<script setup>
import { computed } from "vue"

const props = defineProps({
  activos: {
    type: Array,
    default: () => [],
  },
  activeFilter: {
    type: String,
    default: "all",
  },
  /*
   * CUANTOS VEHICULOS TIENEN ALGO PENDIENTE, no cuantas alertas hay.
   * Es una columna de vehiculos: los otros cinco cuentan vehiculos y
   * este tambien. Cuantas tiene cada uno va en la marca de su icono.
   */
  vehiculosConAlertas: {
    type: Number,
    default: 0,
  },
})

defineEmits(["select-filter"])

const statsCount = computed(() => {
  const result = {
    online: 0,
    moving: 0,
    stopped: 0,
    idle: 0,
    offline: 0,
    nunca: 0,
    sinGps: 0,
  }

  props.activos.forEach((activo) => {
    const estado = activo?.estado || "offline"

    if (estado === "offline") {
      result.offline += 1
      return
    }

    // NUNCA REPORTO (11-12-2026): su propio contador, ni en linea ni offline.
    if (estado === "nunca") {
      result.nunca += 1
      return
    }

    // SIN GPS (tanda 7): sin equipo instalado, ni en linea ni offline.
    if (estado === "sin_gps") {
      result.sinGps += 1
      return
    }

    result.online += 1

    if (estado === "moving") {
      result.moving += 1
      return
    }

    if (estado === "stopped") {
      result.stopped += 1
      return
    }

    if (estado === "idle") {
      result.idle += 1
    }
  })

  return result
})

// «Sin GPS» solo cuando hay alguno (tanda 7): un octavo contador en cero
// apretaria la columna del mapa para no decir nada.
const statsVisibles = computed(() => stats.value.filter((s) => s.filter !== "sin_gps" || s.value > 0))

const stats = computed(() => [
  {
    label: "Activos en línea",
    shortLabel: "Online",
    value: statsCount.value.online,
    dot: "bg-emerald-500",
    valueClass: "text-[#102372]",
    filter: "online",
  },
  {
    label: "En ruta",
    shortLabel: "Ruta",
    value: statsCount.value.moving,
    dot: "bg-emerald-500",
    valueClass: "text-emerald-600",
    filter: "moving",
  },
  {
    label: "Detenidos",
    shortLabel: "Detenido",
    value: statsCount.value.stopped,
    dot: "bg-[#ff6600]",
    valueClass: "text-[#ff6600]",
    filter: "stopped",
  },
  {
    label: "En espera",
    shortLabel: "Espera",
    value: statsCount.value.idle,
    dot: "bg-sky-500",
    valueClass: "text-sky-600",
    filter: "idle",
  },
  {
    label: "Offline",
    shortLabel: "Offline",
    value: statsCount.value.offline,
    dot: "bg-slate-500",
    valueClass: "text-slate-700",
    filter: "offline",
  },
  {
    label: "Nunca reportaron",
    shortLabel: "Nunca",
    value: statsCount.value.nunca,
    dot: "bg-slate-300",
    valueClass: "text-slate-400",
    filter: "nunca",
  },
  {
    label: "Sin GPS instalado",
    shortLabel: "Sin GPS",
    value: statsCount.value.sinGps,
    dot: "bg-slate-200",
    valueClass: "text-slate-400",
    filter: "sin_gps",
  },
  /*
   * VA AL FINAL Y NO ENTRE LOS ESTADOS.
   *
   * Online, Ruta, Detenido, Espera y Offline son EL ESTADO del equipo y
   * son excluyentes: suman la flota. «Alertas» no es un estado -- un
   * vehiculo con alerta esta ademas en ruta o detenido -- asi que
   * metido entre ellos haria que los cinco dejaran de sumar.
   *
   * Y cuenta solo PENDIENTES: una cerrada ya se atendio, y contarla
   * dejaria el numero clavado para siempre. Las historicas tampoco
   * entran, que es lo que hace que un pase retroactivo sobre 94 dias no
   * deje este contador en 102.
   */
  {
    label: "Vehículos con alertas pendientes",
    shortLabel: "Alertas",
    value: props.vehiculosConAlertas,
    dot: "bg-[#b91c1c]",
    valueClass: "text-[#b91c1c]",
    filter: "alertas",
  },
])
</script>

<style scoped>
/*
 * EL MAPA BAJO: LA COLUMNA PASA A FILA.
 *
 * La columna mide 6 x 48 + 5 x 6 = 318 px, y arriba a la izquierda esta
 * el boton del menu del mapa (top 12 + 40 px). Por debajo de 390 px de
 * alto la columna lo tapa, que es lo que se vio en el telefono el
 * 10-11-2026. En fila van a 44 px: seis entran en 284, y el mapa del
 * telefono deja ~290 entre el borde y el zoom. No lleva `overflow`: un
 * desplazamiento recortaria la sombra y el anillo del activo, y las
 * seis entran. Lo mide `mapa_telefono.mjs`.
 *
 * Va con `@container` sobre el envoltorio y no con una media query: lo
 * que decide es el alto del MAPA, y el mismo alto de pantalla da mapas
 * muy distintos segun el panel.
 */
/*
 * SIETE DESDE EL 11-12-2026 («Nunca reportaron»): la columna mide 7 x 48 +
 * 6 x 6 = 372 px, asi que el corte pasa de 390 a 446 de alto (372 + el
 * boton del menu, 52, + 12 abajo + holgura). Y en fila van a 38 px: siete
 * de 44 son 332 y no entran en los ~290 del telefono; de 38 son 278.
 */
@container contadores-mapa (max-height: 446px) {
  .contadores {
    flex-direction: row;
    gap: 2px;
  }

  .contador {
    flex: none;
    width: 38px;
    height: 38px;
  }
}
</style>
