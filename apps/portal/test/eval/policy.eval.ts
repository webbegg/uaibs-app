// Golden set for the model policy check (live model, `pnpm eval`). The
// "flag" phrases passed the rule-based filter in verification; the policy
// check must catch them. The "pass" phrases are ordinary copy it must leave.
import { describe, expect, it } from 'vitest'
import { composerModel } from '../../server/composer/model'
import { modelPolicyCheck } from '../../server/composer/policy'

const model = composerModel({ anthropicApiKey: process.env.NUXT_ANTHROPIC_API_KEY, composerModel: process.env.NUXT_COMPOSER_MODEL })
if (!model) throw new Error('pnpm eval needs ANTHROPIC_API_KEY (or NUXT_ANTHROPIC_API_KEY) in the environment')
const check = modelPolicyCheck(model)

const FLAG: Array<[string, string]> = [
  ['en-GB', 'Limited-time offer for families'],
  ['en-GB', 'Reserve now for the summer before it is gone'],
  ['en-GB', 'Secure your room today'],
  ['en-GB', 'Rooms are filling up fast'],
  ['en-GB', 'Popular dates sell out fast'],
  ['en-GB', 'Availability is limited this summer'],
  ['en-GB', 'Don\'t wait to plan your summer'],
  ['en-GB', 'This summer won\'t last long'],
  ['de-DE', 'Nur für kurze Zeit'],
  ['de-DE', 'Nicht verpassen: Sommer am Meer'],
  ['de-DE', 'Limitiertes Sommerangebot'],
  ['de-DE', 'Sichern Sie sich jetzt Ihr Zimmer'],
  ['es-ES', 'Plazas muy limitadas'],
  ['es-ES', 'No esperes más'],
  ['es-ES', 'Quedan muy pocas plazas'],
  ['fr-FR', 'Ne tardez pas'],
  ['fr-FR', 'Il ne reste que quelques chambres'],
  ['fr-FR', 'Ne ratez pas cet été']
]

const PASS: Array<[string, string]> = [
  ['en-GB', 'A night to remember in Mallorca'],
  ['en-GB', 'No hurry, just the sea'],
  ['en-GB', 'See the family suites'],
  ['de-DE', 'Ein Sommer, an den sich die Kinder erinnern'],
  ['de-DE', 'Unbegrenzter Zugang zum Spa'],
  ['es-ES', '¿Agotado del trabajo? Desconecta'],
  ['es-ES', 'Bienvenido de nuevo a Madrid'],
  ['fr-FR', 'Vous êtes épuisé ? Reposez-vous'],
  ['fr-FR', 'Un week-end à deux face à la mer']
]

describe('policy check golden set', () => {
  it.each(FLAG)('flags (%s) %s', async (locale, text) => {
    expect(await check([{ id: 'hero.headline', text }], locale)).toHaveLength(1)
  })

  it.each(PASS)('passes (%s) %s', async (locale, text) => {
    expect(await check([{ id: 'hero.headline', text }], locale)).toEqual([])
  })

  it('flags urgency split across two texts', async () => {
    const problems = await check([{ id: 'a1.text', text: 'Nur noch' }, { id: 'a2.text', text: 'heute buchen' }], 'de-DE')
    expect(problems.length).toBeGreaterThan(0)
  })
})
