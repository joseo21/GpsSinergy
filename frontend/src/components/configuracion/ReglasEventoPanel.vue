<!--
  ALERTAS Y REGLAS DE EVENTO.

  Lo que habia antes era un modal con 36 campos, 9 operadores y 12 tipos
  de expresion copiados de GpsGate, de los cuales **14 campos no podian
  tener valor nunca** porque no llegan en la posicion. Y nada de eso lo
  evaluaba el servidor.

  Aca no se escribe una condicion: se ELIGE UN DETECTOR. La lista de
  tipos y cual esta listo los decide la API (`reglas_evento.TIPOS`) y
  viene con su MOTIVO -- una condicion deshabilitada sin explicacion se
  lee como que la pantalla esta rota.

  El lenguaje visual es el de la biblioteca de informes, como el resto de
  Configuracion: fondo `#f6f8fb`, cabecera blanca con borde `#d8dee8`,
  chips de 9 px en mayusculas, controles de 32 px con foco naranja.
-->
<template>
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
    <!-- cabecera del panel -->
    <header
      class="flex shrink-0 flex-wrap items-center gap-3 border-b border-[#d8dee8] bg-white px-4 py-3"
    >
      <span
        class="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#eef2ff]"
        aria-hidden="true"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#102372"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      </span>

      <div class="min-w-0 flex-[999_1_240px]">
        <h2 class="m-0 truncate text-[13px] font-black text-[#102372]">
          Alertas y reglas de evento
        </h2>
        <p class="m-0 mt-0.5 text-[11px] font-semibold text-slate-600">
          Una regla convierte un episodio ya detectado en un aviso y en una fila de informe.
          No vuelve a medir nada.
        </p>
      </div>

      <div class="flex shrink-0 items-center gap-2">
        <RouterLink
          v-if="rutaDeLaBandeja"
          :to="rutaDeLaBandeja"
          class="flex h-8 items-center rounded-lg border border-[#d8dee8] bg-white px-3 text-[9px] font-black uppercase tracking-[0.06em] text-[#102372] no-underline transition hover:border-[#FF6600] hover:text-[#FF6600]"
        >
          Ver la bandeja
        </RouterLink>

        <button
          type="button"
          data-prueba="nueva-regla"
          class="h-8 rounded-lg bg-[#FF6600] px-3.5 text-[9px] font-black uppercase tracking-[0.06em] text-white transition hover:bg-[#e65c00]"
          @click="abrirNueva"
        >
          Nueva regla
        </button>
      </div>
    </header>

    <div class="min-h-0 flex-1 overflow-auto bg-[#f6f8fb] p-3">
      <!-- ===================== LA LISTA ===================== -->
      <template v-if="!editando">
        <div
          v-if="avisoCorreo"
          data-prueba="aviso-correo"
          class="mb-2 flex items-start gap-2 rounded-xl border border-[#fed7aa] bg-[#fff7ed] p-3 text-[11px] font-bold text-[#9a3412]"
        >
          <span class="min-w-0 flex-1">{{ avisoCorreo }}</span>
          <button type="button" class="shrink-0 text-[#9a3412]" @click="avisoCorreo = ''">×</button>
        </div>

        <p v-if="cargando" class="m-0 py-6 text-center text-[11px] font-bold text-slate-500">
          Cargando reglas…
        </p>

        <div
          v-else-if="error"
          class="rounded-xl border border-[#fed7aa] bg-[#fff4ec] p-3 text-[11px] font-bold text-[#9a3412]"
        >
          {{ error }}
        </div>

        <!--
          BUSCAR Y FILTRAR (rediseño, 11-11-2026, diseño de Sebastián):
          por nombre o condición, por tipo y por estado. Se filtra en la
          pantalla porque la lista ya viene entera -- son las reglas de UNA
          empresa, decenas y no miles. Limpiar vuelve a mostrar todas.
        -->
        <div
          v-if="!cargando && !error && reglasDeEvento.length"
          data-prueba="filtros-reglas"
          class="mb-2 grid gap-2 rounded-xl border border-[#d8dee8] bg-white p-2 sm:grid-cols-[minmax(0,1fr)_180px_150px_auto]"
        >
          <label class="relative min-w-0">
            <span class="sr-only">Buscar regla</span>
            <SvgIcon
              name="search"
              class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            />
            <input
              v-model="busqueda"
              type="search"
              data-prueba="buscar-regla"
              placeholder="Buscar regla por nombre o condición…"
              class="h-9 w-full rounded-lg border border-[#cfd8e6] bg-white pl-9 pr-3 text-[12px] font-bold text-[#102372] outline-none placeholder:text-slate-400 focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
            />
          </label>
          <div class="grid grid-cols-2 gap-2 sm:contents">
            <select
              v-model="filtroTipo"
              data-prueba="filtro-tipo-regla"
              aria-label="Filtrar por tipo"
              class="h-9 min-w-0 rounded-lg border border-[#cfd8e6] bg-white px-2 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600]"
            >
              <option value="">Todos los tipos</option>
              <option v-for="t in tiposPresentes" :key="t.tipo" :value="t.tipo">{{ t.rotulo }}</option>
            </select>
            <select
              v-model="filtroEstado"
              data-prueba="filtro-estado-regla"
              aria-label="Filtrar por estado"
              class="h-9 min-w-0 rounded-lg border border-[#cfd8e6] bg-white px-2 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600]"
            >
              <option value="">Activas e inactivas</option>
              <option value="activa">Solo activas</option>
              <option value="inactiva">Solo inactivas</option>
            </select>
          </div>
          <button
            type="button"
            class="h-9 rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-black text-[#102372] transition hover:border-[#ff6600] hover:text-[#ff6600] disabled:cursor-not-allowed disabled:opacity-40"
            :disabled="!hayFiltro"
            @click="limpiarFiltros"
          >
            Limpiar
          </button>
        </div>

        <p
          v-if="reglasDeEvento.length && !reglasVisibles.length"
          data-prueba="reglas-sin-coincidencias"
          class="m-0 rounded-xl border border-[#d8dee8] bg-white p-5 text-center text-[12px] font-bold text-slate-600"
        >
          Ninguna de las {{ reglasDeEvento.length }} reglas coincide con el filtro.
        </p>

        <!--
          SIN REGLAS NO SE DIBUJA UNA TABLA VACIA: se dice que no hay y se
          nombra lo que SI se puede detectar hoy. Al 21-10-2026 hay cero
          reglas en produccion, asi que este es el estado que la gente va
          a ver primero.
        -->
        <div
          v-else-if="!reglasDeEvento.length"
          data-prueba="sin-reglas"
          class="rounded-xl border border-[#d8dee8] bg-white p-5 text-center"
        >
          <p class="m-0 text-[12px] font-black text-[#102372]">Todavía no hay ninguna regla</p>
          <p class="m-0 mt-1 text-[11px] font-semibold text-slate-600">
            Una regla avisa cuando un episodio ya detectado cumple lo que le pidas.
            Hoy se puede detectar:
          </p>
          <ul class="m-0 mt-3 flex flex-wrap justify-center gap-1.5 p-0">
            <li v-for="t in tiposListos" :key="t.tipo" class="list-none">
              <span
                class="rounded-md bg-[#dcfce7] px-2 py-1 text-[9px] font-black uppercase tracking-[0.06em] text-[#166534]"
              >
                {{ t.rotulo }}
              </span>
            </li>
          </ul>
          <button
            type="button"
            class="mt-4 h-8 rounded-lg bg-[#FF6600] px-4 text-[9px] font-black uppercase tracking-[0.06em] text-white"
            @click="abrirNueva"
          >
            Crear la primera
          </button>
        </div>

        <article
          v-for="regla in reglasVisibles"
          v-else
          :key="regla.id"
          :data-prueba="`regla-${regla.id}`"
          class="mb-2 rounded-xl border border-[#d8dee8] bg-white p-3"
        >
          <div class="flex flex-wrap items-start gap-2.5">
            <span
              class="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-[#eef2ff] text-[#102372] [&_svg]:h-5 [&_svg]:w-5"
              aria-hidden="true"
            >
              <SvgIcon :name="iconoDeTipo(regla.tipo)" class="h-5 w-5" />
            </span>
            <div class="min-w-0 flex-[999_1_240px]">
              <div class="flex flex-wrap items-center gap-1.5">
                <h3 class="m-0 text-[12px] font-black text-[#102372]">{{ regla.nombre }}</h3>
                <span class="sg-chip" :class="claseDeEstado(regla)">
                  {{ regla.activa ? "Activa" : "Inactiva" }}
                </span>
                <!--
                  EL NIVEL SOLO DONDE LO DECIDE LA REGLA. Donde el tipo
                  mide una gravedad, el nivel de cada alerta sale de ELLA
                  (23-10-2026), así que mostrar acá el valor guardado
                  diría «Crítica» mientras la bandeja muestra tres
                  niveles distintos para la misma regla.
                -->
                <span
                  v-if="!nivelPorGravedad(regla)"
                  class="sg-chip"
                  :class="claseDeNivel(regla.nivel)"
                >
                  {{ rotuloDeNivel(regla.nivel) }}
                </span>
                <span
                  v-else
                  :data-prueba="`nivel-de-gravedad-${regla.id}`"
                  class="sg-chip bg-[#eef2f7] text-slate-600"
                  title="Informativa si el exceso es leve, advertencia si es moderado y crítica si es grave"
                >
                  Nivel según gravedad
                </span>
              </div>

              <p class="m-0 mt-1 text-[11px] font-bold text-[#0f172a]">
                {{ frase(regla) }}
              </p>
              <!--
                EL DETECTOR SOLO VIAJA PARA PLATAFORMA (`tipos_disponibles`):
                el respaldo `regla.tipo` le mostraba al cliente la clave
                tecnica --«senal_umbral»-- que es justo lo que no viaja.
              -->
              <p
                v-if="tipoPorClave.get(regla.tipo)?.detector"
                class="m-0 mt-0.5 text-[10px] font-semibold text-slate-500"
              >
                Detector: {{ tipoPorClave.get(regla.tipo).detector }}
              </p>
            </div>

            <dl class="m-0 grid shrink-0 grid-cols-3 gap-x-5 gap-y-0.5">
              <dt class="sg-lbl">Mínimo</dt>
              <dt class="sg-lbl">Alcance</dt>
              <dt class="sg-lbl">Vigencia</dt>
              <dd class="m-0 text-[12px] font-black text-[#102372]">
                {{ duracion(regla.duracionMinimaS) }}
              </dd>
              <dd class="m-0 text-[12px] font-black text-[#102372]">{{ alcance(regla) }}</dd>
              <dd class="m-0 text-[12px] font-black text-[#102372]">{{ vigencia(regla) }}</dd>
            </dl>
          </div>

          <div
            class="mt-2.5 flex flex-wrap items-center gap-2 border-t border-[#eef2f7] pt-2.5"
          >
            <span class="sg-chip bg-[#eef2ff] text-[#102372]">Registra para informes</span>
            <span v-if="regla.avisaPlataforma" class="sg-chip bg-[#eef2ff] text-[#102372]">
              Avisa en la plataforma
            </span>
            <!--
              EL CORREO, si esta regla lo manda: el modo, la hora y a
              cuantos. Sale de `/api/correo/resumen`, una consulta para
              toda la empresa. Sin correo no se dibuja nada: «nada manda
              por defecto» no necesita un chip que lo repita en cada fila.
            -->
            <span
              v-if="rotuloDeCorreo(correos[String(regla.id)])"
              class="sg-chip bg-[#eef2ff] text-[#102372]"
              :data-prueba="`correo-regla-${regla.id}`"
            >
              {{ rotuloDeCorreo(correos[String(regla.id)]) }}
            </span>

            <span class="flex-1"></span>

            <button
              type="button"
              :data-prueba="`editar-regla-${regla.id}`"
              class="h-7 rounded-lg border border-[#d8dee8] bg-white px-2.5 text-[9px] font-black uppercase tracking-[0.06em] text-[#102372] transition hover:border-[#FF6600] hover:text-[#FF6600]"
              @click="abrirEdicion(regla)"
            >
              Editar
            </button>
            <button
              type="button"
              :disabled="!regla.activa && !tipoListo(regla.tipo)"
              :title="!tipoListo(regla.tipo) ? motivo(regla.tipo) : ''"
              class="h-7 rounded-lg border px-2.5 text-[9px] font-black uppercase tracking-[0.06em] transition disabled:cursor-not-allowed disabled:opacity-40"
              :class="
                regla.activa
                  ? 'border-[#d8dee8] bg-white text-slate-500 hover:border-slate-400'
                  : 'border-[#166534] bg-[#dcfce7] text-[#166534]'
              "
              @click="alternar(regla)"
            >
              {{ regla.activa ? "Desactivar" : "Activar" }}
            </button>
          </div>

          <p
            v-if="!tipoListo(regla.tipo)"
            class="m-0 mt-2.5 rounded-lg border border-[#fed7aa] bg-[#fff4ec] px-2.5 py-2 text-[10px] font-bold text-[#9a3412]"
          >
            {{ motivo(regla.tipo) }}
          </p>
        </article>
      </template>

      <!-- ===================== EL EDITOR ===================== -->
      <ReglaEventoEditor
        v-else
        :regla="editando"
        :tipos="tiposDeRegla"
        :equipos="equiposDeLaFlota"
        :operadores="operadoresDeSenal"
        :presets="presetsDeSenal"
        :gravedades="gravedades"
        :combinada="combinada"
        :empresa-id="empresaDeLasReglas()"
        @cancelar="editando = null"
        @guardado="alGuardar"
      />
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from "vue"
import { RouterLink } from "vue-router"

