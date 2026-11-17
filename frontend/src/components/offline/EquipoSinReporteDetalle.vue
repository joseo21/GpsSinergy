<template>
  <!--
    EL DETALLE DE UN EQUIPO SIN REPORTE (paquete 7, 11-11-2026).
    Lo que el equipo dijo en su ULTIMO paquete, sin deducir causas: el
    corte de alimentacion lo decide el servidor --0 V en el ultimo dato--
    y lo demas se muestra como llego. Un dato que no vino dice «Sin dato»,
    nunca cero.

    DESDE EL 13-11-2026 CON LA FORMA Y EL ESTILO DE SU VENTANA «Revisar
    equipo» (`UnreportedOperationModal.vue`): centrada, la imagen del
    vehiculo, el titulo de 26 px, los dos badges, los datos en dos
    columnas y «Ultimo dato GPS» debajo. Sin sus solapas de consultas ni
    el contacto de la empresa: no tienen backend todavia.
  -->
  <Teleport to="body">
    <div class="fondo" @click.self="$emit('cerrar')">
      <section
        class="ventana"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sin-reporte-titulo"
        data-prueba="sin-reporte-detalle"
      >
        <header>
          <div class="heading">
            <div class="equipment-heading">
              <span class="equipment-symbol">
                <img v-if="imagen" :src="imagen" :alt="equipo.nombre" />
                <SvgIcon v-else name="vehiculos" />
              </span>
              <div class="equipment-identity">
                <div class="title-line">
                  <h2 id="sin-reporte-titulo">Revisar equipo <span>· {{ equipo.nombre }}</span></h2>
                  <span v-if="tipo" class="type-badge">{{ tipo }}</span>
                  <span class="status-badge" :class="claseDeEstado(equipo.clase)">{{ equipo.etiqueta }}</span>
                </div>
                <p class="identity">
                  {{ equipo.patente || "Sin patente" }}<template v-if="equipo.modelo"> · {{ equipo.modelo }}</template> ·
                  <span class="imei-copy">
                    <span class="tabular-nums">{{ equipo.imei }}</span>
                    <button
                      type="button"
                      :title="copiado ? 'IMEI copiado' : 'Copiar IMEI'"
                      :aria-label="copiado ? 'IMEI copiado' : 'Copiar IMEI'"
                      data-prueba="sin-reporte-detalle-copiar"
                      @click="$emit('copiar', equipo)"
                    >
                      <SvgIcon :name="copiado ? 'check' : 'copy'" />
                      <span class="copy-feedback" role="status">{{ copiado ? "Copiado" : "" }}</span>
                    </button>
                  </span>
                </p>
              </div>
            </div>
          </div>
          <button
            type="button"
            class="close-button"
            title="Cerrar"
            aria-label="Cerrar el detalle"
            data-prueba="sin-reporte-detalle-cerrar"
            @click="$emit('cerrar')"
          >
            <SvgIcon name="close" />
          </button>
        </header>

        <div class="cuerpo">
          <dl class="review-facts">
            <div>
              <dt>Sin reportar</dt>
              <dd>{{ equipo.clase === "nunca-reporto" ? "Nunca reportó" : equipo.tiempoMudo }}</dd>
            </div>
            <div>
              <dt>{{ equipo.clase === "nunca-reporto" ? "Dado de alta" : "Último reporte" }}</dt>
              <dd>{{ formatearFechaHoraCorta(equipo.clase === "nunca-reporto" ? equipo.altaEn : equipo.ultimoReporte) }}</dd>
            </div>
            <div v-if="equipo.clase !== 'nunca-reporto'">
              <dt>Al cortarse</dt>
              <dd>{{ equipo.estadoAlCortarse === "-" ? "Sin dato" : equipo.estadoAlCortarse }}</dd>
            </div>
            <div>
              <dt>Ubicación del último reporte</dt>
              <dd>{{ equipo.direccion || (equipo.tienePosicion ? "Resolviendo dirección…" : "Sin posición conocida") }}</dd>
            </div>
          </dl>

          <div v-if="equipo.clase !== 'nunca-reporto'" class="review-status-grid">
            <section class="gps-diagnosis">
              <h3>Último dato GPS</h3>
              <strong>{{ equipo.etiqueta }}</strong>
              <p>{{ detalleDe(equipo.clase) }}</p>
              <div class="last-evidence">
                <dl class="evidence-values">
                  <div>
                    <dt>Alimentación</dt>
                    <dd :class="equipo.clase === 'corte-alimentacion' ? 'text-red-700' : ''">
                      {{ equipo.alimentacionTexto === "-" ? "Sin dato" : equipo.alimentacionTexto }}
                    </dd>
                  </div>
                  <div>
                    <dt>Batería interna</dt>
                    <dd>{{ equipo.bateria.texto === "-" ? "Sin dato" : equipo.bateria.texto }}</dd>
                    <dd v-if="equipo.bateria.nivel === 'habitual'" class="nota">
                      La de siempre: algo lo apagó, no se quedó sin energía
                    </dd>
                    <dd v-else-if="equipo.bateria.nivel === 'por-debajo'" class="nota text-amber-800">
                      Por debajo de lo habitual
                    </dd>
                  </div>
                  <div>
                    <dt>Señal celular</dt>
                    <dd>{{ conDato(equipo.senal) }}</dd>
                  </div>
                  <div>
                    <dt>Satélites</dt>
                    <dd>{{ conDato(equipo.satelites) }}</dd>
                  </div>
                  <div>
                    <dt>Odómetro</dt>
                    <dd>
                      <template v-if="equipo.odometroKm === null || equipo.odometroKm === undefined">Sin dato</template>
                      <template v-else>
                        {{ Math.round(equipo.odometroKm).toLocaleString("es-CL") }} km
                        <span class="nota">{{ equipo.odometroFuente === "can" ? "del tablero (CAN)" : "del equipo" }}</span>
                      </template>
                    </dd>
                  </div>
                </dl>
                <p class="evidence-caution">Datos de la última lectura disponible, no del estado actual.</p>
              </div>
            </section>
          </div>
        </div>

        <!-- Su pie: «Cerrar» a la izquierda y la accion, en azul, a la derecha. -->
        <footer>
          <button type="button" class="secundario" @click="$emit('cerrar')">Cerrar</button>
          <button
            v-if="equipo.tienePosicion"
            type="button"
            class="primary"
            data-prueba="sin-reporte-detalle-mapa"
            @click="$emit('ver-en-mapa', equipo)"
          >
            Ver la última posición en el mapa
          </button>
          <p v-else class="sin-posicion">Sin posición: no hay dónde mostrarlo en el mapa</p>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import SvgIcon from "../icons/SvgIcon.vue"
