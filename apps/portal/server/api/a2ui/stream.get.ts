import { composePage } from '../../composer/compose'
import { allowCompose, composerCache, composerFlights } from '../../composer/instance'
import { composerModel } from '../../composer/model'
import { streamPage } from '../../composer/stream'

// Server-sent events for the personalised page (see streamPage). The page is
// sent whole: the guardrails need the full tree before anything reaches the
// visitor. The client shows the standard page (GET /api/a2ui/page) until then.
// Cached pages cost no model call; over the rate limit the standard page comes back.
export default defineEventHandler(async (event) => {
  const input = profileForEvent(event)
  const model = composerModel(useRuntimeConfig(event))
  const stream = createEventStream(event)
  const abort = new AbortController()
  stream.onClosed(() => abort.abort())

  const send = async (name: string, data: unknown) => {
    if (!abort.signal.aborted) await stream.push({ event: name, data: JSON.stringify(data) })
  }
  const compose = () => composePage({
    input,
    model,
    abortSignal: abort.signal,
    cache: composerCache(event),
    flights: composerFlights,
    allowModelCall: () => allowCompose(event)
  })
  streamPage(send, compose)
    .catch((err: unknown) => console.error('[composer] stream failed', err))
    .finally(() => stream.close())

  return stream.send()
})
