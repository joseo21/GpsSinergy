<template>
  <!--
    «AVISOS DE VENCIMIENTO», copiado de `DriverLicenseNotificationsFields.vue`
    del diseño de Sebastián (commit 8257b44). Alla los canales ya van
    deshabilitados con «Integración pendiente»; aca tambien la ANTICIPACION,
    porque la API no la guarda por conductor: la que rige es la de la
    plataforma, y se muestra (decision del usuario, 13-11-2026). Nada de
    este bloque viaja en el guardado.
  -->
  <section class="license-notification-fields" aria-label="Notificaciones" data-prueba="conductor-avisos">
    <div class="notification-heading">
      <SvgIcon name="bell" />
      <div>
        <h3>Avisos de vencimiento</h3>
        <p>La anticipación determina cuándo la licencia aparece por vencer.</p>
      </div>
      <span class="integration-status">Integración pendiente</span>
    </div>
    <div class="notification-settings">
      <div>
        <h4>Canales de envío (no disponibles)</h4>
        <fieldset disabled class="notification-channels">
          <div class="notification-channel">
            <label class="channel-toggle"><span>Email</span><input type="checkbox" /></label>
          </div>
          <div class="notification-channel">
            <label class="channel-toggle"><span>WhatsApp</span><input type="checkbox" /></label>
          </div>
        </fieldset>
      </div>
      <div class="notification-advance">
        <label>
          Anticipación del aviso
          <div class="driver-notice-days">
            <input type="number" :value="porVencerDias" disabled aria-describedby="anticipacion-nota" />
            <span>días antes</span>
          </div>
        </label>
        <small id="anticipacion-nota" class="nota">Hoy la define la plataforma para todos los conductores.</small>
      </div>
    </div>
    <p class="notification-info">Los canales estarán disponibles cuando se complete la integración.</p>
  </section>
</template>

<script setup>
import SvgIcon from "../icons/SvgIcon.vue"

defineProps({ porVencerDias: { type: Number, default: 30 } })
</script>

<style scoped>
/* Copiado de `DriverLicenseNotificationsFields.vue` del diseño. */
.license-notification-fields { grid-column: 1 / -1; min-width: 0; margin-top: 16px; padding: 16px 20px; border: 1px solid #dce3ee; border-radius: 8px; background: #fcfdff; color: #102372; font-size: 14px; }
.notification-heading { display: flex; align-items: center; gap: 16px; margin-bottom: 18px; }
.notification-heading > :deep(.svg-icon-wrapper) { display: inline-flex; align-items: center; justify-content: center; width: 42px; height: 42px; flex: 0 0 42px; border-radius: 8px; background: #e8eeff; color: #2151df; }
.notification-heading :deep(svg) { width: 22px; height: 22px; }
.notification-heading h3 { margin: 0 0 4px; font-size: 18px; font-weight: inherit; }
.notification-heading p { margin: 0; color: #63748e; }
.notification-settings { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; }
h4 { margin: 0; font-size: 14px; font-weight: inherit; }
.notification-advance { border-left: 1px solid #cfd9e8; padding-left: 32px; }
.notification-info { margin: 18px 0 0; padding: 8px 12px; border-radius: 5px; background: #e8eeff; font-size: 12px; }
.notification-channels { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; border: 0; padding: 0; margin: 0; min-width: 0; }
.integration-status { margin-left: auto; padding: 6px 10px; border-radius: 5px; background: #e8eeff; color: #63748e; font-size: 12px; font-weight: 400; }
.notification-channel { margin-top: 16px; }
.channel-toggle { display: inline-flex; flex-direction: row-reverse; align-items: center; justify-content: flex-end; gap: 8px; font-weight: 600; }
input[type=checkbox] { width: 14px; height: 14px; margin: 0; accent-color: #102372; }
input:disabled { cursor: default; opacity: .6; }
.nota { display: block; margin-top: 6px; color: #63748e; font-size: 12px; }
@media (max-width: 600px) { .notification-channels { grid-template-columns: minmax(0, 1fr); gap: 0; } .integration-status { display: block; margin: 6px 0 0 14px; } .notification-settings { grid-template-columns: minmax(0, 1fr); gap: 18px; } .notification-advance { border-left: 0; padding-left: 0; } .notification-heading { flex-wrap: wrap; } }
</style>
