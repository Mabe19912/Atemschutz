import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { isAdminOrHigher } from '../types/sg1AndExams';
import type { RpUser } from './RpLoginModal';

export interface UkkDocumentRecord {
  id: string;
  title: string;
  category: string;
  summary: string;
  content: string;
  externalUrl: string;
  fileName: string;
  fileMime: string;
  fileDataBase64: string;
  createdById: string;
  createdByName: string;
  createdAt: string;
}

interface UkkDocumentsViewProps {
  documents: UkkDocumentRecord[];
  loading: boolean;
  rpUser: RpUser | null;
  onCreateDocument: (payload: {
    title: string;
    category: string;
    summary: string;
    content: string;
    externalUrl: string;
    fileName: string;
    fileMime: string;
    fileDataBase64: string;
  }) => Promise<string | null>;
  onDeleteDocument: (id: string) => Promise<string | null>;
  onRefresh: () => void;
}

const DOC_CATEGORIES = [
  'SOP & Leitlinien',
  'Medikamente & Dosierungen',
  'MANV & Taktik',
  'Hygiene & Dienstplan',
  'Formulare & Checklisten',
  'Sonstiges',
] as const;

const ALLOWED_FILE_MIMES = new Set([
  'application/pdf',
  'text/plain',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

function resolveAttachmentMime(fileName: string, fileMime: string): string {
  if (ALLOWED_FILE_MIMES.has(fileMime)) return fileMime;
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.txt')) return 'text/plain';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  return '';
}

function base64ToBlob(rawBase64: string, mime: string): Blob | null {
  try {
    const cleaned = (
      rawBase64.includes(',') ? rawBase64.split(',').pop() || '' : rawBase64
    ).replace(/\s+/g, '');
    if (!cleaned) return null;
    const binary = atob(cleaned);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime || 'application/octet-stream' });
  } catch {
    return null;
  }
}