import ReglaEventoEditor from "./ReglaEventoEditor.vue"
import SvgIcon from "../icons/SvgIcon.vue"
import { useReglasEvento } from "../../composables/reports/useReglasEvento.js"
import { empresaActiva } from "../../services/reports/empresaActiva.js"
import { traerResumenDeCorreo } from "../../services/correo/correoService.js"
import { rotuloDeCorreo } from "../../utils/correo/correoTextos.js"

const props = defineProps({
  /** La flota, para el selector de alcance. La trae la vista. */
  equipos: { type: Array, default: () => [] },
})

const {
  reglasDeEvento,
  tiposDeRegla,
  tiposListos,
  tipoPorClave,
  operadoresDeSenal,
  presetsDeSenal,
  gravedades,
  combinada,
  empresaDeLasReglas,
  cargando,
  error,
  recargar,
  cambiarActiva,
} = useReglasEvento()

const editando = ref(null)
const avisoCorreo = ref("")

/* El dibujo de cada tipo en la lista: los mismos de la bandeja de su diseño. */
const ICONO_DE_TIPO = {
  exceso_velocidad: "alarm-speeding",
  ralenti: "motor",
  sin_reportar: "alarm-no-signal",
  geocerca: "alarm-geofence-exit",
  combustible_carga: "alarm-fuel-variation",
  combustible_caida: "alarm-fuel-variation",
  temperatura_rango: "temperatura",
  puerta_abierta: "lock",
  ignicion: "motor",
  senal_umbral: "variable-activity",
  combinada: "configuration-sliders",
}
const iconoDeTipo = (tipo) => ICONO_DE_TIPO[tipo] || "bell"

