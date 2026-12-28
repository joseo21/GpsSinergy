<template>
  <Teleport to="body">
    <div
      v-if="modalType"
      :inert="saving || undefined"
      class="maintenance-action-modal fixed inset-0 z-[3000] flex items-end justify-center bg-slate-950/55 p-2"
      :class="
        ['create-order', 'order-detail'].includes(modalType) ? 'order-modal-overlay sm:p-4' : 'sm:items-center sm:p-4'
      "
      role="dialog"
      aria-modal="true"
      v-cuadro="() => { emit('close') }"
      @keydown.esc="emit('close')"
    >
      <section
        class="flex max-h-[calc(100vh-16px)] w-full flex-col overflow-hidden rounded-t-xl border border-[#dfe5ed] bg-white shadow-[0_26px_90px_rgba(15,23,42,0.35)] sm:max-h-[calc(100vh-32px)] sm:rounded-xl"
        :class="
          isStartConfirmation
            ? 'work-order-transition-shell max-w-[900px]'
            : modalType === 'cancel-order'
            ? 'work-order-cancel-shell max-w-[900px]'
            : modalType === 'delete-maintenance'
            ? 'maintenance-delete-shell max-w-[900px]'
            : modalType === 'maintenance'
            ? ['maintenance-create-shell max-w-[900px]', { 'maintenance-type-picker-shell': maintenanceWizardStep === 1 }]
            : modalType === 'maintenance-type'
              ? 'maintenance-types-modal-shell max-w-[900px]'
              : modalType === 'create-order'
                ? 'work-order-create-shell max-w-[900px]'
                : modalType === 'close-order'
                  ? 'work-order-close-shell max-w-[900px]'
                  : modalType === 'cost'
                    ? 'work-order-cost-shell max-w-[900px]'
                    : modalType === 'order-detail'
                      ? 'order-detail-shell max-w-[900px]'
                      : modalType === 'reprogram-order'
                          ? 'work-order-planning-shell max-w-[900px]'
                          : 'max-w-[900px]'
        "
      >
        <header
          class="shrink-0 border-b px-5 py-4"
          :class="
            modalType === 'maintenance-type'
              ? 'maintenance-types-modal-header'
              : isBlueHeader
                ? `border-[#0b2d63] bg-[#0b2d63] ${
                    modalType === 'maintenance-type' ? 'maintenance-types-modal-header' : ''
                  }`
                : 'border-[#edf1f5]'
          "
        >
          <div class="flex items-start justify-between gap-4">
            <div
              v-if="modalType !== 'order-detail'"
              class="min-w-0 flex-1"
            >
              <p
                v-if="
                  modalType !== 'maintenance-type' &&
                  modalType !== 'close-order' && !isStartConfirmation
                "
                class="text-[10px] font-black uppercase tracking-[0.16em]"
                :class="isBlueHeader ? 'text-blue-200' : 'text-[#41557b]'"
              >
                {{ modalType === "maintenance" ? "Mantenciones" : modalKicker }}
              </p>

              <h2
                class="mt-1 truncate text-[16px] font-black"
                :class="[
                  isBlueHeader ? 'text-white' : 'text-[#102372]',
                  modalType === 'maintenance-type' ? '!mt-0' : '',
                ]"
              >
                {{
                  modalType === "maintenance"
                    ? draft.editMode
                      ? "Editar plan de mantención"
                      : "Nuevo plan de mantención"
                    : modalType === "maintenance-type"
                      ? "Tipos de mantención"
                      : modalType === 'cancel-order' ? draft.deleteMode ? 'Eliminar OT' : 'Anular OT' : isStartConfirmation ? `${draft.transitionLabel} en ${draft.orderId}?` : modalType === 'assign-order' && draft.transitionLabel ? draft.transitionLabel : modalTitle
                }}
              </h2>
              <div v-if="modalType === 'reprogram-order'" class="work-order-planning-identity">
                <strong>{{ draft.orderId }}</strong><span>·</span><strong>{{ draft.plate }}</strong>
                <span class="work-order-planning-job">{{ draft.job }}</span>
              </div>

              <p
                v-if="modalType === 'maintenance-type'"
                class="maintenance-types-description"
              >
                Administra los tipos de mantención que se pueden asignar a los vehículos.
              </p>

              <p
                v-if="
                  modalType === 'close-order' || (!isStartConfirmation && !isBlueHeader && modalType !== 'create-order' && modalType !== 'maintenance-type')
                "
                class="mt-1 text-[12px] font-bold leading-5"
                :class="modalType === 'close-order' ? 'text-blue-100' : 'text-slate-500'"
              >
                {{ modalType === 'cancel-order' ? draft.deleteMode ? 'Retira una orden creada por error, sin trabajo ni costos registrados.' : 'Registra por que no continuara el trabajo. Sus datos se conservaran.' : modalDescription }}
              </p>
            </div>

            <div v-if="modalType === 'order-detail'" class="order-detail-header-main">
              <h2>Orden {{ draft.orderId }}</h2>
              <div class="order-detail-header-summary">
                <div>
                  <span>Activo</span><strong>{{ draft.plate }}</strong>
                </div>
                <div>
                  <span>Tipo de mantencion</span><strong>{{ draft.job }}</strong>
                </div>
                <div>
                  <span>Estado</span>
                  <strong
                    class="order-detail-status-pill"
                    :class="draft.status === 'cancelled' ? 'is-cancelled' : draft.status === 'finished' ? 'is-closed' : 'is-open'"
                  >
                    {{ getOrderStatusLabel(draft.status) }}
                  </strong>
                </div>
                <div>
                  <span>{{
                    draft.status === "cancelled" ? "OT cancelada el" : draft.status === "finished" ? "OT cerrada el" : "Fecha limite de ejecucion"
                  }}</span>
                  <strong>{{
                    formatDetailDate(draft.status === 'cancelled' ? draft.cancelledAt : draft.status === 'finished' ? draft.closedAt : draft.scheduledDate)
                  }}</strong>
                </div>
              </div>
            </div>

            <button
              class="maintenance-modal-close"
              :class="isBlueHeader ? '!border-transparent !bg-transparent !text-white' : ''"
              type="button"
              aria-label="Cerrar modal"
              data-cerrar-cuadro @click="emit('close')"
            >
              <SvgIcon v-if="modalType === 'maintenance-type' || modalType === 'reprogram-order'" name="close" />
              <template v-else>x</template>
            </button>
          </div>
        </header>

        <div
          class="min-h-0 overflow-auto bg-[#f6f8fb]"
          :class="
            modalType === 'maintenance-type'
              ? 'p-0'
              : modalType === 'maintenance'
                ? ['p-0', { 'maintenance-type-picker-body': maintenanceWizardStep === 1 }]
                : modalType === 'create-order' ? 'p-0'
                : 'p-4'
          "
        >
          <div
            v-if="modalActionMessage"
            :role="['reprogram-order', 'close-order'].includes(modalType) ? 'alert' : 'status'"
            class="mb-3 rounded-lg border px-3 py-2 text-[12px] font-black"
            :class="
              ['reprogram-order', 'close-order'].includes(modalType)
                ? 'border-rose-200 bg-rose-50 text-rose-700'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
            "
            data-prueba="mensaje-del-formulario"
          >
            {{
              modalActionMessage ||
              `Mantenciones configuradas para ${selectedVehicle.plate}. Selecciona una para revisar su detalle.`
            }}
          </div>

          <nav v-if="modalType === 'maintenance'" class="maintenance-plan-steps" aria-label="Etapas del plan">
            <span :class="{ active: maintenanceWizardStep === 1 }" :aria-current="maintenanceWizardStep === 1 ? 'step' : undefined">1. Mantencion</span>
            <SvgIcon name="chevron-right" />
            <span :class="{ active: maintenanceWizardStep === 2 }" :aria-current="maintenanceWizardStep === 2 ? 'step' : undefined">2. Configuracion</span>
          </nav>
          <div class="grid gap-3 sm:grid-cols-2" :class="{ 'maintenance-type-picker-grid': modalType === 'maintenance' && maintenanceWizardStep === 1 }">
            <template v-if="modalType === 'maintenance' && maintenanceWizardStep === 1">
              <section class="maintenance-create-picker sm:col-span-2">
                <div class="maintenance-create-main">
                  <h3>Tipo de mantencion</h3>
                  <div class="maintenance-picker-filters">
                  <label class="maintenance-modal-field">
                    <span>Vehiculo</span>
                    <select v-model="draft.vehicleId" data-prueba="plan-vehiculo" @change="emit('sync-maintenance-vehicle-draft')">
                      <option value="" disabled>Selecciona un vehiculo</option>
                      <option v-for="o in vehiculosDelPlan" :key="o.id" :value="o.id" :disabled="o.deshabilitado">{{ o.texto }}</option>
                    </select>
                  </label>
                  <label class="maintenance-type-search">
                    <SvgIcon name="search" />
                    <input v-model="planTypeSearch" type="search" placeholder="Buscar tipo de mantencion..." aria-label="Buscar tipo de mantencion" />
                  </label>
                  </div>
                  <p v-if="!draft.vehicleId" class="maintenance-type-hint" role="status">Selecciona un vehiculo para elegir una mantencion.</p>
                  <p v-else-if="vehiculoNuncaReporto" class="maintenance-type-hint" role="status" data-prueba="aviso-nunca">{{ MOTIVO_NUNCA }}: solo se pueden configurar mantenciones por fecha.</p>
                  <nav class="maintenance-type-tabs" aria-label="Tipos de mantencion">
                    <button type="button" :class="{ active: planTypeTab === 'available' }" :aria-pressed="planTypeTab === 'available'" @click="planTypeTab = 'available'">Disponibles <span>{{ planTypeSelection.available.length }}</span></button>
                    <button type="button" :class="{ active: planTypeTab === 'configured' }" :aria-pressed="planTypeTab === 'configured'" @click="planTypeTab = 'configured'">Configuradas <span>{{ planTypeSelection.configured.length }}</span></button>
                  </nav>
                  <div ref="planTypeRows" class="maintenance-type-rows" tabindex="0" aria-label="Lista de tipos de mantencion">
                  <div v-if="planTypeTab === 'available'" class="maintenance-create-types">
                    <button
                      v-for="type in planTypeSelection.available"
                      :key="type"
                      type="button"
                      :class="{ active: draft.type === type && !isCreateMaintenanceTypeDisabled(type) }"
                      :aria-pressed="draft.type === type && !isCreateMaintenanceTypeDisabled(type)"
                      :aria-disabled="isCreateMaintenanceTypeDisabled(type)"
                      :disabled="isCreateMaintenanceTypeDisabled(type)"
                      @click="selectMaintenanceType(type)"
                    >
                      <span
                        ><strong>{{ type }}</strong
                        ><small v-if="draft.vehicleId && tipoBloqueadoPorNunca(type)">{{ MOTIVO_NUNCA }}</small
                        ><small v-else-if="draft.vehicleId && isCreateMaintenanceTypeDisabled(type)">Ya configurada</small
                        ><small v-else>{{ getMaintenanceTypeCriterionLabel(type) }}</small
                        ></span
                      >
                      <i></i>
                    </button>
                  </div>
                  <p v-if="planTypeTab === 'available' && !planTypeSelection.available.length" class="maintenance-type-hint">{{ planTypeSearch ? 'No hay tipos disponibles para esa busqueda.' : 'Todos los tipos tienen un plan configurado para este vehiculo.' }}</p>
                    <div v-if="planTypeTab === 'configured'" class="maintenance-configured-types">
                      <div v-for="plan in planTypeSelection.configured" :key="plan.id" class="maintenance-configured-type">
                        <span><strong>{{ plan.name || plan.type }}</strong><small>{{ plan.readingSourceLabel }}</small></span>
                        <button v-if="canEditPlans" type="button" @click="emit('open-edit-maintenance-plan', plan)"><SvgIcon name="pencil" />Editar plan</button>
                      </div>
                    </div>
                  <p v-if="planTypeTab === 'configured' && !planTypeSelection.configured.length" class="maintenance-type-hint">{{ planTypeSearch ? 'No hay planes configurados para esa busqueda.' : 'Este vehiculo no tiene planes configurados.' }}</p>
                  </div>
                </div>
              </section>
            </template>

            <template v-else-if="modalType === 'maintenance' && maintenanceWizardStep === 2">
              <section class="maintenance-config-layout sm:col-span-2">
                <div class="maintenance-config-main">
                  <h3>Configuracion</h3>
                  <h4>Define los parametros de la mantencion seleccionada.</h4>
                  <div class="maintenance-config-type">
                    <span><SvgIcon name="maintenance-calendar" /></span>
                    <div>
                      <small>Tipo seleccionado</small><strong>{{ draft.type || draft.originalType || draft.name }}</strong>
                    </div>
                    <button type="button" @click="maintenanceWizardStep = 1">Cambiar tipo</button>
                  </div>
                  <div class="maintenance-config-form">
                    <label
                      ><span>Criterio</span
                      ><select v-model="draft.readingSourceLabel" @change="prefillMaintenanceGpsReading">
                        <option
                          v-for="source in maintenanceReadingSources"
                          :key="source"
                          :value="source"
                          :disabled="vehiculoNuncaReporto && pideLectura(source)"
                        >
                          {{ source }}
                        </option>
                      </select></label
                    >
                    <label v-if="draft.readingSourceLabel !== 'Fecha/Hora'"><span>Fecha de inicio del plan</span><CampoFecha v-model="draft.startDate" :max="maintenanceToday" @change="syncMaintenanceHistoricalReading" /></label>
                    <label v-else><span>Fecha de inicio del plan</span><CampoFecha v-model="draft.lastReading" /></label>
                    <div v-if="draft.readingSourceLabel !== 'Fecha/Hora'" class="maintenance-gps-reading" role="status">
                      <div><span>{{ maintenanceDisplayedReadingTitle }}</span><small class="maintenance-reference-time">{{ maintenanceReferenceTimestamp }}</small></div>
                      <strong>{{ maintenanceDisplayedReading }}</strong>
                    </div>
                    <!--
                      LA PROXIMA MANTENCION, O CADA CUANTO (23-11-2026): se puede
                      escribir el vencimiento o el intervalo, y el otro se calcula
                      desde la lectura (o la fecha) de inicio. Los numeros en
                      formato chileno (`CampoNumero`), y el mensaje dice QUE esta
                      mal. Los dos campos de la fila reservan el lugar del mensaje,
                      asi quedan siempre a la misma altura.
                    -->
                    <div class="maintenance-target-mode" role="group" aria-label="Como definir la proxima mantencion">
                      <button type="button" :class="{ active: modoObjetivo === 'proxima' }" :aria-pressed="modoObjetivo === 'proxima'" data-prueba="modo-proxima" @click="modoObjetivo = 'proxima'">{{ draft.readingSourceLabel === 'Fecha/Hora' ? 'Fecha de la proxima' : 'Proxima a los' }}</button>
                      <button type="button" :class="{ active: modoObjetivo === 'intervalo' }" :aria-pressed="modoObjetivo === 'intervalo'" data-prueba="modo-intervalo" @click="modoObjetivo = 'intervalo'">Cada cierto {{ draft.readingSourceLabel === 'Fecha/Hora' ? 'tiempo' : draft.readingSourceLabel === 'Horometro' ? 'numero de horas' : 'kilometraje' }}</button>
                    </div>
                    <label v-if="modoObjetivo === 'proxima'" class="maintenance-target-field"
                      ><span>{{
                        draft.readingSourceLabel === "Fecha/Hora"
                          ? "Fecha de la proxima mantencion"
                          : draft.readingSourceLabel === "Horometro"
                            ? "Proxima mantencion a las (horas)"
                            : "Proxima mantencion a los (km)"
                      }}<b class="text-rose-600"> *</b></span
                      ><CampoFecha v-if="draft.readingSourceLabel === 'Fecha/Hora'" v-model="maintenanceScheduleValue" :min="draft.lastReading" required :aria-invalid="!isMaintenanceTargetValid" data-prueba="plan-proxima"
                      /><CampoNumero v-else v-model="maintenanceScheduleValue" :decimales="1" required :invalido="!isMaintenanceTargetValid" data-prueba="plan-proxima"
                      /><small class="maintenance-field-message" :class="{ error: !isMaintenanceTargetValid }" data-prueba="plan-mensaje">{{ mensajeDelObjetivo }}</small></label>
                    <label v-else class="maintenance-target-field"
                      ><span>Cada<b class="text-rose-600"> *</b></span
                      ><div class="maintenance-interval-input"
                        ><CampoNumero v-model="intervaloEscrito" :decimales="draft.readingSourceLabel === 'Fecha/Hora' ? 0 : 1" required :invalido="!isMaintenanceTargetValid" data-prueba="plan-intervalo"
                        /><select v-if="draft.readingSourceLabel === 'Fecha/Hora'" v-model="unidadDeTiempo" aria-label="Unidad del intervalo" data-prueba="plan-intervalo-unidad"
                          ><option value="dias">dias</option><option value="meses">meses</option></select
                        ><em v-else>{{ maintenanceValueUnit }}</em></div
                      ><small class="maintenance-field-message" :class="{ error: !isMaintenanceTargetValid }" data-prueba="plan-mensaje">{{ isMaintenanceTargetValid ? proximaCalculada : mensajeDelObjetivo }}</small></label>
                    <label class="maintenance-target-field"
                      ><span>{{
                        draft.readingSourceLabel === "Fecha/Hora"
                          ? "Avisar con (dias)"
                          : draft.readingSourceLabel === "Horometro"
                            ? "Avisar con (horas)"
                            : "Avisar con (km)"
                      }}</span
                      ><CampoNumero v-model="draft.alertValue" :decimales="draft.readingSourceLabel === 'Fecha/Hora' ? 0 : 1" data-prueba="plan-aviso"
                    /><small class="maintenance-field-message" :class="{ advertencia: avisoMayorQueElIntervalo }" data-prueba="plan-aviso-mensaje">{{ avisoMayorQueElIntervalo }}</small></label>
                  </div>
                  <details class="maintenance-config-extra">
                    <summary>Notas <small>(opcional)</small></summary>
                    <label class="maintenance-config-notes"><textarea v-model="draft.notes" maxlength="500" rows="2" placeholder="Informacion adicional de esta mantencion"></textarea><small>{{ String(draft.notes || "").length }} / 500</small></label>
                  </details>
                  <dl class="maintenance-config-preview" aria-label="Resumen del plan" aria-live="polite">
                    <div><dt>Vehiculo</dt><dd>{{ selectedDraftVehicleLabel }}</dd></div>
                    <div><dt>Proximo vencimiento</dt><dd>{{ maintenanceScheduleValue !== '' ? draft.readingSourceLabel === 'Fecha/Hora' ? String(maintenanceScheduleValue).split('-').reverse().join('-') : conUnidad(maintenanceScheduleValue, maintenanceValueUnit, { decimales: 1 }) : 'Sin definir' }}</dd></div>
                    <div v-if="maintenanceThresholdSummary"><dt>Restante</dt><dd>{{ maintenanceThresholdSummary }}</dd></div>
                  </dl>
                </div>
              </section>
            </template>

            <template v-else-if="modalType === 'edit-maintenance'">
              <section class="sm:col-span-2">
                <p class="mb-1.5 text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">
                  Partir de un tipo conocido
                </p>
                <div class="flex flex-wrap gap-1.5">
                  <button
                    v-for="type in maintenanceTypes"
                    :key="type"
                    type="button"
                    class="rounded-md border px-2.5 py-1.5 text-[10px] font-black transition"
                    :class="
                      draft.type === type
                        ? 'border-[#102372] bg-[#eef3ff] text-[#102372]'
                        : 'border-[#cfd8e6] bg-white text-[#102372]'
                    "
                    @click="selectMaintenanceType(type)"
                  >
                    {{ type }}
                  </button>
                </div>
              </section>

              <label class="maintenance-modal-field sm:col-span-2">
                <span>Activo</span>
                <select v-model="draft.vehicleId" @change="emit('sync-maintenance-vehicle-draft')">
                  <option value="" disabled>Elegi un activo</option>
                  <option
                    v-for="maintenanceVehicle in maintenanceItems"
                    :key="maintenanceVehicle.id"
                    :value="maintenanceVehicle.id"
                  >
                    {{ maintenanceVehicle.plate }} - {{ maintenanceVehicle.assetName }}
                  </option>
                </select>
              </label>

              <div
                v-if="false"
                class="sm:col-span-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-black text-amber-700"
              >
                Este vehiculo ya tiene una mantencion de este tipo. Selecciona otro tipo si
                necesitas agregar una mantencion distinta.
              </div>

              <label class="maintenance-modal-field sm:col-span-2">
                <span>Nombre del plan</span>
                <input :value="draft.name" type="text" readonly title="Se completa con el tipo de mantencion seleccionado" />
              </label>

              <label class="maintenance-modal-field">
                <span>Criterio</span>
                <select v-model="draft.readingSourceLabel">
                  <option v-for="source in maintenanceReadingSources" :key="source" :value="source" :disabled="vehiculoNuncaReporto && pideLectura(source)">
                    {{
                      source === "Odometro"
                        ? "Por odómetro"
                        : source === "Horometro"
                          ? "Por horómetro"
                          : source
                    }}
                  </option>
                </select>
              </label>

              <label class="maintenance-modal-field">
                <span>{{
                  draft.readingSourceLabel === "Fecha/Hora"
                    ? "Fecha de la proxima mantencion"
                    : draft.readingSourceLabel === "Horometro"
                      ? "Proxima mantencion a las (horas)"
                      : "Proxima mantencion a los (km)"
                }}</span>
                <CampoFecha v-if="draft.readingSourceLabel === 'Fecha/Hora'" v-model="maintenanceScheduleValue" :min="draft.lastReading" required />
                <CampoNumero v-else v-model="maintenanceScheduleValue" :decimales="1" required :invalido="!isMaintenanceTargetValid" />
                <small class="maintenance-field-message" :class="{ error: !isMaintenanceTargetValid }">{{ mensajeDelObjetivo }}</small>
              </label>

              <label class="maintenance-modal-field">
                <span>{{
                  draft.readingSourceLabel === "Fecha/Hora"
                    ? "Avisar con (dias)"
                    : draft.readingSourceLabel === "Horometro"
                      ? "Avisar con (horas)"
                      : "Avisar con (km)"
                }}</span>
                <CampoNumero v-model="draft.alertValue" :decimales="draft.readingSourceLabel === 'Fecha/Hora' ? 0 : 1" data-prueba="plan-aviso" />
                <small v-if="avisoMayorQueElIntervalo" class="maintenance-field-message advertencia" data-prueba="plan-aviso-mensaje">{{ avisoMayorQueElIntervalo }}</small>
              </label>

              <label v-if="draft.readingSourceLabel === 'Fecha/Hora'" class="maintenance-modal-field">
                <span>{{ maintenanceLastReadingLabel }}</span>
                <input
                  v-model="draft.lastReading"
                  :type="draft.readingSourceLabel === 'Fecha/Hora' ? 'date' : 'number'"
                  min="0"
                />
              </label>

              <section v-if="draft.readingSourceLabel !== 'Fecha/Hora'" class="maintenance-start-reading sm:col-span-2">
                <label><span>Fecha de inicio del plan</span><CampoFecha v-model="draft.startDate" :max="maintenanceToday" @change="syncMaintenanceHistoricalReading" /></label>
                <div role="status"><small>{{ maintenanceReferenceTimestamp }}</small></div>
              </section>
              <div v-if="draft.readingSourceLabel !== 'Fecha/Hora'" class="maintenance-gps-reading sm:col-span-2" role="status">
                <span>{{ maintenanceDisplayedReadingTitle }}</span>
                <strong>{{ maintenanceDisplayedReading }}</strong>
              </div>

              <label class="maintenance-modal-field sm:col-span-2">
                <span>Notas</span>
                <textarea v-model="draft.notes" rows="2" />
              </label>
            </template>

            <template v-else-if="modalType === 'maintenance-type'">
              <section class="maintenance-types-catalog sm:col-span-2" @click="closeTypeMenuOutside">
                <div class="maintenance-types-toolbar">
                  <label class="maintenance-types-search"
                    ><SvgIcon name="search" /><input
                      v-model="maintenanceTypeSearch"
                      type="search"
                      placeholder="Buscar tipo de mantención…"
                  /></label>
                  <label class="maintenance-types-select-filter">
                    <span>Criterio</span>
                    <select
                      v-model="maintenanceTypeCriterionFilter"
                      aria-label="Filtrar por criterio"
                    >
                      <option value="all">Todos</option>
                      <option
                        v-for="criterion in maintenanceTypeCriterionOptions"
                        :key="criterion.value"
                        :value="criterion.value"
                      >
                        {{ criterion.label }}
                      </option>
                    </select>
                  </label>
                  <label class="maintenance-types-select-filter">
                    <span>Origen</span>
                    <select v-model="maintenanceTypeOriginFilter" aria-label="Filtrar por origen">
                      <option value="all">Todos</option>
                      <option value="factory">De fábrica</option>
                      <option value="custom">Personalizado</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    class="maintenance-type-new-button"
                    @click="startNewMaintenanceType"
                  >
                    <SvgIcon name="plus" /> Nuevo tipo
                  </button>
                </div>
                <p class="maintenance-types-count">{{ filteredMaintenanceTypes.length }} tipos de mantención</p>
                <div class="maintenance-types-table">
                  <div class="maintenance-types-table-header">
                    <button type="button" class="maintenance-types-sort" @click="toggleTypeSort">Nombre <SvgIcon name="chevron-down" :class="{ ascending: maintenanceTypeSortDirection === 1 }" /></button><span>Criterio</span><span>Origen</span
                    ><span>Acciones</span>
                  </div>
                  <div
                    v-if="typeCatalogMode === 'new' || typeCatalogMode === 'edit'"
                    class="maintenance-types-new-row"
                  >
                    <input
                      v-model="draft.name"
                      type="text"
                      placeholder="Nombre del tipo"
                      @keydown.enter.prevent="submitCatalogRow"
                    />
                    <select v-model="draft.readingSourceLabel">
                      <option
                        v-for="criterion in maintenanceTypeCriterionOptions"
                        :key="criterion.value"
                        :value="criterion.value"
                      >
                        {{ criterion.label }}
                      </option>
                    </select>
                    <span class="maintenance-type-origin" :class="{ custom: typeCatalogMode === 'new' || maintenanceTypeOrigins[selectedMaintenanceType] === 'custom' }">{{ typeCatalogMode === 'new' || maintenanceTypeOrigins[selectedMaintenanceType] === 'custom' ? 'Personalizado' : 'De fábrica' }}</span>
                    <div class="maintenance-types-new-actions">
                      <SvgIcon name="chevron-right" />
                      <button
                        type="button"
                        class="confirm"
                        title="Guardar"
                        :disabled="isCatalogSaveDisabled"
                        @click="submitCatalogRow"
                      >
                        <SvgIcon name="check" />
                      </button>
                      <button type="button" title="Cancelar" @click="cancelNewMaintenanceType">
                        <SvgIcon name="close" />
                      </button>
                    </div>
                  </div>
                  <div
                    v-for="type in pagedMaintenanceTypes"
                    :key="type"
                    class="maintenance-types-row"
                  >
                    <strong>{{ type }}</strong>
                    <span
                      class="maintenance-type-criterion"
                      :class="getMaintenanceTypeCriterionClass(type)"
                    >
                      <SvgIcon :name="getMaintenanceTypeReadingSource(type) === 'Odometro' ? 'maintenance-odometer' : getMaintenanceTypeReadingSource(type) === 'Horometro' ? 'maintenance-hours' : 'maintenance-time'" />
                      {{ getMaintenanceTypeCriterionLabel(type) }}
                    </span>
                    <span class="maintenance-type-origin" :class="{ custom: maintenanceTypeOrigins[type] === 'custom' }">{{ maintenanceTypeOrigins[type] === 'custom' ? 'Personalizado' : 'De fábrica' }}</span>
                    <div class="maintenance-type-row-actions">
                      <button
                        type="button"
                        class="maintenance-type-menu-trigger"
                        title="Más acciones"
                        aria-label="Más acciones"
                        @click.stop="toggleTypeMenu(type)"
                      >
                        ⋮
                      </button>
                      <div v-if="openTypeMenu === type" ref="typeMenu" class="maintenance-type-menu" :class="{ 'menu-up': typeMenuUp }">
                        <!--
                          UN TIPO DE FABRICA NO SE EDITA NI SE BORRA: es de toda
                          la plataforma. Se ofrece una copia de la empresa, que
                          si (20-11-2026, decision del usuario).
                        -->
                        <template v-if="maintenanceTypeOrigins[type] === 'custom'">
                          <button type="button" @click="startEditMaintenanceType(type)">
                            <SvgIcon name="pencil" /> Editar
                          </button>
                          <button type="button" class="danger" @click="deleteMaintenanceType(type)">
                            <SvgIcon name="trash" /> Eliminar
                          </button>
                        </template>
                        <button
                          v-else
                          type="button"
                          :data-prueba="`copiar-tipo-${type}`"
                          @click="openTypeMenu = ''; emit('copy-maintenance-type', type)"
                        >
                          <SvgIcon name="plus" /> <span class="maintenance-type-copy-text">Crear copia para mi empresa
                          <!-- QUE HACE, en una linea (28-12-2026, maintenance-types-1). -->
                          <small data-prueba="nota-copiar-tipo">Editable en tu empresa; el original no cambia</small></span>
                        </button>
                      </div>
                    </div>
                  </div>
                  <div v-if="!filteredMaintenanceTypes.length" class="maintenance-types-empty">
                    No hay tipos que coincidan con los filtros.
                  </div>
                </div>
                <footer class="maintenance-types-pagination">
                  <span>Mostrando {{ filteredMaintenanceTypes.length ? (maintenanceTypePage - 1) * maintenanceTypePageSize + 1 : 0 }} a {{ Math.min(maintenanceTypePage * maintenanceTypePageSize, filteredMaintenanceTypes.length) }} de {{ filteredMaintenanceTypes.length }} tipos de mantención</span>
                  <nav aria-label="Páginas de tipos de mantención">
                    <button type="button" title="Página anterior" :disabled="maintenanceTypePage === 1" @click="maintenanceTypePage--"><SvgIcon name="chevron-left" /></button>
                    <button v-for="page in maintenanceTypePageCount" :key="page" type="button" :class="{ active: maintenanceTypePage === page }" :aria-current="maintenanceTypePage === page ? 'page' : undefined" @click="maintenanceTypePage = page">{{ page }}</button>
                    <button type="button" title="Página siguiente" :disabled="maintenanceTypePage === maintenanceTypePageCount" @click="maintenanceTypePage++"><SvgIcon name="chevron-right" /></button>
                  </nav>
                  <select v-model.number="maintenanceTypePageSize" aria-label="Tipos por página"><option :value="10">10 por página</option><option :value="20">20 por página</option><option :value="50">50 por página</option></select>
                </footer>
              </section>
              <section
                v-if="false"
                class="sm:col-span-2 grid min-h-[440px] grid-cols-[300px_minmax(0,1fr)] bg-white"
              >
                <aside class="border-r border-[#d8e0eb] bg-[#f7f9fc] p-2.5">
                  <button
                    type="button"
                    class="h-9 w-full rounded-md bg-[#ff6600] text-[10px] font-black uppercase text-white"
                    @click="startNewMaintenanceType"
                  >
                    Tipo nuevo
                  </button>
                  <p class="my-3 text-[9px] font-bold leading-4 text-slate-500">
                    Arrastra para cambiar el orden, o selecciona un tipo para revisar su
                    configuracion.
                  </p>
                  <div class="space-y-1.5">
                    <button
                      v-for="(type, index) in maintenanceTypes"
                      :key="type"
                      type="button"
                      class="flex w-full items-center gap-2 rounded-md border bg-white px-2.5 py-2 text-left transition"
                      :class="
                        selectedMaintenanceType === type
                          ? 'border-[#102372] ring-1 ring-[#102372]/10'
                          : 'border-[#d8e0eb]'
                      "
                      @click="selectTypeFromCatalog(type)"
                    >
                      <span class="text-slate-300">⠿</span>
                      <span class="min-w-0 flex-1"
                        ><strong class="block truncate text-[11px] font-black text-[#102372]">{{
                          type
                        }}</strong
                        ><small class="mt-0.5 block text-[9px] font-bold text-slate-500"
                          >{{ typeIntervalLabel(type, index) }} ·
                          {{ typeVehicleCount(type) }} equipos</small
                        ></span
                      >
                      <span
                        class="rounded bg-slate-100 px-1.5 py-1 text-[8px] font-black uppercase text-slate-600"
                        >De fabrica</span
                      >
                    </button>
                  </div>
                </aside>

                <div class="grid min-h-[440px] place-items-center p-8">
                  <div
                    v-if="typeCatalogMode === 'empty'"
                    class="max-w-[330px] text-center text-[12px] font-bold leading-5 text-[#345284]"
                  >
                    Elegi un tipo para ver o cambiar sus intervalos, o crea uno nuevo para tu
                    empresa.
                  </div>
                  <div v-else class="w-full max-w-[430px] space-y-4">
                    <div>
                      <p class="text-[10px] font-black uppercase tracking-[0.1em] text-slate-400">
                        {{ typeCatalogMode === "new" ? "Nuevo tipo" : "Tipo de mantencion" }}
                      </p>
                      <h3 class="mt-1 text-[18px] font-black text-[#102372]">
                        {{ typeCatalogMode === "new" ? "Crear tipo" : selectedMaintenanceType }}
                      </h3>
                    </div>
                    <label class="maintenance-modal-field"
                      ><span>Nombre del tipo</span
                      ><input
                        v-model="draft.name"
                        type="text"
                        :readonly="typeCatalogMode === 'detail'"
                        placeholder="Ej: Lubricacion, Neumaticos, Bateria"
                        @keydown.enter.prevent="typeCatalogMode === 'new' && emit('submit')"
                    /></label>
                    <div>
                      <p class="maintenance-type-create-label">Criterio de control</p>
                      <div class="maintenance-type-criteria">
                        <button
                          v-for="criterion in maintenanceTypeCriterionOptions"
                          :key="criterion.value"
                          type="button"
                          :disabled="typeCatalogMode === 'detail'"
                          :class="{ active: draft.readingSourceLabel === criterion.value }"
                          @click="draft.readingSourceLabel = criterion.value"
                        >
                          <span>{{ criterion.label }}</span
                          ><small>{{ criterion.description }}</small>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            </template>


            <template v-else-if="modalType === 'delete-maintenance'">
              <section class="maintenance-delete-content sm:col-span-2">
                <div class="maintenance-delete-identity">
                  <span class="maintenance-delete-symbol" aria-hidden="true"><SvgIcon name="trash" /></span>
                  <div><h3>{{ draft.name }}</h3><p>Vehiculo <strong>{{ draft.plate || 'seleccionado' }}</strong></p></div>
                </div>
                <template v-if="draft.linkedOrders?.length">
                  <div class="maintenance-delete-warning" data-prueba="eliminar-plan-aviso"><SvgIcon name="limits-warning" /><p>{{ avisoDeEliminarPlan }}</p></div>
                  <ul class="maintenance-delete-orders">
                    <li v-for="order in draft.linkedOrders" :key="order.id" :data-prueba="`eliminar-plan-ot-${order.destino}`"><strong>{{ order.id }}</strong><span>{{ getOrderStatusLabel(order.status) }} · {{ DESTINO_AL_ELIMINAR[order.destino] }}</span></li>
                  </ul>
                  <p class="maintenance-delete-note">Solo se eliminan las OT programadas sin trabajo ni costos. Las finalizadas y anuladas se conservan en el historial del vehiculo; una OT con trabajo o costos se anula primero.</p>
                </template>
                <div v-else class="maintenance-delete-note"><p>Se quitara el plan de este vehiculo.</p><p>No tiene ordenes de trabajo vinculadas.</p></div>
              </section>
            </template>

            <template v-else-if="modalType === 'renew-maintenance'">
              <section class="sm:col-span-2 rounded-xl border border-violet-200 bg-violet-50 p-4">
                <p class="text-[10px] font-black uppercase tracking-[0.12em] text-violet-700">
                  Confirmar renovacion
                </p>
                <h3 class="mt-2 text-[18px] font-black text-[#102372]">{{ draft.name }}</h3>
                <p class="mt-2 text-[12px] font-bold text-[#102372]">
                  Estas seguro de renovar esta mantencion?
                </p>
                <p class="mt-2 text-[12px] font-bold leading-5 text-slate-600">
                  La OT {{ draft.orderId }} ya esta cerrada y su ejecucion esta registrada. El
                  siguiente vencimiento se calcula desde esa ejecucion con el intervalo actual.
                </p>
                <dl class="mt-3 grid gap-2 text-[11px] sm:grid-cols-2">
                  <div>
                    <dt class="font-bold text-slate-500">Ultima ejecucion</dt>
                    <dd class="font-black text-[#102372]">{{ draft.lastReading }}</dd>
                  </div>
                  <div>
                    <dt class="font-bold text-slate-500">Proximo vencimiento propuesto</dt>
                    <dd class="font-black text-[#102372]">{{ draft.nextLabel }}</dd>
                  </div>
                  <div>
                    <dt class="font-bold text-slate-500">Intervalo actual</dt>
                    <dd class="font-black text-[#102372]">{{ draft.intervalLabel }}</dd>
                  </div>
                </dl>
              </section>
            </template>

            <template v-else-if="modalType === 'create-order'">
              <section class="order-wizard-layout sm:col-span-2">
                <div class="order-wizard-main">
                    <dl v-if="orderCreationContext" class="order-wizard-context">
                      <div><dt>Vehiculo</dt><dd>{{ draftVehicleLabel }}</dd></div>
                      <div><dt>Mantencion</dt><dd>{{ draftPlanLabel }}</dd></div>
                    </dl>
                    <div class="order-wizard-fields">
                      <template v-if="!orderCreationContext">
                        <label><span>Vehiculo *</span><select v-model="draft.vehicleId" required data-prueba="ot-vehiculo" @change="emit('sync-order-vehicle-draft')">
                          <option value="" disabled>Selecciona un vehiculo</option>
                          <option v-for="o in vehiculosDeLaOrden" :key="o.id" :value="o.id" :disabled="o.deshabilitado">{{ o.texto }}</option>
                        </select></label>
                        <label><span>Mantencion *</span><select v-model="draft.maintenancePlanId" required @change="emit('sync-order-maintenance-plan-draft')">
                          <option value="" disabled>{{ modalVehicleMaintenancePlans.length ? 'Selecciona un plan' : 'Sin planes configurados' }}</option>
                          <option v-for="plan in modalVehicleMaintenancePlans" :key="plan.id" :value="plan.id" :disabled="!['due', 'overdue'].includes(plan.status) || (vehiculoNuncaReporto && pideLectura(plan.readingSourceLabel))">{{ plan.name }}{{ vehiculoNuncaReporto && pideLectura(plan.readingSourceLabel) ? ` - ${MOTIVO_NUNCA}` : plan.status === 'current' ? ' - Al dia' : '' }}</option>
                        </select></label>
                      </template>
                      <label><span>Titulo del trabajo *</span><input v-model="draft.job" type="text" required /></label>
                      <fieldset class="work-order-priority">
                        <legend>Prioridad *</legend>
                        <div><button v-for="priority in orderPriorityOptions" :key="priority" type="button" :class="{ active: draft.priority === priority }" :aria-pressed="draft.priority === priority" @click="draft.priority = priority">{{ priority }}</button></div>
                      </fieldset>
                    </div>
                  <div class="order-wizard-groups">
                    <fieldset class="order-wizard-group">
                    <legend>Fechas</legend>
                    <div class="order-wizard-fields">
                    <label><span>Fecha planificada *</span><CampoFecha v-model="draft.plannedStartDate" required /></label>
                    <label><span>Fecha limite (opcional)</span><CampoFecha v-model="draft.scheduledDate" :min="draft.plannedStartDate || undefined" /></label>
                    </div>
                    </fieldset>
                    <fieldset class="order-wizard-group">
                    <legend>Responsables</legend>
                    <div class="order-wizard-fields">
                    <label><span>Responsable *</span><input v-model="draft.owner" type="text" required /></label>
                    <label><span>Taller / proveedor *</span><input v-model="draft.workshop" type="text" required /></label>
                    </div>
                    </fieldset>
                  </div>
                    <details class="order-extras-section">
                      <summary>Presupuesto estimado (opcional) <strong>{{ formattedCreateOrderTotal }}</strong></summary>
                      <div class="order-wizard-fields order-budget-fields">
                        <label><span>Mano de obra ($)</span><input v-model="draft.estimatedLabor" type="text" inputmode="numeric" :aria-invalid="Boolean(erroresDeCosto.estimatedLabor)" :data-costo-invalido="erroresDeCosto.estimatedLabor ? '' : undefined" /><em v-if="erroresDeCosto.estimatedLabor" class="close-field-message" role="alert">{{ erroresDeCosto.estimatedLabor }}</em></label>
                        <label><span>Repuestos ($)</span><input v-model="draft.estimatedParts" type="text" inputmode="numeric" :aria-invalid="Boolean(erroresDeCosto.estimatedParts)" :data-costo-invalido="erroresDeCosto.estimatedParts ? '' : undefined" /><em v-if="erroresDeCosto.estimatedParts" class="close-field-message" role="alert">{{ erroresDeCosto.estimatedParts }}</em></label>
                        <label><span>Otros costos ($)</span><input v-model="draft.estimatedOther" type="text" inputmode="numeric" :aria-invalid="Boolean(erroresDeCosto.estimatedOther)" :data-costo-invalido="erroresDeCosto.estimatedOther ? '' : undefined" /><em v-if="erroresDeCosto.estimatedOther" class="close-field-message" role="alert">{{ erroresDeCosto.estimatedOther }}</em></label>
                      </div>
                    </details>
                    <details class="order-extras-section">
                      <summary>Descripcion y observaciones (opcional)</summary>
                      <div class="order-wizard-fields">
                        <label><span>Descripcion</span><textarea v-model="draft.description" maxlength="500" rows="3"></textarea></label>
                        <label><span>Observaciones</span><textarea v-model="draft.observations" maxlength="500" rows="3"></textarea></label>
                      </div>
                    </details>
                  <p v-if="orderWizardError" class="order-wizard-error" role="status">{{ orderWizardError }}</p>
                </div>
              </section>
            </template>

            <template v-else-if="modalType === 'edit-order'">
              <label class="maintenance-modal-field sm:col-span-2">
                <span>Activo</span>
                <select v-model="draft.vehicleId" @change="emit('sync-order-vehicle-draft')">
                  <option value="" disabled>Elegi un activo</option>
                  <option
                    v-for="maintenanceVehicle in maintenanceItems"
                    :key="maintenanceVehicle.id"
                    :value="maintenanceVehicle.id"
                  >
                    {{ maintenanceVehicle.plate }} - {{ maintenanceVehicle.assetName }}
                  </option>
                </select>
              </label>

              <label class="maintenance-modal-field sm:col-span-2">
                <span>Titulo</span>
                <input v-model="draft.job" type="text" />
              </label>

              <label class="maintenance-modal-field sm:col-span-2">
                <span>Descripcion</span>
                <textarea v-model="draft.description" rows="2"></textarea>
              </label>

              <label class="maintenance-modal-field">
                <span>Prioridad</span>
                <select v-model="draft.priority">
                  <option
                    v-for="priority in orderPriorityOptions"
                    :key="priority"
                    :value="priority"
                  >
                    {{ priority }}
                  </option>
                </select>
              </label>

              <label class="maintenance-modal-field">
                <span>Fecha límite de ejecución</span>
                <CampoFecha v-model="draft.scheduledDate" />
              </label>

              <label class="maintenance-modal-field">
                <span>Asignada a</span>
                <input v-model="draft.owner" type="text" />
              </label>

              <label class="maintenance-modal-field">
                <span>Taller</span>
                <input v-model="draft.workshop" type="text" />
              </label>

              <p class="sm:col-span-2 text-[9px] font-medium text-slate-500">
                El odometro y el horometro de apertura los toma el sistema de la telemetria al crear
                la orden.
              </p>
            </template>

            <template v-else-if="modalType === 'reprogram-order'">
              <section class="work-order-planning-form sm:col-span-2">
                <fieldset>
                  <legend><SvgIcon name="maintenance-calendar" />Fechas</legend>
                  <label><span>Inicio planificado</span><CampoFecha v-model="draft.plannedStartDate" :max="draft.scheduledDate || undefined" /></label>
                  <label><span>Fecha limite de ejecucion</span><CampoFecha v-model="draft.scheduledDate" :min="draft.plannedStartDate || undefined" required /></label>
                  <label><span>Hora limite</span><CampoHora v-model="draft.scheduledTime" opcional etiqueta="Hora limite" /></label>
                </fieldset>
                <fieldset>
                  <legend><SvgIcon name="user" />Asignacion</legend>
                  <label><span>Responsable</span><input v-model="draft.owner" type="text" required /></label>
                  <label><span>Taller / proveedor</span><input v-model="draft.workshop" type="text" required /></label>
                  <label><span>Prioridad</span><select v-model="draft.priority"><option v-for="priority in orderPriorityOptions" :key="priority" :value="priority">{{ priority }}</option></select></label>
                </fieldset>
              </section>
            </template>

            <template v-else-if="isStartConfirmation">
              <section class="work-order-transition-summary sm:col-span-2">
                <strong>{{ draft.plate || selectedVehicle?.plate }} · {{ draft.job }}</strong>
                <dl>
                  <div><dt>Responsable</dt><dd>{{ draft.owner || 'Sin asignar' }}</dd></div>
                  <div><dt>Taller / proveedor</dt><dd>{{ draft.workshop || 'Sin asignar' }}</dd></div>
                </dl>
              </section>
            </template>
            <template v-else-if="modalType === 'assign-order'">
              <label class="maintenance-modal-field">
                <span>Responsable</span>
                <input v-model="draft.owner" type="text" />
              </label>
              <label class="maintenance-modal-field">
                <span>Taller / proveedor</span>
                <input v-model="draft.workshop" type="text" />
              </label>
              <label class="maintenance-modal-field">
                <span>Prioridad</span>
                <select v-model="draft.priority">
                  <option
                    v-for="priority in orderPriorityOptions"
                    :key="priority"
                    :value="priority"
                  >
                    {{ priority }}
                  </option>
                </select>
              </label>
              <label class="maintenance-modal-field">
                <span>Estado</span>
                <input v-if="draft.transitionLabel" :value="getOrderStatusLabel(draft.status)" type="text" readonly />
                <select v-else v-model="draft.status">
                  <option value="scheduled">Programada</option>
                  <option value="in-progress">En proceso</option>
                  <option value="waiting">En espera</option>
                </select>
              </label>
              <label
                v-if="draft.status === 'waiting'"
                class="maintenance-modal-field sm:col-span-2"
              >
                <span>Motivo de espera</span>
                <textarea
                  v-model="draft.waitingReason"
                  rows="3"
                  placeholder="Indica por que la orden no puede continuar"
                  required
                ></textarea>
              </label>
            </template>

            <template v-else-if="modalType === 'cancel-order'">
              <section class="cancel-order-context sm:col-span-2">
                <strong>{{ draft.orderId }} <span>{{ draft.plate }}</span></strong>
                <p>{{ draft.job }}</p>
              </section>
              <label class="maintenance-modal-field sm:col-span-2">
                <span>{{ draft.deleteMode ? 'Motivo de eliminacion *' : 'Motivo de anulacion *' }}</span>
                <textarea v-model="draft.cancelReason" rows="3" maxlength="500" required placeholder="Indica el motivo..."></textarea>
              </label>
              <p class="cancel-order-note sm:col-span-2">La OT y sus costos dejaran de aparecer en las listas. Se conservara una constancia interna.</p>
            </template>

            <template v-else-if="modalType === 'close-order'">
              <section class="work-order-close-form sm:col-span-2">
                <aside class="work-order-close-summary">
                  <h3>Resumen de la mantencion</h3>
                  <dl>
                    <div>
                      <dt>Trabajo</dt>
                      <dd>{{ draft.job }}</dd>
                    </div>
                    <div>
                      <dt>Activo</dt>
                      <dd>{{ draft.plate }}</dd>
                      <small>{{ draft.assetName }}</small>
                    </div>
                    <div>
                      <dt>Responsable</dt>
                      <dd>{{ draft.closedBy }}</dd>
                    </div>
                    <div>
                      <dt>Lectura final</dt>
                      <dd>{{ draft.closingReading }}</dd>
                    </div>
                    <div>
                      <dt>Costo total</dt>
                      <dd>$ {{ draft.totalCost || "0" }}</dd>
                    </div>
                    <div>
                      <dt>Factura</dt>
                      <dd>{{ draft.invoice || "Sin factura" }}</dd>
                    </div>
                  </dl>
                </aside>
                <div class="work-order-close-fields">
                  <label class="full" :class="{ 'close-field-error': erroresVisibles.workPerformed }" data-campo-cierre="workPerformed"
                    ><span>Trabajo realizado <b>*</b></span
                    ><textarea
                      v-model="draft.workPerformed"
                      maxlength="500"
                      rows="3"
                      required
                      :aria-invalid="Boolean(erroresVisibles.workPerformed)"
                    ></textarea
                    ><small>{{ String(draft.workPerformed || "").length }}/500</small
                    ><em v-if="erroresVisibles.workPerformed" class="close-field-message" role="alert">{{ erroresVisibles.workPerformed }}</em></label
                  >
                  <label :class="{ 'close-field-error': erroresVisibles.closedBy }" data-campo-cierre="closedBy"
                    ><span>Responsable del cierre <b>*</b></span
                    ><input v-model="draft.closedBy" type="text" required :aria-invalid="Boolean(erroresVisibles.closedBy)"
                    /><em v-if="erroresVisibles.closedBy" class="close-field-message" role="alert">{{ erroresVisibles.closedBy }}</em></label>
                  <!-- LA LECTURA LA PONE EL SISTEMA (14-12-2026): solo lectura, con su fuente. -->
                  <label :class="{ 'close-field-error': erroresVisibles.closingReading }" data-campo-cierre="closingReading"
                    ><span>Lectura final ({{ unidadDeCierre }})</span
                    ><output class="close-field-readonly" data-prueba="cierre-lectura" :aria-busy="Boolean(draft.lecturaDeCierre?.cargando)">{{ textoDeLecturaDeCierre }}</output
                    ><em v-if="erroresVisibles.closingReading" class="close-field-message" role="alert">{{ erroresVisibles.closingReading }}</em
                    ><small v-else class="close-field-hint">{{ notaDeLecturaDeCierre }}</small></label>
                  <p v-if="draft.costosRegistrados" class="full close-field-hint" data-prueba="cierre-costos-registrados">
                    Esta OT ya tiene {{ formatearPesos(draft.costosRegistrados) }} en costos registrados. Escribe aqui solo los costos que
                    falten: lo que indiques se suma a esos.
                  </p>
                  <label
                    ><span>Mano de obra</span>
                    <div class="close-money">
                      <b>$</b
                      ><input v-model="draft.laborCost" type="text" inputmode="numeric" :aria-invalid="Boolean(erroresDeCosto.laborCost)" :data-costo-invalido="erroresDeCosto.laborCost ? '' : undefined" /></div
                  ><em v-if="erroresDeCosto.laborCost" class="close-field-message" role="alert">{{ erroresDeCosto.laborCost }}</em></label>
                  <label><span>Factura</span><input v-model="draft.invoice" type="text" /></label>
                  <label
                    ><span>Costo de repuestos</span>
                    <div class="close-money">
                      <b>$</b
                      ><input v-model="draft.partsCost" type="text" inputmode="numeric" :aria-invalid="Boolean(erroresDeCosto.partsCost)" :data-costo-invalido="erroresDeCosto.partsCost ? '' : undefined" /></div
                  ><em v-if="erroresDeCosto.partsCost" class="close-field-message" role="alert">{{ erroresDeCosto.partsCost }}</em></label>
                  <label
                    ><span>Otros costos</span>
                    <div class="close-money">
                      <b>$</b
                      ><input v-model="draft.otherCost" type="text" inputmode="numeric" :aria-invalid="Boolean(erroresDeCosto.otherCost)" :data-costo-invalido="erroresDeCosto.otherCost ? '' : undefined" /></div
                  ><em v-if="erroresDeCosto.otherCost" class="close-field-message" role="alert">{{ erroresDeCosto.otherCost }}</em></label>
                  <label class="full"
                    ><span>Repuestos utilizados</span><input v-model="draft.parts" type="text"
                  /></label>
                  <section v-if="closingPlanPreview" class="full close-plan-cycle" aria-label="Proximo ciclo del plan">
                    <div class="close-plan-cycle-summary"><strong>Proxima mantencion</strong><span>{{ closingPlanPreview.name }}</span></div>
                    <fieldset class="close-plan-timing">
                      <legend class="sr-only">Cuando definir el proximo vencimiento</legend>
                      <label class="close-plan-cycle-option"><input v-model="draft.updatePlanCycle" type="radio" name="close-plan-timing" :value="true" /><span>Definir ahora</span></label>
                      <label class="close-plan-cycle-option"><input v-model="draft.updatePlanCycle" type="radio" name="close-plan-timing" :value="false" /><span>Definir despues</span></label>
                    </fieldset>
                    <label v-if="draft.updatePlanCycle" class="close-plan-next-value" :class="{ 'close-field-error': erroresVisibles.nextDueValue }" data-campo-cierre="nextDueValue">
                      <span>{{ closingPlanPreview.source === 'Fecha/Hora' ? 'Fecha del proximo vencimiento' : closingPlanPreview.source === 'Horometro' ? 'Proximo vencimiento (horas)' : 'Proximo vencimiento (km)' }} *</span>
                      <CampoFecha v-if="closingPlanPreview.source === 'Fecha/Hora'" v-model="draft.nextDueValue" :min="closingPlanPreview.min" required />
                      <CampoNumero v-else v-model="draft.nextDueValue" :decimales="1" required :invalido="Boolean(erroresVisibles.nextDueValue)" data-prueba="cierre-proximo" />
                      <em v-if="erroresVisibles.nextDueValue" class="close-field-message" role="alert">{{ erroresVisibles.nextDueValue }}</em>
                    </label>
                    <p v-if="!draft.updatePlanCycle" class="close-plan-cycle-note">La OT se cerrara y el proximo vencimiento quedara pendiente: despues se confirma con «Renovar plan» en la flota, y el ciclo nuevo parte desde la lectura de cierre.</p>
                  </section>
                  <label class="full"
                    ><span>Observaciones</span
                    ><textarea v-model="draft.observations" maxlength="500" rows="3"></textarea
                    ><small>{{ String(draft.observations || "").length }}/500</small></label
                  >
                  <section class="maintenance-evidence full">
                    <div>
                      <strong>Evidencias y documentos</strong
                      ><small
                        >Fotografias, facturas o comprobantes. Maximo 3 archivos de 750 KB.</small
                      >
                    </div>
                    <label class="maintenance-evidence-picker"
                      ><input
                        type="file"
                        accept="image/*,.pdf,.doc,.docx,.xls,.xlsx"
                        multiple
                        @change="addEvidenceFiles"
                        :disabled="isUploadingEvidence"
                      />Adjuntar archivos</label
                    >
                    <p v-if="evidenceError" class="maintenance-evidence-error">
                      {{ evidenceError }}
                    </p>
                    <ul v-if="draft.evidence?.length" class="maintenance-evidence-list">
                      <li v-for="(file, index) in draft.evidence" :key="`${file.name}-${index}`">
                        <span
                          ><strong>{{ file.name }}</strong
                          ><small>{{ formatFileSize(file.size) }}</small></span
                        ><button type="button" @click="removeEvidenceFile(index)">Quitar</button>
                      </li>
                    </ul>
                  </section>
                  <section class="automatic-data-summary close-summary full">
                    <header>
                      <SvgIcon name="check" />
                      <div>
                        <h3>Generado automaticamente</h3>
                        <small>Se registrara al confirmar el cierre.</small>
                      </div>
                    </header>
                    <dl>
                      <div>
                        <dt>Estado final</dt>
                        <dd>Cerrada</dd>
                      </div>
                      <div>
                        <dt>Cerrada por</dt>
                        <dd>{{ draft.closedBy || "Falta indicarlo" }}</dd>
                      </div>
                      <div>
                        <dt>Lectura registrada</dt>
                        <dd>{{ draft.closingReading !== '' && draft.closingReading != null ? conUnidad(draft.closingReading, unidadDeCierre, { decimales: 1 }) : "Falta indicarla" }}</dd>
                      </div>
                      <div>
                        <dt>Proximo vencimiento</dt>
                        <dd data-prueba="cierre-proximo-resumen">{{ proximoDelCierre }}</dd>
                      </div>
                    </dl>
                  </section>
                </div>
              </section>
            </template>

            <template v-else-if="modalType === 'cost'">
              <section class="work-order-cost-form sm:col-span-2">
                <div class="work-order-cost-context">
                  <div>
                    <span>OT</span><strong>{{ draft.orderId }}</strong>
                  </div>
                  <div>
                    <span>Servicio</span><strong>{{ draft.job }}</strong>
                  </div>
                  <div>
                    <span>Activo</span><strong>{{ draft.plate }}</strong>
                  </div>
                  <div>
                    <span>Taller</span><strong>{{ draft.workshop }}</strong>
                  </div>
                  <div>
                    <span>Estado</span
                    ><strong class="cost-status">{{ getOrderStatusLabel(draft.status) }}</strong>
                  </div>
                </div>
                <section class="work-order-cost-section">
                  <header>
                    <h3>Documento y contexto</h3>
                    <p>Completa la informacion del costo asociado a esta orden de trabajo.</p>
                  </header>
                  <div class="work-order-cost-grid">
                    <label
                      ><span>Tipo de costo</span
                      ><select v-model="draft.type">
                        <option>Mantencion preventiva</option>
                        <option>Reparacion</option>
                        <option>Repuestos</option>
                        <option>Otro</option>
                      </select></label
                    >
                    <label><span>Fecha</span><CampoFecha v-model="draft.date" /></label>
                    <label><span>Taller</span><input v-model="draft.workshop" type="text" /></label>
                    <label
                      ><span>Factura / Documento</span><input v-model="draft.invoice" type="text"
                    /></label>
                  </div>
                </section>
                <section class="work-order-cost-section">
                  <header>
                    <h3>Desglose del costo</h3>
                    <p>Ingresa los montos que componen este costo.</p>
                  </header>
                  <div class="work-order-cost-grid three">
                    <label
                      ><span>Mano de obra</span>
                      <div class="money-field">
                        <b>$</b><input v-model="draft.labor" type="text" inputmode="numeric" :aria-invalid="Boolean(erroresDeCosto.labor)" :data-costo-invalido="erroresDeCosto.labor ? '' : undefined" /></div
                    ><em v-if="erroresDeCosto.labor" class="close-field-message" role="alert">{{ erroresDeCosto.labor }}</em></label>
                    <label
                      ><span>Repuestos</span>
                      <div class="money-field">
                        <b>$</b><input v-model="draft.parts" type="text" inputmode="numeric" :aria-invalid="Boolean(erroresDeCosto.parts)" :data-costo-invalido="erroresDeCosto.parts ? '' : undefined" /></div
                    ><em v-if="erroresDeCosto.parts" class="close-field-message" role="alert">{{ erroresDeCosto.parts }}</em></label>
                    <label
                      ><span>Otros costos</span>
                      <div class="money-field">
                        <b>$</b><input v-model="draft.other" type="text" inputmode="numeric" :aria-invalid="Boolean(erroresDeCosto.other)" :data-costo-invalido="erroresDeCosto.other ? '' : undefined" /></div
                    ><em v-if="erroresDeCosto.other" class="close-field-message" role="alert">{{ erroresDeCosto.other }}</em></label>
                  </div>
                </section>
                <section class="work-order-cost-section observations">
                  <header>
                    <h3>Observaciones <small>(opcional)</small></h3>
                    <p>Agrega informacion adicional sobre este costo.</p>
                  </header>
                  <textarea
                    v-model="draft.observations"
                    rows="2"
                    placeholder="Escribe una observacion..."
                  ></textarea>
                </section>
              </section>
            </template>

            <template v-else-if="modalType === 'order-detail'">
              <section class="order-detail-view sm:col-span-2">
                <div v-if="canEditOrders && !['finished', 'cancelled'].includes(draft.status)" class="order-detail-management">
                  <strong>Detalle de la OT</strong>
                  <button type="button" @click="emit('manage-work-order', draft.orderId, 'reprogram-order')">Editar planificacion</button>
                  <button v-if="draft.status === 'in-progress'" type="button" @click="emit('manage-work-order', draft.orderId, 'assign-order', 'waiting')">Poner en espera</button>
                  <button v-if="['in-progress', 'waiting'].includes(draft.status)" type="button" @click="emit('manage-work-order', draft.orderId, 'reset-order')">Deshacer inicio</button>
                </div>
                <div class="order-detail-columns">
                  <div class="order-detail-left">
                    <section class="order-detail-general">
                      <h3>Informacion general</h3>
                      <dl class="order-general-facts">
                        <div><dt>Responsable</dt><dd>{{ draft.owner }}</dd></div>
                        <div><dt>Taller</dt><dd>{{ draft.workshop }}</dd></div>
                        <div><dt>Prioridad</dt><dd><span class="order-priority-badge">{{ draft.priority }}</span></dd></div>
                        <div><dt>Inicio planificado</dt><dd>{{ draft.plannedStartDate ? formatDetailDate(draft.plannedStartDate) : 'Sin fecha' }}</dd></div>
                        <div v-if="draft.startedAt || draft.openingReading"><dt>Lectura al iniciar</dt><dd>{{ draft.openingReading || 'Sin registro' }}</dd></div>
                        <div v-if="draft.status === 'finished'"><dt>Lectura final</dt><dd>{{ draft.closingReading || 'Sin registro' }}</dd></div>
                        <div class="order-description-fact"><dt>Descripcion registrada</dt><dd>{{ draft.description || 'Sin descripcion' }}</dd></div>
                      </dl>
                    </section>
                    <section v-if="draft.evidence?.length" class="order-detail-evidence">
                      <h3>Evidencias y documentos</h3>
                      <ul>
                        <li v-for="(file, index) in draft.evidence" :key="`${file.name}-${index}`">
                          <span
                            ><strong>{{ file.name }}</strong
                            ><small>{{ formatFileSize(file.size) }}</small></span
                          >
                          <a href="#" @click.prevent="downloadEvidence(file)">Descargar</a>
                        </li>
                      </ul>
                    </section>
                    <p v-if="evidenceError" class="maintenance-evidence-error">{{ evidenceError }}</p>
                    <section v-if="['finished', 'cancelled'].includes(draft.status)" class="order-detail-result">
                      <h3>
                        {{
                          draft.status === "cancelled"
                            ? "Detalle de cancelacion"
                            : "Detalle de cierre"
                        }}
                      </h3>
                      <dl>
                        <dt>{{ draft.status === "cancelled" ? "Motivo" : "Resultado" }}</dt>
                        <dd>
                          {{
                            draft.status === "cancelled"
                              ? draft.cancellationReason ||
                                draft.description ||
                                "Sin razon registrada"
                              : draft.workPerformed || "Sin detalle registrado"
                          }}
                        </dd>
                        <dt>
                          {{ draft.status === "cancelled" ? "Cancelada por" : "Cerrada por" }}
                        </dt>
                        <dd>
                          {{ draft.cancelledBy || draft.closedBy || draft.owner || "Sin registro" }}
                        </dd>
                        <dt>Fecha y hora</dt>
                        <dd>
                          {{
                            formatDetailDate(
                              draft.status === 'cancelled' ? draft.cancelledAt : draft.closedAt,
                            )
                          }}
                        </dd>
                        <dt>Observacion</dt>
                        <dd>
                          {{
                            draft.observations || "Sin observaciones registradas."
                          }}
                        </dd>
                      </dl>
                    </section>
                  </div>
                  <div class="order-detail-right">
                    <section class="order-detail-costs">
                      <div class="order-detail-cost-heading">
                        <h3>Costos</h3>
                        <button v-if="canEditOrders && !['finished', 'cancelled'].includes(draft.status)" type="button" :disabled="!CIERRE_CONECTADO" :title="CIERRE_CONECTADO ? undefined : MOTIVO_CIERRE" data-prueba="agregar-costos-ot" @click="emit('manage-work-order-cost', draft.orderId)">Agregar costos</button>
                      </div>
                      <dl class="order-cost-facts">
                        <div><dt>Presupuesto estimado</dt><dd>{{ draft.estimatedCost || '$ 0' }}</dd></div>
                        <div><dt>Mano de obra</dt><dd>{{ draft.laborCost || '$ 0' }}</dd></div>
                        <div><dt>Repuestos</dt><dd>{{ draft.partsCost || '$ 0' }}</dd></div>
                        <div><dt>Otros costos</dt><dd>{{ draft.otherCost || '$ 0' }}</dd></div>
                        <div class="order-cost-total"><dt>Total real registrado</dt><dd>{{ draft.actualCost || '$ 0' }}</dd></div>
                      </dl>
                    </section>
                  </div>
                </div>
              </section>
            </template>

          </div>
        </div>

        <footer
          v-if="modalType !== 'maintenance-type'"
          class="flex shrink-0 flex-col gap-2 border-t border-[#edf1f5] bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-end"
          :class="modalType === 'maintenance' ? 'maintenance-create-footer' : ''"
        >
          <div v-if="modalType === 'maintenance'" class="maintenance-picker-selection" role="status">
            <small>{{ selectedDraftVehicleLabel }}</small>
            <strong>{{ tipoEnElPie }}</strong>
          </div>
          <span v-if="orderExportError" class="mr-auto text-[11px] font-bold text-rose-600">
            {{ orderExportError }}
          </span>
          <button
            v-if="modalType === 'order-detail' && fleetOrderContext"
            type="button"
            class="mr-auto inline-flex min-h-9 items-center rounded-lg border border-[#dfe5ed] px-4 text-[12px] font-bold text-[#102372]"
            @click="emit('return-to-fleet-plan')"
          >
            Volver al plan en Flota
          </button>
          <button
            v-if="modalType === 'order-detail' && draft.status === 'finished'"
            class="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-[#102372] px-4 text-[12px] font-black text-[#102372] transition hover:bg-blue-50 disabled:cursor-wait disabled:opacity-70"
            type="button"
            :disabled="isExportingOrder"
            @click="exportCurrentWorkOrder"
          >
            <span
              v-if="isExportingOrder"
              class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#102372]/25 border-t-[#102372]"
              aria-hidden="true"
            ></span>
            {{ isExportingOrder ? "Generando..." : "Exportar OT" }}
          </button>
          <button
            v-if="canEditOrders && modalType === 'order-detail' && !['finished', 'cancelled'].includes(draft.status)"
            type="button"
            class="order-detail-cancel"
            @click="emit('manage-work-order', draft.orderId, draft.canDeleteOrder ? 'delete-order' : 'cancel-order')"
          >{{ draft.canDeleteOrder ? 'Eliminar OT' : 'Anular OT' }}</button>
          <button
            class="h-9 rounded-lg border border-[#dfe5ed] px-4 text-[12px] font-black text-slate-500 transition hover:border-slate-400"
            type="button"
            :data-cerrar-cuadro="modalType === 'maintenance' && maintenanceWizardStep > (draft.editMode ? 2 : 1) ? undefined : ''"
            @click="
              modalType === 'maintenance' && maintenanceWizardStep > (draft.editMode ? 2 : 1)
                ? maintenanceWizardStep--
                : emit('close')
            "
          >
            {{
              modalType === "order-detail"
                ? "Cerrar"
                : modalType === 'cancel-order' ? 'Volver'
                : (modalType === "maintenance" && maintenanceWizardStep > (draft.editMode ? 2 : 1))
                  ? "Volver"
                  : "Cancelar"
            }}
          </button>
          <button
            v-if="canEditOrders && modalType === 'order-detail' && draft.status === 'scheduled' && !draft.startedAt"
            type="button"
            class="order-detail-start"
            @click="emit('manage-work-order', draft.orderId, 'assign-order', 'in-progress')"
          >
            Iniciar OT <SvgIcon name="arrow-right" />
          </button>
          <button
            v-if="modalType === 'renew-maintenance'"
            class="h-9 rounded-lg border border-[#102372] px-4 text-[12px] font-black text-[#102372]"
            type="button"
            @click="emit('edit-before-renewal')"
          >
            Editar antes
          </button>
          <button v-if="modalType === 'maintenance' && draft.editMode && editingMaintenancePlan && !isBaseMaintenancePlan(editingMaintenancePlan)" type="button" class="h-9 rounded-md border border-rose-200 px-3 text-[12px] text-rose-700" @click="emit('open-delete-maintenance-plan', editingMaintenancePlan)">Eliminar plan</button>
          <button
            v-if="modalType !== 'order-detail'"
            class="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#ff6600] px-4 text-[12px] font-black leading-none text-white transition hover:bg-[#e65c00] disabled:cursor-not-allowed disabled:bg-orange-300"
            :class="['cancel-order', 'delete-maintenance'].includes(modalType) ? 'cancel-order-submit' : ''"
            type="button"
            :disabled="
              isUploadingEvidence ||
              (modalType === 'maintenance' && maintenanceWizardStep === 1 && planTypeTab === 'configured') ||
              (modalType === 'cancel-order' && !String(draft.cancelReason || '').trim()) ||
              ((modalType === 'maintenance' && maintenanceWizardStep > 1 || modalType === 'edit-maintenance') && !isMaintenanceTargetValid) ||
              (modalType === 'create-order' && Boolean(orderWizardError)) ||
              (modalType === 'assign-order' &&
                draft.status === 'waiting' &&
                !String(draft.waitingReason || '').trim()) ||
              (modalType === 'maintenance' &&
                ((maintenanceWizardStep === 1 &&
                  (!draft.vehicleId || isCreateMaintenanceTypeDisabled(draft.type || draft.name))) ||
                  (maintenanceWizardStep > 1 &&
                    (!draft.vehicleId ||
                      (!draft.editMode &&
                        isMaintenanceTemplateUsed(draft.vehicleId, draft.type || draft.name))))))
            "
            @click="modalType === 'create-order' ? handleOrderWizardPrimary() : modalType === 'maintenance' ? handleMaintenanceWizardPrimary() : modalType === 'close-order' ? intentarCerrar() : modalType === 'cost' ? intentarRegistrarCosto() : emit('submit')"
          >
            {{
              modalType === 'create-order' ? 'Crear OT' : modalType === "maintenance"
                ? maintenanceWizardStep < 2
                  ? "Configurar"
                  : draft.editMode
                    ? "Guardar cambios"
                    : "Guardar plan"
                : modalType === 'delete-maintenance' ? draft.linkedOrders?.length ? 'Eliminar mantencion y OT' : 'Eliminar mantencion' : modalType === 'cancel-order' ? draft.deleteMode ? 'Eliminar OT' : 'Anular OT' : modalType === 'assign-order' && draft.transitionLabel ? draft.transitionLabel : modalPrimaryAction
            }}
            <SvgIcon
              v-if="modalType === 'maintenance' && maintenanceWizardStep < 2"
              name="arrow-right"
              class="inline-flex h-4 w-4 shrink-0 items-center justify-center [&_svg]:h-4 [&_svg]:w-4"
            />
          </button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import CampoFecha from "../ui/CampoFecha.vue"
