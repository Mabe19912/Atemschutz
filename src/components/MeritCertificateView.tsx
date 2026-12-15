import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  Copy,
  Download,
  FileText,
  Medal,
  RotateCcw,
  Shield,
  User,
} from 'lucide-react';
import type { Firefighter } from '../types/asu';

interface MeritCertificateViewProps {
  rpToken: string;
  registeredUsers?: { rpName: string; rank?: string }[];
  firefighters?: Firefighter[];
}

type MeritTier = 'bronze' | 'silber' | 'gold';
type NameFontStyle = 'modern' | 'serif' | 'italic';
type TextScalePreset = 'compact' | 'normal' | 'large';

interface MeritTierConfig {
  id: MeritTier;
  label: string;
  title: string;
  subtitle: string;
  activeClass: string;
  iconClass: string;
  fileSlug: string;
}

const MERIT_TIERS: MeritTierConfig[] = [
  {
    id: 'bronze',
    label: 'Bronze',
    title: 'Verdienstkreuz in Bronze',
    subtitle: 'Auszeichnung Stufe 1 · Band & Kreuz in Bronze',
    activeClass: 'border-amber-600/80 bg-amber-50 dark:bg-amber-950/35 text-amber-800 dark:text-amber-200',
    iconClass: 'text-amber-500',
    fileSlug: 'Bronze',
  },
  {
    id: 'silber',
    label: 'Silber',
    title: 'Verdienstkreuz in Silber',
    subtitle: 'Auszeichnung Stufe 2 · Band & Kreuz in Silber',
    activeClass: 'border-slate-400/80 bg-slate-100/80 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100',
    iconClass: 'text-slate-700 dark:text-slate-300',
    fileSlug: 'Silber',
  },
  {
    id: 'gold',
    label: 'Gold',
    title: 'Verdienstkreuz in Gold',
    subtitle: 'Höchste Stufe 3 · Steckkreuz in Gold',
    activeClass: 'border-yellow-500/80 bg-yellow-50 dark:bg-yellow-950/35 text-yellow-800 dark:text-yellow-200',
    iconClass: 'text-yellow-600 dark:text-yellow-400',
    fileSlug: 'Gold',
  },
];

// Exact 3x resolution of the 584 x 781 blank Verleihungsurkunden for crisp print & PDF export
const CANVAS_WIDTH = 1752;
const CANVAS_HEIGHT = 2343;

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
 * 595 x 796 pt (matching the 584 x 781 aspect ratio of the Verleihungsurkunde).
 */
