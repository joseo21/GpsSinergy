<!--
  USUARIOS CON LOS ARCHIVOS DE SEBASTIÁN (la pantalla desde el 18-11-2026; la
  anterior lista se borró y `/usuarios-previa` redirige).

  Nuestra `UserManagementView` YA ERA su forma (paquete 6): la barra de
  filtros, el detalle en un cajón, el editor, y sus componentes de permisos y
  alcance, cinco de ellos idénticos a los suyos. Lo que se había alejado es la
  LISTA, y eso es lo que trajo la vista previa, tal cual: su
  `UserListPanel` (en `components/usuarios/`) con el orden, la vista en
  grilla, la columna Acciones --editar y ver detalle-- y sus páginas. El orden
  es el de su composable (`utils/usuarios/ordenDeUsuarios.js`).

  Lo que cambia sobre su lista, y nada más:
    la FUENTE DE DATOS   el rol, la empresa y los accesos de nuestra API; un
                         administrador de plataforma no tiene filas de acceso
                         y se nombra («Todas las empresas», «Todos»)
    la HORA en 24 h      el último ingreso que guarda la API
    los PERMISOS         «Editar» por fila con `users-edit`, y a un
                         administrador de plataforma solo lo edita otro (la
                         regla de la API)
    «Pendientes»         no se ofrece: la API no tiene ese estado
    la CAPA RESPONSIVA   sin barra horizontal y con Acciones a la vista
  Todo lo que guarda (alta, edición, suspender, permisos, roles, alcance por
  objetos) es lo de la pantalla actual, contra la API.

  La ven la cuenta de plataforma (`/usuarios`) y quien tiene `users-view` en
  su empresa (`/app/<empresa>/usuarios`).
