import { jsPDF } from 'jspdf';
import type {
  ExamArchiveEntry,
  ExamArchiveQuestionResult,
  ExamArchiveResult,
  ExamDefinition,
  ExamQuestion,
  ExamSubmission,
} from '../types/sg1AndExams';

/**
 * Normalize text so standard jsPDF Helvetica (WinAnsi / Latin-1) renders all German
 * umlauts (äöüÄÖÜß) cleanly without garbled glyphs from Unicode dashes, quotes, or emojis.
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
    .replace(/[^\x0A\x20-\x7E\xA1-\xFF\u20AC]/g, '')
    .trim();
}

function getResultLabel(result: ExamArchiveResult): string {
  if (result === 'passed') return 'BESTANDEN';
  if (result === 'failed') return 'NICHT BESTANDEN';
  return 'IN KORREKTUR';
}

function getQuestionTypeLabel(type: string): string {
  if (type === 'single_choice') return 'Einzelauswahl';
  if (type === 'multiple_choice') return 'Mehrfachauswahl';
  if (type === 'long_text') return 'Langtext (schriftlich)';
  return 'Kurzantwort (schriftlich)';
}

function formatDateTime(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '-';
  return d.toLocaleString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds)) return '-';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins} Min. ${secs} Sek.`;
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
      .slice(0, 48) || 'Pruefung'
  );
}

/**
 * Convert an ExamSubmission (+ optional ExamDefinition) into a full ExamArchiveEntry
 * structure so ExamsView can export the exact same rich PDF protocol as ExamArchiveView.
 */
export function buildArchiveEntryForPdf(
  sub: ExamSubmission,
  exam?: ExamDefinition | null
): ExamArchiveEntry {
  const qMap = new Map<string, ExamQuestion>((exam?.questions || []).map((q) => [q.id, q]));

  const questionResults: ExamArchiveQuestionResult[] = sub.answers.map((ans) => {
    const q = qMap.get(ans.questionId);
    const qType = q?.type || 'short_text';
    let givenAnswer = '';
    let correctAnswer = '';

    if (qType === 'single_choice') {
      givenAnswer =
        typeof ans.selectedOptionIndex === 'number' && q?.options?.[ans.selectedOptionIndex]
          ? q.options[ans.selectedOptionIndex]
          : 'Keine Antwort gewählt';
      const correctOpt =
        typeof q?.correctOptionIndex === 'number' && q?.options?.[q.correctOptionIndex]
          ? q.options[q.correctOptionIndex]
          : '';
      correctAnswer = correctOpt || q?.sampleAnswer || '';
    } else if (qType === 'multiple_choice') {
      const chosenLabels = (ans.selectedOptionIndices || [])
        .map((idx) => q?.options?.[idx])
        .filter((v): v is string => Boolean(v));
      givenAnswer = chosenLabels.length > 0 ? chosenLabels.join(', ') : 'Keine Antwort gewählt';
      const correctLabels = (q?.correctOptionIndices || [])
        .map((idx) => q?.options?.[idx])
        .filter((v): v is string => Boolean(v));
      correctAnswer =
        correctLabels.length > 0 ? correctLabels.join(', ') : q?.sampleAnswer || '';
    } else {
      givenAnswer = ans.textAnswer?.trim() || 'Keine Antwort eingetragen';
      correctAnswer = q?.sampleAnswer || '';
    }

    return {
      questionId: ans.questionId,
      prompt: q?.prompt || ans.questionId,
      type: qType,
      givenAnswer,
      correctAnswer: correctAnswer || undefined,
      awardedPoints:
        typeof ans.awardedPoints === 'number' && Number.isFinite(ans.awardedPoints)
          ? ans.awardedPoints
          : null,
      maxPoints: q?.maxPoints ?? 0,
      graderNote: ans.graderNote?.trim() || undefined,
    };
  });

  return {
    id: `pdf_${sub.id}`,
    submissionId: sub.id,
    examId: sub.examId,
    examTitle: sub.examTitle,
    candidateName: sub.candidateIdentifier || sub.rpName || 'Unbekannt',
    candidateRank: sub.rank || '',
    candidateStation: sub.station || '',
    result: sub.status,
    totalPoints: sub.totalPoints,
    maxPoints: sub.maxPoints,
    percentage: sub.percentage,
    passPercentage: sub.passPercentage ?? exam?.passPercentage ?? 50,
    elapsedSeconds: sub.elapsedSeconds,
    examDate: sub.submittedAt,
    instructorName: sub.instructorName || '',
    examinerName: sub.gradedByName || '',
    notes: sub.graderComment || '',
    questionResults,
    source: 'exam_submission',
    createdById: sub.userId,
    createdByName: sub.rpName,
    createdAt: sub.submittedAt,
    updatedAt: sub.gradedAt || sub.submittedAt,
  };
}