function isSafeHttpUrl(raw: string): boolean {
  if (!raw.trim()) return true;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const UkkDocumentsView: React.FC<UkkDocumentsViewProps> = ({
  documents,
  loading,
  rpUser,
  onCreateDocument,
  onDeleteDocument,
  onRefresh,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('Alle');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewingDoc, setViewingDoc] = useState<UkkDocumentRecord | null>(null);
  const [viewingBlobUrl, setViewingBlobUrl] = useState<string | null>(null);

  const viewingResolvedMime = useMemo(() => {
    if (!viewingDoc?.fileDataBase64) return '';
    return resolveAttachmentMime(viewingDoc.fileName || '', viewingDoc.fileMime || '');
  }, [viewingDoc]);

  useEffect(() => {
    if (!viewingDoc?.fileDataBase64) {
      setViewingBlobUrl(null);
      return;
    }
    const mime = resolveAttachmentMime(viewingDoc.fileName || '', viewingDoc.fileMime || '');
    const blob = base64ToBlob(viewingDoc.fileDataBase64, mime || 'application/octet-stream');
    if (!blob) {
      setViewingBlobUrl(null);
      return;
    }
    const url = URL.createObjectURL(blob);
    setViewingBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [viewingDoc]);

  // Neues Dokument Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>(DOC_CATEGORIES[0]);
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileMime, setFileMime] = useState('');
  const [fileDataBase64, setFileDataBase64] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      if (selectedCategory !== 'Alle' && doc.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.summary.toLowerCase().includes(q) ||
        doc.content.toLowerCase().includes(q) ||
        doc.category.toLowerCase().includes(q) ||
        doc.createdByName.toLowerCase().includes(q)
      );
    });
  }, [documents, selectedCategory, searchQuery]);

  const resetForm = () => {
    setTitle('');
    setCategory(DOC_CATEGORIES[0]);
    setSummary('');
    setContent('');
    setExternalUrl('');
    setFileName('');
    setFileMime('');
    setFileDataBase64('');
    setFormError(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormError(null);
    const file = e.target.files?.[0];
    if (!file) {
      setFileName('');
      setFileMime('');
      setFileDataBase64('');
      return;
    }
    const resolvedMime = resolveAttachmentMime(file.name, file.type);
    if (!resolvedMime || !ALLOWED_FILE_MIMES.has(resolvedMime)) {
      setFormError('Erlaubte Dateiformate: PDF, TXT, PNG, JPG oder WEBP.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setFormError('Datei ist zu groß (maximal 5 MB erlaubt).');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      const base64 = commaIdx >= 0 ? result.slice(commaIdx + 1) : '';
      if (!base64) {
        setFormError('Datei konnte nicht gelesen werden.');
        return;
      }
      setFileName(file.name.slice(0, 120));
      setFileMime(resolvedMime);
      setFileDataBase64(base64);
    };
    reader.onerror = () => {
      setFormError('Datei konnte nicht gelesen werden.');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (title.trim().length < 3) {
      setFormError('Bitte einen aussagekräftigen Titel (mind. 3 Zeichen) eingeben.');
      return;
    }
    if (externalUrl.trim() && !isSafeHttpUrl(externalUrl)) {
      setFormError('Bitte eine gültige http:// oder https:// Internetadresse angeben.');
      return;
    }
    if (!content.trim() && !externalUrl.trim() && !fileDataBase64) {
      setFormError('Bitte Dokumententext, einen Link oder eine Datei hinzufügen.');
      return;
    }

    setSaving(true);
    const err = await onCreateDocument({
      title: title.trim(),
      category,
      summary: summary.trim(),
      content: content.trim(),
      externalUrl: externalUrl.trim(),
      fileName,
      fileMime,
      fileDataBase64,
    });
    setSaving(false);
    if (err) {
      setFormError(err);
      return;
    }
    resetForm();
    setShowCreateModal(false);
  };

  const handleDownloadAttachment = (doc: UkkDocumentRecord) => {
    if (!doc.fileDataBase64) return;
    const mime =
      resolveAttachmentMime(doc.fileName || '', doc.fileMime || '') || 'application/octet-stream';
    const blob = base64ToBlob(doc.fileDataBase64, mime);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.fileName || `${doc.title || 'Dokument'}.pdf`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 15000);
  };

  const canDelete = (doc: UkkDocumentRecord) =>
    Boolean(rpUser && (isAdminOrHigher(rpUser.role) || rpUser.id === doc.createdById));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-xl border border-emerald-300 dark:border-emerald-900/50 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-mono text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
            <FolderOpen className="w-4 h-4" />
            <span>Unfallklinikum Köln · Ablage</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Wichtige Dokumente & SOP-Ablage
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
            Zentrale Dokumentenablage für das Unfallklinikum Köln: Handlungsanweisungen (SOP), Medikamenten- & Dosierungslisten, Übergabeschemata, Hygiene- und MANV-Unterlagen.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Aktualisieren</span>
          </button>
          <button
            type="button"
            onClick={() => {
              resetForm();
              setShowCreateModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Dokument ablegen</span>
          </button>
        </div>
      </div>

      {/* Filter & Suche */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Dokumente durchsuchen (Titel, Kategorie, Inhalt)..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {['Alle', ...DOC_CATEGORIES].map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-600 text-white font-semibold'
                    : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Dokumentenliste */}
      {filteredDocs.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-12 text-center space-y-2">
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {documents.length === 0
              ? 'Noch keine Dokumente abgelegt.'
              : 'Keine Dokumente für die aktuelle Auswahl gefunden.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredDocs.map((doc) => (
            <div
              key={doc.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 hover:dark:border-slate-700 p-4 flex flex-col justify-between gap-3 transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="inline-block text-[10px] font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      {doc.category}
                    </span>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5 leading-snug">
                      {doc.title}
                    </h2>
                  </div>
                  {canDelete(doc) && (
                    <button
                      type="button"
                      onClick={() => void onDeleteDocument(doc.id)}
                      title="Dokument löschen"
                      className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/40 transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {doc.summary && (
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{doc.summary}</p>
                )}

                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  <span>Von {doc.createdByName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {new Date(doc.createdAt).toLocaleDateString('de-DE')}
                  </span>
                  {doc.fileName && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400">
                        <Paperclip className="w-3 h-3" />
                        <span className="truncate max-w-[160px]">{doc.fileName}</span>
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setViewingDoc(doc)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100 transition-colors whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Öffnen</span>
                </button>
                {doc.fileDataBase64 && (
                  <button
                    type="button"
                    onClick={() => handleDownloadAttachment(doc)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-300 dark:border-sky-700/60 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-xs font-medium text-sky-800 dark:text-sky-200 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Datei laden</span>
                  </button>
                )}
                {doc.externalUrl && isSafeHttpUrl(doc.externalUrl) && (
                  <a
                    href={doc.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-amber-800 dark:text-amber-300 transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Externer Link</span>
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Dokument-Leseansicht Modal */}
      {viewingDoc && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setViewingDoc(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full ${
              viewingResolvedMime === 'application/pdf' ? 'max-w-5xl' : 'max-w-2xl'
            } max-h-[90vh] flex flex-col rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden`}
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                  {viewingDoc.category}
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {viewingDoc.title}
                </h3>
                <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                  Abgelegt von {viewingDoc.createdByName} am{' '}
                  {new Date(viewingDoc.createdAt).toLocaleString('de-DE')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingDoc(null)}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {viewingDoc.summary && (
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 px-4 py-3 text-xs text-slate-800 dark:text-slate-200">
                  {viewingDoc.summary}
                </div>
              )}

              {viewingDoc.content && (
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-4 py-3.5 text-xs text-slate-900 dark:text-slate-100 whitespace-pre-wrap leading-relaxed font-sans">
                  {viewingDoc.content}
                </div>
              )}

              {viewingBlobUrl && viewingResolvedMime === 'application/pdf' && (
                <div className="rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden bg-slate-100 dark:bg-slate-950">
                  <div className="h-[58vh] w-full">
                    <object
                      data={viewingBlobUrl}
                      type="application/pdf"
                      className="h-full w-full"
                    >
                      <iframe
                        src={viewingBlobUrl}
                        title={viewingDoc.title}
                        className="h-full w-full border-0"
                      />
                    </object>
                  </div>
                  <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-[11px] text-slate-600 dark:text-slate-400 flex items-center justify-between gap-2">
                    <span>Falls die Vorschau im Browser blockiert wird, PDF im neuen Tab öffnen oder herunterladen.</span>
                    <a
                      href={viewingBlobUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap"
                    >
                      Im neuen Tab öffnen →
                    </a>
                  </div>
                </div>
              )}

              {viewingBlobUrl && viewingResolvedMime.startsWith('image/') && (
                <div className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 flex justify-center">
                  <img
                    src={viewingBlobUrl}
                    alt={viewingDoc.fileName || viewingDoc.title}
                    className="max-h-[55vh] rounded object-contain"
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-2">
                {viewingBlobUrl && viewingResolvedMime === 'application/pdf' && (
                  <a
                    href={viewingBlobUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white whitespace-nowrap"
                  >
                    <Eye className="w-4 h-4" />
                    <span>PDF in neuem Tab öffnen</span>
                  </a>
                )}
                {viewingDoc.fileDataBase64 && (
                  <button
                    type="button"
                    onClick={() => handleDownloadAttachment(viewingDoc)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" />
                    <span>Anhang herunterladen ({viewingDoc.fileName})</span>
                  </button>
                )}
                {viewingDoc.externalUrl && isSafeHttpUrl(viewingDoc.externalUrl) && (
                  <a
                    href={viewingDoc.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-amber-500/60 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-xs font-semibold text-amber-800 dark:text-amber-200 whitespace-nowrap"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>Verknüpftes Dokument öffnen</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Neues Dokument ablegen Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setShowCreateModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Neues Dokument ablegen
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Wird dauerhaft in der UKK-Dokumentenablage für alle Kollegen gespeichert
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="flex-1 overflow-y-auto p-5 space-y-4"
            >
              {formError && (
                <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-xs text-red-800 dark:text-red-200">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Titel *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="z. B. SOP Analgesie / Schockraum"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Kategorie
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {DOC_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Kurzbeschreibung (optional)
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Worum geht es in diesem Dokument?"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Inhalt / Richtlinie / Textnotiz
                </label>
                <textarea
                  rows={5}
                  maxLength={8000}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Hier den Text der Dienstanweisung, Checkliste oder Medikamenteninfos einfügen..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-y"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Externer Link (optional, z. B. Google Docs / PDF-Link)
                </label>
                <input
                  type="url"
                  maxLength={400}
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Datei anhängen (optional · PDF, TXT, PNG, JPG · max. 5 MB)
                </label>
                <input
                  type="file"
                  accept=".pdf,.txt,.png,.jpg,.jpeg,.webp"
                  onChange={handleFileChange}
                  className="w-full text-xs text-slate-700 dark:text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-slate-700 file:bg-slate-800 file:text-xs file:font-medium file:text-slate-100 hover:file:bg-slate-700"
                />
                {fileName && (
                  <div className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                    Ausgewählt: {fileName}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white whitespace-nowrap"
                >
                  {saving ? 'Wird gespeichert...' : 'Dokument speichern'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
