import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  Sg1FileItem,
  Sg1Folder,
  Sg1RepositoryState,
} from '../types/sg1AndExams';

interface Sg1FilesViewProps {
  rpToken: string;
  refreshSignal?: number;
}

const MAX_PDF_BYTES = 5 * 1024 * 1024;

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getGoogleServiceLabel(url?: string): string {
  if (!url) return 'Externer Link';
  const lower = url.toLowerCase();
  if (lower.includes('docs.google.com/forms')) return 'Google Formular';
  if (lower.includes('docs.google.com/document')) return 'Google Docs';
  if (lower.includes('docs.google.com/spreadsheets')) return 'Google Tabellen';
  if (lower.includes('docs.google.com/presentation')) return 'Google Präsentation';
  if (lower.includes('drive.google.com')) return 'Google Drive';
  return 'Web-Link';
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const Sg1FilesView: React.FC<Sg1FilesViewProps> = ({
  rpToken,
  refreshSignal = 0,
}) => {
  const [repo, setRepo] = useState<Sg1RepositoryState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedFolderId, setSelectedFolderId] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'pdf' | 'google_link'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Inline PDF Preview Modal
  const [previewItem, setPreviewItem] = useState<Sg1FileItem | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewMissingFile, setPreviewMissingFile] = useState(false);
  const [replacingPdf, setReplacingPdf] = useState(false);
  const [quickRestoreItem, setQuickRestoreItem] = useState<Sg1FileItem | null>(null);
  const replaceFileInputRef = useRef<HTMLInputElement | null>(null);
  const quickRestoreInputRef = useRef<HTMLInputElement | null>(null);

  // Add Item Modal (PDF or Google Link)
  const [addModalMode, setAddModalMode] = useState<'pdf' | 'google_link' | null>(null);
  const [itemFolderId, setItemFolderId] = useState('');
  const [itemTitle, setItemTitle] = useState('');
  const [itemDescription, setItemDescription] = useState('');
  const [itemUrl, setItemUrl] = useState('');
  const [pdfFileName, setPdfFileName] = useState('');
  const [pdfSizeBytes, setPdfSizeBytes] = useState(0);
  const [pdfBase64, setPdfBase64] = useState('');
  const [savingItem, setSavingItem] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Folder Create / Rename Modal
  const [folderModalMode, setFolderModalMode] = useState<'create' | 'rename' | null>(null);
  const [editingFolder, setEditingFolder] = useState<Sg1Folder | null>(null);
  const [folderName, setFolderName] = useState('');
  const [folderDescription, setFolderDescription] = useState('');
  const [savingFolder, setSavingFolder] = useState(false);

  const [confirmDeleteItemId, setConfirmDeleteItemId] = useState<string | null>(null);
  const [confirmDeleteFolderId, setConfirmDeleteFolderId] = useState<string | null>(null);

  const loadRepository = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/sg1-files', {
          headers: { Authorization: `Bearer ${rpToken}` },
        });
        const data = (await res.json()) as {
          repository?: Sg1RepositoryState;
          error?: string;
        };
        if (!res.ok || !data.repository) {
          setError(data.error || 'Dateiablage SG 1 BF konnte nicht geladen werden.');
          return;
        }
        setRepo(data.repository);
      } catch {
        setError('Verbindung zum Server fehlgeschlagen.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [rpToken]
  );

  useEffect(() => {
    void loadRepository(false);
  }, [loadRepository]);

  useEffect(() => {
    if (refreshSignal > 0) {
      void loadRepository(true);
    }
  }, [refreshSignal, loadRepository]);

  // Cleanup preview Object URL on close/unmount
  useEffect(() => {
    return () => {
      if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
    };
  }, [previewBlobUrl]);

  const folders = repo?.folders || [];
  const items = repo?.items || [];

  const folderItemCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const it of items) {
      counts.set(it.folderId, (counts.get(it.folderId) || 0) + 1);
    }
    return counts;
  }, [items]);

  const folderNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of folders) map.set(f.id, f.name);
    return map;
  }, [folders]);

  const activeFolder = useMemo(
    () => (selectedFolderId === 'all' ? null : folders.find((f) => f.id === selectedFolderId) || null),
    [folders, selectedFolderId]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((it) => {
      if (selectedFolderId !== 'all' && it.folderId !== selectedFolderId) return false;
      if (typeFilter !== 'all' && it.type !== typeFilter) return false;
      if (!q) return true;
      return (
        it.title.toLowerCase().includes(q) ||
        it.description.toLowerCase().includes(q) ||
        (it.fileName || '').toLowerCase().includes(q) ||
        (it.externalUrl || '').toLowerCase().includes(q) ||
        it.createdByName.toLowerCase().includes(q)
      );
    });
  }, [items, selectedFolderId, typeFilter, searchQuery]);

  const openAddModal = (mode: 'pdf' | 'google_link') => {
    const defaultFolder =
      selectedFolderId !== 'all' && folders.some((f) => f.id === selectedFolderId)
        ? selectedFolderId
        : folders[0]?.id || '';
    setItemFolderId(defaultFolder);
    setItemTitle('');
    setItemDescription('');
    setItemUrl('');
    setPdfFileName('');
    setPdfSizeBytes(0);
    setPdfBase64('');
    setModalError(null);
    setAddModalMode(mode);
  };

  const handleSelectPdfFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    setModalError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setModalError('Es dürfen ausschließlich PDF-Dateien hochgeladen werden.');
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setModalError('Die PDF-Datei darf maximal 5 MB groß sein.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      setPdfFileName(file.name);
      setPdfSizeBytes(file.size);
      setPdfBase64(result);
      if (!itemTitle.trim()) {
        setItemTitle(file.name.replace(/\.pdf$/i, ''));
      }
    };
    reader.onerror = () => {
      setModalError('Datei konnte nicht gelesen werden.');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addModalMode) return;
    setModalError(null);

    if (!itemFolderId) {
      setModalError('Bitte einen Zielordner auswählen.');
      return;
    }
    if (itemTitle.trim().length < 2) {
      setModalError('Bitte einen aussagekräftigen Titel eingeben.');
      return;
    }
    if (addModalMode === 'google_link') {
      if (!itemUrl.trim() || !isSafeHttpUrl(itemUrl.trim())) {
        setModalError('Bitte einen gültigen Google- oder Web-Link mit https:// eingeben.');
        return;
      }
    } else if (!pdfBase64) {
      setModalError('Bitte eine PDF-Datei auswählen.');
      return;
    }

    setSavingItem(true);
    try {
      const res = await fetch('/api/sg1-files/items', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({
          folderId: itemFolderId,
          type: addModalMode,
          title: itemTitle.trim(),
          description: itemDescription.trim(),
          ...(addModalMode === 'google_link'
            ? { externalUrl: itemUrl.trim() }
            : { fileName: pdfFileName, fileDataBase64: pdfBase64 }),
        }),
      });
      const data = (await res.json()) as {
        repository?: Sg1RepositoryState;
        error?: string;
      };
      if (!res.ok || !data.repository) {
        setModalError(data.error || 'Eintrag konnte nicht gespeichert werden.');
        return;
      }
      setRepo(data.repository);
      setAddModalMode(null);
      setNotice(
        addModalMode === 'pdf'
          ? `PDF „${itemTitle.trim()}“ wurde in der Dateiablage SG 1 BF gespeichert.`
          : `Google-Link „${itemTitle.trim()}“ wurde hinzugefügt.`
      );
      window.setTimeout(() => setNotice(null), 3500);
    } catch {
      setModalError('Netzwerkfehler beim Speichern.');
    } finally {
      setSavingItem(false);
    }
  };

  const closePreviewModal = useCallback(() => {
    setPreviewItem(null);
    setPreviewError(null);
    setPreviewMissingFile(false);
    setPreviewBlobUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, []);

  useEffect(() => {
    return () => {
      if (previewBlobUrl) {
        URL.revokeObjectURL(previewBlobUrl);
      }
    };
  }, [previewBlobUrl]);

  const handleOpenPdfPreview = async (item: Sg1FileItem, forceDownload = false) => {
    setError(null);
    if (!forceDownload) {
      setPreviewItem(item);
      setPreviewLoading(true);
      setPreviewError(null);
      setPreviewMissingFile(false);
      setPreviewBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    }
    try {
      const downloadUrl = `/api/sg1-files/items/${encodeURIComponent(item.id)}/download${
        forceDownload ? '?download=1' : ''
      }`;
      const res = await fetch(downloadUrl, {
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          missingFile?: boolean;
        };
        const errMsg = data.error || 'PDF konnte nicht geladen werden.';
        if (!forceDownload || data.missingFile) {
          setPreviewItem(item);
          setPreviewError(errMsg);
          setPreviewMissingFile(Boolean(data.missingFile));
        } else {
          setError(errMsg);
        }
        return;
      }
      const buffer = await res.arrayBuffer();
      if (buffer.byteLength < 8) {
        const errMsg = 'Die geladene PDF-Datei ist leer oder beschädigt.';
        if (!forceDownload) {
          setPreviewError(errMsg);
        } else {
          setError(errMsg);
        }
        return;
      }
      const pdfBlob = new Blob([buffer], { type: 'application/pdf' });
      const url = URL.createObjectURL(pdfBlob);
      if (forceDownload) {
        const a = document.createElement('a');
        a.href = url;
        a.download = item.fileName || `${item.title}.pdf`;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.setTimeout(() => URL.revokeObjectURL(url), 15000);
      } else {
        setPreviewBlobUrl(url);
      }
    } catch {
      const errMsg = 'Netzwerkfehler beim Laden der PDF-Datei.';
      if (!forceDownload) {
        setPreviewError(errMsg);
      } else {
        setError(errMsg);
      }
    } finally {
      if (!forceDownload) setPreviewLoading(false);
    }
  };

  const handleReplacePdfFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !previewItem) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setPreviewError('Es sind ausschließlich PDF-Dateien (.pdf) erlaubt.');
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setPreviewError('Die PDF-Datei darf maximal 5 MB groß sein.');
      return;
    }
    const targetItem = previewItem;
    setReplacingPdf(true);
    setPreviewError(null);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const res = await fetch(
          `/api/sg1-files/items/${encodeURIComponent(targetItem.id)}/file`,
          {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${rpToken}`,
            },
            body: JSON.stringify({
              fileName: file.name,
              fileDataBase64: result,
            }),
          }
        );
        const data = (await res.json().catch(() => ({}))) as {
          item?: Sg1FileItem;
          repository?: Sg1RepositoryState;
          error?: string;
        };
        if (!res.ok || !data.repository || !data.item) {
          setPreviewError(data.error || 'PDF-Datei konnte nicht ersetzt werden.');
          return;
        }
        setRepo(data.repository);
        setNotice(`PDF „${data.item.title}“ wurde dauerhaft in der Datenbank gespeichert.`);
        window.setTimeout(() => setNotice(null), 4000);
        await handleOpenPdfPreview(data.item, false);
      } catch {
        setPreviewError('Netzwerkfehler beim Hochladen der PDF-Datei.');
      } finally {
        setReplacingPdf(false);
      }
    };
    reader.onerror = () => {
      setPreviewError('PDF-Datei konnte nicht gelesen werden.');
      setReplacingPdf(false);
    };
    reader.readAsDataURL(file);
  };

  const handleQuickRestorePdf = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const targetItem = quickRestoreItem;
    setQuickRestoreItem(null);
    if (!file || !targetItem) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Es sind ausschließlich PDF-Dateien (.pdf) erlaubt.');
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setError('Die PDF-Datei darf maximal 5 MB groß sein.');
      return;
    }
    setReplacingPdf(true);
    setError(null);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const res = await fetch(
          `/api/sg1-files/items/${encodeURIComponent(targetItem.id)}/file`,
          {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${rpToken}`,
            },
            body: JSON.stringify({
              fileName: file.name,
              fileDataBase64: result,
            }),
          }
        );
        const data = (await res.json().catch(() => ({}))) as {
          item?: Sg1FileItem;
          error?: string;
        };
        if (!res.ok || !data.item) {
          setError(data.error || 'PDF-Datei konnte nicht wiederhergestellt werden.');
          return;
        }
        await loadRepository(true);
        setNotice(`PDF „${data.item.title}“ wurde wiederhergestellt und dauerhaft gespeichert.`);
        window.setTimeout(() => setNotice(null), 4000);
      } catch {
        setError('Netzwerkfehler beim Hochladen der PDF-Datei.');
      } finally {
        setReplacingPdf(false);
      }
    };
    reader.onerror = () => {
      setError('PDF-Datei konnte nicht gelesen werden.');
      setReplacingPdf(false);
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteItem = async (itemId: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/sg1-files/items/${encodeURIComponent(itemId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json()) as {
        repository?: Sg1RepositoryState;
        error?: string;
      };
      if (!res.ok || !data.repository) {
        setError(data.error || 'Eintrag konnte nicht gelöscht werden.');
        return;
      }
      setRepo(data.repository);
      setConfirmDeleteItemId(null);
    } catch {
      setError('Netzwerkfehler beim Löschen.');
    }
  };

  const handleSaveFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (folderName.trim().length < 2) {
      setModalError('Ordnername muss mindestens 2 Zeichen lang sein.');
      return;
    }
    setSavingFolder(true);
    try {
      const isRename = folderModalMode === 'rename' && editingFolder;
      const url = isRename
        ? `/api/sg1-files/folders/${encodeURIComponent(editingFolder.id)}`
        : '/api/sg1-files/folders';
      const res = await fetch(url, {
        method: isRename ? 'PATCH' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({
          name: folderName.trim(),
          description: folderDescription.trim(),
        }),
      });
      const data = (await res.json()) as {
        folder?: Sg1Folder;
        repository?: Sg1RepositoryState;
        error?: string;
      };
      if (!res.ok || !data.repository) {
        setModalError(data.error || 'Ordner konnte nicht gespeichert werden.');
        return;
      }
      setRepo(data.repository);
      if (!isRename && data.folder) {
        setSelectedFolderId(data.folder.id);
      }
      setFolderModalMode(null);
      setEditingFolder(null);
    } catch {
      setModalError('Netzwerkfehler beim Speichern des Ordners.');
    } finally {
      setSavingFolder(false);
    }
  };

  const handleDeleteFolder = async (folderId: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/sg1-files/folders/${encodeURIComponent(folderId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json()) as {
        repository?: Sg1RepositoryState;
        error?: string;
      };
      if (!res.ok || !data.repository) {
        setError(data.error || 'Ordner konnte nicht gelöscht werden.');
        return;
      }
      setRepo(data.repository);
      if (selectedFolderId === folderId) setSelectedFolderId('all');
      setConfirmDeleteFolderId(null);
    } catch {
      setError('Netzwerkfehler beim Löschen des Ordners.');
    }
  };

  const handleCopyUrl = async (item: Sg1FileItem) => {
    if (!item.externalUrl) return;
    try {
      await navigator.clipboard.writeText(item.externalUrl);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore clipboard denial
    }
  };

  return (
    <div className="space-y-6">
      {/* Kopfzeile Dateiablage SG 1 */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <FolderOpen className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <h2 className="font-['Outfit'] text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                Dateiablage · SG 1 BF
              </h2>
            </div>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Feuerwehrschule & Vorbeugende Gefahrenabwehr · PDF-Dokumente & Google-Links · Nur für Admins und Mitarbeiter SG 1 BF
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadRepository(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors hover:border-slate-300 hover:dark:border-slate-600 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Aktualisieren
            </button>

            <button
              type="button"
              onClick={() => openAddModal('google_link')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 dark:border-sky-700/60 bg-sky-50 dark:bg-sky-950/50 px-3.5 py-2 text-xs font-semibold text-sky-800 dark:text-sky-200 transition-colors hover:border-sky-500 hover:bg-sky-100 dark:hover:bg-sky-900/60 whitespace-nowrap shrink-0"
            >
              <Link2 className="h-3.5 w-3.5" />
              Google-Link hinzufügen
            </button>

            <button
              type="button"
              onClick={() => openAddModal('pdf')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap shrink-0"
            >
              <Upload className="h-3.5 w-3.5" />
              PDF hochladen
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200">
            {error}
          </div>
        )}
        {notice && (
          <div className="mt-4 rounded-lg border border-emerald-300 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
            {notice}
          </div>
        )}
      </section>

      {/* Zweispaltige Ablage: Ordnerstruktur links, Dateien & Links rechts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Linke Spalte: Ordner */}
        <aside className="lg:col-span-4 xl:col-span-3 space-y-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Ordner ({folders.length})
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingFolder(null);
                  setFolderName('');
                  setFolderDescription('');
                  setModalError(null);
                  setFolderModalMode('create');
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-[11px] font-medium text-slate-800 dark:text-slate-200 transition-colors hover:border-emerald-500/60 hover:text-emerald-300 whitespace-nowrap shrink-0"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                Neuer Ordner
              </button>
            </div>

            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setSelectedFolderId('all')}
                className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                  selectedFolderId === 'all'
                    ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border border-emerald-500/40'
                    : 'text-slate-700 dark:text-slate-300 border border-transparent hover:bg-slate-200/70 dark:hover:bg-slate-800/70 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <FolderOpen className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span className="truncate">Alle Ordner</span>
                </span>
                <span className="font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-400">
                  {items.length}
                </span>
              </button>

              {folders.map((folder) => {
                const isSelected = selectedFolderId === folder.id;
                const count = folderItemCounts.get(folder.id) || 0;
                const isConfirmDelete = confirmDeleteFolderId === folder.id;

                return (
                  <div
                    key={folder.id}
                    className={`rounded-lg border transition-colors ${
                      isSelected
                        ? 'border-emerald-500/40 bg-emerald-500/10'
                        : 'border-slate-200/80 dark:border-slate-800/80 bg-slate-50/40 dark:bg-slate-950/40 hover:border-slate-300 hover:dark:border-slate-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedFolderId(folder.id)}
                      className="w-full flex items-start justify-between gap-2 px-3 py-2.5 text-left"
                    >
                      <span className="flex items-start gap-2 min-w-0">
                        <Folder
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            isSelected ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                          }`}
                        />
                        <span className="min-w-0">
                          <span
                            className={`block text-xs font-semibold leading-snug ${
                              isSelected ? 'text-emerald-800 dark:text-emerald-100' : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {folder.name}
                          </span>
                          {folder.description && (
                            <span className="mt-0.5 block text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">
                              {folder.description}
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-400 shrink-0">
                        {count}
                      </span>
                    </button>

                    <div className="flex items-center justify-end gap-1 border-t border-slate-200/70 dark:border-slate-800/70 px-2.5 py-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingFolder(folder);
                          setFolderName(folder.name);
                          setFolderDescription(folder.description);
                          setModalError(null);
                          setFolderModalMode('rename');
                        }}
                        className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200"
                      >
                        <Pencil className="h-3 w-3" />
                        Umbenennen
                      </button>

                      {folders.length > 1 &&
                        (isConfirmDelete ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleDeleteFolder(folder.id)}
                              className="rounded bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-red-500"
                            >
                              Löschen
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteFolderId(null)}
                              className="rounded border border-slate-300 dark:border-slate-700 px-1.5 py-0.5 text-[11px] text-slate-700 dark:text-slate-300"
                            >
                              Abbrechen
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteFolderId(folder.id)}
                            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-slate-600 dark:text-slate-400 hover:bg-red-100 dark:hover:bg-red-950/60 hover:text-red-300"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Rechte Spalte: Dateien & Google-Links */}
        <section className="lg:col-span-8 xl:col-span-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 p-5 space-y-4">
          <div className="flex flex-col gap-3 border-b border-slate-200 dark:border-slate-800 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h3 className="font-['Outfit'] text-base font-semibold text-slate-900 dark:text-white">
                {activeFolder ? activeFolder.name : 'Alle Ordner · Gesamtübersicht'}
              </h3>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                {activeFolder?.description ||
                  `${filteredItems.length} Einträge sichtbar · ${items.length} gesamt`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Dateien oder Links suchen…"
                  className="w-52 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-1.5 pl-8 pr-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-0.5">
                {(['all', 'pdf', 'google_link'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTypeFilter(t)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      typeFilter === t
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    {t === 'all' ? 'Alle' : t === 'pdf' ? 'PDFs' : 'Google-Links'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <input
            ref={quickRestoreInputRef}
            type="file"
            accept="application/pdf,.pdf"
            onChange={handleQuickRestorePdf}
            className="hidden"
          />

          {items.some((it) => it.type === 'pdf' && it.fileAvailable === false) && (
            <div className="rounded-lg border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
              <strong className="font-semibold">Hinweis zu älteren PDF-Unterlagen:</strong>{' '}
              Markierte Einträge wurden noch vor der Umstellung auf dauerhafte Datenbankspeicherung hochgeladen und gingen bei einem früheren Server-Neustart verloren. Klicke bei den betroffenen Zeilen einmalig auf <strong>„PDF wiederherstellen“</strong> – danach bleiben alle Unterlagen dauerhaft gespeichert.
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center text-sm text-slate-600 dark:text-slate-400">
              Dateiablage wird geladen…
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 px-6 py-12 text-center">
              <FolderOpen className="mx-auto mb-3 h-9 w-9 text-slate-600" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {items.length === 0
                  ? 'Dieser Ordner ist noch leer'
                  : 'Keine passenden Einträge gefunden'}
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Lade PDF-Unterlagen hoch oder hinterlege Google-Docs-, Drive- oder Forms-Links für das SG 1 BF.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => openAddModal('pdf')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Erste PDF hochladen
                </button>
                <button
                  type="button"
                  onClick={() => openAddModal('google_link')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 dark:border-sky-700/60 bg-sky-50 dark:bg-sky-950/50 px-3.5 py-2 text-xs font-semibold text-sky-800 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-900/60"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  Google-Link hinzufügen
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              {filteredItems.map((item) => {
                const isPdf = item.type === 'pdf';
                const isMissingPdf = isPdf && item.fileAvailable === false;
                const folderLabel = folderNameMap.get(item.folderId) || 'Ordner';
                const isConfirming = confirmDeleteItemId === item.id;

                return (
                  <div
                    key={item.id}
                    className="flex flex-col gap-3 py-4 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                          isMissingPdf
                            ? 'border-amber-400 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                            : isPdf
                            ? 'border-red-300 dark:border-red-800/60 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300'
                            : 'border-sky-300 dark:border-sky-800/60 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300'
                        }`}
                      >
                        {isPdf ? (
                          <FileText className="h-4 w-4" />
                        ) : (
                          <Link2 className="h-4 w-4" />
                        )}
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white break-words">
                            {item.title}
                          </span>
                          {isMissingPdf && (
                            <span className="rounded bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700/70 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                              Bitte PDF neu hochladen
                            </span>
                          )}
                        </div>
                        {item.description && (
                          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                            {item.description}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                          <span>{isPdf ? 'PDF-Dokument' : getGoogleServiceLabel(item.externalUrl)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{folderLabel}</span>
                          {isPdf && item.fileSizeBytes ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {formatBytes(item.fileSizeBytes)}
                              </span>
                            </>
                          ) : null}
                          <span aria-hidden="true">·</span>
                          <span>
                            {item.createdByName} ·{' '}
                            {new Date(item.createdAt).toLocaleDateString('de-DE')}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0 sm:justify-end">
                      {isPdf ? (
                        isMissingPdf ? (
                          <button
                            type="button"
                            disabled={replacingPdf}
                            onClick={() => {
                              setQuickRestoreItem(item);
                              quickRestoreInputRef.current?.click();
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                          >
                            <Upload className="h-3.5 w-3.5" />
                            {replacingPdf ? 'Lädt hoch…' : 'PDF wiederherstellen'}
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleOpenPdfPreview(item, false)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 transition-colors hover:border-slate-300 hover:dark:border-slate-600 hover:bg-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                            >
                              <Eye className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                              Vorschau
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleOpenPdfPreview(item, true)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors hover:border-slate-300 hover:dark:border-slate-600 hover:bg-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                            >
                              <Download className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                              Laden
                            </button>
                          </>
                        )
                      ) : (
                        <>
                          {item.externalUrl && isSafeHttpUrl(item.externalUrl) && (
                            <a
                              href={item.externalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 dark:border-sky-700/60 bg-sky-50 dark:bg-sky-950/50 px-3 py-1.5 text-xs font-semibold text-sky-800 dark:text-sky-200 transition-colors hover:border-sky-500 hover:bg-sky-100 dark:hover:bg-sky-900/60 whitespace-nowrap shrink-0"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              Link öffnen
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleCopyUrl(item)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-300 transition-colors hover:bg-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                          >
                            {copiedId === item.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            {copiedId === item.id ? 'Kopiert' : 'URL'}
                          </button>
                        </>
                      )}

                      {isConfirming ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleDeleteItem(item.id)}
                            className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
                          >
                            Löschen?
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteItemId(null)}
                            className="rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-xs text-slate-700 dark:text-slate-300"
                          >
                            Nein
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteItemId(item.id)}
                          aria-label="Eintrag löschen"
                          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-1.5 text-slate-600 dark:text-slate-400 transition-colors hover:border-red-800/60 hover:bg-red-100 dark:hover:bg-red-950/40 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Modal: PDF hochladen oder Google-Link hinzufügen */}
      {addModalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4 my-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-['Outfit'] text-lg font-semibold text-slate-900 dark:text-white">
                  {addModalMode === 'pdf'
                    ? 'PDF in Dateiablage SG 1 BF hochladen'
                    : 'Google-Link in Dateiablage SG 1 BF speichern'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Sichtbar ausschließlich für Admins und Mitarbeiter SG 1 BF
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddModalMode(null)}
                className="rounded-lg p-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalError && (
              <div className="rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-800 dark:text-red-200">
                {modalError}
              </div>
            )}

            <form onSubmit={(e) => void handleSubmitItem(e)} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Zielordner
                </label>
                <select
                  value={itemFolderId}
                  onChange={(e) => setItemFolderId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-emerald-500 focus:outline-none"
                >
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Titel
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={itemTitle}
                  onChange={(e) => setItemTitle(e.target.value)}
                  placeholder={
                    addModalMode === 'pdf'
                      ? 'z. B. FwDV 100 – Führung und Leitung im Einsatz'
                      : 'z. B. Google Drive – Lehrgangsunterlagen B4'
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {addModalMode === 'google_link' ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Google-Link / URL (https://)
                  </label>
                  <input
                    type="url"
                    required
                    value={itemUrl}
                    onChange={(e) => setItemUrl(e.target.value)}
                    placeholder="https://docs.google.com/... oder https://drive.google.com/..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    PDF-Datei (max. 5 MB)
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={handleSelectPdfFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/70 px-4 py-5 text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors hover:border-emerald-500/60 hover:text-slate-950 dark:hover:text-white"
                  >
                    <Upload className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    {pdfFileName
                      ? `${pdfFileName} (${formatBytes(pdfSizeBytes)})`
                      : 'PDF-Datei vom Gerät auswählen…'}
                  </button>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Beschreibung / Hinweis (optional)
                </label>
                <textarea
                  rows={3}
                  maxLength={400}
                  value={itemDescription}
                  onChange={(e) => setItemDescription(e.target.value)}
                  placeholder="Kurze Notiz zum Inhalt oder Einsatzbereich…"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddModalMode(null)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-4 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={savingItem}
                  className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                >
                  {savingItem ? 'Speichert…' : 'Speichern'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Ordner erstellen / umbenennen */}
      {folderModalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-['Outfit'] text-base font-semibold text-slate-900 dark:text-white">
                {folderModalMode === 'rename' ? 'Ordner bearbeiten' : 'Neuen Ordner anlegen'}
              </h3>
              <button
                type="button"
                onClick={() => setFolderModalMode(null)}
                className="rounded-lg p-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalError && (
              <div className="rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-800 dark:text-red-200">
                {modalError}
              </div>
            )}

            <form onSubmit={(e) => void handleSaveFolder(e)} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Ordnername
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  placeholder="z. B. Vorbeugender Brandschutz"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Beschreibung (optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={240}
                  value={folderDescription}
                  onChange={(e) => setFolderDescription(e.target.value)}
                  placeholder="Welche PDFs und Google-Links gehören in diesen Ordner?"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFolderModalMode(null)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-4 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={savingFolder}
                  className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                >
                  {savingFolder ? 'Speichert…' : 'Speichern'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Inline PDF-Vorschau */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={closePreviewModal}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-[88vh] w-full max-w-5xl flex-col rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
          >
            <input
              ref={replaceFileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              onChange={handleReplacePdfFile}
              className="hidden"
            />
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
              <div className="min-w-0">
                <h3 className="truncate font-['Outfit'] text-base font-semibold text-slate-900 dark:text-white">
                  {previewItem.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {previewItem.fileName}
                  {previewItem.fileSizeBytes ? ` · ${formatBytes(previewItem.fileSizeBytes)}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {previewBlobUrl && (
                  <a
                    href={previewBlobUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 dark:border-sky-700 bg-sky-50 dark:bg-sky-950/50 px-3 py-1.5 text-xs font-medium text-sky-800 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-900/60"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    In neuem Tab öffnen
                  </a>
                )}
                {!previewMissingFile && (
                  <button
                    type="button"
                    onClick={() => void handleOpenPdfPreview(previewItem, true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-slate-700"
                  >
                    <Download className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                    Herunterladen
                  </button>
                )}
                <button
                  type="button"
                  disabled={replacingPdf}
                  onClick={() => replaceFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {replacingPdf ? 'Wird hochgeladen…' : 'PDF ersetzen'}
                </button>
                <button
                  type="button"
                  onClick={closePreviewModal}
                  className="rounded-lg p-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 flex flex-col bg-slate-50 dark:bg-slate-950">
              {previewLoading || replacingPdf ? (
                <div className="flex h-full items-center justify-center text-sm text-slate-600 dark:text-slate-400">
                  {replacingPdf ? 'Neue PDF-Datei wird dauerhaft gespeichert…' : 'PDF wird sicher geladen…'}
                </div>
              ) : previewError ? (
                <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
                  <div className="max-w-lg rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-5 py-4 text-sm text-rose-800 dark:text-rose-200">
                    {previewError}
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => replaceFileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      <Upload className="h-4 w-4" />
                      PDF jetzt neu hochladen &amp; dauerhaft speichern
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleOpenPdfPreview(previewItem, false)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Erneut versuchen
                    </button>
                  </div>
                </div>
              ) : previewBlobUrl ? (
                <>
                  <div className="flex-1 min-h-0 w-full">
                    <object
                      data={previewBlobUrl}
                      type="application/pdf"
                      className="h-full w-full"
                    >
                      <iframe
                        src={previewBlobUrl}
                        title={previewItem.title}
                        className="h-full w-full border-0"
                      />
                    </object>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2 text-[11px] text-slate-600 dark:text-slate-400">
                    <span>
                      Wird die PDF im Browser nicht direkt angezeigt, bitte oben auf „In neuem Tab öffnen“ oder „Herunterladen“ klicken.
                    </span>
                    <a
                      href={previewBlobUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                    >
                      Direkt öffnen →
                    </a>
                  </div>
                </>
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-slate-600 dark:text-slate-400">
                  Vorschau nicht verfügbar – bitte PDF herunterladen.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
