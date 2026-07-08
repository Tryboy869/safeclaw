// ---------------------------------------------------------------------------
// SafeClaw — Puter.js main-thread client
// ---------------------------------------------------------------------------
//
// Puter.js requires `window`/DOM (its sign-in flow opens an iframe/popup),
// so unlike every other provider this module deliberately runs ONLY on the
// main thread. orchestrator.ts imports it and answers `puter-chat-request`
// messages coming from the Agent Worker's PuterProvider bridge
// (see providers/puter.ts and agent-worker.ts).
//
// Loaded lazily: the <script> tag is only injected the first time the
// person actually selects Puter as their provider or asks Settings to list
// Puter models, not on every SafeClaw page load.
// ---------------------------------------------------------------------------

import { PUTER_SCRIPT_URL } from './config.js';
import { toOpenAIMessages, toOpenAITools } from './providers/openai-compatible.js';
import type { PuterChatRequestPayload, PuterChatResponsePayload, PuterContentBlockPayload } from './types.js';
import type { ModelInfo } from './providers/types.js';

declare global {
  interface Window {
    puter?: {
      ai: {
        chat: (messages: unknown, options?: Record<string, unknown>) => Promise<unknown>;
        listModels: (provider?: string) => Promise<unknown>;
        listModelProviders?: () => Promise<string[]>;
      };
    };
  }
}

let scriptLoadPromise: Promise<void> | null = null;

/** Injects the Puter.js `<script>` tag once and resolves when `window.puter` is ready. */
export function ensurePuterLoaded(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Puter.js requires a browser window and cannot load here.'));
  }
  if (window.puter) return Promise.resolve();
  if (scriptLoadPromise) return scriptLoadPromise;

  scriptLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${PUTER_SCRIPT_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Failed to load Puter.js')));
      return;
    }
    const script = document.createElement('script');
    script.src = PUTER_SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Puter.js'));
    document.head.appendChild(script);
  });
  return scriptLoadPromise;
}

/**
 * Performs one Puter chat call. Called from orchestrator.ts in response to
 * a `puter-chat-request` message from the Agent Worker; the resolved value
 * is posted straight back as a `puter-chat-response`.
 */
export async function puterChat(req: PuterChatRequestPayload): Promise<NonNullable<PuterChatResponsePayload['result']>> {
  await ensurePuterLoaded();
  const puter = window.puter;
  if (!puter) throw new Error('Puter.js failed to initialize.');

  const messages = toOpenAIMessages(req.system, req.messages);
  const tools = toOpenAITools(req.tools);

  const raw = await puter.ai.chat(messages, {
    model: req.model,
    max_tokens: req.maxTokens,
    ...(tools ? { tools } : {}),
  });

  // Puter's documented shape is `{ message: { content, tool_calls? } }`, but
  // simple string-prompt calls have been observed to resolve to a bare
  // string. Handle both defensively rather than assuming one shape.
  const message: { content?: string; tool_calls?: { id: string; function: { name: string; arguments: string } }[] } =
    typeof raw === 'string'
      ? { content: raw }
      : ((raw as { message?: unknown })?.message as typeof message) ?? (raw as typeof message) ?? {};

  const content: PuterContentBlockPayload[] = [];
  if (message.content) content.push({ type: 'text', text: message.content });

  const toolCalls = message.tool_calls;
  if (Array.isArray(toolCalls)) {
    for (const tc of toolCalls) {
      let input: Record<string, unknown> = {};
      try {
        input = JSON.parse(tc.function.arguments || '{}');
      } catch {
        // Malformed arguments — proceed with an empty input rather than failing the turn.
      }
      content.push({ type: 'tool_use', id: tc.id, name: tc.function.name, input });
    }
  }

  return {
    content,
    stopReason: Array.isArray(toolCalls) && toolCalls.length > 0 ? 'tool_use' : 'end_turn',
    model: req.model,
  };
}

const RELEVANT_KEYWORDS = ['kimi', 'moonshot', 'grok', 'x-ai', 'xai', 'glm', 'zhipu', 'z-ai'];

/**
 * Puter exposes 400+ models; SafeClaw only surfaces the ones relevant to
 * this integration (Kimi, Grok, GLM) to keep the picker usable. Docs and
 * community SDKs disagree on the exact shape `listModels()` resolves to
 * (a flat array of `{id, provider}` objects in the official docs; an
 * object keyed by provider name elsewhere) — both are handled here, and
 * any failure yields `[]` rather than throwing.
 */
export async function puterListRelevantModels(): Promise<ModelInfo[]> {
  try {
    await ensurePuterLoaded();
    const puter = window.puter;
    if (!puter) return [];

    const raw = await puter.ai.listModels();
    const entries: { id: string; context?: number }[] = [];

    if (Array.isArray(raw)) {
      for (const m of raw) {
        if (m && typeof m === 'object' && 'id' in m) {
          entries.push({ id: String((m as { id: unknown }).id), context: (m as { context?: number }).context });
        } else if (typeof m === 'string') {
          entries.push({ id: m });
        }
      }
    } else if (raw && typeof raw === 'object') {
      // Grouped-by-provider shape: { provider: [id, id, ...] | [{id}, ...] }
      for (const group of Object.values(raw as Record<string, unknown>)) {
        if (Array.isArray(group)) {
          for (const m of group) {
            if (typeof m === 'string') entries.push({ id: m });
            else if (m && typeof m === 'object' && 'id' in m) entries.push({ id: String((m as { id: unknown }).id) });
          }
        }
      }
    }

    return entries
      .filter((m) => RELEVANT_KEYWORDS.some((kw) => m.id.toLowerCase().includes(kw)))
      .slice(0, 25)
      .map((m) => ({ id: m.id, name: m.id, providerId: 'puter' as const, contextWindow: m.context ?? 128_000 }));
  } catch {
    return [];
  }
}
