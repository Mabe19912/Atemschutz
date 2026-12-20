import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  GraduationCap,
  Info,
  Megaphone,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Sg1TickerCategory,
  Sg1TickerEntry,
  Sg1TickerState,
} from '../types/sg1AndExams';

interface CategoryMeta {
  label: string;
  badgeClass: string;
  dotClass: string;
  icon: React.ComponentType<{ className?: string }>;
}

const CATEGORY_META: Record<Sg1TickerCategory, CategoryMeta> = {
  info: {
    label: 'Info',
    badgeClass:
      'border-sky-400/60 bg-sky-100/90 dark:bg-sky-950/70 text-sky-800 dark:text-sky-200',
    dotClass: 'bg-sky-500',
    icon: Info,
  },
  wichtig: {
    label: 'Wichtig',
    badgeClass:
      'border-red-400/70 bg-red-100/90 dark:bg-red-950/70 text-red-800 dark:text-red-200',
    dotClass: 'bg-red-500',
    icon: AlertTriangle,
  },
  pruefung: {
    label: 'Prüfung',
    badgeClass:
      'border-amber-400/70 bg-amber-100/90 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200',
    dotClass: 'bg-amber-500',
    icon: GraduationCap,
  },
  ausbildung: {
    label: 'Ausbildung',
    badgeClass:
      'border-emerald-400/70 bg-emerald-100/90 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200',
    dotClass: 'bg-emerald-500',
    icon: BookOpen,
  },
};

const MAX_LIVE_SG1_TICKER_ITEMS = 2;