-->
<template>
  <section
    class="usuarios-pantalla users-management-readable h-full min-h-0 overflow-hidden bg-[#f3f6fa] text-slate-900"
  >
    <!--
      PAQUETE 6 (11-11-2026): la forma del diseño de Sebastián -- una sola
      barra con los filtros y las acciones, y debajo la tabla con paginas.
      El titulo lo dice la cabecera de la aplicacion.
    -->
    <div class="usuarios-grilla grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-3 overflow-hidden p-3 sm:p-4">
      <UserFiltersBar
        :search-term="searchTerm"
        :selected-role="selectedRole"
        :selected-company="selectedCompany"
        :selected-status="selectedStatus"
        :selected-module="selectedModule"
        :company-filter-locked="companyFilterLocked"
        :roles="roles"
        :companies="companies"
        :modules="modules"
        @update:search-term="searchTerm = $event"
        @update:selected-role="selectedRole = $event"
        @update:selected-company="selectedCompany = $event"
        @update:selected-status="selectedStatus = $event"
        @update:selected-module="selectedModule = $event"
        @clear-filters="clearFilters"
      >
        <template #acciones>
          <button
            v-if="canManageUserPermissionsForRoute"
            type="button"
            class="inline-flex h-10 items-center justify-center rounded-lg border border-[#cfd8e6] bg-white px-4 text-[11px] font-black text-[#102372] transition hover:border-[#ff6600] hover:text-[#ff6600]"
            data-prueba="usuarios-roles"
            @click="showRoleManager = true"
          >
            Roles
          </button>

          <button
            v-if="canCreateUsersForRoute"
            type="button"
            class="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#ff6600] px-4 text-[11px] font-black text-white shadow-[0_8px_20px_rgba(255,102,0,0.18)] transition hover:bg-[#e65c00]"
            data-prueba="usuarios-nuevo"
            @click="handleOpenCreateUserModal"
          >
            <span class="text-[18px] font-medium leading-none">+</span>
            Nuevo usuario
          </button>
        </template>
      </UserFiltersBar>

      <UserListPanel
        :users="usuariosDeLaPagina"
        :total-users="filteredUsers.length"
        :accesses="accesses"
        :companies="companies"
        :roles="roles"
        :selected-company="selectedCompany"
        :selected-user-id="selectedUserId"
        :view-mode="userViewMode"
        :sort-key="userSortKey"
        :sort-direction="userSortDirection"
        :current-page="currentPage"
        :total-pages="totalPages"
        :page-size="pageSize"
        :can-edit-users="acciones.usuarioEditar"
        :can-edit-platform-admins="isPlatformAdmin"
        @select-user="handleSelectUser"
        @edit-user="handleEditUserFromCatalog"
        @clear-filters="clearFilters"
        @update:view-mode="userViewMode = $event"
        @update:sort-key="userSortKey = $event"
        @update:sort-direction="userSortDirection = $event"
        @previous-page="goToPage(currentPage - 1)"
        @next-page="goToPage(currentPage + 1)"
        @go-to-page="goToPage"
        @update:page-size="handlePageSizeChange"
      />
    </div>

    <!-- DRAWER DETALLE USUARIO -->
    <Teleport to="body">
      <div
        v-if="showUserDrawer"
        class="users-management-readable fixed inset-0 z-[4100]"
        role="dialog"
        aria-modal="true"
      >
        <!-- FONDO -->
        <button
          type="button"
          class="absolute inset-0 cursor-default bg-slate-950/30"
          aria-label="Cerrar detalle de usuario"
          data-prueba="usuario-fondo"
          @click="closeUserDrawer({ fuera: true })"
        ></button>

        <!-- PANEL -->
        <aside
          class="absolute inset-y-0 right-0 flex w-full max-w-[920px] flex-col bg-[#f3f6fa] shadow-[-16px_0_50px_rgba(15,23,42,0.18)]"
        >
          <!-- CABECERA DRAWER -->
          <div
            class="flex min-h-[58px] shrink-0 items-center justify-between border-b border-[#d8dee8] bg-white px-4"
          >
            <div class="min-w-0">
              <p class="text-[9px] font-black uppercase tracking-[0.12em] text-slate-400">
                Gestión de usuario
              </p>

              <p class="mt-0.5 truncate text-[11px] font-black text-[#102372]">
                {{ selectedUserDrawerName }}
              </p>
            </div>

            <button
              type="button"
              class="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#d8dee8] bg-white text-[20px] font-light leading-none text-slate-400 transition hover:border-[#102372] hover:text-[#102372]"
              aria-label="Cerrar"
              data-prueba="usuario-cerrar"
              @click="closeUserDrawer()"
            >
              ×
            </button>
          </div>

          <!-- DETALLE ACTUAL -->
          <div class="min-h-0 flex-1 overflow-hidden p-3">
            <UserAccessDetail
              :user="selectedUser"
              :accesses="selectedUserAccesses"
              :applications="applications"
              :companies="companies"
              :modules="modules"
              :module-functions="moduleFunctions"
              :permissions="permissions"
              :scopes="scopes"
              :roles="roles"
              :assets="assets"
              :asset-tags="assetTags"
              :can-impersonate="canImpersonateSelectedUser"
              :can-edit-users="canEditUsersForRoute"
              :can-manage-user-permissions="canManageSelectedUserPermissionsForRoute"
              :scopable-objects="scopableObjects"
              :scope-items-by-object="scopeItemsByObject"
              :dirty-access-ids="dirtyAccessIds"
              :saving-access-id="savingAccessId || ''"
              :permissions-save-error="saveError"
              :status-error="errorDeEstado"
              :motivo-sin-estado="motivoSinEstado"
              :accesos-error="errorDeAccesos"
              :agregando-acceso="agregandoAcceso"
              :bloqueo="bloqueoDelSeleccionado"
              :desbloqueando="Boolean(desbloqueando) && desbloqueando === String(selectedUser?.id || '')"
              :error-de-desbloqueo="errorDeDesbloqueo"
              @impersonate-user="handleImpersonateSelectedUser"
              @edit-user="handleOpenEditUserModal"
              @toggle-user-status="handleToggleSelectedUserStatus"
              @unlock-user="desbloquearCuenta(selectedUser?.id)"
              @add-application-access="handleAddApplicationAccess"
              @update-access-role="handleUpdateAccessRole"
              @toggle-access-status="handleToggleAccessStatus"
              @remove-application-access="handleRemoveApplicationAccess"
              @toggle-module-access="handleToggleModuleAccess"
              @toggle-function-access="handleToggleFunctionAccess"
              @toggle-permission="handleTogglePermission"
              @update-operational-scope="handleUpdateOperationalScope"
              @toggle-scope-asset="handleToggleScopeAsset"
              @toggle-scope-asset-tag="handleToggleScopeAssetTag"
              @save-access-permissions="handleSaveAccessPermissions"
              @discard-access-changes="handleDiscardAccessChanges"
              @save-as-role="handleSaveAsRole"
              @update-object-scope-type="handleUpdateObjectScopeType"
              @toggle-object-scope-item="handleToggleObjectScopeItem"
            />
          </div>
        </aside>
      </div>
    </Teleport>

    <!-- ENCIMA DEL DETALLE (30-12-2026, pendiente 0c12e6cf): el detalle va al
         `body` en la capa 4100, asi que el editor tambien va al `body` y en
         4200 (`capa`): se ve entero, su fondo tapa el detalle y al cerrarlo
         queda el detalle del mismo usuario. -->
    <Teleport to="body">
    <UserEditorModal
      v-if="showEditorModal"
      :capa="4200"
      :model-value="showEditorModal"
      :mode="editorMode"
      :draft-user="draftUser"
      :roles="roles"
      :companies="companies"
      :users="users"
      :empresa-fija="Boolean(routeCompanyId)"
      :puede-cambiar-estado="!motivoSinEstado || editorMode === 'create'"
      :motivo-sin-estado="motivoSinEstado"
      :guardando="guardandoUsuario"
      :error="errorDeUsuario"
      @update:draft-user="updateDraftUser"
      @close="closeEditorModal"
      @save="handleSaveUserFromModal"
    />
    </Teleport>

    <QuitarAccesoModal
      :abierto="Boolean(accesoAQuitar)"
      :persona="selectedUser?.name || selectedUser?.email || ''"
      :empresa="nombreDeEmpresaAQuitar"
      :pedir-consecuencias="pedirConsecuenciasDeQuitar"
      :quitar="quitarAccesoElegido"
      :puede-suspender="canEditUsersForRoute && !motivoSinEstado && selectedUser?.status === 'active'"
      @cerrar="accesoAQuitar = null"
      @suspender="handleToggleSelectedUserStatus"
    />

    <RoleManagerModal
      v-if="showRoleManager"
      v-model="showRoleManager"
      :roles="manageableRoleRecords"
      :accesses="accesses"
      :modules="modules"
      :module-functions="moduleFunctions"
      :permissions="permissions"
      :company-id="routeCompanyId"
      :is-platform-admin="isPlatformAdmin"
      @create-role="handleCreateRole"
      @update-role="handleUpdateRole"
      @delete-role="handleDeleteRole"
    />
  </section>
