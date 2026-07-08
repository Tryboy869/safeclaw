import { GLMProvider } from '../../src/providers/glm';
import { mockFetchResponse } from '../helpers';

describe('GLMProvider', () => {
  afterEach(() => vi.restoreAllMocks());

  it('has correct id and name', () => {
    const provider = new GLMProvider('key');
    expect(provider.id).toBe('glm');
    expect(provider.name).toBe('Z.AI GLM');
  });

  it('uses the international api.z.ai endpoint, not the mainland-China one', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      mockFetchResponse({ choices: [{ message: { content: 'hi' }, finish_reason: 'stop' }], model: 'glm-5.2' }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await new GLMProvider('zai_test').chat({
      model: 'glm-5.2', maxTokens: 256, system: 'sys', messages: [{ role: 'user', content: 'hi' }],
    });

    const [url] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.z.ai/api/paas/v4/chat/completions');
    expect(url).not.toContain('bigmodel.cn');
  });

  it('knows the context limit for glm-5.1 and glm-5.2', () => {
    const provider = new GLMProvider('key');
    expect(provider.getContextLimit('glm-5.2')).toBe(200_000);
    expect(provider.getContextLimit('glm-5.1')).toBe(200_000);
  });
});
