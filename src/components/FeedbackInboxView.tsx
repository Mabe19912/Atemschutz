import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Download,
  Eye,
  EyeOff,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  Unlock,
} from 'lucide-react';
import type { FeedbackEntry } from './FloatingFeedbackWidget';

interface FeedbackInboxViewProps {
  rpToken: string | null;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Unzufrieden',
  2: 'Ausbaufähig',
  3: 'In Ordnung',
  4: 'Gut',
  5: 'Sehr gut',
};

function sanitizeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  const trimmedStart = str.replace(/^\s+/, '');
  const safe = /^[=+\-@\t\r]/.test(trimmedStart) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export const FeedbackInboxView: React.FC<FeedbackInboxViewProps> = ({ rpToken }) => {
  // Zugangsdaten-Gate (ausschließlich Inhaber-Token im Arbeitsspeicher — niemals localStorage)
  const [rpNameInput, setRpNameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const [unlockToken, setUnlockToken] = useState<string | null>(null);
  const [ownerName, setOwnerName] = useState<string>('');
  const [entries, setEntries] = useState<FeedbackEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [ratingFilter, setRatingFilter] = useState<number | 'all'>('all');

  // Sperrt und widerruft das Token beim Verlassen der Seite automatisch
  useEffect(() => {
    return () => {
      if (unlockToken && rpToken) {
        void fetch('/api/feedback/lock', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${rpToken}`,
            'X-Feedback-Access-Token': unlockToken,
          },
        }).catch(() => {});
      }
    };
  }, [unlockToken, rpToken]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockError(null);
    if (!rpToken) {
      setUnlockError('Bitte zuerst in der App anmelden.');
      return;
    }
    if (!rpNameInput.trim() || !passwordInput) {
      setUnlockError('Bitte Benutzername und Passwort eingeben.');
      return;
    }

    setUnlocking(true);
    try {
      const res = await fetch('/api/feedback/unlock', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({
          rpName: rpNameInput.trim(),
          password: passwordInput,
        }),
      });
      const raw = await res.text();
      let data: {
        unlockToken?: string;
        ownerName?: string;
        entries?: FeedbackEntry[];
        error?: string;
      } = {};
      if (raw) {
        try {
          data = JSON.parse(raw) as typeof data;
        } catch {
          data = {};
        }
      }
      if (!res.ok || !data.unlockToken) {
        setUnlockError(
          data.error || 'Zugangsdaten ungültig oder nicht für die Feedback-Auswertung berechtigt.'
        );
        return;
      }

      setUnlockToken(data.unlockToken);
      setOwnerName(data.ownerName || rpNameInput.trim());
      setEntries(Array.isArray(data.entries) ? data.entries : []);
      setPasswordInput('');
      setActionError(null);
    } catch {
      setUnlockError('Netzwerkfehler beim Entsperren.');
    } finally {
      setUnlocking(false);
    }
  };

  const handleLock = async () => {
    const tokenToRevoke = unlockToken;
    setUnlockToken(null);
    setOwnerName('');
    setEntries([]);
    setPasswordInput('');
    setActionError(null);
    if (tokenToRevoke && rpToken) {
      try {
        await fetch('/api/feedback/lock', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${rpToken}`,
            'X-Feedback-Access-Token': tokenToRevoke,
          },
        });
      } catch {
        // ignore network error on lock
      }
    }
  };

  const handleRefresh = useCallback(async () => {
    if (!rpToken || !unlockToken) return;
    setLoading(true);
    setActionError(null);
    try {
      const res = await fetch('/api/feedback', {
        headers: {
          Authorization: `Bearer ${rpToken}`,
          'X-Feedback-Access-Token': unlockToken,
        },
      });
      if (res.status === 401 || res.status === 403) {
        setUnlockToken(null);
        setEntries([]);
        setUnlockError('Sitzung abgelaufen. Bitte Zugangsdaten erneut eingeben.');
        return;
      }
      if (!res.ok) {
        setActionError('Feedbacks konnten nicht aktualisiert werden.');
        return;
      }
      const data = (await res.json()) as { entries?: FeedbackEntry[] };
      setEntries(Array.isArray(data.entries) ? data.entries : []);
    } catch {
      setActionError('Netzwerkfehler beim Laden der Feedbacks.');
    } finally {
      setLoading(false);
    }
  }, [rpToken, unlockToken]);

  const handleDelete = async (id: string) => {
    if (!rpToken || !unlockToken) return;
    setActionError(null);
    try {
      const res = await fetch(`/api/feedback/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${rpToken}`,
          'X-Feedback-Access-Token': unlockToken,
        },
      });
      if (res.status === 401 || res.status === 403) {
        setUnlockToken(null);
        setEntries([]);
        setUnlockError('Sitzung abgelaufen. Bitte Zugangsdaten erneut eingeben.');
        return;
      }
      if (!res.ok) {
        setActionError('Eintrag konnte nicht gelöscht werden.');
        return;
      }
      setEntries((prev) => prev.filter((item) => item.id !== id));
    } catch {
      setActionError('Netzwerkfehler beim Löschen.');
    }
  };

  const handleExportCsv = () => {
    if (entries.length === 0) return;
    const header = [
      'Datum',
      'Kollege',
      'Dienstgrad',
      'Seite',
      'Bewertung (1-5)',
      'Übersichtlichkeit',
      'Genutzte Bereiche',
      'Wünsche & Hinweise',
    ];
    const lines = [
      header.map(sanitizeCsvCell).join(';'),
      ...entries.map((entry) =>
        [
          new Date(entry.createdAt).toLocaleString('de-DE'),
          entry.userName,
          entry.userRank,
          entry.pageLabel,
          entry.rating,
          entry.usability,
          entry.favoriteAreas.join(', '),
          entry.suggestions,
        ]
          .map(sanitizeCsvCell)
          .join(';')
      ),
    ];
    const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kollegen_feedback_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const stats = useMemo(() => {
    const total = entries.length;
    const avg =
      total > 0
        ? (entries.reduce((sum, e) => sum + (e.rating || 0), 0) / total).toFixed(1)
        : '—';

    const usabilityCount = new Map<string, number>();
    const areaCount = new Map<string, number>();
    const starCount: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };

    for (const item of entries) {
      if (item.rating >= 1 && item.rating <= 5) {
        starCount[item.rating] = (starCount[item.rating] || 0) + 1;
      }
      if (item.usability) {
        usabilityCount.set(item.usability, (usabilityCount.get(item.usability) || 0) + 1);
      }
      for (const area of item.favoriteAreas || []) {
        areaCount.set(area, (areaCount.get(area) || 0) + 1);
      }
    }

    const topUsability =
      [...usabilityCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '—';
    const topAreas = [...areaCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);

    return { total, avg, topUsability, topAreas, starCount };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((item) => {
      if (ratingFilter !== 'all' && item.rating !== ratingFilter) return false;
      if (!q) return true;
      return (
        item.userName.toLowerCase().includes(q) ||
        item.userRank.toLowerCase().includes(q) ||
        item.pageLabel.toLowerCase().includes(q) ||
        item.usability.toLowerCase().includes(q) ||
        item.suggestions.toLowerCase().includes(q) ||
        item.favoriteAreas.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [entries, searchQuery, ratingFilter]);

  // --- GESPERRTE ANSICHT (Zugangsdaten-Prüfung) ---
  if (!unlockToken) {
    return (
      <div className="max-w-lg mx-auto py-10">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6 shadow-xl">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl border border-amber-500/40 bg-amber-500/10 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-amber-400" />
            </div>
            <div className="space-y-1">
              <h1 className="font-display text-xl font-bold text-white">
                Feedback-Auswertung
              </h1>
              <p className="text-xs text-slate-400 leading-relaxed">
                Dieser Bereich ist persönlich geschützt. Alle Rückmeldungen der Kollegen können ausschließlich nach Eingabe der Inhaber-Zugangsdaten gelesen werden.
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleUnlock(e)} className="space-y-4">
            {unlockError && (
              <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-xs text-red-200">
                {unlockError}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                Benutzername (RP-Name)
              </label>
              <input
                type="text"
                autoComplete="username"
                value={rpNameInput}
                onChange={(e) => setRpNameInput(e.target.value)}
                placeholder="Persönlicher Benutzername"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">Passwort</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Persönliches Passwort"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-3 pr-10 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-200"
                  aria-label={showPassword ? 'Passwort verbergen' : 'Passwort anzeigen'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={unlocking}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap"
            >
              <Unlock className="w-4 h-4" />
              <span>{unlocking ? 'Prüfe Zugangsdaten...' : 'Feedback-Auswertung entsperren'}</span>
            </button>
          </form>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 text-[11px] text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>
              Beim Verlassen der Seite wird die Ansicht automatisch wieder gesperrt.
            </span>
          </div>
        </div>
      </div>
    );
  }

  // --- ENTSPERRTE ANSICHT (Exklusiv für den Inhaber) ---
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-bold text-white">
              Feedback-Auswertung
            </h1>
            <span className="text-xs font-mono text-emerald-400">
              · Entsperrt ({ownerName})
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Vertrauliche Übersicht aller 4-Fragen-Rückmeldungen der Kollegen
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {entries.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-amber-400" />
              <span>CSV Export</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-50 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Aktualisieren</span>
          </button>
          <button
            type="button"
            onClick={() => void handleLock()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/50 text-xs font-medium text-red-800 dark:text-red-200 transition-colors whitespace-nowrap"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Sperren</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 px-4 py-2.5 text-xs text-red-200">
          {actionError}
        </div>
      )}

      {/* Kennzahlen-Leiste */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">
            Rückmeldungen gesamt
          </div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">
            {stats.total}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">
            Durchschnittsbewertung
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-amber-400">
              {stats.avg}
            </span>
            <span className="text-xs text-slate-400">/ 5 Sterne</span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">
            Häufigstes Urteil zur Bedienung
          </div>
          <div className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
            {stats.topUsability}
          </div>
        </div>
      </div>

      {/* Verteilungsübersicht */}
      {stats.total > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Sterne-Verteilung
            </h2>
            <div className="space-y-1.5">
              {[5, 4, 3, 2, 1].map((stars) => {
                const count = stats.starCount[stars] || 0;
                const pct = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
                return (
                  <div key={stars} className="flex items-center gap-3 text-xs">
                    <span className="w-16 font-mono tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                      {stars} ★
                    </span>
                    <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-amber-400 rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-12 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 shrink-0">
                      {count} ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Meistgenutzte Bereiche
            </h2>
            {stats.topAreas.length === 0 ? (
              <p className="text-xs text-slate-500">Noch keine Angaben.</p>
            ) : (
              <div className="space-y-1.5">
                {stats.topAreas.map(([area, count]) => {
                  const pct = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
                  return (
                    <div key={area} className="flex items-center gap-3 text-xs">
                      <span className="w-40 truncate text-slate-800 dark:text-slate-200 shrink-0">{area}</span>
                      <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-emerald-400 rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-10 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 shrink-0">
                        {count}×
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Suche & Filter */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Nach Kollege, Bereich, Seite oder Text suchen..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>
        <div className="flex items-center gap-1">
          {(['all', 5, 4, 3, 2, 1] as const).map((val) => {
            const active = ratingFilter === val;
            return (
              <button
                key={String(val)}
                type="button"
                onClick={() => setRatingFilter(val)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {val === 'all' ? 'Alle' : `${val} ★`}
              </button>
            );
          })}
        </div>
      </div>

      {/* Feedback-Liste */}
      {filteredEntries.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900 py-12 text-center text-xs text-slate-400">
          {entries.length === 0
            ? 'Noch kein Kollegen-Feedback eingegangen.'
            : 'Keine Rückmeldungen für den aktuellen Filter gefunden.'}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredEntries.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-white">
                    {item.userName}
                    {item.userRank ? (
                      <span className="font-normal text-slate-400"> · {item.userRank}</span>
                    ) : null}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                    {new Date(item.createdAt).toLocaleString('de-DE')} · Seite: {item.pageLabel}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="flex items-center gap-1 text-xs font-mono font-bold tabular-nums text-amber-300">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <span>
                      {item.rating}/5 · {RATING_LABELS[item.rating] || ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item.id)}
                    title="Rückmeldung löschen"
                    className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-950/40 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-slate-300 pt-2 border-t border-slate-800/80">
                <div>
                  <span className="text-slate-500">Übersichtlichkeit & Bedienung: </span>
                  <span className="text-slate-100">{item.usability}</span>
                </div>
                <div>
                  <span className="text-slate-500">Meistgenutzte Bereiche: </span>
                  <span className="text-slate-100">{item.favoriteAreas.join(', ')}</span>
                </div>
              </div>

              {item.suggestions && (
                <div className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2.5 text-xs text-slate-200 whitespace-pre-wrap">
                  <span className="block text-[11px] text-slate-500 mb-1">
                    Verbesserungsvorschläge / Fehlerhinweise:
                  </span>
                  {item.suggestions}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