const busqueda = ref("")
const filtroTipo = ref("")
const filtroEstado = ref("")
const hayFiltro = computed(() => Boolean(busqueda.value.trim() || filtroTipo.value || filtroEstado.value))
const limpiarFiltros = () => {
  busqueda.value = ""
  filtroTipo.value = ""
  filtroEstado.value = ""
}
/* Solo los tipos que tienen alguna regla: un filtro que ofrece un tipo sin reglas deja la lista vacía. */
const tiposPresentes = computed(() => {
  const presentes = new Set(reglasDeEvento.value.map((r) => r.tipo))
  return [...presentes].map((tipo) => ({ tipo, rotulo: tipoPorClave.value.get(tipo)?.rotulo || tipo }))
    .sort((a, b) => a.rotulo.localeCompare(b.rotulo, "es"))
})
const sinTildes = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
const reglasVisibles = computed(() => {
  const q = sinTildes(busqueda.value.trim())
  return reglasDeEvento.value.filter((regla) => {
    if (filtroTipo.value && regla.tipo !== filtroTipo.value) return false
    if (filtroEstado.value === "activa" && !regla.activa) return false
    if (filtroEstado.value === "inactiva" && regla.activa) return false
    if (!q) return true
    return sinTildes(`${regla.nombre} ${frase(regla)} ${tipoPorClave.value.get(regla.tipo)?.rotulo || ""}`).includes(q)
  })
})

