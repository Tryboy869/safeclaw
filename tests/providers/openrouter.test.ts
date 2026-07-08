import { OpenRouterProvider } from '../../src/providers/openrouter';
import { mockFetchResponse } from '../helpers';

describe('OpenRouterProvider', () => {
  afterEach(() => vi.restoreAllMocks());

  it('falls back to a static referrer URL when `location` is unavailable', async () => {
    const original = globalThis.location;
    // @ts-expect-error deliberately removing a global to exercise the fallback branch
    delete globalThis.location;

    try {
      const fetchMock = vi.fn().mockResolvedValue(
        mockFetchResponse({ choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }], model: 'm' }),
      );
      vi.stubGlobal('fetch', fetchMock);

      await new OpenRouterProvider('key').chat({ model: 'm', maxTokens: 10, system: '', messages: [{ role: 'user', content: 'hi' }] });

      const [, opts] = fetchMock.mock.calls[0];
      expect(opts.headers['HTTP-Referer']).toBe('https://app-safeclaw.umeton.com');
    } finally {
      globalThis.location = original;
    }
  });

  it('has correct id and name', () => {
    const provider = new OpenRouterProvider('key');
    expect(provider.id).toBe('openrouter');
    expect(provider.name).toBe('OpenRouter');
  });

  it('calls the OpenRouter endpoint with HTTP-Referer and X-Title headers', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      mockFetchResponse({ choices: [{ message: { content: 'hi' }, finish_reason: 'stop' }], model: 'anthropic/claude-sonnet-4.6' }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await new OpenRouterProvider('sk-or-test').chat({
      model: 'anthropic/claude-sonnet-4.6',
      maxTokens: 256,
      system: 'sys',
      messages: [{ role: 'user', content: 'hi' }],
    });

    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(opts.headers['X-Title']).toBe('SafeClaw');
    expect(opts.headers['HTTP-Referer']).toBeDefined();
    expect(opts.headers.Authorization).toBe('Bearer sk-or-test');
  });

  it('uses a generous default context limit for models not in the static table', () => {
    expect(new OpenRouterProvider('key').getContextLimit('some/brand-new-model')).toBe(128_000);
  });

  it('fetches the live catalog from /models', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      mockFetchResponse({ data: [{ id: 'meta-llama/llama-4-maverick', context_length: 1_000_000 }] }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const models = await new OpenRouterProvider('key').fetchAvailableModels!();
    expect(fetchMock.mock.calls[0][0]).toBe('https://openrouter.ai/api/v1/models');
    expect(models[0]).toMatchObject({ id: 'meta-llama/llama-4-maverick', contextWindow: 1_000_000 });
  });
});
