// ---------------------------------------------------------------------------
// SafeClaw — Hidden debug console (Eruda) + Copy Logs
// ---------------------------------------------------------------------------
//
// Off by default for every user. Tapping the version number 5x in Settings
// (see VersionSection.tsx) flips a persisted flag and lazy-loads Eruda —
// `import('eruda')` is a separate chunk, so it costs nothing for anyone who
// never taps it, and vite-plugin-pwa precaches the chunk like any other
// build output so it still works offline once loaded once.
//
// "Copy logs": Eruda has no built-in button for this (checked against the
// upstream liriliri/eruda repo). Rather than depend on Eruda's undocumented
// internal plugin-container API to bolt one on — which could silently do
// nothing at runtime if a guess about that internal shape is wrong — this
// keeps its own small ring buffer of console output (independent of Eruda)
// and renders one plain, independently-tested floating button that copies
// it to the clipboard. It sits next to Eruda's own entry icon rather than
// inside one of Eruda's tabs, but does the same job the person asked for.
// ---------------------------------------------------------------------------

import { CONFIG_KEYS } from '../config.js';
import { getConfig, setConfig } from '../db.js';

const MAX_LOG_ENTRIES = 500;
const BUTTON_ID = 'sc-copy-logs-btn';
const STATUS_ID = 'sc-copy-logs-status';

export interface LogEntry {
  level: 'log' | 'info' | 'warn' | 'error';
  time: string;
  text: string;
}

let logBuffer: LogEntry[] = [];
let interceptInstalled = false;
let erudaReady = false;

function safeStringify(v: unknown): string {
  if (typeof v === 'string') return v;
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

/** Wraps console.log/info/warn/error to also push into `logBuffer`, capped
 *  at MAX_LOG_ENTRIES (oldest dropped first). Idempotent — safe to call
 *  more than once. Exported for tests; not meant to be called by the UI. */
export function installConsoleInterception(consoleObj: Console = console): void {
  if (interceptInstalled) return;
  interceptInstalled = true;

  (['log', 'info', 'warn', 'error'] as const).forEach((level) => {
    const original = consoleObj[level].bind(consoleObj);
    consoleObj[level] = (...args: unknown[]) => {
      try {
        logBuffer.push({ level, time: new Date().toISOString(), text: args.map(safeStringify).join(' ') });
        if (logBuffer.length > MAX_LOG_ENTRIES) logBuffer.shift();
      } catch {
        // A logging bug must never break the app itself.
      }
      original(...args);
    };
  });
}

/** Exposed for tests. Resets interception state between test files. */
export function resetForTests(): void {
  logBuffer = [];
  interceptInstalled = false;
  erudaReady = false;
}

export function getLogBuffer(): readonly LogEntry[] {
  return logBuffer;
}

export function formatLogsAsText(): string {
  if (logBuffer.length === 0) return '(no logs captured yet)';
  return logBuffer.map((e) => `[${e.time}] ${e.level.toUpperCase()}: ${e.text}`).join('\n');
}

/** Copies the current log buffer to the clipboard. Returns whether it worked
 *  (the Clipboard API can be denied by permissions policy). */
export async function copyLogsToClipboard(): Promise<boolean> {
  const text = formatLogsAsText();
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function mountCopyLogsButton(): void {
  if (document.getElementById(BUTTON_ID)) return; // already mounted

  const wrapper = document.createElement('div');
  wrapper.style.position = 'fixed';
  wrapper.style.bottom = '64px';
  wrapper.style.right = '12px';
  wrapper.style.zIndex = '999999';
  wrapper.style.display = 'flex';
  wrapper.style.flexDirection = 'column';
  wrapper.style.alignItems = 'flex-end';
  wrapper.style.gap = '4px';
  wrapper.style.fontFamily = 'system-ui, sans-serif';

  const button = document.createElement('button');
  button.id = BUTTON_ID;
  button.type = 'button';
  button.textContent = 'Copy logs';
  button.setAttribute('aria-label', 'Copy debug console logs to clipboard');
  button.style.padding = '6px 12px';
  button.style.fontSize = '12px';
  button.style.borderRadius = '999px';
  button.style.border = 'none';
  button.style.background = '#4b5563';
  button.style.color = '#fff';
  button.style.boxShadow = '0 2px 6px rgba(0,0,0,0.3)';
  button.style.cursor = 'pointer';

  const status = document.createElement('span');
  status.id = STATUS_ID;
  status.style.fontSize = '11px';
  status.style.background = 'rgba(0,0,0,0.7)';
  status.style.color = '#fff';
  status.style.padding = '2px 8px';
  status.style.borderRadius = '6px';
  status.style.display = 'none';

  button.addEventListener('click', async () => {
    const ok = await copyLogsToClipboard();
    status.textContent = ok ? `Copied ${logBuffer.length} log lines` : 'Copy failed — check clipboard permission';
    status.style.display = 'inline-block';
    setTimeout(() => { status.style.display = 'none'; }, 2500);
  });

  wrapper.appendChild(status);
  wrapper.appendChild(button);
  document.body.appendChild(wrapper);
}

function unmountCopyLogsButton(): void {
  document.getElementById(BUTTON_ID)?.parentElement?.remove();
}

/**
 * Loads Eruda (lazy chunk) and mounts the Copy Logs button. Safe to call
 * repeatedly — only does real work the first time per page load.
 */
export async function enableDebugConsole(): Promise<void> {
  installConsoleInterception();
  if (!erudaReady) {
    const erudaModule = await import('eruda');
    erudaModule.default.init();
    erudaReady = true;
  }
  mountCopyLogsButton();
}

export function disableDebugConsole(): void {
  unmountCopyLogsButton();
  // Eruda itself has no documented `destroy()` that's safe to rely on across
  // versions, so this only hides SafeClaw's own button; a full page reload
  // is the clean way to remove Eruda's UI entirely (the flag being off means
  // it won't reinitialize on the next load).
}

export async function isDebugConsoleEnabled(): Promise<boolean> {
  return (await getConfig(CONFIG_KEYS.DEBUG_CONSOLE_ENABLED)) === 'true';
}

export async function setDebugConsoleEnabled(enabled: boolean): Promise<void> {
  await setConfig(CONFIG_KEYS.DEBUG_CONSOLE_ENABLED, enabled ? 'true' : 'false');
  if (enabled) {
    await enableDebugConsole();
  } else {
    disableDebugConsole();
  }
}

/** Call once at startup so a flag left on from a previous session doesn't
 *  require tapping the version number again. */
export async function initDebugConsoleIfEnabled(): Promise<void> {
  if (await isDebugConsoleEnabled()) {
    await enableDebugConsole();
  }
}