import CampoHora from "../ui/CampoHora.vue"
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue"
import { descargarArchivo, descargarDesdeUrl } from "../../utils/descargarArchivo.js"
import { CIERRE_CONECTADO, MOTIVO_CIERRE } from "../../utils/maintenance/permisosDeMantenciones.js"
import { validateMaintenanceOrderStep } from '../../utils/maintenance/maintenanceOrderWizard.js'
import { getMaintenanceTypeSelection } from '../../utils/maintenance/maintenanceTypeSelection.js'
import { maintenanceDay } from '../../utils/maintenance/maintenanceHistoricalReading.js'
import { maintenanceRemainingThreshold } from '../../utils/maintenance/maintenanceRemainingThreshold.js'
import { maintenanceTargetDate, maintenanceDateInterval } from '../../utils/maintenance/maintenanceDateTarget.js'

import SvgIcon from "../icons/SvgIcon.vue"
import vehicleBlueCar from "../../assets/map/vehicle-blue-car.png"
import { getAssetImageMarkerVariant } from "../../composables/activos/map/assetMarkers/assetMarkerIcons.js"
import vehicleBlueTruck from "../../assets/map/vehicle-blue-truck.png"
import { enlaceDeEvidencia, saveMaintenanceEvidenceFile } from "../../services/maintenance/maintenanceEvidenceStorage.js"
import { createMaintenanceEvidenceSession } from "../../services/maintenance/maintenanceEvidenceSession.js"
import { useMaintenanceTypeCatalog } from "../../composables/maintenance/useMaintenanceTypeCatalog.js"

