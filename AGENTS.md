# Working on this repo

Read `README.md` first for what the product is and where things live.

This is a pnpm workspace. The portal (`apps/portal/`, Nuxt) renders pages and
holds no business rules: it forwards `/api` to the api (`apps/api/`, Nitro).
Business code lives in plain TypeScript packages under `packages/`; the api
and the portal only wire it up. Presentation lives in Nuxt layers under
`packages/nuxt/`; a layer imports other layers through their aliases
(`#a2ui`, `#webmcp`, ...), never through `~/`, which points at the app.

## Rules a change must keep

- **No personalised prices.** Booking tools (`packages/contexts/inventory/`)
  never take the visitor profile as input. Prices on the page come only from
  tool results.
- **The model composes, never invents.** New page blocks go into the catalog
  contract (`packages/a2ui-catalog/`), its renderer
  (`packages/nuxt/layer-storefront/app/a2ui-hotel/`) and the guardrails
  (`packages/contexts/storefront/src/composer/guardrails.ts`). Model output
  that fails a check falls back to the standard page; keep that path working.
- **One action registry.** A new page action is defined once in
  `packages/contexts/storefront/src/actions/` and serves both clicks and
  WebMCP agents.
- **Every page event is agent-reachable.** A new event in the guardrails'
  `EVENTS` needs a WebMCP tool, or an entry with its reason in
  `packages/contexts/storefront/src/actions/agent-coverage.ts`.
  `apps/portal/test/nuxt/webmcp.test.ts` enforces it.
- **The visitor stays in control.** Consequential actions
  (`consequential: true`) need the visitor's click; payment is never done by
  a tool. The visitor can undo the agent's last change.
- **Every control has an accessible name.** Agents without WebMCP and screen
  readers find controls by name; `apps/portal/test/nuxt/accessible-names.test.ts`
  checks the persona pages.
- **No profile data to agents.** Tool outputs carry facts only.
- **No business rules in the apps.** The portal calls the api; the api's
  routes call the packages. A package imports no Nuxt, Nitro, h3 or Vue, and
  only the workspace packages listed for it in
  `packages/architecture/src/architecture.test.ts`; generic layers
  (`layer-ui`, `layer-a2ui`, `layer-webmcp`) know no hotel. That test (and
  the lint) fails on a violation; change the rule there only on purpose.

## Before you finish

Run `pnpm test`, `pnpm lint` and `pnpm typecheck` (all workspace packages),
and report the commands with their results. Prompt or policy changes also need
`pnpm eval` (needs an API key).
