import { createApiCompaniesAdapter } from "./apiCompaniesAdapter.js"

export const useCompaniesService = () => {
  return createApiCompaniesAdapter()
}
