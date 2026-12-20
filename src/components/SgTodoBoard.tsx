import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  ClipboardList,
  Plus,
  Trash2,
} from 'lucide-react';
import type { RpUser } from './RpLoginModal';
import { isAdminOrHigher } from '../types/sg1AndExams';

export type TodoDepartment = 'sg1' | 'sg2' | 'sg3';
export type TodoPriority = 'normal' | 'high';

export interface SgTodoItem {
  id: string;
  department: TodoDepartment;
  title: string;
  priority: TodoPriority;
  done: boolean;
  createdById: string;
  createdByName: string;
  createdAt: string;
  completedByName?: string;
  completedAt?: string;
}

interface SgTodoBoardProps {
  rpToken: string;
  rpUser: RpUser;
  refreshSignal?: number;
}

interface DepartmentMeta {
  id: TodoDepartment;
  shortTitle: string;
  subtitle: string;
  accentBorder: string;
  accentHeaderBg: string;
  accentBadge: string;
  accentRing: string;
  accentButton: string;
}

const DEPARTMENTS: DepartmentMeta[] = [
  {
    id: 'sg1',
    shortTitle: 'Sachgebiet 1',
    subtitle: 'Feuerwehrschule & Ausbildung',
    accentBorder: 'border-amber-300/80 dark:border-amber-800/70',
    accentHeaderBg: 'bg-amber-50/70 dark:bg-amber-950/30',
    accentBadge: 'bg-amber-500/15 text-amber-800 dark:text-amber-200 border-amber-500/35',
    accentRing: 'focus:ring-amber-500',
    accentButton: 'bg-amber-500 hover:bg-amber-400 text-slate-950',
  },
  {
    id: 'sg2',
    shortTitle: 'Sachgebiet 2',
    subtitle: 'Personal & Verwaltung',
    accentBorder: 'border-sky-300/80 dark:border-sky-800/70',
    accentHeaderBg: 'bg-sky-50/70 dark:bg-sky-950/30',
    accentBadge: 'bg-sky-500/15 text-sky-800 dark:text-sky-200 border-sky-500/35',
    accentRing: 'focus:ring-sky-500',
    accentButton: 'bg-sky-600 hover:bg-sky-500 text-white',
  },
  {
    id: 'sg3',
    shortTitle: 'Sachgebiet 3',
    subtitle: 'Rettungsdienst & Einsatz',
    accentBorder: 'border-rose-300/80 dark:border-rose-800/70',
    accentHeaderBg: 'bg-rose-50/70 dark:bg-rose-950/30',
    accentBadge: 'bg-rose-500/15 text-rose-800 dark:text-rose-200 border-rose-500/35',
    accentRing: 'focus:ring-rose-500',
    accentButton: 'bg-rose-600 hover:bg-rose-500 text-white',
  },
];

function formatShortTimeDe(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  return d.toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
  });
}

