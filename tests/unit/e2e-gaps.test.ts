import { describe, expect, it } from 'vitest'
import { bufferSpans, gapSpans, judgeSpans, type Mark } from '../e2e/gaps'

const m = (t: number, kind: string): Mark => ({ t, kind })

describe('local-smoothness gap helpers', () => {
  it('a gap spanning the settle boundary is caught (ended at 8 s, next playing at 18 s)', () => {
    const spans = gapSpans([m(8000, 'ended'), m(18000, 'playing')], 0, 30_000)
    expect(spans).toEqual([{ start: 8000, ms: 10_000 }])
    // starts inside the 10 s settle window: held to the loose 7 s bound, so 10 s fails
    expect(judgeSpans(spans, 0, 10_000, 7000, 1500).overrunMs).toBe(3000)
  })

  it('a gap starting after the settle window is held to the strict bound', () => {
    const spans = gapSpans([m(11_000, 'ended'), m(13_000, 'playing')], 0, 30_000)
    expect(judgeSpans(spans, 0, 10_000, 7000, 1500).overrunMs).toBe(500)
  })

  it('a gap within its limit passes, and a late loose-length gap is not excused', () => {
    expect(judgeSpans([{ start: 2000, ms: 5000 }], 0, 10_000, 7000, 1500).overrunMs).toBe(0)
    expect(judgeSpans([{ start: 12_000, ms: 5000 }], 0, 10_000, 7000, 1500).overrunMs).toBe(3500)
  })

  it('a gap still open at the end counts, and buffering spans are found the same way', () => {
    expect(gapSpans([m(1000, 'ended')], 0, 4000)).toEqual([{ start: 1000, ms: 3000 }])
    expect(bufferSpans([m(500, 'phase:buffering'), m(900, 'phase:playing')], 0, 4000)).toEqual([
      { start: 500, ms: 400 }
    ])
  })
})
