# SafeClaw

> **Disclaimer:** SafeClaw is a personal, open-source project in alpha testing stage that I built to better understand openclaw. It is **not** a stable project and it is not affiliated with any cryptocurrency, meme coin, token, or social media account. If you see coins, tokens, or social media profiles claiming association with this project, they are **not legitimate** and are not endorsed by the author(s). Stay safe and do your own research. This project stands on the shoulders of giants -- see the Acknowledgements for key contributions and kudos.

**Website:** [safeclaw.umeton.com](https://safeclaw.umeton.com) | **App:** [app-safeclaw.umeton.com](https://app-safeclaw.umeton.com)

Browser-native personal AI assistant with multi-provider LLM support. Zero infrastructure — the browser is the server. Installable as a PWA on any device.

## What's Different from OpenBrowserClaw?

- **Multi-provider LLM support**: Anthropic Claude, Google Gemini, Groq, OpenRouter, xAI Grok, Z.AI GLM, Moonshot Kimi, Puter.js (keyless), WebLLM (local Qwen3 models), and Chrome built-in AI (Gemini Nano) — 9 providers behind one interface
- **Quality-first routing**: Cloud models by default; local models activate when offline, rate-limited (429), or by user preference
- **Chrome-focused**: Optimized for Chrome's capabilities (Origin Private File System, WebGPU, Chrome AI APIs)
- **Rebranded identity**: SafeClaw as a distinct fork with its own direction

## Try It Now

Visit [app-safeclaw.umeton.com](https://app-safeclaw.umeton.com) to use SafeClaw instantly in your Chrome browser — no installation required. On mobile, use your browser's "Add to Home Screen" to install it as a PWA.

## Quick Start (Development)

```bash
cd safeclaw
npm install
npm run dev
```

Open `http://localhost:5173`, add your API key(s) in Settings, and start chatting.

## Supported Providers

| Provider | Type | Models | Tool Use |
|----------|------|--------|----------|
| **Anthropic** | Cloud API | Claude Opus 4.6, Sonnet 4.6, Haiku 4.5 | Yes |
| **Google Gemini** | Cloud API | Gemini 2.5 Pro, 2.0 Flash | Yes |
| **Groq** | Cloud API | Llama 3.3 70B, Llama 4 Scout/Maverick, GPT-OSS 20B/120B | Yes |
| **OpenRouter** | Cloud API (aggregator) | Hundreds of models — fetched live via "Fetch models" | Yes |
| **xAI Grok** | Cloud API | Grok 4.3 | Yes |
| **Z.AI GLM** | Cloud API | GLM-5.1, GLM-5.2 | Yes |
| **Moonshot Kimi** | Cloud API | Kimi K2.5/K2.6/K2.7-Code, Moonshot v1 (8k/32k/128k) | Yes |
| **Puter.js** | Cloud, keyless | Kimi, Grok, GLM families via a free Puter account | Yes |
| **WebLLM** | Local (WebGPU) | Qwen3-4B, Qwen3-30B | Yes (parsed) |
| **Chrome AI** | Local (built-in) | Gemini Nano | No (summarization only) |

Every cloud provider above (except OpenRouter, which only makes sense live) ships with a small static model list as a starting point, plus a **"Fetch models"** button in Settings that calls the provider's own `/models` endpoint with your key and refreshes the list — so a brand-new model release doesn't require a SafeClaw update to use.

**A note on "100% client-side" and CORS:** Groq and OpenRouter are confirmed to work with direct browser calls (both are used this way by other open-source browser-only chat apps). Moonshot's own docs describe their API key as a server-side secret and discourage client-side exposure; xAI and Z.AI don't clearly confirm either way for their plain chat endpoint. If a direct call to one of these is blocked, that provider's card in Settings will show a clear error rather than fail silently — and Kimi/Grok are also reachable keylessly via **Puter.js** as a fallback (see below).

### Provider Routing

SafeClaw uses quality-first routing:

1. **Default**: Your configured cloud provider (Anthropic first, then Gemini, then Groq, OpenRouter, xAI, GLM, Kimi, in that order)
2. **Offline** (`navigator.onLine === false`): Falls back to WebLLM if available
3. **Rate-limited** (HTTP 429): Tries an alternate configured cloud provider, then local
4. **User override**: Manual provider/model selection in Settings

**Puter is never chosen automatically** by the routing above — since it signs you into a third-party account and relays your conversation through Puter's infrastructure, it's only ever used when you explicitly select it in Settings.

### Puter.js — keyless access

[Puter.js](https://developer.puter.com/) gives free access to 400+ models (including Kimi and Grok) with no API key: you sign into a Puter account and Puter — not SafeClaw — covers the usage. It's a real, useful option, but it's a different trust model from the rest of SafeClaw: prompts and completions pass through Puter's servers, and you're trusting Puter's account system rather than only the model provider directly. Select "Puter" as your provider in Settings to opt in; nothing routes through it unless you choose it.

## Architecture

```
┌──────────────────────────────────────────────────────────┐
│  Browser Tab (PWA)                                       │
│                                                          │
│  ┌────────┐ ┌────────┐ ┌───────┐ ┌───────┐ ┌──────────┐  │
│  │ Chat   │ │Settings│ │ Files │ │ Tasks │ │Use Cases │  │
│  └───┬────┘ └───┬────┘ └──┬────┘ └──┬────┘ └────┬─────┘  │
│      └──────────┴─────────┼─────────┴───────────┘        │
│                           ▼                              │
│              Orchestrator (main thread)                  │
│              ├── Provider Router (quality-first)         │
│              ├── Message queue & routing                 │
│              ├── State machine (idle/thinking/responding)│
│              └── Task scheduler (cron)                   │
│                      │                                   │
│          ┌───────────┼───────────┐                       │
│          ▼           ▼           ▼                       │
│     IndexedDB      OPFS    Agent Worker                  │
│     (messages,   (group    (LLM provider                 │
│      tasks,       files,    tool-use loop,               │
│      config)     memory)    multi-provider)              │
│                                                          │
│  Providers:                                              │
│  ├── Anthropic Claude API                                │
│  ├── Google Gemini API                                   │
│  ├── Groq / OpenRouter / xAI / Z.AI / Moonshot           │
│  │     (5 OpenAI-compatible APIs, one shared base class) │
│  ├── Puter.js (keyless — bridged to main thread,         │
│  │     see "Puter.js" below)                             │
│  ├── WebLLM (Qwen3 via WebGPU)                           │
│  └── Chrome AI (Gemini Nano, main thread)                │
│                                                          │
│  Channels:                                               │
│  ├── Browser Chat (built-in)                             │
│  └── Telegram Bot API (optional, pure HTTPS)             │
└──────────────────────────────────────────────────────────┘
```

Puter.js needs a real `window` (it opens a sign-in iframe/popup), so it can't run inside the Agent Worker like the other providers. When Puter is selected, the worker posts a `puter-chat-request` message and the Orchestrator answers it on the main thread — see `src/puter-client.ts` and `src/providers/puter.ts`.

## Key Files

| File | Purpose |
|------|---------|
| `src/orchestrator.ts` | State machine, message routing, agent invocation |
| `src/agent-worker.ts` | Web Worker: LLM provider tool-use loop |
| `src/providers/` | Provider abstraction layer (Anthropic, Gemini, WebLLM, Chrome AI) |
| `src/providers/openai-compatible.ts` | Shared base class for Groq, OpenRouter, xAI, GLM, Kimi |
| `src/providers/puter.ts` + `src/puter-client.ts` | Puter.js provider — worker-side bridge + main-thread client |
| `src/components/settings/providers-meta.ts` | Single source of truth for every provider's Settings UI (icon, models, key placeholder) |
| `src/debug/eruda-console.ts` | Hidden Eruda debug console + Copy Logs (tap the version number 5x in Settings) |
| `src/tools.ts` | Tool definitions (bash, read/write files, fetch, etc.) |
| `src/db.ts` | IndexedDB: messages, sessions, tasks, config |
| `src/storage.ts` | OPFS: per-group file storage |
| `src/router.ts` | Routes messages to correct channel |
| `src/providers/router.ts` | Selects which LLM provider handles a given request |
| `src/channels/` | Browser chat and Telegram channels |
| `src/task-scheduler.ts` | Cron expression evaluation |
| `src/crypto.ts` | AES-256-GCM encryption for stored credentials |

## Tools

| Tool | What it does |
|------|-------------|
| `bash` | Execute shell commands in a lightweight bash emulator |
| `javascript` | Execute JS code in an isolated scope (lighter than bash) |
| `read_file` / `write_file` / `list_files` | Manage files in OPFS per-group workspace |
| `fetch_url` | HTTP requests via browser `fetch()` (subject to CORS) |
| `update_memory` | Persist context to CLAUDE.md (loaded on every conversation) |
| `create_task` | Schedule recurring tasks with cron expressions |

## Example Workflows

SafeClaw supports a wide range of personal AI workflows. Here are some top examples — sourced from [awesome-openclaw-usecases](https://github.com/hesamsheikh/awesome-openclaw-usecases):

| Category | Workflow | Description |
|----------|----------|-------------|
| **Productivity** | Daily News Digest | Aggregate and summarize tech news from multiple sources into a curated daily briefing |
| **Productivity** | Inbox De-clutter | Summarize newsletters and send a condensed digest via email |
| **Productivity** | Personal CRM | Automatically discover and track contacts from email and calendar |
| **Productivity** | Meeting Notes & Action Items | Convert meeting transcripts into structured summaries with automatic task creation |
| **Creative** | Content Pipeline | Automate idea scouting, research, and content tracking for video or blog production |
| **Creative** | Podcast Production | Automate guest research, outlines, show notes, and promotional assets |
| **Research** | Personal Knowledge Base (RAG) | Build a searchable knowledge base from URLs, tweets, and articles |
| **Research** | Pre-Build Idea Validator | Scan GitHub, HN, npm, PyPI, and Product Hunt before building a new project |
| **Automation** | Health & Symptom Tracker | Track food intake and symptoms to identify triggers with scheduled reminders |
| **Automation** | Habit Tracker & Coach | Daily check-ins tracking habits with adaptive tone and accountability |
| **Social** | Reddit/YouTube Digest | Summarize curated digests from favorite subreddits or YouTube channels |
| **DevOps** | Self-Healing Home Server | Always-on infrastructure agent with SSH access, cron jobs, and self-healing capabilities |

For the full list of 37 use cases, see the [awesome-openclaw-usecases](https://github.com/hesamsheikh/awesome-openclaw-usecases) repository.

## Telegram

Optional. Works entirely via HTTPS — no WebSockets or special protocols.

1. Create a bot with `@BotFather` on Telegram
2. Open Settings in SafeClaw, paste the bot token
3. Send `/chatid` to your bot to get the chat ID
4. Add the chat ID in Settings
5. Messages from Telegram are processed the same as browser chat

**Caveat**: The browser tab must be open for the bot to respond.

## Debug Console (mobile-friendly logs)

Since phones don't have DevTools, SafeClaw can load [Eruda](https://github.com/liriliri/eruda) — a small in-page console — on demand:

1. Open **Settings**.
2. Tap the version number (e.g. `v2.1.0`) **5 times quickly**.
3. Eruda loads and a small **"Copy logs"** button appears in the corner — tap it to copy the captured console output to your clipboard (handy for pasting into a bug report). Tap the version number 5 times again to turn it back off.

It's off by default and lazy-loaded (its own separate bundle chunk), so it costs nothing for anyone who never taps it. The enabled/disabled state is remembered across sessions.

## Contributing

We use **Test-Driven Development** — all contributions must include both unit tests (Vitest) and E2E tests (Playwright) written before implementation. Unit test coverage must stay above 90% on all metrics, and E2E tests must pass for all releases.

- **[CONTRIBUTING.md](CONTRIBUTING.md)** — Full contributor guide with TDD workflow, testing examples, and PR checklist
- **[CLAUDE.md](CLAUDE.md)** — Agent-specific guide for AI contributors (repo layout, commands, test patterns)

## Development

```bash
npm run dev            # Vite dev server with HMR
npm run build          # Production build -> dist/
npm run preview        # Preview production build
npm run typecheck      # TypeScript type checking
npm run test           # Run unit test suite
npm run test:coverage  # Run unit tests with coverage report (must be >90%)
npm run test:e2e       # Run Playwright E2E tests (starts dev server automatically)
npm run test:e2e:ui    # Run E2E tests with interactive Playwright UI
```

## Deploy

The hosted app is available at [app-safeclaw.umeton.com](https://app-safeclaw.umeton.com) (stable) and [dev-safeclaw.umeton.com](https://dev-safeclaw.umeton.com) (dev).

### Dual Release Channels

SafeClaw publishes through two channels:

| Channel | Branch | Tag | GitHub Release |
|---------|--------|-----|----------------|
| **Stable** | `master` | `v2.1.0` | Full release |
| **Dev** | `dev` | `v2.1.0-dev.1` | Pre-release |

**Stable release:**
```bash
git tag v2.1.0
git push origin v2.1.0
```

**Dev release:**
```bash
git tag v2.1.0-dev.1
git push origin v2.1.0-dev.1
```

Both channels run the full test suite, build, and publish a GitHub Release (dev tags are marked as pre-release). Download releases from the [Releases page](https://github.com/renato-umeton/safeclaw/releases).

### Self-Hosting

To self-host, download the release zip and extract it to any static host, or build from source:

```bash
npm run build
# Upload dist/ to any static host:
# GitHub Pages, Cloudflare Pages, Netlify, Vercel, S3, etc.
```

No server needed. It's just HTML, CSS, and JS.

## Security

SafeClaw is a proof of concept. All data stays in your browser, nothing is sent to any server except the LLM provider APIs you configure. Here's an honest look at the current security posture:

**What it does:**
- API keys are encrypted at rest with AES-256-GCM using a non-extractable `CryptoKey` stored in IndexedDB. JavaScript cannot export the raw key material.
- All storage (IndexedDB, OPFS) is same-origin scoped by the browser.
- The agent runs in a Web Worker, separate from the UI thread.

**What it doesn't do (yet):**
- The encryption protects against casual inspection (DevTools, disk forensics) but not a full XSS attack on the same origin.
- The `javascript` tool runs `eval()` in the Worker, which has access to `fetch()`.
- Outgoing HTTP requests have no user confirmation step.
- The Telegram bot token is currently stored in plaintext.
- **Puter.js is the one exception to "nothing but the LLM provider you configured"**: if you opt into it, your conversation is relayed through Puter's infrastructure and tied to your Puter account, not sent directly to the model provider. It's never used unless you explicitly select it.

This is a single-user local tool, not a multi-tenant platform.

## Acknowledgements

This project stands on the shoulders of giants: [OpenClaw](https://github.com/openclaw) for the original open-source personal AI assistant, [OpenBrowserClaw](https://github.com/sachaa/openbrowserclaw) by sachaa for the initial intuition and browser-native container architecture, [awesome-openclaw-usecases](https://github.com/hesamsheikh/awesome-openclaw-usecases) by hesamsheikh for the curated community workflows, [ClawHub](https://clawhub.ai) for the skill marketplace, [WebLLM](https://webllm.mlc.ai/) for local in-browser model inference, [Chromium](https://www.chromium.org/) and its built-in AI APIs, and the [PWA](https://web.dev/progressive-web-apps/) standards that make installable browser apps possible. The following open-source packages are also used here and much appreciated: [Playwright](https://playwright.dev/), [Vitest](https://vitest.dev/), [React](https://react.dev/), [React Router](https://reactrouter.com/), [React Markdown](https://github.com/remarkjs/react-markdown), [Vite](https://vite.dev/), [TypeScript](https://www.typescriptlang.org/), [TailwindCSS](https://tailwindcss.com/), [DaisyUI](https://daisyui.com/), [Zustand](https://github.com/pmndrs/zustand), [Lucide](https://lucide.dev/), [Testing Library](https://testing-library.com/), [unified](https://unifiedjs.com/) (rehype & remark), [happy-dom](https://github.com/nicedoc/happy-dom), [fake-indexeddb](https://github.com/nicedoc/fake-indexeddb), [PDF.js](https://mozilla.github.io/pdf.js/) (pdfjs-dist), [Mammoth](https://github.com/mwilliamson/mammoth.js), [Eruda](https://github.com/liriliri/eruda) for the hidden mobile debug console, and [Puter.js](https://developer.puter.com/) for keyless access to additional models.

**Library acknowledgement policy:** Every third-party library added as a dependency must be acknowledged at the end of this list. See [CONTRIBUTING.md](CONTRIBUTING.md) for details.
