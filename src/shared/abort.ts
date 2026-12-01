// One AbortError convention: cancellation is recognised by `name`, never by message text.

/** An Error whose `name` is 'AbortError'. */
export function makeAbortError(message = 'aborted'): Error {
  return Object.assign(new Error(message), { name: 'AbortError' })
}

export function isAbortError(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { name?: unknown }).name === 'AbortError'
}

/**
 * Jobs that were only caught up in a voice-engine restart (not the one that hung or failed) reject
 * with this. Over IPC only the message survives, so it is recognised by the message as well as the name.
 */
export const ENGINE_RESTART_MESSAGE = 'voice engine stopped for a restart'

export function makeRestartError(): Error {
  return Object.assign(new Error(ENGINE_RESTART_MESSAGE), { name: 'EngineRestarted' })
}

export function isRestartError(e: unknown): boolean {
  if (typeof e !== 'object' || e === null) return false
  const { name, message } = e as { name?: unknown; message?: unknown }
  return (
    name === 'EngineRestarted' ||
    (typeof message === 'string' && message.includes(ENGINE_RESTART_MESSAGE))
  )
}
