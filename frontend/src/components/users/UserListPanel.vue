<template>
  <section
    class="flex min-h-0 flex-col overflow-hidden rounded-xl border border-[#d8dee8] bg-white shadow-sm"
  >
    <!-- CABECERA -->
    <header class="flex shrink-0 items-center justify-between gap-4 border-b border-[#edf1f5] px-5 py-4">
      <div>
        <h2 class="text-[15px] font-black text-[#102372]" data-prueba="usuarios-total">
          {{ totalLabel }}
        </h2>
        <p class="mt-0.5 text-[11px] font-semibold text-slate-400">
          {{ hayFiltro ? "Que coinciden con los filtros" : "Con acceso a las empresas que administrás" }}
        </p>
      </div>
    </header>

    <!-- CABECERA DE LA TABLA -->
    <div
      v-if="filas.length"
      class="hidden h-11 shrink-0 items-center gap-4 border-b border-[#edf1f5] bg-[#fafbfc] px-5 lg:grid"
      :class="COLUMNAS"
    >
      <span class="table-header">Usuario</span>
      <span class="table-header">Rol</span>
      <span class="table-header">Empresa</span>
      <span class="table-header">Accesos</span>
      <span class="table-header">Último acceso</span>
      <span class="table-header">Estado</span>
      <span></span>
    </div>

    <!-- USUARIOS -->
    <div class="min-h-0 flex-1 overflow-auto">
      <button
        v-for="fila in filasDeLaPagina"
        :key="fila.user.id"
        type="button"
        class="group relative grid w-full cursor-pointer grid-cols-[42px_minmax(0,1fr)_20px] items-center gap-3 border-b border-[#edf1f5] px-5 py-3 text-left transition last:border-b-0 hover:bg-[#fafbfc] lg:min-h-[66px] lg:gap-4 lg:py-2"
        :class="[COLUMNAS_LG, esElegido(fila.user.id) ? 'bg-[#f7f9ff]' : 'bg-white']"
        :data-prueba="`usuario-${fila.user.id}`"
        @click="$emit('select-user', fila.user.id)"
      >
        <span
          v-if="esElegido(fila.user.id)"
          class="absolute inset-y-0 left-0 w-[3px] bg-[#102372]"
        ></span>

        <!-- USUARIO -->
        <span class="contents lg:flex lg:min-w-0 lg:items-center lg:gap-3">
          <span
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[11px] font-black text-white"
            :class="getAvatarClass(fila.user.status)"
          >
            {{ getUserInitials(fila.user.name) }}
          </span>

          <span class="min-w-0">
            <span class="flex min-w-0 items-center gap-2">
              <span class="truncate text-[13px] font-black text-[#172033]">{{ fila.user.name }}</span>
              <span
                class="shrink-0 rounded-md px-2 py-0.5 text-[10px] font-black lg:hidden"
                :class="claseDeEstado(fila.user.status)"
              >
                {{ getStatusLabel(fila.user.status) }}
              </span>
            </span>
            <span class="mt-0.5 block truncate text-[11px] font-semibold text-slate-400">
              {{ fila.user.email }}
            </span>
            <span class="mt-1 block truncate text-[11px] font-semibold text-slate-500 lg:hidden">
              {{ fila.rol }} · {{ fila.empresa }}
            </span>
          </span>
        </span>

        <!-- ROL -->
        <span class="hidden min-w-0 lg:block">
          <span
            class="inline-flex max-w-full truncate rounded-md px-2.5 py-1 text-[11px] font-black"
            :class="fila.user.isPlatformAdmin ? 'bg-[#fff3eb] text-[#c2410c]' : 'bg-[#eef3ff] text-[#102372]'"
          >
            {{ fila.rol }}
          </span>
        </span>

        <!-- EMPRESA -->
        <span class="hidden min-w-0 lg:block">
          <span class="block truncate text-[12px] font-bold text-[#102372]">{{ fila.empresa }}</span>
        </span>

        <!-- ACCESOS -->
        <span class="hidden text-[12px] font-semibold text-[#334155] lg:block">
          {{ fila.accesos }}
        </span>

        <!-- ULTIMO ACCESO -->
        <span class="hidden text-[12px] font-semibold text-[#334155] lg:block">
          {{ fila.ultimoAcceso }}
        </span>

        <!-- ESTADO -->
        <span class="hidden lg:block">
          <span
            class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[10px] font-black"
            :class="claseDeEstado(fila.user.status)"
          >
            <span class="h-1.5 w-1.5 rounded-full" :class="puntoDeEstado(fila.user.status)"></span>
            {{ getStatusLabel(fila.user.status) }}
          </span>
        </span>

        <!-- ABRIR -->
        <span
          class="flex items-center justify-end text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-[#102372]"
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none">
            <path d="m9 6 6 6-6 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
          </svg>
        </span>
      </button>

      <!-- VACIO -->
      <div v-if="!filas.length" class="flex min-h-[260px] flex-col items-center justify-center p-6 text-center">
        <p class="text-[13px] font-black text-[#102372]">No encontramos usuarios</p>
        <p class="mt-1 text-[11px] font-semibold text-slate-500">Probá cambiando o limpiando los filtros.</p>
        <button
          type="button"
          class="mt-4 h-9 rounded-lg border border-[#d8dee8] bg-white px-4 text-[11px] font-black text-[#102372] transition hover:border-[#ff6600] hover:text-[#ff6600]"
          @click="$emit('clear-filters')"
        >
          Limpiar filtros
        </button>
      </div>
    </div>

    <!-- PIE CON PAGINAS -->
    <footer
      v-if="filas.length"
      class="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#edf1f5] bg-[#fafbfc] px-5 py-2.5"
    >
      <p class="text-[11px] font-semibold text-slate-500" data-prueba="usuarios-pie">
        Mostrando <b class="text-[#172033]">{{ desde }}–{{ hasta }}</b> de
        <b class="text-[#172033]">{{ filas.length }}</b> {{ filas.length === 1 ? "usuario" : "usuarios" }}
      </p>

      <div class="flex items-center gap-3">
        <div class="flex items-center gap-1">
          <button
            type="button"
            class="pagina"
            :disabled="pagina <= 1"
            aria-label="Página anterior"
            @click="pagina -= 1"
          >
            ‹
          </button>
          <span class="flex h-8 min-w-8 items-center justify-center rounded-lg bg-[#102372] px-2 text-[11px] font-black text-white">
            {{ pagina }}
          </span>
          <span class="text-[11px] font-semibold text-slate-400">de {{ paginas }}</span>
          <button
            type="button"
            class="pagina"
            :disabled="pagina >= paginas"
            aria-label="Página siguiente"
            @click="pagina += 1"
          >
            ›
          </button>
        </div>

        <label class="flex items-center gap-2 text-[11px] font-semibold text-slate-500">
          Mostrar
          <select
            v-model.number="porPagina"
            class="h-8 cursor-pointer rounded-lg border border-[#d8dee8] bg-white px-2 text-[11px] font-bold text-[#102372] outline-none"
          >
            <option v-for="n in TAMANOS" :key="n" :value="n">{{ n }}</option>
          </select>
          por página
        </label>
      </div>
    </footer>
  </section>
