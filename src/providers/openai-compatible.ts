// ---------------------------------------------------------------------------
// SafeClaw — Generic OpenAI-compatible chat/completions provider
// ---------------------------------------------------------------------------
//
// Groq, OpenRouter, xAI (Grok), Z.AI (GLM) and Moonshot (Kimi) all expose an
// OpenAI-compatible `/chat/completions` endpoint. Rather than duplicating the
// request/response mapping five times, each of those providers is a thin
// wrapper (see groq.ts / openrouter.ts / grok.ts / glm.ts / kimi.ts) around
// this single class. A bug fixed here is fixed for all five, and each
// wrapper file is ~15 lines instead of ~90.
//
// This also fills a gap in the original integration proposal: nowhere did
// it convert an assistant `tool_use` block back into an OpenAI `tool_calls`
// entry, or a `tool_result` block into a `role: 'tool'` message. Without
// that conversion, the agent's tool-use loop (up to 25 iterations per turn)
// would break on the second round-trip for every provider built this way.
// ---------------------------------------------------------------------------

import type {
  LLMProvider,
  ProviderId,
  ChatRequest,
  ChatResponse,
  ChatContentBlock,
  ModelInfo,
} from './types.js';
import type { ConversationMessage, ContentBlock, ToolDefinition } from '../types.js';

export interface OpenAIMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
}

/**
 * Converts SafeClaw's provider-agnostic conversation into OpenAI chat
 * format. A single `ConversationMessage` can expand into several OpenAI
 * messages (e.g. a user turn carrying two `tool_result` blocks becomes two
 * separate `role: 'tool'` messages) — order is preserved throughout.
 */
export function toOpenAIMessages(system: string, messages: ConversationMessage[]): OpenAIMessage[] {
  const out: OpenAIMessage[] = [{ role: 'system', content: system }];

  for (const msg of messages) {
    if (typeof msg.content === 'string') {
      out.push({ role: msg.role, content: msg.content });
      continue;
    }

    const blocks: ContentBlock[] = msg.content;

    if (msg.role === 'user') {
      const textParts: string[] = [];
      for (const b of blocks) {
        if (b.type === 'tool_result') {
          out.push({ role: 'tool', tool_call_id: b.tool_use_id, content: b.content });
        } else if (b.type === 'text') {
          textParts.push(b.text);
        }
      }
      if (textParts.length > 0) out.push({ role: 'user', content: textParts.join('\n') });
      continue;
    }

    // Assistant turn: text -> content, tool_use -> tool_calls.
    const textParts: string[] = [];
    const toolCalls: NonNullable<OpenAIMessage['tool_calls']> = [];
    for (const b of blocks) {
      if (b.type === 'text') {
        textParts.push(b.text);
      } else if (b.type === 'tool_use') {
        toolCalls.push({
          id: b.id,
          type: 'function',
          function: { name: b.name, arguments: JSON.stringify(b.input) },
        });
      }
    }
    out.push({
      role: 'assistant',
      content: textParts.length > 0 ? textParts.join('\n') : null,
      ...(toolCalls.length > 0 ? { tool_calls: toolCalls } : {}),
    });
  }

  return out;
}

/** Converts SafeClaw tool definitions into OpenAI's `tools` function-calling format. */
export function toOpenAITools(tools?: ToolDefinition[]) {
  if (!tools || tools.length === 0) return undefined;
  return tools.map((t) => ({
    type: 'function' as const,
    function: { name: t.name, description: t.description, parameters: t.input_schema },
  }));
}

export interface OpenAICompatibleOptions {
  /** Base URL up to and including the version segment, e.g. https://api.groq.com/openai/v1 (no trailing slash) */
  baseUrl: string;
  /** Static fallback context-limit table, keyed by model id */
  contextLimits?: Record<string, number>;
  /** Used when a model id isn't found in `contextLimits` */
  defaultContextLimit?: number;
  /** Extra headers beyond `Authorization`, e.g. OpenRouter's `HTTP-Referer` / `X-Title` */
  extraHeaders?: Record<string, string>;
  /** Set to false for providers with no OpenAI-shaped `/models` endpoint */
  supportsModelListing?: boolean;
}

/**
 * Generic provider for any OpenAI-compatible `/chat/completions` API.
 * Groq, OpenRouter, xAI, Z.AI (GLM) and Moonshot (Kimi) are each a ~15-line
 * instantiation of this class — see the sibling provider files.
 */
export class OpenAICompatibleProvider implements LLMProvider {
  readonly isLocal = false;

  constructor(
    readonly id: ProviderId,
    readonly name: string,
    private apiKey: string,
    private opts: OpenAICompatibleOptions,
  ) {}

  supportsToolUse(): boolean {
    return true;
  }

  async isAvailable(): Promise<boolean> {
    return this.apiKey.trim().length > 0;
  }

  getContextLimit(model: string): number {
    return this.opts.contextLimits?.[model] ?? this.opts.defaultContextLimit ?? 32_000;
  }

  private headers(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${this.apiKey}`,
      ...this.opts.extraHeaders,
    };
  }

  async chat(request: ChatRequest): Promise<ChatResponse> {
    const body = {
      model: request.model,
      max_tokens: request.maxTokens,
      messages: toOpenAIMessages(request.system, request.messages),
      tools: toOpenAITools(request.tools),
      ...(request.tools?.length ? { tool_choice: 'auto' as const } : {}),
    };

    const res = await fetch(`${this.opts.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(body),
      signal: request.signal,
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      const err = new Error(`${this.name} API error ${res.status}: ${errBody}`) as Error & { statusCode?: number };
      err.statusCode = res.status;
      throw err;
    }

    const result = await res.json();
    const choice = result.choices?.[0];
    const message = choice?.message ?? {};

    const content: ChatContentBlock[] = [];
    if (message.content) {
      content.push({ type: 'text', text: message.content });
    }
    if (Array.isArray(message.tool_calls)) {
      for (const tc of message.tool_calls) {
        let input: Record<string, unknown> = {};
        try {
          input = JSON.parse(tc.function.arguments || '{}');
        } catch {
          // Malformed arguments from the model — proceed with an empty input
          // rather than failing the whole turn.
        }
        content.push({ type: 'tool_use', id: tc.id, name: tc.function.name, input });
      }
    }

    return {
      content,
      stopReason: choice?.finish_reason === 'tool_calls' ? 'tool_use' : 'end_turn',
      usage: result.usage
        ? { inputTokens: result.usage.prompt_tokens || 0, outputTokens: result.usage.completion_tokens || 0 }
        : undefined,
      model: result.model || request.model,
    };
  }

  /** Fetches the live model list via the provider's `/models` endpoint (OpenAI-shaped). */
  async fetchAvailableModels(): Promise<ModelInfo[]> {
    if (this.opts.supportsModelListing === false || !this.apiKey.trim()) return [];
    try {
      const res = await fetch(`${this.opts.baseUrl}/models`, { headers: this.headers() });
      if (!res.ok) return [];
      const data = await res.json();
      const list: any[] = Array.isArray(data.data) ? data.data : Array.isArray(data.models) ? data.models : [];
      return list.map((m) => ({
        id: m.id ?? m.name,
        name: m.id ?? m.name,
        providerId: this.id,
        contextWindow: m.context_length ?? m.context_window ?? this.getContextLimit(m.id ?? m.name),
      }));
    } catch {
      return [];
    }
  }
}
