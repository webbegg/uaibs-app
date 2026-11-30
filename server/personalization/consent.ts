// What of the network profile the visitor's consent lets us use. Every
// reader of the network profile (intent, audience report) goes through here.
//
// The hotels belong to several legal entities (brands), which act as joint
// controllers. The consent says:
// - personalization: whether the profile may personalise the page at all;
// - brands: whose data may be used. Stays at hotels of other brands, or of
//   hotels we do not know, are left out;
// - crossSite: whether data of one brand may be combined with another's.
//   Without it, only the stays at the brand of the visitor's most frequent
//   hotel are used.
// The network-wide inferences (trip purpose, lead time, interests, board)
// and the network loyalty tier were drawn from all the stays, so they are
// used only with cross-brand consent that covers every stay's brand, and
// only when there are stays (nothing shows whose data they came from).
//
// A mocked consent model, pending legal review before production.
import type { NetworkProfile } from '../../shared/profile/schema'
import { HOTELS } from '../mocks/network'

const brandOf = (hotelId: string) => HOTELS.find(h => h.id === hotelId)?.brand

/** Most frequent value; ties go to the earliest. */
function mode<T>(values: T[]): T | undefined {
  let best: T | undefined
  let bestCount = 0
  for (const v of values) {
    const count = values.filter(x => x === v).length
    if (count > bestCount) [best, bestCount] = [v, count]
  }
  return best
}

/** The part of the network profile the consent covers; undefined when none. */
export function consentedNetwork(network: NetworkProfile | undefined): NetworkProfile | undefined {
  if (!network?.consent.personalization) return undefined
  const { consent } = network
  const covered = network.history.filter((h) => {
    const brand = brandOf(h.hotelId)
    return brand !== undefined && consent.brands.includes(brand)
  })
  const { inferred: _inferred, loyaltyTier: _loyaltyTier, ...rest } = network
  if (consent.crossSite) return covered.length && covered.length === network.history.length ? network : { ...rest, history: covered }
  const anchor = brandOf(mode(covered.map(h => h.hotelId)) ?? '')
  return { ...rest, history: covered.filter(h => brandOf(h.hotelId) === anchor) }
}