import { formatOrderDetailDate as formatDetailDate } from "../../utils/maintenance/maintenanceOrderDetail.js"
import CampoNumero from "../ui/CampoNumero.vue"
import { conUnidad, formatearNumero, leerNumero, redondear } from "../../utils/numeros/numeroChileno.js"
import { MENSAJE_COSTO, erroresDelFormulario } from "../../utils/maintenance/costoValido.js"
import { MOTIVO_NUNCA, nuncaReporto, opcionesDeVehiculos, pideLectura } from "../../utils/maintenance/nuncaReporto.js"
const formatearPesos = (v) => `$ ${formatearNumero(v, { decimales: 0 })}`

const props = defineProps({
  canEditPlans: { type: Boolean, default: false },
  closingPlanPreview: { type: Object, default: null },
  saving: { type: Boolean, default: false },
  canEditOrders: { type: Boolean, default: false },
  orderCreationContext: { type: Object, default: null },
  fleetOrderContext: { type: Object, default: null },
  cleanupEvidence: { type: Function, required: true },
  maintenanceTypeOrigins: { type: Object, default: () => ({}) },
  maintenanceTypeReadingSources: { type: Object, default: () => ({}) },
  getMaintenancePlanDetails: {
    type: Function,
    required: true,
  },
  getMaintenancePlanPillClass: {
    type: Function,
    required: true,
  },
  getMaintenancePlanStatusClass: {
    type: Function,
    required: true,
  },
  getMaintenancePlanStatusMessage: {
    type: Function,
    required: true,
  },
  getOrderStatusLabel: {
    type: Function,
    required: true,
  },
  getStatusLabel: {
    type: Function,
    required: true,
  },
  getSummaryMetricIcon: {
    type: Function,
    required: true,
  },
  isBaseMaintenancePlan: {
    type: Function,
    required: true,
  },
  isMaintenanceTemplateUsed: {
    type: Function,
    required: true,
  },
  getMaintenanceReadingAtDate: { type: Function, default: () => null },
  maintenanceItems: {
    type: Array,
    default: () => [],
  },
  maintenanceReadingSources: {
    type: Array,
    default: () => [],
  },
  maintenanceTypeCriterionOptions: {
    type: Array,
    default: () => [],
  },
  maintenanceTypes: {
    type: Array,
    default: () => [],
  },
  workOrders: {
    type: Array,
    default: () => [],
  },
  modalActionMessage: {
    type: String,
    default: "",
  },
  modalDescription: {
    type: String,
    default: "",
  },
  modalDraft: {
    type: Object,
    default: () => ({}),
  },
  modalKicker: {
    type: String,
    default: "",
  },
  modalPrimaryAction: {
    type: String,
    default: "Guardar",
  },
  modalTitle: {
    type: String,
    default: "",
  },
  modalType: {
    type: String,
    default: "",
  },
  modalVehicleMaintenancePlans: {
    type: Array,
    default: () => [],
  },
  orderPriorityOptions: {
    type: Array,
    default: () => [],
  },
  orderStatusFilters: {
    type: Array,
    default: () => [],
  },
  selectedVehicle: {
    type: Object,
    required: true,
  },
  selectedVehicleMaintenancePlans: {
    type: Array,
    default: () => [],
  },
  statusFilters: {
    type: Array,
    default: () => [],
  },
})

