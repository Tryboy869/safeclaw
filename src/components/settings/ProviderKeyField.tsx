// ---------------------------------------------------------------------------
// SafeClaw — Generic provider API-key field (with live model fetching)
// ---------------------------------------------------------------------------
//
// One of these renders per cloud provider in the AI Provider card. Replaces
// the old pattern of one hand-written useState + JSX block per provider —
// see providers-meta.ts for why. "Fetch models" doubles as a lightweight
// connectivity check: a non-empty result means the key works; an empty one
// is shown as a neutral "couldn't verify" rather than a hard failure, since
// an empty list can also mean the provider's /models endpoint is shaped
// differently than expected, not necessarily a bad key.
// ---------------------------------------------------------------------------

import { useEffect, useState } from 'react';
import { Eye, EyeOff, Check, RefreshCw, CircleAlert } from 'lucide-react';
import { getConfig, setConfig } from '../../db.js';
import { CONFIG_KEYS, PROVIDER_API_KEY_CONFIG } from '../../config.js';
import { decryptValue } from '../../crypto.js';
import { getOrchestrator } from '../../stores/orchestrator-store.js';
import { puterListRelevantModels } from '../../puter-client.js';
import type { ProviderMeta, ModelOption } from './providers-meta.js';

/** Reads/writes the per-provider fetched-model cache stored under one shared
 *  CONFIG_KEYS.CUSTOM_MODELS key (JSON object keyed by provider id), so a
 *  "Fetch models" result survives a reload without adding one config key
 *  per provider. */
async function loadCachedModels(providerId: string): Promise<ModelOption[] | null> {
  const raw = await getConfig(CONFIG_KEYS.CUSTOM_MODELS);
  if (!raw) return null;
  try {
    const all = JSON.parse(raw) as Record<string, ModelOption[]>;
    return all[providerId] ?? null;
  } catch {
    return null;
  }
}

async function saveCachedModels(providerId: string, models: ModelOption[]): Promise<void> {
  const raw = await getConfig(CONFIG_KEYS.CUSTOM_MODELS);
  let all: Record<string, ModelOption[]> = {};
  if (raw) {
    try { all = JSON.parse(raw); } catch { /* start fresh on corrupt cache */ }
  }
  all[providerId] = models;
  await setConfig(CONFIG_KEYS.CUSTOM_MODELS, JSON.stringify(all));
}

export function ProviderKeyField({
  meta,
  onModelsFetched,
}: {
  meta: ProviderMeta;
  onModelsFetched?: (providerId: string, models: ModelOption[]) => void;
}) {
  const orch = getOrchestrator();
  const [key, setKey] = useState('');
  const [masked, setMasked] = useState(true);
  const [saved, setSaved] = useState(false);
  const [fetchState, setFetchState] = useState<'idle' | 'loading' | 'success' | 'empty' | 'error'>('idle');

  useEffect(() => {
    async function load() {
      const configKey = PROVIDER_API_KEY_CONFIG[meta.id];
      if (configKey) {
        const encrypted = await getConfig(configKey);
        if (encrypted) {
          try { setKey(await decryptValue(encrypted)); } catch { /* leave blank — see orchestrator.init() for the matching reset-on-decrypt-failure */ }
        }
      }
      const cached = await loadCachedModels(meta.id);
      if (cached && cached.length > 0) onModelsFetched?.(meta.id, cached);
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta.id]);

  async function handleSave() {
    await orch.setApiKey(meta.id, key.trim());
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  async function handleFetchModels() {
    setFetchState('loading');
    try {
      const models =
        meta.id === 'puter'
          ? await puterListRelevantModels()
          : (await meta.createProvider?.(key.trim())?.fetchAvailableModels?.()) ?? [];

      const options: ModelOption[] = models.map((m) => ({ value: m.id, label: m.name || m.id }));
      if (options.length > 0) {
        await saveCachedModels(meta.id, options);
        onModelsFetched?.(meta.id, options);
        setFetchState('success');
      } else {
        setFetchState('empty');
      }
    } catch {
      setFetchState('error');
    }
    setTimeout(() => setFetchState('idle'), 3000);
  }

  const canFetch = !!meta.createProvider && (!meta.needsApiKey || key.trim().length > 0);

  return (
    <fieldset className="fieldset">
      <legend className="fieldset-legend flex items-center gap-1.5">
        <meta.icon className="w-3.5 h-3.5" /> {meta.label} {meta.needsApiKey ? 'API Key' : ''}
      </legend>

      {meta.needsApiKey && (
        <div className="flex gap-2">
          <input
            type={masked ? 'password' : 'text'}
            className="input input-bordered input-sm w-full flex-1 font-mono"
            placeholder={meta.keyPlaceholder}
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
          <button className="btn btn-ghost btn-sm" onClick={() => setMasked(!masked)} aria-label={masked ? 'Show key' : 'Hide key'}>
            {masked ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          </button>
        </div>
      )}

      <div className="flex items-center gap-2 mt-1 flex-wrap">
        {meta.needsApiKey && (
          <button className="btn btn-primary btn-sm" onClick={handleSave} disabled={!key.trim()}>
            Save
          </button>
        )}
        {meta.createProvider && (
          <button
            className="btn btn-outline btn-sm gap-1.5"
            onClick={handleFetchModels}
            disabled={!canFetch || fetchState === 'loading'}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${fetchState === 'loading' ? 'animate-spin' : ''}`} />
            Fetch models
          </button>
        )}
        {saved && (
          <span className="text-success text-sm flex items-center gap-1"><Check className="w-4 h-4" /> Saved</span>
        )}
        {fetchState === 'success' && (
          <span className="text-success text-sm flex items-center gap-1"><Check className="w-4 h-4" /> Models updated</span>
        )}
        {fetchState === 'empty' && (
          <span className="text-warning text-sm flex items-center gap-1"><CircleAlert className="w-4 h-4" /> No models found — check the key</span>
        )}
        {fetchState === 'error' && (
          <span className="text-error text-sm flex items-center gap-1"><CircleAlert className="w-4 h-4" /> Couldn't reach {meta.label}</span>
        )}
      </div>

      {meta.note && <p className="fieldset-label opacity-60">{meta.note}</p>}
    </fieldset>
  );
}
