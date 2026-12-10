<!--
  EL CORREO DE UNA REGLA O DE UNA PROGRAMACIÓN: si manda, cómo y a quién.

  Lo usan el editor de reglas y el formulario de programación, y por eso
  es uno: dos copias de «quién puede recibir» se separan solas, y lo que
  se separa es quién recibe datos de vehículos que no puede ver.

  NADA MANDA CORREO POR DEFECTO (decisión del 29-10-2026): arranca en «No
  avisar» y solo cambia si alguien lo elige.

  NO GUARDA SOLO. El que lo usa guarda primero su regla o su programación
  --una nueva no tiene id hasta entonces-- y después llama a `guardar(id)`,
  que devuelve a quiénes dejó fuera el servidor y por qué.

  QUIÉN PUEDE RECIBIR LO DICE EL SERVIDOR. Para una programación, la lista
  se vuelve a pedir cuando cambian los vehículos elegidos: quien ve solo
  una parte queda marcado ANTES de guardar, con su motivo.
-->
<template>
  <div class="flex flex-col gap-2.5" data-prueba="correo">
    <!-- qué tipo de correo -->
    <div v-if="objeto === 'regla'" class="grid grid-cols-3 gap-1 rounded-xl border border-[#d8dee8] bg-[#f8fafc] p-1">
      <button
        v-for="m in MODOS_DE_REGLA"
        :key="m.id || 'no'"
        type="button"
        :data-prueba="`correo-modo-${m.id || 'no'}`"
        class="h-8 rounded-lg px-1 text-[9px] font-black uppercase tracking-[0.04em] transition"
        :class="
          modoVisible === m.id
            ? 'bg-white text-[#102372] shadow-sm ring-1 ring-[#d8dee8]'
            : 'text-slate-500 hover:text-[#102372]'
        "
        @click="elegirModo(m.id)"
      >
        {{ m.rotulo }}
      </button>
    </div>
    <p v-if="objeto === 'regla'" class="m-0 text-[10px] font-semibold text-slate-500">
      {{ notaDelModo }}
    </p>

    <label v-else class="flex cursor-pointer items-start gap-2">
      <input
        v-model="activa"
        type="checkbox"
        data-prueba="correo-activa"
        class="mt-0.5 h-4 w-4 accent-[#FF6600]"
      />
      <span class="text-[11px] font-black text-[#102372]">
        Enviar por correo cuando se genera
        <span class="block text-[10px] font-semibold text-slate-500">
          Con un enlace que pide iniciar sesión. Nadie recibe datos de vehículos que no puede ver.
        </span>
      </span>
    </label>

    <template v-if="activa">
      <label v-if="objeto === 'regla' && modo === 'resumen'" class="flex items-center gap-2">
        <span class="text-[9px] font-black uppercase tracking-[0.1em] text-slate-500">
          Hora del resumen
        </span>
        <CampoHora
          v-model="hora"
          etiqueta="Hora del resumen"
          data-prueba="correo-hora"
          clase-campo="h-8 w-[58px] rounded-lg border border-[#d8dee8] bg-white px-1 text-[11px] font-bold text-[#102372] outline-none focus:border-[#FF6600]"
        />
        <span class="text-[10px] font-semibold text-slate-500">hora de Chile</span>
      </label>

      <label v-if="objeto === 'programacion'" class="flex cursor-pointer items-start gap-2">
        <input v-model="adjuntarPdf" type="checkbox" class="mt-0.5 h-3.5 w-3.5 accent-[#FF6600]" />
        <span class="text-[11px] font-bold text-[#102372]">
          Adjuntar el PDF si pesa hasta 5 MB
          <span class="block text-[10px] font-semibold text-slate-500">
            Más grande, muchos servidores de correo lo rechazan: va solo el enlace, y el correo
            dice cuánto pesa.
          </span>
        </span>
      </label>

      <div>
        <p class="m-0 mb-1 text-[9px] font-black uppercase tracking-[0.1em] text-slate-500">
          A quién
        </p>
        <div class="flex flex-wrap gap-1.5">
          <span
            v-for="d in elegidos"
            :key="d.id"
            :data-prueba="`correo-destinatario-${d.id}`"
            :title="d.motivo || d.email"
            class="inline-flex max-w-full items-center gap-1.5 rounded-full border py-0.5 pl-1 pr-1.5 text-[11px] font-bold"
            :class="claseDeChip(d)"
          >
            <span
              class="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#eef2ff] text-[9px] font-black text-[#102372]"
            >
              {{ iniciales(d.nombre) }}
            </span>
            <span class="min-w-0 truncate">
              {{ d.nombre }}
              <span v-if="estadoDeDestinatario(d.estado).corto" class="font-semibold">
                · {{ estadoDeDestinatario(d.estado).corto }}
              </span>
            </span>
            <button
              type="button"
              class="ml-0.5 shrink-0 rounded-full px-1 text-slate-400 hover:text-[#b32e2e]"
              :aria-label="`Sacar a ${d.nombre}`"
              @click="sacar(d.id)"
            >
              ×
            </button>
          </span>

          <select
            v-if="paraAgregar.length"
            data-prueba="correo-agregar"
            class="h-7 max-w-full rounded-full border border-dashed border-[#d8dee8] bg-white px-2 text-[11px] font-bold text-[#102372] outline-none focus:border-[#FF6600]"
            :value="''"
            @change="agregar($event.target.value); $event.target.value = ''"
          >
            <option value="">+ Agregar…</option>
            <option
              v-for="c in paraAgregar"
              :key="c.id"
              :value="c.id"
              :disabled="!c.elegible"
            >
              {{ c.nombre }}{{ c.elegible ? ` · ${c.email}` : ` — ${c.motivo}` }}
            </option>
          </select>
        </div>

        <p v-if="cargando" class="m-0 mt-1 text-[10px] font-semibold text-slate-400">Cargando usuarios…</p>
        <p v-else-if="!candidatos.length" class="m-0 mt-1 text-[10px] font-semibold text-slate-500">
          Esta empresa no tiene usuarios con correo a quienes mandarle.
        </p>
        <p
          v-for="d in conProblema"
          :key="`p-${d.id}`"
          class="m-0 mt-1 text-[10px] font-semibold"
          :class="d.estado === 'excluido' ? 'text-[#9a3412]' : 'text-slate-500'"
        >
          {{ d.nombre }}: {{ d.motivo }}{{ d.estado === "excluido" ? " — no le va a llegar" : "" }}.
        </p>
      </div>
    </template>

    <!-- En la regla, el pie del editor ya lo dice; en la programacion no hay pie que lo diga. -->
    <p
      v-if="objeto === 'programacion' && motivo"
      data-prueba="correo-motivo"
      class="m-0 text-[10px] font-bold text-[#9a3412]"
    >
      {{ motivo }}
    </p>
    <p v-if="error" class="m-0 text-[10px] font-bold text-[#b32e2e]">{{ error }}</p>
  </div>