</template>

<script setup>
import { idDeGeocerca, idDeGrupoDeGeocercas } from "../utils/ids.js"
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"

import UserAccessDetail from "../components/users/UserAccessDetail.vue"
import QuitarAccesoModal from "../components/users/QuitarAccesoModal.vue"
import { preguntarDescartar } from "../directives/descarteDeCambios.js"
import { rolPorDefecto } from "../utils/usuarios/rolesDeEmpresa.js"
import UserFiltersBar from "../components/users/UserFiltersBar.vue"
import UserListPanel from "../components/usuarios/UserListPanel.vue"
import { useBloqueosDeCuentas } from "../composables/usuarios/useBloqueosDeCuentas.js"
const RoleManagerModal = defineAsyncComponent(
  () => import("../components/users/RoleManagerModal.vue"),
)

import { useAccionesPermitidas } from "../composables/auth/useAccionesPermitidas.js"
import { useAuthSession } from "../composables/auth/useAuthSession.js"
import { createApiAssetTagsAdapter } from "../services/activos/apiAssetTagsAdapter.js"
import { asegurarRoles, createApiRolesAdapter } from "../services/users/apiRolesAdapter.js"
import {
  asegurarObjetosAcotables,
  createApiScopableObjectsAdapter,
} from "../services/users/apiScopableObjectsAdapter.js"
import { useGeofences } from "../composables/activos/geocercas/useGeofences.js"
import { useAssetVehicleGroupManagement } from "../composables/activos/fleet/useAssetVehicleGroupManagement.js"
import { useReportTemplates } from "../composables/reports/useReportTemplates.js"
import { useReglasEvento } from "../composables/reports/useReglasEvento.js"
import { createApiReportsAdapter } from "../services/reports/apiReportsAdapter.js"
import { preloadWhenIdle } from "../composables/ui/useIdlePreload.js"
import { useUserAccessManagement } from "../composables/users/useUserAccessManagement.js"
import {
  TAMANO_DE_PAGINA,
  contextoDeOrden,
  ordenarUsuarios,
  paginaDe,
  paginasDe,
} from "../utils/usuarios/ordenDeUsuarios.js"

const loadUserEditorModal = () => import("../components/users/UserEditorModal.vue")

const UserEditorModal = defineAsyncComponent(loadUserEditorModal)

const route = useRoute()
const router = useRouter()

const {
  canImpersonateUser,
  currentUser,
  isPlatformAdmin,
  startImpersonation,
  defaultAuthenticatedRoute,
} = useAuthSession()
const { assetTags } = createApiAssetTagsAdapter()
/*
 * Los roles del gestor salen de /api/roles y no del catalogo del acceso:
 * ese trae solo id y nombre, y el editor necesita ademas que permisos da
 * cada uno. Se renombra porque `roles` ya esta tomado mas abajo.
 */
