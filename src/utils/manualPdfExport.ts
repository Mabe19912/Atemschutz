import { jsPDF } from 'jspdf';
import {
  ROLE_MATRIX_ROWS,
  USER_MANUAL_CHAPTERS,
} from '../data/userManualContent';

function cleanPdfText(raw: string): string {
  return String(raw ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[„“”]/g, '"')
    .replace(/[‚‘’]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/→/g, '->')
    .replace(/↔/g, '<->')
    .replace(/·/g, '|')
    .replace(/•/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, ' ');
}

export function downloadUserManualPdf(): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 18;
  let y = 18;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      y = 18;
    }
  };

  // Cover Header Banner
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(marginX, y, contentWidth, 28, 3, 3, 'F');
  doc.setTextColor(251, 191, 36);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('BERUFSFEUERWEHR KOELN & UNFALLKLINIKUM KOELN', marginX + 6, y + 8);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(17);
  doc.text('Offizielles Benutzerhandbuch', marginX + 6, y + 17);

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const dateLabel = new Date().toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  doc.text(
    cleanPdfText(`Komplette Funktionsuebersicht, Schnellstart & Rollen-Rechte | Stand: ${dateLabel}`),
    marginX + 6,
    y + 23.5
  );
  y += 35;

  // Quick-Start Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(marginX, y, contentWidth, 25, 2, 2, 'FD');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('In 3 Schritten startklar (fuer Neueinsteiger):', marginX + 4, y + 6.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(51, 65, 85);
  doc.text(
    cleanPdfText('1. Anmelden & Einstempeln: Oben auf der Startseite auf "Jetzt Einstempeln" klicken.'),
    marginX + 4,
    y + 12
  );
  doc.text(
    cleanPdfText('2. Fahrzeug besetzen: Auf der Startseite im Fahrzeug-Reiter oder in der Wacheinteilung aufsitzen.'),
    marginX + 4,
    y + 17
  );
  doc.text(
    cleanPdfText('3. Bereich waehlen: Links = Einsatzdienst, Rechts = Verwaltung (SG 1-3 BF bzw. UKK Bereiche).'),
    marginX + 4,
    y + 22
  );
  y += 32;

  // Table of Contents
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Inhaltsverzeichnis', marginX, y);
  y += 5.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  for (const ch of USER_MANUAL_CHAPTERS) {
    doc.text(cleanPdfText(`${ch.number}. ${ch.title} - ${ch.subtitle}`), marginX + 2, y);
    y += 4.8;
  }
  doc.text('09. Uebersicht aller Rollen & Zugriffsrechte', marginX + 2, y);
  y += 9;

  // Chapters
  for (const chapter of USER_MANUAL_CHAPTERS) {
    ensureSpace(26);
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(marginX, y, contentWidth, 12, 2, 2, 'F');
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.text(cleanPdfText(`${chapter.number}. ${chapter.title}`), marginX + 4, y + 6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(cleanPdfText(chapter.subtitle), marginX + 4, y + 10.3);
    y += 16;

    const introLines = doc.splitTextToSize(cleanPdfText(chapter.intro), contentWidth);
    ensureSpace(introLines.length * 4.3 + 4);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);
    doc.text(introLines, marginX, y);
    y += introLines.length * 4.3 + 4;

    for (const feat of chapter.features) {
      const summaryLines = doc.splitTextToSize(cleanPdfText(feat.summary), contentWidth - 4);
      const estimatedHeight = 16 + summaryLines.length * 4.2 + feat.steps.length * 5.2;
      ensureSpace(Math.min(estimatedHeight, 44));

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text(cleanPdfText(feat.title), marginX + 2, y);
      y += 4.5;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(100, 116, 139);
      const metaLine = doc.splitTextToSize(
        cleanPdfText(`Zu finden unter: ${feat.whereToFind}  |  Berechtigt: ${feat.whoCanUse}`),
        contentWidth - 4
      );
      doc.text(metaLine, marginX + 2, y);
      y += metaLine.length * 3.8 + 1.5;

      doc.setFontSize(8.9);
      doc.setTextColor(30, 41, 59);
      doc.text(summaryLines, marginX + 2, y);
      y += summaryLines.length * 4.1 + 1.5;

      for (let i = 0; i < feat.steps.length; i += 1) {
        const stepLines = doc.splitTextToSize(
          cleanPdfText(`${i + 1}. ${feat.steps[i]}`),
          contentWidth - 8
        );
        ensureSpace(stepLines.length * 4.0 + 2);
        doc.setFontSize(8.6);
        doc.setTextColor(51, 65, 85);
        doc.text(stepLines, marginX + 5, y);
        y += stepLines.length * 4.0 + 0.8;
      }

      if (feat.tip) {
        const tipLines = doc.splitTextToSize(cleanPdfText(`Hinweis: ${feat.tip}`), contentWidth - 8);
        ensureSpace(tipLines.length * 4.0 + 2);
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8.3);
        doc.setTextColor(146, 64, 14);
        doc.text(tipLines, marginX + 5, y);
        doc.setFont('helvetica', 'normal');
        y += tipLines.length * 3.9 + 1;
      }

      doc.setDrawColor(226, 232, 240);
      doc.line(marginX + 2, y + 1, pageWidth - marginX - 2, y + 1);
      y += 5;
    }
    y += 3;
  }

  // Role Matrix Section
  ensureSpace(30);
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(marginX, y, contentWidth, 12, 2, 2, 'F');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('09. Rollen & Zugriffsrechte im Ueberblick', marginX + 4, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Wer darf welche Bereiche sehen und bearbeiten?', marginX + 4, y + 10.3);
  y += 16;

  for (const row of ROLE_MATRIX_ROWS) {
    ensureSpace(22);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(cleanPdfText(`${row.label} - ${row.summary}`), marginX + 2, y);
    y += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(51, 65, 85);
    for (const h of row.highlights) {
      const hLines = doc.splitTextToSize(cleanPdfText(`- ${h}`), contentWidth - 8);
      ensureSpace(hLines.length * 3.9 + 1.5);
      doc.text(hLines, marginX + 5, y);
      y += hLines.length * 3.9 + 0.6;
    }
    y += 3;
  }

  // Page numbers footer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Benutzerhandbuch BF Koeln & Unfallklinikum Koeln | Seite ${p} von ${totalPages}`,
      marginX,
      pageHeight - 9
    );
  }

  doc.save(`Benutzerhandbuch_BF_Koeln_UKK_${new Date().toISOString().slice(0, 10)}.pdf`);
}
