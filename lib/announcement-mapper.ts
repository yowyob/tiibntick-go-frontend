export function parseJsonField(value: unknown, fallback: unknown = {}) {
  if (value == null) return fallback
  if (typeof value === 'object') return value
  if (typeof value === 'string') {
    try {
      return JSON.parse(value)
    } catch {
      return fallback
    }
  }
  return fallback
}

export function formatAnnouncement(a: any, assignedPerson?: any) {
  return {
    id: a.id,
    clientId: a.clientId,
    title: a.title,
    description: a.description,
    status: a.status,
    platform: a.platform ?? 'GO',
    pricingMode: a.pricingMode ?? 'FIXED',
    deliveryStatus: a.deliveryStatus ?? 'PENDING',
    createdAt: a.createdAt instanceof Date ? a.createdAt.toISOString() : a.createdAt,
    updatedAt: a.updatedAt instanceof Date ? a.updatedAt.toISOString() : a.updatedAt,
    recipientFirstName: a.recipientFirstName,
    recipientLastName: a.recipientLastName,
    recipientEmail: a.recipientEmail,
    recipientPhone: a.recipientPhone,
    shipperFirstName: a.shipperFirstName,
    shipperLastName: a.shipperLastName,
    shipperEmail: a.shipperEmail,
    shipperPhone: a.shipperPhone,
    amount: a.amount ?? null,
    pickupAddress: parseJsonField(a.pickupAddress),
    deliveryAddress: parseJsonField(a.deliveryAddress),
    packet: parseJsonField(a.packet),
    distance: a.distance,
    duration: a.duration,
    transportMethod: a.transportMethod,
    paymentMethod: a.paymentMethod,
    assignedDeliveryPersonId:
      a.assignedFreelancerId ?? a.assignedDeliveryPersonId ?? undefined,
    assignedDeliveryPersonFirstName:
      assignedPerson?.firstName ?? a.assignedFreelancerFirstName,
    assignedDeliveryPersonLastName:
      assignedPerson?.lastName ?? a.assignedFreelancerLastName,
    assignedDeliveryPersonEmail:
      assignedPerson?.email ?? a.assignedFreelancerEmail,
    assignedDeliveryPersonPhone:
      assignedPerson?.phone ?? a.assignedFreelancerPhone,
  }
}

export function formatSubscription(s: any) {
  return {
    subscriptionId: s.id ?? s.subscriptionId,
    deliveryPersonId: s.freelancerId ?? s.deliveryPersonId,
    firstName: s.deliveryPerson?.firstName ?? s.firstName ?? '',
    lastName: s.deliveryPerson?.lastName ?? s.lastName ?? '',
    email: s.deliveryPerson?.email ?? s.email ?? '',
    phone: s.deliveryPerson?.phone ?? s.phone ?? '',
    rating: s.deliveryPerson?.rating ?? s.rating ?? null,
    totalDeliveries: s.deliveryPerson?.totalDeliveries ?? 0,
    status: s.status,
    proposedAmount: s.proposedAmount ?? s.proposedPrice ?? null,
    message: s.message ?? s.note ?? '',
    finalAmount: s.finalAmount ?? null,
    createdAt: s.createdAt instanceof Date ? s.createdAt.toISOString() : s.createdAt,
  }
}