const { roles: manageableRoleRecords, createRole, updateRole, deleteRole } = createApiRolesAdapter()

const { scopableObjects } = createApiScopableObjectsAdapter()

// Los roles y el catalogo de lo acotable se piden una vez por sesion.
asegurarRoles()
asegurarObjetosAcotables()

const showUserDrawer = ref(false)

// DESBLOQUEAR A MANO (17-12-2026): solo la cuenta de plataforma, solo con la
// cuenta bloqueada. Se pregunta al abrir la pantalla y al abrir un usuario.
const {
  bloqueoDe,
  cargar: cargarBloqueos,
  desbloquear: desbloquearCuenta,
  desbloqueando,
  error: errorDeDesbloqueo,
} = useBloqueosDeCuentas(isPlatformAdmin)
watch(showUserDrawer, (abierto) => {
  if (abierto) cargarBloqueos()
})

const routeCompanyId = computed(() => {
  return route.params.empresaId || null
})

const {
  users,
  accesses,
  companies,
  applications,
  modules,
  moduleFunctions,
  permissions,
  scopes,
  roles,
  assets,

  searchTerm,
  selectedRole,
  selectedCompany,
  selectedStatus,
  selectedModule,
  companyFilterLocked,

  selectedUserId,
  selectedUser,
  selectedUserAccesses,
  filteredUsers,

  showEditorModal,
  editorMode,
  draftUser,
  selectedUserIsPlatformAdmin,
  guardandoUsuario,
  errorDeUsuario,
  errorDeEstado,

  selectUser,
  clearFilters,

  openCreateUserModal,
  openEditUserModal,
  closeEditorModal,
  saveUserFromModal,

  toggleSelectedUserStatus,
  addApplicationAccess,
  removeApplicationAccess,
  accessConsequences,
  updateAccessRole,
  toggleModuleAccess,
  toggleFunctionAccess,
  togglePermission,
  updateOperationalScope,
  toggleScopeAsset,
  toggleScopeAssetTag,

  dirtyAccessIds,
  savingAccessId,
  saveError,
  saveAccessPermissions,
  discardAccessChanges,
  updateObjectScopeType,
  toggleObjectScopeItem,
} = useUserAccessManagement({
  routeCompanyId,
  assetTags,
})

/*
 * VAN DESPUES DE `useUserAccessManagement` Y NO ANTES (11-11-2026): leen
 * `routeCompanyId` y `assets`, que se declaran arriba de aca. Hasta esta
 * fecha estaban antes, y un `const` leido antes de su declaracion revienta
 * el setup entero (TDZ): la pantalla de Usuarios quedaba EN BLANCO para
 * todos, en produccion, desde el 10-09-2026. Ni el lint ni el build lo
 * ven; lo vio `administracion.mjs` al montar la pantalla con datos.
 */
/*
 * Las listas para elegir "cuales". Salen de los mismos adaptadores que
 * usan Activos y Reportes: si se pidieran aparte, el selector mostraria
 * una foto vieja de lo que hay.
 *
 * Las plantillas de fabrica no tienen id numerico ni fila en la base;
 * su id es el del catalogo ("daily-itinerary"), que es exactamente lo
 * que se guarda como item del alcance.
 */
const { geofences, geofenceGroups } = useGeofences({ companyId: routeCompanyId })
const { managedVehicleGroups } = useAssetVehicleGroupManagement({
  contextId: routeCompanyId,
  availableActivos: assets,
})
const { reportTemplates } = useReportTemplates()
const { reglasDeEvento } = useReglasEvento()
const { programaciones: reportSchedules } = createApiReportsAdapter()