const emit = defineEmits([
  "manage-work-order",
  "manage-work-order-cost",
  "return-to-fleet-plan",
  "close",
  "create-work-order-from-maintenance-plan",
  "open-delete-maintenance-plan",
  "edit-before-renewal",
  "renew-maintenance",
  "open-edit-maintenance-plan",
  "open-maintenance-modal",
  "open-order-in-table",
  "delete-maintenance-type",
  "update-maintenance-type",
  "copy-maintenance-type",
  "submit",
  "sync-maintenance-type-draft",
  "sync-maintenance-vehicle-draft",
  "sync-order-maintenance-plan-draft",
  "sync-order-vehicle-draft",
])

const draft = computed(() => props.modalDraft || {})
const draftVehicle = computed(() => props.maintenanceItems.find((vehicle) => String(vehicle.id) === String(draft.value.vehicleId)) || props.selectedVehicle)
const draftPlan = computed(() => props.modalVehicleMaintenancePlans.find((plan) => String(plan.id) === String(draft.value.maintenancePlanId)))
const draftVehicleLabel = computed(() => draftVehicle.value?.plate || 'Activo seleccionado')
const draftPlanLabel = computed(() => draftPlan.value?.name || draft.value.job || 'Plan seleccionado')
const draftOpeningReading = computed(() => {
  if (draft.value.readingSourceLabel === 'Horometro') return draftVehicle.value?.hourMeterLabel || 'Sin lectura'
  if (draft.value.readingSourceLabel === 'Fecha/Hora') return 'Fecha del sistema'
  return draftVehicle.value?.odometerLabel || 'Sin lectura'
})
const editingMaintenancePlan = computed(() => props.modalVehicleMaintenancePlans.find((plan) => String(plan.id) === String(draft.value.planId)))
const isStartConfirmation = computed(() => props.modalType === "assign-order" &&
  draft.value.status === "in-progress" && Boolean(draft.value.transitionLabel))
