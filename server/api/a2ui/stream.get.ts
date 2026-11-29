import { composePage } from '../../composer/compose'
import { composerModel } from '../../composer/model'

// Server-sent events for the personalised page:
//   status {phase}           → the composer started
//   a2ui   {messages, source} → the page, after the guardrails (or the standard page)
//   done
// The page is sent whole: the guardrails need the full tree before anything
// reaches the visitor. The client shows the standard page until then (T9).
export default defineEventHandler(async (event) => {
  const input = profileForEvent(event)
  const model = composerModel(useRuntimeConfig(event))
  const stream = createEventStream(event)
  const abort = new AbortController()
  stream.onClosed(() => abort.abort())

  const run = async () => {
    await stream.push({ event: 'status', data: JSON.stringify({ phase: 'composing' }) })
    const result = await composePage({ input, model, abortSignal: abort.signal })
    if (result.source === 'fallback' && result.fallbackReason !== 'no-model') {
      console.warn('[composer] standard page served', { reason: result.fallbackReason, attempts: result.attempts })
    }
    await stream.push({ event: 'a2ui', data: JSON.stringify({ messages: result.messages, source: result.source }) })
    await stream.push({ event: 'done', data: '{}' })
  }
  run()
    .catch((err: unknown) => {
      if (!abort.signal.aborted) console.error('[composer] stream failed', err)
    })
    .finally(() => stream.close())

  return stream.send()
})