</template>

<script setup>
import CampoHora from "../ui/CampoHora.vue"
import { computed, onMounted, ref, watch } from "vue"

import {
  guardarCorreo,
  traerCandidatosDeCorreo,
  traerCorreo,
} from "../../services/correo/correoService.js"
import { idDeEquipo } from "../../utils/ids.js"
import {
  MODOS_DE_REGLA,
  estadoDeDestinatario,
  motivoParaNoGuardarCorreo,
} from "../../utils/correo/correoTextos.js"

const props = defineProps({
  /** "regla" o "programacion". */
  objeto: { type: String, required: true },
  /** El id de la regla o la programación; vacío si todavía no existe. */
  objetoId: { type: [String, Number], default: "" },
  empresaId: { type: [String, Number], default: "" },
  /** Solo programación: los vehículos elegidos AHORA en el formulario. */
  equipos: { type: Array, default: () => [] },
})

const activa = ref(false)
const modo = ref("inmediato")
const hora = ref("08:00")
const adjuntarPdf = ref(true)
const destinatarios = ref([])
const conocidos = ref({})
const candidatos = ref([])
const teniaConfig = ref(false)
const cargando = ref(false)
const error = ref("")

const modoVisible = computed(() => (activa.value ? modo.value : ""))
const notaDelModo = computed(
  () => MODOS_DE_REGLA.find((m) => m.id === modoVisible.value)?.nota || "",
)

const elegirModo = (id) => {
  activa.value = Boolean(id)
  if (id) modo.value = id
}

const numerosDeEquipos = computed(() =>
  props.equipos.map((e) => idDeEquipo(e)).filter(Boolean),
)

const porId = computed(() => {
  const m = { ...conocidos.value }
  for (const c of candidatos.value) m[c.id] = { ...m[c.id], ...c }
  return m
})

