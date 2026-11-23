import { cuandoLaRedEsteLibre } from "../../utils/red/redLibre.js"
export const preloadWhenIdle = (loaders = [], { timeout = 2500, delay = 800 } = {}) => {
  if (typeof window === "undefined" || !Array.isArray(loaders) || !loaders.length) return

  const preload = () => {
    const preloadJobs = loaders
      .map((load) => {
        if (typeof load !== "function") return null

        try {
          return load()
        } catch {
          return null
        }
      })
      .filter(Boolean)

    if (preloadJobs.length) {
      void Promise.allSettled(preloadJobs)
    }
  }

  // CON LA RED LIBRE, no solo el procesador (23-11-2026): ver
  // utils/red/redLibre.js. Sin eso, en una conexion lenta estos modales
  // bajaban junto con los datos de la pantalla y los demoraban.
  cuandoLaRedEsteLibre(() => {
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(preload, { timeout })
      return
    }
    window.setTimeout(preload, delay)
  })
}
