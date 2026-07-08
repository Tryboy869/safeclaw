import { ensurePuterLoaded, puterChat, puterListRelevantModels } from '../src/puter-client';
import { PUTER_SCRIPT_URL } from '../src/config';

function resetPuterGlobal() {
  delete window.puter;
  document.querySelectorAll(`script[src="${PUTER_SCRIPT_URL}"]`).forEach((s) => s.remove());
}

describe('ensurePuterLoaded', () => {
  afterEach(resetPuterGlobal);

  it('resolves immediately if window.puter already exists', async () => {
    window.puter = { ai: { chat: vi.fn(), listModels: vi.fn() } };
    await expect(ensurePuterLoaded()).resolves.toBeUndefined();
  });

  it('injects a <script> tag pointing at the Puter.js URL when not already present', () => {
    // happy-dom disables real script network loading in this test environment and
    // will asynchronously fire its own 'error' event — irrelevant to what this
    // test checks, so the rejection is swallowed rather than raced against.
    ensurePuterLoaded().catch(() => {});
    const script = document.querySelector(`script[src="${PUTER_SCRIPT_URL}"]`) as HTMLScriptElement | null;
    expect(script).not.toBeNull();
    expect(script!.async).toBe(true);
  });

  it('rejects when the script fails to load', async () => {
    // happy-dom blocks real script loading in this environment and dispatches a
    // genuine 'error' event on its own, which is exactly the failure path this
    // is testing — no manual event simulation needed.
    await expect(ensurePuterLoaded()).rejects.toThrow('Failed to load Puter.js');
  });
});

describe('puterChat', () => {
  afterEach(resetPuterGlobal);

  function stubPuter(chatImpl: (...args: unknown[]) => unknown) {
    // @ts-expect-error minimal stub for this test
    window.puter = { ai: { chat: vi.fn(chatImpl), listModels: vi.fn() } };
  }

  it('calls puter.ai.chat with OpenAI-shaped messages and the requested model', async () => {
    stubPuter(() => Promise.resolve({ message: { content: 'hi there' } }));

    const result = await puterChat({
      requestId: 'r1',
      model: 'moonshotai/kimi-k2.6',
      maxTokens: 500,
      system: 'be helpful',
      messages: [{ role: 'user', content: 'hello' }],
    });

    expect(result.content).toEqual([{ type: 'text', text: 'hi there' }]);
    expect(result.stopReason).toBe('end_turn');

    const [messages, options] = (window.puter!.ai.chat as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(messages[0]).toEqual({ role: 'system', content: 'be helpful' });
    expect((options as { model: string }).model).toBe('moonshotai/kimi-k2.6');
  });

  it('parses tool_calls from the response into tool_use blocks with stopReason tool_use', async () => {
    stubPuter(() => Promise.resolve({
      message: { tool_calls: [{ id: 'c1', function: { name: 'bash', arguments: '{"command":"ls"}' } }] },
    }));

    const result = await puterChat({
      requestId: 'r1', model: 'x-ai/grok-4', maxTokens: 500, system: '', messages: [],
    });

    expect(result.stopReason).toBe('tool_use');
    expect(result.content).toEqual([{ type: 'tool_use', id: 'c1', name: 'bash', input: { command: 'ls' } }]);
  });

  it('handles a bare string response (observed for simple prompt-only calls)', async () => {
    stubPuter(() => Promise.resolve('plain text answer'));

    const result = await puterChat({ requestId: 'r1', model: 'm', maxTokens: 100, system: '', messages: [] });
    expect(result.content).toEqual([{ type: 'text', text: 'plain text answer' }]);
    expect(result.stopReason).toBe('end_turn');
  });

  it('surfaces a clear rejection when Puter.js can\'t be loaded at all', async () => {
    // window.puter is unset and happy-dom blocks the real script load in this
    // environment, so ensurePuterLoaded() rejects — puterChat should propagate
    // that rather than hang or throw something unrelated.
    resetPuterGlobal();
    await expect(
      puterChat({ requestId: 'r1', model: 'm', maxTokens: 100, system: '', messages: [] }),
    ).rejects.toThrow('Failed to load Puter.js');
  });
});

describe('puterListRelevantModels', () => {
  afterEach(resetPuterGlobal);

  it('filters a flat array of {id} objects down to Kimi/Grok/GLM-relevant models', async () => {
    window.puter = {
      ai: {
        chat: vi.fn(),
        listModels: vi.fn().mockResolvedValue([
          { id: 'moonshotai/kimi-k2.6', context: 131072 },
          { id: 'openai/gpt-5.5' },
          { id: 'x-ai/grok-4' },
        ]),
      },
    };

    const models = await puterListRelevantModels();
    const ids = models.map((m) => m.id);
    expect(ids).toContain('moonshotai/kimi-k2.6');
    expect(ids).toContain('x-ai/grok-4');
    expect(ids).not.toContain('openai/gpt-5.5');
    expect(models.find((m) => m.id === 'moonshotai/kimi-k2.6')?.contextWindow).toBe(131072);
  });

  it('also handles a grouped-by-provider object shape', async () => {
    window.puter = {
      ai: {
        chat: vi.fn(),
        listModels: vi.fn().mockResolvedValue({
          moonshot: ['moonshotai/kimi-k2.5'],
          openai: ['gpt-5.5'],
        }),
      },
    };

    const models = await puterListRelevantModels();
    expect(models.map((m) => m.id)).toEqual(['moonshotai/kimi-k2.5']);
  });

  it('returns [] rather than throwing when listModels() rejects', async () => {
    window.puter = { ai: { chat: vi.fn(), listModels: vi.fn().mockRejectedValue(new Error('down')) } };
    expect(await puterListRelevantModels()).toEqual([]);
  });

  it('caps results at 25 entries', async () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ id: `moonshotai/kimi-variant-${i}` }));
    window.puter = { ai: { chat: vi.fn(), listModels: vi.fn().mockResolvedValue(many) } };
    const models = await puterListRelevantModels();
    expect(models.length).toBeLessThanOrEqual(25);
  });
});