const scopeItemsByObject = computed(() => {
  const porNombre = (primero, segundo) => {
    return String(primero.name).localeCompare(String(segundo.name), "es")
  }

  /*
   * EL ID QUE SE CONCEDE ES EL NUMERICO, no el del adaptador.
   *
   * Encontrado el 28-10-2026 al mudar el alcance de grupos al id: esto
   * mandaba `geocerca.id`, que es `"geofence-3"`, y el servidor compara
   * contra `g.id::text`, que es `"3"` --`geocerca_visible` lo hace así
   * desde la 0008--. O sea que **una concesión de geocercas
   * seleccionadas no alcanzaba ninguna**: el usuario no veía NINGUNA
   * geocerca y nada lo explicaba.
   *
   * Es el mismo error que el del itinerario y el del panel de señales
   * --el id del activo es `asset-N`, el del dispositivo es el número-- y
   * acá estaba en el único lugar donde el frontend vuelve a armar el id.
   * Era LATENTE: al 28-10-2026 no hay ninguna concesión por objeto en
   * toda la base, así que nadie lo sufrió. Falla cerrado.
   */
  const geocercas = (geofences.value || []).map((geocerca) => ({
    id: idDeGeocerca(geocerca),
    name: geocerca.name || geocerca.nombre || `Geocerca ${geocerca.id}`,
  }))

  /*
   * LOS GRUPOS SE CONCEDEN POR ID desde la 0057. Iban por NOMBRE, y la
   * 0008 lo decidió así con razón: un grupo podía ser una fila de
   * `geofence_groups` o existir sólo porque alguna geocerca lo nombraba,
   * y el nombre era lo único que las dos formas tenían.
   *
   * LA 0056 SACÓ ESA AMBIGÜEDAD --todos son filas-- y dejó la asimetría
   * que el nombre no puede expresar: **una geocerca puede estar en
   * VARIOS grupos**, y el espejo `group_name` nombra uno solo. Ahora la
   * geocerca es visible si el usuario tiene permiso en CUALQUIERA de
   * sus grupos, y eso se decide por id.
   *
   * SALEN DE LA LISTA DE GRUPOS y no de los nombres que las geocercas
   * mencionan: un grupo recién creado y todavía vacío también se puede
   * conceder, y antes no aparecía hasta que alguien le pusiera una
   * geocerca adentro.
   */
  const grupos = (geofenceGroups.value || [])
    .filter((grupo) => Number.isFinite(Number(grupo.groupId)))
    .map((grupo) => ({ id: idDeGrupoDeGeocercas(grupo), name: grupo.name }))

  return {
    "vehicle-groups": (managedVehicleGroups.value || [])
      .map((grupo) => ({ id: String(grupo.id), name: grupo.name }))
      .sort(porNombre),
    "asset-tags": (assetTags.value || [])
      .map((etiqueta) => ({ id: String(etiqueta.id), name: etiqueta.name }))
      .sort(porNombre),
    geofences: geocercas.sort(porNombre),
    "geofence-groups": grupos.sort(porNombre),
    "report-templates": (reportTemplates.value || [])
      .map((plantilla) => ({ id: String(plantilla.id), name: plantilla.name }))
      .sort(porNombre),
    "report-event-rules": (reglasDeEvento.value || [])
      .map((regla) => ({ id: String(regla.id), name: regla.nombre || regla.id }))
      .sort(porNombre),
    "report-schedules": (reportSchedules.value || [])
      .map((programacion) => ({
        id: String(programacion.id),
        name: programacion.name || `Programación ${programacion.id}`,
      }))
      .sort(porNombre),
  }
})


const selectedUserDrawerName = computed(() => {
  return (
    selectedUser.value?.name ||
    selectedUser.value?.username ||
    selectedUser.value?.email ||
    "Detalle del usuario"
  )
})

const lockBodyScroll = () => {
  if (typeof document === "undefined") return

  document.body.style.overflow = "hidden"
}

const unlockBodyScroll = () => {
  if (typeof document === "undefined") return

  document.body.style.overflow = ""
}

const openUserDrawer = () => {
  if (!selectedUser.value) return

  showUserDrawer.value = true
}

/*
 * LA MISMA REGLA QUE LOS CUADROS (v-cuadro, 29-12-2026, pendiente 827d1c75):
 * con permisos sin guardar, un clic afuera o Escape NO cierran, y la X
 * pregunta «¿Descartar los cambios?». Hasta esa fecha un clic en el fondo
 * cerraba el detalle y los ajustes de permisos se perdian sin aviso.
 */
const cambiosSinGuardar = computed(() => (dirtyAccessIds.value || []).length > 0)
const closeUserDrawer = async ({ fuera = false } = {}) => {
  if (cambiosSinGuardar.value) {
    if (fuera) return
    if (!(await preguntarDescartar())) return
    await discardAccessChanges()
  }
  showUserDrawer.value = false
}

const handleSelectUser = (userId) => {
  selectUser(userId)

  if (!selectedUser.value) return

  openUserDrawer()
}

/*
 * LO QUE ABRE LA BARRA DE BUSQUEDA GLOBAL (11-12-2026): `?usuario=<id>` abre
 * la ficha de ESE usuario cuando la lista cargo (una vez), y `?buscar=`
 * deja la lista filtrada por ese texto.
 */
