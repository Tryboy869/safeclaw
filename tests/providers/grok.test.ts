import { GrokProvider } from '../../src/providers/grok';
import { mockFetchResponse } from '../helpers';

describe('GrokProvider', () => {
  afterEach(() => vi.restoreAllMocks());

  it('has correct id and name', () => {
    const provider = new GrokProvider('key');
    expect(provider.id).toBe('grok');
    expect(provider.name).toBe('xAI Grok');
  });

  it('targets grok-4.3 with its large context window', () => {
    expect(new GrokProvider('key').getContextLimit('grok-4.3')).toBe(2_000_000);
  });

  it('calls the xAI endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      mockFetchResponse({ choices: [{ message: { content: 'hi' }, finish_reason: 'stop' }], model: 'grok-4.3' }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await new GrokProvider('xai_test').chat({
      model: 'grok-4.3', maxTokens: 256, system: 'sys', messages: [{ role: 'user', content: 'hi' }],
    });

    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.x.ai/v1/chat/completions');
    expect(opts.headers.Authorization).toBe('Bearer xai_test');
  });
});
