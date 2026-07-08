// ---------------------------------------------------------------------------
// SafeClaw — Configuration constants
// ---------------------------------------------------------------------------

/** Application version (injected at build time from package.json) */
export const APP_VERSION: string = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.0.0';

/** Default assistant name (used in trigger pattern) */
export const ASSISTANT_NAME = 'Andy';

/** Trigger pattern — messages must match this to invoke the agent */
export function buildTriggerPattern(name: string): RegExp {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|\\s)@${escaped}\\b`, 'i');
}

export const TRIGGER_PATTERN = buildTriggerPattern(ASSISTANT_NAME);

/** How many recent messages to include in agent context */
export const CONTEXT_WINDOW_SIZE = 50;

/** Max tokens for Claude API response */
export const DEFAULT_MAX_TOKENS = 8096;

/** Default model */
export const DEFAULT_MODEL = 'claude-sonnet-4-6';

/** Anthropic API endpoint */
export const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';

/** Anthropic API version header */
export const ANTHROPIC_API_VERSION = '2023-06-01';

/**
 * OpenAI-compatible cloud providers (added in 2.1.0).
 * Each entry is the base URL up to and including `/chat/completions`, plus
 * the sibling `/models` endpoint used by `fetchAvailableModels()`.
 * Sources verified July 2026 — see CHANGELOG.md for what changed vs. the
 * original integration proposal (retired model IDs, a non-existent Kimi
 * gateway, region-specific GLM endpoints, etc.).
 */
export const GROQ_API_BASE = 'https://api.groq.com/openai/v1';
export const OPENROUTER_API_BASE = 'https://openrouter.ai/api/v1';
export const XAI_API_BASE = 'https://api.x.ai/v1';
/** Overseas/international endpoint. Use open.bigmodel.cn/api/paas/v4 for mainland China. */
export const GLM_API_BASE = 'https://api.z.ai/api/paas/v4';
/** Official Moonshot endpoint. There is no Youdao gateway for Kimi — verified July 2026. */
export const KIMI_API_BASE = 'https://api.moonshot.ai/v1';

/** Puter.js — keyless, 400+ models, runs on the main thread only (see puter-client.ts) */
export const PUTER_SCRIPT_URL = 'https://js.puter.com/v2/';

/** Telegram Bot API base URL */
export const TELEGRAM_API_BASE = 'https://api.telegram.org/bot';

/** Telegram message length limit */
export const TELEGRAM_MAX_LENGTH = 4096;

/** Telegram long-poll timeout in seconds */
export const TELEGRAM_POLL_TIMEOUT = 30;

/** Task scheduler check interval (ms) */
export const SCHEDULER_INTERVAL = 60_000;

/** Message processing loop interval (ms) */
export const PROCESS_LOOP_INTERVAL = 100;

/** Fetch tool response truncation limit */
export const FETCH_MAX_RESPONSE = 20_000;

/**
 * Public CORS proxy services used as fallback when direct browser fetch
 * fails due to CORS restrictions.  Tried in order; first success wins.
 * Each entry is a template: the target URL is appended at the placeholder.
 */
export const CORS_PROXIES: readonly string[] = [
  'https://api.allorigins.win/raw?url=',
  'https://corsproxy.org/?url=',
];

/** Timeout (ms) for each individual fetch attempt (direct + each proxy) */
export const FETCH_TIMEOUT = 15_000;

/** IndexedDB database name */
export const DB_NAME = 'safeclaw';

/** Legacy IndexedDB database name (for migration) */
export const LEGACY_DB_NAME = 'openbrowserclaw';

/** IndexedDB version */
export const DB_VERSION = 1;

/** OPFS root directory name */
export const OPFS_ROOT = 'safeclaw';

/** Legacy OPFS root (for migration) */
export const LEGACY_OPFS_ROOT = 'openbrowserclaw';

/** Default group for browser chat */
export const DEFAULT_GROUP_ID = 'br:main';

/** Default provider */
export const DEFAULT_PROVIDER = 'anthropic';

/** Hosted app URL (PWA) */
export const APP_URL = 'https://app-safeclaw.umeton.com';

/** Landing page / website URL */
export const WEBSITE_URL = 'https://safeclaw.umeton.com';

/** Config keys */
export const CONFIG_KEYS = {
  ANTHROPIC_API_KEY: 'anthropic_api_key',
  GEMINI_API_KEY: 'gemini_api_key',
  GROQ_API_KEY: 'groq_api_key',
  OPENROUTER_API_KEY: 'openrouter_api_key',
  GROK_API_KEY: 'grok_api_key',
  GLM_API_KEY: 'glm_api_key',
  KIMI_API_KEY: 'kimi_api_key',
  PROVIDER: 'provider',
  WEBLLM_MODEL: 'webllm_model',
  LOCAL_PREFERENCE: 'local_preference',
  TELEGRAM_BOT_TOKEN: 'telegram_bot_token',
  TELEGRAM_CHAT_IDS: 'telegram_chat_ids',
  TRIGGER_PATTERN: 'trigger_pattern',
  MODEL: 'model',
  MAX_TOKENS: 'max_tokens',
  PASSPHRASE_SALT: 'passphrase_salt',
  PASSPHRASE_VERIFY: 'passphrase_verify',
  ASSISTANT_NAME: 'assistant_name',
  USER_PROFILE: 'user_profile',
  /** Per-provider model chosen via "Fetch models" (falls back to static list when absent) */
  CUSTOM_MODELS: 'custom_models',
  /** Hidden debug console (Eruda), toggled by tapping the version number 5x — off by default */
  DEBUG_CONSOLE_ENABLED: 'debug_console_enabled',
} as const;

/**
 * Maps each API-key-based provider id to its CONFIG_KEYS entry — the single
 * source of truth `orchestrator.ts` (load / save / isConfigured) and the
 * Settings UI both read from. Added in 2.1.0 so a future provider means
 * adding one line here instead of extending a hardcoded if/else in three
 * places. Providers with no entry (webllm, chrome-ai, puter) need no key.
 */
export const PROVIDER_API_KEY_CONFIG: Record<string, string> = {
  anthropic: CONFIG_KEYS.ANTHROPIC_API_KEY,
  gemini: CONFIG_KEYS.GEMINI_API_KEY,
  groq: CONFIG_KEYS.GROQ_API_KEY,
  openrouter: CONFIG_KEYS.OPENROUTER_API_KEY,
  grok: CONFIG_KEYS.GROK_API_KEY,
  glm: CONFIG_KEYS.GLM_API_KEY,
  kimi: CONFIG_KEYS.KIMI_API_KEY,
};
