import { claveDePersona } from "../../../services/storage/claveDePersona.js"
import { ref } from "vue"

import { readJsonStorage, writeJsonStorage } from "../../../services/storage/browserStorage.js"
import {
  DEFAULT_FLEET_PANEL_WIDTH,
  MAX_FLEET_PANEL_WIDTH,
  MIN_FLEET_PANEL_WIDTH,
} from "./fleetPanelSizes.js"

const STORAGE_KEY = "sinergy-fleet-layout"
const LEGACY_STORAGE_KEY = "sinergy-activos-fleet-state"
const DEFAULT_PANEL_WIDTH = DEFAULT_FLEET_PANEL_WIDTH
const MIN_PANEL_WIDTH = MIN_FLEET_PANEL_WIDTH
const MAX_PANEL_WIDTH = MAX_FLEET_PANEL_WIDTH

const normalizePanelWidth = (value) => {
  const width = Number(value)

  if (!Number.isFinite(width)) return DEFAULT_PANEL_WIDTH

  return Math.min(Math.max(width, MIN_PANEL_WIDTH), MAX_PANEL_WIDTH)
}

const readPanelWidth = () => {
  const currentState = readJsonStorage(claveDePersona(STORAGE_KEY), null)
  const legacyState = readJsonStorage(LEGACY_STORAGE_KEY, null)

  return normalizePanelWidth(currentState?.leftPanelWidth ?? legacyState?.leftPanelWidth)
}

export function usePersistedFleetLayout() {
  const leftPanelWidth = ref(readPanelWidth())

  const persistPanelWidth = (width = leftPanelWidth.value) => {
    const normalizedWidth = normalizePanelWidth(width)

    leftPanelWidth.value = normalizedWidth

    writeJsonStorage(claveDePersona(STORAGE_KEY), {
      leftPanelWidth: normalizedWidth,
      updatedAt: new Date().toISOString(),
    })
  }

  return {
    leftPanelWidth,
    persistPanelWidth,
  }
}
