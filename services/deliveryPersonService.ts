import apiClient from '@/lib/axios'

const API_URL = '/api/freelancers'

export interface DeliveryPersonCreateDTO {
  firstName: string
  lastName: string
  email: string
  password: string
  phone: string
  nationalId?: string
}

export interface DeliveryPersonUpdateDTO {
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  password?: string
  commercialName?: string
  commercialRegister?: string
  logisticsType?: string
  plateNumber?: string
  color?: string
  city?: string
  street?: string
  district?: string
  country?: string
  description?: string
}

/** Normalise FreelancerDetailsResponse gofp → forme UI historique. */
function normalizeFreelancer(data: any) {
  if (!data) return data
  return {
    ...data,
    id: data.id != null ? String(data.id) : data.id,
    commercialName: data.commercialName,
    plateNumber: data.vehicleRegNumber ?? data.plateNumber,
    logisticsType: data.vehicleType ?? data.logisticsType,
    color: data.vehicleColor ?? data.color,
    street: data.street,
    city: data.city,
  }
}

/**
 * Création profil livreur : gofp n'expose pas POST /api/freelancers (CRUD).
 * L'inscription passe par /api/auth/register → Core /api/v1/freelancers.
 * Conservé pour compat ; préfère le flux auth.
 */
export const createDeliveryPerson = async (data: DeliveryPersonCreateDTO | any) => {
  const payload: DeliveryPersonCreateDTO = {
    firstName: data.firstName || data.prenom || '',
    lastName: data.lastName || data.nom || '',
    email: data.email,
    password: data.password || data.motDePasse,
    phone: data.phone || data.telephone || '',
    nationalId: data.nationalId || data.numeroCNI,
  }
  const response = await apiClient.post('/api/v1/freelancers', payload)
  return normalizeFreelancer(response.data)
}

export const getDeliveryPerson = async (id: string) => {
  const response = await apiClient.get(`${API_URL}/${id}`)
  return normalizeFreelancer(response.data)
}

export const updateDeliveryPerson = async (id: string, data: DeliveryPersonUpdateDTO) => {
  await apiClient.put(`${API_URL}/${id}`, data)
  return getDeliveryPerson(id)
}

export const deleteDeliveryPerson = async (id: string) => {
  const response = await apiClient.delete(`${API_URL}/${id}`)
  return response.data
}

/** GPS ping → FreelancerLocationController gofp. */
export const updateLocation = async (
  id: string,
  latitude: number,
  longitude: number,
  extras?: { speedKmh?: number; bearing?: number; accuracy?: number; missionId?: string },
) => {
  const response = await apiClient.patch(`${API_URL}/${id}/location`, {
    latitude,
    longitude,
    speedKmh: extras?.speedKmh,
    bearing: extras?.bearing,
    accuracy: extras?.accuracy,
    missionId: extras?.missionId,
  })
  return response.data
}

export const getFreelancerSubscriptionStatus = async (id: string) => {
  const response = await apiClient.get(`${API_URL}/${id}/subscription`)
  return response.data
}
