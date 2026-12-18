import { describe, expect, it } from 'vitest'
import { fitWithin, humanSize, proofSlotsFor, MAX_PROOF_SIDE } from '@/lib/imageProof'

describe('fitWithin', () => {
  it('réduit en gardant le ratio, jamais en agrandissant', () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: MAX_PROOF_SIDE, height: 1200 })
    expect(fitWithin(3000, 4000)).toEqual({ width: 1200, height: MAX_PROOF_SIDE })
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 })
    expect(fitWithin(1600, 1600)).toEqual({ width: 1600, height: 1600 })
  })
  it('dimensions invalides → 0x0', () => {
    expect(fitWithin(0, 100)).toEqual({ width: 0, height: 0 })
    expect(fitWithin(NaN, 100)).toEqual({ width: 0, height: 0 })
  })
})

describe('proofSlotsFor', () => {
  it('photo au retrait, photo + signature à la remise, rien en route', () => {
    expect(proofSlotsFor('PICKED_UP').map((s) => s.kind)).toEqual(['PICKUP_PHOTO'])
    expect(proofSlotsFor('DELIVERED').map((s) => s.kind)).toEqual(['DELIVERY_PHOTO', 'SIGNATURE'])
    expect(proofSlotsFor('AT_RELAY_POINT').map((s) => s.kind)).toEqual(['DELIVERY_PHOTO', 'SIGNATURE'])
    expect(proofSlotsFor('IN_TRANSIT')).toEqual([])
  })
})

describe('humanSize', () => {
  it('formate octets, Ko, Mo', () => {
    expect(humanSize(500)).toBe('500 o')
    expect(humanSize(2048)).toBe('2 Ko')
    expect(humanSize(3 * 1024 * 1024)).toBe('3.0 Mo')
  })
})