</template>

<script setup>
import { computed, ref, watch } from "vue"

import { formatearFechaHoraCorta } from "../../utils/formatoHora.js"
import { getAvatarClass, getStatusLabel, getUserInitials } from "../../utils/users/userAccessUtils.js"

/*
 * LA TABLA DE USUARIOS (paquete 6, 11-11-2026): la forma del diseño de
 * Sebastián --usuario, rol, empresa, accesos, ultimo acceso y estado--
 * con PAGINAS en vez de «mostrar mas». Recibe la lista YA FILTRADA y
 * pagina aca: el filtro es de la pantalla, la pagina es de la tabla.
 */

const COLUMNAS = "grid-cols-[minmax(240px,1.6fr)_minmax(130px,0.8fr)_minmax(140px,1fr)_96px_120px_104px_20px]"
const COLUMNAS_LG =
  "lg:grid-cols-[minmax(240px,1.6fr)_minmax(130px,0.8fr)_minmax(140px,1fr)_96px_120px_104px_20px]"
const TAMANOS = [10, 25, 50]

const props = defineProps({
  users: { type: Array, default: () => [] },
  accesses: { type: Array, default: () => [] },
  companies: { type: Array, default: () => [] },
  roles: { type: Array, default: () => [] },
  selectedCompany: { type: String, default: "all" },
  selectedUserId: { type: [String, Number], default: null },
  hayFiltro: { type: Boolean, default: false },
})

