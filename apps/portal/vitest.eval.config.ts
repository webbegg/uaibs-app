import { existsSync } from 'node:fs'
import { defineConfig } from 'vitest/config'

// The API key may live in .env, as for `pnpm dev`.
if (existsSync('.env')) process.loadEnvFile('.env')

// Golden-set evals against the live composer model (`pnpm eval`). Kept out of
// `pnpm test`: they need ANTHROPIC_API_KEY, cost tokens and are not
// deterministic.
export default defineConfig({
  test: {
    name: 'eval',
    include: ['test/eval/**/*.eval.ts'],
    environment: 'node',
    testTimeout: 180_000,
    // Show the evals' console reports (the benchmark table) also when they pass.
    silent: false,
    // One persona at a time keeps the provider's rate limits out of the results.
    fileParallelism: false
  }
})