const parseCreateOrderCost = (value) => Number(String(value || "0").replace(/[^0-9]/g, "")) || 0
const createOrderEstimatedTotal = computed(
  () =>
    parseCreateOrderCost(draft.value.estimatedLabor) +
    parseCreateOrderCost(draft.value.estimatedParts) +
    parseCreateOrderCost(draft.value.estimatedOther),
)
const formattedCreateOrderTotal = computed(
  () => `$ ${createOrderEstimatedTotal.value.toLocaleString("es-CL")}`,
)
const closeOrderCostTotal = computed(
  () =>
    parseCreateOrderCost(draft.value.laborCost) +
    parseCreateOrderCost(draft.value.partsCost) +
    parseCreateOrderCost(draft.value.otherCost),
)
watch(
  closeOrderCostTotal,
  (total) => {
    if (props.modalType === "close-order") draft.value.totalCost = String(total)
  },
  { immediate: true },
)
// ── EL CIERRE NUNCA QUEDA SIN RESPUESTA (23-11-2026) ─────────────────
// Antes el boton se deshabilitaba sin decir por que, y una validacion del
// orquestador escribia su mensaje arriba del formulario, fuera de la vista y
// en verde: «Cerrar OT» parecia no hacer nada. Ahora se valida al apretar,
// cada campo dice lo suyo en rojo, y el formulario sube hasta el primero.
const unidadDeCierre = computed(() => (draft.value.fuenteDeCierre === "Horometro" ? "h" : "km"))
// La lectura se GUARDA en el borrador en formato chileno («78.644,1»): su
// orquestador la lee con `parseNumber`, que borra los puntos, y un numero de
// JavaScript (78644.1) le llegaria como 786.441.
const lecturaDeCierre = computed(() => leerNumero(draft.value.closingReading))
const lecturaDeCierreEscrita = computed({
  get: () => lecturaDeCierre.value ?? "",
  set: (v) => { draft.value.closingReading = v === "" ? "" : formatearNumero(v, { decimales: 1 }) },
})
// LOS COSTOS SE MARCAN EN EL CAMPO ANTES DE ENVIAR (tanda 5): un monto
// negativo, vacio o que no es un numero no sale. Ver utils/maintenance/costoValido.js.
const erroresDeCosto = computed(() => erroresDelFormulario(props.modalType, draft.value))
const erroresDeCierre = computed(() => {
  if (props.modalType !== "close-order") return {}
  const e = { ...erroresDeCosto.value }
  if (!String(draft.value.workPerformed || "").trim()) e.workPerformed = "Describe el trabajo realizado."
  if (!String(draft.value.closedBy || "").trim()) e.closedBy = "Indica quien cierra la OT."
  const lectura = lecturaDeCierre.value
  const apertura = draft.value.lecturaApertura
  void apertura
  const medida = draft.value.lecturaDeCierre
  if (!medida || medida.cargando) e.closingReading = "Obteniendo la lectura del vehiculo…"
  else if (medida.error) e.closingReading = medida.error
  if (props.closingPlanPreview && draft.value.updatePlanCycle) {
    const proximo = draft.value.nextDueValue
    if (props.closingPlanPreview.source === "Fecha/Hora") {
      if (!proximo) e.nextDueValue = "Indica la fecha del proximo vencimiento, o elige «Definir despues»."
      else if (proximo <= props.closingPlanPreview.min) e.nextDueValue = "La fecha del proximo vencimiento tiene que ser posterior a hoy."
    } else if (lectura === null && draft.value.lecturaDeCierre && !draft.value.lecturaDeCierre.cargando) {
      e.nextDueValue = "El vehiculo no tiene lectura disponible: elige «Definir despues» y renueva cuando haya lectura."
    } else if (proximo === "" || proximo == null) {
      e.nextDueValue = "Indica el proximo vencimiento, o elige «Definir despues»."
    } else if (lectura !== null && Number(proximo) <= lectura) {
      e.nextDueValue = `Tiene que ser mayor que la lectura de cierre (${conUnidad(lectura, unidadDeCierre.value, { decimales: 1 })}).`
    }
  }
  return e
})
const DESTINO_AL_ELIMINAR = { eliminar: "Se elimina", conservar: "Se conserva en el historial", bloquea: "Anúlala primero" }
const avisoDeEliminarPlan = computed(() => {
  const lista = draft.value.linkedOrders || []
  const n = (d) => lista.filter((o) => o.destino === d).length
  if (n("bloquea")) return `Esta mantencion tiene ${n("bloquea")} OT con trabajo o costos: anulalas primero para poder eliminarla.`
  const partes = []
  if (n("eliminar")) partes.push(n("eliminar") === 1 ? "se eliminara 1 OT programada" : `se eliminaran ${n("eliminar")} OT programadas`)
  if (n("conservar")) partes.push(n("conservar") === 1 ? "1 OT se conserva en el historial" : `${n("conservar")} OT se conservan en el historial`)
  return `${partes.join(" y ")}.`.replace(/^./, (c) => c.toUpperCase())
})
const textoDeLecturaDeCierre = computed(() => {
  const m = draft.value.lecturaDeCierre
  if (!m || m.cargando) return "Obteniendo la lectura…"
  if (m.error) return "No disponible"
  if (m.valor == null) return "Sin lectura disponible"
  return `${m.rotulo}: ${conUnidad(m.valor, unidadDeCierre.value, { decimales: 1 })}`
})
const notaDeLecturaDeCierre = computed(() => {
  const m = draft.value.lecturaDeCierre
  if (m && !m.cargando && !m.error && m.valor == null) return "El vehiculo no tiene lectura: la OT se cierra sin lectura y queda anotado."
  return "La toma el sistema al cerrar, de la fuente de la mantencion. No se edita."
})
const intentoDeCierre = ref(false)
const erroresVisibles = computed(() => (intentoDeCierre.value ? erroresDeCierre.value : {}))
// MUY DISTINTA DE LA ACTUAL: avisa, no bloquea (el vehiculo pudo andar desde
// que se leyo). Mas de un 10 % o de 1.000 km (100 h) de diferencia.
const avisoDeLectura = computed(() => {
  const lectura = lecturaDeCierre.value
  const actual = draft.value.lecturaActual
  if (lectura === null || actual == null || !Number.isFinite(Number(actual))) return ""
  const tolerancia = Math.max(unidadDeCierre.value === "h" ? 100 : 1000, Math.abs(Number(actual)) * 0.1)
  const diferencia = lectura - Number(actual)
  if (Math.abs(diferencia) <= tolerancia) return ""
  const u = unidadDeCierre.value
  return `${conUnidad(lectura, u, { decimales: 1 })} es mucho ${diferencia > 0 ? "mayor" : "menor"} que la lectura actual, ${conUnidad(actual, u, { decimales: 1 })}. Revisa que este bien escrita.`
})
const intentarRegistrarCosto = async () => {
  const primero = Object.keys(erroresDeCosto.value)[0]
  if (!primero) {
    emit("submit")
    return
  }
  await nextTick()
  document.querySelector("[data-costo-invalido]")?.focus()
}
const intentarCerrar = async () => {
  intentoDeCierre.value = true
  const primero = Object.keys(erroresDeCierre.value)[0]
  if (!primero) {
    emit("submit")
    return
  }
  await nextTick()
  const campo = document.querySelector(`[data-campo-cierre="${primero}"]`)
  campo?.scrollIntoView({ block: "center", behavior: "smooth" })
  campo?.querySelector("input, textarea")?.focus({ preventScroll: true })
}
// EL PROXIMO VENCIMIENTO, explicado: por que se genera o no, y que hacer.
const proximoDelCierre = computed(() => {
  const preview = props.closingPlanPreview
  if (!preview) return "No aplica: esta OT no esta asociada a un plan de mantencion."
  if (!draft.value.updatePlanCycle) {
    return "Queda pendiente: despues de cerrar, confirmalo con «Renovar plan» en la flota."
  }
  const v = draft.value.nextDueValue
  if (v === "" || v == null || erroresDeCierre.value.nextDueValue) return "Falta indicarlo arriba, en «Proxima mantencion»."
  return preview.source === "Fecha/Hora"
    ? String(v).split("-").reverse().join("-")
    : conUnidad(v, unidadDeCierre.value, { decimales: 1 })
})
// Lo que el orquestador rechaza tambien se ve: el mensaje sube a la vista.
watch(() => props.modalActionMessage, async (m) => {
  if (!m || props.modalType !== "close-order") return
  await nextTick()
  document.querySelector('[data-prueba="mensaje-del-formulario"]')?.scrollIntoView({ block: "center", behavior: "smooth" })
})
// La ultima propuesta automatica del proximo vencimiento (declarada ANTES del
// `watch` inmediato que la usa).
let proximoPropuesto = null
// Al abrir el cierre, el proximo vencimiento se PROPONE: la lectura actual
// mas el intervalo del plan (o hoy mas sus dias, en un plan por fecha).
watch(() => [props.modalType, draft.value.orderId], () => {
  intentoDeCierre.value = false
  if (props.modalType !== "close-order" || !props.closingPlanPreview) return
  if (draft.value.nextDueValue !== "" && draft.value.nextDueValue != null) return
  const intervalo = Number(draft.value.intervaloDelPlan)
  if (!intervalo) return
  if (props.closingPlanPreview.source === "Fecha/Hora") {
    const d = new Date(`${props.closingPlanPreview.min}T12:00:00Z`)
    d.setUTCDate(d.getUTCDate() + intervalo)
    draft.value.nextDueValue = d.toISOString().slice(0, 10)
  } else if (lecturaDeCierre.value !== null) {
    draft.value.nextDueValue = redondear(lecturaDeCierre.value + intervalo, 1)
    proximoPropuesto = draft.value.nextDueValue
  }
}, { immediate: true })
// Cuando llega la lectura DEL SISTEMA (14-12-2026) la propuesta se rehace con
// ella, salvo que la persona ya la haya cambiado.
watch(() => draft.value.lecturaDeCierre?.valor, (valor) => {
  if (props.modalType !== "close-order" || !props.closingPlanPreview || props.closingPlanPreview.source === "Fecha/Hora") return
  const intervalo = Number(draft.value.intervaloDelPlan)
  const actual = draft.value.nextDueValue
  if (!intervalo || (actual !== "" && actual != null && actual !== proximoPropuesto)) return
  draft.value.nextDueValue = valor == null ? "" : redondear(Number(valor) + intervalo, 1)
  proximoPropuesto = draft.value.nextDueValue
})
const evidenceError = ref("")
const isUploadingEvidence = ref(false)
let evidenceSessionClosed = false
const evidenceSession = createMaintenanceEvidenceSession({
  saveFile: saveMaintenanceEvidenceFile,
  cleanupFiles: (ids) => props.cleanupEvidence(ids),
  onCleanupError: () => {
    evidenceError.value = "No fue posible limpiar uno de los adjuntos descartados."
  },
})
onBeforeUnmount(() => {
  evidenceSessionClosed = true
  void evidenceSession.dispose()
})
const formatFileSize = (size = 0) =>
  size < 1024 * 1024
    ? `${Math.max(1, Math.round(size / 1024))} KB`
    : `${(size / 1024 / 1024).toFixed(1)} MB`
