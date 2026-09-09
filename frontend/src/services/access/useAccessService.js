import { createApiAccessAdapter } from "./apiAccessAdapter.js"

export const useAccessService = () => {
  return createApiAccessAdapter()
}