/*
 * QUÉ REGLAS AVISAN POR CORREO, para el chip de cada fila. Una consulta
 * para toda la empresa (`/api/correo/resumen`) y no una por regla.
 */
const correos = ref({})
const cargarCorreos = async () => {
  try {
    correos.value = (await traerResumenDeCorreo(empresaDeLasReglas()))?.reglas || {}
  } catch {
    correos.value = {}
  }
}
onMounted(cargarCorreos)
const equiposDeLaFlota = computed(() => props.equipos)

const rutaDeLaBandeja = computed(() => {
  const e = empresaActiva()
  return e ? `/app/${e}/alertas` : ""
})

const NIVELES = {
  informativa: { rotulo: "Informativa", clase: "bg-[#e0e7ff] text-[#3730a3]" },
  advertencia: { rotulo: "Advertencia", clase: "bg-[#fef3c7] text-[#92400e]" },
  critica: { rotulo: "Crítica", clase: "bg-[#fee2e2] text-[#991b1b]" },
}

/*
 * DONDE EL TIPO MIDE UNA GRAVEDAD, el nivel de la alerta sale de ella y
 * el de la regla no se usa. Lo dice el catálogo (`conGravedad`), que es
 * el motor: una lista escrita acá se separaría el día que ralentí o
 * temperatura midan la suya.
 */
