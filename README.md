# UAI Hotels: AI-adaptive booking page

A hotel booking page that a model composes for each visitor from a fixed set
of blocks, and that the visitor's own browser agent can use through WebMCP.

- **Composed, not generated.** The model writes an A2UI page from a closed
  catalog (`app/a2ui/catalog/`). Schema checks, rule-based guardrails and a
  copy-policy pass check it; anything that fails falls back to the standard page.
- **Facts come from tools only.** Prices, availability and terms come from
  deterministic booking tools (`server/tools/`). Pricing never reads the
  visitor profile: everyone gets the same price for the same stay.
- **Agent-ready.** The page registers WebMCP tools for the visitor's browser
  agent. A booking needs the visitor's click, and the visitor can undo the
  agent's last change.

## How a page is served

1. `GET /api/a2ui/page` renders the standard page at once (no model call).
2. `GET /api/a2ui/stream` streams the composed page; the browser swaps it in
   unless the visitor already started using the page.
3. Clicks and agent tool calls both go to `POST /api/a2ui/action` and come
   back as A2UI data-model updates.

## Run it

```bash
pnpm install
pnpm dev            # http://localhost:3000
```

The repository is a pnpm workspace; the site is `apps/portal`, and the root
scripts run it (or, for checks, every workspace package). A `.env` file goes in
`apps/portal/`.

Set `NUXT_ANTHROPIC_API_KEY` (or `ANTHROPIC_API_KEY`) at runtime to compose
pages. Without it every visitor gets the standard page.
`NUXT_PUBLIC_PERSONA_SWITCHER` turns on the demo persona switcher outside dev.

Each config reload keeps about 0.5 GB in the dev server process, so restart
`pnpm dev` now and then on long sessions instead of leaving it running for days.

## Check it

```bash
pnpm test        # unit + nuxt component tests
pnpm eval        # model evals (needs an API key)
pnpm lint
pnpm typecheck
```

The agent benchmark (`test/eval/agent-benchmark.eval.ts`) has one model book
the same room through the page's WebMCP tools and through the accessibility
tree, and reports success, tool calls, tokens and time. It is opt-in
(`BENCH=1 pnpm eval test/eval/agent-benchmark.eval.ts`) and needs a Chromium:
run `pnpm --filter @uai/portal exec playwright-core install chromium` once, or set `BENCH_CHROME`
to a Chrome binary. It uses `ANTHROPIC_API_KEY` when set; without one it runs
on your local Claude Code login (`claude` signed in with your plan, which
counts against its limits). `BENCH_DRIVER=api|claude-code` picks one.

## Layout

Workspace packages:

| Path | What |
|---|---|
| `apps/portal/` | The site (Nuxt): pages, renderer, server routes |
| `packages/actions/` | The action registry shared by clicks and agents (`@uai/actions`) |
| `packages/a2ui-catalog/` | The hotel catalog contract: component names and prop schemas (`@uai/a2ui-catalog`) |
| `tooling/` | Lint and TypeScript settings for the plain TypeScript packages |

Inside `apps/portal/`:

| Path | What |
|---|---|
| `app/a2ui/` | Vue renderer for A2UI: surface, nodes, `basic` and `hotel` catalogs |
| `app/a2ui/page/page-session.ts` | One page in the browser: swap, action round trips, agent undo |
| `app/webmcp/`, `app/composables/useWebMcp.ts` | WebMCP tools for the visitor's agent |
| `server/composer/` | Model pipeline: compose, guardrails, policy, cache, rate limit |
| `server/actions/` | The booking actions, on the shared registry |
| `server/tools/` | Deterministic booking tools over the mock hotel network |
| `server/personalization/` | Intent, consent and audience signals |
| `shared/` | Zod schemas and page data shared by app and server |

See `AGENTS.md` for the rules a change must keep.
