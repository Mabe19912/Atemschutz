import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Calendar,
  Check,
  Copy,
  Download,
  FileText,
  GraduationCap,
  RotateCcw,
  User,
} from 'lucide-react';
import type { Firefighter } from '../types/asu';

interface CertificateGeneratorViewProps {
  rpToken: string;
  registeredUsers?: { rpName: string; rank?: string }[];
  firefighters?: Firefighter[];
}

const ADMIN_TEMPLATE_ENDPOINT = '/api/admin/certificate-template';
// Exact 3x resolution of the 552 x 781 new SG 1 ZERTIFIKAT blanko template (DIN A4 aspect ratio)
const CANVAS_WIDTH = 1656;
const CANVAS_HEIGHT = 2343;

const COURSE_PRESETS = [
  'B1 - Grundausbildung BF',
  'B2 - Truppführer',
  'B3 - Gruppenführer',
  'B4 - Zugführer',
  'Atemschutzgeräteträger (AGT)',
  'Maschinist für Löschfahrzeuge',
  'Sprechfunker BOS',
  'ABC / Gefahrgut-Einsatz',
  'Technische Hilfeleistung',
  'Rettungssanitäter (RS)',
  'Notfallsanitäter (NotSan)',
];

type CourseFontStyle = 'serif' | 'italic' | 'modern';
type TextScalePreset = 'compact' | 'normal' | 'large';

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatGermanDate(isoDate: string): string {
  const trimmed = isoDate.trim();
  if (!trimmed) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return trimmed;
  return `${match[3]}.${match[2]}.${match[1]}`;
}

function sanitizeFilePart(value: string, fallback: string): string {
  const cleaned = value
    .trim()
    .replace(/ä/gi, (m) => (m === 'Ä' ? 'Ae' : 'ae'))
    .replace(/ö/gi, (m) => (m === 'Ö' ? 'Oe' : 'oe'))
    .replace(/ü/gi, (m) => (m === 'Ü' ? 'Ue' : 'ue'))
    .replace(/ß/g, 'ss')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
}

/**
 * Builds a valid single-page PDF 1.4 binary embedding a JPEG image at exact
 * 595 x 842 pt (DIN A4 portrait, matching the 552 x 781 aspect ratio of the template).
 */
