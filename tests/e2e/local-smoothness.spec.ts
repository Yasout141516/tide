/**
 * Playback smoothness on her real readings, in the real app with the real voice. The readings live
 * only in the git-ignored `local-fixtures/` folder, so this spec has no tests on CI or on any machine
 * without them. Test names carry the reading's index only, and nothing from a reading (name, title,
 * text) is ever logged or asserted on; only timings are printed.
 *
 * For each reading: start mid-reading, press Play and listen for about a minute. Then change the speed
 * and the voice with the player-bar buttons and listen on. The audio element's own events say when it
 * played and when it ended, and its mirrored data-phase says when it was waiting for audio, so:
 *   - no silence longer than GAP_MS between one clip ending and the next one playing;
 *   - no stall (the player waiting for audio longer than GAP_MS, or in the error phase);
 * both through the minute, after the speed change and after the voice change (where the one hand-off
 * right after the change has the looser, documented VOICE_CHANGE_GAP_MS: a known issue).
 * The first audio after Play (the minute is counted from it) has its own, looser bound (FIRST_AUDIO_MS): it is one short clip of
 * synthesis on a machine that may be busy, not a hand-off.
 */
import { copyFileSync, existsSync, readdirSync } from 'fs'
import { mkdtemp } from 'fs/promises'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { test, expect, type Page } from '@playwright/test'
import { clickAddReading, clickSentence, closeShelf } from './helpers'
import { launchTide } from './launch'
import { bufferSpans, gapSpans, judgeSpans } from './gaps'

const DIR = resolve(__dirname, '..', '..', 'local-fixtures')
const pdfs = existsSync(DIR)
  ? readdirSync(DIR)
      .filter((f) => f.toLowerCase().endsWith('.pdf'))
      .sort()
  : []

/** The longest silence or wait she should ever hear between two clips. */
const GAP_MS = 1500
/**
 * KNOWN ISSUE (left for now, decided 2026-12-01): after a voice change the worker finishes its in-flight
 * chunk before it honours the cancel (up to about 5 s), so the first hand-off after the change can be
 * longer than GAP_MS. Worst seen on her readings: a 3.4 s gap and 5.9 s of buffering. This looser bound
 * applies to that one gap only; every other gap, including later ones after a voice change, keeps GAP_MS.
 */
const VOICE_CHANGE_GAP_MS = 7000
/** How long after the change the known issue may show (the hand-off to the new voice can be the 2nd or 3rd clip). */
const VOICE_SETTLE_MS = 10_000
/** From pressing Play to the first sound: one short clip of synthesis (cold or busy machines are slower). */
const FIRST_AUDIO_MS = 12_000
const LISTEN_MS = 60_000
const AFTER_CHANGE_MS = 25_000

type Mark = { t: number; kind: string }

/** Records the audio element's events and phase changes (timestamps from performance.now) in the page. */
async function installProbe(win: Page): Promise<void> {
  await win.evaluate(() => {
    const el = document.querySelector('audio[data-phase]') as HTMLAudioElement
    const w = window as unknown as { __marks: { t: number; kind: string }[] }
    w.__marks = []
    const mark = (kind: string): void => {
      w.__marks.push({ t: performance.now(), kind })
    }
    for (const ev of ['playing', 'ended', 'waiting', 'stalled', 'error'])
      el.addEventListener(ev, () => mark(ev))
    new MutationObserver(() => mark(`phase:${el.dataset.phase}`)).observe(el, {
      attributes: true,
      attributeFilter: ['data-phase']
    })
    mark(`phase:${el.dataset.phase}`)
  })
}

const now = (win: Page): Promise<number> => win.evaluate(() => performance.now())
const marks = (win: Page): Promise<Mark[]> =>
  win.evaluate(() => (window as unknown as { __marks: Mark[] }).__marks)

/** The longest wait between a clip ending and the next one playing, and the longest buffering, from `from` on. */
function worst(
  all: Mark[],
  from: number,
  to: number
): { gapMs: number; bufferMs: number; error: boolean } {
  let gapMs = 0
  let bufferMs = 0
  let endedAt: number | null = null
  let bufferAt: number | null = null
  let error = false
  for (const m of all) {
    if (m.t < from || m.t > to) continue
    if (m.kind === 'ended') endedAt = m.t
    else if (m.kind === 'playing' && endedAt !== null) {
      gapMs = Math.max(gapMs, m.t - endedAt)
      endedAt = null
    }
    if (m.kind === 'phase:buffering') bufferAt = m.t
    else if (m.kind.startsWith('phase:') && bufferAt !== null) {
      bufferMs = Math.max(bufferMs, m.t - bufferAt)
      bufferAt = null
    }
    if (m.kind === 'phase:error' || m.kind === 'error') error = true
  }
  // Still waiting when the window closed counts too.
  if (endedAt !== null) gapMs = Math.max(gapMs, to - endedAt)
  if (bufferAt !== null) bufferMs = Math.max(bufferMs, to - bufferAt)
  return { gapMs, bufferMs, error }
}

