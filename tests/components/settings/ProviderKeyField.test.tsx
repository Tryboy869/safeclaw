import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { ProviderKeyField } from '../../../src/components/settings/ProviderKeyField';
import type { ProviderMeta } from '../../../src/components/settings/providers-meta';

const mockSetApiKey = vi.fn().mockResolvedValue(undefined);
vi.mock('../../../src/stores/orchestrator-store', () => ({
  getOrchestrator: vi.fn(() => ({ setApiKey: mockSetApiKey })),
}));

const mockGetConfig = vi.fn().mockResolvedValue(null);
const mockSetConfig = vi.fn().mockResolvedValue(undefined);
vi.mock('../../../src/db', () => ({
  getConfig: (...args: unknown[]) => mockGetConfig(...args),
  setConfig: (...args: unknown[]) => mockSetConfig(...args),
}));

const mockDecryptValue = vi.fn().mockResolvedValue('decrypted-secret');
vi.mock('../../../src/crypto', () => ({
  decryptValue: (...args: unknown[]) => mockDecryptValue(...args),
}));

const mockPuterListRelevantModels = vi.fn().mockResolvedValue([]);
vi.mock('../../../src/puter-client', () => ({
  puterListRelevantModels: (...args: unknown[]) => mockPuterListRelevantModels(...args),
}));

function DummyIcon(props: { className?: string }) {
  return <svg data-testid="icon" className={props.className} />;
}

