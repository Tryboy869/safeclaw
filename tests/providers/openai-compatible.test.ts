import { OpenAICompatibleProvider, toOpenAIMessages, toOpenAITools } from '../../src/providers/openai-compatible';
import { mockFetchResponse } from '../helpers';

describe('toOpenAIMessages', () => {
  it('puts the system prompt first', () => {
    const out = toOpenAIMessages('be helpful', [{ role: 'user', content: 'hi' }]);
    expect(out[0]).toEqual({ role: 'system', content: 'be helpful' });
  });

  it('passes through plain string messages', () => {
    const out = toOpenAIMessages('sys', [
      { role: 'user', content: 'hello' },
      { role: 'assistant', content: 'hi there' },
    ]);
    expect(out[1]).toEqual({ role: 'user', content: 'hello' });
    expect(out[2]).toEqual({ role: 'assistant', content: 'hi there' });
  });

  it('converts an assistant tool_use block into tool_calls', () => {
    const out = toOpenAIMessages('sys', [
      {
        role: 'assistant',
        content: [
          { type: 'text', text: 'Let me check' },
          { type: 'tool_use', id: 't1', name: 'bash', input: { command: 'ls' } },
        ],
      },
    ]);
    expect(out[1]).toEqual({
      role: 'assistant',
      content: 'Let me check',
      tool_calls: [{ id: 't1', type: 'function', function: { name: 'bash', arguments: '{"command":"ls"}' } }],
    });
  });

  it('converts a user tool_result block into a role:"tool" message', () => {
    const out = toOpenAIMessages('sys', [
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'file.txt' }] },
    ]);
    expect(out[1]).toEqual({ role: 'tool', tool_call_id: 't1', content: 'file.txt' });
  });

  it('expands a single user turn with two tool_results into two tool messages, preserving order', () => {
    const out = toOpenAIMessages('sys', [
      {
        role: 'user',
        content: [
          { type: 'tool_result', tool_use_id: 't1', content: 'result A' },
          { type: 'tool_result', tool_use_id: 't2', content: 'result B' },
        ],
      },
    ]);
    expect(out).toHaveLength(3); // system + 2 tool messages
    expect(out[1]).toEqual({ role: 'tool', tool_call_id: 't1', content: 'result A' });
    expect(out[2]).toEqual({ role: 'tool', tool_call_id: 't2', content: 'result B' });
  });

  it('keeps a text block alongside tool_results in the same user turn', () => {
    const out = toOpenAIMessages('sys', [
      {
        role: 'user',
        content: [
          { type: 'tool_result', tool_use_id: 't1', content: 'result' },
          { type: 'text', text: 'and also, what about this?' },
        ],
      },
    ]);
    expect(out[1]).toEqual({ role: 'tool', tool_call_id: 't1', content: 'result' });
    expect(out[2]).toEqual({ role: 'user', content: 'and also, what about this?' });
  });

  it('assistant turn with only tool_use has null content', () => {
    const out = toOpenAIMessages('sys', [
      { role: 'assistant', content: [{ type: 'tool_use', id: 't1', name: 'bash', input: {} }] },
    ]);
    expect(out[1].content).toBeNull();
    expect(out[1].tool_calls).toHaveLength(1);
  });
});

describe('toOpenAITools', () => {
  it('returns undefined when there are no tools', () => {
    expect(toOpenAITools(undefined)).toBeUndefined();
    expect(toOpenAITools([])).toBeUndefined();
  });

  it('maps SafeClaw tool definitions (input_schema) to OpenAI function format', () => {
    const out = toOpenAITools([
      { name: 'bash', description: 'run a command', input_schema: { type: 'object', properties: { command: {} } } },
    ]);
    expect(out).toEqual([
      {
        type: 'function',
        function: { name: 'bash', description: 'run a command', parameters: { type: 'object', properties: { command: {} } } },
      },
    ]);
  });
});