watch(
  () => route.query.buscar,
  (q) => {
    if (q) searchTerm.value = String(q)
  },
  { immediate: true },
)
let usuarioDeRutaAbierto = ""
watch(
  () => [route.query.usuario, (users.value || []).length],
  ([id]) => {
    if (!id || usuarioDeRutaAbierto === String(id)) return
    if (!(users.value || []).some((u) => String(u.id) === String(id))) return
    usuarioDeRutaAbierto = String(id)
    handleSelectUser(String(id))
  },
  { immediate: true },
)

const handleDrawerKeydown = (event) => {
  if (event.key === "Escape" && showUserDrawer.value && !showEditorModal.value) {
    closeUserDrawer({ fuera: true })
  }
}

/*
 * QUE SE MUESTRA SEGUN PERMISO (paquete 6, 11-11-2026), con la misma
 * tabla que el resto de las pantallas: lo que la API rechazaria no se
 * ofrece. Y la tercera condicion es de la PERSONA y no del permiso:
 * a un administrador de plataforma solo lo edita otro administrador de
 * plataforma. La API todavia no lo exige (ver `docs/pendientes-software.md`,
 * «editar a un administrador de plataforma»): esconderlo aca no es el
 * candado, pero que la pantalla no lo ofrezca es lo minimo.
 */
const acciones = useAccionesPermitidas(routeCompanyId)

const canCreateUsersForRoute = computed(() => acciones.value.usuarioCrear)

const elegidoEsIntocable = computed(() => {
  return selectedUserIsPlatformAdmin.value && !isPlatformAdmin.value
})

const canEditUsersForRoute = computed(() => acciones.value.usuarioEditar && !elegidoEsIntocable.value)

const canManageUserPermissionsForRoute = computed(() => acciones.value.usuarioPermisos)

const canManageSelectedUserPermissionsForRoute = computed(() => {
  return canManageUserPermissionsForRoute.value && !selectedUserIsPlatformAdmin.value
})

const canImpersonateSelectedUser = computed(() => {
  return canImpersonateUser(selectedUser.value?.id)
})

const esUnoMismo = computed(() => String(selectedUser.value?.id) === String(currentUser.value?.id))

const motivoSinEstado = computed(() => {
  if (selectedUserIsPlatformAdmin.value) return "Un administrador de plataforma no se suspende."
  if (esUnoMismo.value) return "No podés suspender tu propia cuenta."
  return ""
})

/*
 * EL ALTA NACE CON LA EMPRESA DE LA PANTALLA, o la unica que haya. El
 * rol no se presupone: elegirlo es justamente la decision del alta.
 */
const handleOpenCreateUserModal = () => {
  if (!canCreateUsersForRoute.value) return

  const empresa =
    routeCompanyId.value ||
    (selectedCompany.value !== "all" ? selectedCompany.value : "") ||
    (companies.value.length === 1 ? companies.value[0].id : "")

  openCreateUserModal({ companyId: empresa || "" })
}

const handleOpenEditUserModal = () => {
  if (!canEditUsersForRoute.value) return

  openEditUserModal()
}

// «Editar» desde la fila, como en su diseño: elige a la persona y abre el
// editor, con la MISMA regla que el botón del detalle.
const handleEditUserFromCatalog = (userId) => {
  selectUser(userId)
  handleOpenEditUserModal()
}

// EL ORDEN, LA VISTA Y LAS PAGINAS de su lista (`ordenDeUsuarios.js`).
const userViewMode = ref("list")
const userSortKey = ref("name")
const userSortDirection = ref("asc")
const currentPage = ref(1)
const pageSize = ref(TAMANO_DE_PAGINA)

const usuariosOrdenados = computed(() =>
  ordenarUsuarios(filteredUsers.value, {
    clave: userSortKey.value,
    direccion: userSortDirection.value,
    ...contextoDeOrden({ accesses: accesses.value, roles: roles.value, companies: companies.value }),
  }),
)
const totalPages = computed(() => paginasDe(usuariosOrdenados.value.length, pageSize.value))
const usuariosDeLaPagina = computed(() =>
  paginaDe(usuariosOrdenados.value, currentPage.value, pageSize.value),
)

const goToPage = (pagina) => {
  currentPage.value = Math.min(Math.max(Number(pagina) || 1, 1), totalPages.value)
}

const handlePageSizeChange = (tamano) => {
  pageSize.value = Number(tamano) || TAMANO_DE_PAGINA
  goToPage(1)
}

// Cambiar el filtro o el orden vuelve a la primera pagina, como en su diseño.
// Mira los FILTROS y no la lista: recargar los datos despues de guardar no
// tiene que sacar a nadie de la pagina en la que estaba.
watch([searchTerm, selectedRole, selectedCompany, selectedStatus, selectedModule, userSortKey, userSortDirection], () => {
  currentPage.value = 1
})