/**
 * Generates and triggers a browser download of a complete multi-page DIN A4 PDF
 * containing all metadata, scoring summary, comments, and every question/answer/note.
 */
export function downloadExamProtocolPdf(entry: ExamArchiveEntry): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 18;
  let y = 14;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      y = 16;
    }
  };

  // --- Official Header Banner ---
  doc.setFillColor(15, 23, 42); // slate-900
  doc.roundedRect(marginX, y, contentWidth, 24, 2, 2, 'F');

  // Red BF Cologne accent bar on left
  doc.setFillColor(220, 38, 38); // red-600
  doc.rect(marginX, y, 3, 24, 'F');

  doc.setTextColor(251, 191, 36); // amber-400
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('BERUFSFEUERWEHR KÖLN  |  SACHGEBIET 1  |  FEUERWEHRSCHULE', marginX + 7, y + 7.5);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  const titleLines = doc.splitTextToSize(
    toPdfSafeText(`Prüfungsprotokoll: ${entry.examTitle}`),
    contentWidth - 12
  );
  doc.text(titleLines[0] || 'Prüfungsprotokoll', marginX + 7, y + 14.5);

  doc.setTextColor(203, 213, 225); // slate-300
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(
    toPdfSafeText(
      `Vollständige Korrekturauswertung  |  Erstellt am ${formatDateTime(new Date().toISOString())}`
    ),
    marginX + 7,
    y + 20.5
  );

  y += 29;

  // --- Result Highlight Box ---
  const isPassed = entry.result === 'passed';
  const isFailed = entry.result === 'failed';
  if (isPassed) {
    doc.setFillColor(236, 253, 245); // emerald-50
    doc.setDrawColor(16, 185, 129); // emerald-500
  } else if (isFailed) {
    doc.setFillColor(254, 242, 242); // red-50
    doc.setDrawColor(239, 68, 68); // red-500
  } else {
    doc.setFillColor(255, 251, 235); // amber-50
    doc.setDrawColor(245, 158, 11); // amber-500
  }
  doc.setLineWidth(0.5);
  doc.roundedRect(marginX, y, contentWidth, 18, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  if (isPassed) doc.setTextColor(5, 122, 85);
  else if (isFailed) doc.setTextColor(185, 28, 28);
  else doc.setTextColor(180, 83, 9);
  doc.text(`ERGEBNIS: ${getResultLabel(entry.result)}`, marginX + 5, y + 8);

  const hasPoints =
    entry.totalPoints !== null &&
    entry.totalPoints !== undefined &&
    entry.maxPoints !== null &&
    entry.maxPoints !== undefined;
  const hasPct = entry.percentage !== null && entry.percentage !== undefined;
  const passThreshold = entry.passPercentage ?? 50;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  const scoreSummary = [
    hasPoints ? `Punkte: ${entry.totalPoints} / ${entry.maxPoints}` : 'Punkte: -',
    hasPct ? `Quote: ${entry.percentage} %` : 'Quote: -',
    `Bestehensgrenze: ${passThreshold} %`,
  ].join('   |   ');
  doc.text(toPdfSafeText(scoreSummary), marginX + 5, y + 14);

  y += 23;

  // --- Metadata Two-Column Table ---
  const metaRows: Array<[string, string, string, string]> = [
    [
      'Prüfling / Kennung',
      entry.candidateName || '-',
      'Prüfungsdatum',
      formatDateTime(entry.examDate || entry.createdAt),
    ],
    [
      'Dienstgrad',
      entry.candidateRank || '-',
      'Bearbeitungsdauer',
      formatDuration(entry.elapsedSeconds),
    ],
    [
      'Wache / Standort',
      entry.candidateStation || '-',
      'Quelle',
      entry.source === 'exam_submission' ? 'Online-Prüfung' : 'Manueller Eintrag',
    ],
    [
      'Ausbilder',
      entry.instructorName || '-',
      'Prüfer / Korrektur durch',
      entry.examinerName || 'Noch nicht ausgewertet',
    ],
    [
      'Prüfungsbezeichnung',
      entry.examTitle || '-',
      'Letzte Aktualisierung',
      formatDateTime(entry.updatedAt || entry.createdAt),
    ],
  ];

  const colHalf = contentWidth / 2;
  const labelW = 34;
  const valW = colHalf - labelW - 4;

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);

  for (let i = 0; i < metaRows.length; i++) {
    const [l1, v1, l2, v2] = metaRows[i];
    const v1Lines = doc.splitTextToSize(toPdfSafeText(v1), valW);
    const v2Lines = doc.splitTextToSize(toPdfSafeText(v2), valW);
    const maxLines = Math.max(v1Lines.length, v2Lines.length, 1);
    const rowH = Math.max(7.5, maxLines * 4.2 + 3);

    ensureSpace(rowH + 2);
    if (i % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(marginX, y, contentWidth, rowH, 'F');
    }
    doc.rect(marginX, y, contentWidth, rowH, 'S');
    doc.line(marginX + colHalf, y, marginX + colHalf, y + rowH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(toPdfSafeText(`${l1}:`), marginX + 2.5, y + 4.8);
    doc.text(toPdfSafeText(`${l2}:`), marginX + colHalf + 2.5, y + 4.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(v1Lines, marginX + labelW, y + 4.8);
    doc.text(v2Lines, marginX + colHalf + labelW, y + 4.8);

    y += rowH;
  }

  y += 5;

  // --- Overall Grader Comment / Notes ---
  if (entry.notes && entry.notes.trim()) {
    const noteLines = doc.splitTextToSize(toPdfSafeText(entry.notes), contentWidth - 8);
    const boxH = Math.max(12, noteLines.length * 4.3 + 8);
    ensureSpace(boxH + 4);

    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(148, 163, 184);
    doc.roundedRect(marginX, y, contentWidth, boxH, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text('Gesamtkommentar / Vermerk des Prüfers:', marginX + 4, y + 5.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(noteLines, marginX + 4, y + 10);

    y += boxH + 6;
  }

  // --- Per-Question Results ---
  const questions = Array.isArray(entry.questionResults) ? entry.questionResults : [];
  ensureSpace(14);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`Einzelauswertung der Fragen (${questions.length})`, marginX, y + 4);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.4);
  doc.line(marginX, y + 6, marginX + contentWidth, y + 6);
  y += 10;

  if (questions.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Für diesen Eintrag liegen keine einzelnen Online-Prüfungsfragen vor.',
      marginX,
      y + 4
    );
    y += 10;
  } else {
    questions.forEach((qr, idx) => {
      const innerW = contentWidth - 8;
      const promptText = toPdfSafeText(`Frage ${idx + 1}: ${qr.prompt}`);
      const typeLabel = toPdfSafeText(getQuestionTypeLabel(qr.type));
      const ptsLabel =
        qr.maxPoints > 0
          ? qr.awardedPoints === null || qr.awardedPoints === undefined
            ? `Offen / ${qr.maxPoints} Pkt.`
            : `${qr.awardedPoints} / ${qr.maxPoints} Pkt.`
          : 'Angabe (0 Pkt.)';

      const promptLines = doc.splitTextToSize(promptText, innerW - 34);
      const answerLines = doc.splitTextToSize(
        toPdfSafeText(qr.givenAnswer || 'Keine Antwort eingetragen'),
        innerW - 4
      );
      const correctLines = qr.correctAnswer
        ? doc.splitTextToSize(toPdfSafeText(qr.correctAnswer), innerW - 4)
        : [];
      const graderNoteLines = qr.graderNote
        ? doc.splitTextToSize(toPdfSafeText(qr.graderNote), innerW - 4)
        : [];

      const headerH = Math.max(8, promptLines.length * 4.3 + 4.5);
      const ansH = Math.max(9, answerLines.length * 4.1 + 6);
      const corrH = correctLines.length > 0 ? correctLines.length * 4.0 + 6 : 0;
      const noteH = graderNoteLines.length > 0 ? graderNoteLines.length * 4.0 + 6 : 0;
      const cardH = headerH + ansH + corrH + noteH + 4;

      // If the card fits on one page, keep it intact; otherwise start fresh page if near bottom
      if (cardH <= bottomLimit - 20) {
        ensureSpace(cardH + 3);
      } else {
        ensureSpace(26);
      }

      const cardStartY = y;

      // Question header bar
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.25);
      doc.rect(marginX, y, contentWidth, headerH, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text(promptLines, marginX + 3.5, y + 4.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(typeLabel, marginX + 3.5, y + headerH - 1.6);

      // Points badge on right
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      if (qr.maxPoints > 0 && qr.awardedPoints !== null && qr.awardedPoints !== undefined) {
        if (qr.awardedPoints >= qr.maxPoints) doc.setTextColor(5, 122, 85);
        else if (qr.awardedPoints > 0) doc.setTextColor(180, 83, 9);
        else doc.setTextColor(185, 28, 28);
      } else {
        doc.setTextColor(71, 85, 105);
      }
      doc.text(ptsLabel, marginX + contentWidth - 3.5, y + 5, { align: 'right' });

      y += headerH;

      // Candidate Answer section
      const renderBlock = (
        label: string,
        lines: string[],
        bg: [number, number, number],
        labelColor: [number, number, number],
        textColor: [number, number, number]
      ) => {
        // Handle multi-page wrapping gracefully if an answer is unusually long
        let cursor = 0;
        while (cursor < lines.length) {
          const remainingLines = lines.length - cursor;
          const availMm = bottomLimit - y - 7;
          const maxFitLines = Math.max(2, Math.floor(availMm / 4.1));
          if (availMm < 12) {
            doc.addPage();
            y = 16;
            continue;
          }
          const sliceCount = Math.min(remainingLines, maxFitLines);
          const chunk = lines.slice(cursor, cursor + sliceCount);
          const blockH = chunk.length * 4.1 + (cursor === 0 ? 6.5 : 3.5);

          doc.setFillColor(bg[0], bg[1], bg[2]);
          doc.setDrawColor(226, 232, 240);
          doc.rect(marginX, y, contentWidth, blockH, 'FD');

          let textY = y + 4.3;
          if (cursor === 0) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.5);
            doc.setTextColor(labelColor[0], labelColor[1], labelColor[2]);
            doc.text(toPdfSafeText(label), marginX + 3.5, textY);
            textY += 4.0;
          }

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.3);
          doc.setTextColor(textColor[0], textColor[1], textColor[2]);
          doc.text(chunk, marginX + 3.5, textY);

          y += blockH;
          cursor += sliceCount;

          if (cursor < lines.length) {
            doc.addPage();
            y = 16;
          }
        }
      };

      renderBlock(
        'Antwort des Prüflings:',
        answerLines,
        [255, 255, 255],
        [71, 85, 105],
        [15, 23, 42]
      );

      if (correctLines.length > 0) {
        renderBlock(
          'Richtige Antwort / Musterlösung:',
          correctLines,
          [236, 253, 245],
          [6, 95, 70],
          [6, 78, 59]
        );
      }

      if (graderNoteLines.length > 0) {
        renderBlock(
          'Prüfer-Anmerkung:',
          graderNoteLines,
          [255, 251, 235],
          [146, 64, 14],
          [120, 53, 15]
        );
      }

      // Subtle outer border if it stayed on the same page
      if (y > cardStartY) {
        y += 3.5;
      }
    });
  }

  // --- Footer with Page Numbers on Every Page ---
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      toPdfSafeText(
        `Berufsfeuerwehr Köln · SG 1 BF Prüfungsprotokoll · ${entry.candidateName} · ${entry.examTitle}`
      ),
      marginX,
      pageHeight - 8.5
    );
    doc.text(`Seite ${p} von ${totalPages}`, pageWidth - marginX, pageHeight - 8.5, {
      align: 'right',
    });
  }

  const datePart = (entry.examDate || entry.createdAt || new Date().toISOString()).slice(0, 10);
  const fileName = `Pruefung_${sanitizeFilenamePart(entry.examTitle)}_${sanitizeFilenamePart(
    entry.candidateName
  )}_${datePart}.pdf`;

  doc.save(fileName);
}
