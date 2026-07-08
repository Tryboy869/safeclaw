import { GroqProvider } from '../../src/providers/groq';
import { mockFetchResponse } from '../helpers';

describe('GroqProvider', () => {
  afterEach(() => vi.restoreAllMocks());

  it('has correct id and name', () => {
    const provider = new GroqProvider('key');
    expect(provider.id).toBe('groq');
    expect(provider.name).toBe('Groq');
    expect(provider.isLocal).toBe(false);
  });

  it('returns the known context limit for llama-3.3-70b-versatile', () => {
    expect(new GroqProvider('key').getContextLimit('llama-3.3-70b-versatile')).toBe(131_072);
  });

  it('falls back to the default context limit for an unknown model', () => {
    expect(new GroqProvider('key').getContextLimit('some-future-model')).toBe(32_768);
  });

  it('calls the Groq OpenAI-compatible endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      mockFetchResponse({ choices: [{ message: { content: 'hi' }, finish_reason: 'stop' }], model: 'llama-3.3-70b-versatile' }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await new GroqProvider('gsk_test').chat({
      model: 'llama-3.3-70b-versatile',
      maxTokens: 256,
      system: 'sys',
      messages: [{ role: 'user', content: 'hi' }],
    });

    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(opts.headers.Authorization).toBe('Bearer gsk_test');
  });

  it('fetches the live model list from /models', async () => {
    const fetchMock = vi.fn().mockResolvedValue(mockFetchResponse({ data: [{ id: 'llama-3.3-70b-versatile' }] }));
    vi.stubGlobal('fetch', fetchMock);

    const models = await new GroqProvider('key').fetchAvailableModels!();
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.groq.com/openai/v1/models');
    expect(models[0].id).toBe('llama-3.3-70b-versatile');
  });
});