pdfs.forEach((file, i) => {
  test(`local reading ${i + 1}: about a minute of playback, then a speed and a voice change, without a gap`, async () => {
    test.setTimeout(360_000)
    const dest = join(await mkdtemp(join(tmpdir(), 'tide-pdf-')), 'reading.pdf')
    copyFileSync(join(DIR, file), dest)

    const app = await launchTide({
      TIDE_USER_DATA: await mkdtemp(join(tmpdir(), 'tide-e2e-')),
      TIDE_OFFLINE_GUARD: '1'
    })
    const win = await app.firstWindow()
    await app.evaluate(({ dialog }, p) => {
      dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [p] })) as never
    }, dest)
    await clickAddReading(win)
    await win
      .getByRole('dialog', { name: 'Which course is this for?' })
      .getByRole('button', { name: 'Skip' })
      .click()
    await closeShelf(win)
    await expect(win.locator('[data-sentence-count]')).toBeVisible({ timeout: 90_000 })
    const play = win.getByRole('button', { name: 'Play', exact: true })
    await expect(play).toBeEnabled({ timeout: 60_000 })

    // Start mid-reading: the first sentence from 40% in that has a place on a page.
    const count = Number(
      await win.locator('[data-sentence-count]').getAttribute('data-sentence-count')
    )
    let picked = false
    for (
      let id = Math.floor(count * 0.4);
      id < Math.min(count, Math.floor(count * 0.4) + 12);
      id++
    ) {
      try {
        await clickSentence(win, id)
        picked = true
        break
      } catch {
        // no place on a page (or hidden): try the next one
      }
    }
    expect(picked).toBe(true)

    await installProbe(win)
    const phase = (): Promise<string | null> =>
      win.locator('audio[data-phase]').getAttribute('data-phase')

    // Play, and the first audio.
    const t0 = await now(win)
    await play.click()
    await expect.poll(phase, { timeout: 90_000, intervals: [50] }).toBe('playing')
    const firstAudioMs = (await now(win)) - t0
    // The minute.
    await win.waitForTimeout(LISTEN_MS)
    const tMinute = await now(win)
    const minute = worst(await marks(win), t0 + firstAudioMs + 1, tMinute)

    // Speed, through the player bar.
    const tSpeed = await now(win)
    await win.getByRole('button', { name: /^Speed, / }).click()
    await win.getByRole('radio', { name: '1.5×' }).click()
    await expect(win.getByRole('button', { name: 'Speed, 1.5×' })).toBeVisible()
    await win.keyboard.press('Escape')
    await win.waitForTimeout(AFTER_CHANGE_MS)
    const tSpeedEnd = await now(win)
    const speed = worst(await marks(win), tSpeed, tSpeedEnd)

    // Voice, through the player bar (not the one she has now).
    const voiceButton = win.getByRole('button', { name: /^Voice: / })
    const current = (await voiceButton.getAttribute('aria-label')) ?? ''
    await voiceButton.click() // opens the menu: the change is only made by the choice below
    const dialog = win.getByRole('dialog', { name: 'Choose a voice' })
    const choice = dialog.getByRole('button', {
      name: current.includes('George') ? /^Puck/ : /^George/
    })
    const tVoice = await now(win) // the moment the new voice is actually chosen
    await choice.click()
    await win.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await win.waitForTimeout(AFTER_CHANGE_MS)
    const tVoiceEnd = await now(win)
    const voiceMarks = await marks(win)
    // One pass over the whole window; each gap is judged by where it starts: only one starting in the first
    // VOICE_SETTLE_MS after the change may show the known issue, every later one keeps GAP_MS.
    const voiceGap = judgeSpans(
      gapSpans(voiceMarks, tVoice, tVoiceEnd),
      tVoice,
      VOICE_SETTLE_MS,
      VOICE_CHANGE_GAP_MS,
      GAP_MS
    )
    const voiceBuffer = judgeSpans(
      bufferSpans(voiceMarks, tVoice, tVoiceEnd),
      tVoice,
      VOICE_SETTLE_MS,
      VOICE_CHANGE_GAP_MS,
      GAP_MS
    )
    const voiceError = worst(voiceMarks, tVoice, tVoiceEnd).error

    console.log(
      `local reading ${i + 1}: first audio ${Math.round(firstAudioMs)} ms; ` +
        `minute gap ${Math.round(minute.gapMs)} ms / buffering ${Math.round(minute.bufferMs)} ms; ` +
        `after speed ${Math.round(speed.gapMs)} / ${Math.round(speed.bufferMs)} ms; ` +
        `after voice ${Math.round(voiceGap.worstMs)} / ${Math.round(voiceBuffer.worstMs)} ms`
    )
    expect(await phase()).toBe('playing')
    expect(firstAudioMs).toBeLessThanOrEqual(FIRST_AUDIO_MS)
    for (const w of [minute, speed]) {
      expect(w.error).toBe(false)
      expect(w.gapMs).toBeLessThanOrEqual(GAP_MS)
      expect(w.bufferMs).toBeLessThanOrEqual(GAP_MS)
    }
    // The voice change: gaps judged by their start time (see VOICE_CHANGE_GAP_MS and VOICE_SETTLE_MS).
    expect(voiceError).toBe(false)
    expect(voiceGap.overrunMs).toBe(0)
    expect(voiceBuffer.overrunMs).toBe(0)
    await app.close()
  })
})
