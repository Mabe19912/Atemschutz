import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileArchive,
  FileDown,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  hasExamArchiveAccess,
  type ExamArchiveEntry,
  type ExamArchiveResult,
} from '../types/sg1AndExams';
import { downloadExamProtocolPdf } from '../utils/examPdfExport';
import type { DutyUser, RpUser } from './RpLoginModal';

interface ExamArchiveViewProps {
  rpToken: string;
  rpUser: RpUser;
  registeredUsers?: DutyUser[];
  refreshSignal?: number;
}

function getResultLabel(result: ExamArchiveResult): string {
  if (result === 'passed') return 'Bestanden';
  if (result === 'failed') return 'Nicht bestanden';
  return 'In Korrektur';
}

function escapeCsvCell(raw: string): string {
  const str = String(raw ?? '').replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[;"\n,]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

function toDateInputValue(iso?: string): string {
  if (!iso) return new Date().toISOString().slice(0, 10);
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return new Date().toISOString().slice(0, 10);
  return d.toISOString().slice(0, 10);
}

function formatArchiveDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds)) return '—';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins} Min. ${secs} Sek.`;
}

function getQuestionTypeLabel(type: string): string {
  if (type === 'single_choice') return 'Einzelauswahl';
  if (type === 'multiple_choice') return 'Mehrfachauswahl';
  if (type === 'long_text') return 'Langtext (schriftlich)';
  return 'Kurzantwort (schriftlich)';
}

export const ExamArchiveView: React.FC<ExamArchiveViewProps> = ({
  rpToken,
  rpUser,
  registeredUsers = [],
  refreshSignal = 0,
}) => {
  const canAccess = hasExamArchiveAccess(rpUser.role, rpUser.rpName);

  const [entries, setEntries] = useState<ExamArchiveEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [resultFilter, setResultFilter] = useState<'all' | ExamArchiveResult>('all');
  const [examFilter, setExamFilter] = useState<string>('all');

  // Create / Edit modal state
  const [showModal, setShowModal] = useState(false);
  const [editingEntry, setEditingEntry] = useState<ExamArchiveEntry | null>(null);
  const [candidateName, setCandidateName] = useState('');
  const [candidateRank, setCandidateRank] = useState('');
  const [candidateStation, setCandidateStation] = useState('');
  const [examTitle, setExamTitle] = useState('');
  const [result, setResult] = useState<ExamArchiveResult>('passed');
  const [totalPoints, setTotalPoints] = useState('');
  const [maxPoints, setMaxPoints] = useState('');
  const [percentage, setPercentage] = useState('');
  const [examDate, setExamDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [instructorName, setInstructorName] = useState('');
  const [examinerName, setExaminerName] = useState(rpUser.rpName);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedDetailEntry, setSelectedDetailEntry] = useState<ExamArchiveEntry | null>(null);

  // In-modal correction editing (STRICTLY Inhaber & Superadmin)
  const [isEditingCorrection, setIsEditingCorrection] = useState(false);
  const [corrPointsMap, setCorrPointsMap] = useState<Record<string, string>>({});
  const [corrNotesMap, setCorrNotesMap] = useState<Record<string, string>>({});
  const [corrOverallNote, setCorrOverallNote] = useState('');
  const [corrInstructorName, setCorrInstructorName] = useState('');
  const [corrExaminerName, setCorrExaminerName] = useState('');
  const [savingCorrection, setSavingCorrection] = useState(false);
  const [corrError, setCorrError] = useState<string | null>(null);

  const loadArchive = useCallback(
    async (silent = false) => {
      if (!canAccess) return;
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/exam-archive', {
          headers: { Authorization: `Bearer ${rpToken}` },
        });
        const data = (await res.json()) as {
          entries?: ExamArchiveEntry[];
          error?: string;
        };
        if (!res.ok || !Array.isArray(data.entries)) {
          setError(data.error || 'Prüfungsablage konnte nicht geladen werden.');
          return;
        }
        setEntries(data.entries);
      } catch {
        setError('Verbindung zum Server fehlgeschlagen.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [rpToken, canAccess]
  );

  useEffect(() => {
    void loadArchive(false);
  }, [loadArchive]);

  useEffect(() => {
    if (refreshSignal > 0) {
      void loadArchive(true);
    }
  }, [refreshSignal, loadArchive]);

  const distinctExamTitles = useMemo(() => {
    const set = new Set<string>();
    for (const entry of entries) {
      if (entry.examTitle) set.add(entry.examTitle);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'de'));
  }, [entries]);

  const stats = useMemo(() => {
    let passed = 0;
    let failed = 0;
    let submitted = 0;
    for (const e of entries) {
      if (e.result === 'passed') passed += 1;
      else if (e.result === 'failed') failed += 1;
      else submitted += 1;
    }
    return { total: entries.length, passed, failed, submitted };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (resultFilter !== 'all' && entry.result !== resultFilter) return false;
      if (examFilter !== 'all' && entry.examTitle !== examFilter) return false;
      if (!q) return true;
      return (
        entry.candidateName.toLowerCase().includes(q) ||
        entry.examTitle.toLowerCase().includes(q) ||
        entry.candidateRank.toLowerCase().includes(q) ||
        (entry.instructorName || '').toLowerCase().includes(q) ||
        entry.examinerName.toLowerCase().includes(q) ||
        entry.notes.toLowerCase().includes(q)
      );
    });
  }, [entries, search, resultFilter, examFilter]);

  const openCreateModal = () => {
    setEditingEntry(null);
    setCandidateName('');
    setCandidateRank('');
    setCandidateStation('Feuerwache 2');
    setExamTitle('');
    setResult('passed');
    setTotalPoints('');
    setMaxPoints('');
    setPercentage('');
    setExamDate(new Date().toISOString().slice(0, 10));
    setInstructorName('');
    setExaminerName(rpUser.rpName);
    setNotes('');
    setError(null);
    setShowModal(true);
  };

  const openEditModal = (entry: ExamArchiveEntry) => {
    setEditingEntry(entry);
    setCandidateName(entry.candidateName);
    setCandidateRank(entry.candidateRank || '');
    setCandidateStation(entry.candidateStation || '');
    setExamTitle(entry.examTitle);
    setResult(entry.result);
    setTotalPoints(
      entry.totalPoints !== null && entry.totalPoints !== undefined ? String(entry.totalPoints) : ''
    );
    setMaxPoints(
      entry.maxPoints !== null && entry.maxPoints !== undefined ? String(entry.maxPoints) : ''
    );
    setPercentage(
      entry.percentage !== null && entry.percentage !== undefined ? String(entry.percentage) : ''
    );
    setExamDate(toDateInputValue(entry.examDate));
    setInstructorName(entry.instructorName || '');
    setExaminerName(entry.examinerName || rpUser.rpName);
    setNotes(entry.notes || '');
    setError(null);
    setShowModal(true);
  };

  const openDetailModal = (entry: ExamArchiveEntry, startEdit = false) => {
    setSelectedDetailEntry(entry);
    const ptsMap: Record<string, string> = {};
    const notesMap: Record<string, string> = {};
    for (const qr of entry.questionResults || []) {
      ptsMap[qr.questionId] =
        qr.awardedPoints !== null && qr.awardedPoints !== undefined
          ? String(qr.awardedPoints)
          : '';
      notesMap[qr.questionId] = qr.graderNote || '';
    }
    setCorrPointsMap(ptsMap);
    setCorrNotesMap(notesMap);
    setCorrOverallNote(entry.notes || '');
    setCorrInstructorName(entry.instructorName || '');
    setCorrExaminerName(entry.examinerName || rpUser.rpName);
    setCorrError(null);
    setIsEditingCorrection(startEdit && canAccess);
  };

  const liveCorrTotals = useMemo(() => {
    if (!selectedDetailEntry || !selectedDetailEntry.questionResults?.length) {
      return {
        total: selectedDetailEntry?.totalPoints ?? 0,
        max: selectedDetailEntry?.maxPoints ?? 0,
        pct: selectedDetailEntry?.percentage ?? 0,
        writtenUngradedCount: 0,
      };
    }
    let total = 0;
    let max = 0;
    let writtenUngradedCount = 0;
    for (const qr of selectedDetailEntry.questionResults) {
      const qMax = Math.max(0, Number(qr.maxPoints) || 0);
      max += qMax;
      const raw = (corrPointsMap[qr.questionId] || '').trim();
      const parsed = raw === '' ? null : Number(raw);
      const isWritten = qr.type === 'short_text' || qr.type === 'long_text';
      if (isWritten && qMax > 0 && (parsed === null || !Number.isFinite(parsed))) {
        writtenUngradedCount += 1;
      }
      if (parsed !== null && Number.isFinite(parsed)) {
        total += Math.max(0, Math.min(qMax, Math.round(parsed * 2) / 2));
      }
    }
    const roundedTotal = Math.round(total * 2) / 2;
    const pct = max > 0 ? Math.round((roundedTotal / max) * 1000) / 10 : 0;
    return { total: roundedTotal, max, pct, writtenUngradedCount };
  }, [selectedDetailEntry, corrPointsMap]);

  const handleSaveCorrection = async (targetResult: ExamArchiveResult) => {
    if (!selectedDetailEntry || !canAccess) return;
    if (
      (targetResult === 'passed' || targetResult === 'failed') &&
      liveCorrTotals.writtenUngradedCount > 0
    ) {
      setCorrError(
        `Bitte vergib für alle ${liveCorrTotals.writtenUngradedCount} schriftlichen Fragen Punkte, bevor du Bestanden oder Nicht bestanden speicherst.`
      );
      return;
    }

    setSavingCorrection(true);
    setCorrError(null);
    try {
      const questionResultsPayload = (selectedDetailEntry.questionResults || []).map((qr) => {
        const raw = (corrPointsMap[qr.questionId] || '').trim();
        const parsed = raw === '' ? null : Number(raw);
        return {
          questionId: qr.questionId,
          awardedPoints: parsed !== null && Number.isFinite(parsed) ? parsed : null,
          graderNote: (corrNotesMap[qr.questionId] || '').trim(),
        };
      });

      const res = await fetch(
        `/api/exam-archive/${encodeURIComponent(selectedDetailEntry.id)}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${rpToken}`,
          },
          body: JSON.stringify({
            result: targetResult,
            notes: corrOverallNote.trim(),
            instructorName: corrInstructorName.trim(),
            examinerName: corrExaminerName.trim() || rpUser.rpName,
            questionResults: questionResultsPayload,
          }),
        }
      );
      const data = (await res.json()) as {
        entry?: ExamArchiveEntry;
        entries?: ExamArchiveEntry[];
        error?: string;
      };
      if (!res.ok || !data.entry) {
        setCorrError(data.error || 'Korrektur konnte nicht gespeichert werden.');
        return;
      }
      if (Array.isArray(data.entries)) {
        setEntries(data.entries);
      } else {
        setEntries((prev) =>
          prev.map((item) => (item.id === data.entry!.id ? data.entry! : item))
        );
      }
      openDetailModal(data.entry, false);
      setNotice(
        `Korrektur für „${data.entry.candidateName}“ aktualisiert (${getResultLabel(data.entry.result)}). PDF steht zum Download bereit.`
      );
      window.setTimeout(() => setNotice(null), 4000);
    } catch {
      setCorrError('Netzwerkfehler beim Speichern der Korrektur.');
    } finally {
      setSavingCorrection(false);
    }
  };

  const handleCandidateSelect = (val: string) => {
    setCandidateName(val);
    const matched = registeredUsers.find(
      (u) => u.rpName.toLowerCase() === val.trim().toLowerCase()
    );
    if (matched) {
      if (matched.rank) setCandidateRank(matched.rank);
      if (matched.station) setCandidateStation(matched.station);
    }
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (candidateName.trim().length < 2 || examTitle.trim().length < 2 || instructorName.trim().length < 2) {
      setError('Bitte Teilnehmername, Prüfungsbezeichnung und Ausbilder (Pflichtfeld) eingeben.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        candidateName: candidateName.trim(),
        candidateRank: candidateRank.trim(),
        candidateStation: candidateStation.trim(),
        examTitle: examTitle.trim(),
        result,
        totalPoints: totalPoints.trim() === '' ? null : Number(totalPoints.replace(',', '.')),
        maxPoints: maxPoints.trim() === '' ? null : Number(maxPoints.replace(',', '.')),
        percentage: percentage.trim() === '' ? null : Number(percentage.replace(',', '.')),
        examDate: examDate ? new Date(`${examDate}T12:00:00`).toISOString() : new Date().toISOString(),
        instructorName: instructorName.trim(),
        examinerName: examinerName.trim() || rpUser.rpName,
        notes: notes.trim(),
      };

      const url = editingEntry
        ? `/api/exam-archive/${encodeURIComponent(editingEntry.id)}`
        : '/api/exam-archive';
      const method = editingEntry ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        entries?: ExamArchiveEntry[];
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.entries)) {
        setError(data.error || 'Eintrag konnte nicht gespeichert werden.');
        return;
      }
      setEntries(data.entries);
      setShowModal(false);
      setEditingEntry(null);
      setNotice(
        editingEntry
          ? 'Eintrag in der Prüfungsablage wurde aktualisiert.'
          : 'Abgelegte Prüfung wurde in der Prüfungsablage hinterlegt.'
      );
      window.setTimeout(() => setNotice(null), 3500);
    } catch {
      setError('Netzwerkfehler beim Speichern.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/exam-archive/${encodeURIComponent(entryId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json().catch(() => ({}))) as {
        entries?: ExamArchiveEntry[];
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || 'Eintrag konnte nicht gelöscht werden.');
        return;
      }
      if (Array.isArray(data.entries)) {
        setEntries(data.entries);
      } else {
        setEntries((prev) => prev.filter((item) => item.id !== entryId));
      }
      setConfirmDeleteId(null);
      setNotice('Eintrag wurde aus der Prüfungsablage entfernt.');
      window.setTimeout(() => setNotice(null), 3500);
    } catch {
      setError('Netzwerkfehler beim Löschen.');
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Teilnehmer',
      'Dienstgrad',
      'Wache',
      'Prüfung',
      'Datum',
      'Ergebnis',
      'Punkte',
      'Max. Punkte',
      'Prozent',
      'Ausbilder',
      'Prüfer',
      'Notiz',
    ];
    const rows = filteredEntries.map((entry) => [
      escapeCsvCell(entry.candidateName),
      escapeCsvCell(entry.candidateRank),
      escapeCsvCell(entry.candidateStation),
      escapeCsvCell(entry.examTitle),
      escapeCsvCell(new Date(entry.examDate || entry.createdAt).toLocaleDateString('de-DE')),
      escapeCsvCell(getResultLabel(entry.result)),
      escapeCsvCell(
        entry.totalPoints !== null && entry.totalPoints !== undefined
          ? String(entry.totalPoints)
          : ''
      ),
      escapeCsvCell(
        entry.maxPoints !== null && entry.maxPoints !== undefined ? String(entry.maxPoints) : ''
      ),
      escapeCsvCell(
        entry.percentage !== null && entry.percentage !== undefined ? `${entry.percentage}%` : ''
      ),
      escapeCsvCell(entry.instructorName || ''),
      escapeCsvCell(entry.examinerName),
      escapeCsvCell(entry.notes),
    ]);
    const csvContent = '\uFEFF' + [header.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pruefungsablage-bf-koeln-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (!canAccess) {
    return (
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 p-8 text-center">
        <FileArchive className="mx-auto mb-3 h-9 w-9 text-slate-600" />
        <h2 className="font-['Outfit'] text-lg font-bold text-white">Zugriff verweigert</h2>
        <p className="mt-1 text-xs text-slate-400">
          Die Prüfungsablage ist ausschließlich für Inhaber, Superadmins und gesondert freigegebene Personen zugänglich.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {/* Kopfzeile */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <FileArchive className="h-5 w-5 shrink-0 text-amber-400" />
              <h2 className="font-['Outfit'] text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                Prüfungsablage
              </h2>
            </div>
            <p className="mt-1 text-sm text-slate-400">
              Zentrale Dokumentation aller abgelegten Prüfungen mit Namen und Ergebnis · Für Inhaber, Superadmins &amp; freigegebene Berechtigte
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadArchive(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Aktualisieren
            </button>

            <button
              type="button"
              disabled={filteredEntries.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
              CSV-Export
            </button>

            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Prüfung eintragen
            </button>
          </div>
        </div>

        {/* Kompakte Kennzahlen */}
        <div className="grid grid-cols-2 gap-3 border-t border-slate-200 dark:border-slate-800 pt-4 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 px-4 py-3">
            <div className="text-xs text-slate-600 dark:text-slate-400">Abgelegte Prüfungen</div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
              {stats.total}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 px-4 py-3">
            <div className="text-xs text-slate-600 dark:text-slate-400">Bestanden</div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {stats.passed}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 px-4 py-3">
            <div className="text-xs text-slate-600 dark:text-slate-400">Nicht bestanden</div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-red-600 dark:text-red-400">
              {stats.failed}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 px-4 py-3">
            <div className="text-xs text-slate-600 dark:text-slate-400">In Korrektur</div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-amber-700 dark:text-amber-300">
              {stats.submitted}
            </div>
          </div>
        </div>

        {error && !showModal && (
          <div className="rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-lg border border-emerald-300 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
            {notice}
          </div>
        )}
      </section>

      {/* Filter & Tabelle */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/85 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Name, Prüfung, Ausbilder, Prüfer…"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-1.5 pl-8 pr-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>

            {distinctExamTitles.length > 1 && (
              <select
                value={examFilter}
                onChange={(e) => setExamFilter(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
              >
                <option value="all">Alle Prüfungen</option>
                {distinctExamTitles.map((title) => (
                  <option key={title} value={title}>
                    {title}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-0.5 self-start lg:self-auto">
            {(['all', 'passed', 'failed', 'submitted'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setResultFilter(st)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  resultFilter === st
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {st === 'all'
                  ? 'Alle'
                  : st === 'passed'
                  ? 'Bestanden'
                  : st === 'failed'
                  ? 'Nicht best.'
                  : 'Offen'}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">
            Prüfungsablage wird geladen…
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <FileArchive className="mx-auto h-8 w-8 text-slate-600" />
            <div className="text-sm font-semibold text-white">
              {entries.length === 0
                ? 'Noch keine Prüfungen in der Ablage hinterlegt'
                : 'Keine Einträge für den aktuellen Filter gefunden'}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              Alle online abgelegten Prüfungen erscheinen hier automatisch nach Abgabe und Auswertung. Zusätzlich kannst du mündliche, praktische oder externe Prüfungen manuell eintragen.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 text-slate-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Teilnehmer</th>
                  <th className="px-4 py-3 font-medium">Prüfung / Lehrgang</th>
                  <th className="px-4 py-3 font-medium">Datum</th>
                  <th className="px-4 py-3 font-medium text-right">Punkte / %</th>
                  <th className="px-4 py-3 font-medium">Ergebnis</th>
                  <th className="px-4 py-3 font-medium">Ausbilder</th>
                  <th className="px-4 py-3 font-medium">Prüfer & Vermerk</th>
                  <th className="px-5 py-3 font-medium text-right">Aktionen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
                {filteredEntries.map((entry) => {
                  const isConfirmDel = confirmDeleteId === entry.id;
                  const hasPts =
                    entry.totalPoints !== null &&
                    entry.totalPoints !== undefined &&
                    entry.maxPoints !== null &&
                    entry.maxPoints !== undefined;
                  const hasPct = entry.percentage !== null && entry.percentage !== undefined;
                  return (
                    <tr key={entry.id} className="hover:bg-slate-100/70 dark:hover:bg-slate-800/30">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-slate-900 dark:text-white">{entry.candidateName}</div>
                        {(entry.candidateRank || entry.candidateStation) && (
                          <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                            {[entry.candidateRank, entry.candidateStation]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-slate-900 dark:text-slate-100">{entry.examTitle}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {entry.source === 'exam_submission'
                            ? 'Online-Prüfung'
                            : 'Manueller Eintrag'}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {new Date(entry.examDate || entry.createdAt).toLocaleDateString('de-DE', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                        {hasPts ? (
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {entry.totalPoints} / {entry.maxPoints}
                          </div>
                        ) : (
                          <div className="text-slate-500">—</div>
                        )}
                        {hasPct && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-400">{entry.percentage} %</div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 font-semibold ${
                            entry.result === 'passed'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : entry.result === 'failed'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {entry.result === 'passed' ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          ) : entry.result === 'failed' ? (
                            <XCircle className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          )}
                          <span>{getResultLabel(entry.result)}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {entry.instructorName || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 max-w-xs">
                        <div className="text-slate-700 dark:text-slate-200">{entry.examinerName || '—'}</div>
                        {entry.notes && (
                          <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">
                            {entry.notes}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openDetailModal(entry, false)}
                            aria-label={`Alle Ergebnisse von ${entry.candidateName} anzeigen`}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 whitespace-nowrap shrink-0"
                          >
                            <Eye className="h-3 w-3" />
                            Ergebnisse{entry.questionResults?.length ? ` (${entry.questionResults.length})` : ''}
                          </button>

                          {(entry.result === 'passed' || entry.result === 'failed') && (
                            <button
                              type="button"
                              onClick={() => downloadExamProtocolPdf(entry)}
                              aria-label={`Prüfung von ${entry.candidateName} als PDF herunterladen`}
                              title="Vollständiges Prüfungsprotokoll als PDF herunterladen"
                              className="inline-flex items-center gap-1 rounded-lg border border-red-300 dark:border-red-700/60 bg-red-50 dark:bg-red-950/40 px-2.5 py-1.5 text-[11px] font-semibold text-red-800 dark:text-red-200 hover:bg-red-100 dark:hover:bg-red-900/60 whitespace-nowrap shrink-0"
                            >
                              <FileDown className="h-3 w-3" />
                              PDF
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => openEditModal(entry)}
                            aria-label={`Eintrag für ${entry.candidateName} bearbeiten`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-[11px] font-medium text-slate-800 dark:text-slate-200 hover:border-amber-600/60 hover:text-slate-950 dark:hover:text-white whitespace-nowrap shrink-0"
                          >
                            <Pencil className="h-3 w-3" />
                            Bearbeiten
                          </button>

                          {isConfirmDel ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleDeleteEntry(entry.id)}
                                className="rounded-lg bg-red-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-red-500"
                              >
                                Löschen
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-[11px] text-slate-700 dark:text-slate-300"
                              >
                                Nein
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(entry.id)}
                              aria-label={`Eintrag für ${entry.candidateName} löschen`}
                              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-1.5 text-slate-600 dark:text-slate-400 hover:border-red-800/60 hover:bg-red-100 dark:hover:bg-red-950/40 hover:text-red-500 dark:hover:text-red-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal: Prüfung manuell eintragen / bearbeiten */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto">
          <div className="flex max-h-[92vh] w-full max-w-xl flex-col rounded-xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden my-auto">
            <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
              <div>
                <h3 className="font-['Outfit'] text-lg font-bold text-white">
                  {editingEntry
                    ? 'Prüfungseintrag bearbeiten'
                    : 'Abgelegte Prüfung in Ablage eintragen'}
                </h3>
                <p className="text-xs text-slate-400">
                  Name, Lehrgang/Prüfung und Ergebnis verbindlich dokumentieren
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSaveEntry(e)}
              className="flex-1 overflow-y-auto px-6 py-5 space-y-4"
            >
              {error && (
                <div className="rounded-lg border border-red-800/70 bg-red-950/40 px-3 py-2 text-xs text-red-200">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Name des Prüflings
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    list="exam-archive-users-list"
                    value={candidateName}
                    onChange={(e) => handleCandidateSelect(e.target.value)}
                    placeholder="z. B. Max Mustermann"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
                  />
                  <datalist id="exam-archive-users-list">
                    {registeredUsers.map((u) => (
                      <option key={u.id} value={u.rpName} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Prüfung / Lehrgang
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={140}
                    value={examTitle}
                    onChange={(e) => setExamTitle(e.target.value)}
                    placeholder="z. B. Prüfung Zugführer (BF-B4)"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Dienstgrad (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={64}
                    value={candidateRank}
                    onChange={(e) => setCandidateRank(e.target.value)}
                    placeholder="z. B. Brandmeister"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Wache / Standort (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={candidateStation}
                    onChange={(e) => setCandidateStation(e.target.value)}
                    placeholder="Feuerwache 2"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Prüfungsergebnis
                  </label>
                  <select
                    value={result}
                    onChange={(e) => setResult(e.target.value as ExamArchiveResult)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
                  >
                    <option value="passed">Bestanden</option>
                    <option value="failed">Nicht bestanden</option>
                    <option value="submitted">In Korrektur / Offen</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Prüfungsdatum
                  </label>
                  <input
                    type="date"
                    value={examDate}
                    onChange={(e) => setExamDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Punkte (opt.)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    step={0.5}
                    value={totalPoints}
                    onChange={(e) => setTotalPoints(e.target.value)}
                    placeholder="z. B. 34"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm tabular-nums text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Max. Pkt. (opt.)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    step={0.5}
                    value={maxPoints}
                    onChange={(e) => setMaxPoints(e.target.value)}
                    placeholder="z. B. 40"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm tabular-nums text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Prozent (opt.)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.1}
                    value={percentage}
                    onChange={(e) => setPercentage(e.target.value)}
                    placeholder="z. B. 85"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm tabular-nums text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Ausbilder <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    list="exam-archive-users-list"
                    value={instructorName}
                    onChange={(e) => setInstructorName(e.target.value)}
                    placeholder="z. B. Florian Schuhmann"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Prüfer / Abgenommen durch
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    list="exam-archive-users-list"
                    value={examinerName}
                    onChange={(e) => setExaminerName(e.target.value)}
                    placeholder="z. B. Florian Schuhmann"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Notiz / Vermerk (optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optionale Bemerkung zum Prüfungsverlauf oder Ergebnis…"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-800 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? 'Speichert…' : 'Speichern'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Vollständige Prüfungsergebnisse ansehen & Korrektur bearbeiten (nur Inhaber & Superadmin) */}
      {selectedDetailEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto">
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden my-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-6 py-4">
              <div className="min-w-0">
                <div className="text-xs font-medium text-amber-600 dark:text-amber-400">
                  Prüfungsablage ·{' '}
                  {isEditingCorrection ? 'Korrektur bearbeiten (Inhaber / Superadmin)' : 'Vollständige Ergebnisse'}{' '}
                  · {selectedDetailEntry.examTitle}
                </div>
                <h3 className="font-['Outfit'] text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                  {selectedDetailEntry.candidateName}
                </h3>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                  {selectedDetailEntry.candidateRank && <span>{selectedDetailEntry.candidateRank}</span>}
                  {selectedDetailEntry.candidateStation && (
                    <>
                      {selectedDetailEntry.candidateRank && <span aria-hidden="true">·</span>}
                      <span>{selectedDetailEntry.candidateStation}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>
                    Datum:{' '}
                    {new Date(selectedDetailEntry.examDate || selectedDetailEntry.createdAt).toLocaleString('de-DE', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  {selectedDetailEntry.elapsedSeconds ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Dauer: {formatArchiveDuration(selectedDetailEntry.elapsedSeconds)}
                      </span>
                    </>
                  ) : null}
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right font-mono tabular-nums">
                  {isEditingCorrection && selectedDetailEntry.questionResults?.length ? (
                    <>
                      <div className="text-base font-bold text-slate-900 dark:text-white">
                        {liveCorrTotals.total} / {liveCorrTotals.max} Pkt.
                      </div>
                      <div
                        className={`text-xs font-semibold ${
                          liveCorrTotals.pct >= (selectedDetailEntry.passPercentage ?? 50)
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {liveCorrTotals.pct} % (Grenze: {selectedDetailEntry.passPercentage ?? 50} %)
                      </div>
                    </>
                  ) : (
                    <>
                      {selectedDetailEntry.totalPoints !== null &&
                      selectedDetailEntry.totalPoints !== undefined &&
                      selectedDetailEntry.maxPoints !== null &&
                      selectedDetailEntry.maxPoints !== undefined ? (
                        <div className="text-base font-bold text-slate-900 dark:text-white">
                          {selectedDetailEntry.totalPoints} / {selectedDetailEntry.maxPoints} Pkt.
                        </div>
                      ) : null}
                      <div
                        className={`text-xs font-semibold ${
                          selectedDetailEntry.result === 'passed'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : selectedDetailEntry.result === 'failed'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {getResultLabel(selectedDetailEntry.result)}
                        {selectedDetailEntry.percentage !== null &&
                        selectedDetailEntry.percentage !== undefined
                          ? ` · ${selectedDetailEntry.percentage} % (Grenze: ${selectedDetailEntry.passPercentage ?? 50} %)`
                          : ''}
                      </div>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsEditingCorrection(false);
                    setSelectedDetailEntry(null);
                  }}
                  className="rounded-lg p-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {corrError && (
                <div className="rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200">
                  {corrError}
                </div>
              )}

              {/* Metadaten-Leiste: Ausbilder, Prüfer & Quelle */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 text-xs">
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Ausbilder</div>
                  {isEditingCorrection && canAccess ? (
                    <input
                      type="text"
                      maxLength={100}
                      value={corrInstructorName}
                      onChange={(e) => setCorrInstructorName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none"
                    />
                  ) : (
                    <div className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                      {selectedDetailEntry.instructorName || '—'}
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Prüfer</div>
                  {isEditingCorrection && canAccess ? (
                    <input
                      type="text"
                      maxLength={80}
                      value={corrExaminerName}
                      onChange={(e) => setCorrExaminerName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none"
                    />
                  ) : (
                    <div className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                      {selectedDetailEntry.examinerName || 'Noch nicht ausgewertet'}
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Quelle</div>
                  <div className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                    {selectedDetailEntry.source === 'exam_submission'
                      ? 'Online-Prüfung'
                      : 'Manueller Eintrag'}
                  </div>
                </div>
              </div>

              {isEditingCorrection && canAccess ? (
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Gesamtkommentar / Vermerk
                  </label>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={corrOverallNote}
                    onChange={(e) => setCorrOverallNote(e.target.value)}
                    placeholder="Optionaler Vermerk zur Korrektur…"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-xs text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
              ) : (
                selectedDetailEntry.notes && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-4 py-3 text-xs text-slate-800 dark:text-slate-200">
                    <span className="font-semibold">Gesamtkommentar / Vermerk: </span>
                    {selectedDetailEntry.notes}
                  </div>
                )
              )}

              {/* Alle Einzelfragen & Antworten */}
              {selectedDetailEntry.questionResults && selectedDetailEntry.questionResults.length > 0 ? (
                <div className="space-y-3">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Alle Fragen & Antworten ({selectedDetailEntry.questionResults.length})
                  </div>
                  {selectedDetailEntry.questionResults.map((qr, idx) => (
                    <div
                      key={`${qr.questionId}_${idx}`}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-mono text-amber-600 dark:text-amber-400">
                              Frage {idx + 1}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{getQuestionTypeLabel(qr.type)}</span>
                          </div>
                          <h4 className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                            {qr.prompt}
                          </h4>
                        </div>

                        {qr.maxPoints > 0 && !isEditingCorrection && (
                          <span
                            className={`font-mono text-xs font-bold tabular-nums ${
                              qr.awardedPoints === null
                                ? 'text-amber-700 dark:text-amber-300'
                                : qr.awardedPoints >= qr.maxPoints
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : qr.awardedPoints > 0
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {qr.awardedPoints === null ? 'Offen' : `${qr.awardedPoints} / ${qr.maxPoints} Pkt.`}
                          </span>
                        )}
                        {qr.maxPoints > 0 && isEditingCorrection && (
                          <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                            max. {qr.maxPoints} Pkt.
                          </span>
                        )}
                      </div>

                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100">
                        <div className="mb-1 text-[11px] text-slate-500 dark:text-slate-400">
                          Antwort des Prüflings:
                        </div>
                        <p className="whitespace-pre-wrap text-sm">{qr.givenAnswer}</p>
                      </div>

                      {qr.correctAnswer && (
                        <div className="rounded-lg border border-emerald-300 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/25 px-3.5 py-2 text-xs text-emerald-800 dark:text-emerald-200">
                          <span className="font-semibold">Richtige Antwort / Musterlösung: </span>
                          {qr.correctAnswer}
                        </div>
                      )}

                      {isEditingCorrection && canAccess && qr.maxPoints > 0 ? (
                        <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:items-center">
                          <div className="flex items-center gap-2 shrink-0">
                            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                              Punkte:
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={qr.maxPoints}
                              step={0.5}
                              value={corrPointsMap[qr.questionId] ?? ''}
                              onChange={(e) =>
                                setCorrPointsMap((prev) => ({
                                  ...prev,
                                  [qr.questionId]: e.target.value,
                                }))
                              }
                              className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setCorrPointsMap((prev) => ({
                                  ...prev,
                                  [qr.questionId]: String(qr.maxPoints),
                                }))
                              }
                              className="rounded border border-emerald-300 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60"
                            >
                              Voll ({qr.maxPoints})
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setCorrPointsMap((prev) => ({
                                  ...prev,
                                  [qr.questionId]: '0',
                                }))
                              }
                              className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
                            >
                              0
                            </button>
                          </div>

                          <input
                            type="text"
                            maxLength={400}
                            value={corrNotesMap[qr.questionId] || ''}
                            onChange={(e) =>
                              setCorrNotesMap((prev) => ({
                                ...prev,
                                [qr.questionId]: e.target.value,
                              }))
                            }
                            placeholder="Optionaler Prüfer-Hinweis zu dieser Frage…"
                            className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                          />
                        </div>
                      ) : (
                        qr.graderNote && (
                          <div className="rounded-lg border border-amber-300 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/25 px-3.5 py-2 text-xs text-amber-900 dark:text-amber-200">
                            <span className="font-semibold">Prüfer-Hinweis: </span>
                            {qr.graderNote}
                          </div>
                        )
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 p-6 text-center text-xs text-slate-600 dark:text-slate-400">
                  Für diesen manuellen Eintrag liegen keine einzelnen Online-Prüfungsfragen vor.
                </div>
              )}
            </div>

            <div className="flex flex-col gap-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {isEditingCorrection
                  ? 'Korrektur-Bearbeitung exklusiv für Inhaber & Superadmin · Änderungen werden direkt synchronisiert.'
                  : 'Nur Inhaber & Superadmin können abgeschlossene Korrekturen in der Prüfungsablage bearbeiten.'}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                {isEditingCorrection && canAccess ? (
                  <>
                    <button
                      type="button"
                      disabled={savingCorrection}
                      onClick={() => openDetailModal(selectedDetailEntry, false)}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50"
                    >
                      Abbrechen
                    </button>
                    <button
                      type="button"
                      disabled={savingCorrection || liveCorrTotals.writtenUngradedCount > 0}
                      onClick={() => void handleSaveCorrection('failed')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-45"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Nicht bestanden speichern
                    </button>
                    <button
                      type="button"
                      disabled={savingCorrection || liveCorrTotals.writtenUngradedCount > 0}
                      onClick={() => void handleSaveCorrection('passed')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-45"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Bestanden speichern
                    </button>
                  </>
                ) : (
                  <>
                    {canAccess && (selectedDetailEntry.questionResults?.length ?? 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => openDetailModal(selectedDetailEntry, true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 dark:border-amber-600/70 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Korrektur bearbeiten
                      </button>
                    )}

                    {(selectedDetailEntry.result === 'passed' ||
                      selectedDetailEntry.result === 'failed') && (
                      <button
                        type="button"
                        onClick={() => downloadExamProtocolPdf(selectedDetailEntry)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500"
                      >
                        <FileDown className="h-3.5 w-3.5" />
                        Als PDF herunterladen
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setSelectedDetailEntry(null)}
                      className="rounded-lg bg-slate-200 dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-300 dark:hover:bg-slate-700"
                    >
                      Schließen
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
