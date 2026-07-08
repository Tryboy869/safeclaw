// ---------------------------------------------------------------------------
// SafeClaw — xAI Grok provider
// ---------------------------------------------------------------------------
// OpenAI-compatible endpoint. The original integration proposal listed
// grok-2-1212 / grok-2-vision-1212 / grok-3 — all three were retired by xAI
// on 2026-05-15 and now redirect to grok-4.3, so this file targets grok-4.3
// directly. Whether api.x.ai allows a fully direct browser call the way Groq
// does is unconfirmed (xAI's docs explicitly warn against exposing a raw key
// client-side for the *Realtime Voice* API; no equivalent statement was
// found for plain /chat/completions) — worth a real smoke test in the
// browser, with Puter.js (puter.ts) as the no-key fallback if it's blocked.
// ---------------------------------------------------------------------------

import { OpenAICompatibleProvider } from './openai-compatible.js';
import { XAI_API_BASE } from '../config.js';

const CONTEXT_LIMITS: Record<string, number> = {
  'grok-4.3': 2_000_000,
};

export class GrokProvider extends OpenAICompatibleProvider {
  constructor(apiKey: string) {
    super('grok', 'xAI Grok', apiKey, {
      baseUrl: XAI_API_BASE,
      contextLimits: CONTEXT_LIMITS,
      defaultContextLimit: 128_000,
    });
  }
}
