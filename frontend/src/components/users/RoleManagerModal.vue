<template>
  <div>
    <Teleport to="body">
      <div
        v-if="modelValue"
        class="fixed inset-0 z-[2130] flex items-end justify-center bg-slate-950/55 p-2 sm:items-center sm:p-4"
        v-cuadro="{ cerrar: closeModal, conCambios: () => hayCambiosDeRol }"
      >
        <section
          data-sin-cambios
          class="flex max-h-[calc(100vh-16px)] w-full max-w-[1080px] flex-col overflow-hidden rounded-t-xl bg-white shadow-[0_24px_80px_rgba(15,23,42,0.34)] sm:max-h-[calc(100vh-32px)] sm:rounded-xl"
        >
          <header class="shrink-0 border-b border-white/10 bg-[#102372] px-4 py-3">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <p class="text-[10px] font-black uppercase tracking-[0.16em] text-white/55">
                  Usuarios
                </p>

                <h2 class="mt-0.5 truncate text-[15px] font-black text-white">Roles y permisos</h2>
              </div>

              <button
                type="button"
                class="rounded-lg px-2 py-1 text-[18px] font-black leading-none text-white/65 transition hover:bg-white/10 hover:text-white"
                data-cerrar-cuadro @click="closeModal"
              >
                x
              </button>
            </div>
          </header>

          <div class="grid min-h-0 flex-1 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
            <!-- ===================================================== -->
            <!-- LISTA DE ROLES                                        -->
            <!-- ===================================================== -->
            <aside class="flex min-h-0 flex-col border-r border-[#d8dee8] bg-[#f6f8fb]">
              <div class="shrink-0 border-b border-[#d8dee8] p-3">
                <button
                  type="button"
                  class="h-9 w-full rounded-lg bg-[#ff6600] px-4 text-[10px] font-black uppercase tracking-[0.08em] text-white transition hover:bg-[#e65c00]"
                  @click="startNewRole"
                >
                  Rol nuevo
                </button>
              </div>

              <div class="min-h-0 flex-1 overflow-auto p-2">
                <button
                  v-for="role in sortedRoles"
                  :key="role.id"
                  type="button"
                  class="mb-2 block w-full rounded-lg border px-3 py-2 text-left transition"
                  :class="
                    String(role.id) === String(selectedRoleId)
                      ? 'border-[#ff6600] bg-white shadow-sm'
                      : 'border-[#d8dee8] bg-white hover:border-[#ff6600]/50'
                  "
                  @click="selectRole(role.id)"
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="truncate text-[12px] font-black text-[#102372]">
                      {{ role.name }}
                    </span>

                    <span
                      class="shrink-0 rounded px-1.5 py-0.5 text-[9px] font-black uppercase tracking-[0.06em]"
                      :class="originBadgeClass(role)"
                    >
                      {{ originLabel(role) }}
                    </span>
                  </div>

                  <p class="mt-1 text-[10px] font-bold text-slate-500">
                    {{ permissionCount(role) }} permisos · {{ usageLabel(role) }}
                  </p>
                </button>
              </div>
            </aside>

            <!-- ===================================================== -->
            <!-- EDITOR                                                -->
            <!-- ===================================================== -->
            <div class="flex min-h-0 flex-col">
              <div v-if="!draft" class="flex flex-1 items-center justify-center p-6">
                <p class="max-w-[320px] text-center text-[12px] font-bold text-slate-500">
                  Elegí un rol para ver qué permisos da, o creá uno nuevo.
                </p>
              </div>

              <template v-else>
                <div class="shrink-0 border-b border-[#d8dee8] bg-white p-3">
                  <div class="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
                    <label class="min-w-0">
                      <span
                        class="mb-1 block text-[9px] font-black uppercase tracking-[0.1em] text-slate-500"
                      >
                        Nombre
                      </span>

                      <input
                        v-model="draft.name"
                        type="text"
                        :disabled="!canEditDraft"
                        class="h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] disabled:bg-slate-50 disabled:text-slate-400"
                        placeholder="Nombre del rol"
                      />
                    </label>

                    <label class="min-w-0">
                      <span
                        class="mb-1 block text-[9px] font-black uppercase tracking-[0.1em] text-slate-500"
                      >
                        Descripción
                      </span>

                      <input
                        v-model="draft.description"
                        type="text"
                        :disabled="!canEditDraft"
                        class="h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600] disabled:bg-slate-50 disabled:text-slate-400"
                        placeholder="Para qué sirve este rol"
                      />
                    </label>
                  </div>

                  <!--
                    Un rol de fabrica es de solo lectura a proposito: si
                    se pudiera dejar Administrador sin permisos, alguien
                    se cerraria la puerta a si mismo.
                  -->
                  <p
                    v-if="!canEditDraft"
                    class="mt-2 rounded-lg border border-[#cfd8e6] bg-[#f6f8fb] px-3 py-2 text-[10px] font-bold text-slate-600"
                  >
                    {{ readOnlyReason }}
                  </p>
                </div>

                <div class="min-h-0 flex-1 overflow-auto bg-[#f6f8fb] p-3">
                  <UserModulePermissionGrid
                    :access="draft.matrix"
                    :modules="modules"
                    :module-functions="moduleFunctions"
                    :permissions="permissions"
                    :can-manage-user-permissions="canEditDraft"
                    @toggle-module-access="handleToggleModule"
                    @toggle-function-access="handleToggleFunction"
                    @toggle-permission="handleTogglePermission"
                  />
                </div>

                <footer
                  class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#d8dee8] bg-white px-3 py-2.5"
                >
                  <p v-if="feedback" class="text-[10px] font-bold" :class="feedbackClass">
                    {{ feedback }}
                  </p>

                  <p v-else class="text-[10px] font-bold text-slate-500">
                    {{ draftPermissionCount }} permisos seleccionados
                  </p>

                  <div class="flex flex-wrap items-center gap-2">
                    <button
                      v-if="selectedRole"
                      type="button"
                      class="h-9 rounded-lg border border-[#cfd8e6] bg-white px-4 text-[11px] font-black text-[#102372] transition hover:border-[#ff6600] disabled:opacity-50"
                      :disabled="isBusy"
                      @click="duplicateSelectedRole"
                    >
                      Duplicar
                    </button>

                    <button
                      v-if="canDeleteSelected"
                      type="button"
                      class="h-9 rounded-lg border border-red-200 bg-white px-4 text-[11px] font-black text-red-700 transition hover:border-red-400 disabled:opacity-50"
                      :disabled="isBusy"
                      @click="deleteSelectedRole"
                    >
                      Eliminar
                    </button>

                    <button
                      v-if="canEditDraft"
                      type="button"
                      class="h-9 rounded-lg bg-[#ff6600] px-5 text-[11px] font-black text-white transition hover:bg-[#e65c00] disabled:opacity-50"
                      :disabled="isBusy || !draft.name.trim()"
                      @click="saveDraft"
                    >
                      {{ isBusy ? "Guardando..." : draft.id ? "Guardar cambios" : "Crear rol" }}
                    </button>
                  </div>
                </footer>
              </template>
            </div>
          </div>
        </section>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, ref, watch } from "vue"

