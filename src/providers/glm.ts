// ---------------------------------------------------------------------------
// SafeClaw — Z.AI GLM provider (direct API, own key)
// ---------------------------------------------------------------------------
// The original proposal offered two integration paths for GLM: a keyless
// route via Puter.js, or a direct OpenAI-compatible API call with your own
// key. Both are now available in SafeClaw — this file is the direct-API
// path; the keyless Puter.js path (which also covers Kimi and Grok) lives
// in puter.ts and shows up as its own "Puter" provider in Settings, so the
// two don't get silently conflated under one "GLM" entry.
//
// Two regional base URLs exist: open.bigmodel.cn/api/paas/v4 (mainland
// China) and api.z.ai/api/paas/v4 (everywhere else). GLM_API_BASE in
// config.ts points at the overseas endpoint, which is the right default for
// a browser app aimed at a general/international audience.
// ---------------------------------------------------------------------------

import { OpenAICompatibleProvider } from './openai-compatible.js';
import { GLM_API_BASE } from '../config.js';

const CONTEXT_LIMITS: Record<string, number> = {
  'glm-5.2': 200_000,
  'glm-5.1': 200_000,
};

export class GLMProvider extends OpenAICompatibleProvider {
  constructor(apiKey: string) {
    super('glm', 'Z.AI GLM', apiKey, {
      baseUrl: GLM_API_BASE,
      contextLimits: CONTEXT_LIMITS,
      defaultContextLimit: 128_000,
    });
  }
}
