import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Eye,
  EyeOff,
  GraduationCap,
  MapPin,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import type {
  TrainingTickerDepartment,
  TrainingTickerEntry,
  TrainingTickerState,
} from '../types/sg1AndExams';
import type { RpUser } from './RpLoginModal';

interface DepartmentMeta {
  label: string;
  shortLabel: string;
  badgeClass: string;
}

const DEPARTMENT_META: Record<TrainingTickerDepartment, DepartmentMeta> = {
  bf: {
    label: 'Berufsfeuerwehr Köln',
    shortLabel: 'BF Köln',
    badgeClass:
      'border-amber-400/70 bg-amber-100/90 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200',
  },
  sg1: {
    label: 'SG 1 · Feuerwehrschule',
    shortLabel: 'SG 1 BF',
    badgeClass:
      'border-sky-400/70 bg-sky-100/90 dark:bg-sky-950/70 text-sky-900 dark:text-sky-200',
  },
  sg2: {
    label: 'SG 2 · Personal & Verwaltung',
    shortLabel: 'SG 2 BF',
    badgeClass:
      'border-indigo-400/70 bg-indigo-100/90 dark:bg-indigo-950/70 text-indigo-900 dark:text-indigo-200',
  },
  sg3: {
    label: 'SG 3 · Rettungsdienst BF',
    shortLabel: 'SG 3 BF',
    badgeClass:
      'border-emerald-400/70 bg-emerald-100/90 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200',
  },
  rd: {
    label: 'Rettungsdienst',
    shortLabel: 'RD',
    badgeClass:
      'border-rose-400/70 bg-rose-100/90 dark:bg-rose-950/70 text-rose-900 dark:text-rose-200',
  },
  ukk: {
    label: 'Unfallklinikum Köln',
    shortLabel: 'UKK Köln',
    badgeClass:
      'border-rose-400/70 bg-rose-100/90 dark:bg-rose-950/70 text-rose-900 dark:text-rose-200',
  },
  all: {
    label: 'BF & UKK (Alle)',
    shortLabel: 'Alle',
    badgeClass:
      'border-slate-400/70 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200',
  },
};

