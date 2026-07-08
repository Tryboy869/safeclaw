import {
  installConsoleInterception,
  resetForTests,
  getLogBuffer,
  formatLogsAsText,
  copyLogsToClipboard,
  enableDebugConsole,
  isDebugConsoleEnabled,
  setDebugConsoleEnabled,
} from '../../src/debug/eruda-console';

const erudaInitMock = vi.fn();
vi.mock('eruda', () => ({
  default: { init: (...args: unknown[]) => erudaInitMock(...args) },
}));

describe('eruda-console: console interception', () => {
  let fakeConsole: Console;

  beforeEach(() => {
    resetForTests();
    fakeConsole = { log: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } as unknown as Console;
  });

  it('captures console.log/info/warn/error into the buffer', () => {
    installConsoleInterception(fakeConsole);
    fakeConsole.log('hello');
    fakeConsole.warn('careful');
    fakeConsole.error('oops');

    const buffer = getLogBuffer();
    expect(buffer).toHaveLength(3);
    expect(buffer[0]).toMatchObject({ level: 'log', text: 'hello' });
    expect(buffer[1]).toMatchObject({ level: 'warn', text: 'careful' });
    expect(buffer[2]).toMatchObject({ level: 'error', text: 'oops' });
  });

  it('still calls through to the original console method (does not swallow output)', () => {
    const originalLog = fakeConsole.log;
    installConsoleInterception(fakeConsole);
    fakeConsole.log('test');
    expect(originalLog).toHaveBeenCalledWith('test');
  });

  it('is idempotent — installing twice does not double-capture', () => {
    installConsoleInterception(fakeConsole);
    installConsoleInterception(fakeConsole); // second call should be a no-op
    fakeConsole.log('once');
    expect(getLogBuffer()).toHaveLength(1);
  });

  it('stringifies non-string arguments rather than showing [object Object]', () => {
    installConsoleInterception(fakeConsole);
    fakeConsole.log('data:', { a: 1 });
    expect(getLogBuffer()[0].text).toContain('"a":1');
  });

  it('caps the buffer at 500 entries, dropping the oldest first', () => {
    installConsoleInterception(fakeConsole);
    for (let i = 0; i < 510; i++) fakeConsole.log(`line ${i}`);
    const buffer = getLogBuffer();
    expect(buffer).toHaveLength(500);
    expect(buffer[0].text).toBe('line 10'); // first 10 dropped
    expect(buffer[buffer.length - 1].text).toBe('line 509');
  });

  it('formatLogsAsText reports "(no logs captured yet)" when the buffer is empty', () => {
    expect(formatLogsAsText()).toBe('(no logs captured yet)');
  });

  it('formatLogsAsText includes level and timestamp for each line', () => {
    installConsoleInterception(fakeConsole);
    fakeConsole.info('status ok');
    expect(formatLogsAsText()).toMatch(/\[.+] INFO: status ok/);
  });
});

describe('eruda-console: copyLogsToClipboard', () => {
  beforeEach(() => {
    resetForTests();
  });

  it('writes the formatted logs to the clipboard and returns true on success', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });

    installConsoleInterception({ log: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } as unknown as Console);
    const ok = await copyLogsToClipboard();

    expect(ok).toBe(true);
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('no logs captured yet'));
    vi.unstubAllGlobals();
  });

  it('returns false (not a throw) when the clipboard API rejects', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } });
    const ok = await copyLogsToClipboard();
    expect(ok).toBe(false);
    vi.unstubAllGlobals();
  });
});

import { openDatabase } from '../../src/db';

describe('eruda-console: enable/disable + persisted flag', () => {
  beforeAll(async () => {
    await openDatabase();
  });

  beforeEach(async () => {
    resetForTests();
    erudaInitMock.mockClear();
    // Clean slate for the persisted flag between tests.
    await setDebugConsoleEnabled(false);
  });

  it('defaults to disabled', async () => {
    expect(await isDebugConsoleEnabled()).toBe(false);
  });

  it('setDebugConsoleEnabled(true) persists the flag and initializes Eruda', async () => {
    await setDebugConsoleEnabled(true);
    expect(await isDebugConsoleEnabled()).toBe(true);
    expect(erudaInitMock).toHaveBeenCalledTimes(1);
  });

  it('mounts a "Copy logs" button in the DOM once enabled', async () => {
    await enableDebugConsole();
    expect(document.body.textContent).toContain('Copy logs');
  });

  it('does not re-initialize Eruda on a second enableDebugConsole call', async () => {
    await enableDebugConsole();
    await enableDebugConsole();
    expect(erudaInitMock).toHaveBeenCalledTimes(1);
  });

  it('setDebugConsoleEnabled(false) persists the flag off', async () => {
    await setDebugConsoleEnabled(true);
    await setDebugConsoleEnabled(false);
    expect(await isDebugConsoleEnabled()).toBe(false);
  });
});
