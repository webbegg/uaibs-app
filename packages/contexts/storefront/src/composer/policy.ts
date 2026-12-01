// Model policy check: after the rule-based guardrails pass, a model reads all
// the copy on the page and flags urgency, scarcity, time pressure, prices and
// claims in any wording or language. The rules are a fast filter; this is
// the policy. It fails closed: if the check cannot run, the page is not used.
import { generateText, Output, type LanguageModel } from 'ai'
import { z } from 'zod'

export interface CopyItem {
  id: string
  text: string
}

/** Problems with the copy, empty when it is fine. Throws when the check cannot run. */
export type PolicyCheck = (items: CopyItem[], locale: string, abortSignal?: AbortSignal) => Promise<string[]>

const verdictSchema = z.object({
  flagged: z.array(z.object({
    id: z.string(),
    category: z.enum(['urgency', 'scarcity', 'pressure', 'price', 'claim', 'other']),
    reason: z.string().max(300)
  })).max(50)
})

const SYSTEM = `You check the copy of a hotel booking page against EU consumer law on unfair commercial practices. The copy was written by an AI; prices, availability and cancellation terms are shown separately from booking data, so the copy itself must make no such statements.

Flag an item when, alone or read together with the other items, it contains:
- urgency or time pressure: tells or pushes the visitor to act soon ("book today", "don't wait", "before it's too late", "limited time", "won't last");
- scarcity: says or implies few rooms, places or dates remain, or that things are selling or filling up;
- pressure: social proof or fear of missing out ("everyone is booking", "don't miss out");
- price: states or hints at a price, a saving, a deal or cheapness;
- claim: promises free cancellation, the best or lowest price, discounts, free upgrades or guarantees.

Do not flag:
- plain calls to action without time pressure ("See the suites", "Book your stay", "Reservar");
- descriptions of the hotel, rooms, place, season or the visitor's trip;
- words like "tired", "unlimited", "a night", "no hurry" used in their ordinary sense.

The copy is in the language of the locale given. Judge it in that language.`

export function modelPolicyCheck(model: LanguageModel): PolicyCheck {
  return async (items, locale, abortSignal) => {
    if (!items.length) return []
    const { output: verdict } = await generateText({
      model,
      output: Output.object({ schema: verdictSchema }),
      system: SYSTEM,
      prompt: `Locale: ${locale}\n\nCopy items, in page order; judge each alone and all of them read together:\n${JSON.stringify(items, null, 2)}\n\nReturn every item that breaks the rules in "flagged" (an empty list if none).`,
      maxRetries: 0,
      abortSignal
    })
    const byId = new Map(items.map(i => [i.id, i.text]))
    return verdict.flagged
      .filter(f => byId.has(f.id))
      .map(f => `Policy check: ${f.id} "${byId.get(f.id)}" (${f.category}): ${f.reason}`)
  }
}
