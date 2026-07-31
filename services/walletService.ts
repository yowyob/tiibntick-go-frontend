import apiClient from '@/lib/axios'

const API_URL = '/billing/wallet'

export interface WalletBalance {
  walletId: string
  userId: string
  available: number
  reserved: number
  currency: string
  status: string
}

export interface WalletTransaction {
  id: string
  type: string
  amount: number
  currency: string
  referenceId?: string
  description?: string
  status?: string
  createdAt?: string
}

export async function getWalletBalance(userId: string, tenantId: string): Promise<WalletBalance> {
  const res = await apiClient.get(`${API_URL}/${userId}/balance`, {
    params: { tenantId },
  })
  const d = res.data
  return {
    walletId: String(d.walletId ?? d.id ?? ''),
    userId: String(d.userId ?? userId),
    available: Number(d.availableBalance ?? d.balance ?? d.available ?? 0),
    reserved: Number(d.reservedBalance ?? d.reserved ?? 0),
    currency: d.currency ?? 'XAF',
    status: d.status ?? 'ACTIVE',
  }
}

export async function getWalletTransactions(
  userId: string,
  tenantId: string,
): Promise<WalletTransaction[]> {
  const res = await apiClient.get(`${API_URL}/${userId}/transactions`, {
    params: { tenantId },
  })
  const arr = Array.isArray(res.data) ? res.data : []
  return arr.map((t: any) => ({
    id: String(t.id ?? t.transactionId ?? ''),
    type: t.type ?? t.transactionType ?? 'UNKNOWN',
    amount: Number(t.amount ?? 0),
    currency: t.currency ?? 'XAF',
    referenceId: t.referenceId,
    description: t.description,
    status: t.status,
    createdAt: t.createdAt ?? t.occurredAt,
  }))
}

export async function creditWallet(
  userId: string,
  tenantId: string,
  body: { amount: number; currency?: string; referenceId?: string; description?: string },
) {
  const res = await apiClient.post(
    `${API_URL}/${userId}/credit`,
    {
      amount: body.amount,
      currency: body.currency ?? 'XAF',
      referenceId: body.referenceId,
      description: body.description,
    },
    { params: { tenantId } },
  )
  return res.data
}