export const SgTodoBoard: React.FC<SgTodoBoardProps> = ({
  rpToken,
  rpUser,
  refreshSignal = 0,
}) => {
  const [items, setItems] = useState<SgTodoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCompleted, setShowCompleted] = useState(true);
  const [drafts, setDrafts] = useState<Record<TodoDepartment, string>>({
    sg1: '',
    sg2: '',
    sg3: '',
  });
  const [priorities, setPriorities] = useState<Record<TodoDepartment, TodoPriority>>({
    sg1: 'normal',
    sg2: 'normal',
    sg3: 'normal',
  });
  const [savingDept, setSavingDept] = useState<TodoDepartment | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const canManageDepartment = useCallback(
    (dept: TodoDepartment): boolean => {
      if (isAdminOrHigher(rpUser.role)) return true;
      return rpUser.role === dept || Boolean(rpUser.sgMemberships?.includes(dept));
    },
    [rpUser.role, rpUser.sgMemberships]
  );

  const loadTodos = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetch('/api/sg-todos', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${rpToken}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as { items?: SgTodoItem[] };
        if (Array.isArray(data.items)) {
          setItems(data.items);
          setError(null);
        }
      } catch {
        if (!silent) setError('ToDo-Liste konnte nicht geladen werden.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [rpToken]
  );

  useEffect(() => {
    void loadTodos(false);
  }, [loadTodos]);

  useEffect(() => {
    if (refreshSignal > 0) {
      void loadTodos(true);
    }
  }, [refreshSignal, loadTodos]);

  const handleAdd = async (e: React.FormEvent, dept: TodoDepartment) => {
    e.preventDefault();
    const title = (drafts[dept] || '').trim();
    if (!title) return;
    setSavingDept(dept);
    setError(null);
    try {
      const res = await fetch('/api/sg-todos', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({
          department: dept,
          title,
          priority: priorities[dept],
        }),
      });
      const data = (await res.json()) as { items?: SgTodoItem[]; error?: string };
      if (!res.ok || !Array.isArray(data.items)) {
        setError(data.error || 'Aufgabe konnte nicht angelegt werden.');
        return;
      }
      setItems(data.items);
      setDrafts((prev) => ({ ...prev, [dept]: '' }));
      setPriorities((prev) => ({ ...prev, [dept]: 'normal' }));
    } catch {
      setError('Netzwerkfehler beim Anlegen der Aufgabe.');
    } finally {
      setSavingDept(null);
    }
  };

  const handleToggle = async (item: SgTodoItem) => {
    setBusyId(item.id);
    setError(null);
    try {
      const res = await fetch(`/api/sg-todos/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({ done: !item.done }),
      });
      const data = (await res.json()) as { items?: SgTodoItem[]; error?: string };
      if (!res.ok || !Array.isArray(data.items)) {
        setError(data.error || 'Status konnte nicht aktualisiert werden.');
        return;
      }
      setItems(data.items);
    } catch {
      setError('Netzwerkfehler beim Aktualisieren.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: SgTodoItem) => {
    setBusyId(item.id);
    setError(null);
    try {
      const res = await fetch(`/api/sg-todos/${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json()) as { items?: SgTodoItem[]; error?: string };
      if (!res.ok || !Array.isArray(data.items)) {
        setError(data.error || 'Aufgabe konnte nicht gelöscht werden.');
        return;
      }
      setItems(data.items);
    } catch {
      setError('Netzwerkfehler beim Löschen.');
    } finally {
      setBusyId(null);
    }
  };

  const openTotal = useMemo(() => items.filter((it) => !it.done).length, [items]);
  const doneTotal = useMemo(() => items.filter((it) => it.done).length, [items]);

  return (
    <section
      aria-label="ToDo-Liste Sachgebiete 1 bis 3"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-950/60">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/35 flex items-center justify-center shrink-0">
            <ClipboardList className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-tight">
              ToDo-Liste · Sachgebiet 1, 2 &amp; 3
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {openTotal} offen · {doneTotal} erledigt
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowCompleted((v) => !v)}
          className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300 transition-colors"
        >
          {showCompleted ? 'Erledigte ausblenden' : `Erledigte anzeigen (${doneTotal})`}
        </button>
      </div>

      {error && (
        <div className="mx-4 mt-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-800 dark:text-red-200">
          {error}
        </div>
      )}

      {/* 3-Spalten-Board: SG 1, SG 2, SG 3 */}
      <div className="p-3.5 grid grid-cols-1 lg:grid-cols-3 gap-3.5 items-start">
        {DEPARTMENTS.map((dept) => {
          const canEdit = canManageDepartment(dept.id);
          const deptItems = items
            .filter((it) => it.department === dept.id)
            .filter((it) => (showCompleted ? true : !it.done))
            .sort((a, b) => {
              if (a.done !== b.done) return a.done ? 1 : -1;
              if (a.priority !== b.priority) return a.priority === 'high' ? -1 : 1;
              return b.createdAt.localeCompare(a.createdAt);
            });
          const openCount = items.filter((it) => it.department === dept.id && !it.done).length;

          return (
            <div
              key={dept.id}
              className={`rounded-lg border ${dept.accentBorder} bg-slate-50/40 dark:bg-slate-950/40 flex flex-col overflow-hidden`}
            >
              <div
                className={`px-3.5 py-2.5 border-b ${dept.accentBorder} ${dept.accentHeaderBg} flex items-center justify-between gap-2`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                    {dept.shortTitle}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                    {dept.subtitle}
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded border text-[10px] font-mono font-semibold shrink-0 ${dept.accentBadge}`}
                >
                  {openCount} offen
                </span>
              </div>

              {canEdit && (
                <form
                  onSubmit={(e) => void handleAdd(e, dept.id)}
                  className="p-2.5 border-b border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 space-y-2"
                >
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      maxLength={180}
                      value={drafts[dept.id]}
                      onChange={(e) =>
                        setDrafts((prev) => ({ ...prev, [dept.id]: e.target.value }))
                      }
                      placeholder={`Neue Aufgabe für ${dept.shortTitle}...`}
                      className={`flex-1 min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 ${dept.accentRing}`}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setPriorities((prev) => ({
                          ...prev,
                          [dept.id]: prev[dept.id] === 'high' ? 'normal' : 'high',
                        }))
                      }
                      title="Priorität umschalten (Normal / Dringend)"
                      className={`px-2 py-1.5 rounded-md border text-[10px] font-mono font-bold transition-colors shrink-0 ${
                        priorities[dept.id] === 'high'
                          ? 'border-red-500 bg-red-500/15 text-red-700 dark:text-red-300'
                          : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      {priorities[dept.id] === 'high' ? 'PRIO' : 'Norm'}
                    </button>
                    <button
                      type="submit"
                      disabled={savingDept === dept.id || !drafts[dept.id].trim()}
                      className={`inline-flex items-center justify-center p-1.5 rounded-md disabled:opacity-40 transition-colors shrink-0 ${dept.accentButton}`}
                      aria-label={`Aufgabe zu ${dept.shortTitle} hinzufügen`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </form>
              )}

              <div className="p-2 space-y-1.5 max-h-64 overflow-y-auto">
                {loading ? (
                  <div className="px-2 py-4 text-center text-[11px] text-slate-500">
                    Lade Aufgaben...
                  </div>
                ) : deptItems.length === 0 ? (
                  <div className="px-2 py-4 text-center text-[11px] text-slate-500">
                    Keine offenen Aufgaben in {dept.shortTitle}.
                  </div>
                ) : (
                  deptItems.map((item) => {
                    const isBusy = busyId === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`group flex items-start gap-2 rounded-md border px-2.5 py-2 transition-colors ${
                          item.done
                            ? 'border-slate-200/70 dark:border-slate-800/70 bg-slate-100/60 dark:bg-slate-900/40 opacity-75'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                        }`}
                      >
                        <button
                          type="button"
                          disabled={!canEdit || isBusy}
                          onClick={() => void handleToggle(item)}
                          className="mt-0.5 shrink-0 text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 disabled:cursor-default disabled:hover:text-slate-500 transition-colors"
                          aria-label={item.done ? 'Als offen markieren' : 'Als erledigt markieren'}
                        >
                          {item.done ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Circle className="w-4 h-4" />
                          )}
                        </button>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-start gap-1.5 flex-wrap">
                            {item.priority === 'high' && !item.done && (
                              <span className="px-1.5 py-0.2 rounded bg-red-500/15 border border-red-500/35 text-[9px] font-mono font-bold text-red-700 dark:text-red-300 uppercase">
                                Dringend
                              </span>
                            )}
                            <span
                              className={`text-xs leading-snug break-words ${
                                item.done
                                  ? 'line-through text-slate-500 dark:text-slate-400'
                                  : 'text-slate-900 dark:text-slate-100 font-medium'
                              }`}
                            >
                              {item.title}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {item.done && item.completedByName
                              ? `Erledigt von ${item.completedByName}${item.completedAt ? ` · ${formatShortTimeDe(item.completedAt)}` : ''}`
                              : `${item.createdByName}${item.createdAt ? ` · ${formatShortTimeDe(item.createdAt)}` : ''}`}
                          </div>
                        </div>

                        {canEdit && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDelete(item)}
                            className="p-1 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 opacity-70 group-hover:opacity-100 transition-colors shrink-0"
                            aria-label="Aufgabe löschen"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