import UserModulePermissionGrid from "./UserModulePermissionGrid.vue"
import {
  accessMatrixToRoleFunctions,
  canDeleteRole,
  canEditRole,
  countRolePermissions,
  countRoleUsage,
  getRoleOriginLabel,
  roleToAccessMatrix,
} from "../../utils/users/roleMatrixUtils.js"

const props = defineProps({
  modelValue: {
    type: Boolean,
    default: false,
  },
  roles: {
    type: Array,
    default: () => [],
  },
  accesses: {
    type: Array,
    default: () => [],
  },
  modules: {
    type: Array,
    default: () => [],
  },
  moduleFunctions: {
    type: Array,
    default: () => [],
  },
  permissions: {
    type: Array,
    default: () => [],
  },
  companyId: {
    type: String,
    default: "",
  },
  isPlatformAdmin: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(["update:modelValue", "create-role", "update-role", "delete-role"])

const selectedRoleId = ref(null)
const draft = ref(null)
const isBusy = ref(false)
const feedback = ref("")
const feedbackIsError = ref(false)

const BADGE_POR_ORIGEN = {
  "De fabrica": "bg-slate-100 text-slate-600",
  "De la empresa": "bg-[#fff7ed] text-[#c2410c]",
  Global: "bg-[#eef2ff] text-[#3730a3]",
}

const originLabel = (role) => getRoleOriginLabel(role)
const originBadgeClass = (role) => BADGE_POR_ORIGEN[getRoleOriginLabel(role)] || ""
const permissionCount = (role) => countRolePermissions(role)

const usageByRoleId = computed(() => countRoleUsage(props.accesses))

const usageLabel = (role) => {
  const usados = usageByRoleId.value.get(String(role.id)) || 0

  if (!usados) return "sin usuarios"

  return usados === 1 ? "1 usuario" : `${usados} usuarios`
}

const sortedRoles = computed(() => {
  return [...props.roles].sort((primero, segundo) => {
    // Los de fabrica primero: son la referencia desde la que se duplica.
    if (primero.system !== segundo.system) return primero.system ? -1 : 1

    return String(primero.name).localeCompare(String(segundo.name), "es")
  })
})

const selectedRole = computed(() => {
  return props.roles.find((role) => String(role.id) === String(selectedRoleId.value)) || null
})

const canEditDraft = computed(() => {
  if (!draft.value) return false
  if (!draft.value.id) return true

  return canEditRole({ role: selectedRole.value, isPlatformAdmin: props.isPlatformAdmin })
})

const readOnlyReason = computed(() => {
  if (selectedRole.value?.system) {
    return "Un rol de fábrica no se edita. Duplicalo y editá la copia: se crea en tu empresa con estos mismos permisos."
  }

  return "Este es un rol global. Solo un administrador de plataforma puede modificarlo."
})

const canDeleteSelected = computed(() => {
  if (!selectedRole.value) return false

  return canDeleteRole({
    role: selectedRole.value,
    isPlatformAdmin: props.isPlatformAdmin,
    usageCount: usageByRoleId.value.get(String(selectedRole.value.id)) || 0,
  })
})

const draftPermissionCount = computed(() => {
  if (!draft.value) return 0

  return countRolePermissions({ functions: accessMatrixToRoleFunctions(draft.value.matrix) })
})

const feedbackClass = computed(() => {
  return feedbackIsError.value ? "text-red-700" : "text-emerald-700"
})

const buildDraft = (role) => {
  return {
    id: role?.id || null,
    name: role?.name || "",
    description: role?.description || "",
    matrix: roleToAccessMatrix({
      role,
      modules: props.modules,
      moduleFunctions: props.moduleFunctions,
    }),
  }
}

/*
 * LOS CAMBIOS DEL ROL (tanda 5): el editor guarda y sigue abierto, y elegir
 * otro rol reemplaza el borrador. Asi que el punto de partida es el borrador
 * recien armado o recien guardado, no lo que habia al abrir el cuadro.
 */
const borradorBase = ref("")
watch(() => draft.value, (d) => { borradorBase.value = JSON.stringify(d ?? null) }, { immediate: true })
const hayCambiosDeRol = computed(() => JSON.stringify(draft.value ?? null) !== borradorBase.value)

const selectRole = (roleId) => {
  feedback.value = ""
  selectedRoleId.value = roleId
  draft.value = buildDraft(props.roles.find((role) => String(role.id) === String(roleId)))
}

const startNewRole = () => {
  feedback.value = ""
  selectedRoleId.value = null
  draft.value = buildDraft(null)
}

const closeModal = () => {
  emit("update:modelValue", false)
}

const setFeedback = (mensaje, esError = false) => {
  feedback.value = mensaje
  feedbackIsError.value = esError
}

/*
 * La grilla emite el id del acceso, que aca no significa nada: el
 * borrador es uno solo. Se ignora y se toca el que esta abierto.
 */
const findFunction = (functionId) => {
  return draft.value.matrix.functions.find((item) => item.functionId === functionId)
}

const handleTogglePermission = (_accessId, functionId, permissionId) => {
  if (!canEditDraft.value) return

  const funcion = findFunction(functionId)

  if (!funcion) return

  funcion.permissions = {
    ...funcion.permissions,
    [permissionId]: !funcion.permissions[permissionId],
  }

  funcion.enabled = Object.values(funcion.permissions).some(Boolean)
}

const handleToggleFunction = (_accessId, functionId) => {
  if (!canEditDraft.value) return

  const funcion = findFunction(functionId)

  if (!funcion) return

  const prender = !funcion.enabled

  funcion.enabled = prender

  // Prender una funcion sin ninguna accion no daria nada: se le da la
  // mas basica, que es ver.
  funcion.permissions = Object.fromEntries(
    Object.keys(funcion.permissions).map((accion) => [
      accion,
      prender ? accion === "view" || funcion.permissions[accion] : false,
    ]),
  )
}

const handleToggleModule = (_accessId, moduleId) => {
  if (!canEditDraft.value) return

  const modulo = draft.value.matrix.modules.find((item) => item.moduleId === moduleId)

  if (!modulo) return

  const prender = !modulo.enabled

  modulo.enabled = prender

  props.moduleFunctions
    .filter((moduleFunction) => moduleFunction.moduleId === moduleId)
    .forEach((moduleFunction) => {
      const funcion = findFunction(moduleFunction.id)

      if (!funcion) return

      funcion.enabled = prender
      funcion.permissions = Object.fromEntries(
        Object.keys(funcion.permissions).map((accion) => [accion, prender && accion === "view"]),
      )
    })
}

const conBloqueo = async (accion) => {
  isBusy.value = true

  try {
    await accion()
  } catch (e) {
    setFeedback(e.message || "No se pudo completar la operación", true)
  } finally {
    isBusy.value = false
  }
}

const saveDraft = () => {
  return conBloqueo(async () => {
    const functions = accessMatrixToRoleFunctions(draft.value.matrix)

    if (draft.value.id) {
      await emitAsync("update-role", draft.value.id, {
        name: draft.value.name.trim(),
        description: draft.value.description.trim(),
        functions,
      })
      setFeedback("Rol guardado.")
      borradorBase.value = JSON.stringify(draft.value ?? null)

      return
    }

    const creado = await emitAsync("create-role", {
      name: draft.value.name.trim(),
      description: draft.value.description.trim(),
      companyId: props.companyId || null,
      functions,
    })

    if (creado?.id) selectRole(creado.id)

    setFeedback("Rol creado.")
  })
}

const duplicateSelectedRole = () => {
  return conBloqueo(async () => {
    const creado = await emitAsync("create-role", {
      name: `${selectedRole.value.name} (copia)`,
      description: selectedRole.value.description,
      companyId: props.companyId || null,
      functions: accessMatrixToRoleFunctions(draft.value.matrix),
    })

    if (creado?.id) selectRole(creado.id)

    setFeedback("Copia creada. Ahora sí se puede editar.")
  })
}

const deleteSelectedRole = () => {
  return conBloqueo(async () => {
    await emitAsync("delete-role", selectedRole.value.id)
    startNewRole()
    setFeedback("Rol eliminado.")
  })
}

/*
 * Los emits de Vue no devuelven nada, y aca hace falta saber si el
 * servidor acepto y con que id quedo el rol. El padre resuelve la
 * promesa que se le pasa.
 */
const emitAsync = (evento, ...args) => {
  return new Promise((resolve, reject) => {
    emit(evento, ...args, { resolve, reject })
  })
}

watch(
  () => props.modelValue,
  (abierto) => {
    if (!abierto) return

    feedback.value = ""

    if (selectedRoleId.value) {
      selectRole(selectedRoleId.value)

      return
    }

    const primero = sortedRoles.value[0]

    if (primero) selectRole(primero.id)
  },
)

// Los roles se recargan tras cada guardado: hay que releer el borrador
// para que muestre lo que quedo en el servidor, no lo que se tipeo.
watch(
  () => props.roles,
  () => {
    if (!props.modelValue || !selectedRoleId.value) return

    selectRole(selectedRoleId.value)
  },
)
</script>
