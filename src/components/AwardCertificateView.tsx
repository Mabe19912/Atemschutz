import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Calendar,
  Check,
  Copy,
  Download,
  FileText,
  RotateCcw,
  Sparkles,
  User,
} from 'lucide-react';
import type { Firefighter } from '../types/asu';

interface AwardCertificateViewProps {
  rpToken: string;
  registeredUsers?: { rpName: string; rank?: string }[];
  firefighters?: Firefighter[];
}

const SG2_BASE_TEMPLATE_ENDPOINT = '/api/sg2/promotion-certificate-template';
// Exact 3x resolution of the 583 x 783 official SG 2 template for crisp print & PDF export
const CANVAS_WIDTH = 1749;
const CANVAS_HEIGHT = 2349;

const DEFAULT_AWARD_LINE_1 = 'DIE AUSZEICHNUNG FÜR BESONDERE LEISTUNGEN';
const DEFAULT_AWARD_LINE_2 = 'IN DER BERUFSFEUERWEHR';

const AWARD_PRESETS: Array<{ label: string; line1: string; line2: string }> = [
  {
    label: 'Besondere Leistungen (Standard)',
    line1: 'DIE AUSZEICHNUNG FÜR BESONDERE LEISTUNGEN',
    line2: 'IN DER BERUFSFEUERWEHR',
  },
  {
    label: 'Herausragender Einsatz',
    line1: 'DIE AUSZEICHNUNG FÜR HERAUSRAGENDEN EINSATZ',
    line2: 'IM DIENST DER BERUFSFEUERWEHR KÖLN',
  },
  {
    label: 'Vorbildliche Dienstführung',
    line1: 'DIE AUSZEICHNUNG FÜR VORBILDLICHE DIENSTFÜHRUNG',
    line2: 'IN DER BERUFSFEUERWEHR DOMSTADT KÖLN',
  },
  {
    label: 'Langjährige Treue Dienste',
    line1: 'DIE AUSZEICHNUNG FÜR LANGJÄHRIGE TREUE DIENSTE',
    line2: 'IN DER BERUFSFEUERWEHR',
  },
];

type NameFontStyle = 'serif' | 'italic' | 'modern';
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

function buildSinglePageJpegPdf(
  jpegBytes: Uint8Array<ArrayBuffer>,
  imgWidth: number,
  imgHeight: number
): Blob {
  const pageWidthPt = 595;
  const pageHeightPt = 799;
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

function drawTrackedCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  baselineY: number,
  trackingPx: number
) {
  const chars = Array.from(text);
  if (chars.length === 0) return;
  let totalWidth = 0;
  const widths = chars.map((ch) => {
    const w = ctx.measureText(ch).width;
    totalWidth += w;
    return w;
  });
  totalWidth += trackingPx * (chars.length - 1);
  let cursorX = centerX - totalWidth / 2;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i += 1) {
    ctx.fillText(chars[i], cursorX, baselineY);
    cursorX += widths[i] + trackingPx;
  }
  ctx.textAlign = prevAlign;
}

