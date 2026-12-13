# UAI Hotels: AI-adaptive booking page

[![ci](https://github.com/webbegg/uaibs-app/actions/workflows/ci.yml/badge.svg)](https://github.com/webbegg/uaibs-app/actions/workflows/ci.yml)
[![license: MIT](https://img.shields.io/badge/license-MIT-teal.svg)](LICENSE)

A hotel booking page that a model composes for each visitor from a fixed set
of blocks, and that the visitor's own browser agent can use through WebMCP.
The model never touches a price: it picks blocks and writes copy, and
deterministic tools fill in every fact. Anything that fails a check falls back
to the standard page.

> "UAI Hotels" is a fictional brand. Hotels, rooms, prices and visitors are
> mock data, and no real person is profiled.

![A composed page for a German family: a hero with copy written for them, their dates and party pre-filled, the Family Suite first](docs/screenshots/composed-page.jpg)

## What it does

- **Composed, not generated.** The model writes an A2UI page from a closed
  catalog (`packages/a2ui-catalog/`). Schema checks, rule-based guardrails and
  a copy-policy pass check it; anything that fails falls back to the standard page.
- **Facts come from tools only.** Prices, availability and terms come from
  deterministic booking tools (`@uai/inventory`). Pricing never reads the
  visitor profile: everyone gets the same price for the same stay.
- **Agent-ready.** The page registers WebMCP tools for the visitor's browser
  agent. A booking needs the visitor's click, and the visitor can undo the
  agent's last change.

| The standard page (the fallback) | An agent booking through WebMCP |
|---|---|
| ![The standard page, shown when no model is available or a check fails](docs/screenshots/standard-page.jpg) | ![A scripted agent searched, picked the cheapest room and asks the visitor to confirm; payment is never done by a tool](docs/screenshots/agent-flow.jpg) |

The screenshots come from `pnpm dev` without a model key: the composed page is
the hand-written page for the same persona (the demo page `/dev/hotel`), the
agent is the scripted demo agent (`/dev/agent-demo`). Regenerate them with
`pnpm screenshots` (see [Run it](#run-it)).

## How a page is served

The portal (`apps/portal`, Nuxt) renders pages and forwards every `/api`
request to the api (`apps/api`, Nitro), which owns all state and business rules.

1. `GET /api/a2ui/page` renders the standard page at once (no model call).
2. `GET /api/a2ui/stream` streams the composed page; the browser swaps it in
   unless the visitor already started using the page.
3. Clicks and agent tool calls both go to `POST /api/a2ui/action` and come
   back as A2UI data-model updates.

```mermaid
flowchart LR
  V[Visitor] --> P[portal: Nuxt]
  A[Visitor's browser agent] -- WebMCP tools --> P
  P -- /api --> API[api: Nitro]
  API --> C[composer]
  C --> M[model: blocks + copy]
  M --> S[schema check]
  S --> G[guardrails: truth + copy filter]
  G --> Y[model policy check]
  Y -->|ok| PAGE[composed page]
  S -->|fail| F[standard page]
  G -->|fail| F
  Y -->|fail| F
  API --> T["@uai/inventory: prices, availability"]
  T --> PAGE
  T --> F
```

The composer runs one model call, then the checks in order: A2UI parser
(schema), guardrails (every fact must be a binding into the data model built
from tool results; rule-based copy filter), a model policy check of the copy,
one retry with the problems, then the standard page.

## Run it

Needs Node 24 and pnpm 12.

```bash
pnpm install
pnpm dev            # portal on http://localhost:3000, api on http://localhost:3001
```

Open `http://localhost:3000`. In dev, the Audience panel (bottom right) switches
between four mock personas, and `/dev/agent-demo` runs a scripted agent
against the page's WebMCP tools.

The api reads the model settings. Set `NUXT_ANTHROPIC_API_KEY` (or
`ANTHROPIC_API_KEY`) at runtime, or in `apps/api/.env`, to compose pages.
Without it every visitor gets the standard page.
`NUXT_PUBLIC_PERSONA_SWITCHER=true` turns on the demo persona switcher outside
`pnpm dev`; set it on both apps. In production, set `NUXT_API_URL` on the
portal to where the api listens (default `http://localhost:3001`). Keep the api
private: it trusts the `X-Forwarded-For` the portal sends (the visitor's
address, for the composer's per-client rate limit). Set `NUXT_TRUST_PROXY=true`
on the portal when a proxy you trust sits in front of it.

Each config reload keeps about 0.5 GB in the dev server process, so restart
`pnpm dev` now and then on long sessions instead of leaving it running for days.

To regenerate the README screenshots, keep `pnpm dev` running and run
`pnpm screenshots` in another terminal. It needs a Chrome or Chromium: set
`CHROME_PATH` to its binary, or run
`pnpm --filter @uai/portal exec playwright-core install chromium` once.

## Check it

```bash
pnpm test        # every package: unit tests, api tests, nuxt component tests
pnpm lint
pnpm typecheck
pnpm eval        # model evals (needs an API key)
```

CI runs lint, typecheck and test on every push to `main` and every pull
request. The evals call a real model, so they stay out of CI.

An architecture test (`packages/architecture`) enforces the dependency rules on
every import: a package imports no Nuxt, Nitro, h3 or Vue, and only the
workspace packages listed for it. Another test
(`apps/portal/test/nuxt/webmcp.test.ts`) fails when a page event has no WebMCP
tool and no recorded reason.

The agent benchmark (`apps/portal/test/eval/agent-benchmark.eval.ts`) has one
model book the same room through the page's WebMCP tools and through the
accessibility tree, and reports success, tool calls, tokens and time. It builds
and starts the api itself. It is opt-in
(`BENCH=1 pnpm eval test/eval/agent-benchmark.eval.ts`) and needs a Chromium:
run `pnpm --filter @uai/portal exec playwright-core install chromium` once, or
set `BENCH_CHROME` to a Chrome binary. It uses `ANTHROPIC_API_KEY` when set;
without one it runs on your local Claude Code login (`claude` signed in with
your plan, which counts against its limits). `BENCH_DRIVER=api|claude-code`
picks one.

## Layout

| Path | What |
|---|---|
| `apps/portal/` | The site (Nuxt): composes the layers below; `/api` is forwarded to the api |
| `apps/api/` | The api (Nitro): routes, the composer's runtime wiring and model |
| `packages/contexts/inventory/` | Hotels, rooms, rates, availability: the booking tools over the mock network (`@uai/inventory`) |
| `packages/contexts/guests/` | Visitor profile, consent, personas, intent and audience signals (`@uai/guests`) |
| `packages/contexts/storefront/` | Page data, the standard page, the booking actions, the composer with guardrails and policy (`@uai/storefront`) |
| `packages/actions/` | The action registry shared by clicks and agents (`@uai/actions`) |
| `packages/a2ui-catalog/` | The hotel catalog contract: component names and prop schemas (`@uai/a2ui-catalog`) |
| `packages/api-client/` | What the api answers, as types, for its clients (`@uai/api-client`) |
| `tooling/` | Lint and TypeScript settings for the workspace packages |

Nuxt layers (presentation only), composed by the portal:

| Path | What |
|---|---|
| `packages/nuxt/layer-ui/` | Nuxt UI, the theme, the logo (`#layer-ui`) |
| `packages/nuxt/layer-a2ui/` | Vue renderer for A2UI: surface, nodes, bindings, the `basic` catalog (`#a2ui`) |
| `packages/nuxt/layer-webmcp/` | The WebMCP adapter (`#webmcp`) |
| `packages/nuxt/layer-storefront/` | The property page and booking handoff: the `hotel` catalog's components, the page session (swap, action round trips, agent undo), the booking tools for the visitor's agent (`#storefront-ui`) |
| `packages/nuxt/layer-dev/` | Demo only: audience panel, persona switcher, demo pages, the scripted agent (`#dev-ui`) |

See `AGENTS.md` for the rules a change must keep.

## Roadmap

The path to 1.0 (deployable, a documented contract, the reference-app limits written down) is
in [ROADMAP.md](ROADMAP.md).

## License

[MIT](LICENSE)
