import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Table2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  SG1_LIST_CATEGORIES,
  type Sg1ListRecord,
  type Sg1ListSourceType,
} from '../types/sg1AndExams';

interface Sg1ListsViewProps {
  rpToken: string;
  refreshSignal?: number;
}

function isSafeHttpsUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

function getSourceLabel(sourceType: Sg1ListSourceType): string {
  if (sourceType === 'sheets') return 'Google Tabellen';
  if (sourceType === 'docs') return 'Google Docs';
  if (sourceType === 'drive_file') return 'Google Drive';
  return 'Interne Liste';
}

function parseClientDelimitedText(raw: string): { columns: string[]; rows: string[][] } | null {
  const cleaned = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const trimmed = cleaned.trim();
  if (!trimmed) return null;

  const firstLine = trimmed.split('\n')[0] || '';
  let tabs = 0;
  let semis = 0;
  let commas = 0;
  let inQ = false;
  for (let i = 0; i < firstLine.length; i += 1) {
    const ch = firstLine[i];
    if (ch === '"') inQ = !inQ;
    else if (!inQ) {
      if (ch === '\t') tabs += 1;
      else if (ch === ';') semis += 1;
      else if (ch === ',') commas += 1;
    }
  }
  const delimiter = tabs > commas && tabs >= semis ? '\t' : semis > commas ? ';' : ',';

  const matrix: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) matrix.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) matrix.push(row);
  }
  if (matrix.length === 0) return null;

  const maxWidth = Math.min(40, Math.max(1, ...matrix.map((r) => r.length)));
  const headerRaw = matrix[0];
  const columns = Array.from({ length: maxWidth }, (_, idx) => {
    const label = (headerRaw[idx] || '').trim();
    return label || `Spalte ${idx + 1}`;
  });
  const bodyRows =
    matrix.length > 1
      ? matrix.slice(1, 1001).map((r) =>
          Array.from({ length: maxWidth }, (_, idx) => (r[idx] || '').slice(0, 1000))
        )
      : [Array.from({ length: maxWidth }, () => '')];

  return { columns, rows: bodyRows };
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[;"\n\r,]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export const Sg1ListsView: React.FC<Sg1ListsViewProps> = ({
  rpToken,
  refreshSignal = 0,
}) => {
  const [lists, setLists] = useState<Sg1ListRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  // List directory filters
  const [listSearch, setListSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Active editor state
  const [draftTitle, setDraftTitle] = useState('');
  const [draftCategory, setDraftCategory] = useState<string>(SG1_LIST_CATEGORIES[0]);
  const [draftDescription, setDraftDescription] = useState('');
  const [draftDriveUrl, setDraftDriveUrl] = useState('');
  const [draftColumns, setDraftColumns] = useState<string[]>([]);
  const [draftRows, setDraftRows] = useState<string[][]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncingDrive, setSyncingDrive] = useState(false);
  const [confirmSyncDrive, setConfirmSyncDrive] = useState(false);
  const [confirmDeleteList, setConfirmDeleteList] = useState(false);
  const [deletingList, setDeletingList] = useState(false);

  // In-table search & sort
  const [rowSearch, setRowSearch] = useState('');
  const [sortColIdx, setSortColIdx] = useState<number | null>(null);
  const [sortAsc, setSortAsc] = useState(true);

  // Create modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<string>(SG1_LIST_CATEGORIES[0]);
  const [newDescription, setNewDescription] = useState('');
  const [newDriveUrl, setNewDriveUrl] = useState('');
  const [newPastedText, setNewPastedText] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Paste / CSV import into active list modal
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteInput, setPasteInput] = useState('');
  const [pasteMode, setPasteMode] = useState<'replace' | 'append'>('replace');
  const csvFileInputRef = useRef<HTMLInputElement | null>(null);
  const createCsvFileInputRef = useRef<HTMLInputElement | null>(null);

  const isDirtyRef = useRef(isDirty);
  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);

  const hydrateDraft = useCallback((record: Sg1ListRecord | null) => {
    if (!record) {
      setDraftTitle('');
      setDraftCategory(SG1_LIST_CATEGORIES[0]);
      setDraftDescription('');
      setDraftDriveUrl('');
      setDraftColumns([]);
      setDraftRows([]);
      setIsDirty(false);
      setConfirmSyncDrive(false);
      setConfirmDeleteList(false);
      return;
    }
    setDraftTitle(record.title);
    setDraftCategory(record.category || SG1_LIST_CATEGORIES[0]);
    setDraftDescription(record.description || '');
    setDraftDriveUrl(record.driveUrl || '');
    setDraftColumns([...record.columns]);
    setDraftRows(record.rows.map((r) => [...r]));
    setIsDirty(false);
    setConfirmSyncDrive(false);
    setConfirmDeleteList(false);
  }, []);

  const loadLists = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/sg1-lists', {
          headers: { Authorization: `Bearer ${rpToken}` },
        });
        const data = (await res.json()) as {
          lists?: Sg1ListRecord[];
          error?: string;
        };
        if (!res.ok || !Array.isArray(data.lists)) {
          setError(data.error || 'SG 1 Listen konnten nicht geladen werden.');
          return;
        }
        const loaded = data.lists;
        setLists(loaded);
        setSelectedId((prevId) => {
          const match = prevId ? loaded.find((item) => item.id === prevId) : undefined;
          const nextSelected = match || loaded[0] || null;
          if (!isDirtyRef.current) {
            hydrateDraft(nextSelected);
          }
          return nextSelected ? nextSelected.id : null;
        });
      } catch {
        setError('Verbindung zum Server fehlgeschlagen.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [rpToken, hydrateDraft]
  );

  useEffect(() => {
    void loadLists(false);
  }, [loadLists]);

  useEffect(() => {
    if (refreshSignal > 0) {
      void loadLists(true);
    }
  }, [refreshSignal, loadLists]);

  const selectedList = useMemo(
    () => lists.find((item) => item.id === selectedId) || null,
    [lists, selectedId]
  );

  const handleSelectList = (record: Sg1ListRecord) => {
    setSelectedId(record.id);
    hydrateDraft(record);
    setRowSearch('');
    setSortColIdx(null);
    setWarning(null);
    setNotice(null);
    setError(null);
  };

  const handleSaveActiveList = useCallback(async () => {
    if (!selectedList) return;
    if (draftTitle.trim().length < 2) {
      setError('Der Listenname muss mindestens 2 Zeichen lang sein.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/sg1-lists/${encodeURIComponent(selectedList.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({
          title: draftTitle.trim(),
          category: draftCategory,
          description: draftDescription.trim(),
          driveUrl: draftDriveUrl.trim(),
          columns: draftColumns,
          rows: draftRows,
        }),
      });
      const data = (await res.json()) as {
        list?: Sg1ListRecord;
        lists?: Sg1ListRecord[];
        error?: string;
      };
      if (!res.ok || !data.list) {
        setError(data.error || 'Liste konnte nicht gespeichert werden.');
        return;
      }
      if (Array.isArray(data.lists)) {
        setLists(data.lists);
      }
      hydrateDraft(data.list);
      setNotice(`Änderungen an „${data.list.title}“ wurden gespeichert und für SG 1 synchronisiert.`);
    } catch {
      setError('Verbindung zum Server fehlgeschlagen.');
    } finally {
      setSaving(false);
    }
  }, [
    selectedList,
    draftTitle,
    draftCategory,
    draftDescription,
    draftDriveUrl,
    draftColumns,
    draftRows,
    rpToken,
    hydrateDraft,
  ]);

  // Ctrl+S / Cmd+S shortcut to save active list
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && selectedList && isDirtyRef.current) {
        e.preventDefault();
        void handleSaveActiveList();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedList, handleSaveActiveList]);

  const handleCreateList = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setWarning(null);
    if (newTitle.trim().length < 2) {
      setCreateError('Bitte gib einen Listennamen mit mindestens 2 Zeichen ein.');
      return;
    }
    setCreating(true);
    try {
      const res = await fetch('/api/sg1-lists', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({
          title: newTitle.trim(),
          category: newCategory,
          description: newDescription.trim(),
          driveUrl: newDriveUrl.trim(),
          pastedText: newPastedText,
        }),
      });
      const data = (await res.json()) as {
        list?: Sg1ListRecord;
        lists?: Sg1ListRecord[];
        importStatus?: 'imported' | 'warning' | 'manual';
        importWarning?: string;
        error?: string;
      };
      if (!res.ok || !data.list) {
        setCreateError(data.error || 'Liste konnte nicht angelegt werden.');
        return;
      }
      if (Array.isArray(data.lists)) {
        setLists(data.lists);
      } else {
        setLists((prev) => [data.list!, ...prev]);
      }
      setSelectedId(data.list.id);
      hydrateDraft(data.list);
      setShowCreateModal(false);
      setNewTitle('');
      setNewDescription('');
      setNewDriveUrl('');
      setNewPastedText('');
      if (data.importWarning) {
        setWarning(data.importWarning);
        setNotice(`Liste „${data.list.title}“ wurde angelegt – du kannst sie jetzt direkt in der App bearbeiten.`);
      } else if (data.importStatus === 'imported') {
        setNotice(
          `Liste „${data.list.title}“ wurde mit ${data.list.rows.length} Zeilen und ${data.list.columns.length} Spalten importiert und ist direkt bearbeitbar.`
        );
      } else {
        setNotice(`Liste „${data.list.title}“ wurde erstellt.`);
      }
    } catch {
      setCreateError('Verbindung zum Server fehlgeschlagen.');
    } finally {
      setCreating(false);
    }
  };

  const handleSyncFromDrive = async () => {
    if (!selectedList) return;
    if (!draftDriveUrl.trim()) {
      setError('Bitte hinterlege zuerst einen Google-Drive-Link für diese Liste.');
      return;
    }
    setSyncingDrive(true);
    setError(null);
    setWarning(null);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/sg1-lists/${encodeURIComponent(selectedList.id)}/sync-drive`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${rpToken}`,
          },
          body: JSON.stringify({ driveUrl: draftDriveUrl.trim() }),
        }
      );
      const data = (await res.json()) as {
        list?: Sg1ListRecord;
        lists?: Sg1ListRecord[];
        error?: string;
      };
      if (!res.ok || !data.list) {
        setWarning(data.error || 'Daten konnten nicht aus Google Drive geladen werden.');
        return;
      }
      if (Array.isArray(data.lists)) {
        setLists(data.lists);
      }
      hydrateDraft(data.list);
      setNotice(
        `Liste „${data.list.title}“ wurde aus Google Drive aktualisiert (${data.list.rows.length} Zeilen, ${data.list.columns.length} Spalten).`
      );
    } catch {
      setError('Verbindung zum Server fehlgeschlagen.');
    } finally {
      setSyncingDrive(false);
      setConfirmSyncDrive(false);
    }
  };

  const handleDeleteActiveList = async () => {
    if (!selectedList) return;
    setDeletingList(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/sg1-lists/${encodeURIComponent(selectedList.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json()) as {
        ok?: boolean;
        lists?: Sg1ListRecord[];
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || 'Liste konnte nicht gelöscht werden.');
        return;
      }
      const nextLists = Array.isArray(data.lists)
        ? data.lists
        : lists.filter((item) => item.id !== selectedList.id);
      setLists(nextLists);
      const nextSelected = nextLists[0] || null;
      setSelectedId(nextSelected ? nextSelected.id : null);
      hydrateDraft(nextSelected);
      setNotice(`Liste „${selectedList.title}“ wurde gelöscht.`);
    } catch {
      setError('Verbindung zum Server fehlgeschlagen.');
    } finally {
      setDeletingList(false);
      setConfirmDeleteList(false);
    }
  };

  // Table cell / row / column mutations
  const updateCell = (rowIdx: number, colIdx: number, value: string) => {
    setDraftRows((prev) =>
      prev.map((r, rI) =>
        rI === rowIdx ? r.map((c, cI) => (cI === colIdx ? value : c)) : r
      )
    );
    setIsDirty(true);
  };

  const updateColumnName = (colIdx: number, value: string) => {
    setDraftColumns((prev) => prev.map((c, idx) => (idx === colIdx ? value : c)));
    setIsDirty(true);
  };

  const addRow = () => {
    setDraftRows((prev) => [...prev, draftColumns.map(() => '')]);
    setIsDirty(true);
  };

  const duplicateRow = (rowIdx: number) => {
    setDraftRows((prev) => {
      const next = [...prev];
      next.splice(rowIdx + 1, 0, [...prev[rowIdx]]);
      return next;
    });
    setIsDirty(true);
  };

  const removeRow = (rowIdx: number) => {
    setDraftRows((prev) => prev.filter((_, idx) => idx !== rowIdx));
    setIsDirty(true);
  };

  const moveRow = (rowIdx: number, dir: -1 | 1) => {
    const targetIdx = rowIdx + dir;
    if (targetIdx < 0 || targetIdx >= draftRows.length) return;
    setDraftRows((prev) => {
      const next = [...prev];
      const [moved] = next.splice(rowIdx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
    setIsDirty(true);
  };

  const addColumn = () => {
    if (draftColumns.length >= 40) return;
    setDraftColumns((prev) => [...prev, `Spalte ${prev.length + 1}`]);
    setDraftRows((prev) => prev.map((r) => [...r, '']));
    setIsDirty(true);
  };

  const removeColumn = (colIdx: number) => {
    if (draftColumns.length <= 1) return;
    setDraftColumns((prev) => prev.filter((_, idx) => idx !== colIdx));
    setDraftRows((prev) => prev.map((r) => r.filter((_, idx) => idx !== colIdx)));
    if (sortColIdx === colIdx) setSortColIdx(null);
    setIsDirty(true);
  };

  const handleSortByColumn = (colIdx: number) => {
    const nextAsc = sortColIdx === colIdx ? !sortAsc : true;
    setSortColIdx(colIdx);
    setSortAsc(nextAsc);
    setDraftRows((prev) => {
      const sorted = [...prev].sort((a, b) => {
        const av = (a[colIdx] || '').trim();
        const bv = (b[colIdx] || '').trim();
        const cmp = av.localeCompare(bv, 'de-DE', { numeric: true, sensitivity: 'base' });
        return nextAsc ? cmp : -cmp;
      });
      return sorted;
    });
    setIsDirty(true);
  };

  const handleApplyPastedTable = () => {
    const parsed = parseClientDelimitedText(pasteInput);
    if (!parsed) {
      setError('Kein gültiger Tabelleninhalt erkannt. Kopiere Zellen aus Google Sheets oder Excel und füge sie ein.');
      return;
    }
    if (pasteMode === 'replace' || draftColumns.length === 0) {
      setDraftColumns(parsed.columns);
      setDraftRows(parsed.rows);
    } else {
      const colCount = Math.max(draftColumns.length, parsed.columns.length);
      const nextCols = [...draftColumns];
      while (nextCols.length < colCount) {
        nextCols.push(parsed.columns[nextCols.length] || `Spalte ${nextCols.length + 1}`);
      }
      const paddedExisting = draftRows.map((r) => {
        const copy = [...r];
        while (copy.length < colCount) copy.push('');
        return copy;
      });
      // When appending, include all lines from pasted text (header row included if matching column structure differs)
      const appendRows = [parsed.columns, ...parsed.rows].map((r) => {
        const copy = [...r];
        while (copy.length < colCount) copy.push('');
        return copy.slice(0, colCount);
      });
      setDraftColumns(nextCols);
      setDraftRows([...paddedExisting, ...appendRows]);
    }
    setIsDirty(true);
    setShowPasteModal(false);
    setPasteInput('');
    setNotice('Tabellendaten übernommen – klicke auf „Speichern“, um die Änderungen zu sichern.');
  };

  const handleCsvFileUpload = (
    file: File | undefined,
    target: 'create' | 'active'
  ) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Die Datei ist größer als 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (!text.trim()) return;
      if (target === 'create') {
        setNewPastedText(text);
        if (!newTitle.trim()) {
          setNewTitle(file.name.replace(/\.(csv|tsv|txt)$/i, '').slice(0, 100));
        }
      } else {
        setPasteInput(text);
        setShowPasteModal(true);
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleExportCsv = () => {
    if (!selectedList) return;
    const lines = [
      draftColumns.map(escapeCsvCell).join(';'),
      ...draftRows.map((r) => r.map(escapeCsvCell).join(';')),
    ];
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = (draftTitle || 'sg1-liste')
      .toLowerCase()
      .replace(/[^a-z0-9äöüß_-]+/gi, '_')
      .slice(0, 60);
    a.href = url;
    a.download = `${safeName || 'sg1-liste'}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const filteredLists = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return lists.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.updatedByName.toLowerCase().includes(q)
      );
    });
  }, [lists, listSearch, categoryFilter]);

  const visibleRowIndices = useMemo(() => {
    const q = rowSearch.trim().toLowerCase();
    return draftRows
      .map((row, idx) => ({ row, idx }))
      .filter(({ row }) => !q || row.some((cell) => cell.toLowerCase().includes(q)))
      .map(({ idx }) => idx);
  }, [draftRows, rowSearch]);

  const allCategories = useMemo(() => {
    const set = new Set<string>(SG1_LIST_CATEGORIES);
    for (const item of lists) {
      if (item.category) set.add(item.category);
    }
    return Array.from(set);
  }, [lists]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
            Sachgebiet 1 · Feuerwehrschule & Ausbildungslisten
          </div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white mt-0.5">
            SG 1 Listen (Google Drive Import & In-App-Bearbeitung)
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-3xl">
            Importiere Listen direkt über einen Google-Drive-, Google-Tabellen- oder Google-Docs-Link und bearbeite jede Zeile und Spalte live in dieser App. Alle Änderungen werden sofort für das gesamte SG 1 gespeichert.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadLists(false)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Aktualisieren</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setShowCreateModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Neue Liste / Drive-Link</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-800 dark:text-red-200 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="underline shrink-0">
            Schließen
          </button>
        </div>
      )}

      {warning && (
        <div className="rounded-lg border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/35 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-start justify-between gap-3">
          <span>{warning}</span>
          <button type="button" onClick={() => setWarning(null)} className="underline shrink-0">
            OK
          </button>
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-3">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline shrink-0">
            OK
          </button>
        </div>
      )}

      {/* Main Two-Column Layout: List Directory + In-App Spreadsheet Editor */}
      <div className="grid grid-cols-1 xl:grid-cols-[290px_minmax(0,1fr)] gap-5 items-start">
        {/* Left: Saved SG 1 Lists */}
        <aside className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden print:hidden">
          <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Table2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Gespeicherte Listen ({lists.length})</span>
              </span>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={listSearch}
                onChange={(e) => setListSearch(e.target.value)}
                placeholder="Liste suchen..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Kategorie filtern"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">Alle Kategorien</option>
              {allCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[68vh] overflow-y-auto">
            {loading ? (
              <div className="p-5 text-center text-xs text-slate-500">Lade SG 1 Listen…</div>
            ) : filteredLists.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <FileSpreadsheet className="w-7 h-7 mx-auto text-slate-400" />
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {lists.length === 0 ? 'Noch keine Listen angelegt' : 'Keine passende Liste gefunden'}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Klicke oben auf „Neue Liste / Drive-Link“, um eine Google-Drive-Tabelle oder eigene Liste hinzuzufügen.
                </p>
              </div>
            ) : (
              filteredLists.map((item) => {
                const isSelected = item.id === selectedId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectList(item)}
                    className={`w-full text-left px-3.5 py-3 transition-colors space-y-1 ${
                      isSelected
                        ? 'bg-emerald-50 dark:bg-emerald-950/35 border-l-2 border-l-emerald-500'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`text-xs font-semibold leading-snug line-clamp-2 ${
                          isSelected
                            ? 'text-emerald-900 dark:text-emerald-200'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {item.title}
                      </span>
                      {item.driveUrl && (
                        <span
                          title={getSourceLabel(item.driveSourceType)}
                          className="shrink-0 mt-0.5 text-sky-600 dark:text-sky-400"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                      <span className="font-mono">{item.category}</span>
                      <span>·</span>
                      <span className="font-mono tabular-nums">
                        {item.rows.length} Zeilen · {item.columns.length} Spalten
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      Bearbeitet: {item.updatedByName} ·{' '}
                      {new Date(item.updatedAt).toLocaleDateString('de-DE')}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right: Interactive List Editor */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden min-w-0">
          {!selectedList ? (
            <div className="p-10 text-center space-y-3">
              <FileSpreadsheet className="w-10 h-10 mx-auto text-emerald-500/80" />
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Erste SG 1 Liste aus Google Drive importieren oder neu erstellen
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                Füge einfach deinen Google-Drive- / Google-Tabellen-Link ein. Die Tabelle wird automatisch eingelesen und kann direkt hier in der App bearbeitet, erweitert, durchsucht und als CSV exportiert werden.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCreateError(null);
                  setShowCreateModal(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Liste aus Google Drive anlegen</span>
              </button>
            </div>
          ) : (
            <>
              {/* Top Metadata & Action Bar */}
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3 bg-slate-50/70 dark:bg-slate-950/40">
                <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_200px] gap-3">
                  <input
                    type="text"
                    value={draftTitle}
                    onChange={(e) => {
                      setDraftTitle(e.target.value);
                      setIsDirty(true);
                    }}
                    maxLength={120}
                    placeholder="Listenname"
                    aria-label="Listenname"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <select
                    value={draftCategory}
                    onChange={(e) => {
                      setDraftCategory(e.target.value);
                      setIsDirty(true);
                    }}
                    aria-label="Kategorie"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {allCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={draftDescription}
                    onChange={(e) => {
                      setDraftDescription(e.target.value);
                      setIsDirty(true);
                    }}
                    maxLength={400}
                    placeholder="Kurze Beschreibung oder Hinweis zur Liste (optional)"
                    aria-label="Beschreibung"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1 min-w-0">
                      <Link2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="url"
                        value={draftDriveUrl}
                        onChange={(e) => {
                          setDraftDriveUrl(e.target.value);
                          setIsDirty(true);
                        }}
                        placeholder="Google-Drive- / Sheets- / Docs-Link (https://...)"
                        aria-label="Google Drive Link"
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-2.5 py-1.5 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                    {isSafeHttpsUrl(draftDriveUrl) && (
                      <a
                        href={draftDriveUrl.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Original in Google Drive öffnen"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-300 dark:border-sky-700/60 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-xs font-medium text-sky-800 dark:text-sky-200 shrink-0 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Drive</span>
                      </a>
                    )}
                  </div>
                </div>

                {/* Primary Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 print:hidden">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={addRow}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Zeile</span>
                    </button>
                    <button
                      type="button"
                      onClick={addColumn}
                      disabled={draftColumns.length >= 40}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                      <span>Spalte</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPasteModal(true)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
                      title="Daten aus Google Sheets / Excel kopieren und hier einfügen"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span>Einfügen / CSV</span>
                    </button>
                    <input
                      ref={csvFileInputRef}
                      type="file"
                      accept=".csv,.tsv,.txt,text/csv,text/plain"
                      className="hidden"
                      onChange={(e) => {
                        handleCsvFileUpload(e.target.files?.[0], 'active');
                        e.target.value = '';
                      }}
                    />

                    {isSafeHttpsUrl(draftDriveUrl) &&
                      (confirmSyncDrive ? (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-sky-400/70 bg-sky-50 dark:bg-sky-950/50 px-2 py-1 text-[11px]">
                          <span className="text-sky-900 dark:text-sky-200">Drive neu laden?</span>
                          <button
                            type="button"
                            disabled={syncingDrive}
                            onClick={() => void handleSyncFromDrive()}
                            className="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-white font-semibold"
                          >
                            {syncingDrive ? 'Lädt…' : 'Ja'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmSyncDrive(false)}
                            className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                          >
                            Nein
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={syncingDrive}
                          onClick={() => setConfirmSyncDrive(true)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-sky-300 dark:border-sky-700/60 bg-sky-50 dark:bg-sky-950/35 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-xs font-medium text-sky-800 dark:text-sky-200 transition-colors"
                          title="Tabelle erneut aus dem verknüpften Google-Drive-Link einlesen"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${syncingDrive ? 'animate-spin' : ''}`} />
                          <span>Aus Drive neu laden</span>
                        </button>
                      ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
                      title="Als CSV-Datei für Excel / Google Sheets exportieren"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
                      title="Liste drucken"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>

                    {confirmDeleteList ? (
                      <span className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={deletingList}
                          onClick={() => void handleDeleteActiveList()}
                          className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white"
                        >
                          {deletingList ? 'Löscht…' : 'Wirklich löschen?'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteList(false)}
                          className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-300"
                        >
                          Nein
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteList(true)}
                        title="Liste löschen"
                        className="p-1.5 rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/50 text-red-700 dark:text-red-300 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={saving || !isDirty}
                      onClick={() => void handleSaveActiveList()}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        isDirty
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-default'
                      }`}
                    >
                      {isDirty ? <Save className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
                      <span>
                        {saving ? 'Speichert…' : isDirty ? 'Speichern' : 'Gespeichert'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Search within open table + meta info */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <div className="relative w-full sm:w-64 print:hidden">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={rowSearch}
                      onChange={(e) => setRowSearch(e.target.value)}
                      placeholder="In dieser Tabelle suchen..."
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-2.5 py-1 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                    <span>
                      {visibleRowIndices.length} / {draftRows.length} Zeilen · {draftColumns.length}{' '}
                      Spalten
                    </span>
                    <span>·</span>
                    <span>
                      Zuletzt: {selectedList.updatedByName} (
                      {new Date(selectedList.updatedAt).toLocaleString('de-DE', {
                        day: '2-digit',
                        month: '2-digit',
                        year: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                      )
                    </span>
                  </div>
                </div>
              </div>

              {/* Editable Spreadsheet Grid */}
              <div className="overflow-x-auto max-h-[65vh] overflow-y-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="w-10 px-2 py-2 text-center font-mono text-[10px] text-slate-500 border-r border-slate-200 dark:border-slate-800">
                        #
                      </th>
                      {draftColumns.map((col, colIdx) => (
                        <th
                          key={colIdx}
                          className="min-w-[140px] px-2 py-1.5 border-r border-slate-200 dark:border-slate-800 align-middle"
                        >
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={col}
                              onChange={(e) => updateColumnName(colIdx, e.target.value)}
                              maxLength={120}
                              aria-label={`Spaltenname ${colIdx + 1}`}
                              className="w-full bg-transparent px-1 py-0.5 rounded font-semibold text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                            <button
                              type="button"
                              onClick={() => handleSortByColumn(colIdx)}
                              title="Nach dieser Spalte sortieren"
                              className={`p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 shrink-0 print:hidden ${
                                sortColIdx === colIdx
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-slate-400'
                              }`}
                            >
                              <ArrowUpDown className="w-3 h-3" />
                            </button>
                            {draftColumns.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeColumn(colIdx)}
                                title="Spalte entfernen"
                                className="p-1 rounded hover:bg-red-100 dark:hover:bg-red-950/60 text-slate-400 hover:text-red-600 dark:hover:text-red-400 shrink-0 print:hidden"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </th>
                      ))}
                      <th className="w-24 px-2 py-2 text-right font-mono text-[10px] text-slate-500 print:hidden">
                        Zeile
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {visibleRowIndices.length === 0 ? (
                      <tr>
                        <td
                          colSpan={draftColumns.length + 2}
                          className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                        >
                          {draftRows.length === 0
                            ? 'Keine Zeilen vorhanden. Klicke auf „+ Zeile“, um Einträge hinzuzufügen.'
                            : 'Keine Zeilen passen zum Suchbegriff.'}
                        </td>
                      </tr>
                    ) : (
                      visibleRowIndices.map((rowIdx) => {
                        const row = draftRows[rowIdx];
                        return (
                          <tr
                            key={rowIdx}
                            className="group hover:bg-slate-50/80 dark:hover:bg-slate-800/35"
                          >
                            <td className="px-2 py-1 text-center font-mono text-[10px] text-slate-400 border-r border-slate-200 dark:border-slate-800 tabular-nums select-none">
                              {rowIdx + 1}
                            </td>
                            {draftColumns.map((_, colIdx) => (
                              <td
                                key={colIdx}
                                className="p-0 border-r border-slate-200 dark:border-slate-800"
                              >
                                <input
                                  type="text"
                                  value={row[colIdx] ?? ''}
                                  onChange={(e) => updateCell(rowIdx, colIdx, e.target.value)}
                                  maxLength={1000}
                                  className="w-full px-2.5 py-2 bg-transparent text-xs text-slate-900 dark:text-slate-100 focus:bg-emerald-50/60 dark:focus:bg-emerald-950/30 focus:outline-none focus:ring-1 focus:ring-inset focus:ring-emerald-500"
                                />
                              </td>
                            ))}
                            <td className="px-1.5 py-1 text-right whitespace-nowrap print:hidden">
                              <div className="inline-flex items-center gap-0.5 opacity-70 group-hover:opacity-100 transition-opacity">
                                <button
                                  type="button"
                                  disabled={rowIdx === 0}
                                  onClick={() => moveRow(rowIdx, -1)}
                                  title="Nach oben"
                                  className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-25 text-slate-600 dark:text-slate-400"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={rowIdx === draftRows.length - 1}
                                  onClick={() => moveRow(rowIdx, 1)}
                                  title="Nach unten"
                                  className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-25 text-slate-600 dark:text-slate-400"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => duplicateRow(rowIdx)}
                                  title="Zeile duplizieren"
                                  className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400"
                                >
                                  <Copy className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeRow(rowIdx)}
                                  title="Zeile löschen"
                                  className="p-1 rounded hover:bg-red-100 dark:hover:bg-red-950/60 text-slate-500 hover:text-red-600 dark:hover:text-red-400"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-2 print:hidden">
                <button
                  type="button"
                  onClick={addRow}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Neue Zeile am Ende anfügen</span>
                </button>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Tipp: Mit <kbd className="font-mono px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px]">Strg+S</kbd> speicherst du Änderungen sofort.
                </span>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Create New List / Google Drive Link Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl my-auto max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                  SG 1 BF · Neue Liste anlegen
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                  Liste aus Google Drive importieren oder erstellen
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800"
                aria-label="Schließen"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createError && (
              <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-800 dark:text-red-200">
                {createError}
              </div>
            )}

            <form onSubmit={(e) => void handleCreateList(e)} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Name der Liste *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="z. B. B1-Lehrgang Teilnehmerliste"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Kategorie
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {SG1_LIST_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Google Drive / Google Tabellen / Google Docs Link
                </label>
                <div className="relative">
                  <Link2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    value={newDriveUrl}
                    onChange={(e) => setNewDriveUrl(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Wenn die Datei in Google Drive auf <strong>„Jeder, der über den Link verfügt“</strong> steht, werden alle Spalten & Zeilen automatisch eingelesen und sind sofort in der App bearbeitbar.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Beschreibung (optional)
                </label>
                <input
                  type="text"
                  maxLength={400}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Wofür wird diese Liste genutzt?"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Optional: Tabelleninhalt direkt einfügen (Strg+V aus Google Sheets / CSV)
                  </label>
                  <button
                    type="button"
                    onClick={() => createCsvFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Upload className="w-3 h-3" />
                    <span>CSV laden</span>
                  </button>
                  <input
                    ref={createCsvFileInputRef}
                    type="file"
                    accept=".csv,.tsv,.txt,text/csv,text/plain"
                    className="hidden"
                    onChange={(e) => {
                      handleCsvFileUpload(e.target.files?.[0], 'create');
                      e.target.value = '';
                    }}
                  />
                </div>
                <textarea
                  rows={4}
                  value={newPastedText}
                  onChange={(e) => setNewPastedText(e.target.value)}
                  placeholder="Leer lassen für automatischen Import über den Google-Drive-Link – oder hier kopierte Zellen einfügen."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-xs font-semibold text-white transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{creating ? 'Importiert…' : 'Liste anlegen & importieren'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Paste / CSV Modal for Active List */}
      {showPasteModal && selectedList && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl my-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <div className="text-[11px] font-mono text-amber-600 dark:text-amber-400">
                  Daten in „{selectedList.title}“ übernehmen
                </div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                  Aus Google Sheets / Excel einfügen oder CSV laden
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="pasteMode"
                    checked={pasteMode === 'replace'}
                    onChange={() => setPasteMode('replace')}
                  />
                  <span>Tabelle ersetzen</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="pasteMode"
                    checked={pasteMode === 'append'}
                    onChange={() => setPasteMode('append')}
                  />
                  <span>Zeilen unten anhängen</span>
                </label>
              </div>
              <button
                type="button"
                onClick={() => csvFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>CSV-Datei wählen</span>
              </button>
            </div>

            <textarea
              rows={8}
              value={pasteInput}
              onChange={(e) => setPasteInput(e.target.value)}
              placeholder="Markiere deine Tabelle in Google Sheets, drücke Strg+C und füge sie hier mit Strg+V ein..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200"
              >
                Abbrechen
              </button>
              <button
                type="button"
                disabled={!pasteInput.trim()}
                onClick={handleApplyPastedTable}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>Übernehmen</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
