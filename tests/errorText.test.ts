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

describe('errorText — refus typés du Core', () => {
  it('traduit un 429 avec l’attente demandée, 60 s par défaut', async () => {
    const { retryAfterSeconds } = await import('@/lib/client/errors')
    const e = Object.assign(new Error('x'), { response: { status: 429, data: { code: 'RATE_LIMITED' }, headers: { 'retry-after': '42' } } })
    expect(retryAfterSeconds(e)).toBe(42)
    expect(retryAfterSeconds(axiosError(429, {}))).toBe(60)
    expect(errorText(e)).not.toBe('x')
  })

  it('reconnaît le code à la racine, dans properties ou dans l’enveloppe error, sans toucher aux autres erreurs', async () => {
    const { coreProblem, coreErrorText } = await import('@/lib/client/errors')
    expect(coreProblem(axiosError(409, { code: 'RELAY_FULL', capacity: 20 }))).toMatchObject({ code: 'RELAY_FULL', props: { capacity: 20 } })
    expect(coreProblem(axiosError(409, { properties: { code: 'RELAY_CLOSED', nextOpening: '2027-01-02T08:00:00Z' } }))?.code).toBe('RELAY_CLOSED')
    expect(coreProblem(axiosError(422, { error: { code: 'PROOF_REQUIRED', message: 'm' } }))?.code).toBe('PROOF_REQUIRED')
    expect(coreErrorText(axiosError(409, { code: 'SOMETHING_ELSE' }))).toBeNull()
    expect(coreErrorText(axiosError(500, 'boom'))).toBeNull()
    expect(coreErrorText(axiosError(409, { code: 'CASH_CLOSURE_REQUIRED' }))).toContain('caisse')
  })
})
