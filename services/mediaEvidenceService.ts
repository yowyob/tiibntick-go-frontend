import apiClient from '@/lib/axios'

const API_URL = '/api/v1/media/evidence'

export interface EvidenceUploadResponse {
  fileId: string
  fileName: string
  contentType: string
  size: number
  analysisStatus: string
  visibility: string
}

export async function uploadEvidenceFile(
  file: File,
  opts?: { documentType?: string; isPublic?: boolean },
): Promise<EvidenceUploadResponse> {
  const form = new FormData()
  form.append('file', file)
  const response = await apiClient.post<EvidenceUploadResponse>(API_URL, form, {
    params: {
      documentType: opts?.documentType ?? 'EVIDENCE',
      public: opts?.isPublic ?? false,
    },
  })
  return response.data
}

export async function getEvidenceSignedUrl(fileId: string): Promise<string> {
  const response = await apiClient.get<{ url: string }>(`${API_URL}/${fileId}/signed-url`)
  return response.data.url
}
