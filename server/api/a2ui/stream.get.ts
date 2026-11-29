import { composePage } from '../../composer/compose'
import { composerModel } from '../../composer/model'
import { streamPage } from '../../composer/stream'

// Server-sent events for the personalised page (see streamPage). The page is
// sent whole: the guardrails need the full tree before anything reaches the
// visitor. The client shows the standard page until then (T9).
export default defineEventHandler(async (event) => {
  const input = profileForEvent(event)
  const model = composerModel(useRuntimeConfig(event))
  const stream = createEventStream(event)
  const abort = new AbortController()
  stream.onClosed(() => abort.abort())

  const send = async (name: string, data: unknown) => {
    if (!abort.signal.aborted) await stream.push({ event: name, data: JSON.stringify(data) })
  }
  streamPage(send, () => composePage({ input, model, abortSignal: abort.signal }))
    .catch((err: unknown) => console.error('[composer] stream failed', err))
    .finally(() => stream.close())

  return stream.send()
})
