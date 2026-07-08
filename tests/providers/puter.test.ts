import { PuterProvider, PUTER_DEFAULT_MODEL } from '../../src/providers/puter';
import type { PuterBridge } from '../../src/providers/puter';

describe('PuterProvider', () => {
  it('has id "puter" and is not local', () => {
    const provider = new PuterProvider(vi.fn());
    expect(provider.id).toBe('puter');
    expect(provider.isLocal).toBe(false);
  });

  it('supports tool use', () => {
    expect(new PuterProvider(vi.fn()).supportsToolUse()).toBe(true);
  });

  it('is always available — no API key required', async () => {
    expect(await new PuterProvider(vi.fn()).isAvailable()).toBe(true);
  });

  it('delegates chat() to the bridge with the right shape, defaulting the model when none is given', async () => {
    const bridge: PuterBridge = vi.fn().mockResolvedValue({
      content: [{ type: 'text', text: 'hi from puter' }],
      stopReason: 'end_turn',
      model: PUTER_DEFAULT_MODEL,
    });

    const provider = new PuterProvider(bridge);
    const response = await provider.chat({
      model: '', // no model selected yet — should fall back to PUTER_DEFAULT_MODEL
      maxTokens: 500,
      system: 'be helpful',
      messages: [{ role: 'user', content: 'hi' }],
    });

    expect(bridge).toHaveBeenCalledWith(
      expect.objectContaining({ model: PUTER_DEFAULT_MODEL, maxTokens: 500, system: 'be helpful' }),
    );
    expect(response.content).toEqual([{ type: 'text', text: 'hi from puter' }]);
    expect(response.stopReason).toBe('end_turn');
  });

  it('uses the requested model over the default when one is provided', async () => {
    const bridge: PuterBridge = vi.fn().mockResolvedValue({
      content: [], stopReason: 'end_turn', model: 'x-ai/grok-4',
    });
    await new PuterProvider(bridge).chat({
      model: 'x-ai/grok-4', maxTokens: 100, system: '', messages: [],
    });
    expect(bridge).toHaveBeenCalledWith(expect.objectContaining({ model: 'x-ai/grok-4' }));
  });

  it('reports a fixed fallback context limit (Puter reports the real one via listModels)', () => {
    expect(new PuterProvider(vi.fn()).getContextLimit('anything')).toBe(128_000);
  });

  it('propagates a bridge rejection (e.g. sign-in cancelled) as a chat() rejection', async () => {
    const bridge: PuterBridge = vi.fn().mockRejectedValue(new Error('Puter sign-in was cancelled'));
    await expect(
      new PuterProvider(bridge).chat({ model: '', maxTokens: 100, system: '', messages: [] }),
    ).rejects.toThrow('Puter sign-in was cancelled');
  });
});
