export function scopeMaintenanceOrders(orders, vehicles, companyId) {
  const byId = new Map(vehicles.map(vehicle => [String(vehicle.id), vehicle]))
  return orders.filter(order => {
    const vehicle = byId.get(String(order.vehicleId))
    if (!vehicle) return false
    const owner = String(vehicle.companyId || '')
    if (companyId && owner !== String(companyId)) return false
    return !order.companyId || String(order.companyId) === owner
  })
}
