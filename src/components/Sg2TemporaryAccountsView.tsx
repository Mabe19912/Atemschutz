import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Hash,
  HeartPulse,
  RefreshCw,
  Save,
  Search,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import type { ApplicantTrack, UserOrg } from './RpLoginModal';
import {
  USER_ORG_OPTIONS,
  getUserOrgBadgeClasses,
  getUserOrgLabel,
  isRdOrg,
  normalizeUserOrg,
  parseStrictUserOrg,
} from '../types/sg1AndExams';

interface Sg2AccountRow {
  id: string;
  rpName: string;
  serviceNumber: string;
  rank: string;
  station: string;
  role: string;
  org: UserOrg;
  isTemporary: boolean;
  applicantTrack?: ApplicantTrack;
  createdAt: string;
}

interface Sg2TemporaryAccountsViewProps {
  rpToken: string;
  refreshSignal?: number;
  onUsersChanged?: () => void;
}

function formatDateDe(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '—';
  return d.toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export const Sg2TemporaryAccountsView: React.FC<Sg2TemporaryAccountsViewProps> = ({
  rpToken,
  refreshSignal = 0,
  onUsersChanged,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'temporary' | 'service_numbers'>('temporary');
  const [temporaryAccounts, setTemporaryAccounts] = useState<Sg2AccountRow[]>([]);
  const [regularAccounts, setRegularAccounts] = useState<Sg2AccountRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Umwandlungs-Formular für ein temporäres Konto
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [convServiceNumber, setConvServiceNumber] = useState('');
  const [convOrg, setConvOrg] = useState<UserOrg>('bf');
  const [convRank, setConvRank] = useState('');
  const [convStation, setConvStation] = useState('Feuerwache 2');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  // Dienstnummer & Zuordnung-Bearbeitung für reguläre Mitarbeiter
  const [search, setSearch] = useState('');
  const [orgFilter, setOrgFilter] = useState<'all' | UserOrg>('all');
  const [editingNumberMap, setEditingNumberMap] = useState<Record<string, string>>({});
  const [editingOrgMap, setEditingOrgMap] = useState<Record<string, UserOrg>>({});

  const loadAccounts = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/sg2/accounts', {
          headers: { Authorization: `Bearer ${rpToken}` },
        });
        const data = (await res.json()) as {
          temporaryAccounts?: Sg2AccountRow[];
          regularAccounts?: Sg2AccountRow[];
          error?: string;
        };
        if (!res.ok) {
          setError(data.error || 'Konten konnten nicht geladen werden.');
          return;
        }
        const tempList = Array.isArray(data.temporaryAccounts) ? data.temporaryAccounts : [];
        const regList = Array.isArray(data.regularAccounts) ? data.regularAccounts : [];
        setTemporaryAccounts(tempList);
        setRegularAccounts(regList);
        setEditingNumberMap((prev) => {
          const next = { ...prev };
          for (const u of regList) {
            if (next[u.id] === undefined) {
              next[u.id] = u.serviceNumber || '';
            }
          }
          return next;
        });
        setEditingOrgMap((prev) => {
          const next = { ...prev };
          for (const u of regList) {
            if (next[u.id] === undefined) {
              next[u.id] = normalizeUserOrg(u.org);
            }
          }
          return next;
        });
      } catch {
        setError('Verbindung zum Server fehlgeschlagen.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [rpToken]
  );

  useEffect(() => {
    void loadAccounts(false);
  }, [loadAccounts]);

  useEffect(() => {
    if (refreshSignal > 0) {
      void loadAccounts(true);
    }
  }, [refreshSignal, loadAccounts]);

  const startConvert = (acc: Sg2AccountRow) => {
    setConvertingId(acc.id);
    setConfirmRemoveId(null);
    setConvServiceNumber('');
    const initialOrg = normalizeUserOrg(acc.org);
    const rd = isRdOrg(initialOrg) || acc.applicantTrack === 'rettungsdienst';
    setConvOrg(initialOrg);
    setConvRank(
      acc.rank && !acc.rank.startsWith('Bewerber (')
        ? acc.rank
        : rd
        ? 'Rettungssanitäter'
        : 'Brandmeisteranwärter'
    );
    setConvStation(
      initialOrg === 'ukk' ? 'Unfallklinikum Köln (UKK)' : 'Feuerwache 2'
    );
    setError(null);
    setNotice(null);
  };

  const handleConvertSubmit = async (e: React.FormEvent, acc: Sg2AccountRow) => {
    e.preventDefault();
    if (!convServiceNumber.trim()) {
      setError('Bitte gib eine Dienstnummer ein, um das Konto vollwertig freizuschalten.');
      return;
    }
    setBusyId(acc.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/sg2/temporary-accounts/${encodeURIComponent(acc.id)}/convert`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${rpToken}`,
          },
          body: JSON.stringify({
            serviceNumber: convServiceNumber.trim(),
            org: convOrg,
            rank: convRank.trim(),
            station: convStation.trim(),
          }),
        }
      );
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error || 'Umwandlung fehlgeschlagen.');
        return;
      }
      setConvertingId(null);
      setNotice(
        `„${acc.rpName}“ wurde mit der Dienstnummer ${convServiceNumber.trim()} erfolgreich in ein vollwertiges Mitarbeiter-Konto umgewandelt.`
      );
      await loadAccounts(true);
      onUsersChanged?.();
    } catch {
      setError('Netzwerkfehler bei der Umwandlung.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveTemporary = async (acc: Sg2AccountRow) => {
    setBusyId(acc.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/sg2/temporary-accounts/${encodeURIComponent(acc.id)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${rpToken}` },
        }
      );
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error || 'Temporäres Konto konnte nicht entfernt werden.');
        return;
      }
      setConfirmRemoveId(null);
      setNotice(`Temporäres Bewerber-Konto „${acc.rpName}“ wurde entfernt.`);
      await loadAccounts(true);
      onUsersChanged?.();
    } catch {
      setError('Netzwerkfehler beim Entfernen.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveRegularAccount = async (acc: Sg2AccountRow) => {
    const nextNumber = (editingNumberMap[acc.id] ?? acc.serviceNumber ?? '').trim();
    const currentOrg = normalizeUserOrg(acc.org);
    const nextOrg = editingOrgMap[acc.id] ?? currentOrg;
    const numberDirty = nextNumber !== (acc.serviceNumber || '').trim();
    const orgDirty = nextOrg !== currentOrg;

    if (!numberDirty && !orgDirty) return;
    if (numberDirty && nextNumber.length < 2) {
      setError(`Bitte eine gültige Dienstnummer (mind. 2 Zeichen) für ${acc.rpName} eingeben.`);
      return;
    }

    setBusyId(acc.id);
    setError(null);
    setNotice(null);
    try {
      let savedNumber = acc.serviceNumber || '';
      let savedOrg: UserOrg = currentOrg;

      if (orgDirty) {
        const resOrg = await fetch(`/api/sg2/accounts/${encodeURIComponent(acc.id)}/org`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${rpToken}`,
          },
          body: JSON.stringify({ org: nextOrg }),
        });
        const orgData = (await resOrg.json()) as {
          ok?: boolean;
          org?: UserOrg;
          error?: string;
        };
        if (!resOrg.ok) {
          setError(orgData.error || 'Zuordnung konnte nicht gespeichert werden.');
          return;
        }
        savedOrg = normalizeUserOrg(orgData.org ?? nextOrg);
      }

      if (numberDirty) {
        const resNum = await fetch(
          `/api/sg2/accounts/${encodeURIComponent(acc.id)}/service-number`,
          {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${rpToken}`,
            },
            body: JSON.stringify({ serviceNumber: nextNumber }),
          }
        );
        const numData = (await resNum.json()) as {
          ok?: boolean;
          serviceNumber?: string;
          error?: string;
        };
        if (!resNum.ok) {
          setError(numData.error || 'Dienstnummer konnte nicht gespeichert werden.');
          return;
        }
        savedNumber = numData.serviceNumber || nextNumber;
      }

      setRegularAccounts((prev) =>
        prev.map((u) =>
          u.id === acc.id ? { ...u, serviceNumber: savedNumber, org: savedOrg } : u
        )
      );
      setEditingNumberMap((prev) => ({ ...prev, [acc.id]: savedNumber }));
      setEditingOrgMap((prev) => ({ ...prev, [acc.id]: savedOrg }));

      const parts: string[] = [];
      if (orgDirty) parts.push(`Zuordnung → ${getUserOrgLabel(savedOrg)}`);
      if (numberDirty) parts.push(`Dienstnummer → ${savedNumber}`);
      setNotice(`„${acc.rpName}“ aktualisiert (${parts.join(' · ')}).`);
      onUsersChanged?.();
    } catch {
      setError('Netzwerkfehler beim Speichern der Änderungen.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateTempOrg = async (acc: Sg2AccountRow, nextOrg: UserOrg) => {
    if (normalizeUserOrg(acc.org) === nextOrg) return;
    setBusyId(acc.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/sg2/accounts/${encodeURIComponent(acc.id)}/org`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({ org: nextOrg }),
      });
      const data = (await res.json()) as { ok?: boolean; org?: UserOrg; error?: string };
      if (!res.ok) {
        setError(data.error || 'Zuordnung konnte nicht gespeichert werden.');
        return;
      }
      const savedOrg = normalizeUserOrg(data.org ?? nextOrg);
      setTemporaryAccounts((prev) =>
        prev.map((u) =>
          u.id === acc.id
            ? {
                ...u,
                org: savedOrg,
                applicantTrack: isRdOrg(savedOrg) ? 'rettungsdienst' : 'dual',
              }
            : u
        )
      );
      if (convertingId === acc.id) {
        setConvOrg(savedOrg);
      }
      setNotice(`Zuordnung für „${acc.rpName}“ auf ${getUserOrgLabel(savedOrg)} geändert.`);
      onUsersChanged?.();
    } catch {
      setError('Netzwerkfehler beim Ändern der Zuordnung.');
    } finally {
      setBusyId(null);
    }
  };

  const orgCounts = useMemo(() => {
    const counts = { all: regularAccounts.length, bf: 0, bf_rd: 0, ukk: 0 };
    for (const u of regularAccounts) {
      counts[normalizeUserOrg(u.org)] += 1;
    }
    return counts;
  }, [regularAccounts]);

  const filteredRegular = useMemo(() => {
    const q = search.trim().toLowerCase();
    return regularAccounts.filter((u) => {
      if (orgFilter !== 'all' && normalizeUserOrg(u.org) !== orgFilter) return false;
      if (!q) return true;
      return (
        u.rpName.toLowerCase().includes(q) ||
        (u.serviceNumber || '').toLowerCase().includes(q) ||
        (u.rank || '').toLowerCase().includes(q) ||
        (u.station || '').toLowerCase().includes(q) ||
        getUserOrgLabel(u.org).toLowerCase().includes(q)
      );
    });
  }, [regularAccounts, search, orgFilter]);

  return (
    <div className="space-y-6">
      {/* Kopfzeile */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400">
            <UserCheck className="w-4 h-4" />
            <span>SG 1–3 BF &amp; Leitung · Bewerber, Zuordnung &amp; Personal</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Temporäre Konten, Zuordnung &amp; Dienstnummern
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
            SG 1 BF, SG 2 BF, SG 3 BF sowie die Leitung können temporäre Bewerber-Zugänge freischalten, Dienstnummern pflegen und die Mitarbeiter-Zuordnung (Mitarbeiter BF, Mitarbeiter BF-Rettungsdienst, Mitarbeiter UKK) bearbeiten.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAccounts(false)}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Aktualisieren</span>
        </button>
      </div>

      {/* Sub-Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setActiveSubTab('temporary')}
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
            activeSubTab === 'temporary'
              ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <ClipboardCheck className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
          <span>Temporäre Konten ({temporaryAccounts.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('service_numbers')}
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
            activeSubTab === 'service_numbers'
              ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Hash className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          <span>Zuordnung &amp; Dienstnummern ({regularAccounts.length})</span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-800 dark:text-red-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {activeSubTab === 'temporary' ? (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Offene temporäre Bewerber-Zugänge ({temporaryAccounts.length})
              </h2>
            </div>
            <span className="text-[11px] text-slate-500">
              Zugriff aktuell auf Einstellungstest beschränkt
            </span>
          </div>

          {loading ? (
            <div className="p-6 text-xs text-slate-500">Lade temporäre Konten...</div>
          ) : temporaryAccounts.length === 0 ? (
            <div className="p-8 text-center space-y-1.5">
              <Users className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Aktuell keine temporären Konten vorhanden
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Sobald sich ein Bewerber über den unteren Bereich „Temporärer Zugang · Einstellungstest“ registriert, erscheint das Konto hier zur Freischaltung.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {temporaryAccounts.map((acc) => {
                const isConverting = convertingId === acc.id;
                const isConfirmingRemove = confirmRemoveId === acc.id;
                const isBusy = busyId === acc.id;
                const accOrg = normalizeUserOrg(acc.org);
                const isRdTrack =
                  acc.applicantTrack === 'rettungsdienst' ||
                  (!acc.applicantTrack && isRdOrg(accOrg));

                return (
                  <div key={acc.id} className="p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white">
                            {acc.rpName}
                          </span>
                          <span className="px-2 py-0.5 rounded border border-sky-300 dark:border-sky-700/70 bg-sky-50 dark:bg-sky-950/50 text-[10px] font-mono font-semibold text-sky-800 dark:text-sky-200">
                            TEMPORÄR · {isRdTrack ? 'TEST RETTUNGSDIENST' : 'TEST BERUFSFEUERWEHR'}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-medium ${getUserOrgBadgeClasses(
                              accOrg
                            )}`}
                          >
                            {isRdOrg(accOrg) ? (
                              <HeartPulse className="w-3 h-3" />
                            ) : (
                              <Building2 className="w-3 h-3" />
                            )}
                            <span>{getUserOrgLabel(accOrg)}</span>
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span>Angelegt am {formatDateDe(acc.createdAt)} · Noch keine Dienstnummer</span>
                          <span className="text-slate-400">·</span>
                          <label className="inline-flex items-center gap-1.5">
                            <span className="text-[11px]">Zuordnung:</span>
                            <select
                              value={accOrg}
                              disabled={isBusy}
                              onChange={(e) => {
                                const parsed = parseStrictUserOrg(e.target.value);
                                if (parsed) void handleUpdateTempOrg(acc, parsed);
                              }}
                              className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-0.5 text-[11px] text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                            >
                              {USER_ORG_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            isConverting ? setConvertingId(null) : startConvert(acc)
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white transition-colors"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>
                            {isConverting ? 'Abbrechen' : 'In vollwertiges Konto umwandeln'}
                          </span>
                        </button>

                        {isConfirmingRemove ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleRemoveTemporary(acc)}
                              className="px-3 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white"
                            >
                              Wirklich entfernen
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveId(null)}
                              className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300"
                            >
                              Abbrechen
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setConfirmRemoveId(acc.id);
                              setConvertingId(null);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-red-400 hover:text-red-600 dark:hover:text-red-400 text-xs font-medium text-slate-600 dark:text-slate-400 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Entfernen</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {isConverting && (
                      <form
                        onSubmit={(e) => void handleConvertSubmit(e, acc)}
                        className="rounded-lg border border-emerald-300/80 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 space-y-3"
                      >
                        <div className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                          Vollwertige Freischaltung für {acc.rpName}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                              Dienstnummer <span className="text-red-600">*</span>
                            </label>
                            <input
                              type="text"
                              required
                              minLength={1}
                              maxLength={24}
                              value={convServiceNumber}
                              onChange={(e) => setConvServiceNumber(e.target.value)}
                              placeholder="z. B. 1042"
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                              Zuordnung
                            </label>
                            <select
                              value={convOrg}
                              onChange={(e) => {
                                const nextOrg = normalizeUserOrg(e.target.value);
                                setConvOrg(nextOrg);
                                setConvStation(
                                  nextOrg === 'ukk'
                                    ? 'Unfallklinikum Köln (UKK)'
                                    : 'Feuerwache 2'
                                );
                              }}
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            >
                              {USER_ORG_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                              Dienstgrad
                            </label>
                            <input
                              type="text"
                              maxLength={48}
                              value={convRank}
                              onChange={(e) => setConvRank(e.target.value)}
                              placeholder="z. B. Brandmeisteranwärter"
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                              {convOrg === 'ukk' ? 'Standort UKK' : 'Wache'}
                            </label>
                            <input
                              type="text"
                              maxLength={64}
                              value={convStation}
                              onChange={(e) => setConvStation(e.target.value)}
                              placeholder={
                                convOrg === 'ukk' ? 'Unfallklinikum Köln' : 'Feuerwache 2'
                              }
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                          </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setConvertingId(null)}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300"
                          >
                            Abbrechen
                          </button>
                          <button
                            type="submit"
                            disabled={isBusy}
                            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              {isBusy ? 'Schaltet frei...' : 'Jetzt vollwertig freischalten'}
                            </span>
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Hash className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Zuordnung &amp; Dienstnummern aller Mitarbeiter ({filteredRegular.length})
                </h2>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Name, Zuordnung oder Dienstnummer..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `Alle (${orgCounts.all})` },
                  { id: 'bf', label: `Mitarbeiter BF (${orgCounts.bf})` },
                  { id: 'bf_rd', label: `Mitarbeiter BF-Rettungsdienst (${orgCounts.bf_rd})` },
                  { id: 'ukk', label: `Mitarbeiter UKK (${orgCounts.ukk})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setOrgFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                    orgFilter === tab.id
                      ? 'bg-amber-500/15 border-amber-500/50 text-amber-900 dark:text-amber-200'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/70 dark:bg-slate-950/70 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-5 py-3 font-medium">RP-Name</th>
                  <th className="px-4 py-3 font-medium">Zuordnung</th>
                  <th className="px-4 py-3 font-medium">Dienstgrad / Wache</th>
                  <th className="px-4 py-3 font-medium">Dienstnummer</th>
                  <th className="px-5 py-3 font-medium text-right">Speichern</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredRegular.map((u) => {
                  const currentOrg = normalizeUserOrg(u.org);
                  const draftOrg = editingOrgMap[u.id] ?? currentOrg;
                  const draftNumber = editingNumberMap[u.id] ?? u.serviceNumber ?? '';
                  const orgDirty = draftOrg !== currentOrg;
                  const numberDirty = draftNumber.trim() !== (u.serviceNumber || '').trim();
                  const isDirty = orgDirty || numberDirty;
                  const canSave = isDirty && (!numberDirty || draftNumber.trim().length >= 2);
                  const isBusy = busyId === u.id;

                  return (
                    <tr key={u.id} className="hover:bg-slate-100/50 dark:hover:bg-slate-800/30">
                      <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">
                        {u.rpName}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={draftOrg}
                          disabled={isBusy}
                          onChange={(e) => {
                            const parsed = parseStrictUserOrg(e.target.value);
                            if (parsed) {
                              setEditingOrgMap((prev) => ({ ...prev, [u.id]: parsed }));
                            }
                          }}
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-500 ${
                            draftOrg === 'ukk'
                              ? 'border-rose-500/50 text-rose-800 dark:text-rose-200'
                              : draftOrg === 'bf_rd'
                              ? 'border-sky-500/50 text-sky-900 dark:text-sky-200'
                              : 'border-amber-500/50 text-amber-900 dark:text-amber-200'
                          }`}
                        >
                          {USER_ORG_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value} className="text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900">
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                        {[u.rank, u.station].filter(Boolean).join(' · ') || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="text"
                          maxLength={24}
                          value={draftNumber}
                          onChange={(e) =>
                            setEditingNumberMap((prev) => ({
                              ...prev,
                              [u.id]: e.target.value,
                            }))
                          }
                          placeholder="Noch nicht hinterlegt"
                          className="w-40 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          disabled={isBusy || !canSave}
                          onClick={() => void handleSaveRegularAccount(u)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-xs font-semibold text-slate-950 transition-colors"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{isBusy ? '...' : 'Speichern'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