// La descarga pasa por `descargarArchivo`, la puerta unica de la plataforma
// (20-11-2026). La evidencia se lee igual que en su diseño; desde la etapa 5
// sale de S3 con un enlace temporal.
const downloadEvidence = async (file) => {
  evidenceError.value = ""
  try {
    if (file.dataUrl) {
      descargarArchivo(await (await fetch(file.dataUrl)).blob(), file.name)
      return
    }
    const url = await enlaceDeEvidencia(file.storageId)
    if (!url) throw new Error("Documento no encontrado.")
    descargarDesdeUrl(url, file.name)
  } catch {
    evidenceError.value = "No fue posible descargar el documento."
  }
}
const addEvidenceFiles = async (event) => {
  if (isUploadingEvidence.value) return
  evidenceError.value = ""
  const currentFiles = [...(draft.value.evidence || [])]
  const selectedFiles = [...(event.target.files || [])]

  if (currentFiles.length + selectedFiles.length > 3) {
    evidenceError.value = "Puedes adjuntar un maximo de 3 archivos."
    event.target.value = ""
    return
  }
  if (selectedFiles.some((file) => file.size > 750 * 1024)) {
    evidenceError.value = "Cada archivo debe pesar como maximo 750 KB."
    event.target.value = ""
    return
  }

  isUploadingEvidence.value = true
  try {
    const newFiles = await evidenceSession.upload(selectedFiles)
    if (evidenceSessionClosed) return
    draft.value.evidence = [...(draft.value.evidence || []), ...newFiles]
  } catch {
    evidenceError.value = "No fue posible subir los archivos seleccionados: revisa que sean fotos, PDF, Word o Excel de hasta 750 KB."
  } finally {
    isUploadingEvidence.value = false
    event.target.value = ""
  }
}
const removeEvidenceFile = (index) => {
  const removed = draft.value.evidence?.[index]
  draft.value.evidence = (draft.value.evidence || []).filter((_, fileIndex) => fileIndex !== index)
  evidenceError.value = ""
  if (removed?.storageId) void evidenceSession.release([removed.storageId])
}
const isExportingOrder = ref(false)
const orderExportError = ref("")
const exportCurrentWorkOrder = async () => {
  if (isExportingOrder.value) return
  orderExportError.value = ""
  isExportingOrder.value = true
  try {
    const { exportWorkOrderPdf } = await import("../../services/maintenance/workOrderExportService.js")
    await exportWorkOrderPdf(draft.value, props.getOrderStatusLabel)
  } catch (error) {
    console.error("Error al exportar OT", error)
    orderExportError.value = `No se pudo exportar: ${error?.message || "error desconocido"}`
  } finally {
    isExportingOrder.value = false
  }
}
const typeCatalogMode = ref("empty")
const selectedMaintenanceType = ref("")
const selectedMaintenancePlanId = ref(props.modalDraft?.planId || "")
const maintenanceTypeSearch = ref("")
const maintenanceTypeCriterionFilter = ref("all")
const openTypeMenu = ref("")
const maintenanceWizardStep = ref(props.modalType === 'maintenance' && draft.value.editMode ? 2 : 1)
const planTypeSearch = ref('')
const planTypeTab = ref('available')
const planTypeRows = ref(null)
watch([planTypeTab, planTypeSearch, () => draft.value.vehicleId], () => {
  if (planTypeRows.value) planTypeRows.value.scrollTop = 0
})
const planTypeSelection = computed(() => getMaintenanceTypeSelection(
  props.maintenanceTypes,
  draft.value.vehicleId ? props.modalVehicleMaintenancePlans : [],
  planTypeSearch.value,
))
const orderWizardError = computed(() => validateMaintenanceOrderStep(draft.value, 4) ||
  (Object.keys(erroresDeCosto.value).length ? `${MENSAJE_COSTO}: revisa el presupuesto estimado.` : ""))
