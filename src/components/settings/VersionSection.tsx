// ---------------------------------------------------------------------------
// SafeClaw — Version section for settings
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useRef, useState } from 'react';
import { Info, CheckCircle, AlertTriangle, RefreshCw, Bug } from 'lucide-react';
import { APP_VERSION } from '../../config.js';
import { checkLatestVersion } from '../../version-checker.js';
import type { VersionStatus } from '../../version-checker.js';
import { isDebugConsoleEnabled, setDebugConsoleEnabled } from '../../debug/eruda-console.js';

const TAP_THRESHOLD = 5;
const TAP_WINDOW_MS = 1500;

export function VersionSection() {
  const [status, setStatus] = useState<VersionStatus | null>(null);
  const [checking, setChecking] = useState(true);
  const [debugEnabled, setDebugEnabled] = useState(false);
  const [debugToast, setDebugToast] = useState<string | null>(null);
  const tapCount = useRef(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    isDebugConsoleEnabled()
      .then(setDebugEnabled)
      .catch(() => setDebugEnabled(false)); // DB not ready yet (e.g. very early boot) — default to off
  }, []);

  const handleVersionTap = useCallback(() => {
    tapCount.current += 1;
    if (tapTimer.current) clearTimeout(tapTimer.current);

    if (tapCount.current >= TAP_THRESHOLD) {
      tapCount.current = 0;
      const next = !debugEnabled;
      setDebugEnabled(next);
      setDebugConsoleEnabled(next).catch(() => {
        // Storage unavailable — revert the visual toggle so it doesn't lie about state.
        setDebugEnabled(!next);
      });
      setDebugToast(next ? 'Debug console enabled — look for "Copy logs" in the corner' : 'Debug console disabled');
      setTimeout(() => setDebugToast(null), 3000);
      return;
    }

    tapTimer.current = setTimeout(() => {
      tapCount.current = 0;
    }, TAP_WINDOW_MS);
  }, [debugEnabled]);

  const runCheck = useCallback(async () => {
    setChecking(true);
    const result = await checkLatestVersion(APP_VERSION);
    setStatus(result);
    setChecking(false);
  }, []);

  useEffect(() => {
    runCheck();
  }, [runCheck]);

  function formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  return (
    <div className="card card-bordered bg-base-200">
      <div className="card-body p-4 sm:p-6 gap-3">
        <h3 className="card-title text-base gap-2"><Info className="w-4 h-4" /> Version</h3>

        <div className="flex items-center gap-2 text-sm">
          <span
            className="font-mono font-semibold select-none cursor-pointer"
            onClick={handleVersionTap}
            title="Tap 5x to toggle the debug console"
          >
            v{APP_VERSION}
          </span>
          {debugEnabled && (
            <span className="badge badge-neutral badge-xs gap-1">
              <Bug className="w-2.5 h-2.5" /> debug console on
            </span>
          )}
        </div>

        {debugToast && (
          <p className="text-xs opacity-70">{debugToast}</p>
        )}

        {checking && (
          <div className="flex items-center gap-2 text-sm opacity-60">
            <RefreshCw className="w-4 h-4 animate-spin" />
            <span>Checking for updates...</span>
          </div>
        )}

        {!checking && status?.isUpToDate === true && (
          <div className="flex items-center gap-2">
            <div className="badge badge-success badge-sm gap-1.5">
              <CheckCircle className="w-3 h-3" />
              You're on the latest version
            </div>
            {status.latestDate && (
              <span className="text-xs opacity-60">
                Released {formatDate(status.latestDate)}
              </span>
            )}
          </div>
        )}

        {!checking && status?.isUpToDate === false && (
          <div className="space-y-1">
            <div className="badge badge-warning badge-sm gap-1.5">
              <AlertTriangle className="w-3 h-3" />
              Update available — v{status.latest}
            </div>
            {status.latestDate && (
              <p className="text-xs opacity-60">
                Released {formatDate(status.latestDate)}
              </p>
            )}
            <p className="text-xs opacity-50">
              Reload the page or reinstall the PWA to get the latest version.
            </p>
          </div>
        )}

        {!checking && status?.error && (
          <p className="text-xs text-error opacity-70">
            Could not check for updates: {status.error}
          </p>
        )}

        {!checking && (
          <button
            className="btn btn-ghost btn-xs gap-1 w-fit"
            onClick={runCheck}
            aria-label="Check again"
          >
            <RefreshCw className="w-3 h-3" />
            Check again
          </button>
        )}
      </div>
    </div>
  );
}
