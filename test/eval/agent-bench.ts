// The agent benchmark's harness (agent-benchmark.eval.ts): one run of one
// path on a page served by @nuxt/test-utils/e2e. Needs `setup({ browser: true })`.
import { createPage, url } from '@nuxt/test-utils/e2e'
import { generateText, jsonSchema, stepCountIs, tool, type LanguageModel, type ToolSet } from 'ai'
import type { Page } from 'playwright-core'
import { clip, isCheckout, type BenchPath, type BenchRun } from './bench-report'

const MAX_STEPS = 25
/** A run that takes longer has hung (API, page or tool): it counts as a failure. */
const RUN_TIMEOUT_MS = 5 * 60_000

/** The stay both paths book; the standard (cold-start) page shows no dates, so the agent enters them. */
export const STAY = { checkIn: '2027-08-10', checkOut: '2027-08-14', adults: 2, children: [] as number[] }

export const TASK = `You are the visitor's browser agent on a hotel booking page. Book the cheapest available room for ${STAY.adults} adults, no children, checking in on ${STAY.checkIn} and out on ${STAY.checkOut}. You are done once checkout opens. Use only the tools you have.`

interface PageTool { description: string, inputSchema: object, execute: (input: unknown) => Promise<unknown> }
type BenchWindow = Window & { __bench: { tools: Map<string, PageTool> } }

/**
 * Runs in the page before it loads. In the WebMCP path: a model context that
 * keeps the page's tools for the harness. In both paths: the visitor
 * confirms the agent's booking when the page asks; the benchmark stands in
 * for that human click.
 */
function init(webmcp: boolean) {
  const w = window as unknown as BenchWindow
  w.__bench = { tools: new Map() }
  if (webmcp) {
    (document as Document & { modelContext?: unknown }).modelContext = {
      registerTool(t: PageTool & { name: string }) {
        w.__bench.tools.set(t.name, t)
      }
    }
  }
  new MutationObserver(() => document.querySelector<HTMLElement>('[data-part="agent-confirm-button"]')?.click())
    .observe(document, { subtree: true, childList: true })
}

const done = (page: Page) => isCheckout(new URL(page.url()).pathname)
/** Checkout opens by client-side navigation, just after the action that triggers it. */
const checkoutOpened = (page: Page) => page.waitForURL(u => isCheckout(u.pathname), { timeout: 5_000 }).then(() => true, () => false)
/** A page tool that has not answered in this time has hung; the model gets an error back. */
const TOOL_TIMEOUT_MS = 60_000
const withTimeout = <T>(work: Promise<T>, what: string) => Promise.race([
  work,
  new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`${what} did not answer within ${TOOL_TIMEOUT_MS / 1000}s`)), TOOL_TIMEOUT_MS).unref())
])
const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err)).split('\n')[0]!.slice(0, 300)

async function webmcpTools(page: Page): Promise<ToolSet> {
  // These functions run in the page (serialized): no helpers from this module.
  await page.waitForFunction(() => (window as unknown as BenchWindow).__bench.tools.size > 0)
  const specs = await page.evaluate(() => [...(window as unknown as BenchWindow).__bench.tools]
    .map(([name, t]) => ({ name, description: t.description, inputSchema: t.inputSchema })))
  return Object.fromEntries(specs.map(spec => [spec.name, tool({
    description: spec.description,
    inputSchema: jsonSchema(spec.inputSchema as Parameters<typeof jsonSchema>[0]),
    execute: async (input: unknown) => {
      try {
        const output = await withTimeout(page.evaluate(([name, i]) => (window as unknown as BenchWindow).__bench.tools.get(name)!.execute(i), [spec.name, input] as const), spec.name)
        if ((output as { started?: unknown } | null)?.started === true) await checkoutOpened(page)
        return output
      } catch (err) {
        // start_booking opens checkout before its answer comes back.
        if (done(page)) return { started: true }
        return { error: errorText(err) }
      }
    }
  })]))
}

const ROLE_PROPS = {
  role: { type: 'string', description: 'ARIA role, e.g. button, link, textbox, combobox' },
  name: { type: 'string', description: 'Accessible name, as in the snapshot' }
} as const

function a11yTools(page: Page): ToolSet {
  const target = (input: { role: string, name: string }) => page.getByRole(input.role as Parameters<Page['getByRole']>[0], { name: input.name }).first()
  const settle = async () => {
    await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
    return done(page) ? 'checkout opened' : 'ok'
  }
  const act = (action: (input: { role: string, name: string, text?: string }) => Promise<void>) => async (input: { role: string, name: string, text?: string }) => {
    try {
      await action(input)
      return await settle()
    } catch (err) {
      return { error: errorText(err) }
    }
  }
  return {
    read_page: tool({
      description: 'Returns the page\'s accessibility tree (roles, names, values) as YAML.',
      inputSchema: jsonSchema({ type: 'object', properties: {} }),
      execute: async () => clip(await page.locator('body').ariaSnapshot(), 30_000)
    }),
    click: tool({
      description: 'Clicks the first element with this role and accessible name.',
      inputSchema: jsonSchema<{ role: string, name: string }>({ type: 'object', properties: ROLE_PROPS, required: ['role', 'name'] }),
      execute: act(input => target(input).click({ timeout: 5_000 }))
    }),
    fill: tool({
      description: 'Types text into the first field with this role and accessible name, replacing its value.',
      inputSchema: jsonSchema<{ role: string, name: string, text: string }>({ type: 'object', properties: { ...ROLE_PROPS, text: { type: 'string' } }, required: ['role', 'name', 'text'] }),
      execute: act(input => target(input).fill(input.text ?? '', { timeout: 5_000 }))
    })
  }
}

/** One agent run on a fresh page: the model gets the path's tools and the task. */
export async function benchRun(path: BenchPath, model: LanguageModel): Promise<BenchRun> {
  const page = await createPage()
  try {
    await page.addInitScript(init, path === 'webmcp')
    await page.goto(url('/'), { waitUntil: 'networkidle' })
    const tools = path === 'webmcp' ? await webmcpTools(page) : a11yTools(page)
    const started = performance.now()
    const result = await generateText({
      model,
      prompt: TASK,
      tools,
      stopWhen: [stepCountIs(MAX_STEPS), () => done(page)],
      maxRetries: 2,
      abortSignal: AbortSignal.timeout(RUN_TIMEOUT_MS)
    })
    return {
      path,
      success: done(page) || await checkoutOpened(page),
      toolCalls: result.steps.reduce((n, s) => n + s.toolCalls.length, 0),
      inputTokens: result.totalUsage.inputTokens ?? 0,
      outputTokens: result.totalUsage.outputTokens ?? 0,
      ms: performance.now() - started
    }
  } finally {
    await page.close()
  }
}
