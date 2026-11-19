<!--
  LIMITES (rediseño, paquete 5, 11-11-2026, diseño de Sebastian).

  Dos pestañas --velocidad y consumo con el motor detenido-- con la
  LISTA DE TIPOS a la izquierda y el DETALLE del elegido a la derecha:
  el campo con su unidad, que hace ese numero y de donde sale.

  Y GUARDAR ES UN ACTO: antes cada campo se guardaba al salir de el, y si
  fallaba se borraba lo escrito. Ahora se escribe, se revisa y se guarda
  o descarta de una vez, las dos pestañas juntas; salir con cambios
  avisa, y un error deja el borrador. Las reglas puras viven en
  `utils/configuracion/borradorDeLimites.js`.
-->
<template>
  <section class="flex min-h-0 flex-1 flex-col bg-[#f6f8fb]">
    <nav
      class="flex shrink-0 gap-1 overflow-x-auto border-b border-[#d8dee8] bg-white px-3 pt-1"
      aria-label="Qué límite"
    >
      <button
        v-for="p in PESTANAS"
        :key="p.id"
        type="button"
        :data-prueba="`limites-pestana-${p.id}`"
        :aria-pressed="pestana === p.id"
        class="min-h-10 flex-1 border-b-2 px-2 py-2 text-[13px] leading-tight font-black transition sm:flex-none sm:whitespace-nowrap sm:px-3"
        :class="pestana === p.id ? 'border-[#ff6600] text-[#102372]' : 'border-transparent text-slate-500 hover:text-[#102372]'"
        @click="pestana = p.id"
      >
        {{ p.rotulo }}
        <span
          v-if="pendientesDe(p.id)"
          class="ml-1 rounded-full bg-[#fff4ec] px-1.5 text-[10px] text-[#c2410c]"
          :title="`${pendientesDe(p.id)} sin guardar`"
        >{{ pendientesDe(p.id) }}</span>
      </button>
    </nav>

    <div class="min-h-0 flex-1 overflow-auto p-3">
      <p v-if="error" class="mb-3 rounded-xl border border-[#fed7aa] bg-[#fff4ec] p-3 text-[11px] font-bold text-[#9a3412]">
        {{ error }}
      </p>

      <div class="grid gap-3 @3xl/panel:grid-cols-[minmax(260px,360px)_minmax(0,1fr)]">
        <!-- LA LISTA DE TIPOS -->
        <div class="overflow-hidden rounded-xl border border-[#d8dee8] bg-white">
          <div class="grid grid-cols-[minmax(0,1fr)_70px_90px] gap-2 border-b border-[#edf1f5] px-3 py-2 text-[11px] font-bold text-slate-500">
            <span>Tipo de vehículo</span>
            <span class="text-right">Vehículos</span>
            <span class="text-right">{{ pestana === "velocidad" ? "Límite" : "Consumo" }}</span>
          </div>
          <button
            v-for="fila in filas"
            :key="fila.tipo"
            type="button"
            :data-prueba="`limite-tipo-${fila.tipo}`"
            class="grid w-full grid-cols-[minmax(0,1fr)_70px_90px] items-center gap-2 border-b border-[#edf1f5] px-3 py-2.5 text-left transition last:border-b-0"
            :class="fila.tipo === elegido ? 'bg-[#eef3ff] shadow-[inset_3px_0_0_#102372]' : 'hover:bg-[#f8fafc]'"
            @click="elegir(fila.tipo)"
          >
            <span class="min-w-0">
              <span class="block truncate text-[13px] font-black text-[#102372]">{{ fila.nombre }}</span>
              <span class="block text-[10px] font-bold" :class="fila.sinGuardar ? 'text-[#c2410c]' : 'text-slate-400'">
                {{ fila.sinGuardar ? "sin guardar" : fila.propio ? "valor de la empresa" : "valor de la plataforma" }}
              </span>
            </span>
            <span class="text-right text-[12px] font-bold tabular-nums text-slate-500">{{ fila.equipos ?? "—" }}</span>
            <span class="text-right text-[14px] font-black tabular-nums text-[#102372]">
              {{ fila.valor ?? "—" }}
              <span class="text-[10px] font-bold text-slate-400">{{ unidad }}</span>
            </span>
          </button>
          <p v-if="!filas.length" class="m-0 p-4 text-center text-[11px] font-bold text-slate-500">
            {{ cargando ? "Cargando…" : "No hay tipos de vehículo en esta empresa." }}
          </p>
        </div>

        <!-- EL DETALLE DEL ELEGIDO -->
        <div v-if="actual" class="rounded-xl border border-[#d8dee8] bg-white p-4" data-prueba="limite-detalle">
          <h3 class="m-0 text-[18px] font-black text-[#102372]">{{ actual.nombre }}</h3>
          <p v-if="actual.equipos !== undefined" class="m-0 mt-0.5 text-[12px] font-semibold text-slate-500">
            {{ actual.equipos }} {{ actual.equipos === 1 ? "vehículo" : "vehículos" }}
          </p>

          <label class="mt-4 block text-[12px] font-black text-[#102372]" :for="`campo-${actual.tipo}`">
            {{ pestana === "velocidad" ? "Límite de velocidad" : "Consumo con el motor detenido" }}
          </label>
          <div class="mt-1.5 flex flex-wrap items-center gap-2">
            <input
              :id="`campo-${actual.tipo}`"
              data-prueba="limite-campo"
              type="number"
              :min="pestana === 'velocidad' ? 10 : 0.1"
              :max="pestana === 'velocidad' ? 200 : 100"
              :step="pestana === 'velocidad' ? 1 : 0.01"
              :value="valorEnCampo"
              :placeholder="pestana === 'velocidad' ? String(actual.fabrica ?? '') : ''"
              :disabled="!acciones.limitesEditar"
              class="h-10 w-40 rounded-lg border px-3 text-[16px] font-black text-[#102372] outline-none focus:border-[#ff6600] disabled:cursor-not-allowed disabled:bg-[#f1f5f9] disabled:text-slate-500"
              :class="errorDelCampo ? 'border-[#dc2626]' : 'border-[#cfd8e6]'"
              @input="escribir($event.target.value)"
            />
            <span class="text-[12px] font-bold text-slate-500">{{ unidad }}</span>
            <button
              v-if="acciones.limitesEditar && pestana === 'velocidad' && valorEnCampo !== ''"
              type="button"
              data-prueba="limite-a-plataforma"
              class="text-[11px] font-bold text-slate-500 underline hover:text-[#102372]"
              @click="escribir('')"
            >
              usar el de la plataforma ({{ actual.fabrica }} km/h)
            </button>
          </div>
          <p v-if="errorDelCampo" class="m-0 mt-1 text-[11px] font-bold text-[#dc2626]">{{ errorDelCampo }}</p>
          <p v-if="!acciones.limitesEditar" class="m-0 mt-1 text-[11px] font-semibold text-slate-500">
            Para cambiarlo hace falta poder editar la flota.
          </p>

          <!--
            LA VISTA PREVIA NO ES ILUSTRATIVA: son los cortes que el
            informe de excesos usa de verdad (`excesos_velocidad.py`),
            aplicados a este limite.
          -->
          <div v-if="pestana === 'velocidad' && bandas" class="mt-5 border-t border-[#edf1f5] pt-4" data-prueba="limite-bandas">
            <p class="m-0 text-[12px] font-black text-[#102372]">Qué cuenta como exceso con este límite</p>
            <div class="mt-3 grid grid-cols-3 gap-1">
              <span class="h-1.5 rounded-full bg-[#facc15]" />
              <span class="h-1.5 rounded-full bg-[#fb923c]" />
              <span class="h-1.5 rounded-full bg-[#dc2626]" />
            </div>
            <div class="mt-2 grid grid-cols-3 gap-1 text-[11px] font-semibold text-slate-600">
              <span><b class="text-[14px] text-[#102372]">{{ bandas.limite }}</b> km/h<br />leve: lo pasa</span>
              <span><b class="text-[14px] text-[#102372]">{{ bandas.moderado }}</b> km/h<br />moderado</span>
              <span><b class="text-[14px] text-[#102372]">{{ bandas.grave }}</b> km/h<br />grave</span>
            </div>
            <p class="m-0 mt-3 text-[11px] font-semibold leading-relaxed text-slate-500">
              El exceso termina cuando la velocidad baja de {{ bandas.cierra }} km/h. Una regla de
              alerta puede usar su propio límite; este es el que usa el informe cuando no se escribe
              otro al pedirlo.
            </p>
          </div>

          <dl class="mt-5 grid grid-cols-3 gap-2 border-t border-[#edf1f5] pt-4">
            <div>
              <dt class="text-[11px] font-bold text-slate-500">Guardado</dt>
              <dd class="m-0 text-[14px] font-black text-[#102372]">
                {{ actual.guardado ?? actual.valorEfectivo ?? "—" }} {{ unidad }}
              </dd>
            </div>
            <div>
              <dt class="text-[11px] font-bold text-slate-500">Origen</dt>
              <dd class="m-0 text-[14px] font-black text-[#102372]">{{ actual.propio ? "La empresa" : "La plataforma" }}</dd>
            </div>
            <div v-if="pestana === 'velocidad'">
              <dt class="text-[11px] font-bold text-slate-500">Valor de la plataforma</dt>
              <dd class="m-0 text-[14px] font-black text-[#102372]">{{ actual.fabrica ?? "—" }} km/h</dd>
            </div>
          </dl>

          <p v-if="pestana === 'consumo'" class="m-0 mt-4 text-[11px] font-semibold leading-relaxed text-slate-500">
            <template v-if="ultimoPrecio">
              Último precio usado: <strong>${{ ultimoPrecio.precioLitro }}</strong> por litro,
              del {{ String(ultimoPrecio.registradoEn).slice(0, 10) }}. Es el que usan los informes
              programados. Se cambia al pedir un informe, no acá.
            </template>
            <template v-else>
              Todavía no se usó ningún precio por litro. Hasta que se escriba uno al pedir un
              informe, los informes muestran los litros estimados y no el costo.
            </template>
          </p>
        </div>
      </div>

      <!--
        LOS SIN TIPO. El aviso decia el problema y no dejaba arreglarlo:
        hay que saber CUALES son. El tipo de vehiculo es la unica llave
        del unico parametro que el cliente decide, y un vehiculo sin tipo
        cae del informe de excesos en silencio.
      -->
      <div v-if="sinTipo && pestana === 'velocidad'" class="mt-3 rounded-xl border border-[#fecaca] bg-[#fef2f2] p-3 text-[11px] font-semibold text-[#b32e2e]">
        <p class="m-0">
          {{ sinTipo }} {{ sinTipo === 1 ? "vehículo no tiene" : "vehículos no tienen" }} tipo
          asignado. No se les puede aplicar ningún límite, así que quedan fuera del informe
          de excesos.
          <button type="button" class="cursor-pointer font-black underline" @click="mostrandoSinTipo = !mostrandoSinTipo">
            {{ mostrandoSinTipo ? "ocultar" : "ver cuáles son" }}
          </button>
        </p>
        <ul v-if="mostrandoSinTipo" class="m-0 mt-1 space-y-0.5 p-0 pl-4 font-bold text-[#172033]">
          <li v-for="v in sinTipoVehiculos" :key="v.deviceId">
            {{ v.vehiculo }}<template v-if="v.patente"> · {{ v.patente }}</template>
          </li>
        </ul>
        <p v-if="mostrandoSinTipo" class="m-0 mt-1 font-medium text-slate-500">
          El tipo se elige en la ficha del vehículo, en «Tipo de activo».
        </p>
      </div>
    </div>

    <!-- EL PIE: guardar o descartar, las dos pestañas juntas -->
    <footer
      v-if="acciones.limitesEditar"
      class="flex shrink-0 flex-wrap items-center gap-2 border-t border-[#d8dee8] bg-white px-4 py-3"
    >
      <p class="m-0 min-w-0 flex-[999_1_200px] text-[11px] font-bold" :class="mensajeEsError ? 'text-[#b91c1c]' : 'text-slate-500'" data-prueba="limites-mensaje">
        {{ mensajeDelPie }}
      </p>
      <button
        type="button"
        data-prueba="limites-descartar"
        :disabled="!cambios.length || guardando"
        class="h-9 rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-black text-[#102372] transition hover:border-[#ff6600] disabled:cursor-not-allowed disabled:opacity-40"
        @click="descartar"
      >
        Descartar cambios
      </button>
      <button
        type="button"
        data-prueba="limites-guardar"
        :disabled="!cambios.length || hayErrores || guardando"
        class="h-9 rounded-lg bg-[#ff6600] px-4 text-[12px] font-black text-white transition hover:bg-[#e65c00] disabled:cursor-not-allowed disabled:opacity-40"
        @click="guardarTodo"
      >
        {{ guardando ? "Guardando…" : cambios.length ? `Guardar ${cambios.length} ${cambios.length === 1 ? "cambio" : "cambios"}` : "Guardar cambios" }}
      </button>
    </footer>
  </section>
</template>

<script setup>
import { onBeforeUnmount, onMounted } from "vue"
import { onBeforeRouteLeave } from "vue-router"

import { useLimitesDeEmpresa } from "../../../composables/configuracion/useLimitesDeEmpresa.js"

const {
  PESTANAS,
  ruta,
  acciones,
  pestana,
  cargando,
  error,
  tipos,
  sinTipo,
  sinTipoVehiculos,
  mostrandoSinTipo,
  consumos,
  ultimoPrecio,
  borradores,
  elegidoPor,
  guardando,
  mensaje,
  mensajeEsError,
  unidad,
  guardados,
  cambiosDe,
  pendientesDe,
  cambios,
  validar,
  hayErrores,
  filas,
  elegido,
  actual,
  elegir,
  valorEnCampo,
  errorDelCampo,
  bandas,
  escribir,
  mensajeDelPie,
  cargar,
  guardarTodo,
  descartar,
  NOMBRE_DE_TIPO,
} = useLimitesDeEmpresa()

/* SALIR CON CAMBIOS AVISA, igual que el editor de reglas. */
const PREGUNTA_SALIR = "Hay límites sin guardar. ¿Salir y descartarlos?"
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