import { formatearFechaHoraCorta } from "../../utils/formatoHora.js"
import { GRUPOS_SIN_REPORTE } from "../../composables/offline/useEquiposSinReporte.js"
import { claseDeEstado } from "./estadoSinReporte.js"

defineProps({
  equipo: { type: Object, required: true },
  imagen: { type: String, default: "" },
  tipo: { type: String, default: "" },
  copiado: { type: Boolean, default: false },
})
defineEmits(["cerrar", "copiar", "ver-en-mapa"])

// La explicacion de cada estado es la MISMA que la del filtro.
const detalleDe = (clase) =>
  GRUPOS_SIN_REPORTE.find((g) => g.id === clase)?.detalle || "Lo que el equipo mandó en su último paquete."

const conDato = (v) => (v === null || v === undefined ? "Sin dato" : v)
</script>

<style scoped>
/* Copiado de `UnreportedOperationModal.vue` del diseño: el `dialog` y
   su `::backdrop` pasan a un contenedor fijo y la caja. */
.fondo {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: grid;
  place-items: center;
  background: #15202d99;
}
.ventana {
  display: flex;
  width: min(1020px, calc(100vw - 48px));
  max-width: calc(100vw - 24px);
  height: min(760px, calc(100dvh - 40px));
  max-height: calc(100dvh - 24px);
  flex-direction: column;
  overflow: hidden;
  border: 1px solid #d8e0eb;
  border-radius: 8px;
  background: white;
  color: #10234c;
  box-shadow: 0 12px 28px rgb(15 35 80 / 18%);
}
header {
  display: flex;
  flex-shrink: 0;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  padding: 18px 24px 12px;
}
.heading,
.equipment-identity {
  min-width: 0;
}
.heading {
  flex: 1;
  overflow-wrap: anywhere;
}
.equipment-heading {
  display: flex;
  align-items: center;
  gap: 20px;
}
.equipment-symbol {
  display: inline-flex;
  width: 48px;
  height: 48px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  background: #edf4ff;
  color: #2874db;
}
.equipment-symbol img {
  width: 100%;
  height: 100%;
  border-radius: inherit;
  object-fit: contain;
}
.title-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 14px;
}
h2 {
  margin: 0;
  font-size: 26px;
  font-weight: 700;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
h2 span {
  font-weight: 400;
}
.identity {
  margin: 5px 0 0;
  color: #7185a7;
  font-size: 16px;
  overflow-wrap: anywhere;
}
.type-badge,
.status-badge {
  max-width: 280px;
  border-radius: 6px;
  padding: 7px 12px;
  font-size: 13px;
  font-weight: 700;
}
.type-badge {
  background: #e8f0ff;
}
.close-button {
  display: inline-flex;
  width: 46px;
  min-width: 46px;
  height: 46px;
  align-items: center;
  justify-content: center;
  border: 1px solid #ccd8eb;
  border-radius: 6px;
  background: white;
  color: #18325a;
  cursor: pointer;
}
.cuerpo {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
  padding: 4px 24px 16px;
  font-size: 16px;
}
.review-facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 22px;
}
.review-facts dt,
.cuerpo h3 {
  margin-bottom: 8px;
  color: #65748d;
  font-size: 14px;
  font-weight: 700;
}
.review-facts dd {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.review-status-grid {
  margin-top: 28px;
  border-top: 1px solid #d8e0eb;
  padding-top: 24px;
}
.gps-diagnosis {
  font-size: 16px;
  overflow-wrap: anywhere;
}
.gps-diagnosis > p {
  margin-top: 8px;
  color: #65748d;
}
.last-evidence {
  margin-top: 16px;
  border-top: 1px solid #d8e0eb;
  padding-top: 14px;
}
.evidence-values {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px 20px;
}
.evidence-values dt {
  color: #65748d;
  font-size: 14px;
}
.evidence-values dd {
  margin: 4px 0 0;
  font-weight: 700;
}
.evidence-values dd.nota,
.nota {
  color: #65748d;
  font-size: 13px;
  font-weight: 500;
}
.evidence-caution {
  margin-top: 12px;
  color: #65748d;
  font-size: 14px;
}
footer {
  display: flex;
  flex-shrink: 0;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 0 24px;
  border-top: 1px solid #d8e0eb;
  padding: 12px 0 16px;
}
.secundario,
.primary {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  justify-content: center;
  gap: 10px;
  border: 1px solid #ccd8eb;
  border-radius: 6px;
  background: white;
  padding: 10px 20px;
  color: #18325a;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}
.primary {
  border-color: #2460d2;
  background: #2460d2;
  color: white;
}
.sin-posicion {
  color: #65748d;
  font-size: 15px;
  text-align: center;
}
button:focus-visible {
  outline: 3px solid #3679e4;
  outline-offset: 2px;
}
@media (max-width: 800px) {
  .evidence-values {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 540px) {
  .ventana {
    width: calc(100vw - 24px);
    max-height: calc(100dvh - 24px);
  }
  header {
    gap: 12px;
    padding: 18px 16px;
  }
  .cuerpo {
    padding: 4px 16px 16px;
  }
  footer {
    margin: 0 16px;
  }
  h2 {
    font-size: 21px;
  }
  .equipment-symbol {
    width: 44px;
    height: 44px;
  }
  .equipment-heading {
    gap: 12px;
  }
  .review-facts,
  .evidence-values {
    grid-template-columns: minmax(0, 1fr);
  }
  .type-badge,
  .status-badge {
    padding: 5px 8px;
    font-size: 12px;
  }
  .close-button {
    width: 40px;
    min-width: 40px;
    height: 40px;
  }
}
</style>