const handleSaveUserFromModal = async () => {
  if (editorMode.value === "create" && !canCreateUsersForRoute.value) return
  if (editorMode.value === "edit" && !canEditUsersForRoute.value) return

  await saveUserFromModal()
}

const handleToggleSelectedUserStatus = () => {
  if (!canEditUsersForRoute.value || motivoSinEstado.value) return

  return toggleSelectedUserStatus()
}

/*
 * AGREGAR Y QUITAR EL ACCESO A UNA EMPRESA (multiempresa, 23-12-2026). Hasta
 * esa fecha no tenian endpoint y se mostraban deshabilitados. Agregar espera
 * la respuesta y, si la API rechaza, lo dice en la pestaña; quitar pasa por
 * una confirmacion que cuenta lo que implica. APAGAR un acceso sigue sin
 * endpoint: se quita, o se suspende al usuario.
 */
const errorDeAccesos = ref("")
const agregandoAcceso = ref(false)
const accesoAQuitar = ref(null)
watch(() => selectedUser.value?.id, () => {
  errorDeAccesos.value = ""
  accesoAQuitar.value = null
})

const handleAddApplicationAccess = async (applicationId) => {
  if (!canManageSelectedUserPermissionsForRoute.value) return
  errorDeAccesos.value = ""
  agregandoAcceso.value = true
  try {
    await addApplicationAccess(applicationId, rolPorDefecto(roles.value))
  } catch (e) {
    errorDeAccesos.value = e?.message || "No se pudo agregar el acceso."
  } finally {
    agregandoAcceso.value = false
  }
}

const handleRemoveApplicationAccess = (accessId) => {
  if (!canManageSelectedUserPermissionsForRoute.value) return
  errorDeAccesos.value = ""
  accesoAQuitar.value = selectedUserAccesses.value.find((a) => String(a.id) === String(accessId)) || null
}

// El nombre sale del catalogo: los accesos de otra persona no lo traen.
const nombreDeEmpresaAQuitar = computed(() => {
  const id = String(accesoAQuitar.value?.companyId || "")
  return companies.value.find((c) => String(c.id) === id)?.name || accesoAQuitar.value?.companyName || id
})

const pedirConsecuenciasDeQuitar = () =>
  accessConsequences(selectedUser.value?.id, accesoAQuitar.value?.companyId)

const quitarAccesoElegido = () => removeApplicationAccess(accesoAQuitar.value?.id)

const handleToggleAccessStatus = () => {}

const showRoleManager = ref(false)

const conResultado = async (accion, control) => {
  try {
    const resultado = await accion()

    control?.resolve?.(resultado)

    return resultado
  } catch (e) {
    control?.reject?.(e)

    throw e
  }
}

const handleCreateRole = (datos, control) => {
  if (!canManageUserPermissionsForRoute.value) return

  return conResultado(() => createRole(datos), control).catch(() => {})
}

const handleUpdateRole = (roleId, cambios, control) => {
  if (!canManageUserPermissionsForRoute.value) return

  return conResultado(() => updateRole(roleId, cambios), control).catch(() => {})
}

const handleDeleteRole = (roleId, control) => {
  if (!canManageUserPermissionsForRoute.value) return

  return conResultado(() => deleteRole(roleId), control).catch(() => {})
}

/* El auditado lo hace el servidor: aca no se deja rastro local. */
const handleSaveAccessPermissions = async (accessId) => {
  if (!canManageSelectedUserPermissionsForRoute.value) return

  await saveAccessPermissions(accessId)
}

const handleUpdateObjectScopeType = (accessId, objectId, scopeType) => {
  if (!canManageSelectedUserPermissionsForRoute.value) return

  updateObjectScopeType(accessId, objectId, scopeType)
}

const handleToggleObjectScopeItem = (accessId, objectId, itemId) => {
  if (!canManageSelectedUserPermissionsForRoute.value) return

  toggleObjectScopeItem(accessId, objectId, itemId)
}

const handleDiscardAccessChanges = async () => {
  await discardAccessChanges()
}

/*
 * "Guardar como rol nuevo": toma la matriz tal como quedo y la deja como
 * un rol de la empresa, para no repetir el mismo ajuste usuario por
 * usuario.
 */