const handleOrderWizardPrimary = () => {
  if (orderWizardError.value) return
  emit('submit')
}
const maintenancePlanSearch = ref("")
const maintenancePlanStatus = ref("all")
const maintenancePlanStatusFilters = [
  { label: "Todas", value: "all" },
  { label: "Sin renovar", value: "renewal-pending" },
  { label: "Al dia", value: "current" },
  { label: "Proximas", value: "due" },
  { label: "Vencidas", value: "overdue" },
]
const getMaintenanceTypeReadingSource = (type) => {
  if (props.maintenanceTypeReadingSources[type]) return props.maintenanceTypeReadingSources[type]
  if (type === "Revision tecnica" || type === "Permiso de circulacion") return "Fecha/Hora"
  if (type === "Filtro de combustible") return "Horometro"
  return "Odometro"
}
const getMaintenanceTypeCriterionLabel = (type) => {
  const source = getMaintenanceTypeReadingSource(type)
  return (
    props.maintenanceTypeCriterionOptions.find((criterion) => criterion.value === source)?.label ||
    source
  )
}
const getMaintenanceTypeCriterionClass = (type) => {
  const source = getMaintenanceTypeReadingSource(type)
  if (source === "Odometro") return "is-warning"
  if (source === "Horometro") return "is-hours"
  return "is-primary"
}
const {
  originFilter: maintenanceTypeOriginFilter,
  page: maintenanceTypePage,
  pageSize: maintenanceTypePageSize,
  direction: maintenanceTypeSortDirection,
  filtered: filteredMaintenanceTypes,
  pageCount: maintenanceTypePageCount,
  displayed: pagedMaintenanceTypes,
  toggleSort: toggleTypeSort,
} = useMaintenanceTypeCatalog({
  types: () => props.maintenanceTypes,
  origins: () => props.maintenanceTypeOrigins,
  readingSource: getMaintenanceTypeReadingSource,
  search: maintenanceTypeSearch,
  criterion: maintenanceTypeCriterionFilter,
  mode: typeCatalogMode,
  selected: selectedMaintenanceType,
})
const closeTypeMenuOutside = (event) => {
  if (!event.target.closest('.maintenance-type-row-actions')) openTypeMenu.value = ""
}
watch([maintenanceTypeSearch, maintenanceTypeCriterionFilter, maintenanceTypeOriginFilter, maintenanceTypePageSize], () => {
  openTypeMenu.value = ""
})
watch(() => props.maintenanceTypes.length, (length, previous) => {
  if (length > previous && typeCatalogMode.value === 'new') cancelNewMaintenanceType()
})
const getMaintenanceTypeInterval = (type) => {
  if (type === "Revision tecnica" || type === "Permiso de circulacion") return "Cada 365 dias"
  if (type === "Filtro de combustible") return "Cada 450 h"
  if (type === "Revision de frenos") return "Cada 15.000 km"
  if (type === "Cambio de neumaticos") return "Cada 40.000 km"
  return "Cada 10.000 km"
}
const selectedDraftVehicleLabel = computed(() => {
  const vehicle = props.maintenanceItems.find((item) => item.id === draft.value.vehicleId)
  return vehicle ? [vehicle.plate, vehicle.assetName].filter(Boolean).join(" - ") : "Sin seleccionar"
})
const maintenanceValueUnit = computed(() =>
  draft.value.readingSourceLabel === "Fecha/Hora"
    ? "dias"
    : draft.value.readingSourceLabel === "Horometro"
      ? "horas"
      : "km",
)
const maintenanceIntervalLabel = computed(() => draft.value.readingSourceLabel === 'Fecha/Hora' ? 'Fecha de la proxima mantencion' : draft.value.readingSourceLabel === 'Horometro' ? 'Proxima mantencion a las (horas)' : 'Proxima mantencion a los (km)')
// La proxima = lectura de inicio + intervalo, REDONDEADA: sin eso la resta en
// punto flotante mostraba «78.5399999999361» (23-11-2026).
const maintenanceScheduleValue = computed({
  get: () => draft.value.readingSourceLabel !== 'Fecha/Hora'
    ? (String(draft.value.intervalValue ?? '') === '' ? '' : redondear(Number(draft.value.lastReading || 0) + Number(draft.value.intervalValue || 0), 1))
    : maintenanceTargetDate(draft.value.lastReading, draft.value.intervalValue),
  set: (value) => {
    draft.value.intervalValue = draft.value.readingSourceLabel === 'Fecha/Hora'
      ? maintenanceDateInterval(draft.value.lastReading, value)
      : value !== '' ? String(redondear(Number(value) - Number(draft.value.lastReading || 0), 1)) : ''
  },
})
// QUE ESTA MAL, en palabras: «Debe ser mayor que la lectura actual
// (78.644,1 km)», no «Ingresa el kilometraje» cuando el campo ya tiene uno.
const mensajeDelObjetivo = computed(() => {
  const fecha = draft.value.readingSourceLabel === 'Fecha/Hora'
  const objetivo = maintenanceScheduleValue.value
  if (fecha) {
    if (!draft.value.lastReading) return 'Ingresa la fecha de inicio del plan.'
    if (String(draft.value.intervalValue ?? '') === '' && !objetivo) return 'Ingresa la fecha de la proxima mantencion.'
    if (!objetivo || Number(draft.value.intervalValue) <= 0) {
      return `Debe ser posterior a la fecha de inicio (${String(draft.value.lastReading).split('-').reverse().join('-')}).`
    }
    return ''
  }
  const que = draft.value.readingSourceLabel === 'Horometro' ? 'las horas' : 'el kilometraje'
  if (objetivo === '') return `Ingresa ${que} de la proxima mantencion.`
  const base = Number(draft.value.lastReading || 0)
  if (!(Number(objetivo) > base)) {
    return `Debe ser mayor que la lectura ${isHistoricalMaintenanceReading.value ? 'de esa fecha' : 'actual'} (${conUnidad(base, maintenanceValueUnit.value, { decimales: 1 })}).`
  }
  return ''
})
const isMaintenanceTargetValid = computed(() => mensajeDelObjetivo.value === '')

// UN AVISO MAYOR QUE EL INTERVALO (24-11-2026): el plan de prueba de
// produccion quedo con aviso de 1.000 km e intervalo de 355, asi que figura
// «proximo» desde el dia en que nace. No se impide --puede ser a proposito--
// pero se dice.
const avisoMayorQueElIntervalo = computed(() => {
  const aviso = Number(draft.value.alertValue)
  const intervalo = Number(draft.value.intervalValue)
  if (!(aviso > 0) || !(intervalo > 0) || aviso < intervalo) return ''
  return `El aviso (${conUnidad(aviso, maintenanceValueUnit.value, { decimales: 1 })}) es mayor o igual que el intervalo (${conUnidad(intervalo, maintenanceValueUnit.value, { decimales: 1 })}): el plan quedara «proximo» desde que se crea.`
})

// «CADA 10.000 KM» (23-11-2026): el intervalo se escribe y la proxima se
// calcula desde la lectura de inicio. En un plan por tiempo, en dias o meses.
const modoObjetivo = ref('proxima')
const unidadDeTiempo = ref('dias')
const mesesEscritos = ref('')
const sumarMeses = (dia, meses) => {
  const [a, m, d] = String(dia || '').split('-').map(Number)
  if (!a || !m || !d) return ''
  const fin = new Date(Date.UTC(a, m - 1 + Number(meses), 1))
  const ultimo = new Date(Date.UTC(fin.getUTCFullYear(), fin.getUTCMonth() + 1, 0)).getUTCDate()
  fin.setUTCDate(Math.min(d, ultimo))
  return fin.toISOString().slice(0, 10)
}
const intervaloEscrito = computed({
  get: () => (draft.value.readingSourceLabel === 'Fecha/Hora' && unidadDeTiempo.value === 'meses'
    ? mesesEscritos.value
    : String(draft.value.intervalValue ?? '') === '' ? '' : Number(draft.value.intervalValue)),
  set: (valor) => {
    if (draft.value.readingSourceLabel === 'Fecha/Hora' && unidadDeTiempo.value === 'meses') {
      mesesEscritos.value = valor
      draft.value.intervalValue = valor === '' ? '' : maintenanceDateInterval(draft.value.lastReading, sumarMeses(draft.value.lastReading, valor))
      return
    }
    draft.value.intervalValue = valor === '' ? '' : String(valor)
  },
})
watch(unidadDeTiempo, () => { mesesEscritos.value = ''; draft.value.intervalValue = '' })
const proximaCalculada = computed(() => {
  const v = maintenanceScheduleValue.value
  if (v === '') return ''
  return draft.value.readingSourceLabel === 'Fecha/Hora'
    ? `Proxima mantencion: ${String(v).split('-').reverse().join('-')}`
    : `Proxima mantencion: ${conUnidad(v, maintenanceValueUnit.value, { decimales: 1 })}`
})

const maintenanceGpsReading = computed(() => {
  const vehicle = props.maintenanceItems.find((item) => String(item.id) === String(draft.value.vehicleId))
  const value = draft.value.readingSourceLabel === 'Horometro' ? vehicle?.hourMeterHours : vehicle?.odometer
  return value == null || !Number.isFinite(Number(value)) ? 'Sin lectura disponible' : conUnidad(value, maintenanceValueUnit.value, { decimales: 1 })
})
const maintenanceToday = maintenanceDay()
const isHistoricalMaintenanceReading = computed(() => Boolean(draft.value.startDate && draft.value.startDate !== maintenanceToday))
const maintenanceDisplayedReadingTitle = computed(() => isHistoricalMaintenanceReading.value
  ? `Lectura GPS del ${String(draft.value.startDate || '').split('-').reverse().join('-')}`
  : 'Lectura actual del GPS')
