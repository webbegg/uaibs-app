// The portal has no business logic of its own: every /api request (the page,
// the stream, actions, tools, demo endpoints) goes to the api, so the browser
// and server rendering keep talking to one origin. Cookies, the query and
// streamed responses (the page's server-sent events) pass through as they are.
export default defineEventHandler((event) => {
  const apiUrl = useRuntimeConfig(event).apiUrl.replace(/\/+$/, '')
  return proxyRequest(event, `${apiUrl}${event.path}`)
})
