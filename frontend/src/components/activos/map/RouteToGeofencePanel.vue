<!--
  El panel de "Como llegar a una geocerca".

  Solo dibuja: la lista ordenada, el resumen y los mensajes llegan armados
  desde `useRouteToGeofence`. Aca no se calcula distancia ni se consulta nada.

  REDISEÑO (30-12-2026, e5493fc2): compacto, se mueve, se minimiza a una barra
  con el destino y la distancia, y se cierra. Arriba el destino elegido con la
  distancia por camino, el tiempo, la entrada y «Centrar ruta»; debajo buscador,
  filtro por grupo y por tipo, orden por distancia o por nombre, la cuenta, y la
  lista con el icono del tipo, el grupo en gris y la distancia en linea recta.
  Pasar el cursor por una fila resalta la geocerca en el mapa. En el telefono es
  una hoja abajo.
-->
<template>
  <div ref="raiz" class="ruta-envoltura pointer-events-none" data-arrastrable :style="arrastre.estilo.value">
    <div class="ruta-caja pointer-events-auto" data-prueba="ruta-panel">
      <header class="ruta-cabecera sm:cursor-move" title="Arrastrar para mover" data-prueba="ruta-mover" @pointerdown="arrastre.alBajar">
        <div class="min-w-0 flex-1">
          <p class="ruta-volanta">Cómo llegar</p>
          <p class="ruta-activo" :title="nombreDelActivo">{{ nombreDelActivo }}</p>
          <p v-if="minimizado && resumen" class="ruta-barra-destino" data-prueba="ruta-barra-destino">
            {{ resumen.geocerca }} · {{ resumen.distancia }}
          </p>
        </div>
        <button type="button" class="ruta-icono" :title="minimizado ? 'Mostrar' : 'Minimizar'" :aria-expanded="!minimizado" data-prueba="ruta-minimizar" @click="minimizado = !minimizado">
          {{ minimizado ? "▢" : "–" }}
        </button>
        <button type="button" class="ruta-icono" title="Cerrar" data-prueba="ruta-cerrar" @click="emit('cerrar')">×</button>
      </header>

      <div v-show="!minimizado" class="ruta-cuerpo" data-prueba="ruta-cuerpo">
        <!-- El error va ARRIBA de la lista y no en lugar de ella: si falla una
             geocerca, el usuario tiene que poder elegir otra sin reabrir el menu. -->
        <p v-if="error" class="ruta-error">{{ error }}</p>

        <section v-if="resumen" class="ruta-destino" data-prueba="ruta-destino">
          <div class="flex items-start justify-between gap-2">
            <p class="ruta-destino-nombre">{{ resumen.geocerca }}</p>
            <button type="button" class="ruta-centrar" data-prueba="ruta-centrar" @click="emit('centrar')">Centrar ruta</button>
          </div>
          <p class="ruta-destino-cifras">
            <strong data-prueba="ruta-distancia">{{ resumen.distancia }}</strong> por camino ·
            <strong data-prueba="ruta-tiempo">{{ resumen.duracion }}</strong> aprox.
          </p>
          <p v-if="resumen.entradaEnCalle" class="ruta-destino-entrada">Entrada por {{ resumen.entradaEnCalle }}</p>
          <ul class="ruta-notas">
            <li v-for="nota in resumen.notas" :key="nota" :class="esAdvertencia(nota) ? 'advertencia' : ''">
              {{ esAdvertencia(nota) ? "⚠ " : "· " }}{{ nota }}
            </li>
          </ul>
        </section>

        <p v-if="calculando" class="ruta-calculando">Calculando la ruta por calles…</p>

        <div v-if="geocercas.length" class="ruta-filtros">
          <input v-model="busqueda" type="search" placeholder="Buscar geocerca…" aria-label="Buscar geocerca" data-prueba="ruta-buscar" />
          <div class="ruta-filtros-fila">
            <select v-if="grupos.length" v-model="grupo" aria-label="Grupo" data-prueba="ruta-grupo">
              <option value="">Todos los grupos</option>
              <option v-for="g in grupos" :key="g" :value="g">{{ g }}</option>
            </select>
            <select v-model="tipo" aria-label="Tipo" data-prueba="ruta-tipo">
              <option value="">Todos los tipos</option>
              <option v-for="t in TIPOS" :key="t.id" :value="t.id">{{ t.rotulo }}</option>
            </select>
          </div>
          <div class="ruta-filtros-fila">
            <span class="ruta-cuenta" data-prueba="ruta-cuenta">{{ cuenta }}</span>
            <div class="ruta-orden" role="group" aria-label="Ordenar">
              <button type="button" :class="{ activo: orden === 'distancia' }" data-prueba="ruta-orden-distancia" @click="orden = 'distancia'">Distancia</button>
              <button type="button" :class="{ activo: orden === 'nombre' }" data-prueba="ruta-orden-nombre" @click="orden = 'nombre'">Nombre</button>
            </div>
          </div>
        </div>

        <div v-if="geocercas.length" class="ruta-lista" @mouseleave="emit('resaltar', null)">
          <p v-if="!visibles.length" class="ruta-vacia">Ninguna geocerca coincide.</p>
          <button
            v-for="fila in visibles"
            :key="fila.id"
            type="button"
            class="ruta-fila"
            :class="{ elegida: esElegida(fila) }"
            :disabled="calculando"
            data-prueba="ruta-fila"
            @mouseenter="emit('resaltar', fila.geocerca)"
            @focus="emit('resaltar', fila.geocerca)"
            @click="emit('elegir', fila.geocerca)"
          >
            <span class="ruta-tipo" :title="rotuloDeTipo(fila.tipo)" :data-tipo="fila.tipo" aria-hidden="true">
              <svg v-if="fila.tipo === 'circle'" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" /></svg>
              <svg v-else-if="fila.tipo === 'route'" viewBox="0 0 24 24"><path d="M4 18c4 0 4-12 8-12s4 12 8 12" /></svg>
              <svg v-else viewBox="0 0 24 24"><path d="M5 7l7-3 7 5-2 9H7z" /></svg>
            </span>
            <span class="min-w-0 flex-1">
              <span class="ruta-fila-nombre">
                {{ fila.nombre }}
                <span v-if="fila.id === geocercas[0]?.id && fila.metros !== null" class="ruta-cercana" data-prueba="ruta-mas-cercana">Más cercana</span>
              </span>
              <span v-if="fila.grupo" class="ruta-fila-grupo">{{ fila.grupo }}</span>
            </span>
            <span v-if="fila.distancia" class="ruta-fila-distancia" title="En línea recta">{{ fila.distancia }}</span>
          </button>
        </div>

        <p v-else-if="!error" class="ruta-vacia">No hay geocercas para mostrar.</p>

        <p v-if="geocercas.length" class="ruta-pie">La distancia de la lista es en línea recta; la de arriba, por camino.</p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from "vue"

