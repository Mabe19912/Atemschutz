import { jsPDF } from 'jspdf';

export const BF_KOELN_CREST_URL = '/assets/aistudio/ElevenLabs_Background_removal_c995a961.png';

export interface ProtocolInfoRow {
  id: string;
  label: string;
  value: string;
  lockedLabel?: boolean;
}

export interface ProtocolPersonnelRow {
  id: string;
  funktion: string;
  name: string;
  fahrzeug: string;
  dienstnummer: string;
}

export interface InspectionProtocolData {
  infoRows: ProtocolInfoRow[];
  personnelRows: ProtocolPersonnelRow[];
  bericht: string;
  greetingLine: string;
  authorNameAndNumber: string;
  authorRank: string;
  departmentLine1: string;
  departmentLine2: string;
  signatureText: string;
  signatureDataUrl: string;
}

export function createEmptyInspectionProtocol(): InspectionProtocolData {
  return {
    infoRows: [
      { id: 'info_firma', label: 'Firma', value: '', lockedLabel: true },
      { id: 'info_gebaeude', label: 'Gebäude', value: '', lockedLabel: true },
      { id: 'info_datum', label: 'Datum', value: '', lockedLabel: true },
      { id: 'info_ansprechpartner', label: 'Ansprechpartner', value: '', lockedLabel: true },
      { id: 'info_begehungsgrund', label: 'Begehungsgrund', value: '', lockedLabel: true },
      { id: 'info_extra_1', label: '', value: '' },
      { id: 'info_extra_2', label: '', value: '' },
      { id: 'info_extra_3', label: '', value: '' },
      { id: 'info_extra_4', label: '', value: '' },
    ],
    personnelRows: Array.from({ length: 6 }, (_, idx) => ({
      id: `pers_${idx + 1}`,
      funktion: '',
      name: '',
      fahrzeug: '',
      dienstnummer: '',
    })),
    bericht: '',
    greetingLine: 'Mit freundlichen Grüßen',
    authorNameAndNumber: '',
    authorRank: '',
    departmentLine1: 'Sachgebiet 1 Vorbeugende Gefahrenabwehr',
    departmentLine2: 'und Feuerwehrschule',
    signatureText: '',
    signatureDataUrl: '',
  };
}

/**
 * Normalizes text so jsPDF standard serif (Times / WinAnsi) renders all German umlauts
 * cleanly without garbled glyphs from smart quotes or non-Latin-1 punctuation.
 */
function toPdfSafeText(input: unknown): string {
  const raw = String(input ?? '');
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u2018\u2019\u201A]/g, "'")
    .replace(/[\u201C\u201D\u201E\u00AB\u00BB]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00B7/g, ' | ')
    .replace(/\u2022/g, '-')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x0A\x20-\x7E\xA1-\xFF\u20AC]/g, '');
}

function sanitizeFilenamePart(raw: string): string {
  return (
    raw
      .normalize('NFKD')
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue')
      .replace(/Ä/g, 'Ae')
      .replace(/Ö/g, 'Oe')
      .replace(/Ü/g, 'Ue')
      .replace(/ß/g, 'ss')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 44) || ''
  );
}

