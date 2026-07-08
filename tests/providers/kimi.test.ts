import { KimiProvider } from '../../src/providers/kimi';
import { mockFetchResponse } from '../helpers';

describe('KimiProvider', () => {
  afterEach(() => vi.restoreAllMocks());

  it('has correct id and name', () => {
    const provider = new KimiProvider('key');
    expect(provider.id).toBe('kimi');
    expect(provider.name).toBe('Moonshot Kimi');
  });

  it('uses the official api.moonshot.ai endpoint (not a Youdao gateway)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      mockFetchResponse({ choices: [{ message: { content: 'hi' }, finish_reason: 'stop' }], model: 'kimi-k2.6' }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await new KimiProvider('sk_test').chat({
      model: 'kimi-k2.6', maxTokens: 256, system: 'sys', messages: [{ role: 'user', content: 'hi' }],
    });

    const [url] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.moonshot.ai/v1/chat/completions');
  });

  it('knows fixed context windows for the moonshot-v1-* family', () => {
    const provider = new KimiProvider('key');
    expect(provider.getContextLimit('moonshot-v1-8k')).toBe(8_192);
    expect(provider.getContextLimit('moonshot-v1-32k')).toBe(32_768);
    expect(provider.getContextLimit('moonshot-v1-128k')).toBe(131_072);
  });
});
