<!--
  EL MISMO ICONO Y COLOR A VARIOS VEHICULOS (30-12-2026, funcion a864202d).
  Dentro de la tarjeta del interruptor, solo con el interruptor encendido. Se
  elige el icono y el color (con vista previa), los vehiculos (buscando por
  nombre o patente) y se aplica: cada vehiculo se guarda por el endpoint de
  siempre (PATCH /api/assets/{id}), asi cada cambio queda en Auditoria.
-->
<template>
  <section class="iconos-varios" data-prueba="iconos-a-varios" aria-labelledby="iconos-varios-titulo">
    <h3 id="iconos-varios-titulo">Aplicar a varios vehículos</h3>
    <IconoYColorDelActivo
      :asset-type="tipoBase"
      :icono-propio="icono"
      :color-icono="color"
      @update:icono-propio="icono = $event"
      @update:color-icono="color = $event"
    />
    <div class="iconos-varios-lista">
      <div class="iconos-varios-barra">
        <input v-model="busqueda" type="search" placeholder="Buscar por nombre o patente…" data-prueba="iconos-varios-buscar" />
        <button type="button" :disabled="!visibles.length" @click="marcarVisibles">Marcar los {{ visibles.length }}</button>
        <button type="button" :disabled="!elegidos.size" @click="elegidos = new Set()">Ninguno</button>
      </div>
      <ul>
        <li v-for="a in visibles" :key="a.id">
          <label>
            <input type="checkbox" :checked="elegidos.has(a.id)" data-prueba="iconos-varios-vehiculo" @change="alternar(a.id)" />
            <span>{{ a.vehiculo || a.name || a.id }}</span>
            <small v-if="a.patente">{{ a.patente }}</small>
          </label>
        </li>
      </ul>
    </div>
    <div class="iconos-varios-pie">
      <p role="status" :class="{ 'is-error': error }" data-prueba="iconos-varios-estado">{{ error || estado }}</p>
      <button type="button" class="iconos-varios-aplicar" :disabled="!elegidos.size || ocupado" data-prueba="iconos-varios-aplicar" @click="aplicar">
        {{ ocupado ? `Aplicando ${hechos} de ${elegidos.size}…` : `Aplicar a ${elegidos.size} ${elegidos.size === 1 ? "vehículo" : "vehículos"}` }}
      </button>
    </div>
  </section>
</template>

<script setup>
import { computed, ref, watch } from "vue"

import IconoYColorDelActivo from "../activos/fleet/IconoYColorDelActivo.vue"
import { asegurarActivosDe } from "../../services/access/apiAccessAdapter.js"
import { pedirAutenticado } from "../../services/auth/apiAuthAdapter.js"

const props = defineProps({ companyId: { type: String, required: true } })

const activos = ref([])
const busqueda = ref("")
const elegidos = ref(new Set())
const icono = ref("vehicle-truck")
const color = ref("")
const ocupado = ref(false)
const hechos = ref(0)
const estado = ref("")
const error = ref("")
// El selector parte del camion; «Original» deja el color del dibujo.
const tipoBase = "truck"

watch(() => props.companyId, async (empresa) => {
  activos.value = ((await asegurarActivosDe(empresa).catch(() => [])) || []).filter((a) => a.id)
}, { immediate: true })

const sinTildes = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
const visibles = computed(() => {
  const q = sinTildes(busqueda.value).trim()
  return q ? activos.value.filter((a) => sinTildes(`${a.vehiculo || ""} ${a.patente || ""} ${a.name || ""}`).includes(q)) : activos.value
})
const alternar = (id) => {
  const s = new Set(elegidos.value)
  if (s.has(id)) s.delete(id)
  else s.add(id)
  elegidos.value = s
}
const marcarVisibles = () => { elegidos.value = new Set([...elegidos.value, ...visibles.value.map((a) => a.id)]) }

const aplicar = async () => {
  ocupado.value = true
  hechos.value = 0
  error.value = ""
  estado.value = ""
  const fallidos = []
  for (const id of elegidos.value) {
    try {
      await pedirAutenticado(`/api/assets/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ mapIcon: icono.value || "vehicle-truck", colorIcono: color.value || null }),
      })
    } catch (e) {
      fallidos.push(`${id}: ${e?.message || e}`)
    }
    hechos.value += 1
  }
  ocupado.value = false
  const ok = elegidos.value.size - fallidos.length
  estado.value = `Listo: ${ok} ${ok === 1 ? "vehículo" : "vehículos"} con el ícono y color elegidos. Se ve en el mapa al recargar Flota.`
  if (fallidos.length) error.value = `No se pudieron guardar ${fallidos.length}: ${fallidos.slice(0, 3).join(" · ")}`
}
</script>

<style scoped>
.iconos-varios { grid-column: 1 / -1; display: grid; gap: 10px; margin-top: 8px; padding-top: 12px; border-top: 1px solid #e3e8f0; }
.iconos-varios h3 { margin: 0; font-size: 13px; font-weight: 800; color: #102372; }
.iconos-varios-lista { border: 1px solid #e3e8f0; border-radius: 8px; overflow: hidden; }
.iconos-varios-barra { display: flex; flex-wrap: wrap; gap: 6px; padding: 8px; background: #f6f8fb; }
.iconos-varios-barra input { flex: 1 1 180px; min-width: 0; height: 32px; border: 1px solid #d8dee8; border-radius: 6px; padding: 0 8px; font-size: 12px; }
.iconos-varios-barra button { height: 32px; padding: 0 10px; border: 1px solid #d8dee8; border-radius: 6px; background: #fff; font-size: 11px; font-weight: 800; color: #102372; }
.iconos-varios-barra button:disabled { opacity: 0.5; }
.iconos-varios ul { max-height: 220px; overflow-y: auto; margin: 0; padding: 4px 8px; list-style: none; }
.iconos-varios li label { display: flex; align-items: center; gap: 8px; padding: 4px 0; font-size: 12px; color: #172033; }
.iconos-varios li small { color: #5f7396; }
.iconos-varios-pie { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.iconos-varios-pie p { margin: 0; font-size: 12px; color: #047857; }
.iconos-varios-pie p.is-error { color: #b91c1c; }
.iconos-varios-aplicar { height: 36px; padding: 0 14px; border-radius: 8px; border: 0; background: #102372; color: #fff; font-size: 12px; font-weight: 800; }
.iconos-varios-aplicar:disabled { background: #cbd5e1; }
</style>
