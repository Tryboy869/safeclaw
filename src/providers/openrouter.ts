// ---------------------------------------------------------------------------
// SafeClaw — OpenRouter provider
// ---------------------------------------------------------------------------
// OpenRouter aggregates hundreds of models behind one OpenAI-compatible API
// and explicitly documents browser-based usage (HTTP-Referer / X-Title are
// there specifically to identify client-side apps, and their docs describe
// a dedicated CORS error code) — so it's a solid fit for a 100%-client-side
// app. Given the size of the catalog, the static list below is intentionally
// tiny: fetchAvailableModels() hits GET /models and should be the primary
// way users pick a model here, not this fallback.
// ---------------------------------------------------------------------------

import { OpenAICompatibleProvider } from './openai-compatible.js';
import { OPENROUTER_API_BASE } from '../config.js';

const CONTEXT_LIMITS: Record<string, number> = {
  'anthropic/claude-sonnet-4.6': 1_000_000,
  'openai/gpt-5.2': 400_000,
  'google/gemini-2.5-pro': 1_048_576,
  'meta-llama/llama-4-maverick': 1_000_000,
};

export class OpenRouterProvider extends OpenAICompatibleProvider {
  constructor(apiKey: string) {
    super('openrouter', 'OpenRouter', apiKey, {
      baseUrl: OPENROUTER_API_BASE,
      contextLimits: CONTEXT_LIMITS,
      defaultContextLimit: 128_000,
      extraHeaders: {
        // `location` (not `window.location`) so this also works inside the
        // Agent Worker, where `window` doesn't exist but `location` does.
        'HTTP-Referer': typeof location !== 'undefined' ? location.origin : 'https://app-safeclaw.umeton.com',
        'X-Title': 'SafeClaw',
      },
    });
  }
}