function shortenSg1Message(text: string, maxLen = 110): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function formatTickerDateTime(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '—';
  return date.toLocaleString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ============================================================================
// 1. Kompakte Live-Leiste im Kopfbereich (nur für Inhaber, Superadmin, Admin, SG 1)
// ============================================================================

interface Sg1UpdateTickerBarProps {
  ticker: Sg1TickerState;
  rpToken: string;
  onTickerUpdated: (next: Sg1TickerState) => void;
  onOpenManager: () => void;
}

export const Sg1UpdateTickerBar: React.FC<Sg1UpdateTickerBarProps> = ({
  ticker,
  rpToken,
  onTickerUpdated,
  onOpenManager,
}) => {
  const activeItems = useMemo(
    () => ticker.items.filter((it) => it.isActive).slice(0, MAX_LIVE_SG1_TICKER_ITEMS),
    [ticker.items]
  );

  const [activeIndex, setActiveIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickMessage, setQuickMessage] = useState('');
  const [quickCategory, setQuickCategory] = useState<Sg1TickerCategory>('info');
  const [quickPinned, setQuickPinned] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (activeItems.length === 0) {
      setActiveIndex(0);
    } else if (activeIndex >= activeItems.length) {
      setActiveIndex(0);
    }
  }, [activeItems.length, activeIndex]);

  // Automatisches Weiterschalten alle 8 Sekunden bei mehreren Meldungen (pausiert wenn aufgeklappt oder Formular offen)
  useEffect(() => {
    if (activeItems.length <= 1 || expanded || showQuickAdd) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % activeItems.length);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [activeItems.length, expanded, showQuickAdd]);

  const currentItem = activeItems[activeIndex] || activeItems[0] || null;
  const currentMeta = currentItem ? CATEGORY_META[currentItem.category] : CATEGORY_META.info;
  const CurrentCatIcon = currentMeta.icon;

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quickMessage.trim().length < 2) {
      setError('Bitte gib eine kurze Update-Meldung ein.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/sg1-ticker', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({
          title: quickTitle.trim(),
          message: quickMessage.trim(),
          category: quickCategory,
          pinned: quickPinned,
          isActive: true,
        }),
      });
      const data = (await res.json()) as { ticker?: Sg1TickerState; error?: string };
      if (!res.ok || !data.ticker) {
        setError(data.error || 'SG 1 BF Update konnte nicht gespeichert werden.');
        return;
      }
      onTickerUpdated(data.ticker);
      setQuickTitle('');
      setQuickMessage('');
      setQuickCategory('info');
      setQuickPinned(false);
      setShowQuickAdd(false);
      setActiveIndex(0);
    } catch {
      setError('Netzwerkfehler beim Speichern des Updates.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-label="SG 1 BF Update-Ticker"
      className="rounded-xl border-2 border-sky-500/65 dark:border-sky-500/75 bg-white dark:bg-slate-900 shadow-md overflow-hidden"
    >
      {/* Kompakte Ticker-Kopfzeile */}
      <div className="px-3.5 py-2.5 flex flex-wrap items-center gap-2.5 bg-gradient-to-r from-sky-100/95 via-white to-amber-50/80 dark:from-sky-950/85 dark:via-slate-900 dark:to-slate-900">
        {/* Linkes SG 1 BF Ticker-Badge */}
        <div className="inline-flex items-center gap-1.5 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-sky-600 text-white font-mono text-[11px] font-bold tracking-wider uppercase shadow-sm">
            <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse shrink-0" />
            <Megaphone className="w-3.5 h-3.5 shrink-0" />
            <span>SG 1 BF Update-Ticker</span>
          </span>
          {activeItems.length > 0 && (
            <span className="font-mono text-[11px] font-bold text-sky-700 dark:text-sky-300 tabular-nums">
              {activeIndex + 1}/{activeItems.length}
            </span>
          )}
        </div>

        {/* Aktuelle Meldung */}
        <div className="flex-1 min-w-[200px] flex items-center gap-2 overflow-hidden">
          {currentItem ? (
            <>
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-mono text-[10px] font-semibold shrink-0 ${currentMeta.badgeClass}`}
              >
                <CurrentCatIcon className="w-3 h-3 shrink-0" />
                <span>{currentMeta.label}</span>
              </span>
              {currentItem.pinned && (
                <Pin
                  className="w-3 h-3 text-amber-500 shrink-0"
                  aria-label="Angepinnt"
                />
              )}
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="min-w-0 flex-1 text-left text-xs text-slate-900 dark:text-slate-100 truncate hover:text-sky-700 dark:hover:text-sky-300 transition-colors"
                title={
                  currentItem.title
                    ? `${currentItem.title}: ${currentItem.message}`
                    : currentItem.message
                }
              >
                {currentItem.title && (
                  <strong className="font-semibold text-slate-950 dark:text-white mr-1.5">
                    {shortenSg1Message(currentItem.title, 42)}:
                  </strong>
                )}
                <span>{shortenSg1Message(currentItem.message, 110)}</span>
                <span className="ml-2 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                  · {currentItem.authorName} ({formatTickerDateTime(currentItem.createdAt)})
                </span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setShowQuickAdd(true);
                setError(null);
              }}
              className="text-left text-xs font-medium text-sky-800 dark:text-sky-300 hover:underline truncate"
            >
              Noch keine SG 1 BF Updates eingetragen – hier klicken, um das erste Update zu posten
            </button>
          )}
        </div>

        {/* Steuerung rechts */}
        <div className="flex items-center gap-1 shrink-0">
          {activeItems.length > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setActiveIndex((prev) => (prev - 1 + activeItems.length) % activeItems.length)
                }
                title="Vorherige Meldung"
                aria-label="Vorherige SG 1 BF Meldung"
                className="p-1 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setActiveIndex((prev) => (prev + 1) % activeItems.length)}
                title="Nächste Meldung"
                aria-label="Nächste SG 1 BF Meldung"
                className="p-1 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              setShowQuickAdd((prev) => !prev);
              setError(null);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-sky-400/70 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/70 text-[11px] font-semibold text-sky-800 dark:text-sky-200 transition-colors whitespace-nowrap"
          >
            <Plus className="w-3 h-3" />
            <span>Update</span>
          </button>

          {activeItems.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              title={expanded ? 'Liste zuklappen' : 'Alle SG 1 BF Updates anzeigen'}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300 transition-colors whitespace-nowrap"
            >
              <span>{expanded ? 'Weniger' : 'Alle'}</span>
              {expanded ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenManager}
            title="SG 1 BF Update-Ticker vollständig verwalten"
            className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300 transition-colors whitespace-nowrap"
          >
            Verwalten
          </button>
        </div>
      </div>

      {/* Schnell-Eingabe direkt im Ticker */}
      {showQuickAdd && (
        <form
          onSubmit={(e) => void handleQuickCreate(e)}
          className="px-3.5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/80 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
              Neues SG 1 BF Update veröffentlichen
            </span>
            <button
              type="button"
              onClick={() => setShowQuickAdd(false)}
              className="p-1 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white"
              aria-label="Eingabe schließen"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {error && (
            <div className="rounded-md border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 px-2.5 py-1.5 text-[11px] text-red-800 dark:text-red-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <select
              value={quickCategory}
              onChange={(e) => setQuickCategory(e.target.value as Sg1TickerCategory)}
              className="sm:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              <option value="info">Info</option>
              <option value="wichtig">Wichtig</option>
              <option value="pruefung">Prüfung</option>
              <option value="ausbildung">Ausbildung</option>
            </select>
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="Kurztitel (optional, z. B. BF-B4 Termin)"
              maxLength={100}
              className="sm:col-span-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
            <input
              type="text"
              value={quickMessage}
              onChange={(e) => setQuickMessage(e.target.value)}
              placeholder="Update-Meldung für das SG 1 BF eingeben..."
              maxLength={400}
              required
              className="sm:col-span-5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={quickPinned}
                onChange={(e) => setQuickPinned(e.target.checked)}
                className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
              />
              <span>Oben anpinnen</span>
            </label>

            <button
              type="submit"
              disabled={saving || quickMessage.trim().length < 2}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-xs font-semibold text-white transition-colors"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{saving ? 'Speichert...' : 'Im SG 1 BF Ticker posten'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Aufgeklappte Übersicht aller aktiven SG 1 Updates */}
      {expanded && activeItems.length > 0 && (
        <div className="border-t border-slate-200 dark:border-slate-800 divide-y divide-slate-200/80 dark:divide-slate-800/80 max-h-60 overflow-y-auto bg-white dark:bg-slate-900">
          {activeItems.map((item, idx) => {
            const meta = CATEGORY_META[item.category];
            const Icon = meta.icon;
            return (
              <div
                key={item.id}
                onClick={() => setActiveIndex(idx)}
                className={`px-3.5 py-2 flex items-start justify-between gap-3 text-xs cursor-pointer transition-colors ${
                  idx === activeIndex
                    ? 'bg-sky-50/70 dark:bg-sky-950/40'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="min-w-0 flex items-start gap-2">
                  <span
                    className={`mt-0.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-mono text-[10px] font-semibold shrink-0 ${meta.badgeClass}`}
                  >
                    <Icon className="w-3 h-3 shrink-0" />
                    <span>{meta.label}</span>
                  </span>
                  <div className="min-w-0">
                    <div className="text-slate-900 dark:text-slate-100 leading-snug">
                      {item.pinned && (
                        <Pin className="inline w-3 h-3 text-amber-500 mr-1 -mt-0.5" />
                      )}
                      {item.title && (
                        <strong className="font-semibold mr-1.5">
                          {shortenSg1Message(item.title, 48)}:
                        </strong>
                      )}
                      <span>{shortenSg1Message(item.message, 140)}</span>
                    </div>
                    <div className="mt-0.5 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                      {item.authorRank ? `${item.authorRank} ` : ''}
                      {item.authorName} · {formatTickerDateTime(item.createdAt)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

// ============================================================================
// 2. Vollständige Verwaltungsansicht (Sidebar -> SG 1 -> Update-Ticker SG 1)
// ============================================================================

interface Sg1UpdateTickerViewProps {
  ticker: Sg1TickerState;
  rpToken: string;
  onTickerUpdated: (next: Sg1TickerState) => void;
  onRefresh: () => void;
}

export const Sg1UpdateTickerView: React.FC<Sg1UpdateTickerViewProps> = ({
  ticker,
  rpToken,
  onTickerUpdated,
  onRefresh,
}) => {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState<Sg1TickerCategory>('info');
  const [pinned, setPinned] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState<'all' | Sg1TickerCategory>('all');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const filteredItems = useMemo(() => {
    if (filterCategory === 'all') return ticker.items;
    return ticker.items.filter((it) => it.category === filterCategory);
  }, [ticker.items, filterCategory]);

  const activeCount = useMemo(
    () => ticker.items.filter((it) => it.isActive).length,
    [ticker.items]
  );

  const resetForm = () => {
    setTitle('');
    setMessage('');
    setCategory('info');
    setPinned(false);
    setEditingId(null);
    setError(null);
  };

  const startEdit = (entry: Sg1TickerEntry) => {
    setEditingId(entry.id);
    setTitle(entry.title);
    setMessage(entry.message);
    setCategory(entry.category);
    setPinned(entry.pinned);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (message.trim().length < 2) {
      setError('Bitte gib eine Update-Meldung mit mindestens 2 Zeichen ein.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const isEdit = Boolean(editingId);
      const res = await fetch(
        isEdit ? `/api/sg1-ticker/${encodeURIComponent(editingId!)}` : '/api/sg1-ticker',
        {
          method: isEdit ? 'PATCH' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${rpToken}`,
          },
          body: JSON.stringify({
            title: title.trim(),
            message: message.trim(),
            category,
            pinned,
            isActive: true,
          }),
        }
      );
      const data = (await res.json()) as { ticker?: Sg1TickerState; error?: string };
      if (!res.ok || !data.ticker) {
        setError(data.error || 'SG 1 BF Update konnte nicht gespeichert werden.');
        return;
      }
      onTickerUpdated(data.ticker);
      resetForm();
      setNotice(isEdit ? 'SG 1 BF Update wurde aktualisiert.' : 'SG 1 BF Update wurde im Ticker veröffentlicht.');
      window.setTimeout(() => setNotice(null), 3500);
    } catch {
      setError('Netzwerkfehler beim Speichern.');
    } finally {
      setSaving(false);
    }
  };

  const handlePatchEntry = async (
    entryId: string,
    patch: Partial<Pick<Sg1TickerEntry, 'pinned' | 'isActive'>>
  ) => {
    setBusyId(entryId);
    setError(null);
    try {
      const res = await fetch(`/api/sg1-ticker/${encodeURIComponent(entryId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify(patch),
      });
      const data = (await res.json()) as { ticker?: Sg1TickerState; error?: string };
      if (!res.ok || !data.ticker) {
        setError(data.error || 'Änderung konnte nicht gespeichert werden.');
        return;
      }
      onTickerUpdated(data.ticker);
    } catch {
      setError('Netzwerkfehler beim Aktualisieren.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    setBusyId(entryId);
    setError(null);
    try {
      const res = await fetch(`/api/sg1-ticker/${encodeURIComponent(entryId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json()) as { ticker?: Sg1TickerState; error?: string };
      if (!res.ok || !data.ticker) {
        setError(data.error || 'Eintrag konnte nicht gelöscht werden.');
        return;
      }
      if (editingId === entryId) {
        resetForm();
      }
      onTickerUpdated(data.ticker);
      setNotice('SG 1 BF Update wurde gelöscht.');
      window.setTimeout(() => setNotice(null), 3000);
    } catch {
      setError('Netzwerkfehler beim Löschen.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Kopfzeile */}
      <div className="rounded-xl border border-sky-300/80 dark:border-sky-800/70 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-sky-600 dark:text-sky-400">
            <Megaphone className="w-4 h-4" />
            <span>SG 1 BF · Feuerwehrschule &amp; Vorbeugende Gefahrenabwehr</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Update-Ticker SG 1 BF
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
            Interner Live-Ticker für Neuigkeiten, Lehrgänge, Prüfungsänderungen und wichtige Hinweise im SG 1 BF.
            Streng sichtbar nur für <strong>Inhaber</strong>, <strong>Superadmin</strong>,{' '}
            <strong>Admin</strong> und <strong>Mitarbeiter SG 1 BF</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
            {activeCount} aktiv / {ticker.items.length} gesamt
          </span>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Aktualisieren</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 px-4 py-2.5 text-xs text-red-800 dark:text-red-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {/* Neues Update anlegen / bearbeiten */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {editingId ? 'SG 1 BF Update bearbeiten' : 'Neues SG 1 BF Update erstellen'}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white underline"
            >
              Bearbeitung abbrechen
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Kategorie
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as Sg1TickerCategory)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              <option value="info">Info</option>
              <option value="wichtig">Wichtig</option>
              <option value="pruefung">Prüfung</option>
              <option value="ausbildung">Ausbildung</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Kurztitel (optional)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="z. B. Neue BF-B4 Prüfungsfragen online"
              maxLength={100}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Update-Meldung *
          </label>
          <textarea
            rows={2}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Was gibt es Neues im SG 1 BF? (max. 400 Zeichen)"
            maxLength={400}
            required
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500 resize-none"
          />
          <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
                className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
              />
              <span>Im Ticker ganz oben anpinnen</span>
            </label>
            <span className="font-mono tabular-nums">{message.length}/400</span>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="submit"
            disabled={saving || message.trim().length < 2}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-xs font-semibold text-white transition-colors"
          >
            {editingId ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>
              {saving
                ? 'Speichert...'
                : editingId
                ? 'Änderungen speichern'
                : 'Update veröffentlichen'}
            </span>
          </button>
        </div>
      </form>

      {/* Liste aller Einträge + Kategorie-Filter */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Alle SG 1 BF Ticker-Meldungen ({filteredItems.length})
          </h2>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'wichtig', 'pruefung', 'ausbildung', 'info'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCategory(cat)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                  filterCategory === cat
                    ? 'border-sky-500 bg-sky-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {cat === 'all' ? 'Alle' : CATEGORY_META[cat].label}
              </button>
            ))}
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Keine SG 1 BF Ticker-Meldungen in dieser Ansicht vorhanden.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredItems.map((entry) => {
              const meta = CATEGORY_META[entry.category];
              const Icon = meta.icon;
              const isBusy = busyId === entry.id;
              return (
                <div
                  key={entry.id}
                  className={`p-4 flex flex-wrap items-start justify-between gap-4 transition-colors ${
                    entry.isActive ? '' : 'opacity-60 bg-slate-50/70 dark:bg-slate-950/50'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-[10px] font-semibold ${meta.badgeClass}`}
                      >
                        <Icon className="w-3 h-3" />
                        <span>{meta.label}</span>
                      </span>
                      {entry.pinned && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-amber-400/60 bg-amber-50 dark:bg-amber-950/50 font-mono text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                          <Pin className="w-3 h-3" />
                          <span>Angepinnt</span>
                        </span>
                      )}
                      {!entry.isActive && (
                        <span className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 font-mono text-[10px] text-slate-600 dark:text-slate-400">
                          Ausgeblendet
                        </span>
                      )}
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {entry.authorRank ? `${entry.authorRank} ` : ''}
                        {entry.authorName} · {formatTickerDateTime(entry.createdAt)}
                      </span>
                    </div>

                    {entry.title && (
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {entry.title}
                      </div>
                    )}
                    <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                      {entry.message}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handlePatchEntry(entry.id, { pinned: !entry.pinned })}
                      title={entry.pinned ? 'Anpinnen lösen' : 'Oben anpinnen'}
                      className={`p-1.5 rounded-lg border text-xs transition-colors ${
                        entry.pinned
                          ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handlePatchEntry(entry.id, { isActive: !entry.isActive })}
                      title={entry.isActive ? 'Im Ticker ausblenden' : 'Im Ticker einblenden'}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      {entry.isActive ? (
                        <Eye className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => startEdit(entry)}
                      title="Bearbeiten"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDeleteEntry(entry.id)}
                      title="Löschen"
                      className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/70 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