const nivelPorGravedad = (regla) =>
  !!tipoPorClave.value?.get?.(regla.tipo)?.conGravedad

const rotuloDeNivel = (nivel) => NIVELES[nivel]?.rotulo || nivel
const claseDeNivel = (nivel) => NIVELES[nivel]?.clase || "bg-[#f1f5f9] text-slate-500"

const claseDeEstado = (regla) => {
  return regla.activa ? "bg-[#dcfce7] text-[#166534]" : "bg-[#f1f5f9] text-slate-500"
}

const tipoListo = (tipo) => Boolean(tipoPorClave.value.get(tipo)?.listo)
const motivo = (tipo) => tipoPorClave.value.get(tipo)?.motivo || ""

/** La duración en palabras. «0 s» no se escribe: se dice que no hay mínimo. */
const duracion = (segundos) => {
  const s = Number(segundos) || 0

  if (!s) return "Sin mínimo"
  if (s < 60) return `${s} s`
  if (s % 60 === 0 && s < 3600) return `${s / 60} min`
  if (s % 3600 === 0) return `${s / 3600} h`

  return `${Math.round(s / 60)} min`
}

const alcance = (regla) => {
  if (regla.alcance === "flota") return "Toda la flota"

  const n = regla.equipos?.length || 0

  // En palabras y concordando: «1 vehículos» se lee como un descuido.
  return n === 1 ? "1 vehículo" : `${n} vehículos`
}

