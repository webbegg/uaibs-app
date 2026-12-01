# Working on this repo

Read `README.md` first for what the product is and where things live.

The site lives in `apps/portal/` (a pnpm workspace); the paths below are
inside it unless they start with `packages/`.

## Rules a change must keep

- **No personalised prices.** Booking tools in `server/tools/` never take the
  visitor profile as input. Prices on the page come only from tool results.
- **The model composes, never invents.** New page blocks go into the catalog
  contract (`packages/a2ui-catalog/`), its renderer (`app/a2ui/catalog/`) and into the guardrails (`server/composer/guardrails.ts`).
  Model output that fails a check falls back to the standard page; keep that path working.
- **One action registry.** A new page action is defined once in
  `server/actions/` and serves both clicks and WebMCP agents.
- **Every page event is agent-reachable.** A new event in the guardrails'
  `EVENTS` needs a WebMCP tool, or an entry with its reason in
  `server/actions/agent-coverage.ts`. `test/nuxt/webmcp.test.ts` enforces it.
- **The visitor stays in control.** Consequential actions
  (`consequential: true`) need the visitor's click; payment is never done by
  a tool. The visitor can undo the agent's last change.
- **Every control has an accessible name.** Agents without WebMCP and screen
  readers find controls by name; `test/nuxt/accessible-names.test.ts` checks
  the persona pages.
- **No profile data to agents.** Tool outputs carry facts only.

## Before you finish

Run `pnpm test`, `pnpm lint` and `pnpm typecheck`, and report the commands
with their results. Prompt or policy changes also need `pnpm eval`
(needs an API key).
