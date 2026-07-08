// ---------------------------------------------------------------------------
// SafeClaw — Puter.js provider (keyless)
// ---------------------------------------------------------------------------
//
// Puter.js (https://js.puter.com) gives free, keyless access to 400+ models
// across 70+ providers under a "User-Pays" model: the person signs into
// their own Puter account and Puter — not SafeClaw — covers/bills the AI
// usage. It's a genuine alternative for providers where a direct browser
// call is uncertain (Kimi's own docs discourage exposing its key
// client-side; see kimi.ts) or simply for going keyless.
//
// Two things make this provider different from the other five:
//
// 1. It is NOT "zero third parties in the loop" like the rest of SafeClaw.
//    Prompts and completions pass through Puter's infrastructure, and the
//    person must sign into a Puter account. It is offered as an explicit,
//    clearly-labelled choice in Settings — never silently substituted for
//    a direct API call.
//
// 2. Puter.js itself can only run on the main thread: signing in opens an
//    auth iframe/popup, which needs `window`/DOM that this Agent Worker
//    does not have. So this class does not call `fetch()` at all — it
//    calls the `bridge` function given to it, which agent-worker.ts wires
//    up to a postMessage round-trip with orchestrator.ts and the real
//    Puter.js client in puter-client.ts (main thread only).
// ---------------------------------------------------------------------------

import type { LLMProvider, ProviderId, ChatRequest, ChatResponse, ChatContentBlock } from './types.js';

/** Default model if the caller doesn't specify one — Kimi K2.6, chosen because
 *  it's the model this integration was originally motivated by (Moonshot
 *  discourages direct client-side use of its own API — see kimi.ts). */
export const PUTER_DEFAULT_MODEL = 'moonshotai/kimi-k2.6';

export interface PuterBridgeRequest {
  model: string;
  maxTokens: number;
  system: string;
  messages: ChatRequest['messages'];
  tools?: ChatRequest['tools'];
}

export interface PuterBridgeResult {
  content: ChatContentBlock[];
  stopReason: 'end_turn' | 'tool_use';
  model: string;
  usage?: { inputTokens: number; outputTokens: number };
}

export type PuterBridge = (req: PuterBridgeRequest) => Promise<PuterBridgeResult>;

export class PuterProvider implements LLMProvider {
  readonly id: ProviderId = 'puter';
  readonly name = 'Puter (no key needed)';
  readonly isLocal = false;

  constructor(
    private bridge: PuterBridge,
    private defaultModel: string = PUTER_DEFAULT_MODEL,
  ) {}

  supportsToolUse(): boolean {
    return true;
  }

  /** Always "available" — no API key to check. The first real call prompts
   *  Puter sign-in on the main thread if the person isn't signed in yet. */
  async isAvailable(): Promise<boolean> {
    return true;
  }

  /** Puter's listModels() reports each model's real context window (see
   *  puter-client.ts); this static fallback is only used before that has
   *  loaded once. */
  getContextLimit(_model: string): number {
    return 128_000;
  }

  async chat(request: ChatRequest): Promise<ChatResponse> {
    const result = await this.bridge({
      model: request.model || this.defaultModel,
      maxTokens: request.maxTokens,
      system: request.system,
      messages: request.messages,
      tools: request.tools,
    });

    return {
      content: result.content,
      stopReason: result.stopReason,
      usage: result.usage,
      model: result.model,
    };
  }
}
