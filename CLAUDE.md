# CLAUDE.md — Agent Guide for SafeClaw

This file orients AI agents contributing to SafeClaw. Read it before writing any code.

## Project Overview

SafeClaw is a browser-native personal AI assistant. Zero server infrastructure — the browser is the server. It uses React, TypeScript, Vite, TailwindCSS/DaisyUI, and Zustand for state management. The project includes curated example workflows (sourced from [awesome-openclaw-usecases](https://github.com/hesamsheikh/awesome-openclaw-usecases)) showcased on the website and in the README. The hosted app is available at [app-safeclaw.umeton.com](https://app-safeclaw.umeton.com) and installable as a PWA on mobile devices.

## Repository Layout

```
src/
  orchestrator.ts        # State machine, message routing, agent invocation
  agent-worker.ts        # Web Worker: LLM provider tool-use loop
  types.ts               # Shared TypeScript types
  config.ts              # Configuration constants and trigger patterns
  db.ts                  # IndexedDB layer (messages, sessions, tasks, config)
  storage.ts             # OPFS (Origin Private File System) helpers
  shell.ts               # Lightweight bash emulator over OPFS
  crypto.ts              # AES-256-GCM encryption for API keys
  tools.ts               # Tool definitions for the LLM API
  router.ts              # Message router (browser/telegram channels)
  task-scheduler.ts      # Cron expression evaluation & scheduling
  providers/             # LLM provider abstraction layer
    router.ts            # Quality-first provider routing
    anthropic.ts         # Anthropic Claude API
    gemini.ts            # Google Gemini API
    openai-compatible.ts # Shared base class for the 5 OpenAI-compatible providers below
    groq.ts               #   Groq
    openrouter.ts         #   OpenRouter (hundreds of models, fetched live)
    grok.ts               #   xAI Grok
    glm.ts                #   Z.AI GLM (direct API — see puter.ts for the keyless path)
    kimi.ts               #   Moonshot Kimi
    puter.ts             # Puter.js — in-worker bridge (delegates to main thread, see puter-client.ts)
    webllm.ts            # WebLLM (local Qwen3 via WebGPU)
    chrome-ai.ts         # Chrome built-in AI (Gemini Nano)
  puter-client.ts        # Puter.js main-thread client (script loading, chat, model discovery)
  debug/
    eruda-console.ts     # Hidden Eruda debug console + Copy Logs (tap version number 5x)
  channels/              # Message channels (browser-chat, telegram)
  components/            # React UI components
    settings/
      providers-meta.ts     # Single source of truth: every provider's Settings UI metadata
      ProviderKeyField.tsx  # Generic API-key card (mask/save/test/fetch models) for any provider
  stores/                # Zustand state stores
  version-check.ts       # Semver bump detection & release doc enforcement
tests/
  setup.ts               # Global test setup (polyfills, mocks)
  helpers.ts             # Shared test helpers (mock OPFS, etc.)
  **/*.test.{ts,tsx}     # Test files mirror src/ structure
e2e/
  app.spec.ts            # App shell boot & navigation E2E tests
  chat.spec.ts           # Chat page E2E tests
  settings.spec.ts       # Settings page E2E tests
  pages.spec.ts          # Other pages (Files, Tasks, Use Cases, Skills) E2E tests
scripts/
  check-version-docs.sh  # CI script: enforces doc updates on minor/major bumps
```

## Commands

```bash
npm run dev            # Start Vite dev server (localhost:5173)
npm run build          # TypeScript check + production build
npm run typecheck      # TypeScript type checking only
npm run test           # Run full unit test suite (vitest run)
npm run test:watch     # Run unit tests in watch mode
npm run test:coverage  # Run unit tests with coverage report
npm run test:e2e       # Run Playwright E2E tests (starts dev server automatically)
npm run test:e2e:ui    # Run E2E tests with interactive Playwright UI
```

## Test-Driven Development (Mandatory)

Every contribution must follow TDD. Write tests first, then implement. Both unit tests and E2E tests are required.

### Testing Stack

#### Unit Tests (Vitest)

- **Framework**: Vitest 4 with `happy-dom` environment
- **React testing**: `@testing-library/react` + `@testing-library/user-event`
- **Assertions**: Vitest globals (`describe`, `it`, `expect`, `vi`) + `@testing-library/jest-dom` matchers
- **IndexedDB**: `fake-indexeddb` (auto-polyfilled in `tests/setup.ts`)
- **OPFS**: Custom in-memory mock (see `tests/helpers.ts`)
- **Process isolation**: Tests run in forked processes (`pool: 'forks'`)

#### E2E Tests (Playwright)

- **Framework**: Playwright with Chromium
- **Config**: `playwright.config.ts` (auto-starts Vite dev server)
- **Test directory**: `e2e/` (flat structure, `*.spec.ts` files)
- **CI reporter**: `github` format; locally uses `html` reporter

### Coverage Requirements

All four metrics must stay above **90%**:

```
lines:      90%
branches:   90%
functions:  90%
statements: 90%
```

These thresholds are enforced in `vitest.config.ts` — the coverage check will fail if any metric drops below 90%. Run `npm run test:coverage` to verify before submitting.

### Test File Conventions

- Test files live in `tests/` and mirror the `src/` directory structure.
- File naming: `tests/<path>/<module>.test.ts` (or `.test.tsx` for components).
- Example: `src/crypto.ts` → `tests/crypto.test.ts`, `src/providers/router.ts` → `tests/providers/router.test.ts`.

### Writing Tests — Patterns from This Codebase

**Unit test for a pure module** (e.g., `tests/crypto.test.ts`):

```ts
import { encryptValue, decryptValue } from '../src/crypto';

describe('crypto', () => {
  describe('encrypt/decrypt round-trip', () => {
    it('encrypts and decrypts a simple string', async () => {
      const plaintext = 'my-secret-api-key-12345';
      const encrypted = await encryptValue(plaintext);
      expect(encrypted).not.toBe(plaintext);
      const decrypted = await decryptValue(encrypted);
      expect(decrypted).toBe(plaintext);
    });
  });

  describe('error handling', () => {
    it('throws on decrypting corrupt data', async () => {
      await encryptValue('seed'); // ensure key exists
      const badData = btoa('not valid ciphertext');
      await expect(decryptValue(badData)).rejects.toThrow();
    });
  });
});
```

**Test with mocks** (e.g., `tests/providers/router.test.ts`):

```ts
vi.mock('../../src/providers/chrome-ai', () => ({
  ChromeAIProvider: class {
    id = 'chrome-ai' as const;
    isAvailable = async () => false;
    // ... minimal mock
  },
}));

describe('ProviderRegistry', () => {
  it('creates providers from API keys', () => {
    const registry = new ProviderRegistry({ anthropic: 'key1' });
    expect(registry.has('anthropic')).toBe(true);
  });
});
```

**React component test** (uses `@testing-library/react`):

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

it('renders the component and responds to interaction', async () => {
  render(<MyComponent />);
  expect(screen.getByText('Hello')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button'));
  expect(screen.getByText('Clicked')).toBeInTheDocument();
});
```

### E2E Test File Conventions

- E2E test files live in the `e2e/` directory (flat structure).
- File naming: `e2e/<feature>.spec.ts`.
- E2E tests run against the real app in Chromium via Playwright.
- The Vite dev server is started automatically by Playwright (configured in `playwright.config.ts`).

### Writing E2E Tests — Patterns from This Codebase

**Navigation test** (e.g., `e2e/app.spec.ts`):

```ts
import { test, expect } from '@playwright/test';

test('can navigate to settings', async ({ page }) => {
  await page.goto('/');
  await page.waitForSelector('.navbar', { timeout: 10_000 });
  await page.locator('.tabs >> text=Settings').click();
  await expect(page).toHaveURL(/\/settings/);
});
```

**Page interaction test** (e.g., `e2e/settings.spec.ts`):

```ts
import { test, expect } from '@playwright/test';

test('can change theme', async ({ page }) => {
  await page.goto('/settings');
  await page.waitForSelector('text=Settings', { timeout: 10_000 });
  const themeSelect = page.locator('select').filter({ hasText: 'System' }).first();
  await themeSelect.selectOption('dark');
  await expect(themeSelect).toHaveValue('dark');
});
```

### What to Test

#### Unit Tests
- All public functions and exports
- Happy paths and edge cases (empty inputs, unicode, large data)
- Error handling (invalid inputs, corrupt data, network failures)
- State transitions (for stateful modules like the orchestrator)
- Component rendering and user interactions (for React components)

#### E2E Tests
- App boot and initialization flow
- Navigation between all pages
- Settings page interactions (theme, provider, API key inputs)
- Chat page rendering (prompt starters, input)
- Page rendering for all routes (Files, Tasks, Use Cases, Skills)

## Code Style

- TypeScript strict mode. No `any` unless unavoidable.
- ES modules (`import`/`export`), not CommonJS.
- Functional style preferred; classes used for provider implementations.
- Use existing patterns from the codebase — read neighboring files before writing new code.
- **Icons: [Lucide](https://lucide.dev/) only, never emoji.** SafeClaw already imports `lucide-react` everywhere; new UI (provider entries, buttons, badges, etc.) should use a Lucide icon component, not an emoji character, even in prose-adjacent places like headings. Markdown files (README, this file, CONTRIBUTING) can't render React icons at all, so keep those plain-text/link-based instead of reaching for an emoji as a stand-in.

## Adding a New Cloud LLM Provider

Since 2.1.0, most cloud providers are OpenAI-compatible (`/chat/completions` + `/models`). Adding one is usually:

1. Add the id to `ProviderId` in `src/providers/types.ts`.
2. Add its base URL to `src/config.ts`, and an entry in `PROVIDER_API_KEY_CONFIG` if it needs an API key.
3. Create `src/providers/<name>.ts` — a ~15-line subclass of `OpenAICompatibleProvider` (see `groq.ts` for the shortest example). Only write a bespoke provider from scratch if the API genuinely isn't OpenAI-shaped (Anthropic and Gemini predate this pattern and aren't worth migrating just for consistency).
4. Register it in `src/agent-worker.ts`'s factory switch and `src/providers/router.ts`'s `ProviderRegistry` constructor + `cloudFallbackOrder`.
5. Add it to `PROVIDERS` in `src/components/settings/providers-meta.ts` (icon, models, key placeholder) — the Settings UI is entirely data-driven from this array, so this is usually the only UI change needed.
6. Tests: mirror `tests/providers/groq.test.ts` plus a couple of entries in `tests/providers/router-2.1-providers.test.ts`.
7. Update the four doc files per "Release Documentation" below if this is a minor/major bump.

If the API can't be safely called with a raw key directly from a browser (see the honesty notes in `providers-meta.ts` for Kimi/Grok), consider whether it belongs behind [Puter.js](https://developer.puter.com/) instead (or in addition) — see `puter.ts` / `puter-client.ts` for why that one runs on the main thread rather than in the Agent Worker.

## Dual Release Channels

SafeClaw has two release channels: **stable** (from `master`) and **dev** (from `dev`).

| Channel | Branch | Tag pattern | GitHub Release | Hosted at |
|---------|--------|-------------|----------------|-----------|
| **Stable** | `master` | `v2.1.0` | Full release | [app-safeclaw.umeton.com](https://app-safeclaw.umeton.com) |
| **Dev** | `dev` | `v2.1.0-dev.1` | Pre-release | [dev-safeclaw.umeton.com](https://dev-safeclaw.umeton.com) |

### Automated Releases (CI)

The `Release` GitHub Actions workflow (`.github/workflows/release.yml`) automates builds for both channels. It detects the channel from the tag:

- **Stable tags** (`v*.*.*`): Creates a full GitHub Release
- **Dev tags** (`v*.*.*-dev.*`): Creates a pre-release on GitHub

Both channels run the same pipeline: checkout, `npm ci`, `npm run test:coverage`, E2E tests, `npm run build`, zip, and upload.

**To create a stable release:**

```bash
# On master — bump version in package.json, then:
git tag v2.1.0
git push origin v2.1.0
```

**To create a dev release:**

```bash
# On dev — bump version in package.json with -dev suffix, then:
git tag v2.1.0-dev.1
git push origin v2.1.0-dev.1
```

Release artifacts are available at:
```
# Stable
https://github.com/renato-umeton/safeclaw/releases/download/v2.1.0/safeclaw-2.1.0.zip
# Dev
https://github.com/renato-umeton/safeclaw/releases/download/v2.1.0-dev.1/safeclaw-2.1.0-dev.1.zip
```

**Important:** Do not commit build artifacts (zips, dist folders) to the repository. Binary assets belong in GitHub Releases, not in git history.

### Branch Workflow

- **`dev`** — Active development branch. Features and fixes land here first via PRs. Dev releases are tagged from this branch.
- **`master`** — Stable branch. Receives merges from `dev` when ready for a stable release. Stable releases are tagged from this branch.

CI (tests, E2E, typecheck) runs on both branches. The version docs check only runs on PRs to `master`.

## Release Documentation (Mandatory)

Minor and major **stable** version bumps require updates to **all four** of these files to reflect the new code and functionalities being released:

- `CLAUDE.md`
- `CONTRIBUTING.md`
- `README.md`
- `docs/website/index.html`

Patch releases and **all dev channel releases** do not require documentation updates.

This is enforced by the `Version Docs Check` GitHub Actions workflow (`.github/workflows/version-docs.yml`), which runs `scripts/check-version-docs.sh` on every PR to `master`. The check compares `package.json` version against `origin/master` and fails the PR if any required doc file is missing from the diff. Dev versions (containing `-dev`) automatically pass the check.

You can run the check locally before pushing:

```bash
bash scripts/check-version-docs.sh master
```

## Library Acknowledgements (Mandatory)

Every third-party library added as a dependency (production or dev) **must** be acknowledged at the end of the existing acknowledgements list in **all three** locations:

1. `src/components/settings/AcknowledgementsSection.tsx` — in-app Settings card
2. `README.md` — Acknowledgements section
3. `docs/website/index.html` — website footer attribution

Add new entries at the end of the current package list, before the closing period. Include the library name, a link to its homepage or repository, and a brief note if the name isn't self-explanatory (e.g., "PDF.js (pdfjs-dist)").

## Pull Request Checklist

1. Tests written **before** implementation (TDD) — both unit and E2E
2. `npm run test` passes (unit tests)
3. `npm run test:coverage` shows all metrics >= 90%
4. `npm run test:e2e` passes (E2E tests)
5. `npm run typecheck` passes
6. No new `any` types without justification
7. If minor/major version bump: all four release doc files updated (see above)
8. If new dependencies added: acknowledged in all three acknowledgement locations (see above)
