export const cloneCompanyData = (value) => {
  return JSON.parse(JSON.stringify(value))
}

export const getCompanyInitials = (name = "") => {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("")
}

export const getCompanyStatusLabel = (status) => {
  const labels = {
    active: "Activa",
    pending: "Pendiente",
    inactive: "Inactiva",
    internal: "Interna",
  }

  return labels[status] || "Sin estado"
}

export const getCompanyWorkspacePath = (company = {}) => {
  return company.workspacePath || `/app/${company.id}/activos`
}

export const getCompanyOperationHealth = (company = {}) => {
  const totalAssets = Number(company.assetsCount) || 0
  const activeAssets = Number(company.activeAssetsCount) || 0

  if (!totalAssets) return 0

  return Math.round((activeAssets / totalAssets) * 100)
}

export const companyMatchesSearch = ({ company, term = "" }) => {
  const normalizedTerm = term.trim().toLowerCase()

  if (!normalizedTerm) return true

  const searchableText = [
    company.name,
    company.rut,
    company.giro,
    company.direccion,
    company.email,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()

  return searchableText.includes(normalizedTerm)
}
