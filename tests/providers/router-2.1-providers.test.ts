import { ProviderRegistry, selectProvider } from '../../src/providers/router';
import type { RoutingContext } from '../../src/providers/types';

const baseContext: RoutingContext = {
  userPreference: 'auto',
  localPreference: 'off',
  isOnline: true,
  requiresToolUse: true,
  lastErrorCode: undefined,
};

describe('ProviderRegistry — 2.1.0 providers', () => {
  it('registers each new provider only when its API key is present', () => {
    const registry = new ProviderRegistry({ groq: 'k', openrouter: 'k', grok: 'k', glm: 'k', kimi: 'k' });
    expect(registry.get('groq')?.id).toBe('groq');
    expect(registry.get('openrouter')?.id).toBe('openrouter');
    expect(registry.get('grok')?.id).toBe('grok');
    expect(registry.get('glm')?.id).toBe('glm');
    expect(registry.get('kimi')?.id).toBe('kimi');
  });

  it('does not register a new provider when its key is absent', () => {
    const registry = new ProviderRegistry({});
    expect(registry.get('groq')).toBeUndefined();
    expect(registry.get('kimi')).toBeUndefined();
  });

  it('always registers Puter, even with no keys at all', () => {
    const registry = new ProviderRegistry({});
    expect(registry.get('puter')?.id).toBe('puter');
  });

  it('includes the new providers in getCloudProviders()', () => {
    const registry = new ProviderRegistry({ groq: 'k' });
    const ids = registry.getCloudProviders().map((p) => p.id);
    expect(ids).toContain('groq');
    expect(ids).toContain('puter'); // puter is cloud (isLocal: false), just excluded from *automatic* fallback
  });
});

describe('selectProvider — 2.1.0 routing behaviour', () => {
  it('prefers anthropic over the new providers by default', () => {
    const registry = new ProviderRegistry({ anthropic: 'k', groq: 'k', kimi: 'k' });
    expect(selectProvider(registry, baseContext).id).toBe('anthropic');
  });

  it('falls through to groq when neither anthropic nor gemini is configured', () => {
    const registry = new ProviderRegistry({ groq: 'k', kimi: 'k' });
    expect(selectProvider(registry, baseContext).id).toBe('groq');
  });

  it('respects the default cloud order: groq before openrouter before grok before glm before kimi', () => {
    const registry = new ProviderRegistry({ kimi: 'k', glm: 'k', grok: 'k', openrouter: 'k', groq: 'k' });
    expect(selectProvider(registry, baseContext).id).toBe('groq');
  });

  it('falls back to webllm (never puter) as the last resort when no cloud provider is configured', () => {
    const registry = new ProviderRegistry({}); // webllm/chrome-ai are always registered; puter needs no key either
    const result = selectProvider(registry, baseContext);
    expect(result.id).not.toBe('puter');
    expect(result.id).toBe('webllm');
  });

  it('does select Puter when the person explicitly chooses it', () => {
    const registry = new ProviderRegistry({});
    const result = selectProvider(registry, { ...baseContext, userPreference: 'puter' });
    expect(result.id).toBe('puter');
  });

  it('excludes Puter when picking an alternate cloud provider after a 429', () => {
    const registry = new ProviderRegistry({ groq: 'k' });
    const result = selectProvider(registry, { ...baseContext, userPreference: 'anthropic', lastErrorCode: 429 });
    expect(result.id).toBe('groq');
  });

  it('falls back to webllm when a 429 leaves no other cloud provider to try', () => {
    // userPreference must point at a provider that ISN'T registered, otherwise
    // step 1 (explicit preference) would short-circuit before this 429 logic
    // ever runs — see the "excludes Puter..." test above for the case where
    // the preferred provider *is* registered.
    const registry = new ProviderRegistry({}); // no cloud providers configured at all
    const result = selectProvider(registry, { ...baseContext, userPreference: 'anthropic', lastErrorCode: 429 });
    expect(result.id).toBe('webllm');
  });
});
