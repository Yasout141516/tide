/** Pure timing helpers for the local-smoothness spec (no Playwright, so they are unit-tested). */
export type Mark = { t: number; kind: string }
export type Span = { start: number; ms: number }

/** Silences between a clip ending and the next one playing; one still open at `to` counts up to `to`. */
export function gapSpans(all: Mark[], from: number, to: number): Span[] {
  const out: Span[] = []
  let endedAt: number | null = null
  for (const m of all) {
    if (m.t < from || m.t > to) continue
    if (m.kind === 'ended') endedAt = m.t
    else if (m.kind === 'playing' && endedAt !== null) {
      out.push({ start: endedAt, ms: m.t - endedAt })
      endedAt = null
    }
  }
  if (endedAt !== null) out.push({ start: endedAt, ms: to - endedAt })
  return out
}

/** Waits in the buffering phase; one still open at `to` counts up to `to`. */
export function bufferSpans(all: Mark[], from: number, to: number): Span[] {
  const out: Span[] = []
  let bufferAt: number | null = null
  for (const m of all) {
    if (m.t < from || m.t > to) continue
    if (m.kind === 'phase:buffering') bufferAt = m.t
    else if (m.kind.startsWith('phase:') && bufferAt !== null) {
      out.push({ start: bufferAt, ms: m.t - bufferAt })
      bufferAt = null
    }
  }
  if (bufferAt !== null) out.push({ start: bufferAt, ms: to - bufferAt })
  return out
}

/**
 * The longest span, each judged by where it STARTS: one starting before `tChange + settleMs` is held to
 * `looseMs`, any later one to `strictMs`. Returns the largest ratio-free overrun (ms over its own limit,
 * 0 when every span is within its limit) and the longest span overall.
 */
export function judgeSpans(
  spans: Span[],
  tChange: number,
  settleMs: number,
  looseMs: number,
  strictMs: number
): { overrunMs: number; worstMs: number } {
  let overrunMs = 0
  let worstMs = 0
  for (const s of spans) {
    const limit = s.start < tChange + settleMs ? looseMs : strictMs
    overrunMs = Math.max(overrunMs, s.ms - limit)
    worstMs = Math.max(worstMs, s.ms)
  }
  return { overrunMs: Math.max(0, overrunMs), worstMs }
}
