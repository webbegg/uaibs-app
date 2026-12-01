// What the page offers a visitor's browser agent (WebMCP). Every page event
// (`PAGE_EVENT_NAMES`) is either a tool, or listed here with the reason an
// agent does not need it, so a new event cannot silently leave agents with
// only DOM or screenshot driving. `test/nuxt/webmcp.test.ts` enforces it.

/** Page events with no agent tool, and why. */
export const AGENT_SKIPPED_EVENTS: Record<string, string> = {
  scrollTo: 'Only scrolls the page to a section; an agent reads the page with get_page_context instead.',
  viewOffer: 'Only scrolls to the rooms; list_offers returns the offers and their terms.'
}
