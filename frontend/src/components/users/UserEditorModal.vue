<template>
  <div
    v-if="modelValue"
    class="fixed inset-0 flex items-end justify-center bg-slate-950/45 p-2 sm:items-center"
    :style="{ zIndex: capa }"
    v-cuadro="{ cerrar, conCambios: () => borradorTocado(props.draftUser, inicial) }"
  >
    <section
      class="flex max-h-[calc(100%-16px)] w-full max-w-[560px] flex-col overflow-hidden rounded-xl bg-white shadow-[0_24px_80px_rgba(15,23,42,0.34)]"
      data-prueba="usuario-editor"
    >
      <header class="flex items-start justify-between gap-3 border-b border-[#edf1f5] px-5 py-4">
        <div class="min-w-0">
          <h2 class="text-[18px] font-black text-[#102372]">
            {{ mode === "edit" ? "Editar usuario" : "Nuevo usuario" }}
          </h2>
          <p class="mt-0.5 text-[11px] font-semibold text-slate-500">
            {{
              mode === "edit"
                ? "Datos de la cuenta. El rol y los permisos se cambian en Accesos."
                : "La persona ingresa con su correo y cambia la contraseña la primera vez."
            }}
          </p>
        </div>

        <button
          type="button"
          class="rounded-md px-2 py-1 text-[18px] font-black text-slate-400 transition hover:bg-[#f8fafc] hover:text-[#102372]"
          aria-label="Cerrar"
          data-cerrar-cuadro @click="cerrar"
        >
          ×
        </button>
      </header>

      <div class="min-h-0 overflow-auto p-5">
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="block sm:col-span-2">
            <span class="rotulo">Nombre y apellido</span>
            <input
              :value="draftUser.name"
              type="text"
              class="campo"
              :class="{ 'campo-error': mostrar('name') }"
              data-prueba="usuario-nombre"
              @input="actualizar('name', $event.target.value)"
            />
            <span v-if="mostrar('name')" class="error">{{ errores.name }}</span>
          </label>

          <label class="block">
            <span class="rotulo">Correo (con él ingresa)</span>
            <input
              :value="draftUser.email"
              type="email"
              autocomplete="off"
              class="campo"
              :class="{ 'campo-error': mostrar('email') }"
              data-prueba="usuario-correo"
              @input="actualizar('email', $event.target.value)"
            />
            <span v-if="mostrar('email')" class="error">{{ errores.email }}</span>
          </label>

          <label class="block">
            <span class="rotulo">Teléfono (opcional)</span>
            <input
              :value="draftUser.telefono"
              type="tel"
              class="campo"
              placeholder="+56 9 0000 0000"
              @input="actualizar('telefono', $event.target.value)"
            />
          </label>

          <label class="block">
            <span class="rotulo">{{ mode === "edit" ? "Nueva contraseña" : "Contraseña inicial" }}</span>
            <input
              :value="draftUser.password"
              type="password"
              autocomplete="new-password"
              class="campo"
              :class="{ 'campo-error': mostrar('password') }"
              :placeholder="mode === 'edit' ? 'En blanco, se mantiene' : `Al menos ${LARGO_MINIMO_DE_CLAVE} caracteres`"
              data-prueba="usuario-clave"
              @input="actualizar('password', $event.target.value)"
            />
            <span v-if="mostrar('password')" class="error">{{ errores.password }}</span>
            <span v-else-if="mode === 'edit' && draftUser.password" class="nota">
              Cierra las sesiones abiertas de esta persona.
            </span>
          </label>

          <label class="block">
            <span class="rotulo">Estado</span>
            <select
              :value="draftUser.status"
              class="campo cursor-pointer font-black text-[#102372]"
              :disabled="!puedeCambiarEstado"
              @change="actualizar('status', $event.target.value)"
            >
              <option value="active">Activo</option>
              <option value="inactive">Inactivo</option>
            </select>
            <span v-if="!puedeCambiarEstado" class="nota">{{ motivoSinEstado }}</span>
          </label>

          <template v-if="mode !== 'edit'">
            <label class="block">
              <span class="rotulo">Empresa</span>
              <select
                :value="draftUser.companyId"
                class="campo cursor-pointer font-black text-[#102372]"
                :class="{ 'campo-error': mostrar('companyId') }"
                :disabled="empresaFija"
                data-prueba="usuario-empresa"
                @change="actualizar('companyId', $event.target.value)"
              >
                <option value="" disabled>Elegí la empresa</option>
                <option v-for="empresa in companies" :key="empresa.id" :value="empresa.id">
                  {{ empresa.name }}
                </option>
              </select>
              <span v-if="mostrar('companyId')" class="error">{{ errores.companyId }}</span>
            </label>

            <label class="block">
              <span class="rotulo">Rol</span>
              <select
                :value="draftUser.roleId"
                class="campo cursor-pointer font-black text-[#102372]"
                :class="{ 'campo-error': mostrar('roleId') }"
                data-prueba="usuario-rol"
                @change="actualizar('roleId', $event.target.value)"
              >
                <option value="" disabled>Elegí el rol</option>
                <option v-for="rol in rolesDeLaEmpresa" :key="rol.id" :value="rol.id">
                  {{ rol.name }}
                </option>
              </select>
              <span v-if="mostrar('roleId')" class="error">{{ errores.roleId }}</span>
            </label>
          </template>
        </div>

        <p
          v-if="error"
          class="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-bold text-red-700"
          data-prueba="usuario-error"
        >
          No se guardó: {{ error }}
        </p>
      </div>

      <footer class="flex justify-end gap-2 border-t border-[#edf1f5] bg-[#f8fafc] px-5 py-3">
        <button
          type="button"
          class="h-9 rounded-lg border border-[#d8dee8] bg-white px-4 text-[11px] font-black text-[#102372] transition hover:bg-white"
          data-cerrar-cuadro @click="cerrar"
        >
          Cancelar
        </button>

        <button
          type="button"
          class="h-9 rounded-lg bg-[#ff6600] px-4 text-[11px] font-black text-white transition hover:bg-[#e65c00] disabled:cursor-not-allowed disabled:bg-slate-300"
          :disabled="guardando"
          data-prueba="usuario-guardar"
          @click="guardar"
        >
          {{ guardando ? "Guardando…" : mode === "edit" ? "Guardar" : "Crear usuario" }}
        </button>
      </footer>
    </section>
  </div>
