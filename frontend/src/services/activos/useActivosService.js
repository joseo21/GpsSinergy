import { createApiActivosAdapter } from "./apiActivosAdapter.js"

export const useActivosService = () => {
  return createApiActivosAdapter()
}
