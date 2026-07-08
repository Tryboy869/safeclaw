// ---------------------------------------------------------------------------
// SafeClaw — Provider metadata for the Settings UI
// ---------------------------------------------------------------------------
//
// One entry per provider drives the whole "AI Provider" card in Settings:
// label, icon, whether it needs an API key, its static fallback model list,
// and (for cloud providers) a factory to create a throwaway instance used
// only to call isAvailable() / fetchAvailableModels() from the UI.
//
// Added in 2.1.0 together with the 5 new providers — before this, each
// provider's Settings fields were hand-written state + JSX (see git history
// on SettingsPage.tsx), which meant every new provider meant touching
// several places by hand. Now it means adding one entry here.
//
// Icons are lucide-react throughout — no emoji — consistent with the rest
// of the app's icon usage (see AGENTS/CONTRIBUTING notes on iconography).
// ---------------------------------------------------------------------------

import {
  Bot, Gem, Zap, Route, Rocket, Layers, Moon, Cloud, Cpu, Chrome,
  type LucideIcon,
} from 'lucide-react';
import type { LLMProvider, ProviderId } from '../../providers/types.js';
import { AnthropicProvider } from '../../providers/anthropic.js';
import { GeminiProvider } from '../../providers/gemini.js';
import { GroqProvider } from '../../providers/groq.js';
import { OpenRouterProvider } from '../../providers/openrouter.js';
import { GrokProvider } from '../../providers/grok.js';
import { GLMProvider } from '../../providers/glm.js';
import { KimiProvider } from '../../providers/kimi.js';
import { PuterProvider } from '../../providers/puter.js';
import { puterChat } from '../../puter-client.js';

export interface ModelOption {
  value: string;
  label: string;
}

export interface ProviderMeta {
  id: ProviderId;
  label: string;
  icon: LucideIcon;
  isLocal: boolean;
  /** False for webllm, chrome-ai (no key) and puter (keyless, sign in instead) */
  needsApiKey: boolean;
  keyPlaceholder?: string;
  /** Static fallback shown before "Fetch models" resolves (or if the provider has none) */
  models: ModelOption[];
  /** Creates a throwaway provider instance for isAvailable()/fetchAvailableModels() calls from Settings. Omitted for webllm/chrome-ai, which are handled by existing hardware-detection UI instead. */
  createProvider?: (apiKey: string) => LLMProvider;
  /** Short note shown under the key field — used to disclose non-obvious tradeoffs (e.g. Puter's third-party relay, Kimi's uncertain direct-browser support). */
  note?: string;
}

export const PROVIDERS: ProviderMeta[] = [
  {
    id: 'anthropic',
    label: 'Anthropic Claude',
    icon: Bot,
    isLocal: false,
    needsApiKey: true,
    keyPlaceholder: 'sk-ant-...',
    models: [
      { value: 'claude-opus-4-6', label: 'Claude Opus 4.6' },
      { value: 'claude-sonnet-4-6', label: 'Claude Sonnet 4.6' },
      { value: 'claude-haiku-4-5-20251001', label: 'Claude Haiku 4.5' },
    ],
    createProvider: (key) => new AnthropicProvider(key),
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    icon: Gem,
    isLocal: false,
    needsApiKey: true,
    keyPlaceholder: 'AIza...',
    models: [
      { value: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
      { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
      { value: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash Lite' },
    ],
    createProvider: (key) => new GeminiProvider(key),
  },
  {
    id: 'groq',
    label: 'Groq',
    icon: Zap,
    isLocal: false,
    needsApiKey: true,
    keyPlaceholder: 'gsk_...',
    models: [
      { value: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B Versatile' },
      { value: 'meta-llama/llama-4-maverick-17b-128e-instruct', label: 'Llama 4 Maverick' },
      { value: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B' },
    ],
    createProvider: (key) => new GroqProvider(key),
    note: 'Verified to work with a direct browser call — no proxy needed.',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    icon: Route,
    isLocal: false,
    needsApiKey: true,
    keyPlaceholder: 'sk-or-v1-...',
    models: [
      { value: 'anthropic/claude-sonnet-4.6', label: 'Claude Sonnet 4.6 (via OpenRouter)' },
      { value: 'google/gemini-2.5-pro', label: 'Gemini 2.5 Pro (via OpenRouter)' },
    ],
    createProvider: (key) => new OpenRouterProvider(key),
    note: 'Aggregates hundreds of models — use "Fetch models" to see the full catalog.',
  },
  {
    id: 'grok',
    label: 'xAI Grok',
    icon: Rocket,
    isLocal: false,
    needsApiKey: true,
    keyPlaceholder: 'xai-...',
    models: [{ value: 'grok-4.3', label: 'Grok 4.3' }],
    createProvider: (key) => new GrokProvider(key),
    note: 'Direct-browser support is unconfirmed — "Fetch models" doubles as a quick connectivity check.',
  },
  {
    id: 'glm',
    label: 'Z.AI GLM',
    icon: Layers,
    isLocal: false,
    needsApiKey: true,
    keyPlaceholder: 'zai-...',
    models: [
      { value: 'glm-5.2', label: 'GLM-5.2' },
      { value: 'glm-5.1', label: 'GLM-5.1' },
    ],
    createProvider: (key) => new GLMProvider(key),
    note: 'Uses the international endpoint (api.z.ai). Mainland-China accounts may need a different base URL.',
  },
  {
    id: 'kimi',
    label: 'Moonshot Kimi',
    icon: Moon,
    isLocal: false,
    needsApiKey: true,
    keyPlaceholder: 'sk-...',
    models: [
      { value: 'kimi-k2.7-code', label: 'Kimi K2.7 Code' },
      { value: 'kimi-k2.6', label: 'Kimi K2.6' },
      { value: 'moonshot-v1-128k', label: 'Moonshot v1 128k' },
    ],
    createProvider: (key) => new KimiProvider(key),
    note: "Moonshot's own docs ask that this key not be used client-side — if it doesn't work in the browser, try Puter below instead.",
  },
  {
    id: 'puter',
    label: 'Puter (no key)',
    icon: Cloud,
    isLocal: false,
    needsApiKey: false,
    models: [
      { value: 'moonshotai/kimi-k2.6', label: 'Kimi K2.6 (via Puter)' },
      { value: 'x-ai/grok-4', label: 'Grok (via Puter)' },
    ],
    createProvider: () => new PuterProvider((req) => puterChat({ requestId: 'settings', ...req })),
    note: 'Free and keyless, but routes your messages through Puter\u2019s servers and requires signing into a Puter account — not the "zero third parties" model the rest of SafeClaw uses.',
  },
  {
    id: 'webllm',
    label: 'WebLLM (Local)',
    icon: Cpu,
    isLocal: true,
    needsApiKey: false,
    models: [
      { value: 'qwen3-0.6b', label: 'Qwen3 0.6B (400 MB)' },
      { value: 'qwen3-1.7b', label: 'Qwen3 1.7B (1 GB)' },
      { value: 'qwen3-4b', label: 'Qwen3 4B (2.5 GB)' },
      { value: 'qwen3-30b', label: 'Qwen3 30B-A3B (16 GB)' },
    ],
  },
  {
    id: 'chrome-ai',
    label: 'Chrome AI (Gemini Nano)',
    icon: Chrome,
    isLocal: true,
    needsApiKey: false,
    models: [{ value: 'gemini-nano', label: 'Gemini Nano (built-in)' }],
  },
];

export function getProviderMeta(id: ProviderId): ProviderMeta | undefined {
  return PROVIDERS.find((p) => p.id === id);
}
