<!--
  LECTURAS INICIALES POR PLANILLA (30-12-2026, pedido de José). Solo la cuenta
  de plataforma. Para los vehiculos sin CAN que ya existian: se descarga la
  plantilla con los vehiculos de la empresa que no leen el tablero, se llena
  (odometro en km, horometro opcional, fecha y hora de la lectura) y se sube.
  Antes de guardar se ve que se carga, que reemplaza una lectura anterior y que
  tiene error; guardar escribe solo esas filas, con Auditoria, y no toca los
  vehiculos que no vienen en la planilla.
-->
<template>
  <article class="advanced-setting lecturas-iniciales" data-prueba="lecturas-iniciales" aria-labelledby="lecturas-iniciales-titulo">
    <div class="advanced-setting-info">
      <header class="advanced-setting-header">
        <h2 id="lecturas-iniciales-titulo">Lecturas al instalar (vehículos sin CAN)</h2>
      </header>
      <p class="advanced-description">
        Lo que marcaba el tablero en una fecha. Desde ahí la plataforma suma la distancia GPS y las horas con el motor
        encendido. La plantilla trae los vehículos de esta empresa que no leen el tablero; los que no se llenen no se tocan.
      </p>
    </div>
    <div class="lecturas-acciones">
      <button type="button" class="lecturas-boton" data-prueba="lecturas-plantilla" :disabled="ocupado" @click="descargarPlantilla">
        Descargar plantilla
      </button>
      <label class="lecturas-boton lecturas-boton--principal" :class="{ 'is-disabled': ocupado }">
        Importar planilla
        <input type="file" accept=".xlsx" class="sr-only" data-prueba="lecturas-archivo" :disabled="ocupado" @change="leerArchivo" />
      </label>
    </div>
    <p v-if="error" role="alert" class="advanced-error" data-prueba="lecturas-error">{{ error }}</p>
    <p v-if="mensaje" role="status" class="advanced-factory-hint" data-prueba="lecturas-mensaje">{{ mensaje }}</p>

    <section v-if="revision" class="lecturas-revision" data-prueba="lecturas-revision" aria-label="Vista previa de la importación">
      <p class="lecturas-resumen" data-prueba="lecturas-resumen">
        {{ revision.resumen.carga }} se cargan · {{ revision.resumen.reemplaza }} reemplazan una lectura anterior ·
        {{ revision.resumen.error }} con error
      </p>
      <div class="lecturas-tabla">
        <table>
          <thead>
            <tr><th>Fila</th><th>Vehículo</th><th>Resultado</th><th>Odómetro</th><th>Horómetro</th><th>Lectura</th></tr>
          </thead>
          <tbody>
            <tr v-for="f in revision.filas" :key="f.fila" :data-estado="f.estado" data-prueba="lecturas-fila">
              <td>{{ f.fila }}</td>
              <td>{{ f.vehiculo || "—" }}</td>
              <td>
                <span class="lecturas-chip" :class="`lecturas-chip--${f.estado}`">{{ ROTULO[f.estado] }}</span>
                <span v-if="f.motivo" class="lecturas-motivo">{{ f.motivo }}</span>
              </td>
              <td>{{ f.odometroKm == null ? "—" : `${formatearNumero(f.odometroKm, { decimales: 1 })} km` }}</td>
              <td>{{ f.horometroH == null ? "—" : `${formatearNumero(f.horometroH, { decimales: 1 })} h` }}</td>
              <td>{{ f.desde ? formatearFechaHoraCorta(f.desde) : "—" }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="lecturas-acciones">
        <button type="button" class="lecturas-boton" :disabled="ocupado" @click="descartar">Descartar</button>
        <button
          type="button"
          class="lecturas-boton lecturas-boton--principal"
          data-prueba="lecturas-cargar"
          :disabled="ocupado || !aGuardar"
          @click="importar"
        >
          {{ ocupado ? "Guardando…" : `Cargar ${aGuardar} ${aGuardar === 1 ? "lectura" : "lecturas"}` }}
        </button>
      </div>
    </section>
  </article>
</template>

<script setup>
import { computed, ref } from "vue"

import { asegurarActivosDe } from "../../services/access/apiAccessAdapter.js"
import { pedirAutenticado } from "../../services/auth/apiAuthAdapter.js"
import { descargarArchivo } from "../../utils/descargarArchivo.js"
import { formatearFechaHoraCorta } from "../../utils/formatoHora.js"
import { formatearNumero } from "../../utils/numeros/numeroChileno.js"
import { nombreDeDescarga } from "../../utils/reports/nombreDeDescarga.js"
import { COLUMNAS_DE_LECTURAS, filasDePlanilla } from "../../utils/activos/planillaDeLecturas.js"

const props = defineProps({ companyId: { type: String, required: true } })

const ROTULO = { carga: "Se carga", reemplaza: "Reemplaza", error: "Error" }
const ocupado = ref(false)
const error = ref("")
const mensaje = ref("")
const revision = ref(null)
const filasLeidas = ref([])
const aGuardar = computed(() => (revision.value ? revision.value.resumen.carga + revision.value.resumen.reemplaza : 0))

const cargarExcel = async () => {
  const m = await import("exceljs")
  return m.default || m
}

const descargarPlantilla = async () => {
  error.value = ""; mensaje.value = ""
  ocupado.value = true
  try {
    const activos = (await asegurarActivosDe(props.companyId)) || []
    // Sin CAN: lo que no lee el tablero (o no lo declaro).
    const sinCan = activos.filter((a) => a.tieneCan !== true && a.odometroFuente !== "can")
    const ExcelJS = await cargarExcel()
    const libro = new ExcelJS.Workbook()
    const hoja = libro.addWorksheet("Lecturas")
    hoja.columns = COLUMNAS_DE_LECTURAS.map((c) => ({ header: c.titulo, key: c.clave, width: c.ancho }))
    hoja.getRow(1).font = { bold: true }
    // Fecha y hora como TEXTO: asi Excel no las cambia segun el idioma.
    for (const clave of ["fecha", "hora", "imei"]) hoja.getColumn(clave).numFmt = "@"
    for (const a of sinCan) hoja.addRow({ patente: a.patente || "", nombre: a.vehiculo || a.name || "", imei: a.imei || "" })
    const ayuda = libro.addWorksheet("Instrucciones")
    for (const linea of [
      "Una fila por vehículo. Los que no se llenen no se tocan.",
      "Odómetro en km, como marca el tablero (78.540 o 78540). Horómetro en horas, opcional.",
      "Fecha de la lectura en dd-mm-aaaa. Hora en HH:MM (24 h), opcional: sin hora se toman las 12:00.",
      "El vehículo se busca por IMEI; si no hay IMEI, por patente o por nombre.",
      "Los vehículos que leen el tablero (CAN) no necesitan lectura y se rechazan.",
    ]) ayuda.addRow([linea])
    ayuda.getColumn(1).width = 110
    const bytes = await libro.xlsx.writeBuffer()
    descargarArchivo(bytes, nombreDeDescarga({ informe: "Plantilla lecturas al instalar", extension: "xlsx" }),
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    mensaje.value = `Plantilla con ${sinCan.length} ${sinCan.length === 1 ? "vehículo" : "vehículos"} sin CAN.`
  } catch (e) {
    error.value = `No se pudo armar la plantilla: ${e?.message || e}`
  } finally {
    ocupado.value = false
  }
}

const revisar = async (filas) => {
  return pedirAutenticado("/api/lecturas-iniciales/revisar", {
    method: "POST",
    body: JSON.stringify({ companyId: props.companyId, filas }),
  })
}

const leerArchivo = async (evento) => {
  const archivo = evento.target.files?.[0]
  evento.target.value = ""
  if (!archivo) return
  error.value = ""; mensaje.value = ""; revision.value = null
  ocupado.value = true
  try {
    const ExcelJS = await cargarExcel()
    const libro = new ExcelJS.Workbook()
    await libro.xlsx.load(await archivo.arrayBuffer())
    const hoja = libro.getWorksheet("Lecturas") || libro.worksheets[0]
    const matriz = []
    hoja.eachRow({ includeEmpty: true }, (fila) => {
      matriz.push(Array.from({ length: COLUMNAS_DE_LECTURAS.length + 2 }, (_, i) => fila.getCell(i + 1).value))
    })
    filasLeidas.value = filasDePlanilla(matriz)
    if (!filasLeidas.value.length) {
      error.value = "La planilla no tiene ninguna fila con odómetro o fecha."
      return
    }
    revision.value = await revisar(filasLeidas.value)
  } catch (e) {
    error.value = `No se pudo leer la planilla: ${e?.message || e}`
  } finally {
    ocupado.value = false
  }
}

const descartar = () => {
  revision.value = null
  filasLeidas.value = []
}

const importar = async () => {
  ocupado.value = true
  error.value = ""
  try {
    const r = await pedirAutenticado("/api/lecturas-iniciales/importar", {
      method: "POST",
      body: JSON.stringify({ companyId: props.companyId, filas: filasLeidas.value }),
    })
    mensaje.value = `Se ${r.guardadas === 1 ? "cargó 1 lectura" : `cargaron ${r.guardadas} lecturas`}${r.resumen.error ? `; ${r.resumen.error} con error no se cargaron` : ""}.`
    descartar()
  } catch (e) {
    error.value = `No se guardó: ${e?.message || e}`
  } finally {
    ocupado.value = false
  }
}
</script>

<style scoped>
/* Los mismos tamaños que las otras tarjetas de Avanzado (sus estilos son de esa vista). */
.lecturas-iniciales h2 { margin: 0; font-size: 15px; line-height: 1.3; font-weight: 750; color: #102372; }
.lecturas-iniciales .advanced-description { max-width: 680px; margin: 0 0 6px; font-size: 13px; line-height: 1.45; color: #344465; }
.lecturas-iniciales .advanced-error { grid-column: 1 / -1; margin: 0; font-size: 12px; font-weight: 700; color: #b91c1c; }
.lecturas-iniciales .advanced-factory-hint { grid-column: 1 / -1; margin: 0; font-size: 12px; color: #5f7396; }
.lecturas-acciones { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.lecturas-boton {
  display: inline-flex; align-items: center; justify-content: center; min-height: 36px; padding: 0 14px;
  border: 1px solid #d8dee8; border-radius: 8px; background: #fff; color: #102372; font-size: 12px; font-weight: 800; cursor: pointer;
}
.lecturas-boton:hover { border-color: #ff6600; color: #ff6600; }
.lecturas-boton:disabled, .lecturas-boton.is-disabled { cursor: not-allowed; opacity: 0.5; }
.lecturas-boton--principal { border-color: #102372; background: #102372; color: #fff; }
.lecturas-boton--principal:hover { background: #ff6600; border-color: #ff6600; color: #fff; }
.lecturas-revision { grid-column: 1 / -1; display: grid; gap: 10px; width: 100%; min-width: 0; margin-top: 4px; }
.lecturas-resumen { font-size: 12px; font-weight: 800; color: #172033; }
.lecturas-tabla { max-height: 360px; overflow: auto; border: 1px solid #e3e8f0; border-radius: 8px; }
.lecturas-tabla table { width: 100%; border-collapse: collapse; font-size: 12px; }
.lecturas-tabla th { position: sticky; top: 0; background: #f6f8fb; text-align: left; padding: 6px 8px; font-size: 11px; color: #5f7396; }
.lecturas-tabla td { padding: 6px 8px; border-top: 1px solid #eef1f6; vertical-align: top; color: #172033; }
.lecturas-chip { display: inline-block; padding: 1px 6px; border-radius: 6px; font-size: 10px; font-weight: 900; }
.lecturas-chip--carga { background: #ecfdf5; color: #047857; }
.lecturas-chip--reemplaza { background: #fff7ed; color: #c2410c; }
.lecturas-chip--error { background: #fef2f2; color: #b91c1c; }
.lecturas-motivo { display: block; margin-top: 2px; font-size: 11px; color: #5f7396; }
</style>
