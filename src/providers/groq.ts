// ---------------------------------------------------------------------------
// SafeClaw — Groq provider
// ---------------------------------------------------------------------------
// OpenAI-compatible endpoint, verified fast and CORS-friendly for direct
// browser calls (several open-source browser-only chat apps already call
// api.groq.com straight from client-side fetch()). Static list below is a
// pre-fetch fallback only — Settings calls fetchAvailableModels() to refresh
// it live once a key is entered, since Groq's lineup changes often.
// ---------------------------------------------------------------------------

import { OpenAICompatibleProvider } from './openai-compatible.js';
import { GROQ_API_BASE } from '../config.js';

/** Fallback list shown before "Fetch models" resolves. mixtral-8x7b-32768 and
 *  gemma2-9b-it (from the original proposal) are no longer offered by Groq
 *  as of mid-2026 and have been dropped. */
const CONTEXT_LIMITS: Record<string, number> = {
  'llama-3.3-70b-versatile': 131_072,
  'llama-3.1-8b-instant': 131_072,
  'meta-llama/llama-4-scout-17b-16e-instruct': 131_072,
  'meta-llama/llama-4-maverick-17b-128e-instruct': 131_072,
  'openai/gpt-oss-20b': 131_072,
  'openai/gpt-oss-120b': 131_072,
};

export class GroqProvider extends OpenAICompatibleProvider {
  constructor(apiKey: string) {
    super('groq', 'Groq', apiKey, {
      baseUrl: GROQ_API_BASE,
      contextLimits: CONTEXT_LIMITS,
      defaultContextLimit: 32_768,
    });
  }
}