const QUICK_LOCATIONS = [
  'Ausbildungsraum 1',
  'Ausbildungsraum 2',
  'Ausbildungsraum 3',
  'Feuerwache 1',
  'Übungshof / Fahrzeughalle',
  'UKK Köln',
];

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTomorrowIsoDate(): string {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const y = tomorrow.getFullYear();
  const m = String(tomorrow.getMonth() + 1).padStart(2, '0');
  const d = String(tomorrow.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatGermanTrainingDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return isoDate;
  const dt = new Date(y, m - 1, d);
  if (!Number.isFinite(dt.getTime())) return isoDate;
  return dt.toLocaleDateString('de-DE', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function getRelativeDayTag(isoDate: string): { label: string; className: string } | null {
  const today = getTodayIsoDate();
  const tomorrow = getTomorrowIsoDate();
  if (isoDate === today) {
    return {
      label: 'HEUTE',
      className: 'bg-red-600 text-white border-red-500',
    };
  }
  if (isoDate === tomorrow) {
    return {
      label: 'MORGEN',
      className: 'bg-amber-500 text-slate-950 border-amber-400',
    };
  }
  if (isoDate < today) {
    return {
      label: 'VERGANGEN',
      className: 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700',
    };
  }
  return null;
}

// ============================================================================
// 1. Öffentlicher Ausbildungs-Terminticker für die Anmeldeseite (und Live-Vorschau)
// ============================================================================

interface LoginTrainingTickerBannerProps {
  /** Optional: wenn gesetzt, wird kein eigener Fetch durchgeführt (für Live-Vorschau im Manager) */
  previewItems?: TrainingTickerEntry[];
  previewLabel?: string;
}

export const LoginTrainingTickerBanner: React.FC<LoginTrainingTickerBannerProps> = ({
  previewItems,
  previewLabel,
}) => {
  const isPreviewMode = previewItems !== undefined;
  const [fetchedItems, setFetchedItems] = useState<TrainingTickerEntry[]>([]);
  const [loading, setLoading] = useState(!isPreviewMode);
  const [activeIndex, setActiveIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [paused, setPaused] = useState(false);

  const loadPublicTicker = useCallback(async () => {
    if (isPreviewMode) return;
    try {
      const res = await fetch('/api/training-ticker', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { ticker?: TrainingTickerState };
      if (data.ticker && Array.isArray(data.ticker.items)) {
        setFetchedItems(data.ticker.items);
      }
    } catch {
      // ignore transient network errors on login page
    } finally {
      setLoading(false);
    }
  }, [isPreviewMode]);

  useEffect(() => {
    if (isPreviewMode) return;
    void loadPublicTicker();
    const poll = window.setInterval(() => {
      void loadPublicTicker();
    }, 60_000);
    return () => window.clearInterval(poll);
  }, [isPreviewMode, loadPublicTicker]);

  const items = useMemo(() => {
    const source = isPreviewMode ? previewItems || [] : fetchedItems;
    return source.filter((it) => it.isActive);
  }, [isPreviewMode, previewItems, fetchedItems]);

  useEffect(() => {
    if (items.length === 0) {
      setActiveIndex(0);
    } else if (activeIndex >= items.length) {
      setActiveIndex(0);
    }
  }, [items.length, activeIndex]);

  useEffect(() => {
    if (items.length <= 1 || expanded || paused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % items.length);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [items.length, expanded, paused]);

  const current = items[activeIndex] || items[0] || null;
  const currentDept = current ? DEPARTMENT_META[current.department] || DEPARTMENT_META.bf : null;
  const currentRelTag = current ? getRelativeDayTag(current.date) : null;

  return (
    <section
      aria-label="Ausbildungs-Terminticker"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="rounded-xl border border-red-500/45 dark:border-red-500/45 bg-white dark:bg-slate-900 shadow-lg overflow-hidden"
    >
      {/* Kompakte Live-Ticker-Zeile */}
      <div className="px-4 py-2.5 flex flex-wrap items-center gap-2.5 bg-gradient-to-r from-red-50/95 via-white to-amber-50/80 dark:from-red-950/50 dark:via-slate-900 dark:to-slate-900">
        <div className="inline-flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-600 text-white font-mono text-[11px] font-bold tracking-wider uppercase shadow-sm">
            <span className="w-2 h-2 rounded-full bg-amber-300 animate-pulse shrink-0" />
            <GraduationCap className="w-3.5 h-3.5 shrink-0" />
            <span>{previewLabel || 'Ausbildungstermine'}</span>
          </span>
          {items.length > 0 && (
            <span className="font-mono text-[11px] font-bold text-red-700 dark:text-red-300 tabular-nums">
              {activeIndex + 1}/{items.length}
            </span>
          )}
        </div>

        {/* Aktiver Termin im Ticker */}
        <div className="flex-1 min-w-[220px] flex flex-wrap items-center gap-2">
          {loading ? (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Ausbildungstermine werden geladen…
            </span>
          ) : current ? (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="flex-1 min-w-0 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-left group"
              title="Klicken, um alle Ausbildungstermine aufzuklappen"
            >
              {current.pinned && (
                <Pin className="w-3.5 h-3.5 text-amber-500 shrink-0" aria-label="Angepinnt" />
              )}
              {currentRelTag && (
                <span
                  className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold tracking-wide shrink-0 ${currentRelTag.className}`}
                >
                  {currentRelTag.label}
                </span>
              )}
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 font-mono text-[11px] font-semibold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                <Calendar className="w-3 h-3 text-red-600 dark:text-red-400 shrink-0" />
                <span>{formatGermanTrainingDate(current.date)}</span>
                {current.time && (
                  <>
                    <span className="text-slate-400">·</span>
                    <span>{current.time}</span>
                  </>
                )}
              </span>
              {currentDept && (
                <span
                  className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-semibold shrink-0 ${currentDept.badgeClass}`}
                >
                  {currentDept.shortLabel}
                </span>
              )}
              <span className="text-xs sm:text-[13px] font-semibold text-slate-950 dark:text-white group-hover:text-red-700 dark:group-hover:text-red-300 transition-colors">
                {current.title}
              </span>
              {current.location && (
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-400">
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span>{current.location}</span>
                </span>
              )}
              {current.instructor && (
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-400">
                  <User className="w-3 h-3 shrink-0" />
                  <span>{current.instructor}</span>
                </span>
              )}
              {current.participants && (
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-400">
                  <Users className="w-3 h-3 shrink-0" />
                  <span>{current.participants}</span>
                </span>
              )}
            </button>
          ) : (
            <span className="text-xs text-slate-600 dark:text-slate-400">
              Aktuell sind keine offenen Ausbildungstermine eingetragen. Neue Termine werden hier durch SG 1–3 &amp; die Leitung bekannt gegeben.
            </span>
          )}
        </div>

        {/* Steuerung rechts */}
        <div className="flex items-center gap-1 shrink-0">
          {items.length > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setActiveIndex((prev) => (prev - 1 + items.length) % items.length)
                }
                title="Vorheriger Termin"
                aria-label="Vorheriger Ausbildungstermin"
                className="p-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setActiveIndex((prev) => (prev + 1) % items.length)}
                title="Nächster Termin"
                aria-label="Nächster Ausbildungstermin"
                className="p-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <span>{expanded ? 'Zuklappen' : `Alle Termine (${items.length})`}</span>
              {expanded ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          )}
          {!isPreviewMode && (
            <button
              type="button"
              onClick={() => void loadPublicTicker()}
              title="Termine aktualisieren"
              aria-label="Ausbildungstermine aktualisieren"
              className="p-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Optionaler Zusatzhinweis des aktuell hervorgehobenen Termins (wenn nicht aufgeklappt) */}
      {!expanded && current?.notes && (
        <div className="px-4 py-1.5 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[11px] text-slate-700 dark:text-slate-300">
          <strong className="font-semibold text-slate-900 dark:text-slate-100 mr-1.5">Infos:</strong>
          {current.notes}
        </div>
      )}

      {/* Aufgeklappte vollständige Terminliste */}
      {expanded && items.length > 0 && (
        <div className="border-t border-slate-200 dark:border-slate-800 divide-y divide-slate-200/80 dark:divide-slate-800/80 max-h-72 overflow-y-auto bg-white dark:bg-slate-900">
          {items.map((item, idx) => {
            const dept = DEPARTMENT_META[item.department] || DEPARTMENT_META.bf;
            const relTag = getRelativeDayTag(item.date);
            return (
              <div
                key={item.id}
                onClick={() => setActiveIndex(idx)}
                className={`px-4 py-2.5 flex flex-wrap items-start justify-between gap-3 text-xs cursor-pointer transition-colors ${
                  idx === activeIndex
                    ? 'bg-red-50/60 dark:bg-red-950/25'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {item.pinned && <Pin className="w-3 h-3 text-amber-500 shrink-0" />}
                    {relTag && (
                      <span
                        className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold ${relTag.className}`}
                      >
                        {relTag.label}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      <Calendar className="w-3 h-3 text-red-600 dark:text-red-400" />
                      <span>{formatGermanTrainingDate(item.date)}</span>
                      {item.time && (
                        <>
                          <Clock className="w-3 h-3 ml-1 text-slate-400" />
                          <span>{item.time}</span>
                        </>
                      )}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-semibold ${dept.badgeClass}`}
                    >
                      {dept.shortLabel}
                    </span>
                  </div>
                  <div className="font-semibold text-slate-950 dark:text-white text-[13px]">
                    {item.title}
                  </div>
                  {(item.location || item.instructor || item.participants) && (
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-400">
                      {item.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          <span>Ort: {item.location}</span>
                        </span>
                      )}
                      {item.instructor && (
                        <span className="inline-flex items-center gap-1">
                          <User className="w-3 h-3" />
                          <span>Ausbilder: {item.instructor}</span>
                        </span>
                      )}
                      {item.participants && (
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3" />
                          <span>Teilnehmer: {item.participants}</span>
                        </span>
                      )}
                    </div>
                  )}
                  {item.notes && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.notes}
                    </p>
                  )}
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
// 2. Verwaltungsansicht für Inhaber, Superadmins, Admins & Mitarbeiter SG 1–3
// ============================================================================

interface TrainingTickerManagerViewProps {
  rpToken: string;
  rpUser: RpUser | null;
  refreshSignal?: number;
}

export const TrainingTickerManagerView: React.FC<TrainingTickerManagerViewProps> = ({
  rpToken,
  rpUser,
  refreshSignal = 0,
}) => {
  const [ticker, setTicker] = useState<TrainingTickerState>({ items: [], updatedAt: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Formularfelder
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(getTodayIsoDate());
  const [time, setTime] = useState('19:00 Uhr');
  const [department, setDepartment] = useState<TrainingTickerDepartment>('bf');
  const [location, setLocation] = useState('Ausbildungsraum 1');
  const [instructor, setInstructor] = useState('');
  const [participants, setParticipants] = useState('');
  const [notes, setNotes] = useState('');
  const [pinned, setPinned] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'hidden'>('all');

  const loadTicker = useCallback(async () => {
    if (!rpToken) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/training-ticker/manage', {
        headers: { Authorization: `Bearer ${rpToken}` },
        cache: 'no-store',
      });
      const data = (await res.json()) as { ticker?: TrainingTickerState; error?: string };
      if (!res.ok || !data.ticker) {
        setError(data.error || 'Ausbildungs-Terminticker konnte nicht geladen werden.');
        return;
      }
      setTicker(data.ticker);
    } catch {
      setError('Netzwerkfehler beim Laden des Termintickers.');
    } finally {
      setLoading(false);
    }
  }, [rpToken]);

  useEffect(() => {
    void loadTicker();
  }, [loadTicker, refreshSignal]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDate(getTodayIsoDate());
    setTime('19:00 Uhr');
    setDepartment('bf');
    setLocation('Ausbildungsraum 1');
    setInstructor('');
    setParticipants('');
    setNotes('');
    setPinned(false);
    setError(null);
  };

  const startEdit = (entry: TrainingTickerEntry) => {
    setEditingId(entry.id);
    setTitle(entry.title);
    setDate(entry.date);
    setTime(entry.time);
    setDepartment(entry.department);
    setLocation(entry.location);
    setInstructor(entry.instructor);
    setParticipants(entry.participants || '');
    setNotes(entry.notes);
    setPinned(entry.pinned);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2) {
      setError('Bitte gib einen Ausbildungstitel mit mindestens 2 Zeichen ein.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
      setError('Bitte wähle ein gültiges Datum aus.');
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const isEdit = Boolean(editingId);
      const res = await fetch(
        isEdit
          ? `/api/training-ticker/${encodeURIComponent(editingId!)}`
          : '/api/training-ticker',
        {
          method: isEdit ? 'PATCH' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${rpToken}`,
          },
          body: JSON.stringify({
            title: title.trim(),
            date: date.trim(),
            time: time.trim(),
            department,
            location: location.trim(),
            instructor: instructor.trim(),
            participants: participants.trim(),
            notes: notes.trim(),
            pinned,
            isActive: true,
          }),
        }
      );
      const data = (await res.json()) as { ticker?: TrainingTickerState; error?: string };
      if (!res.ok || !data.ticker) {
        setError(data.error || 'Ausbildungstermin konnte nicht gespeichert werden.');
        return;
      }
      setTicker(data.ticker);
      resetForm();
      setNotice(
        isEdit
          ? 'Ausbildungstermin wurde aktualisiert und ist live auf der Anmeldeseite.'
          : 'Ausbildungstermin wurde veröffentlicht und erscheint ab sofort auf der Anmeldeseite.'
      );
      window.setTimeout(() => setNotice(null), 4000);
    } catch {
      setError('Netzwerkfehler beim Speichern des Ausbildungstermins.');
    } finally {
      setSaving(false);
    }
  };

  const handlePatch = async (
    entryId: string,
    patch: Partial<Pick<TrainingTickerEntry, 'pinned' | 'isActive'>>
  ) => {
    setBusyId(entryId);
    setError(null);
    try {
      const res = await fetch(`/api/training-ticker/${encodeURIComponent(entryId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify(patch),
      });
      const data = (await res.json()) as { ticker?: TrainingTickerState; error?: string };
      if (!res.ok || !data.ticker) {
        setError(data.error || 'Änderung konnte nicht gespeichert werden.');
        return;
      }
      setTicker(data.ticker);
    } catch {
      setError('Netzwerkfehler beim Aktualisieren.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (entryId: string) => {
    setBusyId(entryId);
    setError(null);
    try {
      const res = await fetch(`/api/training-ticker/${encodeURIComponent(entryId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json()) as { ticker?: TrainingTickerState; error?: string };
      if (!res.ok || !data.ticker) {
        setError(data.error || 'Termin konnte nicht gelöscht werden.');
        return;
      }
      if (editingId === entryId) {
        resetForm();
      }
      setTicker(data.ticker);
      setNotice('Ausbildungstermin wurde gelöscht.');
      window.setTimeout(() => setNotice(null), 3000);
    } catch {
      setError('Netzwerkfehler beim Löschen.');
    } finally {
      setBusyId(null);
    }
  };

  const activeCount = useMemo(
    () => ticker.items.filter((it) => it.isActive).length,
    [ticker.items]
  );

  const filteredItems = useMemo(() => {
    if (statusFilter === 'active') return ticker.items.filter((it) => it.isActive);
    if (statusFilter === 'hidden') return ticker.items.filter((it) => !it.isActive);
    return ticker.items;
  }, [ticker.items, statusFilter]);

  const fillSelfAsInstructor = () => {
    if (!rpUser) return;
    const display = rpUser.rank ? `${rpUser.rank} ${rpUser.rpName}` : rpUser.rpName;
    setInstructor(display.trim().slice(0, 80));
  };

  return (
    <div className="space-y-6">
      {/* Kopfzeile */}
      <div className="rounded-xl border border-red-300/80 dark:border-red-900/70 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-red-600 dark:text-red-400">
            <CalendarClock className="w-4 h-4" />
            <span>Anmeldeseite · Öffentliche Ausbildungs-Bekanntgaben</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Ausbildungs-Terminticker
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
            Hier eingetragene aktive Ausbildungstermine erscheinen direkt im <strong>Terminticker auf der Anmeldeseite</strong> für alle Besucher und Einsatzkräfte.
          </p>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Schreibrechte: Inhaber, Superadmins, Admins sowie Mitarbeiter SG 1, SG 2 &amp; SG 3</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
            {activeCount} aktiv / {ticker.items.length} gesamt
          </span>
          <button
            type="button"
            onClick={() => void loadTicker()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Aktualisieren</span>
          </button>
        </div>
      </div>

      {/* Live-Vorschau wie auf der Anmeldeseite */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
          Live-Vorschau auf der Anmeldeseite
        </div>
        <LoginTrainingTickerBanner
          previewItems={ticker.items}
          previewLabel="Ausbildungstermine"
        />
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

      {/* Neuen Termin anlegen / bearbeiten */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {editingId ? 'Ausbildungstermin bearbeiten' : 'Neuen Ausbildungstermin bekannt geben'}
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

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Name der Ausbildung <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="z. B. Truppmann-Ausbildung · Atemschutz · DLK-Maschinist"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Datum <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Uhrzeit
            </label>
            <input
              type="text"
              maxLength={24}
              value={time}
              onChange={(e) => setTime(e.target.value)}
              placeholder="z. B. 19:00 Uhr"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Bereich / Zuständigkeit
            </label>
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value as TrainingTickerDepartment)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
            >
              <option value="bf">Berufsfeuerwehr Köln</option>
              <option value="sg1">SG 1 · Feuerwehrschule</option>
              <option value="sg2">SG 2 · Personal &amp; Verwaltung</option>
              <option value="sg3">SG 3 · Rettungsdienst BF</option>
              <option value="rd">Rettungsdienst</option>
              <option value="ukk">Unfallklinikum Köln</option>
              <option value="all">BF &amp; UKK (Alle)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Ort
            </label>
            <input
              type="text"
              maxLength={80}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="z. B. Ausbildungsraum 1 / Feuerwache 1"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
            />
            <div className="mt-1.5 flex flex-wrap gap-1">
              {QUICK_LOCATIONS.map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => setLocation(loc)}
                  className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[10px] text-slate-700 dark:text-slate-300 transition-colors"
                >
                  {loc}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Ausbilder
              </label>
              {rpUser && (
                <button
                  type="button"
                  onClick={fillSelfAsInstructor}
                  className="text-[11px] text-red-600 dark:text-red-400 hover:underline font-medium"
                >
                  Mich eintragen
                </button>
              )}
            </div>
            <input
              type="text"
              maxLength={80}
              value={instructor}
              onChange={(e) => setInstructor(e.target.value)}
              placeholder="z. B. SG 1 Ausbilderteam"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Teilnehmer
            </label>
            <input
              type="text"
              maxLength={160}
              value={participants}
              onChange={(e) => setParticipants(e.target.value)}
              placeholder="z. B. Alle / B1-Anwärter / max. 10"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Infos
          </label>
          <input
            type="text"
            maxLength={240}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="z. B. Bitte 10 Minuten vor Beginn in Dienstkleidung im Ausbildungsraum 1 einfinden."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
          />
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
                className="rounded border-slate-300 text-red-600 focus:ring-red-500"
              />
              <span>Termin ganz vorne im Ticker anpinnen</span>
            </label>
            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
              {notes.length}/240
            </span>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="submit"
            disabled={saving || title.trim().length < 2}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-50 text-xs font-semibold text-white transition-colors"
          >
            {editingId ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>
              {saving
                ? 'Speichert...'
                : editingId
                ? 'Änderungen speichern'
                : 'Termin auf Anmeldeseite veröffentlichen'}
            </span>
          </button>
        </div>
      </form>

      {/* Liste aller Termine */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Eingetragene Ausbildungstermine ({filteredItems.length})
          </h2>
          <div className="flex items-center gap-1.5">
            {(
              [
                ['all', 'Alle'],
                ['active', 'Sichtbar'],
                ['hidden', 'Ausgeblendet'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                  statusFilter === key
                    ? 'border-red-500 bg-red-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {loading && ticker.items.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Termine werden geladen…
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Noch keine Ausbildungstermine in dieser Ansicht vorhanden.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredItems.map((entry) => {
              const dept = DEPARTMENT_META[entry.department] || DEPARTMENT_META.bf;
              const relTag = getRelativeDayTag(entry.date);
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
                      {entry.pinned && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-amber-400/60 bg-amber-50 dark:bg-amber-950/50 font-mono text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                          <Pin className="w-3 h-3" />
                          <span>Angepinnt</span>
                        </span>
                      )}
                      {relTag && (
                        <span
                          className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold ${relTag.className}`}
                        >
                          {relTag.label}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        <Calendar className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                        <span>{formatGermanTrainingDate(entry.date)}</span>
                        {entry.time && (
                          <>
                            <span className="text-slate-400">·</span>
                            <span>{entry.time}</span>
                          </>
                        )}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded border font-mono text-[10px] font-semibold ${dept.badgeClass}`}
                      >
                        {dept.shortLabel}
                      </span>
                      {!entry.isActive && (
                        <span className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 font-mono text-[10px] text-slate-600 dark:text-slate-400">
                          Ausgeblendet
                        </span>
                      )}
                    </div>

                    <div className="text-sm font-bold text-slate-950 dark:text-white">
                      {entry.title}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-400">
                      {entry.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          <span>{entry.location}</span>
                        </span>
                      )}
                      {entry.instructor && (
                        <span className="inline-flex items-center gap-1">
                          <User className="w-3 h-3" />
                          <span>Ausbilder: {entry.instructor}</span>
                        </span>
                      )}
                      {entry.participants && (
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3" />
                          <span>Teilnehmer: {entry.participants}</span>
                        </span>
                      )}
                      <span className="font-mono text-slate-500 dark:text-slate-400">
                        Eingetragen von {entry.authorRank ? `${entry.authorRank} ` : ''}
                        {entry.authorName}
                      </span>
                    </div>

                    {entry.notes && (
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        {entry.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handlePatch(entry.id, { pinned: !entry.pinned })}
                      title={entry.pinned ? 'Anpinnen lösen' : 'Ganz oben anpinnen'}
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
                      onClick={() => void handlePatch(entry.id, { isActive: !entry.isActive })}
                      title={
                        entry.isActive
                          ? 'Auf Anmeldeseite ausblenden'
                          : 'Auf Anmeldeseite einblenden'
                      }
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
                      onClick={() => void handleDelete(entry.id)}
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

// ============================================================================
// 3. Kompaktes Schreibpanel direkt in der linken Taskleiste (unter Wache & Fahrzeuge)
//    Sichtbar nur für Inhaber, Superadmins, Admins & Mitarbeiter SG 1–3
// ============================================================================

interface SidebarTrainingTickerComposerProps {
  rpToken: string;
  rpUser: RpUser | null;
  portalVariant?: 'bf' | 'ukk';
  onOpenManager?: () => void;
}

export const SidebarTrainingTickerComposer: React.FC<SidebarTrainingTickerComposerProps> = ({
  rpToken,
  rpUser,
  portalVariant = 'bf',
  onOpenManager,
}) => {
  const [open, setOpen] = useState(true);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(getTodayIsoDate());
  const [time, setTime] = useState('');
  const [location, setLocation] = useState('');
  const [instructor, setInstructor] = useState('');
  const [participants, setParticipants] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (title.trim().length < 2) {
      setError('Bitte Name der Ausbildung eingeben.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
      setError('Bitte ein gültiges Datum wählen.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/training-ticker', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({
          title: title.trim(),
          date: date.trim(),
          time: time.trim(),
          location: location.trim(),
          instructor: instructor.trim(),
          participants: participants.trim(),
          notes: notes.trim(),
          department: portalVariant === 'ukk' ? 'ukk' : 'bf',
          pinned: false,
          isActive: true,
        }),
      });
      const data = (await res.json()) as { entry?: TrainingTickerEntry; error?: string };
      if (!res.ok || !data.entry) {
        setError(data.error || 'Termin konnte nicht gespeichert werden.');
        return;
      }

      setTitle('');
      setTime('');
      setLocation('');
      setInstructor('');
      setParticipants('');
      setNotes('');
      setSuccessMsg('Termin im Anmelde-Ticker veröffentlicht.');
      window.setTimeout(() => setSuccessMsg(null), 3500);
    } catch {
      setError('Verbindungsfehler beim Speichern.');
    } finally {
      setSaving(false);
    }
  };

  const fillSelf = () => {
    if (!rpUser) return;
    const label = rpUser.rank ? `${rpUser.rank} ${rpUser.rpName}` : rpUser.rpName;
    setInstructor(label.trim().slice(0, 80));
  };

  const inputClass =
    'w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-[11px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-amber-500';
  const labelClass =
    'block text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400 mb-0.5';

  return (
    <div className="mt-4 rounded-xl border border-amber-500/35 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/70 overflow-hidden">
      <div className="px-2.5 py-2 flex items-center justify-between gap-1.5 bg-slate-100/80 dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="flex items-center gap-1.5 min-w-0 text-left group"
        >
          <CalendarClock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
          <span className="text-[11px] font-semibold text-slate-900 dark:text-white truncate group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
            Termin eintragen
          </span>
          {open ? (
            <ChevronUp className="w-3 h-3 text-slate-500 shrink-0" />
          ) : (
            <ChevronDown className="w-3 h-3 text-slate-500 shrink-0" />
          )}
        </button>

        {onOpenManager && (
          <button
            type="button"
            onClick={onOpenManager}
            title="Alle Termine verwalten & bearbeiten"
            className="text-[10px] font-medium text-amber-700 dark:text-amber-400 hover:underline shrink-0"
          >
            Alle
          </button>
        )}
      </div>

      {open && (
        <form onSubmit={(e) => void handleSubmit(e)} className="p-2.5 space-y-2">
          {error && (
            <div className="rounded-md border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/60 px-2 py-1 text-[10px] text-red-800 dark:text-red-200 leading-snug">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="rounded-md border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-1 text-[10px] text-emerald-800 dark:text-emerald-200 leading-snug">
              {successMsg}
            </div>
          )}

          <div>
            <label className={labelClass}>
              Name der Ausbildung <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="z. B. Atemschutz / DLK"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>
              Datum <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={`${inputClass} font-mono`}
            />
          </div>

          <div>
            <label className={labelClass}>Uhrzeit</label>
            <input
              type="text"
              maxLength={24}
              value={time}
              onChange={(e) => setTime(e.target.value)}
              placeholder="z. B. 19:00 Uhr"
              className={`${inputClass} font-mono`}
            />
          </div>

          <div>
            <label className={labelClass}>Ort</label>
            <input
              type="text"
              maxLength={80}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="z. B. Ausbildungsraum 1"
              className={inputClass}
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-1 mb-0.5">
              <label className="text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Ausbilder
              </label>
              {rpUser && (
                <button
                  type="button"
                  onClick={fillSelf}
                  className="text-[10px] font-medium text-amber-700 dark:text-amber-400 hover:underline"
                >
                  Ich
                </button>
              )}
            </div>
            <input
              type="text"
              maxLength={80}
              value={instructor}
              onChange={(e) => setInstructor(e.target.value)}
              placeholder="Name / Dienstgrad"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Teilnehmer</label>
            <input
              type="text"
              maxLength={160}
              value={participants}
              onChange={(e) => setParticipants(e.target.value)}
              placeholder="z. B. Alle / B1 / max. 10"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Infos</label>
            <textarea
              rows={2}
              maxLength={240}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Weitere Hinweise..."
              className={`${inputClass} resize-none`}
            />
          </div>

          <button
            type="submit"
            disabled={saving || title.trim().length < 2}
            className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[11px] font-semibold text-slate-950 transition-colors"
          >
            <Send className="w-3 h-3" />
            <span>{saving ? 'Speichert...' : 'Termin veröffentlichen'}</span>
          </button>
        </form>
      )}
    </div>
  );
};