</template>

<script setup>
import { rolPorId } from "../../utils/usuarios/rolesDeEmpresa.js"
import { computed, ref } from "vue"

import {
  LARGO_MINIMO_DE_CLAVE,
  borradorTocado,
  erroresDeBorrador,
} from "../../utils/users/borradorDeUsuario.js"

const props = defineProps({
  // La capa: 2100 por defecto; 4200 cuando se abre encima del detalle (franja de dialogos, style.css).
  capa: { type: Number, default: 2100 },
  modelValue: { type: Boolean, default: false },
  mode: { type: String, default: "create" },
  draftUser: { type: Object, required: true },
  roles: { type: Array, default: () => [] },
  companies: { type: Array, default: () => [] },
  users: { type: Array, default: () => [] },
  empresaFija: { type: Boolean, default: false },
  puedeCambiarEstado: { type: Boolean, default: true },
  motivoSinEstado: { type: String, default: "" },
  guardando: { type: Boolean, default: false },
  error: { type: String, default: "" },
})

const emit = defineEmits(["update:draft-user", "close", "save"])

// Como se abrio, para saber si cerrar pierde algo.
const inicial = JSON.parse(JSON.stringify(props.draftUser))

// Los errores aparecen despues del primer intento de guardar o al tocar
// el campo: un formulario vacio pintado de rojo al abrir no ayuda.
const intento = ref(false)
const tocados = ref(new Set())

const errores = computed(() =>
  erroresDeBorrador(props.draftUser, { modo: props.mode, usuarios: props.users }),
)

const mostrar = (campo) => Boolean(errores.value[campo] && (intento.value || tocados.value.has(campo)))

/*
 * LOS ROLES QUE SIRVEN PARA ESA EMPRESA: los globales y los propios de
 * ella. Un rol de otra empresa la API lo acepta igual, y la persona
 * quedaria con permisos que nadie de su empresa puede ver ni corregir.
 */
const rolesDeLaEmpresa = computed(() =>
  props.roles.filter((rol) => !rol.companyId || String(rol.companyId) === String(props.draftUser.companyId)),
)

const actualizar = (campo, valor) => {
  tocados.value = new Set([...tocados.value, campo])
  const siguiente = { ...props.draftUser, [campo]: valor }

  // Cambiar de empresa invalida un rol propio de la anterior.
  if (campo === "companyId") {
    const rol = rolPorId(props.roles, siguiente.roleId)
    if (rol?.companyId && String(rol.companyId) !== String(valor)) siguiente.roleId = ""
  }

  emit("update:draft-user", siguiente)
}

const guardar = () => {
  intento.value = true
  if (Object.keys(errores.value).length) return

  emit("save")
}

// La pregunta «¿Descartar los cambios?» la hace v-cuadro (tanda 5), con lo
// que este editor ya sabia: `borradorTocado`.
const cerrar = () => emit("close")
</script>

<style scoped>
.rotulo {
  font-size: 10px;
  font-weight: 900;
  text-transform: uppercase;
  color: #94a3b8;
}

.campo {
  margin-top: 0.25rem;
  height: 2.5rem;
  width: 100%;
  border-radius: 0.5rem;
  border: 1px solid #d8dee8;
  background: #fff;
  padding: 0 0.75rem;
  font-size: 12px;
  font-weight: 600;
  outline: none;
}

.campo:focus {
  border-color: #ff6600;
  box-shadow: 0 0 0 2px rgb(255 102 0 / 0.1);
}

.campo:disabled {
  cursor: not-allowed;
  background: #f1f5f9;
  color: #94a3b8;
}

.campo-error {
  border-color: #f87171;
}

.error {
  margin-top: 0.25rem;
  display: block;
  font-size: 11px;
  font-weight: 700;
  color: #dc2626;
}

.nota {
  margin-top: 0.25rem;
  display: block;
  font-size: 11px;
  font-weight: 600;
  color: #64748b;
}
</style>
