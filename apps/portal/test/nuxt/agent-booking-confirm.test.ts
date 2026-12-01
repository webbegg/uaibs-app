import { describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import AgentBookingConfirm from '#storefront-ui/components/AgentBookingConfirm.vue'
import type { QuoteView } from '@uai/storefront/page-data'

const QUOTE: QuoteView = {
  roomId: 'mallorca-family-suite',
  roomName: 'Family Suite',
  ratePlanId: 'flex',
  ratePlanName: 'Flexible',
  board: 'HB',
  nights: 4,
  totalCents: 123_400,
  freeCancellation: true,
  freeCancellationHours: 48,
  stay: { checkIn: '2027-08-10', checkOut: '2027-08-14', adults: 2, children: [6] }
}

const part = (name: string) => document.body.querySelector<HTMLElement>(`[data-part="${name}"]`)

describe('AgentBookingConfirm', () => {
  it('shows the priced choice in the page language and answers with the visitor\'s click', async () => {
    const w = await mountSuspended(AgentBookingConfirm, { props: { quote: QUOTE, locale: 'de-DE', currency: 'EUR' }, attachTo: document.body })
    await flushPromises()
    expect(document.body.textContent).toContain('Ihr Assistent möchte das für Sie buchen')
    expect(part('agent-confirm')!.textContent).toMatch(/Family Suite[\s\S]*Halbpension[\s\S]*1\.234\s€/)

    part('agent-confirm-button')!.click()
    part('agent-decline')!.click()
    expect(w.emitted('answer')).toEqual([[true], [false]])
    w.unmount()
  })

  it('is closed without a quote', async () => {
    const w = await mountSuspended(AgentBookingConfirm, { props: {}, attachTo: document.body })
    await flushPromises()
    expect(part('agent-confirm')).toBeNull()
    w.unmount()
  })
})
