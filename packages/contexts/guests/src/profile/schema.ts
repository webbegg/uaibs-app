// The visitor profile the composer personalises from (research §3).
// Three tiers, kept apart because each has a different legal basis:
//   A. VisitContext   — contextual, per request, never persisted
//   B. SessionSignals — behaviour on this site in this session
//   C. NetworkProfile — cross-hotel history; ONLY with consent or login
// Zod 4 (app side). Not used for A2UI catalog schemas, which need Zod 3.
import { z } from 'zod'

const isoDate = z.iso.date()

export const visitContextSchema = z.object({
  locale: z.string().min(2),
  market: z.string().length(2),
  city: z.string().optional(),
  device: z.enum(['mobile', 'desktop', 'tablet']),
  referrer: z.object({
    kind: z.enum(['search', 'ad', 'meta', 'social', 'direct', 'email']),
    utm: z.record(z.string(), z.string()).optional()
  }).optional(),
  localTime: z.iso.datetime({ offset: true })
})

export const sessionSignalsSchema = z.object({
  searches: z.array(z.object({
    hotelId: z.string().optional(),
    checkIn: isoDate,
    checkOut: isoDate,
    adults: z.int().min(1),
    children: z.array(z.int().min(0).max(17)),
    at: z.iso.datetime({ offset: true })
  })),
  viewed: z.array(z.object({
    kind: z.enum(['room', 'offer', 'experience']),
    id: z.string(),
    dwellMs: z.int().min(0)
  })),
  clicked: z.array(z.string())
})

export const networkProfileSchema = z.object({
  /** Pseudonymous id from a consented first-party id or loyalty login. Never a fingerprint. */
  networkId: z.string(),
  consent: z.object({
    personalization: z.boolean(),
    crossSite: z.boolean(),
    at: z.iso.datetime({ offset: true }),
    /** Brands (legal entities) covered by the consent: joint controllers. */
    brands: z.array(z.string()).min(1)
  }),
  history: z.array(z.object({
    hotelId: z.string(),
    type: z.enum(['search', 'booking']),
    checkIn: isoDate,
    nights: z.int().min(1),
    party: z.object({ adults: z.int().min(1), children: z.int().min(0) }),
    roomType: z.string().optional(),
    ratePlan: z.string().optional(),
    spendTier: z.enum(['value', 'mid', 'premium']).optional()
  })),
  inferred: z.object({
    tripPurpose: z.enum(['business', 'family', 'couple', 'solo', 'group']).optional(),
    leadTimeDays: z.int().min(0).optional(),
    preferredBoard: z.enum(['RO', 'BB', 'HB', 'AI']).optional(),
    interests: z.array(z.string()).optional()
  }).optional(),
  loyaltyTier: z.enum(['none', 'member', 'silver', 'gold']).optional()
})

export const personalizationInputSchema = z.object({
  ctx: visitContextSchema,
  session: sessionSignalsSchema,
  network: networkProfileSchema.optional()
})

export type VisitContext = z.infer<typeof visitContextSchema>
export type SessionSignals = z.infer<typeof sessionSignalsSchema>
export type NetworkProfile = z.infer<typeof networkProfileSchema>
export type PersonalizationInput = z.infer<typeof personalizationInputSchema>