import { useArrastrable } from "../../../composables/ui/useArrastrable.js"

const props = defineProps({
  activo: { type: Object, default: null },
  geocercas: { type: Array, default: () => [] },
  geocercaElegida: { type: Object, default: null },
  calculando: { type: Boolean, default: false },
  error: { type: String, default: "" },
  resumen: { type: Object, default: null },
})

const emit = defineEmits(["cerrar", "elegir", "centrar", "resaltar"])

const raiz = ref(null)
const arrastre = useArrastrable({ clave: "como-llegar", elemento: raiz })
const minimizado = ref(false)
const busqueda = ref("")
const grupo = ref("")
const tipo = ref("")
const orden = ref("distancia")

const TIPOS = [
  { id: "polygon", rotulo: "Polígono" },
  { id: "circle", rotulo: "Círculo" },
  { id: "route", rotulo: "Ruta" },
]
const rotuloDeTipo = (t) => TIPOS.find((x) => x.id === t)?.rotulo || "Geocerca"

const sinTildes = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
const grupos = computed(() => [...new Set(props.geocercas.map((f) => f.grupo).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es")))
const visibles = computed(() => {
  const q = sinTildes(busqueda.value).trim()
  const lista = props.geocercas.filter((f) =>
    (!q || sinTildes(`${f.nombre} ${f.grupo || ""}`).includes(q)) &&
    (!grupo.value || f.grupo === grupo.value) &&
    (!tipo.value || f.tipo === tipo.value))
  return orden.value === "nombre" ? [...lista].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")) : lista
})
const cuenta = computed(() => {
  const n = visibles.value.length, total = props.geocercas.length
  const palabra = (k) => (k === 1 ? "geocerca" : "geocercas")
  return n === total ? `${total} ${palabra(total)}` : `${n} de ${total} ${palabra(total)}`
})

const nombreDelActivo = computed(() => {
  const activo = props.activo || {}
  const patente = String(activo.patente || activo.plate || "").trim()
  const nombre = String(activo.vehiculo || activo.nombre || activo.name || "").trim()
  if (nombre && patente && nombre !== patente) return `${nombre} · ${patente}`
  return nombre || patente || "Activo"
})

const esElegida = (fila) => Boolean(props.geocercaElegida) && fila.id === props.geocercaElegida.id

/* La nota de peso y altura se ve distinta: no es una aclaracion, es un riesgo. */
const esAdvertencia = (nota) => /restricciones de peso/i.test(nota)
</script>

<style scoped>
.ruta-envoltura { position: absolute; top: 12px; right: 12px; bottom: 12px; z-index: 560; display: flex; flex-direction: column; width: 300px; }
.ruta-caja { display: flex; min-height: 0; flex-direction: column; overflow: hidden; border: 1px solid rgba(255, 255, 255, 0.7); border-radius: 12px; background: rgba(255, 255, 255, 0.97); box-shadow: 0 12px 32px rgba(16, 35, 114, 0.2); backdrop-filter: blur(8px); }
.ruta-cabecera { display: flex; align-items: flex-start; gap: 6px; padding: 8px 10px; border-bottom: 1px solid #e6ebf3; }
.ruta-volanta { margin: 0; font-size: 9px; font-weight: 900; letter-spacing: 0.12em; text-transform: uppercase; color: #94a3b8; }
.ruta-activo { margin: 2px 0 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 900; color: #102372; }
.ruta-barra-destino { margin: 2px 0 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; font-weight: 800; color: #7c3aed; }
.ruta-icono { width: 26px; height: 26px; flex-shrink: 0; border: 1px solid #d8dee8; border-radius: 6px; background: #fff; font-size: 13px; font-weight: 900; line-height: 1; color: #64748b; }
.ruta-icono:hover { border-color: #ff6600; color: #ff6600; }
.ruta-cuerpo { display: flex; min-height: 0; flex: 1; flex-direction: column; }
.ruta-error { margin: 0; padding: 8px 10px; border-bottom: 1px solid #ffe0c7; background: #fff6ef; font-size: 10px; font-weight: 600; line-height: 1.35; color: #c2410c; }
.ruta-destino { padding: 10px; border-bottom: 1px solid #e6ebf3; background: linear-gradient(180deg, #f5f3ff, #fff); }
.ruta-destino-nombre { margin: 0; font-size: 14px; font-weight: 900; line-height: 1.2; color: #102372; }
.ruta-centrar { flex-shrink: 0; height: 26px; padding: 0 8px; border: 1px solid #c4b5fd; border-radius: 6px; background: #fff; font-size: 10px; font-weight: 800; color: #6d28d9; }
.ruta-centrar:hover { background: #ede9fe; }
.ruta-destino-cifras { margin: 4px 0 0; font-size: 12px; color: #334155; }
.ruta-destino-cifras strong { font-weight: 900; color: #6d28d9; }
.ruta-destino-entrada { margin: 2px 0 0; font-size: 10px; font-weight: 600; color: #64748b; }
.ruta-notas { margin: 4px 0 0; padding: 0; list-style: none; }
.ruta-notas li { font-size: 9px; font-weight: 600; line-height: 1.35; color: #94a3b8; }
.ruta-notas li.advertencia { color: #c2410c; }
.ruta-calculando { margin: 0; padding: 8px 10px; border-bottom: 1px solid #e6ebf3; font-size: 10px; font-weight: 800; color: #ff6600; }
.ruta-filtros { display: grid; gap: 6px; padding: 8px 10px; border-bottom: 1px solid #e6ebf3; }
.ruta-filtros input, .ruta-filtros select { width: 100%; min-width: 0; height: 30px; border: 1px solid #d8dee8; border-radius: 8px; background: #fff; padding: 0 8px; font-size: 11px; font-weight: 600; color: #172033; outline: none; }
.ruta-filtros input:focus, .ruta-filtros select:focus { border-color: #ff6600; }
.ruta-filtros-fila { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.ruta-cuenta { font-size: 10px; font-weight: 800; color: #475569; }
.ruta-orden { display: flex; gap: 2px; padding: 2px; border-radius: 8px; background: #f1f5f9; }
.ruta-orden button { height: 24px; padding: 0 8px; border: 0; border-radius: 6px; background: transparent; font-size: 10px; font-weight: 800; color: #475569; }
.ruta-orden button.activo { background: #fff; color: #102372; box-shadow: 0 1px 2px rgba(15, 23, 42, 0.12); }
.ruta-lista { min-height: 0; flex: 1; overflow-y: auto; padding: 4px 0; }
.ruta-fila { display: flex; width: 100%; align-items: center; gap: 8px; padding: 6px 10px; border: 0; background: transparent; text-align: left; transition: background 0.15s; }
.ruta-fila:hover, .ruta-fila:focus-visible, .ruta-fila.elegida { background: #f5f3ff; }
.ruta-fila:disabled { opacity: 0.6; }
.ruta-tipo { display: flex; width: 24px; height: 24px; flex-shrink: 0; align-items: center; justify-content: center; border-radius: 6px; background: #eef2ff; }
.ruta-tipo svg { width: 14px; height: 14px; fill: none; stroke: #102372; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
.ruta-tipo[data-tipo="route"] { background: #f5f3ff; }
.ruta-tipo[data-tipo="route"] svg { stroke: #7c3aed; }
.ruta-fila-nombre { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; font-weight: 800; color: #172033; }
.ruta-cercana { margin-left: 4px; padding: 1px 4px; border-radius: 4px; background: #ecfdf5; font-size: 8px; font-weight: 900; letter-spacing: 0.06em; text-transform: uppercase; color: #047857; }
.ruta-fila-grupo { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 9px; font-weight: 600; color: #94a3b8; }
.ruta-fila-distancia { flex-shrink: 0; padding: 2px 6px; border-radius: 6px; background: #f1f5f9; font-size: 10px; font-weight: 900; color: #102372; }
.ruta-vacia { margin: 0; padding: 10px; font-size: 10px; font-weight: 600; color: #64748b; }
.ruta-pie { margin: 0; padding: 6px 10px; border-top: 1px solid #e6ebf3; font-size: 9px; font-weight: 600; color: #94a3b8; }

/* En el telefono, una hoja abajo (no tapa el vehiculo de arriba). */
@media (max-width: 639px) {
  .ruta-envoltura { top: auto; left: 8px; right: 8px; bottom: 8px; width: auto; max-height: 58%; transform: none !important; }
  .ruta-caja { background: #fff; }
}
</style>

<style>
/* Con la hoja abierta en el telefono, los botones + y − del mapa (que quedan
   debajo de ella) se esconden: se acerca con los dedos. */
@media (max-width: 639px) {
  body:has([data-prueba="ruta-panel"]) .leaflet-bottom.leaflet-right { display: none; }
}
</style>
