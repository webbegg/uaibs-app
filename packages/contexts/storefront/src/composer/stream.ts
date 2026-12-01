import type { ComposeResult } from './compose'

export type SendEvent = (event: 'status' | 'a2ui' | 'error' | 'done', data: unknown) => Promise<void>

interface Logger {
  warn: (...args: unknown[]) => void
  error: (...args: unknown[]) => void
}

/**
 * The events of /api/a2ui/stream: `status`, then `a2ui` with the page (or
 * `error` if no page could be built), then always `done`. Every rejected
 * model answer is logged, including those a retry fixed.
 */
export async function streamPage(send: SendEvent, compose: () => Promise<ComposeResult>, log: Logger = console): Promise<void> {
  await send('status', { phase: 'composing' })
  try {
    const result = await compose()
    const rejected = result.attempts.filter(a => a.problems.length)
    if (rejected.length && result.fallbackReason !== 'aborted') {
      log.warn('[composer] model answers rejected', { source: result.source, fallbackReason: result.fallbackReason, problems: rejected.map(a => a.problems) })
    }
    await send('a2ui', { messages: result.messages, source: result.source })
  } catch (err) {
    log.error('[composer] page could not be composed', err)
    await send('error', { message: 'The page could not be composed.' })
  }
  await send('done', {})
}