async function loadImageAsPngDataUrl(
  url: string
): Promise<{ dataUrl: string; aspectRatio: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = img.naturalWidth || 300;
        const h = img.naturalHeight || 360;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve({
          dataUrl: canvas.toDataURL('image/png'),
          aspectRatio: w / h,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function renderTypedSignaturePng(text: string): { dataUrl: string; aspectRatio: number } | null {
  const cleaned = text.trim();
  if (!cleaned) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 180;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#111827';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  let fontSize = 72;
  const fontFamily = '"Segoe Script", "Bradley Hand", "Brush Script MT", "Apple Chancery", Georgia, cursive';
  while (fontSize > 28) {
    ctx.font = `italic 500 ${fontSize}px ${fontFamily}`;
    if (ctx.measureText(cleaned).width <= canvas.width - 40) break;
    fontSize -= 4;
  }
  ctx.fillText(cleaned, 16, canvas.height / 2 + 4);
  return {
    dataUrl: canvas.toDataURL('image/png'),
    aspectRatio: canvas.width / canvas.height,
  };
}

export async function downloadInspectionProtocolPdf(
  data: InspectionProtocolData
): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageW = 210;
  const pageH = 297;
  const marginX = 20;
  const contentW = pageW - marginX * 2; // 170mm

  const crest = await loadImageAsPngDataUrl(BF_KOELN_CREST_URL);

  const drawRunningHeader = () => {
    const logoH = 24;
    const logoW = crest ? logoH * crest.aspectRatio : 19;
    if (crest) {
      doc.addImage(crest.dataUrl, 'PNG', marginX, 13, logoW, logoH);
    }
    doc.setFont('times', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('Berufsfeuerwehr Domstadt Köln', marginX, 43);
    doc.text('Protokoll Brandschutztechnische Begehung', marginX, 48);
  };

  // ==========================================================
  // PAGE 1: Header, Centered Crest, Title, Subtitle, Section 1
  // ==========================================================
  drawRunningHeader();

  // Centered large crest
  const bigCrestH = 52;
  const bigCrestW = crest ? bigCrestH * crest.aspectRatio : 42;
  if (crest) {
    doc.addImage(crest.dataUrl, 'PNG', (pageW - bigCrestW) / 2, 52, bigCrestW, bigCrestH);
  }

  // Title "Begehungsprotokoll"
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(24);
  doc.setTextColor(31, 78, 121);
  doc.text('Begehungsprotokoll', pageW / 2, 121, { align: 'center' });

  // Blue horizontal divider line
  doc.setDrawColor(91, 155, 213);
  doc.setLineWidth(0.5);
  doc.line(marginX, 125.5, pageW - marginX, 125.5);

  // Subtitle (2 centered lines)
  doc.setFont('times', 'normal');
  doc.setFontSize(11.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    'Protokoll über eine Brandschutztechnische Begehung der Berufsfeuerwehr Köln',
    pageW / 2,
    135,
    { align: 'center' }
  );
  doc.text('Bericht zur Ablage Berufsfeuerwehr und Inhaber', pageW / 2, 141, {
    align: 'center',
  });

  // Section 1 Heading
  let y = 158;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(139, 30, 30);
  doc.text('1. Informationen', marginX, y);
  y += 3;

  // Section 1 Table (2 columns)
  const leftColW = contentW * 0.48;
  const rightColW = contentW - leftColW;
  const minInfoRowH = 9.5;
  doc.setDrawColor(30, 30, 30);
  doc.setLineWidth(0.35);

  for (const row of data.infoRows) {
    const labelText = toPdfSafeText(row.label);
    const valueText = toPdfSafeText(row.value);

    doc.setFont('times', 'bold');
    doc.setFontSize(11);
    const labelLines = labelText
      ? (doc.splitTextToSize(labelText, leftColW - 4) as string[])
      : [''];

    doc.setFont('times', 'normal');
    doc.setFontSize(11);
    const valueLines = valueText
      ? (doc.splitTextToSize(valueText, rightColW - 4) as string[])
      : [''];

    const lineCount = Math.max(1, labelLines.length, valueLines.length);
    const rowH = Math.max(minInfoRowH, lineCount * 5.2 + 4.2);

    if (y + rowH > pageH - 18) {
      doc.addPage();
      drawRunningHeader();
      y = 58;
    }

    doc.setDrawColor(30, 30, 30);
    doc.setLineWidth(0.35);
    doc.rect(marginX, y, leftColW, rowH);
    doc.rect(marginX + leftColW, y, rightColW, rowH);

    doc.setTextColor(15, 23, 42);
    if (labelText) {
      doc.setFont('times', 'bold');
      doc.setFontSize(11);
      doc.text(labelLines, marginX + 2.2, y + 6.2);
    }
    if (valueText) {
      doc.setFont('times', 'normal');
      doc.setFontSize(11);
      doc.text(valueLines, marginX + leftColW + 2.2, y + 6.2);
    }

    y += rowH;
  }

  // ==========================================================
  // PAGE 2: Header, Section 2 Table, Section 3 Bericht, Signature
  // ==========================================================
  doc.addPage();
  drawRunningHeader();

  y = 58;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(139, 30, 30);
  doc.text('2. Eingesetztes Personal und Fahrzeuge', marginX, y);
  y += 3;

  const colWidths = [
    contentW * 0.25, // Funktion
    contentW * 0.26, // Name
    contentW * 0.24, // Fahrzeug
    contentW * 0.25, // Dienstnummer
  ];
  const colHeaders = ['Funktion', 'Name', 'Fahrzeug', 'Dienstnummer'];

  const drawPersonnelHeaderRow = () => {
    const headerH = 9.5;
    doc.setDrawColor(30, 30, 30);
    doc.setLineWidth(0.35);
    doc.setFont('times', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    let cx = marginX;
    for (let i = 0; i < colHeaders.length; i += 1) {
      doc.rect(cx, y, colWidths[i], headerH);
      doc.text(colHeaders[i], cx + 2.2, y + 6.2);
      cx += colWidths[i];
    }
    y += headerH;
  };

  drawPersonnelHeaderRow();

  const minPersRowH = 9.5;
  for (const row of data.personnelRows) {
    const values = [
      toPdfSafeText(row.funktion),
      toPdfSafeText(row.name),
      toPdfSafeText(row.fahrzeug),
      toPdfSafeText(row.dienstnummer),
    ];

    doc.setFont('times', 'normal');
    doc.setFontSize(11);
    const wrappedCells = values.map((val, idx) =>
      val ? (doc.splitTextToSize(val, colWidths[idx] - 4) as string[]) : ['']
    );
    const maxLines = Math.max(1, ...wrappedCells.map((lines) => lines.length));
    const rowH = Math.max(minPersRowH, maxLines * 5.2 + 4.2);

    if (y + rowH > pageH - 22) {
      doc.addPage();
      drawRunningHeader();
      y = 58;
      drawPersonnelHeaderRow();
    }

    doc.setDrawColor(30, 30, 30);
    doc.setLineWidth(0.35);
    doc.setFont('times', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);

    let cx = marginX;
    for (let i = 0; i < colWidths.length; i += 1) {
      doc.rect(cx, y, colWidths[i], rowH);
      if (values[i]) {
        doc.text(wrappedCells[i], cx + 2.2, y + 6.2);
      }
      cx += colWidths[i];
    }
    y += rowH;
  }

  // Section 3: Bericht
  y += 18;
  if (y > pageH - 70) {
    doc.addPage();
    drawRunningHeader();
    y = 58;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(139, 30, 30);
  doc.text('3. Bericht', marginX, y);
  y += 7;

  doc.setFont('times', 'normal');
  doc.setFontSize(11.5);
  doc.setTextColor(15, 23, 42);

  const reportSafe = toPdfSafeText(data.bericht);
  if (reportSafe.trim()) {
    const paragraphs = reportSafe.split('\n');
    for (let pIdx = 0; pIdx < paragraphs.length; pIdx += 1) {
      const para = paragraphs[pIdx];
      if (!para.trim()) {
        y += 5;
        continue;
      }
      const lines = doc.splitTextToSize(para, contentW) as string[];
      for (const line of lines) {
        if (y > pageH - 24) {
          doc.addPage();
          drawRunningHeader();
          y = 58;
          doc.setFont('times', 'normal');
          doc.setFontSize(11.5);
          doc.setTextColor(15, 23, 42);
        }
        doc.text(line, marginX, y);
        y += 5.8;
      }
      if (pIdx < paragraphs.length - 1) {
        y += 1.5;
      }
    }
  } else {
    // Keep clean open report space matching blank template
    y += 42;
  }

  // Closing & Signature Block
  y = Math.max(y + 18, 208);
  if (y > pageH - 52) {
    doc.addPage();
    drawRunningHeader();
    y = 64;
  }

  doc.setFont('times', 'normal');
  doc.setFontSize(11.5);
  doc.setTextColor(15, 23, 42);

  const greetingSafe = toPdfSafeText(data.greetingLine);
  const authorSafe = toPdfSafeText(data.authorNameAndNumber);
  const rankSafe = toPdfSafeText(data.authorRank);
  const dept1Safe = toPdfSafeText(data.departmentLine1);
  const dept2Safe = toPdfSafeText(data.departmentLine2);

  const blockStartY = y;
  if (greetingSafe) {
    doc.text(greetingSafe, marginX, y);
    y += 8;
  }
  if (authorSafe) {
    doc.text(authorSafe, marginX, y);
    y += 7.5;
  } else {
    y += 7.5;
  }
  if (rankSafe) {
    doc.text(rankSafe, marginX, y);
    y += 8.5;
  } else {
    y += 8.5;
  }
  if (dept1Safe) {
    doc.text(dept1Safe, marginX, y);
    y += 5.8;
  }
  if (dept2Safe) {
    doc.text(dept2Safe, marginX, y);
  }

  // Signature on the right side aligned with author line (just like the template)
  const sigX = marginX + 92;
  const sigY = blockStartY + 1;
  if (data.signatureDataUrl && data.signatureDataUrl.startsWith('data:image/png;base64,')) {
    doc.addImage(data.signatureDataUrl, 'PNG', sigX, sigY, 56, 18);
  } else if (data.signatureText.trim()) {
    const renderedSig = renderTypedSignaturePng(data.signatureText);
    if (renderedSig) {
      const sigH = 14;
      const sigW = Math.min(64, sigH * renderedSig.aspectRatio);
      doc.addImage(renderedSig.dataUrl, 'PNG', sigX, sigY + 2, sigW, sigH);
    }
  }

  // Construct descriptive filename
  const firmaVal = data.infoRows.find((r) => r.id === 'info_firma')?.value || '';
  const datumVal = data.infoRows.find((r) => r.id === 'info_datum')?.value || '';
  const firmaPart = sanitizeFilenamePart(firmaVal);
  const datumPart = sanitizeFilenamePart(datumVal);
  const nameParts = ['Begehungsprotokoll', firmaPart, datumPart].filter(Boolean);
  const fileName = `${nameParts.length > 1 ? nameParts.join('_') : 'Begehungsprotokoll_BF_Koeln'}.pdf`;

  doc.save(fileName);
}