const handleSaveAsRole = async (accessId) => {
  if (!canManageSelectedUserPermissionsForRoute.value) return

  const access = accesses.value.find((item) => String(item.id) === String(accessId))

  if (!access) return

  const nombre = window.prompt("Nombre del rol nuevo", "")

  if (!nombre || !nombre.trim()) return

  try {
    await createRole({
      name: nombre.trim(),
      description: "Creado desde los permisos de un usuario",
      companyId: access.companyId,
      functions: (access.functions || [])
        .filter((funcion) => funcion.enabled !== false)
        .map((funcion) => ({
          functionId: funcion.functionId,
          permissions: funcion.permissions || {},
        })),
    })
  } catch (e) {
    window.alert(e.message || "No se pudo crear el rol")
  }
}

/*
 * EL ROL VIAJA POR EL PATCH DEL USUARIO, que la API aplica a SU PRIMER
 * acceso. Con una sola empresa (todos los usuarios de produccion al
 * 11-11-2026) es el acceso correcto; con varias podria ser otro, asi que
 * ahi se muestra sin poder cambiarse.
 */
const handleUpdateAccessRole = (accessId, roleId) => {
  if (!canManageSelectedUserPermissionsForRoute.value) return

  updateAccessRole(accessId, roleId)
}

const pasarSiPuede = (fn) => (...args) => {
  if (!canManageSelectedUserPermissionsForRoute.value) return

  fn(...args)
}

const handleToggleModuleAccess = pasarSiPuede(toggleModuleAccess)
const handleToggleFunctionAccess = pasarSiPuede(toggleFunctionAccess)
const handleTogglePermission = pasarSiPuede(togglePermission)
const handleUpdateOperationalScope = pasarSiPuede(updateOperationalScope)
const handleToggleScopeAsset = pasarSiPuede(toggleScopeAsset)
const handleToggleScopeAssetTag = pasarSiPuede(toggleScopeAssetTag)

const handleImpersonateSelectedUser = async () => {
  if (!selectedUser.value) return

  const result = startImpersonation(selectedUser.value.id, route.fullPath)

  if (!result.ok) return

  await router.replace(defaultAuthenticatedRoute.value)
}

const updateDraftUser = (nextDraftUser) => {
  draftUser.value = nextDraftUser
}

watch(showUserDrawer, (isOpen) => {
  if (isOpen) {
    lockBodyScroll()
    return
  }

  unlockBodyScroll()
})

onMounted(() => {
  preloadWhenIdle([loadUserEditorModal])
  cargarBloqueos()

  if (typeof window !== "undefined") {
    window.addEventListener("keydown", handleDrawerKeydown)
  }
})

const bloqueoDelSeleccionado = computed(() => (isPlatformAdmin.value ? bloqueoDe(selectedUser.value?.id) : null))

onBeforeUnmount(() => {
  unlockBodyScroll()

  if (typeof window !== "undefined") {
    window.removeEventListener("keydown", handleDrawerKeydown)
  }
})
</script>

<style scoped>
/*
 * CON POCO ALTO SE DESPLAZA LA PAGINA (zoom de Windows al 150 %: 911 x 512):
 * repartido el alto, la lista quedaba con fila y media. Igual que Auditoria.
 */
@media (max-height: 640px) {
  .usuarios-pantalla {
    overflow-y: auto;
  }
  .usuarios-pantalla > .usuarios-grilla {
    height: auto;
    min-height: 100%;
    grid-template-rows: auto max(500px, 85vh);
  }
}

.users-management-readable :deep(.text-\[8px\]) {
  font-size: 10px !important;
  line-height: 1rem !important;
}

.users-management-readable :deep(.text-\[9px\]) {
  font-size: 11px !important;
  line-height: 1rem !important;
}

.users-management-readable :deep(.text-\[10px\]) {
  font-size: 12px !important;
  line-height: 1.1rem !important;
}

.users-management-readable :deep(.text-\[11px\]),
.users-management-readable :deep(.text-xs) {
  font-size: 13px !important;
  line-height: 1.25rem !important;
}

.users-management-readable :deep(.text-\[12px\]) {
  font-size: 14px !important;
  line-height: 1.35rem !important;
}

.users-management-readable :deep(.text-\[13px\]),
.users-management-readable :deep(.text-sm) {
  font-size: 15px !important;
  line-height: 1.45rem !important;
}

.users-management-readable :deep(.text-\[14px\]) {
  font-size: 16px !important;
  line-height: 1.45rem !important;
}

.users-management-readable :deep(.text-\[15px\]) {
  font-size: 17px !important;
  line-height: 1.5rem !important;
}

.users-management-readable :deep(.text-\[17px\]) {
  font-size: 19px !important;
  line-height: 1.55rem !important;
}

.users-management-readable :deep(.text-\[18px\]) {
  font-size: 20px !important;
  line-height: 1.7rem !important;
}
</style>