defineEmits(["select-user", "clear-filters"])

const pagina = ref(1)
const porPagina = ref(10)

const rolesPorId = computed(() => new Map(props.roles.map((rol) => [String(rol.id), rol])))
const empresasPorId = computed(() => new Map(props.companies.map((e) => [String(e.id), e])))

const accesosPorUsuario = computed(() => {
  const indice = new Map()

  props.accesses.forEach((acceso) => {
    const id = String(acceso.userId)
    if (!indice.has(id)) indice.set(id, [])
    indice.get(id).push(acceso)
  })

  return indice
})

/*
 * CON UNA EMPRESA ELEGIDA, la fila habla de ESE acceso: el rol que la
 * persona tiene ahi, no el de su primer acceso. Un administrador de
 * plataforma no tiene filas de acceso --entra a todas por ser quien es--
 * asi que su rol se nombra y su empresa es «Todas».
 */
const filaDe = (user) => {
  const todos = accesosPorUsuario.value.get(String(user.id)) || []
  const accesos =
    props.selectedCompany === "all"
      ? todos
      : todos.filter((acceso) => String(acceso.companyId) === String(props.selectedCompany))
  const primero = accesos[0]
  const nombreDeEmpresa = (acceso) =>
    empresasPorId.value.get(String(acceso.companyId))?.name || acceso.companyName || "Empresa"

  let empresa = "Sin empresa"
  if (user.isPlatformAdmin) empresa = "Todas las empresas"
  else if (accesos.length === 1) empresa = nombreDeEmpresa(primero)
  else if (accesos.length > 1) empresa = `${nombreDeEmpresa(primero)} y ${accesos.length - 1} más`

  const rol = user.isPlatformAdmin
    ? "Administrador de plataforma"
    : primero
      ? rolesPorId.value.get(String(primero.role))?.name || primero.roleName || "Sin rol"
      : "Sin rol"

  const accesosTexto = user.isPlatformAdmin
    ? "Todos"
    : `${accesos.length} ${accesos.length === 1 ? "acceso" : "accesos"}`

  return {
    user,
    rol,
    empresa,
    accesos: accesosTexto,
        // La fecha y no «hace 3 h»: restarla contra el reloj del navegador
    // diria otra cosa con el reloj corrido.
    ultimoAcceso: user.ultimoAcceso ? formatearFechaHoraCorta(new Date(user.ultimoAcceso)) : "Nunca ingresó",
  }
}

const filas = computed(() => props.users.map(filaDe))

const paginas = computed(() => Math.max(1, Math.ceil(filas.value.length / porPagina.value)))
const desde = computed(() => (filas.value.length ? (pagina.value - 1) * porPagina.value + 1 : 0))
const hasta = computed(() => Math.min(filas.value.length, pagina.value * porPagina.value))
const filasDeLaPagina = computed(() => filas.value.slice(desde.value - 1, hasta.value))

// Cambiar el filtro o el tamaño vuelve a la primera: quedarse en la
// pagina 4 de una lista que ahora tiene una sola dejaria la tabla vacia.
watch([() => props.users, porPagina], () => {
  pagina.value = 1
})

const totalLabel = computed(() => {
  const n = filas.value.length

  return `${n} ${n === 1 ? "usuario" : "usuarios"}`
})

const esElegido = (id) => String(props.selectedUserId ?? "") === String(id)

const claseDeEstado = (estado) =>
  estado === "active" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"

const puntoDeEstado = (estado) => (estado === "active" ? "bg-emerald-500" : "bg-slate-400")
</script>

<style scoped>
.table-header {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #94a3b8;
}

.pagina {
  display: flex;
  height: 2rem;
  width: 2rem;
  align-items: center;
  justify-content: center;
  border-radius: 0.5rem;
  border: 1px solid #d8dee8;
  background: #fff;
  font-size: 16px;
  font-weight: 800;
  color: #102372;
}

.pagina:disabled {
  cursor: not-allowed;
  color: #cbd5e1;
}
</style>
