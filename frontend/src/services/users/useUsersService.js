import { createApiUsersAdapter } from "./apiUsersAdapter.js"

export const useUsersService = () => {
  return createApiUsersAdapter()
}