export const AwardCertificateView: React.FC<AwardCertificateViewProps> = ({
  rpToken,
  registeredUsers = [],
  firefighters = [],
}) => {
  const [recipientName, setRecipientName] = useState('');
  const [awardLine1, setAwardLine1] = useState(DEFAULT_AWARD_LINE_1);
  const [awardLine2, setAwardLine2] = useState(DEFAULT_AWARD_LINE_2);
  const [awardDateIso, setAwardDateIso] = useState('');
  const [nameFontStyle, setNameFontStyle] = useState<NameFontStyle>('serif');
  const [textScale, setTextScale] = useState<TextScalePreset>('normal');

  const [templateImg, setTemplateImg] = useState<HTMLImageElement | null>(null);
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [fontsLoaded, setFontsLoaded] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [copiedImage, setCopiedImage] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    const controller = new AbortController();

    const loadTemplate = async () => {
      try {
        const res = await fetch(SG2_BASE_TEMPLATE_ENDPOINT, {
          headers: { Authorization: `Bearer ${rpToken}` },
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(
            res.status === 403 || res.status === 401
              ? 'Zugriff auf die Verleihungsurkunden-Vorlage nur für Administratoren und Mitarbeiter SG 2 BF.'
              : 'Blanko-Vorlage für Verleihungsurkunde konnte nicht geladen werden.'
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
            setTemplateError('Vorlage für Verleihungsurkunde konnte nicht geladen werden.');
          }
        };
        img.src = objectUrl;
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setTemplateError(
          err instanceof Error
            ? err.message
            : 'Vorlage für Verleihungsurkunde konnte nicht geladen werden.'
        );
      }
    };

    void loadTemplate();

    return () => {
      active = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [rpToken]);

  useEffect(() => {
    let active = true;
    const loadFonts = async () => {
      try {
        if ('fonts' in document) {
          await Promise.allSettled([
            document.fonts.load('800 96px "Outfit"'),
            document.fonts.load('700 66px "Outfit"'),
            document.fonts.load('700 62px "Playfair Display"'),
            document.fonts.load('italic 700 62px "Playfair Display"'),
            document.fonts.load('500 42px "Public Sans"'),
            document.fonts.load('600 36px "Public Sans"'),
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
      // 1. Official SG 2 frame, crest, skyline, flame, round stamp, and Jake Hunter / Kitty Maske signatures
      ctx.drawImage(templateImg, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      const srcW = templateImg.naturalWidth || 583;
      const srcH = templateImg.naturalHeight || 783;
      const sx = srcW / CANVAS_WIDTH;
      const sy = srcH / CANVAS_HEIGHT;

      // 2. Seamlessly cover the old title strip ("BEFÖRDERUNGSURKUNDE") by stretching the clean paper strip directly below it
      ctx.drawImage(
        templateImg,
        Math.round(120 * sx),
        Math.round(714 * sy),
        Math.round(1509 * sx),
        Math.max(2, Math.round(12 * sy)),
        120,
        594,
        1509,
        124
      );

      // 3. Seamlessly cover the old promotion middle block while preserving left Cologne Cathedral spires & right crest watermark
      //    a) Cover "BESTÄTIGEN WIR" (center only)
      ctx.drawImage(
        templateImg,
        Math.round(540 * sx),
        Math.round(1218 * sy),
        Math.round(670 * sx),
        Math.max(2, Math.round(18 * sy)),
        540,
        1152,
        670,
        72
      );
      //    b) Cover the old lines & promotion wording (y=1246..1868, x=265..1485) using the clean blank paper band (y=1358..1396)
      //       which preserves the subtle parchment tone & inner-right crest watermark transition
      ctx.drawImage(
        templateImg,
        Math.round(265 * sx),
        Math.round(1358 * sy),
        Math.round(1220 * sx),
        Math.max(4, Math.round(38 * sy)),
        265,
        1246,
        1220,
        622
      );

      const scaleFactor =
        textScale === 'compact' ? 0.88 : textScale === 'large' ? 1.12 : 1;
      const centerX = CANVAS_WIDTH / 2;

      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';

      // 4. Crisp official title: VERLEIHUNGSURKUNDE
      ctx.fillStyle = '#0c1117';
      ctx.font = '800 94px "Outfit", "Public Sans", sans-serif';
      drawTrackedCenteredText(ctx, 'VERLEIHUNGSURKUNDE', centerX, 694, 4);

      // 5. "VERLEIHEN WIR" (matching exact position & letter-spacing of the official layout)
      ctx.fillStyle = '#181c22';
      ctx.font = '500 40px "Public Sans", sans-serif';
      drawTrackedCenteredText(ctx, 'VERLEIHEN WIR', centerX, 1208, 9);

      // 6. Dotted golden recipient line
      const lineY = 1472;
      ctx.save();
      ctx.strokeStyle = '#9f824b';
      ctx.lineWidth = 3.2;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(418, lineY);
      ctx.lineTo(1331, lineY);
      ctx.stroke();
      ctx.restore();

      // 7. Empfängername direkt über der gepunkteten Goldlinie
      const trimmedName = recipientName.trim();
      if (trimmedName) {
        ctx.fillStyle = '#111111';
        if (nameFontStyle === 'serif') {
          drawFittedText(
            ctx,
            trimmedName,
            centerX,
            lineY - 22,
            920,
            (size) => `700 ${size}px "Playfair Display", Georgia, serif`,
            Math.round(64 * scaleFactor),
            32
          );
        } else if (nameFontStyle === 'italic') {
          drawFittedText(
            ctx,
            trimmedName,
            centerX,
            lineY - 22,
            920,
            (size) => `italic 700 ${size}px "Playfair Display", Georgia, serif`,
            Math.round(64 * scaleFactor),
            32
          );
        } else {
          drawFittedText(
            ctx,
            trimmedName,
            centerX,
            lineY - 22,
            920,
            (size) => `700 ${size}px "Outfit", "Public Sans", sans-serif`,
            Math.round(60 * scaleFactor),
            30
          );
        }
      } else if (showPlaceholders) {
        ctx.fillStyle = 'rgba(100, 116, 139, 0.45)';
        ctx.font = 'italic 500 42px "Public Sans", sans-serif';
        ctx.fillText('Name des Empfängers', centerX, lineY - 24);
      }

      // 8. Auszeichnungstext (Standard: DIE AUSZEICHNUNG FÜR BESONDERE LEISTUNGEN / IN DER BERUFSFEUERWEHR)
      const cleanLine1 = awardLine1.trim() || DEFAULT_AWARD_LINE_1;
      const cleanLine2 = awardLine2.trim();
      ctx.fillStyle = '#161a20';
      drawFittedText(
        ctx,
        cleanLine1.toUpperCase(),
        centerX,
        1576,
        1180,
        (size) => `500 ${size}px "Public Sans", sans-serif`,
        38,
        24
      );
      if (cleanLine2) {
        drawFittedText(
          ctx,
          cleanLine2.toUpperCase(),
          centerX,
          1628,
          1180,
          (size) => `500 ${size}px "Public Sans", sans-serif`,
          38,
          24
        );
      }

      // 9. "Verliehen am:" + gepunktete Datumslinie + Datum
      const dateLineY = 1808;
      const labelText = 'Verliehen am:';
      ctx.font = '500 32px "Public Sans", sans-serif';
      ctx.fillStyle = '#18181b';
      const labelWidth = ctx.measureText(labelText).width;
      const dottedWidth = 340;
      const gap = 14;
      const blockStartX = centerX - (labelWidth + gap + dottedWidth) / 2;

      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillText(labelText, blockStartX, dateLineY);

      const dotStartX = blockStartX + labelWidth + gap;
      const dotEndX = dotStartX + dottedWidth;
      ctx.strokeStyle = '#33373d';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(dotStartX, dateLineY + 2);
      ctx.lineTo(dotEndX, dateLineY + 2);
      ctx.stroke();
      ctx.restore();

      const dateCenterX = dotStartX + dottedWidth / 2;
      const formattedDate = formatGermanDate(awardDateIso);
      if (formattedDate) {
        ctx.fillStyle = '#14171c';
        drawFittedText(
          ctx,
          formattedDate,
          dateCenterX,
          dateLineY - 7,
          dottedWidth - 16,
          (size) => `600 ${size}px "Public Sans", sans-serif`,
          34,
          22
        );
      } else if (showPlaceholders) {
        ctx.fillStyle = 'rgba(100, 116, 139, 0.45)';
        ctx.font = 'italic 500 26px "Public Sans", sans-serif';
        ctx.fillText('TT.MM.JJJJ', dateCenterX, dateLineY - 8);
      }
    },
    [templateImg, recipientName, awardLine1, awardLine2, awardDateIso, nameFontStyle, textScale]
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
    const namePart = sanitizeFilePart(recipientName, 'Blanko');
    return `Verleihungsurkunde_${namePart}`;
  }, [recipientName]);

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
      setExportStatus('PNG-Verleihungsurkunde heruntergeladen');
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
    setExportStatus('PDF-Verleihungsurkunde heruntergeladen');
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
    setRecipientName('');
    setAwardLine1(DEFAULT_AWARD_LINE_1);
    setAwardLine2(DEFAULT_AWARD_LINE_2);
    setAwardDateIso('');
    setNameFontStyle('serif');
    setTextScale('normal');
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 p-5 sm:p-6">
        <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <Award className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <h2 className="font-['Outfit'] text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                Verleihungsurkunden (SG 2 BF)
              </h2>
            </div>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Sachgebiet 2 · Berufsfeuerwehr Domstadt Köln · Auszeichnung für besondere Leistungen direkt ausfüllen und exportieren
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors hover:bg-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Zurücksetzen
            </button>

            <button
              type="button"
              onClick={() => void handleCopyPngToClipboard()}
              disabled={!templateImg}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors hover:bg-slate-200 dark:hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-white transition-colors hover:bg-slate-300 dark:hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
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

        {/* Haupt-Eingabefelder: Empfänger, Datum, Auszeichnungstext */}
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="award-recipient-name"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                <User className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                Name des Empfängers
              </label>
              {quickPickNames.length > 0 && (
                <select
                  aria-label="Kollegen aus Personalstamm übernehmen"
                  value=""
                  onChange={(e) => {
                    if (e.target.value) setRecipientName(e.target.value);
                  }}
                  className="max-w-[175px] truncate rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-0.5 text-[11px] text-slate-700 dark:text-slate-300 focus:border-amber-500 focus:outline-none"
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
              id="award-recipient-name"
              type="text"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="z. B. HBM Max Mustermann"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/40"
            />
          </div>

          <div className="md:col-span-4 space-y-1.5">
            <label
              htmlFor="award-line-1"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              Auszeichnungstext (Zeile 1 &amp; 2)
            </label>
            <div className="space-y-1.5">
              <input
                id="award-line-1"
                type="text"
                value={awardLine1}
                onChange={(e) => setAwardLine1(e.target.value)}
                placeholder={DEFAULT_AWARD_LINE_1}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none"
              />
              <input
                aria-label="Auszeichnungstext Zeile 2"
                type="text"
                value={awardLine2}
                onChange={(e) => setAwardLine2(e.target.value)}
                placeholder={DEFAULT_AWARD_LINE_2}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="award-date"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                <Calendar className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                Verliehen am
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
              id="award-date"
              type="date"
              value={awardDateIso}
              onChange={(e) => setAwardDateIso(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/40"
            />
          </div>
        </div>

        {/* Schnellauswahl Vorlagen + Schriftstil */}
        <div className="mt-4 flex flex-col gap-3 border-t border-slate-200/80 dark:border-slate-800/80 pt-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-slate-600 dark:text-slate-400">Textvorlagen:</span>
            {AWARD_PRESETS.map((preset) => {
              const active =
                awardLine1.trim().toUpperCase() === preset.line1 &&
                awardLine2.trim().toUpperCase() === preset.line2;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setAwardLine1(preset.line1);
                    setAwardLine2(preset.line2);
                  }}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/40'
                      : 'bg-slate-50/70 dark:bg-slate-950/70 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-slate-300 hover:dark:border-slate-700'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-0.5">
              {(['serif', 'italic', 'modern'] as const).map((styleKey) => (
                <button
                  key={styleKey}
                  type="button"
                  onClick={() => setNameFontStyle(styleKey)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    nameFontStyle === styleKey
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {styleKey === 'serif' ? 'Klassisch' : styleKey === 'italic' ? 'Kursiv' : 'Modern'}
                </button>
              ))}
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

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span>Live-Vorschau · Druckauflösung 1749 × 2349 px</span>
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
                <div className="flex aspect-[1749/2349] w-full items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-600 dark:text-slate-400">
                  Verleihungsurkunde wird geladen…
                </div>
              )}
              <canvas
                ref={canvasRef}
                aria-label="Live-Vorschau der Verleihungsurkunde"
                className={`block h-auto w-full ${templateImg ? '' : 'hidden'}`}
              />
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
