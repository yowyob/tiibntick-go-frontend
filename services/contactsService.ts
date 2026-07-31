import apiClient from '@/lib/axios'

const API_URL = '/api/v1/contacts'

export interface ContactDTO {
  id: string
  userId: string
  firstName: string
  lastName: string
  email?: string
  phone?: string
}

export interface ContactCreatePayload {
  userId: string
  firstName: string
  lastName: string
  email?: string
  phone?: string
}

export async function listContacts(userId: string, search?: string): Promise<ContactDTO[]> {
  const res = await apiClient.get(`${API_URL}/user/${userId}`, {
    params: search ? { search } : undefined,
  })
  const arr = Array.isArray(res.data) ? res.data : []
  return arr.map((c: any) => ({
    id: String(c.id),
    userId: String(c.userId),
    firstName: c.firstName ?? '',
    lastName: c.lastName ?? '',
    email: c.email,
    phone: c.phone,
  }))
}

export async function createContact(payload: ContactCreatePayload): Promise<ContactDTO> {
  const res = await apiClient.post(API_URL, payload)
  const c = res.data
  return {
    id: String(c.id),
    userId: String(c.userId),
    firstName: c.firstName ?? '',
    lastName: c.lastName ?? '',
    email: c.email,
    phone: c.phone,
  }
}

export async function updateContact(
  id: string,
  payload: Partial<ContactCreatePayload>,
): Promise<ContactDTO> {
  const res = await apiClient.put(`${API_URL}/${id}`, payload)
  const c = res.data
  return {
    id: String(c.id),
    userId: String(c.userId),
    firstName: c.firstName ?? '',
    lastName: c.lastName ?? '',
    email: c.email,
    phone: c.phone,
  }
}

export async function deleteContact(id: string): Promise<void> {
  await apiClient.delete(`${API_URL}/${id}`)
}
