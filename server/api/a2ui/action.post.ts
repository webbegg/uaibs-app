import { ActionError, handleAction } from '../../composer/actions'

// One A2UI action message from the page. Answers with the A2UI messages to
// apply (`updateDataModel`), or `handled: false` for events the client owns.
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  try {
    return handleAction(profileForEvent(event), body)
  } catch (err) {
    if (err instanceof ActionError) throw createError({ statusCode: 400, statusMessage: 'Bad action', data: { message: err.message } })
    throw err
  }
})
