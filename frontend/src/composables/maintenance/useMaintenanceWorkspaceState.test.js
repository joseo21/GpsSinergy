import assert from "node:assert/strict"
import test from "node:test"
import { nextTick, ref } from "vue"

import {
  MAINTENANCE_WORKSPACE_MODULE,
  useMaintenanceWorkspaceState,
} from "./useMaintenanceWorkspaceState.js"
import { MAINTENANCE_PANELS } from "../../utils/maintenance/dashboardLayoutUtils.js"

const montar = () => {
  const publicado = ref(null)
  const pedido = ref(null)
  const refs = {
    route: { fullPath: "/app/company-001/mantenciones", path: "/app/company-001/mantenciones" },
    companyId: ref("company-001"),
    activeTab: ref("fleet"),
    search: ref(""),
    statusFilter: ref("all"),
    typeFilter: ref(""),
    assetFilter: ref(""),
    orderView: ref("open"),
    orderStatusFilter: ref("all"),
    projectionRange: ref("90"),
    panelOrder: ref([...MAINTENANCE_PANELS]),
    panelOrderDefault: MAINTENANCE_PANELS,
    selectedAssetId: ref(null),
    publishWorkspaceViewState: (estado) => {
      publicado.value = estado
    },
    pendingWorkspaceViewRestore: pedido,
  }

  const api = useMaintenanceWorkspaceState(refs)

  return { ...refs, ...api, publicado, pedido }
}

test("publica lo que se esta mirando, para que Guardar deje de estar gris", async () => {
  const vista = montar()

  vista.activeTab.value = "analysis"
  vista.typeFilter.value = "tipo:cambio-aceite"
  vista.projectionRange.value = "180"

  await nextTick()

  assert.equal(vista.publicado.value.module, MAINTENANCE_WORKSPACE_MODULE)
  assert.equal(vista.publicado.value.routeName, "Mantenciones")
  assert.equal(vista.publicado.value.settings.activeTab, "analysis")
  assert.equal(vista.publicado.value.settings.typeFilter, "tipo:cambio-aceite")
  assert.equal(vista.publicado.value.settings.projectionRange, "180")
})

test("lo guardado vuelve tal cual al abrir el espacio", async () => {
  const vista = montar()

  vista.pedido.value = {
    routePath: "/app/company-001/mantenciones",
    settings: {
      module: MAINTENANCE_WORKSPACE_MODULE,
      activeTab: "orders",
      search: "ABCD12",
      statusFilter: "vencida",
      typeFilter: "tipo:frenos",
      orderView: "history",
      projectionRange: "365",
      panelOrder: ["costos", "proyeccion"],
      selectedAssetId: "asset-2",
    },
  }

  await nextTick()

  assert.equal(vista.activeTab.value, "orders")
  assert.equal(vista.search.value, "ABCD12")
  assert.equal(vista.statusFilter.value, "vencida")
  assert.equal(vista.orderView.value, "history")
  assert.equal(vista.projectionRange.value, "365")
  assert.equal(vista.selectedAssetId.value, "asset-2")
  // El orden guardado se completa con los paneles que faltan.
  assert.equal(vista.panelOrder.value[0], "costos")
  assert.equal(vista.panelOrder.value.length, MAINTENANCE_PANELS.length)
})

test("un espacio viejo con una solapa que ya no existe no rompe la pantalla", async () => {
  const vista = montar()

  vista.pedido.value = {
    settings: {
      module: MAINTENANCE_WORKSPACE_MODULE,
      activeTab: "tablero-que-borramos",
      orderView: "inventada",
      projectionRange: "",
    },
  }

  await nextTick()

  assert.equal(vista.activeTab.value, "fleet")
  assert.equal(vista.orderView.value, "open")
  assert.equal(vista.projectionRange.value, "90")
})

test("un pedido de otra pantalla no se aplica", async () => {
  const vista = montar()

  vista.pedido.value = {
    routePath: "/app/company-001/activos",
    settings: { module: "activos", statusFilter: "moving" },
  }

  await nextTick()

  assert.equal(vista.statusFilter.value, "all")
  assert.equal(vista.activeTab.value, "fleet")
})
