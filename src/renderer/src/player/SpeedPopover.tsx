import * as Popover from '@radix-ui/react-popover'
import { SPEEDS, speedLabel } from '../../../shared/voices'
import { usePlayerActions, usePlayerState } from './PlayerContext'

const trigger = `inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-[7px] whitespace-nowrap rounded-[11px] border-0 bg-soft px-[13px] py-[9px] font-sans text-[13px] font-extrabold text-soft-ink disabled:cursor-default disabled:opacity-60`

/**
 * The speed button and its popover: the five speeds. The button shows the effective speed, which
 * Finish in… can raise above her own choice; the radios show her own choice.
 */
export function SpeedPopover({ disabled }: { disabled: boolean }): React.JSX.Element {
  const { snapshot, chosenSpeed } = usePlayerState()
  const { setSpeed } = usePlayerActions()
  const label = speedLabel(snapshot.speed)
  const checkedIdx = SPEEDS.findIndex((s) => s === chosenSpeed)
  const tabbable = checkedIdx < 0 ? 0 : checkedIdx

  /** ARIA radiogroup keys: arrows move and select, wrapping at the ends. */
  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, i: number): void => {
    const step =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : 0
    if (step === 0) return
    e.preventDefault()
    const next = (i + step + SPEEDS.length) % SPEEDS.length
    setSpeed(SPEEDS[next])
    const radios = e.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="radio"]')
    radios?.[next]?.focus()
  }
  return (
    <Popover.Root>
      <Popover.Trigger className={trigger} disabled={disabled} aria-label={`Speed, ${label}`}>
        {label}{' '}
        <span aria-hidden="true" className="font-sans">
          ▾
        </span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="top"
          align="end"
          sideOffset={10}
          collisionPadding={12}
          aria-label="Choose a speed"
          className="z-50 w-[min(340px,calc(100vw-24px))] rounded-[18px] border border-border bg-surface p-3.5 shadow-[0_12px_32px_var(--shadow)] outline-none"
        >
          <h2 className="m-0 mb-2 px-1 font-sans text-[13px] font-extrabold text-soft-ink">
            Choose a speed
          </h2>
          <div
            role="radiogroup"
            aria-label="Speed"
            className="flex gap-1 rounded-[14px] bg-soft p-1"
          >
            {SPEEDS.map((s, i) => {
              const on = s === chosenSpeed
              return (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  tabIndex={i === tabbable ? 0 : -1}
                  onKeyDown={(e) => onKeyDown(e, i)}
                  onClick={() => setSpeed(s)}
                  className={`min-h-9 flex-1 cursor-pointer rounded-[10px] border-0 px-1 font-sans text-[12.5px] font-extrabold transition-colors duration-150 motion-reduce:transition-none ${on ? 'bg-primary text-on-primary' : 'bg-transparent text-soft-ink hover:bg-surface'}`}
                >
                  {speedLabel(s)}
                </button>
              )
            })}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
