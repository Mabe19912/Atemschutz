import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  Copy,
  Download,
  FileSignature,
  FileText,
  Hash,
  PenTool,
  RotateCcw,
  Shield,
  User,
} from 'lucide-react';
import type { Firefighter } from '../types/asu';

interface AdmissionCertificateViewProps {
  currentUserName?: string;
  currentUserRank?: string;
  registeredUsers?: { rpName: string; rank?: string }[];
  firefighters?: Firefighter[];
}

type ScopeKey = 'lna' | 'orgl' | 'na' | 'b3' | 'b4' | 'b5' | 'sonstige';
type SignatureFontStyle = 'brush' | 'hand';

interface ScopeOption {
  key: ScopeKey;
  prefix: string;
  boldPart: string;
  suffix?: string;
  shortLabel: string;
}

const SCOPE_OPTIONS: ScopeOption[] = [
  { key: 'lna', prefix: 'Leitender Notarzt ', boldPart: '(LNA)', shortLabel: 'LNA' },
  {
    key: 'orgl',
    prefix: 'Organisatorischer Leiter Rettungsdienst ',
    boldPart: '(OrgL)',
    shortLabel: 'OrgL',
  },
  { key: 'na', prefix: 'Notarzt ', boldPart: '(NA)', shortLabel: 'Notarzt (NA)' },
  {
    key: 'b3',
    prefix: 'Fortbildung / Qualifikation ',
    boldPart: 'B3',
    shortLabel: 'B3 (Gruppenführer)',
  },
  {
    key: 'b4',
    prefix: 'Fortbildung / Qualifikation ',
    boldPart: 'B4',
    shortLabel: 'B4 (Zugführer)',
  },
  {
    key: 'b5',
    prefix: 'Fortbildung / Qualifikation ',
    boldPart: 'B5',
    shortLabel: 'B5 (Verbandsführer)',
  },
  {
    key: 'sonstige',
    prefix: 'Sonstige Funktionen Unterweisung / Sonderzulassung:',
    boldPart: '',
    shortLabel: 'Sonstige / Sonderzulassung',
  },
];

const ISSUER_POSITION_PRESETS = [
  'Leitung Sachgebiet 2 Verwaltung',
  'Stellv. Leitung Sachgebiet 2 Verwaltung',
  'Sachbearbeiter Sachgebiet 2 Verwaltung',
  'Amtsleitung Berufsfeuerwehr Köln',
];

// High-res DIN A4 portrait canvas (200 DPI -> 1654 x 2339 px, exact 595 x 842 pt PDF)
const CANVAS_WIDTH = 1654;
const CANVAS_HEIGHT = 2339;
const WATERMARK_SRC = '/assets/aistudio/ElevenLabs_Background_removal_c995a961.png';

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