function buildSinglePageJpegPdf(
  jpegBytes: Uint8Array<ArrayBuffer>,
  imgWidth: number,
  imgHeight: number
): Blob {
  const pageWidthPt = 595;
  const pageHeightPt = 842;
  const encoder = new TextEncoder();

  const chunks: Uint8Array<ArrayBuffer>[] = [];
  const offsets: number[] = [];
  let byteLength = 0;

  const pushStr = (text: string) => {
    const encoded = encoder.encode(text);
    const bytes = new Uint8Array(encoded.byteLength);
    bytes.set(encoded);
    chunks.push(bytes);
    byteLength += bytes.length;
  };

  const pushBytes = (bytes: Uint8Array<ArrayBuffer>) => {
    chunks.push(bytes);
    byteLength += bytes.length;
  };

  const startObj = (objNum: number) => {
    offsets[objNum] = byteLength;
    pushStr(`${objNum} 0 obj\n`);
  };

  // Header with binary marker comment
  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  // 1: Catalog
  startObj(1);
  pushStr('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  startObj(2);
  pushStr('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // 3: Page
  startObj(3);
  pushStr(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidthPt} ${pageHeightPt}] ` +
      `/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // 4: JPEG Image XObject
  startObj(4);
  pushStr(
    `<< /Type /XObject /Subtype /Image /Width ${imgWidth} /Height ${imgHeight} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  // 5: Content stream placing image full-bleed on page
  const contentStream = `q\n${pageWidthPt} 0 0 ${pageHeightPt} 0 0 cm\n/Im0 Do\nQ\n`;
  const contentBytes = encoder.encode(contentStream);
  startObj(5);
  pushStr(`<< /Length ${contentBytes.length} >>\nstream\n`);
  pushBytes(contentBytes);
  pushStr('endstream\nendobj\n');

  // Cross-reference table
  const xrefStart = byteLength;
  pushStr('xref\n0 6\n0000000000 65535 f \n');
  for (let i = 1; i <= 5; i += 1) {
    const off = String(offsets[i]).padStart(10, '0');
    pushStr(`${off} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`
  );

  return new Blob(chunks, { type: 'application/pdf' });
}

function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  baselineY: number,
  maxWidth: number,
  fontTemplate: (size: number) => string,
  baseSize: number,
  minSize: number
) {
  let size = baseSize;
  ctx.font = fontTemplate(size);
  while (size > minSize && ctx.measureText(text).width > maxWidth) {
    size -= 2;
    ctx.font = fontTemplate(size);
  }
  ctx.fillText(text, centerX, baselineY);
}

export const CertificateGeneratorView: React.FC<CertificateGeneratorViewProps> = ({
  rpToken,
  registeredUsers = [],
  firefighters = [],
}) => {
  const [participantName, setParticipantName] = useState('');
  const [courseName, setCourseName] = useState('');
  const [completionDateIso, setCompletionDateIso] = useState('');
  const [courseFontStyle, setCourseFontStyle] = useState<CourseFontStyle>('serif');
  const [textScale, setTextScale] = useState<TextScalePreset>('normal');

  const [templateImg, setTemplateImg] = useState<HTMLImageElement | null>(null);
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [fontsLoaded, setFontsLoaded] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [copiedImage, setCopiedImage] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Merge unique colleague names for fast 1-click selection
  const quickPickNames = useMemo(() => {
    const seen = new Set<string>();
    const list: { label: string; value: string }[] = [];

    for (const u of registeredUsers) {
      const fullName = [u.rank?.trim(), u.rpName?.trim()].filter(Boolean).join(' ').trim();
      const plainName = u.rpName?.trim() || '';
      const candidate = fullName || plainName;
      if (candidate && !seen.has(candidate.toLowerCase())) {
        seen.add(candidate.toLowerCase());
        list.push({
          label: u.rank ? `${u.rpName} (${u.rank})` : u.rpName,
          value: candidate,
        });
      }
    }

    for (const ff of firefighters) {
      const candidate = [ff.rank?.trim(), ff.name?.trim()].filter(Boolean).join(' ').trim();
      if (candidate && !seen.has(candidate.toLowerCase())) {
        seen.add(candidate.toLowerCase());
        list.push({
          label: ff.rank ? `${ff.name} (${ff.rank})` : ff.name,
          value: candidate,
        });
      }
    }

    return list.sort((a, b) => a.label.localeCompare(b.label, 'de'));
  }, [registeredUsers, firefighters]);

  // Load blank certificate template exclusively through the admin-protected API
  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    const controller = new AbortController();

    const loadAdminTemplate = async () => {
      try {
        const res = await fetch(ADMIN_TEMPLATE_ENDPOINT, {
          headers: { Authorization: `Bearer ${rpToken}` },
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(
            res.status === 403 || res.status === 401
              ? 'Zugriff auf die Urkundenvorlage nur für Administratoren sowie Mitarbeiter SG 1 BF und SG 2 BF.'
              : 'Blanko-Urkundenvorlage konnte nicht geladen werden.'
          );
        }
        const blob = await res.blob();
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          if (active) {
            setTemplateImg(img);
            setTemplateError(null);
          }
        };
        img.onerror = () => {
          if (active) {
            setTemplateError('Blanko-Urkundenvorlage konnte nicht dekodiert werden.');
          }
        };
        img.src = objectUrl;
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setTemplateError(
          err instanceof Error
            ? err.message
            : 'Blanko-Urkundenvorlage konnte nicht geladen werden.'
        );
      }
    };

    void loadAdminTemplate();

    return () => {
      active = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [rpToken]);

  // Ensure certificate fonts are ready before drawing
  useEffect(() => {
    let active = true;
    const loadFonts = async () => {
      try {
        if ('fonts' in document) {
          await Promise.allSettled([
            document.fonts.load('700 64px "Outfit"'),
            document.fonts.load('700 56px "Playfair Display"'),
            document.fonts.load('italic 700 56px "Playfair Display"'),
            document.fonts.load('600 38px "Public Sans"'),
          ]);
          await document.fonts.ready;
        }
      } finally {
        if (active) setFontsLoaded(true);
      }
    };
    void loadFonts();
    return () => {
      active = false;
    };
  }, []);

  const renderCertificateToCanvas = useCallback(
    (targetCanvas: HTMLCanvasElement, showPlaceholders: boolean) => {
      if (!templateImg) return;
      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return;

      targetCanvas.width = CANVAS_WIDTH;
      targetCanvas.height = CANVAS_HEIGHT;

      ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      ctx.drawImage(templateImg, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      const scaleFactor =
        textScale === 'compact' ? 0.88 : textScale === 'large' ? 1.12 : 1;

      const centerX = CANVAS_WIDTH / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';

      // 1. Teilnehmername (zwischen "BESTÄTIGEN WIR" y=1206 und oberer Goldlinie y=1329)
      const trimmedName = participantName.trim();
      if (trimmedName) {
        ctx.fillStyle = '#111111';
        drawFittedText(
          ctx,
          trimmedName,
          centerX,
          1300,
          1040,
          (size) => `700 ${size}px "Outfit", "Public Sans", sans-serif`,
          Math.round(60 * scaleFactor),
          30
        );
      } else if (showPlaceholders) {
        ctx.fillStyle = 'rgba(100, 116, 139, 0.45)';
        ctx.font = 'italic 500 40px "Public Sans", sans-serif';
        ctx.fillText('Name des Teilnehmers', centerX, 1296);
      }

      // 2. Lehrgangsname (zwischen "DIE ERFOLGREICHE TEILNAHME AM" y=1386 und unterer Goldlinie y=1491)
      const trimmedCourse = courseName.trim();
      if (trimmedCourse) {
        ctx.fillStyle = '#111111';
        if (courseFontStyle === 'serif') {
          drawFittedText(
            ctx,
            trimmedCourse,
            centerX,
            1464,
            1020,
            (size) => `700 ${size}px "Playfair Display", Georgia, serif`,
            Math.round(52 * scaleFactor),
            28
          );
        } else if (courseFontStyle === 'italic') {
          drawFittedText(
            ctx,
            trimmedCourse,
            centerX,
            1464,
            1020,
            (size) => `italic 700 ${size}px "Playfair Display", Georgia, serif`,
            Math.round(52 * scaleFactor),
            28
          );
        } else {
          drawFittedText(
            ctx,
            trimmedCourse,
            centerX,
            1464,
            1020,
            (size) => `700 ${size}px "Outfit", "Public Sans", sans-serif`,
            Math.round(50 * scaleFactor),
            26
          );
        }
      } else if (showPlaceholders) {
        ctx.fillStyle = 'rgba(100, 116, 139, 0.45)';
        ctx.font = 'italic 500 36px "Public Sans", sans-serif';
        ctx.fillText('Lehrgangsname', centerX, 1460);
      }

      // 3. Datum (über der goldenen Punktlinie bei y=1833 unterhalb von "Lehrgang beendet am:")
      const formattedDate = formatGermanDate(completionDateIso);
      if (formattedDate) {
        ctx.fillStyle = '#18181b';
        drawFittedText(
          ctx,
          formattedDate,
          centerX,
          1820,
          420,
          (size) => `600 ${size}px "Public Sans", sans-serif`,
          36,
          24
        );
      } else if (showPlaceholders) {
        ctx.fillStyle = 'rgba(100, 116, 139, 0.45)';
        ctx.font = 'italic 500 28px "Public Sans", sans-serif';
        ctx.fillText('TT.MM.JJJJ', centerX, 1818);
      }
    },
    [templateImg, participantName, courseName, completionDateIso, courseFontStyle, textScale]
  );

  // Redraw preview whenever inputs, image, or fonts change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !templateImg) return;
    renderCertificateToCanvas(canvas, true);
  }, [renderCertificateToCanvas, templateImg, fontsLoaded]);

  const buildCleanExportCanvas = useCallback((): HTMLCanvasElement | null => {
    if (!templateImg) return null;
    const offscreen = document.createElement('canvas');
    renderCertificateToCanvas(offscreen, false);
    return offscreen;
  }, [templateImg, renderCertificateToCanvas]);

  const downloadFilenameBase = useMemo(() => {
    const namePart = sanitizeFilePart(participantName, 'Blanko');
    const coursePart = sanitizeFilePart(courseName, 'Urkunde');
    return `Urkunde_${namePart}_${coursePart}`;
  }, [participantName, courseName]);

  const handleDownloadPng = () => {
    const exportCanvas = buildCleanExportCanvas();
    if (!exportCanvas) return;
    exportCanvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${downloadFilenameBase}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setExportStatus('PNG-Urkunde heruntergeladen');
      window.setTimeout(() => setExportStatus(null), 2600);
    }, 'image/png');
  };

  const handleDownloadPdf = async () => {
    const exportCanvas = buildCleanExportCanvas();
    if (!exportCanvas) return;

    const jpegBlob = await new Promise<Blob | null>((resolve) =>
      exportCanvas.toBlob((b) => resolve(b), 'image/jpeg', 0.96)
    );
    if (!jpegBlob) return;

    const jpegBuffer = await jpegBlob.arrayBuffer();
    const pdfBlob = buildSinglePageJpegPdf(
      new Uint8Array(jpegBuffer),
      exportCanvas.width,
      exportCanvas.height
    );

    const url = URL.createObjectURL(pdfBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${downloadFilenameBase}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setExportStatus('PDF-Urkunde heruntergeladen');
    window.setTimeout(() => setExportStatus(null), 2600);
  };

  const handleCopyPngToClipboard = async () => {
    const exportCanvas = buildCleanExportCanvas();
    if (!exportCanvas || !navigator.clipboard || typeof ClipboardItem === 'undefined') {
      handleDownloadPng();
      return;
    }
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        exportCanvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) return;
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopiedImage(true);
      setExportStatus('Urkunde in Zwischenablage kopiert');
      window.setTimeout(() => {
        setCopiedImage(false);
        setExportStatus(null);
      }, 2400);
    } catch {
      handleDownloadPng();
    }
  };

  const handleReset = () => {
    setParticipantName('');
    setCourseName('');
    setCompletionDateIso('');
    setCourseFontStyle('serif');
    setTextScale('normal');
  };

  return (
    <div className="space-y-6">
      {/* Eingabebereich direkt ÜBER der Blanko-Urkunde */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 p-5 sm:p-6">
        <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <Award className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <h2 className="font-['Outfit'] text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                Urkundengenerator
              </h2>
            </div>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Berufsfeuerwehr Domstadt Köln · Feuerwehrschule · Offizielle Blanko-Vorlage direkt ausfüllen und exportieren
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors hover:border-slate-300 hover:dark:border-slate-600 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Zurücksetzen
            </button>

            <button
              type="button"
              onClick={() => void handleCopyPngToClipboard()}
              disabled={!templateImg}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors hover:border-slate-300 hover:dark:border-slate-600 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {copiedImage ? (
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedImage ? 'Kopiert' : 'Kopieren'}
            </button>

            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={!templateImg}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-white transition-colors hover:border-slate-300 hover:dark:border-slate-600 hover:bg-slate-300 dark:hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              Als PNG laden
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadPdf()}
              disabled={!templateImg}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <FileText className="h-3.5 w-3.5" />
              Als PDF laden
            </button>
          </div>
        </div>

        {/* Haupt-Eingabefelder: Name, Lehrgangsname, Datum */}
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-12">
          {/* Teilnehmername */}
          <div className="md:col-span-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="cert-participant-name"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                <User className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                Name (Teilnehmer)
              </label>
              {quickPickNames.length > 0 && (
                <select
                  aria-label="Kollegen aus Personalstamm übernehmen"
                  value=""
                  onChange={(e) => {
                    if (e.target.value) setParticipantName(e.target.value);
                  }}
                  className="max-w-[165px] truncate rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-0.5 text-[11px] text-slate-700 dark:text-slate-300 focus:border-amber-500 focus:outline-none"
                >
                  <option value="">Aus Personal wählen…</option>
                  {quickPickNames.map((entry) => (
                    <option key={entry.value} value={entry.value}>
                      {entry.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <input
              id="cert-participant-name"
              type="text"
              value={participantName}
              onChange={(e) => setParticipantName(e.target.value)}
              placeholder="z. B. BM Max Mustermann"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/40"
            />
          </div>

          {/* Lehrgangsname */}
          <div className="md:col-span-5 space-y-1.5">
            <label
              htmlFor="cert-course-name"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
            >
              <GraduationCap className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              Lehrgangsname
            </label>
            <input
              id="cert-course-name"
              type="text"
              value={courseName}
              onChange={(e) => setCourseName(e.target.value)}
              placeholder="z. B. B1 - Grundausbildung BF"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/40"
            />
          </div>

          {/* Datum */}
          <div className="md:col-span-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="cert-completion-date"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                <Calendar className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                Datum (Beendet am)
              </label>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => setCompletionDateIso(getTodayIsoDate())}
                  className="text-amber-600 dark:text-amber-400 transition-colors hover:text-amber-300"
                >
                  Heute
                </button>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setCompletionDateIso('')}
                  className="text-slate-600 dark:text-slate-400 transition-colors hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Leer
                </button>
              </div>
            </div>
            <input
              id="cert-completion-date"
              type="date"
              value={completionDateIso}
              onChange={(e) => setCompletionDateIso(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/40"
            />
          </div>
        </div>

        {/* Schnellauswahl Lehrgänge + Schriftstil */}
        <div className="mt-4 flex flex-col gap-3 border-t border-slate-200/80 dark:border-slate-800/80 pt-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-slate-600 dark:text-slate-400">Lehrgänge:</span>
            {COURSE_PRESETS.map((preset) => {
              const active = courseName.trim() === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCourseName(preset)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/40'
                      : 'bg-slate-50/70 dark:bg-slate-950/70 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-slate-300 hover:dark:border-slate-700 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-0.5">
              <button
                type="button"
                onClick={() => setCourseFontStyle('serif')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  courseFontStyle === 'serif'
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Klassisch
              </button>
              <button
                type="button"
                onClick={() => setCourseFontStyle('italic')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  courseFontStyle === 'italic'
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Kursiv
              </button>
              <button
                type="button"
                onClick={() => setCourseFontStyle('modern')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  courseFontStyle === 'modern'
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Modern
              </button>
            </div>

            <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-0.5">
              {(['compact', 'normal', 'large'] as const).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setTextScale(preset)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    textScale === preset
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {preset === 'compact' ? 'Klein' : preset === 'normal' ? 'Standard' : 'Groß'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {exportStatus && (
          <div className="mt-3 flex items-center gap-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            <Check className="h-3.5 w-3.5 shrink-0" />
            <span>{exportStatus}</span>
          </div>
        )}
      </section>

      {/* Live-Vorschau der Blanko-Urkunde direkt unter den Eingabefeldern */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span>Live-Vorschau · Druckauflösung 1656 × 2343 px (DIN A4)</span>
          <span className="font-mono tabular-nums text-slate-500">
            {downloadFilenameBase}.pdf
          </span>
        </div>

        <div className="flex justify-center">
          {templateError ? (
            <div className="flex min-h-[360px] w-full max-w-[780px] flex-col items-center justify-center rounded-lg border border-red-300 dark:border-red-900/60 bg-slate-50 dark:bg-slate-950 p-8 text-center">
              <Award className="mb-3 h-10 w-10 text-red-600 dark:text-red-400" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{templateError}</p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Bitte Seite neu laden oder erneut versuchen.
              </p>
            </div>
          ) : (
            <div className="relative w-full max-w-[780px] overflow-hidden rounded-lg border border-slate-700/80 bg-white shadow-2xl shadow-black/60">
              {!templateImg && (
                <div className="flex aspect-[1656/2343] w-full items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-600 dark:text-slate-400">
                  Blanko-Urkunde wird geladen…
                </div>
              )}
              <canvas
                ref={canvasRef}
                aria-label="Live-Vorschau der generierten Urkunde"
                className={`block h-auto w-full ${templateImg ? '' : 'hidden'}`}
              />
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
