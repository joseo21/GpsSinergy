<!--
  VISTA PREVIA DE CONDUCTORES CON EL DISEÑO DE SEBASTIÁN (17-11-2026).

  Su `MaintenanceDriversTab.vue` copiado tal cual, dentro del mismo marco
  con que lo muestra su `MaintenanceView` (la solapa «Conductores»), y con
  la fuente de datos cambiada a nuestra API
  (`services/maintenance/driverLicenseStore.js`). Solo el administrador de
  plataforma, hasta que el usuario la apruebe y reemplace a la actual.
-->
<template>
  <section class="conductores-previa flex h-full min-h-0 flex-col overflow-hidden bg-[#f5f8fc]">
    <main class="maintenance-drivers-main min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
      <MaintenanceDriversTab
        :key="empresa"
        :company-id="empresa"
        :company-name="nombreDeEmpresa"
      />
    </main>
  </section>
</template>

<script setup>
import { computed } from "vue"
import { useRoute } from "vue-router"

import MaintenanceDriversTab from "../components/maintenance/MaintenanceDriversTab.vue"
import { useAccessControl } from "../composables/auth/useAccessControl.js"

const route = useRoute()
const { accessibleCompanies } = useAccessControl()
const empresa = computed(() => String(route.params.empresaId || ""))
const nombreDeEmpresa = computed(
  () => accessibleCompanies.value.find((c) => String(c.id) === empresa.value)?.name || "",
)
</script>

<style scoped>
/* Lo de su `MaintenanceView` para la solapa de conductores. */
.maintenance-drivers-main {
  padding-bottom: 12px;
  overflow: hidden;
}
@media (max-width: 600px) {
  .maintenance-drivers-main {
    overflow-y: auto;
  }
}
.conductores-previa :deep(button:not(:disabled)),
.conductores-previa :deep(select:not(:disabled)),
.conductores-previa :deep([role="button"]:not([aria-disabled="true"])) {
  cursor: pointer;
}
</style>
