// ---------------------------------------------------------------------------
// SafeClaw — Provider router (Design B: quality-first routing)
// ---------------------------------------------------------------------------
//
// Default: cloud provider. Local models only when:
// 1. User explicitly selected a specific provider
// 2. Browser is offline → WebLLM fallback
// 3. Cloud returned 429 (rate limited) → try alternate cloud, then local
// 4. User preference is "always" for local

import type { LLMProvider, ProviderId, RoutingContext, ModelDownloadProgress } from './types.js';
import { AnthropicProvider } from './anthropic.js';
import { GeminiProvider } from './gemini.js';
import { WebLLMProvider } from './webllm.js';
import { ChromeAIProvider } from './chrome-ai.js';
import { GroqProvider } from './groq.js';
import { OpenRouterProvider } from './openrouter.js';
import { GrokProvider } from './grok.js';
import { GLMProvider } from './glm.js';
import { KimiProvider } from './kimi.js';
import { PuterProvider } from './puter.js';
import { puterChat } from '../puter-client.js';

export class ProviderRegistry {
  private providers = new Map<ProviderId, LLMProvider>();

  constructor(
    apiKeys: Partial<Record<ProviderId, string>>,
    onWebLLMProgress?: (progress: ModelDownloadProgress) => void,
  ) {
    // Always create all providers — availability is checked dynamically
    if (apiKeys.anthropic) {
      this.providers.set('anthropic', new AnthropicProvider(apiKeys.anthropic));
    }
    if (apiKeys.gemini) {
      this.providers.set('gemini', new GeminiProvider(apiKeys.gemini));
    }
    if (apiKeys.groq) {
      this.providers.set('groq', new GroqProvider(apiKeys.groq));
    }
    if (apiKeys.openrouter) {
      this.providers.set('openrouter', new OpenRouterProvider(apiKeys.openrouter));
    }
    if (apiKeys.grok) {
      this.providers.set('grok', new GrokProvider(apiKeys.grok));
    }
    if (apiKeys.glm) {
      this.providers.set('glm', new GLMProvider(apiKeys.glm));
    }
    if (apiKeys.kimi) {
      this.providers.set('kimi', new KimiProvider(apiKeys.kimi));
    }
    // Puter needs no key. On the main thread `puterChat` can be called
    // directly (no postMessage round-trip needed — see puter.ts / puter-client.ts).
    this.providers.set('puter', new PuterProvider((req) => puterChat({ requestId: 'registry', ...req })));
    this.providers.set('webllm', new WebLLMProvider(onWebLLMProgress));
    this.providers.set('chrome-ai', new ChromeAIProvider());
  }

  get(id: ProviderId): LLMProvider | undefined {
    return this.providers.get(id);
  }

  has(id: ProviderId): boolean {
    return this.providers.has(id);
  }

  async listAvailable(): Promise<LLMProvider[]> {
    const results: LLMProvider[] = [];
    for (const provider of this.providers.values()) {
      if (await provider.isAvailable()) {
        results.push(provider);
      }
    }
    return results;
  }

  getCloudProviders(): LLMProvider[] {
    return [...this.providers.values()].filter((p) => !p.isLocal);
  }

  getLocalProviders(): LLMProvider[] {
    return [...this.providers.values()].filter((p) => p.isLocal);
  }
}

/**
 * Select the best provider based on the routing context.
 * Implements Design B (quality-first) with Design D (user override) escape hatch.
 */
export function selectProvider(
  registry: ProviderRegistry,
  context: RoutingContext,
): LLMProvider {
  // 1. User explicitly selected a provider → use it
  if (context.userPreference !== 'auto') {
    const preferred = registry.get(context.userPreference);
    if (preferred) return preferred;
  }

  // 2. User wants local always → use WebLLM (if tool use needed) or Chrome AI
  if (context.localPreference === 'always') {
    if (context.requiresToolUse) {
      const webllm = registry.get('webllm');
      if (webllm) return webllm;
    } else {
      const chromeAI = registry.get('chrome-ai');
      if (chromeAI) return chromeAI;
      const webllm = registry.get('webllm');
      if (webllm) return webllm;
    }
  }

  // 3. Offline → local fallback
  if (!context.isOnline) {
    if (context.localPreference !== 'off') {
      const webllm = registry.get('webllm');
      if (webllm) return webllm;
    }
    // Even if preference is "off", we have no choice when offline
    const webllm = registry.get('webllm');
    if (webllm) return webllm;
    throw new Error('No providers available while offline. Enable WebLLM for local model support.');
  }

  // 4. Rate limited (429) → try alternate cloud, then local
  if (context.lastErrorCode === 429) {
    // Try another cloud provider the person has actually configured with
    // their own key. Puter is excluded here too — see step 5's comment.
    const cloudProviders = registry.getCloudProviders().filter((p) => p.id !== 'puter');
    for (const p of cloudProviders) {
      // Skip the one that just 429'd — we'll use the user's current preference to determine which
      if (p.id !== context.userPreference) return p;
    }
    // All cloud providers exhausted → local fallback
    const webllm = registry.get('webllm');
    if (webllm) return webllm;
  }

  // 5. Default: first available cloud provider (prefer Anthropic, then
  //    Gemini, then the OpenAI-compatible providers roughly in order of how
  //    confident the July-2026 research behind this list is that each one
  //    tolerates a direct browser call — see CHANGELOG.md). Puter is
  //    deliberately excluded from this automatic chain: it's a third-party
  //    relay requiring its own sign-in, so it's only ever used when the
  //    person explicitly picks it (handled in step 1, above), never as a
  //    silent fallback for a provider that failed.
  const cloudFallbackOrder: ProviderId[] = ['anthropic', 'gemini', 'groq', 'openrouter', 'grok', 'glm', 'kimi'];
  for (const id of cloudFallbackOrder) {
    const provider = registry.get(id);
    if (provider) return provider;
  }

  // Last resort: local
  const webllm = registry.get('webllm');
  if (webllm) return webllm;

  throw new Error('No LLM providers configured. Add an API key in Settings.');
}
