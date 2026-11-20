import { computed } from "vue"

export function useMaintenanceDerivedData({ workOrders }) {
  const orderSummaryMetrics = computed(() => {
    const statusCounts = new Map()
    for (const order of workOrders.value) statusCounts.set(order.status, (statusCounts.get(order.status) || 0) + 1)
    const countOrdersByStatus = (status) => {
      return statusCounts.get(status) || 0
    }
    const total = workOrders.value.length || 1
    const percent = (status) =>
      `${Math.round((countOrdersByStatus(status) / total) * 100)}% del total`

    return [
      {
        key: "scheduled",
        label: "Programadas",
        value: countOrdersByStatus("scheduled"),
        detail: percent("scheduled"),
        dotClass: "bg-blue-500",
        filter: "scheduled",
      },
      {
        key: "in-progress",
        label: "En proceso",
        value: countOrdersByStatus("in-progress"),
        detail: percent("in-progress"),
        dotClass: "bg-[#ff6600]",
        filter: "in-progress",
      },
      {
        key: "waiting",
        label: "En espera",
        value: countOrdersByStatus("waiting"),
        detail: percent("waiting"),
        dotClass: "bg-slate-400",
        filter: "waiting",
      },
      {
        key: "finished",
        label: "Finalizadas",
        value: countOrdersByStatus("finished"),
        detail: percent("finished"),
        dotClass: "bg-emerald-500",
        filter: "finished",
      },
      {
        key: "cancelled",
        label: "Canceladas",
        value: countOrdersByStatus("cancelled"),
        detail: percent("cancelled"),
        dotClass: "bg-rose-500",
        filter: "cancelled",
      },
    ]
  })

  return { orderSummaryMetrics }
}
