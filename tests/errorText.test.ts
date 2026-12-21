import { describe, expect, it } from 'vitest'
import { errorStatus, errorText } from '@/lib/client/errors'

const axiosError = (status: number, data: unknown, message = `Request failed with status code ${status}`) =>
  Object.assign(new Error(message), { response: { status, data } })

describe('errorText', () => {
  it('lit le message imbriqué de l\'enveloppe d\'erreur du Core (refus de permission)', () => {
    const err = axiosError(403, {
      status: 'ERROR',
      error: { code: 'ROLE_FORBIDDEN', message: "Access denied: permission 'announcement:create' is required." },
    })
    expect(errorText(err)).toBe("Access denied: permission 'announcement:create' is required.")
    expect(errorStatus(err)).toBe(403)
  })

  it('garde la lecture des formes plates et des textes simples', () => {
    expect(errorText(axiosError(403, { message: 'An announcement can only be published for yourself' }))).toBe('An announcement can only be published for yourself')
    expect(errorText(axiosError(400, { error: 'bad_request' }))).toBe('bad_request')
    expect(errorText(axiosError(502, 'Gateway down'))).toBe('Gateway down')
  })

  it('retombe sur le message de l\'erreur, puis sur le texte de repli, quand le corps est vide', () => {
    expect(errorText(axiosError(403, ''))).toBe('Request failed with status code 403')
    expect(errorText(undefined, 'repli')).toBe('repli')
  })
})