function formatDisplayRecipient(rawName: string): string {
  const trimmed = rawName.trim();
  if (!trimmed) return '[Name, Vorname]';
  if (trimmed.includes(',')) {
    const parts = trimmed
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[1]} ${parts[0]}`;
    }
  }
  return trimmed;
}

function buildTextTemplate(key: ScopeKey, rawName: string, rawRank: string): string {
  const person = formatDisplayRecipient(rawName);
  const rankPart = rawRank.trim() ? `, ${rawRank.trim()},` : '';
  switch (key) {
    case 'b4':
      return `Hiermit wird ${person}${rankPart} die Zulassung zum Lehrgang B4 im Feuerwehrtechnischen Dienst der Berufsfeuerwehr Köln erteilt. Der Lehrgang B4 folgt auf B3. Der B4 qualifiziert zur Führung eines Zuges im Einsatzdienst. Mit erfolgreichem Abschluss ist die Wahrnehmung der Aufgaben eines Zugführers im Rahmen der Dienstvorschriften und der Alarm- und Ausrückeordnung der Berufsfeuerwehr Köln verbunden. Diese Verfügung tritt mit dem Tag der Ausstellung in Kraft.`;
    case 'b3':
      return `Hiermit wird ${person}${rankPart} die Zulassung zum Lehrgang B3 (Gruppenführer) im Feuerwehrtechnischen Dienst der Berufsfeuerwehr Köln erteilt. Mit erfolgreichem Abschluss ist die Wahrnehmung der Aufgaben eines Gruppenführers im Rahmen der geltenden Dienstvorschriften und der Alarm- und Ausrückeordnung der Berufsfeuerwehr Köln verbunden. Diese Verfügung tritt mit dem Tag der Ausstellung in Kraft.`;
    case 'b5':
      return `Hiermit wird ${person}${rankPart} die Zulassung zum Lehrgang B5 (Verbandsführer / Höherer Dienst) der Berufsfeuerwehr Köln erteilt. Mit erfolgreichem Abschluss ist die Wahrnehmung übergeordneter Führungsaufgaben im Einsatz- und Stabsdienst der Berufsfeuerwehr Köln verbunden. Diese Verfügung tritt mit dem Tag der Ausstellung in Kraft.`;
    case 'lna':
      return `Hiermit wird ${person}${rankPart} die Zulassung zur Wahrnehmung der Funktion als Leitender Notarzt (LNA) im Bereich der Berufsfeuerwehr und des Rettungsdienstes der Domstadt Köln erteilt. Die Ausübung erfolgt im Rahmen der geltenden Dienstvorschriften sowie der MANV- und Einsatzkonzepte. Diese Verfügung tritt mit dem Tag der Ausstellung in Kraft.`;
    case 'orgl':
      return `Hiermit wird ${person}${rankPart} die Zulassung zur Wahrnehmung der Funktion als Organisatorischer Leiter Rettungsdienst (OrgL) im Bereich der Berufsfeuerwehr und des Rettungsdienstes der Domstadt Köln erteilt. Die Ausübung erfolgt gemäß den geltenden Dienstvorschriften und der Alarm- und Ausrückeordnung. Diese Verfügung tritt mit dem Tag der Ausstellung in Kraft.`;
    case 'na':
      return `Hiermit wird ${person}${rankPart} die Zulassung zur selbstständigen Wahrnehmung der Funktion als Notarzt (NA) im Rettungsdienst der Domstadt Köln erteilt. Die Ausübung erfolgt nach den gültigen medizinischen Standards und Dienstvorschriften. Diese Verfügung tritt mit dem Tag der Ausstellung in Kraft.`;
    case 'sonstige':
      return `Hiermit wird ${person}${rankPart} die oben bezeichnete Sonderzulassung / Unterweisung im Dienstbereich der Berufsfeuerwehr Köln erteilt. Die Wahrnehmung erfolgt im Rahmen der geltenden Dienstvorschriften und Weisungen des Sachgebietes 2. Diese Verfügung tritt mit dem Tag der Ausstellung in Kraft.`;
  }
}

/**
 * Builds a valid single-page DIN A4 PDF 1.4 binary (595 x 842 pt).
 */
function buildSinglePageA4Pdf(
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

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let currentLine = '';

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) lines.push(currentLine);
        // Handle extra-long unbroken tokens safely
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          currentLine = chunk;
        } else {
          currentLine = word;
        }
      }
    }
    if (currentLine) lines.push(currentLine);
  }

  return lines;
}

export const AdmissionCertificateView: React.FC<AdmissionCertificateViewProps> = ({
  currentUserName = '',
  currentUserRank = '',
  registeredUsers = [],
  firefighters = [],
}) => {
  const [aktenzeichen, setAktenzeichen] = useState('');
  const [issueDateIso, setIssueDateIso] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientRank, setRecipientRank] = useState('');
  const [serviceNumber, setServiceNumber] = useState('');

  const [selectedScopes, setSelectedScopes] = useState<Record<ScopeKey, boolean>>({
    lna: false,
    orgl: false,
    na: false,
    b3: false,
    b4: false,
    b5: false,
    sonstige: false,
  });
  const [sonstigeDetail, setSonstigeDetail] = useState('');

  const [bodyText, setBodyText] = useState('');

  const [issuerName, setIssuerName] = useState('');
  const [issuerRank, setIssuerRank] = useState('');
  const [issuerPosition, setIssuerPosition] = useState('');
  const [signatureText, setSignatureText] = useState('');
  const [signatureStyle, setSignatureStyle] = useState<SignatureFontStyle>('brush');

  const [watermarkImg, setWatermarkImg] = useState<HTMLImageElement | null>(null);
  const [fontsLoaded, setFontsLoaded] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [copiedImage, setCopiedImage] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Merge unique colleagues for fast 1-click fill
  const quickPickPersonnel = useMemo(() => {
    const seen = new Set<string>();
    const list: { key: string; label: string; formattedName: string; rank: string }[] = [];

    const toLastFirst = (full: string): string => {
      const parts = full.trim().split(/\s+/).filter(Boolean);
      if (parts.length >= 2) {
        const last = parts[parts.length - 1];
        const first = parts.slice(0, -1).join(' ');
        return `${last}, ${first}`;
      }
      return full.trim();
    };

    for (const u of registeredUsers) {
      const name = u.rpName?.trim() || '';
      const rank = u.rank?.trim() || '';
      if (name && !seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        list.push({
          key: `u_${name.toLowerCase()}`,
          label: rank ? `${name} (${rank})` : name,
          formattedName: toLastFirst(name),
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
          formattedName: toLastFirst(name),
          rank,
        });
      }
    }

    return list.sort((a, b) => a.label.localeCompare(b.label, 'de'));
  }, [registeredUsers, firefighters]);

  // Load BF Domstadt Köln Wappen watermark image
  useEffect(() => {
    let active = true;
    const img = new Image();
    img.onload = () => {
      if (active) setWatermarkImg(img);
    };
    img.src = WATERMARK_SRC;
    return () => {
      active = false;
    };
  }, []);

  // Load signature & document fonts before canvas draw
  useEffect(() => {
    let active = true;
    const loadFonts = async () => {
      try {
        if ('fonts' in document) {
          await Promise.allSettled([
            document.fonts.load('400 110px "Alex Brush"'),
            document.fonts.load('600 96px "Caveat"'),
            document.fonts.load('700 64px "Playfair Display"'),
            document.fonts.load('700 38px "Public Sans"'),
            document.fonts.load('400 32px "Public Sans"'),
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

  const toggleScope = (key: ScopeKey) => {
    setSelectedScopes((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const applyTemplateForScope = (key: ScopeKey) => {
    setBodyText(buildTextTemplate(key, recipientName, recipientRank));
  };

  const renderDocumentToCanvas = useCallback(
    (targetCanvas: HTMLCanvasElement, showPlaceholders: boolean) => {
      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return;

      targetCanvas.width = CANVAS_WIDTH;
      targetCanvas.height = CANVAS_HEIGHT;

      // Crisp white DIN A4 background
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      // Subtle centered BF Köln Wappen watermark matching official document
      if (watermarkImg) {
        ctx.save();
        ctx.globalAlpha = 0.12;
        const wmWidth = 1140;
        const wmHeight = (watermarkImg.naturalHeight / watermarkImg.naturalWidth) * wmWidth;
        const wmX = (CANVAS_WIDTH - wmWidth) / 2;
        const wmY = 395;
        ctx.drawImage(watermarkImg, wmX, wmY, wmWidth, wmHeight);
        ctx.restore();
      }

      const marginLeft = 185;
      const marginRight = 185;
      const contentWidth = CANVAS_WIDTH - marginLeft - marginRight;
      const centerX = CANVAS_WIDTH / 2;
      const crimson = '#8B0000';
      const inkBlack = '#111111';
      const placeholderColor = 'rgba(100, 116, 139, 0.5)';

      // --- HEADER ---
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';

      // "BERUFSFEUERWEHR KÖLN"
      ctx.fillStyle = crimson;
      ctx.font = '700 72px Georgia, "Times New Roman", serif';
      ctx.fillText('BERUFSFEUERWEHR KÖLN', centerX, 165);

      // Crimson bar: "Sachgebiet 2 - Personal & Verwaltung"
      const subtitleText = 'Sachgebiet 2 - Personal & Verwaltung';
      ctx.font = '400 36px Georgia, "Times New Roman", serif';
      const subWidth = ctx.measureText(subtitleText).width;
      const barPadX = 20;
      const barHeight = 52;
      const barY = 192;
      ctx.fillStyle = crimson;
      ctx.fillRect(centerX - subWidth / 2 - barPadX, barY, subWidth + barPadX * 2, barHeight);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(subtitleText, centerX, barY + 38);

      // Divider under header
      ctx.strokeStyle = '#9ca3af';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(marginLeft, 286);
      ctx.lineTo(CANVAS_WIDTH - marginRight, 286);
      ctx.stroke();

      // Title: "Zulassungsbescheinigung"
      ctx.fillStyle = inkBlack;
      ctx.font = '700 44px "Public Sans", Arial, sans-serif';
      ctx.fillText('Zulassungsbescheinigung', centerX, 355);

      // Helper for underlined crimson section titles
      const drawSectionHeading = (title: string, y: number) => {
        ctx.save();
        ctx.textAlign = 'left';
        ctx.fillStyle = crimson;
        ctx.font = '700 30px "Public Sans", Arial, sans-serif';
        ctx.fillText(title, marginLeft, y);
        const tw = ctx.measureText(title).width;
        ctx.strokeStyle = crimson;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(marginLeft, y + 6);
        ctx.lineTo(marginLeft + tw, y + 6);
        ctx.stroke();
        ctx.restore();
      };

      // Helper for label + bold value row
      const drawKeyValueRow = (
        label: string,
        value: string,
        placeholder: string,
        y: number,
        serifValue = false
      ) => {
        ctx.save();
        ctx.textAlign = 'left';
        ctx.fillStyle = inkBlack;
        ctx.font = '400 30px "Public Sans", Arial, sans-serif';
        ctx.fillText(label, marginLeft, y);
        const labelW = ctx.measureText(label).width;
        const valX = marginLeft + labelW + 10;
        const maxValW = CANVAS_WIDTH - marginRight - valX;

        const trimmedVal = value.trim();
        if (trimmedVal) {
          ctx.fillStyle = inkBlack;
          let size = serifValue ? 31 : 29;
          const makeFont = (s: number) =>
            serifValue
              ? `700 ${s}px Georgia, "Times New Roman", serif`
              : `700 ${s}px "Public Sans", Arial, sans-serif`;
          ctx.font = makeFont(size);
          while (size > 20 && ctx.measureText(trimmedVal).width > maxValW) {
            size -= 1;
            ctx.font = makeFont(size);
          }
          ctx.fillText(trimmedVal, valX, y);
        } else if (showPlaceholders) {
          ctx.fillStyle = placeholderColor;
          ctx.font = 'italic 400 26px "Public Sans", Arial, sans-serif';
          ctx.fillText(placeholder, valX, y);
        }
        ctx.restore();
      };

      // --- SECTION 1: Allgemeine Daten & Personalangaben ---
      drawSectionHeading('Allgemeine Daten & Personalangaben', 446);

      const formattedDate = formatGermanDate(issueDateIso);
      drawKeyValueRow(
        'Aktenzeichen (Aktenzeichen aus Ticket):',
        aktenzeichen,
        'z. B. 2026/00428',
        526
      );
      drawKeyValueRow('Datum:', formattedDate, 'TT.MM.JJJJ', 598);
      drawKeyValueRow('Name, Vorname:', recipientName, 'Nachname, Vorname', 670);
      drawKeyValueRow('Dienstgrad / Funktion:', recipientRank, 'z. B. Brandoberinspektor', 742);
      drawKeyValueRow('Dienstnummer / ID:', serviceNumber, 'z. B. 113', 814);

      // Divider
      ctx.strokeStyle = '#9ca3af';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(marginLeft, 858);
      ctx.lineTo(CANVAS_WIDTH - marginRight, 858);
      ctx.stroke();

      // --- SECTION 2: Umfang der Zulassung (Zutreffendes ankreuzen) ---
      drawSectionHeading('Umfang der Zulassung (Zutreffendes ankreuzen)', 902);

      const checkboxX = marginLeft + 152;
      const boxSize = 28;
      let scopeY = 988;
      const scopeStep = 50;

      for (const opt of SCOPE_OPTIONS) {
        const isChecked = Boolean(selectedScopes[opt.key]);

        // Draw crisp checkbox square
        const boxTop = scopeY - boxSize + 4;
        ctx.save();
        ctx.fillStyle = isChecked ? '#FFFFFF' : 'rgba(255,255,255,0.85)';
        ctx.strokeStyle = isChecked ? '#111111' : '#52525b';
        ctx.lineWidth = isChecked ? 2.8 : 2.2;
        ctx.beginPath();
        ctx.roundRect(checkboxX, boxTop, boxSize, boxSize, 4);
        ctx.fill();
        ctx.stroke();

        // Draw crisp checkmark if selected
        if (isChecked) {
          ctx.strokeStyle = '#111111';
          ctx.lineWidth = 3.6;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(checkboxX + 6, boxTop + 14.5);
          ctx.lineTo(checkboxX + 12, boxTop + 21);
          ctx.lineTo(checkboxX + 22.5, boxTop + 7.5);
          ctx.stroke();
        }
        ctx.restore();

        // Draw option label
        ctx.save();
        ctx.textAlign = 'left';
        ctx.fillStyle = inkBlack;
        const textX = checkboxX + boxSize + 18;
        ctx.font = '400 33px Georgia, "Times New Roman", serif';
        ctx.fillText(opt.prefix, textX, scopeY);
        const prefixW = ctx.measureText(opt.prefix).width;

        if (opt.boldPart) {
          ctx.font = '700 33px Georgia, "Times New Roman", serif';
          ctx.fillText(opt.boldPart, textX + prefixW, scopeY);
        } else if (opt.key === 'sonstige' && sonstigeDetail.trim()) {
          const detailText = ` ${sonstigeDetail.trim()}`;
          const maxDetailW = CANVAS_WIDTH - marginRight - (textX + prefixW);
          let detailSize = 31;
          ctx.font = `700 ${detailSize}px Georgia, "Times New Roman", serif`;
          while (detailSize > 20 && ctx.measureText(detailText).width > maxDetailW) {
            detailSize -= 1;
            ctx.font = `700 ${detailSize}px Georgia, "Times New Roman", serif`;
          }
          ctx.fillText(detailText, textX + prefixW, scopeY);
        }
        ctx.restore();

        scopeY += scopeStep;
      }

      // Divider below checkboxes
      ctx.strokeStyle = '#9ca3af';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(marginLeft, 1364);
      ctx.lineTo(CANVAS_WIDTH - marginRight, 1364);
      ctx.stroke();

      // --- SECTION 3: Inhalt, Berechtigung und Auflagen der Zulassung ---
      drawSectionHeading('Inhalt, Berechtigung und Auflagen der Zulassung (Freitext / Ausführlich)', 1412);

      ctx.save();
      ctx.textAlign = 'left';
      const trimmedBody = bodyText.trim();
      const bodyStartY = 1492;
      const bodyMaxBottomY = 1790;

      if (trimmedBody) {
        ctx.fillStyle = inkBlack;
        let bodyFontSize = 32;
        let lineHeight = 44;
        ctx.font = `400 ${bodyFontSize}px Georgia, "Times New Roman", serif`;
        let wrapped = wrapTextLines(ctx, trimmedBody, contentWidth);

        // Auto-fit if text is longer than standard area
        while (
          bodyFontSize > 22 &&
          bodyStartY + wrapped.length * lineHeight > bodyMaxBottomY
        ) {
          bodyFontSize -= 2;
          lineHeight = Math.round(bodyFontSize * 1.35);
          ctx.font = `400 ${bodyFontSize}px Georgia, "Times New Roman", serif`;
          wrapped = wrapTextLines(ctx, trimmedBody, contentWidth);
        }

        let currentY = bodyStartY;
        for (const line of wrapped) {
          if (currentY > bodyMaxBottomY + 12) break;
          ctx.fillText(line, marginLeft, currentY);
          currentY += lineHeight;
        }
      } else if (showPlaceholders) {
        ctx.fillStyle = placeholderColor;
        ctx.font = 'italic 400 28px Georgia, "Times New Roman", serif';
        ctx.fillText(
          'Freitext zu Inhalt, Berechtigung und Auflagen der Zulassung…',
          marginLeft,
          bodyStartY
        );
      }
      ctx.restore();

      // --- SECTION 4: Aussteller & Ausfertigung ---
      drawSectionHeading('Aussteller & Ausfertigung', 1844);

      drawKeyValueRow('Name des Ausstellers:', issuerName, 'z. B. Jake Hunter', 1924, false);
      drawKeyValueRow('Rang / Dienstgrad:', issuerRank, 'z. B. (08) Brandrat', 2008, true);
      drawKeyValueRow(
        'Position / Funktion:',
        issuerPosition,
        'z. B. Stellv. Leitung Sachgebiet 2 Verwaltung',
        2092,
        true
      );

      // Unterschrift / Siegel label + realistic handwritten signature
      const sigLabelY = 2178;
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = inkBlack;
      ctx.font = '400 30px "Public Sans", Arial, sans-serif';
      const sigLabel = 'Unterschrift / Siegel';
      ctx.fillText(sigLabel, marginLeft, sigLabelY);
      const sigLabelW = ctx.measureText(sigLabel).width;

      const trimmedSig = signatureText.trim();
      const sigOriginX = marginLeft + sigLabelW + 46;
      const sigMaxW = CANVAS_WIDTH - marginRight - sigOriginX;

      if (trimmedSig) {
        ctx.save();
        ctx.translate(sigOriginX, sigLabelY + 42);
        ctx.rotate(-0.045); // subtle authentic pen tilt
        ctx.fillStyle = '#182132'; // dark fountain-pen navy/charcoal ink

        let sigSize = signatureStyle === 'brush' ? 116 : 96;
        const makeSigFont = (s: number) =>
          signatureStyle === 'brush'
            ? `400 ${s}px "Alex Brush", "Brush Script MT", cursive`
            : `600 ${s}px "Caveat", "Segoe Script", cursive`;

        ctx.font = makeSigFont(sigSize);
        while (sigSize > 48 && ctx.measureText(trimmedSig).width > sigMaxW) {
          sigSize -= 4;
          ctx.font = makeSigFont(sigSize);
        }
        ctx.fillText(trimmedSig, 0, 0);
        ctx.restore();
      } else if (showPlaceholders) {
        ctx.fillStyle = placeholderColor;
        ctx.font = 'italic 400 26px "Public Sans", Arial, sans-serif';
        ctx.fillText('Unterschrift im Feld oben eintragen…', sigOriginX, sigLabelY);
      }
      ctx.restore();
    },
    [
      watermarkImg,
      aktenzeichen,
      issueDateIso,
      recipientName,
      recipientRank,
      serviceNumber,
      selectedScopes,
      sonstigeDetail,
      bodyText,
      issuerName,
      issuerRank,
      issuerPosition,
      signatureText,
      signatureStyle,
    ]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderDocumentToCanvas(canvas, true);
  }, [renderDocumentToCanvas, fontsLoaded]);

  const buildCleanExportCanvas = useCallback((): HTMLCanvasElement => {
    const offscreen = document.createElement('canvas');
    renderDocumentToCanvas(offscreen, false);
    return offscreen;
  }, [renderDocumentToCanvas]);

  const downloadFilenameBase = useMemo(() => {
    const azPart = sanitizeFilePart(aktenzeichen, 'Zulassung');
    const namePart = sanitizeFilePart(recipientName, 'Blanko');
    return `Zulassungsbescheinigung_${azPart}_${namePart}`;
  }, [aktenzeichen, recipientName]);

  const handleDownloadPng = () => {
    const exportCanvas = buildCleanExportCanvas();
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
      setExportStatus('PNG-Zulassungsbescheinigung heruntergeladen');
      window.setTimeout(() => setExportStatus(null), 2600);
    }, 'image/png');
  };

  const handleDownloadPdf = async () => {
    const exportCanvas = buildCleanExportCanvas();
    const jpegBlob = await new Promise<Blob | null>((resolve) =>
      exportCanvas.toBlob((b) => resolve(b), 'image/jpeg', 0.96)
    );
    if (!jpegBlob) return;

    const jpegBuffer = await jpegBlob.arrayBuffer();
    const pdfBlob = buildSinglePageA4Pdf(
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
    setExportStatus('PDF-Zulassungsbescheinigung heruntergeladen');
    window.setTimeout(() => setExportStatus(null), 2600);
  };

  const handleCopyPngToClipboard = async () => {
    const exportCanvas = buildCleanExportCanvas();
    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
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
      setExportStatus('Zulassungsbescheinigung in Zwischenablage kopiert');
      window.setTimeout(() => {
        setCopiedImage(false);
        setExportStatus(null);
      }, 2400);
    } catch {
      handleDownloadPng();
    }
  };

  const handleReset = () => {
    setAktenzeichen('');
    setIssueDateIso('');
    setRecipientName('');
    setRecipientRank('');
    setServiceNumber('');
    setSelectedScopes({
      lna: false,
      orgl: false,
      na: false,
      b3: false,
      b4: false,
      b5: false,
      sonstige: false,
    });
    setSonstigeDetail('');
    setBodyText('');
    setIssuerName('');
    setIssuerRank('');
    setIssuerPosition('');
    setSignatureText('');
    setSignatureStyle('brush');
  };

  return (
    <div className="space-y-6">
      {/* Eingabebereich direkt ÜBER der Zulassungsbescheinigung */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 p-5 sm:p-6">
        <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <FileSignature className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <h2 className="font-['Outfit'] text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                Zulassungsbescheinigung
              </h2>
            </div>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Berufsfeuerwehr Köln · Sachgebiet 2 (Personal & Verwaltung) · Zulassungen mit frei wählbaren Kreuzen & Unterschrift ausstellen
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors hover:border-slate-300 hover:dark:border-slate-600 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white whitespace-nowrap shrink-0"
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-white transition-colors hover:border-slate-300 hover:dark:border-slate-600 hover:bg-slate-300 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              Als PNG laden
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadPdf()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0"
            >
              <FileText className="h-3.5 w-3.5" />
              Als PDF laden
            </button>
          </div>
        </div>

        {/* 1. Allgemeine Daten & Personalangaben */}
        <div className="mt-5 space-y-3">
          <div className="text-xs font-semibold text-amber-600 dark:text-amber-400">
            1. Allgemeine Daten & Personalangaben
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="md:col-span-3 space-y-1.5">
              <label
                htmlFor="zul-aktenzeichen"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                <Hash className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                Aktenzeichen (Ticket)
              </label>
              <input
                id="zul-aktenzeichen"
                type="text"
                value={aktenzeichen}
                onChange={(e) => setAktenzeichen(e.target.value)}
                placeholder="z. B. 2026/00428"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 font-mono text-sm tabular-nums text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/40"
              />
            </div>

            <div className="md:col-span-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="zul-date"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  <Calendar className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  Datum
                </label>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setIssueDateIso(getTodayIsoDate())}
                    className="text-amber-600 dark:text-amber-400 transition-colors hover:text-amber-300"
                  >
                    Heute
                  </button>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => setIssueDateIso('')}
                    className="text-slate-600 dark:text-slate-400 transition-colors hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    Leer
                  </button>
                </div>
              </div>
              <input
                id="zul-date"
                type="date"
                value={issueDateIso}
                onChange={(e) => setIssueDateIso(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 font-mono text-sm tabular-nums text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/40"
              />
            </div>

            <div className="md:col-span-6 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="zul-recipient-name"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  <User className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  Name, Vorname
                </label>
                {quickPickPersonnel.length > 0 && (
                  <select
                    aria-label="Mitarbeiter aus Personalstamm übernehmen"
                    value=""
                    onChange={(e) => {
                      const picked = quickPickPersonnel.find((p) => p.key === e.target.value);
                      if (picked) {
                        setRecipientName(picked.formattedName);
                        setRecipientRank(picked.rank);
                      }
                    }}
                    className="max-w-[180px] truncate rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-0.5 text-[11px] text-slate-700 dark:text-slate-300 focus:border-amber-500 focus:outline-none"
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
                id="zul-recipient-name"
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="z. B. Schneider, Silas"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/40"
              />
            </div>

            <div className="md:col-span-8 space-y-1.5">
              <label
                htmlFor="zul-recipient-rank"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                <Shield className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                Dienstgrad / Funktion
              </label>
              <input
                id="zul-recipient-rank"
                type="text"
                value={recipientRank}
                onChange={(e) => setRecipientRank(e.target.value)}
                placeholder="z. B. Brandoberinspektor"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/40"
              />
            </div>

            <div className="md:col-span-4 space-y-1.5">
              <label
                htmlFor="zul-service-number"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                <Hash className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                Dienstnummer / ID
              </label>
              <input
                id="zul-service-number"
                type="text"
                value={serviceNumber}
                onChange={(e) => setServiceNumber(e.target.value)}
                placeholder="z. B. 113"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 font-mono text-sm tabular-nums text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/40"
              />
            </div>
          </div>
        </div>

        {/* 2. Umfang der Zulassung (Frei wählbare Kreuze) */}
        <div className="mt-5 space-y-3 border-t border-slate-200/80 dark:border-slate-800/80 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-amber-600 dark:text-amber-400">
              2. Umfang der Zulassung (Kreuze frei wählbar)
            </div>
            <button
              type="button"
              onClick={() =>
                setSelectedScopes({
                  lna: false,
                  orgl: false,
                  na: false,
                  b3: false,
                  b4: false,
                  b5: false,
                  sonstige: false,
                })
              }
              className="text-[11px] text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            >
              Alle Kreuze entfernen
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {SCOPE_OPTIONS.map((opt) => {
              const checked = selectedScopes[opt.key];
              return (
                <label
                  key={opt.key}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-xs transition-colors ${
                    checked
                      ? 'border-amber-500/70 bg-amber-50 dark:bg-amber-950/30 text-slate-900 dark:text-white'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 text-slate-700 dark:text-slate-300 hover:border-slate-300 hover:dark:border-slate-700'
                  } ${opt.key === 'sonstige' ? 'sm:col-span-2 lg:col-span-3' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleScope(opt.key)}
                    className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 accent-amber-500"
                  />
                  <span className="leading-snug">
                    {opt.prefix}
                    {opt.boldPart && <strong className="font-semibold text-slate-900 dark:text-white">{opt.boldPart}</strong>}
                  </span>
                </label>
              );
            })}
          </div>

          {selectedScopes.sonstige && (
            <div className="space-y-1.5">
              <label
                htmlFor="zul-sonstige-detail"
                className="text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Ergänzung für „Sonstige Funktionen / Sonderzulassung“ (optional)
              </label>
              <input
                id="zul-sonstige-detail"
                type="text"
                value={sonstigeDetail}
                onChange={(e) => setSonstigeDetail(e.target.value)}
                placeholder="z. B. Drehleitermaschinist / Höhenretter / Sonderberechtigung"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/40"
              />
            </div>
          )}
        </div>

        {/* 3. Inhalt, Berechtigung und Auflagen */}
        <div className="mt-5 space-y-2.5 border-t border-slate-200/80 dark:border-slate-800/80 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="zul-body-text" className="text-xs font-semibold text-amber-600 dark:text-amber-400">
              3. Inhalt, Berechtigung und Auflagen der Zulassung (Freitext)
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-600 dark:text-slate-400">Textvorlage einfügen:</span>
              {SCOPE_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => applyTemplateForScope(opt.key)}
                  className="rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-300 transition-colors hover:border-amber-500/50 hover:text-amber-200 whitespace-nowrap shrink-0"
                >
                  {opt.shortLabel}
                </button>
              ))}
            </div>
          </div>

          <textarea
            id="zul-body-text"
            rows={4}
            value={bodyText}
            onChange={(e) => setBodyText(e.target.value)}
            placeholder="z. B. Hiermit wird die Zulassung zum Lehrgang B4 im Feuerwehrtechnischen Dienst der Berufsfeuerwehr Köln erteilt… (oder oben eine Textvorlage wählen)"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/40"
          />
        </div>

        {/* 4. Aussteller & Ausfertigung + Unterschrift-Feld */}
        <div className="mt-5 space-y-3 border-t border-slate-200/80 dark:border-slate-800/80 pt-5">
          <div className="text-xs font-semibold text-amber-600 dark:text-amber-400">
            4. Aussteller, Ausfertigung & Unterschrift
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="md:col-span-4 space-y-1.5">
              <label
                htmlFor="zul-issuer-name"
                className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                Name des Ausstellers
              </label>
              <input
                id="zul-issuer-name"
                type="text"
                value={issuerName}
                onChange={(e) => setIssuerName(e.target.value)}
                placeholder={currentUserName.trim() ? `z. B. ${currentUserName.trim()}` : 'z. B. Jake Hunter'}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/40"
              />
            </div>

            <div className="md:col-span-4 space-y-1.5">
              <label
                htmlFor="zul-issuer-rank"
                className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                Rang / Dienstgrad (Aussteller)
              </label>
              <input
                id="zul-issuer-rank"
                type="text"
                value={issuerRank}
                onChange={(e) => setIssuerRank(e.target.value)}
                placeholder={currentUserRank.trim() ? `z. B. ${currentUserRank.trim()}` : 'z. B. (08) Brandrat'}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/40"
              />
            </div>

            <div className="md:col-span-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="zul-issuer-pos"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  Position / Funktion
                </label>
                <select
                  aria-label="Position aus Vorlage wählen"
                  value=""
                  onChange={(e) => {
                    if (e.target.value) setIssuerPosition(e.target.value);
                  }}
                  className="max-w-[140px] truncate rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-1.5 py-0.5 text-[11px] text-slate-700 dark:text-slate-300 focus:border-amber-500 focus:outline-none"
                >
                  <option value="">Vorlage…</option>
                  {ISSUER_POSITION_PRESETS.map((pos) => (
                    <option key={pos} value={pos}>
                      {pos}
                    </option>
                  ))}
                </select>
              </div>
              <input
                id="zul-issuer-pos"
                type="text"
                value={issuerPosition}
                onChange={(e) => setIssuerPosition(e.target.value)}
                placeholder="z. B. Stellv. Leitung Sachgebiet 2 Verwaltung"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/40"
              />
            </div>

            {/* Frei eintragbares Unterschriftsfeld */}
            <div className="md:col-span-8 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="zul-signature"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  <PenTool className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  Unterschrift / Siegel (Text wird handschriftlich unten gezeichnet)
                </label>
                {issuerName.trim() && (
                  <button
                    type="button"
                    onClick={() => setSignatureText(issuerName.trim())}
                    className="text-[11px] text-amber-600 dark:text-amber-400 hover:text-amber-300"
                  >
                    Aus Ausstellername übernehmen
                  </button>
                )}
              </div>
              <input
                id="zul-signature"
                type="text"
                value={signatureText}
                onChange={(e) => setSignatureText(e.target.value)}
                placeholder={currentUserName.trim() ? `z. B. ${currentUserName.trim()}` : 'z. B. Jake Hunter'}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/40"
              />
            </div>

            <div className="md:col-span-4 space-y-1.5">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">Unterschriftsstil</div>
              <div className="inline-flex w-full items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-1">
                <button
                  type="button"
                  onClick={() => setSignatureStyle('brush')}
                  className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    signatureStyle === 'brush'
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Schwungvoll
                </button>
                <button
                  type="button"
                  onClick={() => setSignatureStyle('hand')}
                  className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    signatureStyle === 'hand'
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Handschrift
                </button>
              </div>
            </div>
          </div>
        </div>

        {exportStatus && (
          <div className="mt-4 flex items-center gap-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            <Check className="h-3.5 w-3.5 shrink-0" />
            <span>{exportStatus}</span>
          </div>
        )}
      </section>

      {/* Live-Vorschau der Zulassungsbescheinigung direkt unter den Eingabefeldern */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span>Live-Vorschau · DIN A4 Druckauflösung 1654 × 2339 px</span>
          <span className="font-mono tabular-nums text-slate-500">
            {downloadFilenameBase}.pdf
          </span>
        </div>

        <div className="flex justify-center">
          <div className="relative w-full max-w-[780px] overflow-hidden rounded-lg border border-slate-700/80 bg-white shadow-2xl shadow-black/60">
            <canvas
              ref={canvasRef}
              aria-label="Live-Vorschau der generierten Zulassungsbescheinigung"
              className="block h-auto w-full"
            />
          </div>
        </div>
      </section>
    </div>
  );
};
