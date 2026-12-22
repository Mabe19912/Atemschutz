import { jsPDF } from 'jspdf';

export interface AuCertificateData {
  patientName: string;
  birthDate: string;
  address: string;
  employerOrNote: string;
  issueDate: string;
  isInitial: boolean;
  isFollowUp: boolean;
  isWorkAccident: boolean;
  isReferredToDArzt: boolean;
  unfitSince: string;
  unfitUntil: string;
  diagnosedOn: string;
  clinicLine1: string;
  clinicLine2: string;
  doctorName: string;
  doctorTitle: string;
  signatureText: string;
}

/** Converts YYYY-MM-DD (or DD.MM.YYYY / DD.MM.YY) into 6 digits [D,D,M,M,Y,Y] for classic AU boxes. */
export function toSixDateDigits(raw: string): [string, string, string, string, string, string] {
  const trimmed = raw.trim();
  if (!trimmed) return ['', '', '', '', '', ''];

  let dd = '';
  let mm = '';
  let yy = '';

  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    yy = isoMatch[1].slice(-2);
    mm = isoMatch[2];
    dd = isoMatch[3];
  } else {
    const deMatch = trimmed.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/);
    if (deMatch) {
      dd = deMatch[1].padStart(2, '0');
      mm = deMatch[2].padStart(2, '0');
      yy = deMatch[3].slice(-2).padStart(2, '0');
    }
  }

  if (!dd || !mm || !yy) return ['', '', '', '', '', ''];
  return [dd[0] || '', dd[1] || '', mm[0] || '', mm[1] || '', yy[0] || '', yy[1] || ''];
}

export function formatGermanDateDisplay(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return `${isoMatch[3]}.${isoMatch[2]}.${isoMatch[1]}`;
  }
  return trimmed;
}