const groqMeta: ProviderMeta = {
  id: 'groq',
  label: 'Groq',
  icon: DummyIcon as unknown as ProviderMeta['icon'],
  isLocal: false,
  needsApiKey: true,
  keyPlaceholder: 'gsk_...',
  models: [{ value: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B' }],
  createProvider: (key: string) => ({
    id: 'groq',
    name: 'Groq',
    isLocal: false,
    supportsToolUse: () => true,
    isAvailable: async () => key.length > 0,
    getContextLimit: () => 32_000,
    chat: vi.fn(),
    fetchAvailableModels: vi.fn().mockResolvedValue([{ id: 'llama-3.3-70b-versatile', name: 'Llama 3.3 70B', providerId: 'groq', contextWindow: 131_072 }]),
  }),
};

const puterMeta: ProviderMeta = {
  id: 'puter',
  label: 'Puter (no key)',
  icon: DummyIcon as unknown as ProviderMeta['icon'],
  isLocal: false,
  needsApiKey: false,
  models: [],
  createProvider: () => ({
    id: 'puter',
    name: 'Puter (no key needed)',
    isLocal: false,
    supportsToolUse: () => true,
    isAvailable: async () => true,
    getContextLimit: () => 128_000,
    chat: vi.fn(),
  }),
};

describe('ProviderKeyField', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetConfig.mockResolvedValue(null);
    mockDecryptValue.mockResolvedValue('decrypted-secret');
    mockPuterListRelevantModels.mockResolvedValue([]);
  });

  it('renders a masked password input with the provider placeholder', async () => {
    await act(async () => { render(<ProviderKeyField meta={groqMeta} />); });
    const input = screen.getByPlaceholderText('gsk_...') as HTMLInputElement;
    expect(input.type).toBe('password');
  });

  it('loads and decrypts a previously-saved key on mount', async () => {
    mockGetConfig.mockResolvedValue('encrypted-blob');
    await act(async () => { render(<ProviderKeyField meta={groqMeta} />); });
    await waitFor(() => {
      expect(screen.getByPlaceholderText('gsk_...')).toHaveValue('decrypted-secret');
    });
  });

  it('toggles the key field between masked and visible', async () => {
    await act(async () => { render(<ProviderKeyField meta={groqMeta} />); });
    const input = screen.getByPlaceholderText('gsk_...') as HTMLInputElement;
    expect(input.type).toBe('password');
    fireEvent.click(screen.getByLabelText(/show key/i));
    expect(input.type).toBe('text');
  });

  it('Save calls orchestrator.setApiKey with the trimmed key and shows a confirmation', async () => {
    await act(async () => { render(<ProviderKeyField meta={groqMeta} />); });
    const input = screen.getByPlaceholderText('gsk_...');
    fireEvent.change(input, { target: { value: '  my-key  ' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => expect(mockSetApiKey).toHaveBeenCalledWith('groq', 'my-key'));
    expect(await screen.findByText(/saved/i)).toBeInTheDocument();
  });

  it('Save is disabled when the key field is empty', async () => {
    await act(async () => { render(<ProviderKeyField meta={groqMeta} />); });
    expect(screen.getByRole('button', { name: /^save$/i })).toBeDisabled();
  });

  it('Fetch models is disabled until a key is entered for key-based providers', async () => {
    await act(async () => { render(<ProviderKeyField meta={groqMeta} />); });
    expect(screen.getByRole('button', { name: /fetch models/i })).toBeDisabled();
  });

  it('Fetch models succeeds, caches the result, and calls onModelsFetched', async () => {
    const onModelsFetched = vi.fn();
    await act(async () => { render(<ProviderKeyField meta={groqMeta} onModelsFetched={onModelsFetched} />); });

    fireEvent.change(screen.getByPlaceholderText('gsk_...'), { target: { value: 'my-key' } });
    fireEvent.click(screen.getByRole('button', { name: /fetch models/i }));

    await waitFor(() => expect(screen.getByText(/models updated/i)).toBeInTheDocument());
    expect(onModelsFetched).toHaveBeenCalledWith('groq', [{ value: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B' }]);
    expect(mockSetConfig).toHaveBeenCalled(); // caches the fetched list
  });

  it('shows an "empty" state when the provider returns no models', async () => {
    const emptyMeta: ProviderMeta = {
      ...groqMeta,
      createProvider: (key) => ({ ...groqMeta.createProvider!(key), fetchAvailableModels: vi.fn().mockResolvedValue([]) }),
    };
    await act(async () => { render(<ProviderKeyField meta={emptyMeta} />); });
    fireEvent.change(screen.getByPlaceholderText('gsk_...'), { target: { value: 'my-key' } });
    fireEvent.click(screen.getByRole('button', { name: /fetch models/i }));
    await waitFor(() => expect(screen.getByText(/no models found/i)).toBeInTheDocument());
  });

  it('shows an error state when fetching models throws', async () => {
    const errorMeta: ProviderMeta = {
      ...groqMeta,
      createProvider: (key) => ({ ...groqMeta.createProvider!(key), fetchAvailableModels: vi.fn().mockRejectedValue(new Error('down')) }),
    };
    await act(async () => { render(<ProviderKeyField meta={errorMeta} />); });
    fireEvent.change(screen.getByPlaceholderText('gsk_...'), { target: { value: 'my-key' } });
    fireEvent.click(screen.getByRole('button', { name: /fetch models/i }));
    await waitFor(() => expect(screen.getByText(/couldn't reach/i)).toBeInTheDocument());
  });

  it('does not render a key input for keyless providers (e.g. Puter)', async () => {
    await act(async () => { render(<ProviderKeyField meta={puterMeta} />); });
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^save$/i })).not.toBeInTheDocument();
  });

  it('routes Fetch models through puterListRelevantModels for the Puter provider', async () => {
    mockPuterListRelevantModels.mockResolvedValue([
      { id: 'moonshotai/kimi-k2.6', name: 'Kimi K2.6', providerId: 'puter', contextWindow: 128_000 },
    ]);
    await act(async () => { render(<ProviderKeyField meta={puterMeta} />); });
    fireEvent.click(screen.getByRole('button', { name: /fetch models/i }));
    await waitFor(() => expect(mockPuterListRelevantModels).toHaveBeenCalled());
  });

  it('renders the note text when provided', async () => {
    await act(async () => { render(<ProviderKeyField meta={{ ...groqMeta, note: 'a helpful note' }} />); });
    expect(screen.getByText('a helpful note')).toBeInTheDocument();
  });

  it('preloads a cached model list on mount without needing to fetch', async () => {
    mockGetConfig.mockImplementation(async (key: string) =>
      key.includes('custom_models') ? JSON.stringify({ groq: [{ value: 'cached-model', label: 'Cached Model' }] }) : null,
    );
    const onModelsFetched = vi.fn();
    await act(async () => { render(<ProviderKeyField meta={groqMeta} onModelsFetched={onModelsFetched} />); });
    await waitFor(() => expect(onModelsFetched).toHaveBeenCalledWith('groq', [{ value: 'cached-model', label: 'Cached Model' }]));
  });
});