describe('OpenAICompatibleProvider', () => {
  const makeProvider = (apiKey = 'test-key') =>
    new OpenAICompatibleProvider('groq', 'Groq', apiKey, {
      baseUrl: 'https://api.example.com/v1',
      contextLimits: { 'model-a': 100_000 },
      defaultContextLimit: 32_000,
    });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('exposes the id and name passed to the constructor', () => {
    const provider = makeProvider();
    expect(provider.id).toBe('groq');
    expect(provider.name).toBe('Groq');
    expect(provider.isLocal).toBe(false);
  });

  it('supports tool use', () => {
    expect(makeProvider().supportsToolUse()).toBe(true);
  });

  it('is available only when a non-empty key is set', async () => {
    expect(await makeProvider('key').isAvailable()).toBe(true);
    expect(await makeProvider('').isAvailable()).toBe(false);
    expect(await makeProvider('   ').isAvailable()).toBe(false);
  });

  it('returns the configured context limit for known models and the default otherwise', () => {
    const provider = makeProvider();
    expect(provider.getContextLimit('model-a')).toBe(100_000);
    expect(provider.getContextLimit('unknown-model')).toBe(32_000);
  });

  describe('chat', () => {
    it('posts to {baseUrl}/chat/completions with a Bearer token', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        mockFetchResponse({ choices: [{ message: { content: 'hi' }, finish_reason: 'stop' }], model: 'model-a' }),
      );
      vi.stubGlobal('fetch', fetchMock);

      await makeProvider('secret-key').chat({
        model: 'model-a',
        maxTokens: 512,
        system: 'sys',
        messages: [{ role: 'user', content: 'hello' }],
      });

      const [url, opts] = fetchMock.mock.calls[0];
      expect(url).toBe('https://api.example.com/v1/chat/completions');
      expect(opts.headers.Authorization).toBe('Bearer secret-key');
    });

    it('parses a plain text response', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        mockFetchResponse({ choices: [{ message: { content: 'Hello!' }, finish_reason: 'stop' }], model: 'model-a' }),
      );
      vi.stubGlobal('fetch', fetchMock);

      const response = await makeProvider().chat({
        model: 'model-a',
        maxTokens: 512,
        system: 'sys',
        messages: [{ role: 'user', content: 'hi' }],
      });

      expect(response.content).toEqual([{ type: 'text', text: 'Hello!' }]);
      expect(response.stopReason).toBe('end_turn');
      expect(response.model).toBe('model-a');
    });

    it('parses a tool_calls response as tool_use blocks with stopReason tool_use', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        mockFetchResponse({
          choices: [{
            message: {
              content: null,
              tool_calls: [{ id: 'call_1', function: { name: 'bash', arguments: '{"command":"ls"}' } }],
            },
            finish_reason: 'tool_calls',
          }],
          model: 'model-a',
        }),
      );
      vi.stubGlobal('fetch', fetchMock);

      const response = await makeProvider().chat({
        model: 'model-a',
        maxTokens: 512,
        system: 'sys',
        messages: [{ role: 'user', content: 'list files' }],
        tools: [{ name: 'bash', description: 'run', input_schema: { type: 'object', properties: {} } }],
      });

      expect(response.stopReason).toBe('tool_use');
      expect(response.content).toEqual([{ type: 'tool_use', id: 'call_1', name: 'bash', input: { command: 'ls' } }]);
    });

    it('falls back to an empty input object when tool_call arguments are malformed JSON', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        mockFetchResponse({
          choices: [{
            message: { tool_calls: [{ id: 'call_1', function: { name: 'bash', arguments: '{not json' } }] },
            finish_reason: 'tool_calls',
          }],
          model: 'model-a',
        }),
      );
      vi.stubGlobal('fetch', fetchMock);

      const response = await makeProvider().chat({
        model: 'model-a', maxTokens: 512, system: 'sys', messages: [{ role: 'user', content: 'hi' }],
      });

      expect(response.content[0]).toMatchObject({ type: 'tool_use', input: {} });
    });

    it('parses usage into inputTokens/outputTokens', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        mockFetchResponse({
          choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 42, completion_tokens: 7 },
          model: 'model-a',
        }),
      );
      vi.stubGlobal('fetch', fetchMock);

      const response = await makeProvider().chat({
        model: 'model-a', maxTokens: 512, system: 'sys', messages: [{ role: 'user', content: 'hi' }],
      });

      expect(response.usage).toEqual({ inputTokens: 42, outputTokens: 7 });
    });

    it('leaves usage undefined when absent from the response', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        mockFetchResponse({ choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }], model: 'model-a' }),
      );
      vi.stubGlobal('fetch', fetchMock);

      const response = await makeProvider().chat({
        model: 'model-a', maxTokens: 512, system: 'sys', messages: [{ role: 'user', content: 'hi' }],
      });
      expect(response.usage).toBeUndefined();
    });

    it('throws with the status code attached on a non-ok response', async () => {
      const fetchMock = vi.fn().mockResolvedValue(mockFetchResponse('bad key', 401));
      vi.stubGlobal('fetch', fetchMock);

      await expect(
        makeProvider().chat({ model: 'model-a', maxTokens: 512, system: 'sys', messages: [{ role: 'user', content: 'hi' }] }),
      ).rejects.toThrow('401');
    });

    it('defaults prompt_tokens/completion_tokens to 0 when usage is present but incomplete', async () => {
      const fetchMock = vi.fn().mockResolvedValue(mockFetchResponse({
        choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }], usage: {}, model: 'model-a',
      }));
      vi.stubGlobal('fetch', fetchMock);
      const response = await makeProvider().chat({
        model: 'model-a', maxTokens: 512, system: 'sys', messages: [{ role: 'user', content: 'hi' }],
      });
      expect(response.usage).toEqual({ inputTokens: 0, outputTokens: 0 });
    });

    it('falls back to the requested model name when the response omits `model`', async () => {
      const fetchMock = vi.fn().mockResolvedValue(mockFetchResponse({
        choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }],
      }));
      vi.stubGlobal('fetch', fetchMock);
      const response = await makeProvider().chat({
        model: 'requested-model', maxTokens: 512, system: 'sys', messages: [{ role: 'user', content: 'hi' }],
      });
      expect(response.model).toBe('requested-model');
    });

    it('omits tool_choice/tools from the request body when no tools are given', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        mockFetchResponse({ choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }], model: 'model-a' }),
      );
      vi.stubGlobal('fetch', fetchMock);

      await makeProvider().chat({ model: 'model-a', maxTokens: 512, system: 'sys', messages: [{ role: 'user', content: 'hi' }] });

      const [, opts] = fetchMock.mock.calls[0];
      const body = JSON.parse(opts.body);
      expect(body.tools).toBeUndefined();
      expect(body.tool_choice).toBeUndefined();
    });

    it('merges extraHeaders into the request (e.g. OpenRouter-style headers)', async () => {
      const provider = new OpenAICompatibleProvider('openrouter', 'OpenRouter', 'key', {
        baseUrl: 'https://api.example.com/v1',
        extraHeaders: { 'X-Title': 'SafeClaw' },
      });
      const fetchMock = vi.fn().mockResolvedValue(
        mockFetchResponse({ choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }], model: 'model-a' }),
      );
      vi.stubGlobal('fetch', fetchMock);

      await provider.chat({ model: 'model-a', maxTokens: 512, system: 'sys', messages: [{ role: 'user', content: 'hi' }] });

      const [, opts] = fetchMock.mock.calls[0];
      expect(opts.headers['X-Title']).toBe('SafeClaw');
    });
  });

  describe('fetchAvailableModels', () => {
    it('returns [] immediately when no API key is set, without calling fetch', async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      const models = await makeProvider('').fetchAvailableModels!();
      expect(models).toEqual([]);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('returns [] when supportsModelListing is false, without calling fetch', async () => {
      const provider = new OpenAICompatibleProvider('kimi', 'Kimi', 'key', {
        baseUrl: 'https://api.example.com/v1',
        supportsModelListing: false,
      });
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      expect(await provider.fetchAvailableModels!()).toEqual([]);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('parses an OpenAI-shaped {data: [...]} model list', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        mockFetchResponse({ data: [{ id: 'model-a', context_length: 131072 }, { id: 'model-b' }] }),
      );
      vi.stubGlobal('fetch', fetchMock);

      const models = await makeProvider().fetchAvailableModels!();
      expect(models).toEqual([
        { id: 'model-a', name: 'model-a', providerId: 'groq', contextWindow: 131072 },
        { id: 'model-b', name: 'model-b', providerId: 'groq', contextWindow: 32_000 },
      ]);
    });

    it('also accepts a {models: [...]} shaped response', async () => {
      const fetchMock = vi.fn().mockResolvedValue(mockFetchResponse({ models: [{ id: 'alt-model' }] }));
      vi.stubGlobal('fetch', fetchMock);
      const models = await makeProvider().fetchAvailableModels!();
      expect(models).toEqual([{ id: 'alt-model', name: 'alt-model', providerId: 'groq', contextWindow: 32_000 }]);
    });

    it('returns [] when the response has neither `data` nor `models`', async () => {
      const fetchMock = vi.fn().mockResolvedValue(mockFetchResponse({ unexpected: 'shape' }));
      vi.stubGlobal('fetch', fetchMock);
      expect(await makeProvider().fetchAvailableModels!()).toEqual([]);
    });

    it('falls back to `name` when `id` is missing, and accepts `context_window` as an alias for `context_length`', async () => {
      const fetchMock = vi.fn().mockResolvedValue(mockFetchResponse({ data: [{ name: 'named-model', context_window: 64_000 }] }));
      vi.stubGlobal('fetch', fetchMock);
      const models = await makeProvider().fetchAvailableModels!();
      expect(models).toEqual([{ id: 'named-model', name: 'named-model', providerId: 'groq', contextWindow: 64_000 }]);
    });

    it('returns [] (not a throw) on a non-ok response', async () => {
      const fetchMock = vi.fn().mockResolvedValue(mockFetchResponse('nope', 500));
      vi.stubGlobal('fetch', fetchMock);
      expect(await makeProvider().fetchAvailableModels!()).toEqual([]);
    });

    it('returns [] (not a throw) when fetch itself rejects, e.g. a CORS failure', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
      expect(await makeProvider().fetchAvailableModels!()).toEqual([]);
    });
  });
});
