import { PROVIDERS, getProviderMeta } from '../../../src/components/settings/providers-meta';

describe('providers-meta', () => {
  it('lists every provider id exactly once', () => {
    const ids = PROVIDERS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(
      expect.arrayContaining(['anthropic', 'gemini', 'groq', 'openrouter', 'grok', 'glm', 'kimi', 'puter', 'webllm', 'chrome-ai']),
    );
  });

  it('every key-based provider declares needsApiKey and a placeholder', () => {
    for (const p of PROVIDERS) {
      if (!p.isLocal && p.id !== 'puter') {
        expect(p.needsApiKey).toBe(true);
        expect(p.keyPlaceholder).toBeTruthy();
      }
    }
  });

  it('puter and the local providers need no API key', () => {
    for (const id of ['puter', 'webllm', 'chrome-ai']) {
      expect(getProviderMeta(id as never)?.needsApiKey).toBeFalsy();
    }
  });

  it('getProviderMeta finds a provider by id and returns undefined for an unknown one', () => {
    expect(getProviderMeta('groq')?.label).toBe('Groq');
    // @ts-expect-error deliberately invalid id for this test
    expect(getProviderMeta('not-a-real-provider')).toBeUndefined();
  });

  it('every provider with createProvider() builds an LLMProvider whose id matches', () => {
    for (const p of PROVIDERS) {
      if (!p.createProvider) continue;
      const instance = p.createProvider('fake-key-for-test');
      expect(instance.id).toBe(p.id);
      expect(typeof instance.supportsToolUse).toBe('function');
      expect(typeof instance.getContextLimit).toBe('function');
    }
  });

  it('each of the five 2.1.0 OpenAI-compatible providers supports tool use', () => {
    for (const id of ['groq', 'openrouter', 'grok', 'glm', 'kimi'] as const) {
      const meta = getProviderMeta(id)!;
      const instance = meta.createProvider!('key');
      expect(instance.supportsToolUse()).toBe(true);
    }
  });

  it('flags Kimi and Grok with an honesty note about unconfirmed direct-browser support', () => {
    expect(getProviderMeta('kimi')?.note).toBeTruthy();
    expect(getProviderMeta('grok')?.note).toBeTruthy();
  });

  it('flags Puter as routing through a third party', () => {
    expect(getProviderMeta('puter')?.note?.toLowerCase()).toMatch(/puter|third/);
  });
});
