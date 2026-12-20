import React, { useState } from 'react';
import { Clock, Crown, Megaphone, Send, X } from 'lucide-react';
import type { OwnerBroadcastMessage } from '../types/sg1AndExams';

interface OwnerBroadcastComposerProps {
  rpToken: string;
  activeBroadcast: OwnerBroadcastMessage | null;
  nowMs: number;
  onBroadcastSent: (broadcast: OwnerBroadcastMessage) => void;
  onBroadcastCleared: () => void;
}

export const OwnerBroadcastComposer: React.FC<OwnerBroadcastComposerProps> = ({
  rpToken,
  activeBroadcast,
  nowMs,
  onBroadcastSent,
  onBroadcastCleared,
}) => {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentNotice, setSentNotice] = useState<string | null>(null);

  const remainingSec = activeBroadcast
    ? Math.max(0, Math.ceil((Date.parse(activeBroadcast.expiresAt) - nowMs) / 1000))
    : 0;
  const isLive = Boolean(activeBroadcast && remainingSec > 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const message = draft.trim();
    if (!message || sending) return;
    setSending(true);
    setError(null);
    setSentNotice(null);
    try {
      const res = await fetch('/api/owner-broadcast', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({ message }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        broadcast?: OwnerBroadcastMessage;
        error?: string;
      };
      if (!res.ok || !data.broadcast) {
        setError(data.error || 'Nachricht konnte nicht gesendet werden.');
        return;
      }
      setDraft('');
      onBroadcastSent(data.broadcast);
      setSentNotice('Nachricht an alle Mitarbeiter gesendet (verschwindet nach 60 Sekunden).');
      window.setTimeout(() => {
        setSentNotice((prev) =>
          prev === 'Nachricht an alle Mitarbeiter gesendet (verschwindet nach 60 Sekunden).'
            ? null
            : prev
        );
      }, 4000);
    } catch {
      setError('Netzwerkfehler beim Senden der Rundnachricht.');
    } finally {
      setSending(false);
    }
  };

  const handleClearEarly = async () => {
    if (clearing) return;
    setClearing(true);
    setError(null);
    try {
      const res = await fetch('/api/owner-broadcast', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      if (res.ok) {
        onBroadcastCleared();
      }
    } finally {
      setClearing(false);
    }
  };

  return (
    <section className="no-print rounded-xl border border-amber-400/70 dark:border-amber-700/70 bg-gradient-to-r from-amber-50 via-white to-red-50/60 dark:from-amber-950/35 dark:via-slate-900 dark:to-red-950/25 px-4 py-3 shadow-sm">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex flex-col sm:flex-row sm:items-center gap-2.5"
      >
        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-amber-500/20 dark:bg-amber-500/20 border border-amber-500/40 text-amber-700 dark:text-amber-300">
            <Crown className="w-4 h-4" />
          </span>
          <div className="leading-tight">
            <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <span>Inhaber-Mitteilung an alle Mitarbeiter</span>
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-400">
              Erscheint sofort live &amp; verschwindet nach 1 Minute
            </div>
          </div>
        </div>

        <div className="flex-1 flex items-center gap-2 min-w-0">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={400}
            placeholder="Text an alle Mitarbeiter eingeben..."
            aria-label="Mitteilung an alle Mitarbeiter"
            className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-700 hover:bg-red-600 disabled:opacity-50 text-xs sm:text-sm font-semibold text-white transition-colors shadow-sm whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{sending ? 'Sendet...' : 'Senden'}</span>
          </button>
        </div>
      </form>

      {(isLive || error || sentNotice) && (
        <div className="mt-2 pt-2 border-t border-amber-300/50 dark:border-amber-800/50 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          {error ? (
            <span className="text-red-700 dark:text-red-300 font-medium">{error}</span>
          ) : isLive ? (
            <div className="flex flex-wrap items-center gap-2 text-amber-900 dark:text-amber-200 min-w-0">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span className="font-semibold shrink-0">Aktiv ({remainingSec}s):</span>
              <span className="truncate max-w-md text-slate-700 dark:text-slate-300">
                „{activeBroadcast?.message}“
              </span>
            </div>
          ) : (
            <span className="text-emerald-700 dark:text-emerald-300 font-medium">{sentNotice}</span>
          )}

          {isLive && (
            <button
              type="button"
              disabled={clearing}
              onClick={() => void handleClearEarly()}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-amber-400/70 dark:border-amber-700 bg-white/80 dark:bg-slate-900 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950/60 font-medium shrink-0"
            >
              <X className="w-3 h-3" />
              <span>{clearing ? 'Beendet...' : 'Vorzeitig ausblenden'}</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
};

interface OwnerBroadcastOverlayProps {
  broadcast: OwnerBroadcastMessage | null;
  nowMs: number;
  onDismissLocal: (id: string) => void;
}

export const OwnerBroadcastOverlay: React.FC<OwnerBroadcastOverlayProps> = ({
  broadcast,
  nowMs,
  onDismissLocal,
}) => {
  if (!broadcast) return null;

  const expiresMs = Date.parse(broadcast.expiresAt);
  const remainingMs = Math.max(0, expiresMs - nowMs);
  if (remainingMs <= 0) return null;

  const totalMs = broadcast.durationMs > 0 ? broadcast.durationMs : 60_000;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const progressPct = Math.max(0, Math.min(100, (remainingMs / totalMs) * 100));

  return (
    <div
      role="status"
      aria-live="assertive"
      className="no-print fixed top-4 left-1/2 -translate-x-1/2 z-[75] w-[min(94vw,680px)] pointer-events-auto"
    >
      <div className="rounded-xl border-2 border-amber-500 dark:border-amber-400 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="bg-gradient-to-r from-red-800 via-red-700 to-amber-600 px-4 py-2.5 flex items-center justify-between gap-3 text-white">
          <div className="flex items-center gap-2 min-w-0">
            <Megaphone className="w-4 h-4 shrink-0" />
            <span className="text-xs font-bold tracking-wide uppercase truncate">
              Mitteilung der Leitung (Inhaber)
            </span>
            <span className="hidden sm:inline text-[11px] text-amber-100 truncate">
              · {broadcast.authorRank ? `${broadcast.authorRank} ` : ''}
              {broadcast.authorName}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/25 font-mono text-[11px] font-bold tabular-nums">
              <Clock className="w-3 h-3" />
              <span>{remainingSec}s</span>
            </span>
            <button
              type="button"
              onClick={() => onDismissLocal(broadcast.id)}
              title="Schließen"
              aria-label="Mitteilung schließen"
              className="p-1 rounded-md text-white/85 hover:text-white hover:bg-white/15 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-5 py-4 text-sm sm:text-base font-semibold text-slate-900 dark:text-white whitespace-pre-wrap break-words leading-relaxed">
          {broadcast.message}
        </div>

        <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-800">
          <div
            style={{ width: `${progressPct}%` }}
            className="h-full bg-gradient-to-r from-amber-500 to-red-600 transition-[width] duration-500 ease-linear"
          />
        </div>
      </div>
    </div>
  );
};