function buildSinglePageJpegPdf(
  jpegBytes: Uint8Array<ArrayBuffer>,
  imgWidth: number,
  imgHeight: number
): Blob {
  const pageWidthPt = 595;
  const pageHeightPt = 796;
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

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  startObj(1);
  pushStr('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  startObj(2);
  pushStr('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  startObj(3);
  pushStr(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidthPt} ${pageHeightPt}] ` +
      `/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  startObj(4);
  pushStr(
    `<< /Type /XObject /Subtype /Image /Width ${imgWidth} /Height ${imgHeight} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  const contentStream = `q\n${pageWidthPt} 0 0 ${pageHeightPt} 0 0 cm\n/Im0 Do\nQ\n`;
  const contentBytes = encoder.encode(contentStream);
  startObj(5);
  pushStr(`<< /Length ${contentBytes.length} >>\nstream\n`);
  pushBytes(contentBytes);
  pushStr('endstream\nendobj\n');

  const xrefStart = byteLength;
  pushStr('xref\n0 6\n0000000000 65535 f \n');
  for (let i = 1; i <= 5; i += 1) {
    const off = String(offsets[i]).padStart(10, '0');
    pushStr(`${off} 00000 n \n`);
  }

  pushStr(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);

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

export const MeritCertificateView: React.FC<MeritCertificateViewProps> = ({
  rpToken,
  registeredUsers = [],
  firefighters = [],
}) => {
  const [selectedTier, setSelectedTier] = useState<MeritTier>('bronze');
  const [recipientRank, setRecipientRank] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [awardDateIso, setAwardDateIso] = useState('');
  const [nameFontStyle, setNameFontStyle] = useState<NameFontStyle>('serif');
  const [textScale, setTextScale] = useState<TextScalePreset>('normal');

  const [templateImg, setTemplateImg] = useState<HTMLImageElement | null>(null);
  const [templateLoading, setTemplateLoading] = useState(true);
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [fontsLoaded, setFontsLoaded] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [copiedImage, setCopiedImage] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageCacheRef = useRef<Partial<Record<MeritTier, HTMLImageElement>>>({});
  const objectUrlsRef = useRef<string[]>([]);

  const activeTierConfig = useMemo(
    () => MERIT_TIERS.find((t) => t.id === selectedTier) || MERIT_TIERS[0],
    [selectedTier]
  );

  // Merge unique colleagues for fast 1-click fill (populates both rank & name)
  const quickPickPersonnel = useMemo(() => {
    const seen = new Set<string>();
    const list: { key: string; label: string; name: string; rank: string }[] = [];

    for (const u of registeredUsers) {
      const name = u.rpName?.trim() || '';
      const rank = u.rank?.trim() || '';
      if (name && !seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        list.push({
          key: `u_${name.toLowerCase()}`,
          label: rank ? `${name} (${rank})` : name,
          name,
          rank,
        });
      }
    }

    for (const ff of firefighters) {
      const name = ff.name?.trim() || '';
      const rank = ff.rank?.trim() || '';
      if (name && !seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        list.push({
          key: `ff_${name.toLowerCase()}`,
          label: rank ? `${name} (${rank})` : name,
          name,
          rank,
        });
      }
    }

    return list.sort((a, b) => a.label.localeCompare(b.label, 'de'));
  }, [registeredUsers, firefighters]);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      for (const url of objectUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      objectUrlsRef.current = [];
    };
  }, []);

  // Load selected merit badge template via Admin + SG 2 protected endpoint (with per-tier memory cache)
  useEffect(() => {
    const cached = imageCacheRef.current[selectedTier];
    if (cached) {
      setTemplateImg(cached);
      setTemplateLoading(false);
      setTemplateError(null);
      return;
    }

    let active = true;
    const controller = new AbortController();
    setTemplateLoading(true);
    setTemplateError(null);

    const loadTierTemplate = async () => {
      try {
        const res = await fetch(
          `/api/sg2/merit-certificate-template/${encodeURIComponent(selectedTier)}`,
          {
            headers: { Authorization: `Bearer ${rpToken}` },
            signal: controller.signal,
          }
        );
        if (!res.ok) {
          throw new Error(
            res.status === 403 || res.status === 401
              ? 'Zugriff auf Verdienstabzeichen-Urkunden nur für Administratoren und Mitarbeiter des Sachgebietes 2.'
              : 'Blanko-Verleihungsurkunde konnte nicht geladen werden.'
          );
        }
        const blob = await res.blob();
        if (!active) return;
        const objectUrl = URL.createObjectURL(blob);
        objectUrlsRef.current.push(objectUrl);
        const img = new Image();
        img.onload = () => {
          imageCacheRef.current[selectedTier] = img;
          if (active) {
            setTemplateImg(img);
            setTemplateLoading(false);
            setTemplateError(null);
          }
        };
        img.onerror = () => {
          if (active) {
            setTemplateLoading(false);
            setTemplateError('Blanko-Verleihungsurkunde konnte nicht dekodiert werden.');
          }
        };
        img.src = objectUrl;
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setTemplateLoading(false);
        setTemplateError(
          err instanceof Error
            ? err.message
            : 'Blanko-Verleihungsurkunde konnte nicht geladen werden.'
        );
      }
    };

    void loadTierTemplate();

    return () => {
      active = false;
      controller.abort();
    };
  }, [rpToken, selectedTier]);

  // Ensure certificate fonts are ready before drawing
  useEffect(() => {
    let active = true;
    const loadFonts = async () => {
      try {
        if ('fonts' in document) {
          await Promise.allSettled([
            document.fonts.load('700 62px "Outfit"'),
            document.fonts.load('700 58px "Playfair Display"'),
            document.fonts.load('italic 700 58px "Playfair Display"'),
            document.fonts.load('600 34px "Public Sans"'),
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

  const combinedRecipientLine = useMemo(
    () => [recipientRank.trim(), recipientName.trim()].filter(Boolean).join(' '),
    [recipientRank, recipientName]
  );

  const renderCertificateToCanvas = useCallback(
    (targetCanvas: HTMLCanvasElement, showPlaceholders: boolean) => {
      if (!templateImg) return;
      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return;

      targetCanvas.width = CANVAS_WIDTH;
      targetCanvas.height = CANVAS_HEIGHT;

      ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(templateImg, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      const scaleFactor =
        textScale === 'compact' ? 0.88 : textScale === 'large' ? 1.12 : 1;

      // Exact center of the dotted name line (x=141..441 on 584px -> center 291 * 3 = 873, y=485 * 3 = 1455)
      const nameCenterX = 873;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';

      if (combinedRecipientLine) {
        ctx.fillStyle = '#111111';
        if (nameFontStyle === 'serif') {
          drawFittedText(
            ctx,
            combinedRecipientLine,
            nameCenterX,
            1438,
            880,
            (size) => `700 ${size}px "Playfair Display", Georgia, serif`,
            Math.round(58 * scaleFactor),
            28
          );
        } else if (nameFontStyle === 'italic') {
          drawFittedText(
            ctx,
            combinedRecipientLine,
            nameCenterX,
            1438,
            880,
            (size) => `italic 700 ${size}px "Playfair Display", Georgia, serif`,
            Math.round(58 * scaleFactor),
            28
          );
        } else {
          drawFittedText(
            ctx,
            combinedRecipientLine,
            nameCenterX,
            1438,
            880,
            (size) => `700 ${size}px "Outfit", "Public Sans", sans-serif`,
            Math.round(56 * scaleFactor),
            28
          );
        }
      } else if (showPlaceholders) {
        ctx.fillStyle = 'rgba(100, 116, 139, 0.45)';
        ctx.font = 'italic 500 38px "Public Sans", sans-serif';
        ctx.fillText('Dienstgrad & Name des Empfängers', nameCenterX, 1436);
      }

      // Exact center of the "Verliehen am: .................." dotted line (x=275..382 -> center 328.5 * 3 = 986, y=616 * 3 = 1848)
      const formattedDate = formatGermanDate(awardDateIso);
      if (formattedDate) {
        ctx.fillStyle = '#18181b';
        drawFittedText(
          ctx,
          formattedDate,
          986,
          1841,
          300,
          (size) => `600 ${size}px "Public Sans", sans-serif`,
          31,
          20
        );
      } else if (showPlaceholders) {
        ctx.fillStyle = 'rgba(100, 116, 139, 0.45)';
        ctx.font = 'italic 500 24px "Public Sans", sans-serif';
        ctx.fillText('TT.MM.JJJJ', 986, 1840);
      }
    },
    [templateImg, combinedRecipientLine, awardDateIso, nameFontStyle, textScale]
  );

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
    const namePart = sanitizeFilePart(combinedRecipientLine, 'Blanko');
    return `Verdienstkreuz_${activeTierConfig.fileSlug}_${namePart}`;
  }, [combinedRecipientLine, activeTierConfig.fileSlug]);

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
      setExportStatus(`PNG-Urkunde (${activeTierConfig.label}) heruntergeladen`);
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
    setExportStatus(`PDF-Urkunde (${activeTierConfig.label}) heruntergeladen`);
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
      setExportStatus('Verleihungsurkunde in Zwischenablage kopiert');
      window.setTimeout(() => {
        setCopiedImage(false);
        setExportStatus(null);
      }, 2400);
    } catch {
      handleDownloadPng();
    }
  };

  const handleReset = () => {
    setRecipientRank('');
    setRecipientName('');
    setAwardDateIso('');
    setNameFontStyle('serif');
    setTextScale('normal');
  };

  return (
    <div className="space-y-6">
      {/* Eingabebereich direkt ÜBER der Blanko-Verleihungsurkunde */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 p-5 sm:p-6">
        <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <Medal className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <h2 className="font-['Outfit'] text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                Verdienstabzeichen
              </h2>
            </div>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Berufsfeuerwehr Domstadt Köln · Sachgebiet 2 (Verwaltung) · Verleihungsurkunde für Bronze, Silber oder Gold ausstellen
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
              disabled={!templateImg || templateLoading}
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
              disabled={!templateImg || templateLoading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-white transition-colors hover:border-slate-300 hover:dark:border-slate-600 hover:bg-slate-300 dark:hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              Als PNG laden
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadPdf()}
              disabled={!templateImg || templateLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <FileText className="h-3.5 w-3.5" />
              Als PDF laden
            </button>
          </div>
        </div>

        {/* Auswahl des Verdienstabzeichens: Bronze, Silber, Gold */}
        <div className="mt-5">
          <div className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
            Verdienstabzeichen auswählen
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {MERIT_TIERS.map((tier) => {
              const active = selectedTier === tier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => setSelectedTier(tier.id)}
                  className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-left transition-colors ${
                    active
                      ? tier.activeClass
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 text-slate-700 dark:text-slate-300 hover:border-slate-300 hover:dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-950'
                  }`}
                >
                  <Medal className={`mt-0.5 h-5 w-5 shrink-0 ${tier.iconClass}`} />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold leading-snug">{tier.title}</div>
                    <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{tier.subtitle}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Haupt-Eingabefelder: Dienstgrad (optional), Name, Datum */}
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-12">
          {/* Dienstgrad (optional) */}
          <div className="md:col-span-3 space-y-1.5">
            <label
              htmlFor="merit-recipient-rank"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
            >
              <Shield className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              Dienstgrad (optional)
            </label>
            <input
              id="merit-recipient-rank"
              type="text"
              value={recipientRank}
              onChange={(e) => setRecipientRank(e.target.value)}
              placeholder="z. B. Oberbrandmeister"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/40"
            />
          </div>

          {/* Empfängername */}
          <div className="md:col-span-5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="merit-recipient-name"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                <User className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                Name (Auszeichnung an)
              </label>
              {quickPickPersonnel.length > 0 && (
                <select
                  aria-label="Mitarbeiter aus Personalstamm übernehmen"
                  value=""
                  onChange={(e) => {
                    const picked = quickPickPersonnel.find((p) => p.key === e.target.value);
                    if (picked) {
                      setRecipientName(picked.name);
                      setRecipientRank(picked.rank);
                    }
                  }}
                  className="max-w-[175px] truncate rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-0.5 text-[11px] text-slate-700 dark:text-slate-300 focus:border-amber-500 focus:outline-none"
                >
                  <option value="">Aus Personal wählen…</option>
                  {quickPickPersonnel.map((entry) => (
                    <option key={entry.key} value={entry.key}>
                      {entry.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <input
              id="merit-recipient-name"
              type="text"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="z. B. Max Mustermann"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/40"
            />
          </div>

          {/* Verleihungsdatum */}
          <div className="md:col-span-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="merit-award-date"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                <Calendar className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                Datum (Verliehen am)
              </label>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => setAwardDateIso(getTodayIsoDate())}
                  className="text-amber-600 dark:text-amber-400 transition-colors hover:text-amber-300"
                >
                  Heute
                </button>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setAwardDateIso('')}
                  className="text-slate-600 dark:text-slate-400 transition-colors hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Leer
                </button>
              </div>
            </div>
            <input
              id="merit-award-date"
              type="date"
              value={awardDateIso}
              onChange={(e) => setAwardDateIso(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/40"
            />
          </div>
        </div>

        {/* Schriftstil & Schriftgröße */}
        <div className="mt-4 flex flex-col gap-3 border-t border-slate-200/80 dark:border-slate-800/80 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs text-slate-600 dark:text-slate-400">
            Aktuelle Vorlage: <span className="font-semibold text-slate-800 dark:text-slate-200">{activeTierConfig.title}</span>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-0.5">
              <button
                type="button"
                onClick={() => setNameFontStyle('serif')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  nameFontStyle === 'serif'
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Klassisch
              </button>
              <button
                type="button"
                onClick={() => setNameFontStyle('italic')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  nameFontStyle === 'italic'
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Kursiv
              </button>
              <button
                type="button"
                onClick={() => setNameFontStyle('modern')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  nameFontStyle === 'modern'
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

      {/* Live-Vorschau der ausgewählten Verleihungsurkunde direkt unter den Eingabefeldern */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span>
            Live-Vorschau · {activeTierConfig.title} · Druckauflösung 1752 × 2343 px
          </span>
          <span className="font-mono tabular-nums text-slate-500">
            {downloadFilenameBase}.pdf
          </span>
        </div>

        <div className="flex justify-center">
          {templateError ? (
            <div className="flex min-h-[360px] w-full max-w-[780px] flex-col items-center justify-center rounded-lg border border-red-300 dark:border-red-900/60 bg-slate-50 dark:bg-slate-950 p-8 text-center">
              <Medal className="mb-3 h-10 w-10 text-red-600 dark:text-red-400" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{templateError}</p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Bitte Seite neu laden oder erneut versuchen.
              </p>
            </div>
          ) : (
            <div className="relative w-full max-w-[780px] overflow-hidden rounded-lg border border-slate-700/80 bg-white shadow-2xl shadow-black/60">
              {(!templateImg || templateLoading) && (
                <div className="flex aspect-[584/781] w-full items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-600 dark:text-slate-400">
                  Vorlage ({activeTierConfig.title}) wird geladen…
                </div>
              )}
              <canvas
                ref={canvasRef}
                aria-label={`Live-Vorschau der Verleihungsurkunde (${activeTierConfig.title})`}
                className={`block h-auto w-full ${templateImg && !templateLoading ? '' : 'hidden'}`}
              />
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
