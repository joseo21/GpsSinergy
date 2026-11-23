import { defineConfig } from "vite"
import vue from "@vitejs/plugin-vue"
import tailwindcss from "@tailwindcss/vite"
import { fileURLToPath, URL } from "node:url"

const optionalPdfDependencyStub = fileURLToPath(
  new URL("./src/utils/pdf/optionalPdfDependencyStub.js", import.meta.url),
)

const getVendorChunk = (id) => {
  if (!id.includes("node_modules")) return undefined

  if (id.includes("exceljs")) return "vendor-excel"
  if (id.includes("jspdf")) return "vendor-pdf"
  if (id.includes("chart.js")) return "vendor-charts"
  if (id.includes("leaflet")) return "vendor-map"
  if (id.includes("jszip")) return "vendor-zip"
  if (id.includes("vue")) return "vendor-vue"

  return undefined
}

/*
 * LA VERSION DESPLEGADA (17-11-2026). Cada compilacion lleva un id y lo
 * publica en `version.json`; la app compara al navegar (ver
 * `services/app/staleBuildReload.js`). Sin esto, una pestaña abierta antes
 * de un despliegue seguia mostrando la pantalla vieja al entrar por el
 * menu: el trozo viejo estaba en la cache del navegador, asi que nada
 * fallaba y nada recargaba.
 */
const BUILD_ID = process.env.BUILD_ID || new Date().toISOString()
const publicarVersion = {
  name: "publicar-version",
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ build: BUILD_ID }) })
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue(), tailwindcss(), publicarVersion],
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID),
  },
  resolve: {
    alias: {
      canvg: optionalPdfDependencyStub,
    },
  },
  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks: getVendorChunk,
        // EL AYUDANTE DE PRECARGA DE VITE VA EN SU PROPIO TROZO (23-11-2026).
        // El empaquetador lo metia en `vendor-pdf`, y como toda pantalla con
        // un import diferido lo usa, TODAS importaban los 431 KB de jsPDF
        // --Flota incluida-- para usar unas pocas lineas. `manualChunks` no
        // alcanza a los modulos virtuales (`\0vite/preload-helper.js`); el
        // grupo de rolldown si.
        advancedChunks: {
          groups: [{ name: "vite-precarga", test: /vite\/preload-helper/, priority: 100 }],
        },
      },
    },
  },
})