const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"]

const vigencia = (regla) => {
  const horas = regla.horaDesde && regla.horaHasta ? `${regla.horaDesde}–${regla.horaHasta}` : ""
  const dias = (regla.diasSemana || []).length
    ? regla.diasSemana.map((d) => DIAS[d]).join(" ")
    : ""

  if (!horas && !dias) return "Siempre"

  return [dias, horas].filter(Boolean).join(" · ")
}

/**
 * LA REGLA EN UNA FRASE, armada de sus campos.
 *
 * Si no se puede escribir, la regla está incompleta. Es la misma idea
 * que la nota derivada de la fórmula en Variables: una frase derivada no
 * se puede olvidar ni contradecir a los campos.
 */
/*
 * EL LIMITE ENTRA EN LA FRASE. Dos reglas de exceso de velocidad con el
 * mismo minimo y el mismo alcance se leian IGUAL en la lista aunque una
 * mire 80 km/h y la otra el limite del tipo, que es la diferencia
 * entera entre las dos.
 */
const limiteDe = (regla) => {
  /*
   * LA CONDICIÓN DE UNA REGLA DE SEÑAL LA ESCRIBE EL SERVIDOR
   * (`condicion`), por lo mismo que el mensaje de `huboQueDesactivar`:
   * una frase armada en los dos lados se separa sola, y acá habría que
   * repetir el rótulo de cada operador y dónde va la unidad.
   */
  if (regla.condicion) return ` (${regla.condicion})`
  if (regla.tipo !== "exceso_velocidad") return ""
  if (regla.parametros?.limite !== "propio") return " sobre el límite de su tipo"

  return ` sobre ${regla.parametros.limite_kmh} km/h`
}

const frase = (regla) => {
  const tipo = tipoPorClave.value.get(regla.tipo)
  const que = (tipo?.rotulo || regla.tipo).toLowerCase()
  const cuanto = Number(regla.duracionMinimaS) ? ` de más de ${duracion(regla.duracionMinimaS)}` : ""
  const quien = regla.alcance === "flota" ? "cualquier vehículo" : alcance(regla)
  const cuando = vigencia(regla) === "Siempre" ? "" : `, ${vigencia(regla).toLowerCase()}`

  return `Avisar por ${que}${limiteDe(regla)}${cuanto} en ${quien}${cuando}.`
}

const abrirNueva = () => {
  editando.value = {
    nombre: "",
    tipo: tiposListos.value[0]?.tipo || "exceso_velocidad",
    nivel: "advertencia",
    parametros: {},
    duracionMinimaS: 30,
    silencioS: 0,
    alcance: "flota",
    equipos: [],
    horaDesde: "",
    horaHasta: "",
    diasSemana: [],
    avisaPlataforma: true,
  }
}

const abrirEdicion = (regla) => {
  editando.value = { ...regla, equipos: [...(regla.equipos || [])] }
}

const alGuardar = async (guardada) => {
  editando.value = null
  // Quién quedó fuera del correo, dicho AL GUARDAR: si pasa en silencio,
  // el que configuró la regla cree que le llega.
  avisoCorreo.value = guardada?.avisoCorreo || ""
  await recargar()
  await cargarCorreos()
}

const alternar = async (regla) => {
  try {
    await cambiarActiva(regla.id, !regla.activa)
  } catch (e) {
    error.value = e?.message || "No se pudo cambiar el estado"
  }
}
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

.sg-lbl {
  font-size: 9px;
  font-weight: 900;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #94a3b8;
}
</style>
