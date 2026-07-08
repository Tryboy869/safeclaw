// ---------------------------------------------------------------------------
// SafeClaw — Moonshot Kimi provider (direct API, own key)
// ---------------------------------------------------------------------------
// The original proposal's endpoint (a 有道智云/Youdao gateway) does not exist
// as far as could be verified — there is no evidence Kimi/Moonshot traffic
// ever routes through Youdao. The real, official endpoint is
// https://api.moonshot.ai/v1/chat/completions (config.ts: KIMI_API_BASE).
//
// Moonshot's own docs repeat, more than once, that the API key is a
// server-side secret and shouldn't be exposed in client code — unlike Groq,
// there's no confirmation this endpoint is meant to be called directly from
// a browser. If a direct call fails here (CORS or otherwise), Puter.js
// (puter.ts) offers Kimi models with no key at all as a fallback — see the
// "Puter" provider in Settings.
// ---------------------------------------------------------------------------

import { OpenAICompatibleProvider } from './openai-compatible.js';
import { KIMI_API_BASE } from '../config.js';

const CONTEXT_LIMITS: Record<string, number> = {
  'moonshot-v1-8k': 8_192,
  'moonshot-v1-32k': 32_768,
  'moonshot-v1-128k': 131_072,
  'kimi-k2.7-code': 131_072,
  'kimi-k2.6': 131_072,
  'kimi-k2.5': 131_072,
};

export class KimiProvider extends OpenAICompatibleProvider {
  constructor(apiKey: string) {
    super('kimi', 'Moonshot Kimi', apiKey, {
      baseUrl: KIMI_API_BASE,
      contextLimits: CONTEXT_LIMITS,
      defaultContextLimit: 32_768,
    });
  }
}