function drawDateBoxRow(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  digits: [string, string, string, string, string, string]
) {
  // White box with red frame & classic bottom tick dividers
  doc.setFillColor(250, 250, 248);
  doc.setDrawColor(196, 36, 44);
  doc.setLineWidth(0.45);
  doc.rect(x, y, w, h, 'FD');

  const cellW = w / 6;
  for (let i = 1; i < 6; i++) {
    const tickX = x + cellW * i;
    const isGroupSep = i === 2 || i === 4;
    const tickH = isGroupSep ? 3.2 : 1.7;
    doc.setLineWidth(isGroupSep ? 0.45 : 0.3);
    doc.line(tickX, y + h - tickH, tickX, y + h);
  }

  doc.setFont('courier', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(25, 28, 36);
  for (let i = 0; i < 6; i++) {
    if (digits[i]) {
      doc.text(digits[i], x + cellW * i + cellW / 2, y + h - 3.0, { align: 'center' });
    }
  }
}

function drawCheckbox(doc: jsPDF, x: number, y: number, size: number, checked: boolean) {
  doc.setFillColor(250, 250, 248);
  doc.setDrawColor(196, 36, 44);
  doc.setLineWidth(0.45);
  doc.rect(x, y, size, size, 'FD');

  if (checked) {
    doc.setDrawColor(28, 32, 42);
    doc.setLineWidth(0.7);
    doc.line(x + 1.3, y + 1.3, x + size - 1.3, y + size - 1.3);
    doc.line(x + size - 1.3, y + 1.3, x + 1.3, y + size - 1.3);
  }
}

export function downloadAuCertificatePdf(data: AuCertificateData): void {
  // Classic A5 Landscape slip (210mm x 148mm)
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a5',
  });

  const pageW = 210;
  const pageH = 148;

  // Classic yellow form paper background
  doc.setFillColor(246, 242, 162);
  doc.rect(0, 0, pageW, pageH, 'F');

  // Subtle diagonal RP watermark so the slip is unmistakably fictional
  doc.setTextColor(216, 206, 128);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('FIKTIV FÜR GTA ROLEPLAY', pageW / 2, pageH / 2 + 6, {
    align: 'center',
    angle: 22,
  });

  // Left punch holes + vertical red instruction text
  doc.setFillColor(196, 36, 44);
  doc.circle(6.2, 26, 1.7, 'F');
  doc.circle(6.2, 122, 1.7, 'F');

  doc.setTextColor(196, 36, 44);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('Bitte sofort dem Arbeitgeber vorlegen !', 7.2, 113, { angle: 90 });

  // LEFT UPPER BOX: Patient details (ohne Krankenkasse!)
  const boxX = 11.5;
  const boxY = 7;
  const boxW = 114;
  const boxH = 63;

  doc.setFillColor(249, 250, 251);
  doc.setDrawColor(196, 36, 44);
  doc.setLineWidth(0.5);
  doc.rect(boxX, boxY, boxW, boxH, 'FD');

  // Top strip inside patient box (UKK GTA Roleplay header instead of Krankenkasse)
  doc.setFillColor(253, 242, 242);
  doc.rect(boxX, boxY, boxW, 8.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(196, 36, 44);
  doc.text(
    'UNFALLKLINIKEN KÖLN (UKK)  ·  FIKTIV FÜR GTA ROLEPLAY',
    boxX + boxW / 2,
    boxY + 5.4,
    { align: 'center' }
  );

  // Patient name & birth date section
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(196, 36, 44);
  doc.text('Name, Vorname des Patienten', boxX + 2.5, boxY + 12.2);
  doc.text('geb. am', boxX + 82, boxY + 23.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(22, 26, 34);
  const patientLines = doc.splitTextToSize(data.patientName.trim() || '—', 76);
  doc.text(patientLines.slice(0, 2), boxX + 3, boxY + 19.5);

  if (data.address.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(45, 52, 64);
    const addrLines = doc.splitTextToSize(data.address.trim(), 76);
    doc.text(addrLines.slice(0, 2), boxX + 3, boxY + 30.5);
  }

  doc.setFont('courier', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(22, 26, 34);
  doc.text(formatGermanDateDisplay(data.birthDate) || '—', boxX + 82, boxY + 29.5);

  // Divider row 1: Arbeitgeber / Hinweis + Datum
  const row1Y = boxY + 42;
  doc.setDrawColor(196, 36, 44);
  doc.setLineWidth(0.4);
  doc.line(boxX, row1Y, boxX + boxW, row1Y);
  doc.line(boxX + 76, row1Y, boxX + 76, boxY + boxH);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(196, 36, 44);
  doc.text('Arbeitgeber / Bereich (optional)', boxX + 2.5, row1Y + 3.6);
  doc.text('Ausstellungsdatum', boxX + 78.5, row1Y + 3.6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(22, 26, 34);
  doc.text(
    doc.splitTextToSize(data.employerOrNote.trim() || '—', 71).slice(0, 1),
    boxX + 2.5,
    row1Y + 10.2
  );
  doc.setFont('courier', 'bold');
  doc.setFontSize(10);
  doc.text(formatGermanDateDisplay(data.issueDate) || '—', boxX + 78.5, row1Y + 10.2);

  // Bottom strip inside patient box: explicit RP disclaimer
  const row2Y = boxY + 55;
  doc.setDrawColor(196, 36, 44);
  doc.line(boxX, row2Y, boxX + boxW, row2Y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(165, 34, 42);
  doc.text(
    'Fiktiv für GTA Roleplay · Keine amtliche oder rechtlich gültige Bescheinigung',
    boxX + 2.5,
    row2Y + 5.2
  );

  // RIGHT UPPER HEADER: Title & RP Info
  const rightX = 132;
  doc.setTextColor(196, 36, 44);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('Arbeitsunfähigkeits-', rightX, 13.5);
  doc.text('bescheinigung', rightX, 20);

  doc.setFontSize(10.5);
  doc.text('zur Vorlage beim Arbeitgeber', rightX, 27);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const infoText = doc.splitTextToSize(
    'Ausgestellt durch die Unfallkliniken Köln (UKK) im Rahmen des GTA Roleplay. Ohne Krankenkassenangabe. Fiktiv für GTA Roleplay – kein rechtsgültiges Dokument.',
    70
  );
  doc.text(infoText, rightX, 46);

  // MIDDLE LEFT: Checkboxes
  const chkY1 = 80;
  const chkY2 = 91.5;

  drawCheckbox(doc, 11.5, chkY1, 6.2, data.isInitial);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(196, 36, 44);
  doc.text('Erstbescheinigung', 19.5, chkY1 + 4.8);

  drawCheckbox(doc, 73, chkY1, 6.2, data.isFollowUp);
  doc.text('Folgebescheinigung', 81, chkY1 + 4.8);

  drawCheckbox(doc, 11.5, chkY2, 6.2, data.isWorkAccident);
  doc.setFontSize(8.8);
  doc.text('Arbeitsunfall, Arbeitsunfall-', 19.5, chkY2 + 2.7);
  doc.text('folgen, Berufskrankheit', 19.5, chkY2 + 6.4);

  drawCheckbox(doc, 73, chkY2, 6.2, data.isReferredToDArzt);
  doc.text('Dem Durchgangsarzt', 81, chkY2 + 2.7);
  doc.text('zugewiesen', 81, chkY2 + 6.4);

  // LOWER LEFT: 3 Date Rows with classic 6-digit boxes
  const dateBoxX = 87.5;
  const dateBoxW = 38;
  const dateBoxH = 9.2;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(196, 36, 44);
  doc.text('Arbeitsunfähig seit', 11.5, 110.5);
  drawDateBoxRow(doc, dateBoxX, 104, dateBoxW, dateBoxH, toSixDateDigits(data.unfitSince));

  doc.text('Voraussichtlich arbeitsunfähig', 11.5, 120.8);
  doc.text('bis einschließlich', 11.5, 125.0);
  drawDateBoxRow(doc, dateBoxX, 116.5, dateBoxW, dateBoxH, toSixDateDigits(data.unfitUntil));

  doc.text('Festgestellt am', 11.5, 136.2);
  drawDateBoxRow(doc, dateBoxX, 129, dateBoxW, dateBoxH, toSixDateDigits(data.diagnosedOn));

  // LOWER RIGHT: Clinic Stamp & Doctor Signature Box
  const stampX = 132;
  const stampY = 82;
  const stampW = 70;
  const stampH = 56.2;

  doc.setFillColor(249, 250, 251);
  doc.setDrawColor(196, 36, 44);
  doc.setLineWidth(0.5);
  doc.rect(stampX, stampY, stampW, stampH, 'FD');

  // Blue clinic rubber-stamp styling inside the stamp box
  doc.setDrawColor(38, 78, 145);
  doc.setLineWidth(0.45);
  doc.rect(stampX + 4.5, stampY + 4.5, stampW - 9, 23, 'S');

  doc.setTextColor(32, 68, 132);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(
    (data.clinicLine1.trim() || 'Unfallkliniken Köln (UKK)').slice(0, 36),
    stampX + stampW / 2,
    stampY + 10.5,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.text(
    (data.clinicLine2.trim() || 'Zentrale Notaufnahme · Durchgangsarzt').slice(0, 44),
    stampX + stampW / 2,
    stampY + 15.2,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  const doctorDisplay = [data.doctorTitle.trim(), data.doctorName.trim()].filter(Boolean).join(' · ');
  doc.text((doctorDisplay || 'Behandelnder Arzt UKK').slice(0, 42), stampX + stampW / 2, stampY + 20.5, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  doc.text('Fiktiv für GTA Roleplay', stampX + stampW / 2, stampY + 25.2, { align: 'center' });

  // Signature area
  if (data.signatureText.trim() || data.doctorName.trim()) {
    doc.setFont('times', 'italic');
    doc.setFontSize(15);
    doc.setTextColor(25, 42, 86);
    doc.text(
      (data.signatureText.trim() || data.doctorName.trim()).slice(0, 32),
      stampX + stampW / 2,
      stampY + 44,
      { align: 'center' }
    );
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(196, 36, 44);
  doc.text('Klinikstempel / Unterschrift des Arztes', stampX + 2.5, stampY + stampH - 2.2);

  // Footer note (explicitly GTA RP, never real KBV Muster number)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(196, 36, 44);
  doc.text('Fiktiv für GTA Roleplay · UKK Köln', pageW - 8, pageH - 4.2, { align: 'right' });

  const safePatient = (data.patientName.trim() || 'Patient')
    .replace(/[^a-zA-Z0-9äöüÄÖÜß_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  const fileDate = (data.diagnosedOn || data.unfitSince || new Date().toISOString().slice(0, 10)).replace(
    /[^0-9-]/g,
    ''
  );
  doc.save(`UKK_AU_Bescheinigung_${safePatient || 'Patient'}_${fileDate || 'RP'}.pdf`);
}