/*
 * EL ESTADO DE UN ELEGIDO es el más grave de los dos que hay: el que dijo
 * la configuración guardada (se dio de baja, rebotó) y el que dice la
 * lista de candidatos de AHORA (con los vehículos que el formulario tiene
 * elegidos, puede quedar fuera).
 */
const elegidos = computed(() =>
  destinatarios.value.map((id) => {
    const d = porId.value[id] || { id, nombre: `Usuario ${id}`, estado: "ok" }
    const guardado = conocidos.value[id]
    if (guardado && guardado.estado !== "ok" && guardado.estado !== "excluido") {
      return { ...d, estado: guardado.estado, motivo: guardado.motivo }
    }
    return d
  }),
)

const conProblema = computed(() => elegidos.value.filter((d) => d.estado !== "ok"))

const paraAgregar = computed(() =>
  candidatos.value.filter((c) => !destinatarios.value.includes(c.id)),
)

const agregar = (valor) => {
  const id = Number(valor)
  if (id && !destinatarios.value.includes(id)) destinatarios.value = [...destinatarios.value, id]
}

const sacar = (id) => {
  destinatarios.value = destinatarios.value.filter((x) => x !== id)
}

const iniciales = (nombre = "") =>
  String(nombre)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("") || "?"

const claseDeChip = (d) => {
  const tono = estadoDeDestinatario(d.estado).tono
  if (tono === "error") return "border-[#fecaca] bg-[#fef2f2] text-[#b32e2e]"
  if (tono === "aviso") return "border-[#fed7aa] bg-[#fff7ed] text-[#9a3412]"
  if (tono === "apagado") return "border-dashed border-[#d8dee8] bg-white text-slate-400"

  return "border-[#d8dee8] bg-white text-[#102372]"
}

const cargarCandidatos = async () => {
  try {
    candidatos.value = await traerCandidatosDeCorreo(props.objeto, props.empresaId, {
      id: props.objetoId,
      equipos: props.objeto === "programacion" ? numerosDeEquipos.value : [],
    })
  } catch (e) {
    error.value = e?.message || "No se pudo traer la lista de usuarios"
  }
}

const aplicar = (cfg) => {
  activa.value = Boolean(cfg.activa)
  if (cfg.modo) modo.value = cfg.modo
  if (cfg.hora) hora.value = cfg.hora
  adjuntarPdf.value = cfg.adjuntarPdf !== false
  destinatarios.value = (cfg.destinatarios || []).map((d) => d.id)
  conocidos.value = Object.fromEntries((cfg.destinatarios || []).map((d) => [d.id, d]))
}

onMounted(async () => {
  cargando.value = true
  try {
    if (props.objetoId) {
      const cfg = await traerCorreo(props.objeto, props.objetoId)
      teniaConfig.value = Boolean(cfg.destinatarios?.length || cfg.activa)
      aplicar(cfg)
    }
    await cargarCandidatos()
  } catch (e) {
    error.value = e?.message || "No se pudo leer el correo de esto"
  } finally {
    cargando.value = false
  }
})

let espera = null
watch(numerosDeEquipos, (a, b) => {
  if (props.objeto !== "programacion" || a.join() === b.join()) return
  clearTimeout(espera)
  espera = setTimeout(cargarCandidatos, 300)
})

const motivo = computed(() =>
  motivoParaNoGuardarCorreo({
    objeto: props.objeto,
    activa: activa.value,
    modo: modo.value,
    hora: hora.value,
    destinatarios: destinatarios.value,
  }),
)

/**
 * Guarda el correo de `id`. Devuelve lo que contestó el servidor, con
 * `excluidos`. Si nunca tuvo correo y sigue sin tenerlo, no pide nada.
 */
const guardar = async (id, empresaId = props.empresaId) => {
  if (!id || (!activa.value && !teniaConfig.value)) return { excluidos: [] }
  const r = await guardarCorreo(props.objeto, id, {
    companyId: empresaId ? String(empresaId) : null,
    activa: activa.value,
    modo: props.objeto === "regla" ? modo.value : null,
    hora: props.objeto === "regla" && modo.value === "resumen" ? hora.value : null,
    adjuntarPdf: adjuntarPdf.value,
    destinatarios: destinatarios.value,
  })
  teniaConfig.value = true
  aplicar(r)

  return r
}

defineExpose({ guardar, motivo })
</script>