const maintenanceDisplayedReading = computed(() => !isHistoricalMaintenanceReading.value
  ? maintenanceGpsReading.value
  : String(draft.value.lastReading ?? '').trim() === '' ? 'Sin lectura para esta fecha'
    : conUnidad(draft.value.lastReading, maintenanceValueUnit.value, { decimales: 1 }))
const maintenanceReferenceTimestamp = computed(() => draft.value.referenceReadingAt
  ? `Ultima lectura registrada del dia: ${new Intl.DateTimeFormat('es-CL', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Santiago', hourCycle: "h23" }).format(new Date(draft.value.referenceReadingAt))}`
  : draft.value.startDate === maintenanceToday ? 'Lectura actual disponible del vehiculo' : 'Sin registro historico verificable disponible')
const syncMaintenanceHistoricalReading = () => {
  const target = draft.value.readingSourceLabel !== 'Fecha/Hora' ? maintenanceScheduleValue.value : null
  const reading = props.getMaintenanceReadingAtDate(draft.value.vehicleId, draft.value.startDate, draft.value.readingSourceLabel)
  draft.value.lastReading = reading == null ? '' : String(reading.value)
  draft.value.referenceReadingAt = reading?.at || null
  if (target !== null) maintenanceScheduleValue.value = target
}
const prefillMaintenanceGpsReading = () => {
  if (draft.value.editMode) return
  if (draft.value.readingSourceLabel === 'Fecha/Hora') {
    draft.value.lastReading = maintenanceToday
    draft.value.intervalValue = ''
    return
  }
  if (!draft.value.startDate) draft.value.startDate = maintenanceToday
  syncMaintenanceHistoricalReading()
  draft.value.intervalValue = ''
}
const maintenanceAlertLabel = computed(() => `Avisar con (${maintenanceValueUnit.value})`)
const maintenanceThresholdSummary = computed(() => {
  const vehicle = props.maintenanceItems.find((item) => String(item.id) === String(draft.value.vehicleId))
  const current = draft.value.readingSourceLabel === 'Horometro' ? vehicle?.hourMeterHours : vehicle?.odometer
  return maintenanceRemainingThreshold(draft.value, current)
})
const maintenanceLastReadingLabel = computed(() =>
  draft.value.readingSourceLabel === "Fecha/Hora"
    ? "Fecha de la ultima mantencion"
    : draft.value.readingSourceLabel === "Horometro"
      ? "Horometro de la ultima mantencion (horas)"
      : "Kilometraje de la ultima mantencion (km)",
)
const maintenanceLastReadingDisplay = computed(() => {
  const value = String(draft.value.lastReading || "-")
  if (draft.value.readingSourceLabel !== "Fecha/Hora" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value
  }
  const [year, month, day] = value.split("-")
  return `${day} - ${month} - ${year}`
})
// LOS QUE NUNCA REPORTARON (tanda 6): al final del selector; con un plan por
// km u horas, deshabilitados con el motivo; por fecha, con la nota.
const vehiculoElegido = computed(() =>
  props.maintenanceItems.find((v) => String(v.id) === String(draft.value.vehicleId)) || null)
const vehiculoNuncaReporto = computed(() => nuncaReporto(vehiculoElegido.value))
const vehiculosDelPlan = computed(() =>
  opcionesDeVehiculos(props.maintenanceItems, { criterio: draft.value.type ? draft.value.readingSourceLabel : "" }))
const vehiculosDeLaOrden = computed(() => opcionesDeVehiculos(props.maintenanceItems))
const tipoBloqueadoPorNunca = (type) => vehiculoNuncaReporto.value && pideLectura(getMaintenanceTypeReadingSource(type))

// EL PIE DICE LA SELECCION REAL (28-12-2026): el borrador nace con el primer
// tipo de la lista y, sin vehiculo, ese tipo no esta marcado (todos quedan
// deshabilitados); el pie decia «Revision tecnica» igual. Ahora dice el tipo
// solo si esta marcado, o el del plan al editar.
const tipoEnElPie = computed(() => {
  const tipo = draft.value.type || ""
  if (draft.value.editMode || props.modalType === "edit-maintenance") return tipo || draft.value.originalType || "Sin mantencion seleccionada"
  return tipo && !isCreateMaintenanceTypeDisabled(tipo) ? tipo : "Sin mantencion seleccionada"
})

const isCreateMaintenanceTypeDisabled = (type) => {
  const vehicleId = draft.value.vehicleId
  if (!vehicleId || !type || !props.maintenanceItems.some((vehicle) => String(vehicle.id) === String(vehicleId))) return true
  if (tipoBloqueadoPorNunca(type)) return true

  const normalize = (value) =>
    String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase()
  if ((props.modalType === 'edit-maintenance' || draft.value.editMode) && normalize(type) === normalize(draft.value.originalType)) return false
  const plans = draft.value.vehicleId
    ? props.modalVehicleMaintenancePlans
    : props.selectedVehicleMaintenancePlans
  const exists = plans.some(
    (plan) => normalize(plan.name) === normalize(type) || normalize(plan.type) === normalize(type),
  )

  return exists || props.isMaintenanceTemplateUsed(vehicleId, type)
}
const isBlueHeader = computed(() =>
  ["maintenance", "create-order", "close-order", "delete-maintenance"].includes(props.modalType),
)
// La imagen del TIPO de vehiculo, la misma del mapa (`vehicleImage`, 20-11-2026).
const selectedVehicleImage = computed(
  () => getAssetImageMarkerVariant(props.selectedVehicle?.imageMarker || {})?.url || vehicleBlueCar,
)
void vehicleBlueTruck
const primaryMaintenancePlan = computed(() => {
  return (
    props.selectedVehicleMaintenancePlans.find(
      (plan) => plan.id === selectedMaintenancePlanId.value,
    ) ||
    props.selectedVehicleMaintenancePlans[0] ||
    null
  )
})
const normalizePlanLink = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
const relatedPlanOrders = computed(() => {
  const plan = primaryMaintenancePlan.value
  if (!plan) return []

  return props.workOrders
    .filter((order) => {
      const sameVehicle = String(order.vehicleId) === String(plan.vehicleId)
      const samePlan = String(order.maintenancePlanId || "") === String(plan.id)
      const sameMaintenance =
        normalizePlanLink(order.job) === normalizePlanLink(plan.name || plan.type)
      return sameVehicle && (samePlan || sameMaintenance)
    })
    .sort((first, second) => {
      const firstDate = new Date(first.closedAt || first.createdAt || first.scheduledDate || 0)
      const secondDate = new Date(second.closedAt || second.createdAt || second.scheduledDate || 0)
      return secondDate - firstDate
    })
})
const activePlanOrder = computed(() =>
  relatedPlanOrders.value.find((order) =>
    ["scheduled", "in-progress", "waiting"].includes(order.status),
  ),
)
const latestClosedPlanOrder = computed(() =>
  relatedPlanOrders.value.find((order) => order.status === "finished"),
)
const relatedPlanOrder = computed(
  () => activePlanOrder.value || latestClosedPlanOrder.value || relatedPlanOrders.value[0] || null,
)
const planExecutionLabel = computed(() => {
  const order = relatedPlanOrder.value
  if (!order) return "Pendiente"
  if (order.status === "scheduled") return "Programada; pendiente de iniciar"
  if (order.status === "in-progress") return "Trabajo en proceso"
  if (order.status === "waiting") return "Ejecución en espera"
  if (order.status === "finished") return "Trabajo finalizado"
  if (order.status === "cancelled") return "Ejecución cancelada"
  return "Pendiente"
})
const planClosureLabel = computed(() => {
  const order = latestClosedPlanOrder.value
  if (!order) return "Sin cierre registrado"
  const reading = order.closingReading ? ` · ${order.closingReading}` : ""
  return `${formatDetailDate(order.closedAt || order.scheduledDate)}${reading}`
})
const planNextDueLabel = computed(() =>
  activePlanOrder.value
    ? "Se actualizará al cerrar la OT"
    : primaryMaintenancePlan.value?.nextLabel ||
      primaryMaintenancePlan.value?.remainingLabel ||
      "Sin cálculo disponible",
)
const additionalMaintenancePlans = computed(() =>
  props.selectedVehicleMaintenancePlans.filter(
    (plan) => plan.id !== primaryMaintenancePlan.value?.id,
  ),
)
const filteredAdditionalMaintenancePlans = computed(() => {
  const query = maintenancePlanSearch.value.trim().toLocaleLowerCase("es")

  return additionalMaintenancePlans.value.filter((plan) => {
    const matchesSearch =
      !query ||
      String(plan.name || "")
        .toLocaleLowerCase("es")
        .includes(query)
    const matchesStatus =
      maintenancePlanStatus.value === "all" || plan.status === maintenancePlanStatus.value
    return matchesSearch && matchesStatus
  })
})
const additionalMaintenanceEmptyTitle = computed(() =>
  additionalMaintenancePlans.value.length
    ? "No hay mantenciones para estos filtros"
    : "No hay otras mantenciones configuradas",
)
const additionalMaintenanceEmptyDescription = computed(() =>
  additionalMaintenancePlans.value.length
    ? "Cambia la busqueda o selecciona otro estado para ver resultados."
    : "Puedes agregar nuevas mantenciones al vehiculo para llevar un mejor control de sus servicios.",
)
const getMaintenancePlanProgress = (plan) => {
  const toNumber = (value) => Number(String(value || "").replace(/[^0-9]/g, "")) || 0
  const current = toNumber(plan?.actualLabel)
  const interval = toNumber(plan?.intervalLabel)
  return interval ? Math.min(Math.round((current / interval) * 100), 100) : 0
}

const startNewMaintenanceType = () => {
  openTypeMenu.value = ""
  selectedMaintenanceType.value = ""
  typeCatalogMode.value = "new"
  draft.value.name = ""
  draft.value.readingSourceLabel = "Odometro"
}
const startEditMaintenanceType = (type) => {
  selectedMaintenanceType.value = type
  typeCatalogMode.value = "edit"
  draft.value.name = type
  draft.value.readingSourceLabel = getMaintenanceTypeReadingSource(type)
  openTypeMenu.value = ""
}
const isCatalogSaveDisabled = computed(
  () =>
    !String(draft.value.name || "").trim() || !String(draft.value.readingSourceLabel || "").trim() ||
    props.maintenanceTypes.some((type) => type !== selectedMaintenanceType.value && type.trim().toLowerCase() === String(draft.value.name || '').trim().toLowerCase()),
)
const submitCatalogRow = () => {
  if (isCatalogSaveDisabled.value) return

  if (typeCatalogMode.value === "edit") {
    emit("update-maintenance-type", {
      currentName: selectedMaintenanceType.value,
      name: draft.value.name,
      readingSourceLabel: draft.value.readingSourceLabel,
    })
    typeCatalogMode.value = "empty"
    selectedMaintenanceType.value = ""
    draft.value.name = ""
    return
  }
  emit("submit")
}
/*
 * HACIA DONDE ABRE EL MENU (28-12-2026): se mide el espacio dentro de la tabla
 * (que se desplaza y recorta). Antes «las dos ultimas filas abren hacia
 * arriba», y con dos tipos las dos abrian hacia arriba, cortadas por la tabla.
 */
const typeMenuUp = ref(false)
const typeMenu = ref(null)
const toggleTypeMenu = async (type) => {
  openTypeMenu.value = openTypeMenu.value === type ? "" : type
  typeMenuUp.value = false
  if (!openTypeMenu.value) return
  await nextTick()
  const menu = Array.isArray(typeMenu.value) ? typeMenu.value[0] : typeMenu.value
  const caja = menu?.closest(".maintenance-types-table")?.getBoundingClientRect()
  const r = menu?.getBoundingClientRect()
  if (!caja || !r) return
  const encabezado = menu.closest(".maintenance-types-table")?.querySelector(".maintenance-types-table-header")?.getBoundingClientRect().height || 0
  const alto = r.height + 8
  const abajo = caja.bottom - r.top
  const arriba = r.top - 34 - (caja.top + encabezado)
  typeMenuUp.value = abajo < alto && arriba >= alto
}
const deleteMaintenanceType = (type) => {
  emit("delete-maintenance-type", type)
  openTypeMenu.value = ""
}
const cancelNewMaintenanceType = () => {
  typeCatalogMode.value = "empty"
  draft.value.name = ""
}
const selectTypeFromCatalog = (type) => {
  selectedMaintenanceType.value = type
  typeCatalogMode.value = "detail"
  draft.value.name = type
  draft.value.readingSourceLabel =
    type === "Permiso de circulacion" || type === "Revision tecnica"
      ? "Fecha/Hora"
      : type === "Filtro de combustible"
        ? "Horometro"
        : "Odometro"
}
const typeIntervalLabel = (type, index) => {
  if (type === "Revision tecnica" || type === "Permiso de circulacion") return "Cada 365 dias"
  if (type === "Revision de frenos") return "Cada 15.000 km"
  if (type === "Cambio de aceite y filtros") return "Cada 10.000 km"
  if (type === "Filtro de combustible") return "Cada 450 h"
  return `Intervalo ${index + 1}`
}
const typeVehicleCount = (type) =>
  props.maintenanceItems.filter((item) => item.type === type || item.nextJob === type).length

watch(
  () => [props.modalType, props.modalDraft?.editMode, props.modalDraft?.planId],
  ([modalType]) => {
    if (modalType === "maintenance") {
      maintenanceWizardStep.value = draft.value.editMode ? 2 : 1
    }
    if (modalType === "maintenance-type") {
      typeCatalogMode.value = "empty"
      selectedMaintenanceType.value = ""
      maintenanceTypeSearch.value = ""
      maintenanceTypeCriterionFilter.value = "all"
      openTypeMenu.value = ""
      draft.value.name = ""
      draft.value.readingSourceLabel = "Odometro"
    }
  },
)
const selectMaintenanceType = (type) => {
  if (props.modalType === 'maintenance' && isCreateMaintenanceTypeDisabled(type)) return
  if (draft.value.type === type) return
  if (draft.value.editMode && type === draft.value.originalType) {
    draft.value.type = type
    draft.value.name = type
    return
  }
  draft.value.type = type
  draft.value.name = type
  emit("sync-maintenance-type-draft")
}
const handleMaintenanceWizardPrimary = () => {
  if (maintenanceWizardStep.value > 1 && !isMaintenanceTargetValid.value) return
  if (maintenanceWizardStep.value < 2) {
    maintenanceWizardStep.value += 1
    return
  }
  emit("submit")
}
</script>
