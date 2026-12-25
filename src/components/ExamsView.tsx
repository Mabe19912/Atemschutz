import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  Eye,
  FileCheck2,
  FileDown,
  Globe,
  GraduationCap,
  Link2,
  Lock,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  getApplicantExamTrack,
  hasApplicantReviewAccess,
  hasExamArchiveAccess,
  hasSg1Access,
  isApplicantExamDef,
  isApplicantExamId,
  isRdOrg,
  type ExamDefinition,
  type ExamDeliveryMode,
  type ExamQuestion,
  type ExamQuestionType,
  type ExamSubmission,
  type ExamSubmissionStatus,
} from '../types/sg1AndExams';
import { buildArchiveEntryForPdf, downloadExamProtocolPdf } from '../utils/examPdfExport';
import type { DutyUser, RpUser } from './RpLoginModal';

interface ExamsViewProps {
  rpToken: string;
  rpUser: RpUser;
  registeredUsers?: DutyUser[];
  refreshSignal?: number;
  initialSubTab?: ExamSubTab;
  scopeMode?: 'all' | 'applicant_only';
  onSubmissionsChanged?: () => void;
}

export type ExamSubTab = 'take' | 'my_results' | 'evaluate' | 'manage';

function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDurationLabel(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins} Min. ${secs} Sek.`;
}

function getStatusLabel(status: ExamSubmissionStatus): string {
  if (status === 'passed') return 'Bestanden';
  if (status === 'failed') return 'Nicht bestanden';
  return 'In Korrektur';
}

function getSafeGoogleFormUrls(rawUrl?: string): { viewformUrl: string; embedUrl: string } | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'docs.google.com') {
      return null;
    }
    const match = /^\/forms\/d\/(e\/)?([a-zA-Z0-9_-]{10,120})(?:\/.*)?$/.exec(parsed.pathname);
    if (!match) return null;
    const prefix = match[1] ? 'e/' : '';
    const formId = match[2];
    const viewformUrl = `https://docs.google.com/forms/d/${prefix}${formId}/viewform`;
    return {
      viewformUrl,
      embedUrl: `${viewformUrl}?embedded=true`,
    };
  } catch {
    return null;
  }
}

function buildDefaultQuestions(): ExamQuestion[] {
  return [
    {
      id: 'new_q_id',
      prompt: 'Dienstnummer und Name',
      type: 'short_text',
      required: true,
      maxPoints: 0,
      isIdentifierField: true,
    },
    {
      id: 'new_q_1',
      prompt: '',
      type: 'single_choice',
      required: true,
      maxPoints: 2,
      options: ['Antwort A', 'Antwort B', 'Antwort C'],
      correctOptionIndex: 0,
      sampleAnswer: '',
    },
  ];
}

export const ExamsView: React.FC<ExamsViewProps> = ({
  rpToken,
  rpUser,
  registeredUsers = [],
  refreshSignal = 0,
  initialSubTab = 'take',
  scopeMode = 'all',
  onSubmissionsChanged,
}) => {
  const isApplicantScope = scopeMode === 'applicant_only';
  const canManageAllExams = hasSg1Access(rpUser.role, rpUser.sgMemberships);
  const canReviewApplicantExam =
    !rpUser.isTemporary && hasApplicantReviewAccess(rpUser.role, rpUser.sgMemberships);
  const canEvaluate = isApplicantScope ? canReviewApplicantExam : canManageAllExams;
  const canEditArchiveCorrection = hasExamArchiveAccess(rpUser.role, rpUser.rpName);

  const [subTab, setSubTab] = useState<ExamSubTab>(() => {
    if (isApplicantScope) {
      return initialSubTab === 'manage' ? 'manage' : 'evaluate';
    }
    return !canEvaluate && (initialSubTab === 'evaluate' || initialSubTab === 'manage')
      ? 'take'
      : initialSubTab;
  });

  useEffect(() => {
    if (isApplicantScope) {
      setSubTab(initialSubTab === 'manage' ? 'manage' : 'evaluate');
      setActiveExam(null);
      return;
    }
    if (!canEvaluate && (initialSubTab === 'evaluate' || initialSubTab === 'manage')) {
      setSubTab('take');
    } else {
      setSubTab(initialSubTab);
      if (initialSubTab === 'manage' || initialSubTab === 'evaluate') {
        setActiveExam(null);
      }
    }
  }, [initialSubTab, canEvaluate, isApplicantScope]);
  const [exams, setExams] = useState<ExamDefinition[]>([]);
  const [mySubmissions, setMySubmissions] = useState<ExamSubmission[]>([]);
  const [allSubmissions, setAllSubmissions] = useState<ExamSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Active exam taking state
  const [activeExam, setActiveExam] = useState<ExamDefinition | null>(null);
  const [examStartedAtMs, setExamStartedAtMs] = useState<number>(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [instructorName, setInstructorName] = useState<string>('');
  const [textAnswers, setTextAnswers] = useState<Record<string, string>>({});
  const [choiceAnswers, setChoiceAnswers] = useState<Record<string, number | null>>({});
  const [multiChoiceAnswers, setMultiChoiceAnswers] = useState<Record<string, number[]>>({});
  const [submittingExam, setSubmittingExam] = useState(false);
  const [justSubmittedExamTitle, setJustSubmittedExamTitle] = useState<string | null>(null);
  const autoSubmittedRef = useRef(false);
  const instructorInputRef = useRef<HTMLInputElement | null>(null);

  // Evaluation (Admin & SG 1 only)
  const [evalSearch, setEvalSearch] = useState('');
  const [evalStatusFilter, setEvalStatusFilter] = useState<'all' | ExamSubmissionStatus>('all');
  const [gradingSubmission, setGradingSubmission] = useState<ExamSubmission | null>(null);
  const [gradePointsMap, setGradePointsMap] = useState<Record<string, string>>({});
  const [gradeNotesMap, setGradeNotesMap] = useState<Record<string, string>>({});
  const [gradeOverallComment, setGradeOverallComment] = useState('');
  const [savingGrade, setSavingGrade] = useState(false);
  const [confirmDeleteSubId, setConfirmDeleteSubId] = useState<string | null>(null);

  // Create / Edit exam modal (Admin & SG 1 only)
  const [showCreateExamModal, setShowCreateExamModal] = useState(false);
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [newExamDeliveryMode, setNewExamDeliveryMode] = useState<ExamDeliveryMode>('native');
  const [googleFormInputUrl, setGoogleFormInputUrl] = useState('');
  const [importingGoogleForm, setImportingGoogleForm] = useState(false);
  const [googleFormImportMessage, setGoogleFormImportMessage] = useState<string | null>(null);
  const [googleFormImportError, setGoogleFormImportError] = useState<string | null>(null);
  const [newExamTitle, setNewExamTitle] = useState('');
  const [newExamSubtitle, setNewExamSubtitle] = useState('');
  const [newExamDescription, setNewExamDescription] = useState('');
  const [newExamDuration, setNewExamDuration] = useState(45);
  const [newExamPassPct, setNewExamPassPct] = useState(50);
  const [newExamQuestions, setNewExamQuestions] = useState<ExamQuestion[]>(buildDefaultQuestions);
  const [savingExam, setSavingExam] = useState(false);
  const [confirmDeleteExamId, setConfirmDeleteExamId] = useState<string | null>(null);
  const googleFormInputRef = useRef<HTMLInputElement | null>(null);

  const loadAllData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const requests: Promise<Response>[] = [
          fetch('/api/exams', { headers: { Authorization: `Bearer ${rpToken}` } }),
          fetch('/api/exams/my-submissions', { headers: { Authorization: `Bearer ${rpToken}` } }),
        ];
        if (canEvaluate) {
          requests.push(
            fetch('/api/exams/submissions/all', {
              headers: { Authorization: `Bearer ${rpToken}` },
            })
          );
        }
        const responses = await Promise.all(requests);
        const examsData = (await responses[0].json()) as {
          exams?: ExamDefinition[];
          error?: string;
        };
        const myData = (await responses[1].json()) as {
          submissions?: ExamSubmission[];
          error?: string;
        };
        if (responses[0].ok && Array.isArray(examsData.exams)) {
          setExams(examsData.exams);
        } else {
          setError(examsData.error || 'Prüfungen konnten nicht geladen werden.');
        }
        if (responses[1].ok && Array.isArray(myData.submissions)) {
          setMySubmissions(myData.submissions);
        }
        if (canEvaluate && responses[2]) {
          const allData = (await responses[2].json()) as {
            submissions?: ExamSubmission[];
          };
          if (responses[2].ok && Array.isArray(allData.submissions)) {
            setAllSubmissions(allData.submissions);
          }
        }
      } catch {
        setError('Verbindung zum Server fehlgeschlagen.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [rpToken, canEvaluate]
  );

  useEffect(() => {
    void loadAllData(false);
  }, [loadAllData]);

  useEffect(() => {
    if (refreshSignal > 0) {
      void loadAllData(true);
    }
  }, [refreshSignal, loadAllData]);

  // Guard evaluation tabs if role changes
  useEffect(() => {
    if (!canEvaluate && (subTab === 'evaluate' || subTab === 'manage')) {
      setSubTab('take');
    }
  }, [canEvaluate, subTab]);

  const startExam = (exam: ExamDefinition) => {
    const initialTexts: Record<string, string> = {};
    const initialChoices: Record<string, number | null> = {};
    const initialMultiChoices: Record<string, number[]> = {};
    for (const q of exam.questions) {
      if (q.type === 'single_choice') {
        initialChoices[q.id] = null;
      } else if (q.type === 'multiple_choice') {
        initialMultiChoices[q.id] = [];
      } else if (q.isIdentifierField) {
        const lowerPrompt = q.prompt.toLowerCase();
        if (lowerPrompt.includes('ticket') || isApplicantExamDef(exam) || rpUser.isTemporary) {
          // Leave blank on Einstellungstest / shared temporary logins so every person enters their own name & ticket number
          initialTexts[q.id] = '';
        } else {
          initialTexts[q.id] = [rpUser.rank, rpUser.rpName].filter(Boolean).join(' ').trim();
        }
      } else {
        initialTexts[q.id] = '';
      }
    }
    setInstructorName('');
    setTextAnswers(initialTexts);
    setChoiceAnswers(initialChoices);
    setMultiChoiceAnswers(initialMultiChoices);
    setExamStartedAtMs(Date.now());
    setRemainingSeconds(exam.durationMinutes * 60);
    autoSubmittedRef.current = false;
    setJustSubmittedExamTitle(null);
    setError(null);
    setActiveExam(exam);
  };

  const handleSubmitExam = useCallback(
    async (isAutoExpire = false) => {
      if (!activeExam || submittingExam) return;
      setError(null);

      const isActiveApplicantExam = isApplicantExamDef(activeExam);
      const trimmedInstructor = instructorName.replace(/\s+/g, ' ').trim();
      if (!isActiveApplicantExam && trimmedInstructor.length < 2) {
        setError(
          isAutoExpire
            ? 'Die Prüfungszeit ist abgelaufen – bitte trage noch den Ausbilder (Pflichtfeld) ein, bevor die Prüfung abgegeben werden kann.'
            : 'Bitte trage zuerst den Ausbilder ein (Pflichtfeld). Vorher kann die Prüfung nicht abgegeben werden.'
        );
        instructorInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        instructorInputRef.current?.focus();
        return;
      }

      if (!isAutoExpire) {
        for (let i = 0; i < activeExam.questions.length; i += 1) {
          const q = activeExam.questions[i];
          if (!q.required) continue;
          if (q.type === 'single_choice') {
            if (choiceAnswers[q.id] === null || choiceAnswers[q.id] === undefined) {
              setError(`Bitte beantworte Frage ${i + 1}: „${q.prompt}“`);
              return;
            }
          } else if (q.type === 'multiple_choice') {
            if (!multiChoiceAnswers[q.id] || multiChoiceAnswers[q.id].length === 0) {
              setError(`Bitte wähle bei Frage ${i + 1} mindestens eine Antwort aus: „${q.prompt}“`);
              return;
            }
          } else if (!(textAnswers[q.id] || '').trim()) {
            setError(`Bitte fülle Frage ${i + 1} aus: „${q.prompt}“`);
            return;
          }
        }
      }

      setSubmittingExam(true);
      try {
        const elapsedSeconds = Math.max(1, Math.round((Date.now() - examStartedAtMs) / 1000));
        const answers = activeExam.questions.map((q) => {
          if (q.type === 'single_choice') {
            return { questionId: q.id, selectedOptionIndex: choiceAnswers[q.id] ?? null };
          }
          if (q.type === 'multiple_choice') {
            return {
              questionId: q.id,
              selectedOptionIndices: [...(multiChoiceAnswers[q.id] || [])].sort((a, b) => a - b),
            };
          }
          return { questionId: q.id, textAnswer: (textAnswers[q.id] || '').trim() };
        });

        const res = await fetch(`/api/exams/${encodeURIComponent(activeExam.id)}/submit`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${rpToken}`,
          },
          body: JSON.stringify({
            instructorName: trimmedInstructor,
            startedAt: new Date(examStartedAtMs).toISOString(),
            elapsedSeconds,
            answers,
          }),
        });
        const data = (await res.json()) as {
          submission?: ExamSubmission;
          error?: string;
        };
        if (!res.ok || !data.submission) {
          setError(data.error || 'Prüfung konnte nicht abgegeben werden.');
          return;
        }
        setJustSubmittedExamTitle(activeExam.title);
        setActiveExam(null);
        setInstructorName('');
        await loadAllData(true);
        onSubmissionsChanged?.();
        setSubTab('my_results');
      } catch {
        setError('Netzwerkfehler bei der Prüfungsabgabe.');
      } finally {
        setSubmittingExam(false);
      }
    },
    [
      activeExam,
      submittingExam,
      instructorName,
      choiceAnswers,
      multiChoiceAnswers,
      textAnswers,
      examStartedAtMs,
      rpToken,
      loadAllData,
      onSubmissionsChanged,
    ]
  );

  // Live countdown timer during active native exam
  useEffect(() => {
    if (!activeExam || activeExam.deliveryMode === 'google_form') return;
    const interval = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - examStartedAtMs) / 1000);
      const nextRem = Math.max(0, activeExam.durationMinutes * 60 - elapsed);
      setRemainingSeconds(nextRem);
      if (nextRem === 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        void handleSubmitExam(true);
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeExam, examStartedAtMs, handleSubmitExam]);

  const answeredCount = useMemo(() => {
    if (!activeExam) return 0;
    return activeExam.questions.filter((q) => {
      if (q.type === 'single_choice') {
        return choiceAnswers[q.id] !== null && choiceAnswers[q.id] !== undefined;
      }
      if (q.type === 'multiple_choice') {
        return (multiChoiceAnswers[q.id] || []).length > 0;
      }
      return Boolean((textAnswers[q.id] || '').trim());
    }).length;
  }, [activeExam, choiceAnswers, multiChoiceAnswers, textAnswers]);

  const openGradingDrawer = (sub: ExamSubmission) => {
    const ptsMap: Record<string, string> = {};
    const notesMap: Record<string, string> = {};
    for (const ans of sub.answers) {
      ptsMap[ans.questionId] =
        ans.awardedPoints === null || ans.awardedPoints === undefined
          ? ''
          : String(ans.awardedPoints);
      notesMap[ans.questionId] = ans.graderNote || '';
    }
    setGradePointsMap(ptsMap);
    setGradeNotesMap(notesMap);
    setGradeOverallComment(sub.graderComment || '');
    setGradingSubmission(sub);
    setError(null);
  };

  const gradingExamDef = useMemo(() => {
    if (!gradingSubmission) return null;
    return exams.find((e) => e.id === gradingSubmission.examId) || null;
  }, [gradingSubmission, exams]);

  const liveGradingTotals = useMemo(() => {
    if (!gradingSubmission) {
      return { total: 0, max: 0, pct: 0, ungradedCount: 0, writtenUngradedCount: 0 };
    }
    const qMap = new Map<string, ExamQuestion>(
      (gradingExamDef?.questions || []).map((q) => [q.id, q])
    );
    let total = 0;
    let max = 0;
    let ungradedCount = 0;
    let writtenUngradedCount = 0;
    for (const ans of gradingSubmission.answers) {
      const q = qMap.get(ans.questionId);
      const qMax = q ? q.maxPoints : 0;
      max += qMax;
      const raw = (gradePointsMap[ans.questionId] || '').trim();
      if (qMax > 0 && raw === '') {
        ungradedCount += 1;
        if (!q || q.type === 'short_text' || q.type === 'long_text') {
          writtenUngradedCount += 1;
        }
      }
      const num = Number(raw.replace(',', '.'));
      if (raw !== '' && Number.isFinite(num)) {
        total += Math.max(0, Math.min(qMax, num));
      }
    }
    const pct = max > 0 ? Math.round((total / max) * 1000) / 10 : 0;
    return { total: Math.round(total * 2) / 2, max, pct, ungradedCount, writtenUngradedCount };
  }, [gradingSubmission, gradingExamDef, gradePointsMap]);

  const handleSaveGrade = async (mode: 'draft' | 'finalize' | 'passed' | 'failed') => {
    if (!gradingSubmission) return;
    setSavingGrade(true);
    setError(null);
    try {
      const grades = gradingSubmission.answers.map((ans) => {
        const raw = (gradePointsMap[ans.questionId] || '').trim();
        const parsed = raw === '' ? null : Number(raw.replace(',', '.'));
        return {
          questionId: ans.questionId,
          awardedPoints: parsed !== null && Number.isFinite(parsed) ? parsed : null,
          graderNote: (gradeNotesMap[ans.questionId] || '').trim(),
        };
      });

      const payload: Record<string, unknown> = {
        grades,
        graderComment: gradeOverallComment.trim(),
      };
      if (mode === 'finalize') {
        payload.finalize = true;
      } else if (mode === 'passed' || mode === 'failed') {
        payload.status = mode;
      }

      const res = await fetch(
        `/api/exams/submissions/${encodeURIComponent(gradingSubmission.id)}/grade`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${rpToken}`,
          },
          body: JSON.stringify(payload),
        }
      );
      const data = (await res.json()) as {
        submission?: ExamSubmission;
        error?: string;
      };
      if (!res.ok || !data.submission) {
        setError(data.error || 'Auswertung konnte nicht gespeichert werden.');
        return;
      }
      setGradingSubmission(data.submission);
      setAllSubmissions((prev) =>
        prev.map((s) => (s.id === data.submission!.id ? data.submission! : s))
      );
      setNotice(
        `Auswertung für „${data.submission.candidateIdentifier || data.submission.rpName}“ gespeichert (${getStatusLabel(data.submission.status)} · ${data.submission.percentage}%).`
      );
      window.setTimeout(() => setNotice(null), 3500);
      void loadAllData(true);
      onSubmissionsChanged?.();
    } catch {
      setError('Netzwerkfehler beim Speichern der Auswertung.');
    } finally {
      setSavingGrade(false);
    }
  };

  const handleDeleteSubmission = async (subId: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/exams/submissions/${encodeURIComponent(subId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error || 'Abgabe konnte nicht gelöscht werden.');
        return;
      }
      setAllSubmissions((prev) => prev.filter((s) => s.id !== subId));
      if (gradingSubmission?.id === subId) setGradingSubmission(null);
      setConfirmDeleteSubId(null);
      void loadAllData(true);
      onSubmissionsChanged?.();
    } catch {
      setError('Netzwerkfehler beim Löschen der Abgabe.');
    }
  };

  const handleToggleExamActive = async (exam: ExamDefinition) => {
    setError(null);
    try {
      const res = await fetch(`/api/exams/${encodeURIComponent(exam.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({ isActive: !exam.isActive }),
      });
      const data = (await res.json()) as { exams?: ExamDefinition[]; error?: string };
      if (!res.ok || !data.exams) {
        setError(data.error || 'Status konnte nicht geändert werden.');
        return;
      }
      setExams(data.exams);
    } catch {
      setError('Netzwerkfehler beim Aktualisieren der Prüfung.');
    }
  };

  const resetCreateExamForm = () => {
    setEditingExamId(null);
    setNewExamDeliveryMode('native');
    setGoogleFormInputUrl('');
    setGoogleFormImportMessage(null);
    setGoogleFormImportError(null);
    setNewExamTitle('');
    setNewExamSubtitle('');
    setNewExamDescription('');
    setNewExamDuration(45);
    setNewExamPassPct(50);
    setNewExamQuestions(buildDefaultQuestions());
  };

  const openCreateExamModal = (focusGoogleForms = false) => {
    resetCreateExamForm();
    setError(null);
    setShowCreateExamModal(true);
    if (focusGoogleForms) {
      window.setTimeout(() => {
        googleFormInputRef.current?.focus();
      }, 60);
    }
  };

  const openEditExamModal = (exam: ExamDefinition) => {
    setError(null);
    setGoogleFormImportError(null);
    setGoogleFormImportMessage(null);
    const isApplicantTarget = isApplicantExamDef(exam);
    setEditingExamId(exam.id);
    setNewExamDeliveryMode(
      !isApplicantTarget && exam.deliveryMode === 'google_form' ? 'google_form' : 'native'
    );
    setGoogleFormInputUrl(isApplicantTarget ? '' : exam.googleFormUrl || '');
    setNewExamTitle(exam.title || '');
    setNewExamSubtitle(exam.subtitle || '');
    setNewExamDescription(exam.description || '');
    setNewExamDuration(exam.durationMinutes || 45);
    setNewExamPassPct(exam.passPercentage ?? 50);
    setNewExamQuestions(
      exam.questions && exam.questions.length > 0
        ? exam.questions.map((q) => ({
            ...q,
            options: q.options ? [...q.options] : undefined,
            correctOptionIndices: q.correctOptionIndices ? [...q.correctOptionIndices] : undefined,
          }))
        : buildDefaultQuestions()
    );
    setShowCreateExamModal(true);
  };

  const handleImportGoogleForm = async () => {
    setGoogleFormImportError(null);
    setGoogleFormImportMessage(null);
    setError(null);

    const trimmedUrl = googleFormInputUrl.trim();
    if (!trimmedUrl) {
      setGoogleFormImportError('Bitte füge zuerst einen Google-Forms-Link ein.');
      return;
    }

    setImportingGoogleForm(true);
    try {
      const res = await fetch('/api/exams/import-google-form', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({ url: trimmedUrl }),
      });
      const data = (await res.json()) as {
        imported?: {
          title: string;
          subtitle: string;
          description: string;
          durationMinutes: number;
          passPercentage: number;
          googleFormUrl: string;
          embedUrl: string;
          questions: ExamQuestion[];
        };
        error?: string;
      };
      if (!res.ok || !data.imported) {
        setGoogleFormImportError(
          data.error || 'Google Formular konnte nicht automatisch eingelesen werden.'
        );
        return;
      }

      const imp = data.imported;
      setNewExamDeliveryMode('native');
      setGoogleFormInputUrl(imp.googleFormUrl);
      setNewExamTitle(imp.title);
      setNewExamSubtitle(imp.subtitle);
      setNewExamDescription(imp.description);
      setNewExamDuration(imp.durationMinutes);
      setNewExamPassPct(imp.passPercentage);
      setNewExamQuestions(imp.questions);

      const mcCount = imp.questions.filter(
        (q) => q.type === 'single_choice' || q.type === 'multiple_choice'
      ).length;
      setGoogleFormImportMessage(
        `${imp.questions.length} Fragen aus Google Forms erfolgreich eingelesen.${
          mcCount > 0
            ? ` Bitte kontrolliere bei den ${mcCount} Auswahlfragen noch die richtigen Antworten und Punktzahlen.`
            : ' Du kannst Titel, Punkte und Musterlösungen vor dem Speichern noch anpassen.'
        }`
      );
    } catch {
      setGoogleFormImportError('Netzwerkfehler beim Auslesen des Google Formulars.');
    } finally {
      setImportingGoogleForm(false);
    }
  };

  const handleDeleteExam = async (examId: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/exams/${encodeURIComponent(examId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json().catch(() => ({}))) as {
        exams?: ExamDefinition[];
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || 'Prüfung konnte nicht gelöscht werden.');
        return;
      }
      if (Array.isArray(data.exams)) {
        setExams(data.exams);
      } else {
        setExams((prev) => prev.filter((item) => item.id !== examId));
      }
      setConfirmDeleteExamId(null);
      setNotice('Prüfung wurde gelöscht.');
      window.setTimeout(() => setNotice(null), 3500);
    } catch {
      setError('Netzwerkfehler beim Löschen der Prüfung.');
    }
  };

  const handleCreateNewExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setGoogleFormImportError(null);

    const parsedGf = googleFormInputUrl.trim() ? getSafeGoogleFormUrls(googleFormInputUrl) : null;

    if (newExamTitle.trim().length < 3) {
      setError('Bitte einen Prüfungstitel mit mindestens 3 Zeichen angeben.');
      return;
    }

    if (newExamDeliveryMode === 'google_form') {
      if (!parsedGf) {
        setGoogleFormImportError(
          'Bitte gib einen gültigen Google-Forms-Link an (https://docs.google.com/forms/d/…).'
        );
        return;
      }
    }

    const cleanedQuestions = newExamQuestions
      .filter((q) => q.prompt.trim().length > 0)
      .map((q) => {
        if (q.type !== 'single_choice' && q.type !== 'multiple_choice') {
          return q;
        }
        const rawOpts = q.options || [];
        const indexMap = new Map<number, number>();
        const nonEmptyOpts: string[] = [];
        rawOpts.forEach((opt, origIdx) => {
          const trimmed = opt.trim();
          if (trimmed) {
            indexMap.set(origIdx, nonEmptyOpts.length);
            nonEmptyOpts.push(trimmed);
          }
        });
        if (q.type === 'single_choice') {
          const mappedCorrect =
            typeof q.correctOptionIndex === 'number' && indexMap.has(q.correctOptionIndex)
              ? indexMap.get(q.correctOptionIndex)!
              : 0;
          return {
            ...q,
            options: nonEmptyOpts,
            correctOptionIndex: mappedCorrect,
            correctOptionIndices: undefined,
          };
        }
        const mappedMulti = Array.from(
          new Set(
            (q.correctOptionIndices || [])
              .filter((idx) => indexMap.has(idx))
              .map((idx) => indexMap.get(idx)!)
          )
        ).sort((a, b) => a - b);
        return {
          ...q,
          options: nonEmptyOpts,
          correctOptionIndex: undefined,
          correctOptionIndices: mappedMulti,
        };
      });

    if (newExamDeliveryMode === 'native' && cleanedQuestions.length === 0) {
      setError('Bitte mindestens eine ausgefüllte Prüfungsfrage anlegen oder aus Google Forms einlesen.');
      return;
    }

    for (let i = 0; i < cleanedQuestions.length; i += 1) {
      const q = cleanedQuestions[i];
      if (q.type === 'single_choice' || q.type === 'multiple_choice') {
        const nonEmptyOpts = q.options || [];
        const minOpts = q.maxPoints === 0 ? 1 : 2;
        if (nonEmptyOpts.length < minOpts) {
          setError(
            minOpts === 1
              ? `Frage ${i + 1} benötigt mindestens 1 ausgefüllte Antwortoption.`
              : `Frage ${i + 1} benötigt mindestens 2 ausgefüllte Antwortoptionen.`
          );
          return;
        }
        if (q.type === 'multiple_choice' && (!q.correctOptionIndices || q.correctOptionIndices.length === 0)) {
          setError(`Bitte markiere bei Frage ${i + 1} mindestens eine richtige Antwort.`);
          return;
        }
      }
    }

    setSavingExam(true);
    try {
      const isEditing = Boolean(editingExamId);
      const url = isEditing
        ? `/api/exams/${encodeURIComponent(editingExamId!)}`
        : '/api/exams';
      const method = isEditing ? 'PATCH' : 'POST';

      const payload: Record<string, unknown> = {
        title: newExamTitle.trim(),
        subtitle: newExamSubtitle.trim(),
        description: newExamDescription.trim(),
        durationMinutes: newExamDuration,
        passPercentage: newExamPassPct,
        deliveryMode: newExamDeliveryMode,
        googleFormUrl: parsedGf ? parsedGf.viewformUrl : undefined,
        questions: newExamDeliveryMode === 'google_form' ? [] : cleanedQuestions,
      };
      if (!isEditing) {
        payload.isActive = true;
      }

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { exams?: ExamDefinition[]; error?: string };
      if (!res.ok || !data.exams) {
        setError(data.error || 'Prüfung konnte nicht gespeichert werden.');
        return;
      }
      setExams(data.exams);
      setShowCreateExamModal(false);
      resetCreateExamForm();
      setNotice(
        isEditing
          ? 'Prüfung, Antworten und Punkte wurden erfolgreich aktualisiert.'
          : newExamDeliveryMode === 'google_form'
          ? 'Google-Forms-Prüfung wurde eingebettet und freigeschaltet.'
          : 'Neue Prüfung wurde erfolgreich angelegt und freigeschaltet.'
      );
      window.setTimeout(() => setNotice(null), 3500);
    } catch {
      setError('Netzwerkfehler beim Speichern der Prüfung.');
    } finally {
      setSavingExam(false);
    }
  };

  const displayedExams = useMemo(
    () => (isApplicantScope ? exams.filter((e) => isApplicantExamDef(e)) : exams),
    [exams, isApplicantScope]
  );

  const displayedSubmissions = useMemo(
    () =>
      isApplicantScope
        ? allSubmissions.filter(
            (s) =>
              isApplicantExamId(s.examId) ||
              isApplicantExamDef(exams.find((e) => e.id === s.examId))
          )
        : allSubmissions,
    [allSubmissions, exams, isApplicantScope]
  );

  const pendingEvalCount = useMemo(
    () => displayedSubmissions.filter((s) => s.status === 'submitted').length,
    [displayedSubmissions]
  );

  const totalSubmittedCount = displayedSubmissions.length;
  const passedSubmittedCount = useMemo(
    () => displayedSubmissions.filter((s) => s.status === 'passed').length,
    [displayedSubmissions]
  );
  const failedSubmittedCount = useMemo(
    () => displayedSubmissions.filter((s) => s.status === 'failed').length,
    [displayedSubmissions]
  );

  const filteredAllSubmissions = useMemo(() => {
    const q = evalSearch.trim().toLowerCase();
    return displayedSubmissions.filter((s) => {
      if (evalStatusFilter !== 'all' && s.status !== evalStatusFilter) return false;
      if (!q) return true;
      return (
        s.rpName.toLowerCase().includes(q) ||
        s.candidateIdentifier.toLowerCase().includes(q) ||
        (s.instructorName || '').toLowerCase().includes(q) ||
        s.examTitle.toLowerCase().includes(q) ||
        s.rank.toLowerCase().includes(q)
      );
    });
  }, [displayedSubmissions, evalSearch, evalStatusFilter]);

  const activeExamsList = useMemo(
    () => displayedExams.filter((e) => e.isActive),
    [displayedExams]
  );

  // ============================================================
  // AKTIVER PRÜFUNGSBOGEN (Vollansicht während Prüfung läuft)
  // ============================================================
  if (activeExam) {
    if (activeExam.deliveryMode === 'google_form') {
      const safeGf = getSafeGoogleFormUrls(activeExam.googleFormUrl);
      return (
        <div className="space-y-5">
          {/* Kopfzeile für eingebettetes Google Formular */}
          <div className="sticky top-16 z-20 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 p-4 shadow-xl backdrop-blur">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-medium text-sky-600 dark:text-sky-400">
                  <Globe className="h-3.5 w-3.5 shrink-0" />
                  <span>{activeExam.subtitle || 'Google Forms Prüfung'}</span>
                </div>
                <h2 className="font-['Outfit'] text-lg font-bold text-slate-900 dark:text-white truncate">
                  {activeExam.title}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {safeGf && (
                  <a
                    href={safeGf.viewformUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 dark:border-sky-700/60 bg-sky-50 dark:bg-sky-950/50 px-3.5 py-1.5 text-xs font-semibold text-sky-800 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-900/60 whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    In Google Forms öffnen
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => setActiveExam(null)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 hover:text-slate-950 dark:hover:text-white whitespace-nowrap shrink-0"
                >
                  Zurück zur Übersicht
                </button>
              </div>
            </div>
          </div>

          {activeExam.description && (
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 p-4 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
                <span>Richtzeit: {activeExam.durationMinutes} Minuten</span>
                <span aria-hidden="true">·</span>
                <span>Bestehensgrenze: mind. {activeExam.passPercentage} %</span>
                <span aria-hidden="true">·</span>
                <span>Abgabe erfolgt direkt im Google Formular</span>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{activeExam.description}</p>
            </section>
          )}

          {safeGf ? (
            <div className="overflow-hidden rounded-xl border border-slate-800 bg-white shadow-lg">
              <iframe
                src={safeGf.embedUrl}
                title={activeExam.title}
                referrerPolicy="no-referrer"
                className="h-[78vh] min-h-[680px] w-full border-0"
              />
            </div>
          ) : (
            <div className="rounded-xl border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 p-6 text-sm text-red-800 dark:text-red-200">
              Für diese Prüfung ist kein gültiger Google-Forms-Link hinterlegt.
            </div>
          )}
        </div>
      );
    }

    const totalPointsPossible = activeExam.questions.reduce((acc, q) => acc + q.maxPoints, 0);
    const isActiveApplicantExam = isApplicantExamDef(activeExam);
    const isLowTime = remainingSeconds <= 5 * 60;
    const isWarnTime = remainingSeconds <= 10 * 60 && !isLowTime;
    const hasValidInstructor =
      isActiveApplicantExam || instructorName.replace(/\s+/g, ' ').trim().length >= 2;

    return (
      <div className="space-y-5">
        {/* Fixierte Prüfungs-Statusleiste */}
        <div className="sticky top-16 z-20 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 p-4 shadow-xl backdrop-blur">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="text-xs font-medium text-amber-600 dark:text-amber-400">
                {activeExam.subtitle || 'Theorieprüfung Feuerwehrschule Köln'}
              </div>
              <h2 className="font-['Outfit'] text-lg font-bold text-slate-900 dark:text-white truncate">
                {activeExam.title}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <div
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-sm font-bold tabular-nums ${
                  isLowTime
                    ? 'border-red-600/70 bg-red-50 dark:bg-red-950/70 text-red-800 dark:text-red-200'
                    : isWarnTime
                    ? 'border-amber-600/70 bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100'
                }`}
              >
                <Clock className="h-4 w-4" />
                <span>{formatTimer(remainingSeconds)}</span>
              </div>

              <span className="font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                {answeredCount} / {activeExam.questions.length} beantwortet
              </span>

              <button
                type="button"
                onClick={() => setActiveExam(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 hover:text-slate-950 dark:hover:text-white whitespace-nowrap shrink-0"
              >
                Abbrechen
              </button>

              <button
                type="button"
                disabled={submittingExam || !hasValidInstructor}
                title={
                  hasValidInstructor
                    ? 'Prüfung jetzt abgeben'
                    : 'Bitte zuerst den Ausbilder eintragen (Pflichtfeld)'
                }
                onClick={() => void handleSubmitExam(false)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
              >
                <Send className="h-3.5 w-3.5" />
                {submittingExam ? 'Wird abgegeben…' : 'Prüfung abgeben'}
              </button>
            </div>
          </div>

          {error && (
            <div className="mt-3 rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-xs text-red-800 dark:text-red-200">
              {error}
            </div>
          )}
        </div>

        {/* Prüfungs-Hinweisblock */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 p-5 space-y-2">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
            <span>Prüfungsdauer: {activeExam.durationMinutes} Minuten</span>
            <span aria-hidden="true">·</span>
            <span>Bestehensgrenze: mind. {activeExam.passPercentage} %</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Gesamtpunktzahl: {totalPointsPossible} Punkte
            </span>
          </div>
          {activeExam.description && (
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{activeExam.description}</p>
          )}
        </section>

        {/* Ausbilder / Ansprechpartner (Pflichtfeld bei regulären Prüfungen, optional beim Einstellungstest) */}
        <section
          className={`rounded-xl border p-5 space-y-2.5 transition-colors ${
            isActiveApplicantExam
              ? 'border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/85'
              : hasValidInstructor
              ? 'border-emerald-300 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20'
              : 'border-amber-400 dark:border-amber-600/70 bg-amber-50/50 dark:bg-amber-950/25'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-mono font-semibold text-amber-700 dark:text-amber-400 uppercase tracking-wide">
                {isActiveApplicantExam ? 'Ansprechpartner / Prüfer' : 'Ausbilder'}
              </span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              {isActiveApplicantExam ? (
                <span className="font-medium text-slate-500 dark:text-slate-400">Optional</span>
              ) : (
                <span className="font-semibold text-red-600 dark:text-red-400">Pflichtfeld</span>
              )}
            </div>
            {!isActiveApplicantExam &&
              (hasValidInstructor ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Eingetragen
                </span>
              ) : (
                <span className="text-xs font-medium text-red-600 dark:text-red-400">
                  Vor Abgabe zwingend ausfüllen
                </span>
              ))}
          </div>
          <div>
            <label
              htmlFor="exam-instructor-input"
              className="block text-sm font-semibold text-slate-900 dark:text-white sm:text-base"
            >
              {isActiveApplicantExam
                ? 'Name deines Ansprechpartners / Prüfers (falls bekannt)'
                : 'Name des zuständigen Ausbilders'}
            </label>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              {isActiveApplicantExam
                ? 'Kann leer gelassen werden – deine Abgabe wird automatisch an SG 1–3 BF & Leitung übermittelt und in der Prüfungsablage hinterlegt.'
                : 'Wird zusammen mit deiner Prüfung gespeichert und automatisch in der Prüfungsablage dokumentiert.'}
            </p>
          </div>
          <input
            id="exam-instructor-input"
            ref={instructorInputRef}
            type="text"
            required={!isActiveApplicantExam}
            minLength={isActiveApplicantExam ? undefined : 2}
            maxLength={100}
            list="exam-instructor-users-list"
            value={instructorName}
            onChange={(e) => {
              setInstructorName(e.target.value);
              if (error) setError(null);
            }}
            placeholder={isActiveApplicantExam ? 'Optional – z. B. Name im Ticket' : 'z. B. Werner Prinz'}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/40"
          />
          <datalist id="exam-instructor-users-list">
            {registeredUsers.map((u) => (
              <option key={u.id} value={u.rpName} />
            ))}
          </datalist>
        </section>

        {/* Alle Prüfungsfragen */}
        <div className="space-y-4">
          {activeExam.questions.map((q, idx) => (
            <section
              key={q.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/85 p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                    <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">
                      Frage {idx + 1}
                    </span>
                    {q.required && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-red-600 dark:text-red-400">Pflichtfeld</span>
                      </>
                    )}
                    {q.maxPoints > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {q.maxPoints} {q.maxPoints === 1 ? 'Punkt' : 'Punkte'}
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white sm:text-base">{q.prompt}</h3>
                </div>
              </div>

              {q.type === 'single_choice' && Array.isArray(q.options) ? (
                <div className="space-y-2 pt-1">
                  {q.options.map((opt, optIdx) => {
                    const selected = choiceAnswers[q.id] === optIdx;
                    return (
                      <label
                        key={`${q.id}_opt_${optIdx}`}
                        className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5 text-sm transition-colors ${
                          selected
                            ? 'border-amber-500/70 bg-amber-500/10 text-slate-900 dark:text-white'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 text-slate-700 dark:text-slate-300 hover:border-slate-300 hover:dark:border-slate-700 hover:text-slate-950 dark:hover:text-white'
                        }`}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          checked={selected}
                          onChange={() =>
                            setChoiceAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                          }
                          className="h-4 w-4 accent-amber-500"
                        />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
              ) : q.type === 'multiple_choice' && Array.isArray(q.options) ? (
                <div className="space-y-2 pt-1">
                  <div className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                    Mehrfachauswahl · mehrere Antworten möglich
                  </div>
                  {q.options.map((opt, optIdx) => {
                    const currentArr = multiChoiceAnswers[q.id] || [];
                    const selected = currentArr.includes(optIdx);
                    return (
                      <label
                        key={`${q.id}_mopt_${optIdx}`}
                        className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5 text-sm transition-colors ${
                          selected
                            ? 'border-amber-500/70 bg-amber-500/10 text-slate-900 dark:text-white'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 text-slate-700 dark:text-slate-300 hover:border-slate-300 hover:dark:border-slate-700 hover:text-slate-950 dark:hover:text-white'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() =>
                            setMultiChoiceAnswers((prev) => {
                              const prevArr = prev[q.id] || [];
                              const nextArr = prevArr.includes(optIdx)
                                ? prevArr.filter((v) => v !== optIdx)
                                : [...prevArr, optIdx].sort((a, b) => a - b);
                              return { ...prev, [q.id]: nextArr };
                            })
                          }
                          className="h-4 w-4 accent-amber-500"
                        />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
              ) : q.type === 'long_text' ? (
                <textarea
                  rows={4}
                  value={textAnswers[q.id] || ''}
                  onChange={(e) =>
                    setTextAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                  }
                  placeholder="Deine ausführliche Antwort…"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/40"
                />
              ) : (
                <input
                  type="text"
                  value={textAnswers[q.id] || ''}
                  onChange={(e) =>
                    setTextAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                  }
                  placeholder={
                    q.isIdentifierField
                      ? q.prompt.toLowerCase().includes('ticket')
                        ? 'z. B. #1234'
                        : isActiveApplicantExam
                        ? 'Vor- und Nachname'
                        : 'z. B. 1042 · Max Mustermann'
                      : 'Deine Antwort…'
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/40"
                />
              )}
            </section>
          ))}
        </div>

        {/* Untere Abgabe-Leiste */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs text-slate-600 dark:text-slate-400">
            {isActiveApplicantExam ? (
              <>
                Nach der Abgabe wird dein Einstellungstest automatisch an{' '}
                <span className="font-semibold text-slate-900 dark:text-slate-200">
                  SG 1–3 BF &amp; Leitung
                </span>{' '}
                übermittelt und in der Prüfungsablage hinterlegt.
              </>
            ) : hasValidInstructor ? (
              <>
                Nach der Abgabe wird deine Prüfung (Ausbilder:{' '}
                <span className="font-semibold text-slate-900 dark:text-slate-200">
                  {instructorName.trim()}
                </span>
                ) automatisch an die Prüfer (Admins &amp; Sachgebiet 1) übermittelt.
              </>
            ) : (
              <span className="font-medium text-red-600 dark:text-red-400">
                Bitte trage oben zuerst den zuständigen Ausbilder ein (Pflichtfeld), bevor die Prüfung abgegeben werden kann.
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={submittingExam || !hasValidInstructor}
            title={
              hasValidInstructor
                ? 'Prüfung jetzt verbindlich abgeben'
                : 'Bitte zuerst den Ausbilder eintragen (Pflichtfeld)'
            }
            onClick={() => void handleSubmitExam(false)}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            <Send className="h-4 w-4" />
            {submittingExam ? 'Wird eingereicht…' : 'Prüfung jetzt verbindlich abgeben'}
          </button>
        </div>
      </div>
    );
  }

  // ============================================================
  // HAUPTANSICHT PRÜFUNGEN (Übersicht, Eigene Abgaben, Auswertung SG1/Admin)
  // ============================================================
  return (
    <div className="space-y-6">
      {/* Kopfzeile + Reiter */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <GraduationCap className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <h2 className="font-['Outfit'] text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                {isApplicantScope
                  ? 'Einstellungstests · Berufsfeuerwehr & Rettungsdienst'
                  : rpUser.isTemporary
                  ? rpUser.applicantTrack === 'rettungsdienst' ||
                    (!rpUser.applicantTrack && isRdOrg(rpUser.org))
                    ? 'Einstellungstest · Rettungsdienst'
                    : 'Einstellungstest · Berufsfeuerwehr Köln'
                  : 'Prüfungen · Feuerwehrschule Köln'}
              </h2>
            </div>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {isApplicantScope
                ? 'Einstellungstests (Mitarbeiter BF, Mitarbeiter BF-Rettungsdienst & Mitarbeiter UKK) bearbeiten, kontrollieren & bewerten · Ergebnisse werden automatisch in der Prüfungsablage gesichert'
                : rpUser.isTemporary
                ? rpUser.applicantTrack === 'rettungsdienst' ||
                  (!rpUser.applicantTrack && isRdOrg(rpUser.org))
                  ? 'Online-Einstellungstest für Mitarbeiter BF-Rettungsdienst & UKK · Auswertung durch SG 1–3 BF & Leitung'
                  : 'Online-Einstellungstest für Mitarbeiter BF (Dual: Feuerwehr & RD) · Auswertung durch SG 1–3 BF & Leitung'
                : 'Theorieprüfungen online ablegen · Zentrale Auswertung durch Administratoren und Sachgebiet 1'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadAllData(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Aktualisieren
            </button>

            {canEvaluate && !isApplicantScope && (
              <>
                <button
                  type="button"
                  onClick={() => openCreateExamModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 dark:border-sky-700/60 bg-sky-50 dark:bg-sky-950/60 px-3.5 py-2 text-xs font-semibold text-sky-800 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-900/70 whitespace-nowrap shrink-0"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  Aus Google Forms einfügen
                </button>
                <button
                  type="button"
                  onClick={() => openCreateExamModal(false)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Neue Prüfung anlegen
                </button>
              </>
            )}
          </div>
        </div>

        {isApplicantScope && canEvaluate && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 px-3.5 py-2.5">
              <div className="text-[11px] text-slate-600 dark:text-slate-400">Aktuell abgegeben</div>
              <div className="mt-0.5 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                {totalSubmittedCount}
              </div>
            </div>
            <div
              className={`rounded-lg border px-3.5 py-2.5 ${
                pendingEvalCount > 0
                  ? 'border-amber-400/70 bg-amber-50/70 dark:bg-amber-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70'
              }`}
            >
              <div className="text-[11px] text-slate-600 dark:text-slate-400">Offen zur Bewertung</div>
              <div
                className={`mt-0.5 font-mono text-xl font-bold tabular-nums ${
                  pendingEvalCount > 0
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {pendingEvalCount}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 px-3.5 py-2.5">
              <div className="text-[11px] text-slate-600 dark:text-slate-400">Bestanden</div>
              <div className="mt-0.5 font-mono text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {passedSubmittedCount}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 px-3.5 py-2.5">
              <div className="text-[11px] text-slate-600 dark:text-slate-400">Nicht bestanden</div>
              <div className="mt-0.5 font-mono text-xl font-bold tabular-nums text-red-600 dark:text-red-400">
                {failedSubmittedCount}
              </div>
            </div>
          </div>
        )}

        {/* Sub-Navigation */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200 dark:border-slate-800 pt-4">
          {!isApplicantScope && (
            <>
              <button
                type="button"
                onClick={() => setSubTab('take')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  subTab === 'take'
                    ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/40'
                    : 'text-slate-700 dark:text-slate-300 border border-transparent hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <Play className="h-3.5 w-3.5" />
                {rpUser.isTemporary
                  ? `Einstellungstest (${activeExamsList.length})`
                  : `Prüfungen ablegen (${activeExamsList.length})`}
              </button>

              <button
                type="button"
                onClick={() => setSubTab('my_results')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  subTab === 'my_results'
                    ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/40'
                    : 'text-slate-700 dark:text-slate-300 border border-transparent hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <FileCheck2 className="h-3.5 w-3.5" />
                Meine Abgaben ({mySubmissions.length})
              </button>
            </>
          )}

          {canEvaluate && (
            <>
              <button
                type="button"
                onClick={() => setSubTab('evaluate')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  subTab === 'evaluate'
                    ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 border border-emerald-500/40'
                    : 'text-slate-700 dark:text-slate-300 border border-transparent hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                {isApplicantScope
                  ? `Einstellungstest bewerten (${pendingEvalCount} offen · ${totalSubmittedCount} abgegeben)`
                  : `Auswertung SG 1 BF / Admin (${pendingEvalCount} offen)`}
              </button>

              <button
                type="button"
                onClick={() => setSubTab('manage')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  subTab === 'manage'
                    ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 border border-emerald-500/40'
                    : 'text-slate-700 dark:text-slate-300 border border-transparent hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {isApplicantScope
                  ? 'Einstellungstest bearbeiten'
                  : `Prüfungen verwalten (${displayedExams.length})`}
              </button>
            </>
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-lg border border-emerald-300 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
            {notice}
          </div>
        )}
        {justSubmittedExamTitle && (
          <div className="flex items-start gap-2.5 rounded-lg border border-emerald-300 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-100">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div>
              <div className="font-semibold">
                Prüfung „{justSubmittedExamTitle}“ erfolgreich eingereicht!
              </div>
              <p className="mt-0.5 text-emerald-800 dark:text-emerald-200/80">
                {rpUser.isTemporary
                  ? 'Deine Antworten liegen nun SG 1–3 BF & der Leitung zur Bewertung vor. Sobald die Auswertung abgeschlossen ist, erscheint dein Ergebnis unten in der Übersicht.'
                  : 'Deine Antworten liegen nun den Prüfern (Admins & Sachgebiet 1) vor. Sobald die Korrektur abgeschlossen ist, erscheint dein Ergebnis unten in der Übersicht.'}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* TAB 1: Prüfungen ablegen */}
      {subTab === 'take' && !isApplicantScope && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {loading ? (
            <div className="col-span-full py-10 text-center text-sm text-slate-600 dark:text-slate-400">
              Prüfungen werden geladen…
            </div>
          ) : activeExamsList.length === 0 ? (
            <div className="col-span-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 p-10 text-center">
              <GraduationCap className="mx-auto mb-3 h-9 w-9 text-slate-600" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {rpUser.isTemporary
                  ? 'Der Einstellungstest ist aktuell nicht freigeschaltet'
                  : 'Aktuell sind keine Prüfungen freigeschaltet'}
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                {rpUser.isTemporary
                  ? 'Bitte wende dich an die Sachgebiete 1–3 BF oder die Leitung.'
                  : 'Das Sachgebiet 1 schaltet die nächsten Prüfungstermine hier frei.'}
              </p>
            </div>
          ) : (
            activeExamsList.map((exam) => {
              const isEmbeddedGoogleForm = exam.deliveryMode === 'google_form';
              const totalPts = exam.questions.reduce((acc, q) => acc + q.maxPoints, 0);
              return (
                <article
                  key={exam.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 p-5 space-y-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-medium ${
                          isEmbeddedGoogleForm ? 'text-sky-600 dark:text-sky-400' : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {exam.subtitle ||
                          (isEmbeddedGoogleForm ? 'Google Forms Prüfung' : 'Theorieprüfung BF Köln')}
                      </span>
                      {exam.googleFormUrl && !isApplicantExamDef(exam) && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 dark:text-sky-400">
                          <Globe className="h-3 w-3" />
                          Google Forms
                        </span>
                      )}
                    </div>
                    <h3 className="font-['Outfit'] text-lg font-bold text-slate-900 dark:text-white">
                      {exam.title}
                    </h3>
                    {exam.description && (
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        {exam.description}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                      {isEmbeddedGoogleForm ? (
                        <>
                          <span>Google Formular · Eingebettet</span>
                          <span aria-hidden="true">·</span>
                          <span>{exam.durationMinutes} Minuten</span>
                          <span aria-hidden="true">·</span>
                          <span>ab {exam.passPercentage}% bestanden</span>
                        </>
                      ) : (
                        <>
                          <span>{exam.questions.length} Fragen</span>
                          <span aria-hidden="true">·</span>
                          <span>{exam.durationMinutes} Minuten</span>
                          <span aria-hidden="true">·</span>
                          <span>ab {exam.passPercentage}% bestanden</span>
                          {totalPts > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{totalPts} Punkte</span>
                            </>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 pt-4">
                    <span className="text-[11px] text-slate-500">
                      Erstellt von {exam.createdByName}
                    </span>
                    <button
                      type="button"
                      onClick={() => startExam(exam)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        isEmbeddedGoogleForm
                          ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                          : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                      }`}
                    >
                      {isEmbeddedGoogleForm ? (
                        <>
                          <Globe className="h-3.5 w-3.5" />
                          Formular öffnen
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" />
                          Prüfung starten
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: Meine Abgaben */}
      {subTab === 'my_results' && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/85 p-5 space-y-4">
          <h3 className="font-['Outfit'] text-base font-semibold text-slate-900 dark:text-white">
            Deine eingereichten Prüfungen
          </h3>
          {mySubmissions.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-600 dark:text-slate-400">
              Du hast noch keine Prüfung eingereicht.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {mySubmissions.map((sub) => {
                const isGraded = sub.status !== 'submitted';
                return (
                  <div
                    key={sub.id}
                    className="flex flex-col gap-3 py-4 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">{sub.examTitle}</div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                        <span>
                          Eingereicht am{' '}
                          {new Date(sub.submittedAt).toLocaleString('de-DE', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          Dauer: {formatDurationLabel(sub.elapsedSeconds)}
                        </span>
                        {sub.instructorName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              Ausbilder:{' '}
                              <strong className="font-medium text-slate-800 dark:text-slate-200">
                                {sub.instructorName}
                              </strong>
                            </span>
                          </>
                        )}
                      </div>
                      {isGraded && sub.graderComment && (
                        <p className="mt-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 px-3 py-2 text-xs text-slate-700 dark:text-slate-300">
                          Prüfer-Rückmeldung ({sub.gradedByName || (isApplicantExamId(sub.examId) ? 'SG 1–3 BF' : 'SG 1 BF')}): {sub.graderComment}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      {isGraded && (
                        <div className="text-right font-mono tabular-nums">
                          <div className="text-sm font-bold text-slate-900 dark:text-white">
                            {sub.totalPoints} / {sub.maxPoints} Pkt.
                          </div>
                          <div className="text-xs text-slate-600 dark:text-slate-400">{sub.percentage} %</div>
                        </div>
                      )}
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                          sub.status === 'passed'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : sub.status === 'failed'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {sub.status === 'passed' ? (
                          <CheckCircle2 className="h-4 w-4" />
                        ) : sub.status === 'failed' ? (
                          <XCircle className="h-4 w-4" />
                        ) : (
                          <AlertCircle className="h-4 w-4" />
                        )}
                        {getStatusLabel(sub.status)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Auswertung & Korrektur */}
      {subTab === 'evaluate' && canEvaluate && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/85 p-5 space-y-5">
          <div className="flex flex-col gap-3 border-b border-slate-200 dark:border-slate-800 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-['Outfit'] text-base font-semibold text-slate-900 dark:text-white">
                {isApplicantScope
                  ? `Einstellungstest bewerten (${totalSubmittedCount} abgegeben · ${pendingEvalCount} offen)`
                  : 'Prüfungsauswertung (Admins & Sachgebiet 1)'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                {isApplicantScope
                  ? 'Antworten kontrollieren, Punkte prüfen & bewerten (SG 1–3 BF & Leitung) · Abgeschlossene Bewertungen erscheinen automatisch in der Prüfungsablage'
                  : 'Multiple-Choice-Fragen sind automatisch vorgepunktet · Freitextfragen manuell bewerten und abschließen'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={evalSearch}
                  onChange={(e) => setEvalSearch(e.target.value)}
                  placeholder="Teilnehmer oder Prüfung…"
                  className="w-52 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-1.5 pl-8 pr-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-0.5">
                {(['all', 'submitted', 'passed', 'failed'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setEvalStatusFilter(st)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      evalStatusFilter === st
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    {st === 'all'
                      ? 'Alle'
                      : st === 'submitted'
                      ? 'Offen'
                      : st === 'passed'
                      ? 'Bestanden'
                      : 'Nicht best.'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredAllSubmissions.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-600 dark:text-slate-400">
              Keine Prüfungsabgaben für den aktuellen Filter vorhanden.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                  <tr>
                    <th className="py-2.5 pr-4 font-medium">Teilnehmer</th>
                    <th className="py-2.5 pr-4 font-medium">Prüfung</th>
                    <th className="py-2.5 pr-4 font-medium">Ausbilder</th>
                    <th className="py-2.5 pr-4 font-medium">Abgabe</th>
                    <th className="py-2.5 pr-4 font-medium text-right">Punkte / %</th>
                    <th className="py-2.5 pr-4 font-medium">Status</th>
                    <th className="py-2.5 text-right font-medium">Aktionen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {filteredAllSubmissions.map((sub) => {
                    const isConfirmDel = confirmDeleteSubId === sub.id;
                    return (
                      <tr key={sub.id} className="hover:bg-slate-200/30 dark:hover:bg-slate-800/30">
                        <td className="py-3 pr-4">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {sub.candidateIdentifier || sub.rpName}
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-400">
                            Konto: {sub.rpName}
                            {sub.rank ? ` · ${sub.rank}` : ''}
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-slate-800 dark:text-slate-200">{sub.examTitle}</td>
                        <td className="py-3 pr-4 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {sub.instructorName || '—'}
                        </td>
                        <td className="py-3 pr-4 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          <div>
                            {new Date(sub.submittedAt).toLocaleString('de-DE', {
                              day: '2-digit',
                              month: '2-digit',
                              year: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {formatDurationLabel(sub.elapsedSeconds)}
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-right font-mono tabular-nums">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {sub.totalPoints} / {sub.maxPoints}
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-400">{sub.percentage} %</div>
                        </td>
                        <td className="py-3 pr-4">
                          <span
                            className={`font-semibold ${
                              sub.status === 'passed'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : sub.status === 'failed'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {getStatusLabel(sub.status)}
                          </span>
                          {sub.gradedByName && (
                            <div className="text-[11px] text-slate-500">
                              Prüfer: {sub.gradedByName}
                            </div>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {(() => {
                              const isFinalized = sub.status === 'passed' || sub.status === 'failed';
                              const matchedExam = exams.find((e) => e.id === sub.examId);
                              return (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openGradingDrawer(sub)}
                                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                                      isFinalized
                                        ? 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                                        : 'border-emerald-300 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                                    }`}
                                  >
                                    {isFinalized ? (
                                      <>
                                        <Eye className="h-3.5 w-3.5" />
                                        Ansehen
                                      </>
                                    ) : (
                                      <>
                                        <ClipboardCheck className="h-3.5 w-3.5" />
                                        Auswerten
                                      </>
                                    )}
                                  </button>

                                  {isFinalized && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        downloadExamProtocolPdf(
                                          buildArchiveEntryForPdf(sub, matchedExam)
                                        )
                                      }
                                      title="Vollständiges Prüfungsprotokoll als PDF herunterladen"
                                      className="inline-flex items-center gap-1 rounded-lg border border-red-300 dark:border-red-700/60 bg-red-50 dark:bg-red-950/40 px-2.5 py-1.5 text-xs font-semibold text-red-800 dark:text-red-200 hover:bg-red-100 dark:hover:bg-red-900/60 whitespace-nowrap shrink-0"
                                    >
                                      <FileDown className="h-3.5 w-3.5" />
                                      PDF
                                    </button>
                                  )}

                                  {(!isFinalized || canEditArchiveCorrection) &&
                                    (isConfirmDel ? (
                                      <div className="flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => void handleDeleteSubmission(sub.id)}
                                          className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
                                        >
                                          Löschen
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteSubId(null)}
                                          className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-300"
                                        >
                                          Nein
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteSubId(sub.id)}
                                        aria-label="Prüfungsabgabe löschen"
                                        className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-1.5 text-slate-600 dark:text-slate-400 hover:border-red-800/60 hover:bg-red-100 dark:hover:bg-red-950/40 hover:text-red-300"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    ))}
                                </>
                              );
                            })()}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 4: Prüfungen verwalten */}
      {subTab === 'manage' && canEvaluate && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/85 p-5 space-y-4">
          <div className="flex flex-col gap-3 border-b border-slate-200 dark:border-slate-800 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-['Outfit'] text-base font-semibold text-slate-900 dark:text-white">
                {isApplicantScope ? 'Einstellungstest bearbeiten' : 'Prüfungsbögen verwalten'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                {isApplicantScope
                  ? 'Fragen, Antwortmöglichkeiten, richtige Lösungen, Punkte, Zeitlimit und Bestehensgrenze des Einstellungstests für Bewerber anpassen'
                  : 'Prüfungen freischalten, sperren, aus Google Forms einfügen oder neu erstellen'}
              </p>
            </div>
            {!isApplicantScope && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openCreateExamModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 dark:border-sky-700/60 bg-sky-50 dark:bg-sky-950/60 px-3.5 py-2 text-xs font-semibold text-sky-800 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-900/70 whitespace-nowrap shrink-0"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  Aus Google Forms einfügen
                </button>
                <button
                  type="button"
                  onClick={() => openCreateExamModal(false)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Neue Prüfung
                </button>
              </div>
            )}
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {displayedExams.map((exam) => {
              const isEmbeddedGf = exam.deliveryMode === 'google_form';
              const safeGf = getSafeGoogleFormUrls(exam.googleFormUrl);
              const isConfirmDel = confirmDeleteExamId === exam.id;
              const isProtectedApplicantExam = isApplicantExamDef(exam);
              return (
                <div
                  key={exam.id}
                  className="flex flex-col gap-3 py-4 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">{exam.title}</span>
                      {isProtectedApplicantExam && (
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                            getApplicantExamTrack(exam) === 'rettungsdienst'
                              ? 'border-rose-400/50 bg-rose-500/15 text-rose-800 dark:text-rose-200'
                              : 'border-sky-400/50 bg-sky-500/15 text-sky-800 dark:text-sky-200'
                          }`}
                        >
                          {getApplicantExamTrack(exam) === 'rettungsdienst'
                            ? 'RETTUNGSDIENST MITARBEITER · TEMPORÄR'
                            : 'DUALER MITARBEITER · TEMPORÄR'}
                        </span>
                      )}
                      {exam.subtitle && (
                        <span className="text-xs text-slate-600 dark:text-slate-400">· {exam.subtitle}</span>
                      )}
                      {safeGf && !isProtectedApplicantExam && (
                        <a
                          href={safeGf.viewformUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:text-sky-300"
                        >
                          <ExternalLink className="h-3 w-3" />
                          Google Forms
                        </a>
                      )}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                      {isEmbeddedGf
                        ? 'Google Formular (eingebettet)'
                        : `${exam.questions.length} Fragen · ${exam.questions.reduce((acc, q) => acc + q.maxPoints, 0)} Punkte`}{' '}
                      · {exam.durationMinutes} Min. · ab {exam.passPercentage}% bestanden · Status:{' '}
                      <span className={exam.isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}>
                        {exam.isActive ? 'Freigeschaltet' : 'Gesperrt'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditExamModal(exam)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                        isApplicantScope
                          ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                          : 'border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      <Pencil className={`h-3.5 w-3.5 ${isApplicantScope ? 'text-slate-950' : 'text-amber-500'}`} />
                      {isApplicantScope ? 'Fragen & Punkte bearbeiten' : 'Bearbeiten'}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleToggleExamActive(exam)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        exam.isActive
                          ? 'border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                          : 'border-emerald-300 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                      }`}
                    >
                      {exam.isActive ? 'Prüfung sperren' : 'Prüfung freischalten'}
                    </button>

                    {!isProtectedApplicantExam &&
                      !isApplicantScope &&
                      (isConfirmDel ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleDeleteExam(exam.id)}
                            className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
                          >
                            Löschen
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteExamId(null)}
                            className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white"
                          >
                            Nein
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteExamId(exam.id)}
                          aria-label={`Prüfung ${exam.title} löschen`}
                          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-1.5 text-slate-600 dark:text-slate-400 hover:border-red-800/60 hover:bg-red-100 dark:hover:bg-red-950/40 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* MODAL: Korrektur- & Auswertungsbogen (Admin & SG 1) */}
      {gradingSubmission && canEvaluate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto">
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden my-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-6 py-4">
              <div className="min-w-0">
                <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  Prüfungsauswertung · {gradingSubmission.examTitle}
                </div>
                <h3 className="font-['Outfit'] text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                  {gradingSubmission.candidateIdentifier || gradingSubmission.rpName}
                </h3>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <span>Konto: {gradingSubmission.rpName}</span>
                  {gradingSubmission.rank && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{gradingSubmission.rank}</span>
                    </>
                  )}
                  {gradingSubmission.instructorName && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        Ausbilder:{' '}
                        <strong className="font-semibold text-slate-900 dark:text-slate-200">
                          {gradingSubmission.instructorName}
                        </strong>
                      </span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Bearbeitungszeit: {formatDurationLabel(gradingSubmission.elapsedSeconds)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right font-mono tabular-nums">
                  <div className="text-base font-bold text-slate-900 dark:text-white">
                    {liveGradingTotals.total} / {liveGradingTotals.max} Pkt.
                  </div>
                  <div
                    className={`text-xs font-semibold ${
                      liveGradingTotals.pct >= gradingSubmission.passPercentage
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {liveGradingTotals.pct} % (Grenze: {gradingSubmission.passPercentage} %)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setGradingSubmission(null)}
                  className="rounded-lg p-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {(gradingSubmission.status === 'passed' || gradingSubmission.status === 'failed') && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/35 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
                  <div className="flex items-start gap-2">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>
                      <strong>Korrektur abgeschlossen ({getStatusLabel(gradingSubmission.status)}).</strong>{' '}
                      {canEditArchiveCorrection
                        ? 'Nachträgliche Änderungen an der Korrektur können ausschließlich in der Prüfungsablage bearbeitet werden.'
                        : 'Änderungen an abgeschlossenen Korrekturen sind ausschließlich für Inhaber & Superadmin in der Prüfungsablage möglich.'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      downloadExamProtocolPdf(
                        buildArchiveEntryForPdf(gradingSubmission, gradingExamDef)
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 whitespace-nowrap shrink-0"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    Als PDF herunterladen
                  </button>
                </div>
              )}

              {error && (
                <div className="rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200">
                  {error}
                </div>
              )}

              {gradingSubmission.answers.map((ans, idx) => {
                const q = gradingExamDef?.questions.find((item) => item.id === ans.questionId);
                const maxPts = q?.maxPoints ?? 0;
                const isSingleChoice = q?.type === 'single_choice';
                const isMultiChoice = q?.type === 'multiple_choice';
                const isWritten = !q || q.type === 'short_text' || q.type === 'long_text';
                const rawPts = (gradePointsMap[ans.questionId] || '').trim();
                const needsWrittenReview = isWritten && maxPts > 0 && rawPts === '';

                const chosenLabel =
                  isSingleChoice &&
                  typeof ans.selectedOptionIndex === 'number' &&
                  q?.options?.[ans.selectedOptionIndex]
                    ? q.options[ans.selectedOptionIndex]
                    : null;
                const correctLabel =
                  isSingleChoice &&
                  typeof q?.correctOptionIndex === 'number' &&
                  q?.options?.[q.correctOptionIndex]
                    ? q.options[q.correctOptionIndex]
                    : null;
                const isChoiceCorrect =
                  isSingleChoice &&
                  typeof q?.correctOptionIndex === 'number' &&
                  ans.selectedOptionIndex === q.correctOptionIndex;

                const chosenMultiIndices = isMultiChoice ? ans.selectedOptionIndices || [] : [];
                const correctMultiIndices = isMultiChoice ? q?.correctOptionIndices || [] : [];
                const correctMultiLabels = correctMultiIndices
                  .map((i) => q?.options?.[i])
                  .filter((v): v is string => Boolean(v));

                return (
                  <div
                    key={ans.questionId}
                    className={`rounded-xl border p-4 space-y-3 transition-colors ${
                      needsWrittenReview
                        ? 'border-amber-400 dark:border-amber-600/70 bg-amber-50/40 dark:bg-amber-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400">
                            Frage {idx + 1}
                          </span>
                          {isWritten && maxPts > 0 && (
                            <span
                              className={`text-[11px] font-semibold ${
                                needsWrittenReview
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              · {needsWrittenReview ? 'Schriftliche Antwort · Kontrolle erforderlich' : 'Schriftliche Antwort · kontrolliert'}
                            </span>
                          )}
                          {isMultiChoice && (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              · Mehrfachauswahl
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                          {q?.prompt || ans.questionId}
                        </h4>
                      </div>
                      {maxPts > 0 && (
                        <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                          max. {maxPts} Pkt.
                        </span>
                      )}
                    </div>

                    {/* Antwort des Teilnehmers */}
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100">
                      <div className="mb-1 text-[11px] text-slate-600 dark:text-slate-400">Antwort des Prüflings:</div>
                      {isSingleChoice ? (
                        <div className="flex items-center gap-2">
                          {typeof q?.correctOptionIndex === 'number' &&
                            (isChoiceCorrect ? (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <XCircle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                            ))}
                          <span>{chosenLabel ?? 'Keine Antwort gewählt'}</span>
                        </div>
                      ) : isMultiChoice ? (
                        chosenMultiIndices.length > 0 ? (
                          <ul className="space-y-1">
                            {chosenMultiIndices.map((optIdx) => {
                              const label = q?.options?.[optIdx] || `Option ${optIdx + 1}`;
                              const isRight = correctMultiIndices.includes(optIdx);
                              return (
                                <li key={optIdx} className="flex items-center gap-2 text-sm">
                                  {correctMultiIndices.length > 0 &&
                                    (isRight ? (
                                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                    ) : (
                                      <XCircle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                                    ))}
                                  <span>{label}</span>
                                </li>
                              );
                            })}
                          </ul>
                        ) : (
                          <span className="text-slate-500">Keine Antwort gewählt</span>
                        )
                      ) : (
                        <p className="whitespace-pre-wrap">
                          {ans.textAnswer?.trim() || 'Keine Antwort eingetragen'}
                        </p>
                      )}
                    </div>

                    {/* Musterlösung / Hinweis für SG 1 & Admin */}
                    {(correctLabel || correctMultiLabels.length > 0 || q?.sampleAnswer) && (
                      <div className="rounded-lg border border-emerald-300 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/25 px-3.5 py-2 text-xs text-emerald-800 dark:text-emerald-200 space-y-0.5">
                        {correctMultiLabels.length > 0 && (
                          <div>
                            <span className="font-semibold">Richtige Antworten: </span>
                            {correctMultiLabels.join(' · ')}
                          </div>
                        )}
                        {correctLabel && (
                          <div>
                            <span className="font-semibold">Richtige Antwort: </span>
                            {correctLabel}
                          </div>
                        )}
                        {q?.sampleAnswer && (
                          <div>
                            <span className="font-semibold">Musterlösung / Hinweis: </span>
                            {q.sampleAnswer}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Punktevergabe & Notiz */}
                    {maxPts > 0 && (() => {
                      const isLocked =
                        gradingSubmission.status === 'passed' ||
                        gradingSubmission.status === 'failed';
                      return (
                        <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:items-center">
                          <div className="flex items-center gap-2 shrink-0">
                            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">Punkte:</label>
                            <input
                              type="number"
                              min={0}
                              max={maxPts}
                              step={0.5}
                              disabled={isLocked}
                              value={gradePointsMap[ans.questionId] ?? ''}
                              onChange={(e) =>
                                setGradePointsMap((prev) => ({
                                  ...prev,
                                  [ans.questionId]: e.target.value,
                                }))
                              }
                              className={`w-20 rounded-lg border px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 dark:text-white focus:border-emerald-500 focus:outline-none disabled:opacity-65 disabled:cursor-not-allowed ${
                                needsWrittenReview && !isLocked
                                  ? 'border-amber-400 dark:border-amber-600 bg-white dark:bg-slate-900'
                                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
                              }`}
                            />
                            {!isLocked && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setGradePointsMap((prev) => ({
                                      ...prev,
                                      [ans.questionId]: String(maxPts),
                                    }))
                                  }
                                  className="rounded border border-emerald-300 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60"
                                >
                                  Voll ({maxPts})
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setGradePointsMap((prev) => ({
                                      ...prev,
                                      [ans.questionId]: '0',
                                    }))
                                  }
                                  className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
                                >
                                  0
                                </button>
                              </>
                            )}
                          </div>

                          <input
                            type="text"
                            disabled={isLocked}
                            value={gradeNotesMap[ans.questionId] || ''}
                            onChange={(e) =>
                              setGradeNotesMap((prev) => ({
                                ...prev,
                                [ans.questionId]: e.target.value,
                              }))
                            }
                            placeholder={isLocked ? 'Kein Prüfer-Hinweis' : 'Optionaler Prüfer-Hinweis zu dieser Frage…'}
                            className="flex-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none disabled:opacity-65 disabled:cursor-not-allowed"
                          />
                        </div>
                      );
                    })()}
                  </div>
                );
              })}

              {/* Gesamtkommentar */}
              <div className="space-y-1.5 pt-2">
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Gesamtkommentar / Rückmeldung an den Prüfling
                </label>
                <textarea
                  rows={3}
                  disabled={
                    gradingSubmission.status === 'passed' ||
                    gradingSubmission.status === 'failed'
                  }
                  value={gradeOverallComment}
                  onChange={(e) => setGradeOverallComment(e.target.value)}
                  placeholder="z. B. Sehr gute taktische Begründung beim MELDEN-Schema. Herzlichen Glückwunsch!"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none disabled:opacity-65 disabled:cursor-not-allowed"
                />
              </div>
            </div>

            <div className="flex flex-col gap-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              {gradingSubmission.status === 'passed' || gradingSubmission.status === 'failed' ? (
                <>
                  <div className="space-y-0.5 text-xs">
                    <div
                      className={`font-semibold ${
                        gradingSubmission.status === 'passed'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      Korrektur abgeschlossen: {getStatusLabel(gradingSubmission.status)} ({gradingSubmission.percentage} %)
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Bearbeitung der Korrektur nur für Inhaber & Superadmin in der Prüfungsablage.
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        downloadExamProtocolPdf(
                          buildArchiveEntryForPdf(gradingSubmission, gradingExamDef)
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      Prüfung als PDF herunterladen
                    </button>
                    <button
                      type="button"
                      onClick={() => setGradingSubmission(null)}
                      className="rounded-lg bg-slate-200 dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-300 dark:hover:bg-slate-700"
                    >
                      Schließen
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="space-y-0.5 text-xs">
                    {liveGradingTotals.writtenUngradedCount > 0 ? (
                      <div className="font-semibold text-amber-700 dark:text-amber-400">
                        Bitte zuerst alle {liveGradingTotals.writtenUngradedCount} schriftliche(n) Frage(n) kontrollieren & Punkte vergeben
                      </div>
                    ) : (
                      <div
                        className={`font-semibold ${
                          liveGradingTotals.pct >= gradingSubmission.passPercentage
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {liveGradingTotals.pct >= gradingSubmission.passPercentage
                          ? `Ab ${gradingSubmission.passPercentage} % bestanden (${liveGradingTotals.pct} % erreicht)`
                          : `Unter ${gradingSubmission.passPercentage} % – nicht bestanden (${liveGradingTotals.pct} % erreicht)`}
                      </div>
                    )}
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Nach Abschluss wandert die Prüfung mit allen Ergebnissen in die geschützte Prüfungsablage und kann als PDF geladen werden.
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={savingGrade}
                      onClick={() => void handleSaveGrade('draft')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Zwischenspeichern
                    </button>
                    <button
                      type="button"
                      disabled={savingGrade || liveGradingTotals.writtenUngradedCount > 0}
                      title={
                        liveGradingTotals.writtenUngradedCount > 0
                          ? 'Bitte zuerst alle schriftlichen Fragen kontrollieren'
                          : 'Prüfung als Nicht bestanden abschließen'
                      }
                      onClick={() => void handleSaveGrade('failed')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                        liveGradingTotals.pct < gradingSubmission.passPercentage
                          ? 'bg-red-600 text-white hover:bg-red-500'
                          : 'border border-red-300 dark:border-red-700/60 bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-200 hover:bg-red-100 dark:hover:bg-red-900/70'
                      }`}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Nicht bestanden
                    </button>
                    <button
                      type="button"
                      disabled={savingGrade || liveGradingTotals.writtenUngradedCount > 0}
                      title={
                        liveGradingTotals.writtenUngradedCount > 0
                          ? 'Bitte zuerst alle schriftlichen Fragen kontrollieren'
                          : 'Prüfung als Bestanden abschließen'
                      }
                      onClick={() => void handleSaveGrade('passed')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                        liveGradingTotals.pct >= gradingSubmission.passPercentage
                          ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                          : 'border border-emerald-300 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/70'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Bestanden
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Prüfung anlegen oder bearbeiten (Admin & SG 1) */}
      {showCreateExamModal && canEvaluate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto">
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden my-auto">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4">
              <div>
                <h3 className="font-['Outfit'] text-lg font-bold text-slate-900 dark:text-white">
                  {isApplicantExamId(editingExamId) || isApplicantScope
                    ? 'Einstellungstest · Prüfungsmodul bearbeiten'
                    : editingExamId
                    ? 'Prüfung, Antworten & Punkte bearbeiten'
                    : 'Prüfung erstellen oder aus Google Forms einfügen'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {isApplicantExamId(editingExamId) || isApplicantScope
                    ? 'Fragen, Einzel- oder Mehrfachantworten, Punktzahlen, Zeitlimit und Bestehensgrenze direkt im Prüfungsmodul anpassen (SG 1–3 BF & Superadmin/Leitung)'
                    : editingExamId
                    ? 'Fragen, Einzel- oder Mehrfachantworten, eigene Punktzahlen und Bestehensgrenze flexibel anpassen'
                    : 'Fragen mit eigenen Punkten, Mehrfachantworten oder Freitext anlegen – oder aus Google Forms importieren'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowCreateExamModal(false);
                  setEditingExamId(null);
                }}
                className="rounded-lg p-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleCreateNewExam(e)}
              className="flex-1 overflow-y-auto px-6 py-5 space-y-5"
            >
              {/* Google Forms Import-Bereich (nur für SG 1 / Admin bei regulären Prüfungen) */}
              {canManageAllExams && !isApplicantScope && !isApplicantExamId(editingExamId) && (
                <div className="rounded-xl border border-sky-300 dark:border-sky-800/60 bg-sky-50 dark:bg-sky-950/25 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-sky-800 dark:text-sky-200">
                      <Link2 className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                      <span>Aus Google Forms übernehmen</span>
                    </div>
                    <span className="text-[11px] text-slate-600 dark:text-slate-400">
                      Unterstützt /edit- und /viewform-Links
                    </span>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      ref={googleFormInputRef}
                      type="url"
                      value={googleFormInputUrl}
                      onChange={(e) => {
                        setGoogleFormInputUrl(e.target.value);
                        if (googleFormImportError) setGoogleFormImportError(null);
                      }}
                      placeholder="https://docs.google.com/forms/d/…/viewform"
                      className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={importingGoogleForm || !googleFormInputUrl.trim()}
                      onClick={() => void handleImportGoogleForm()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${importingGoogleForm ? 'animate-spin' : ''}`} />
                      {importingGoogleForm ? 'Liest ein…' : 'Fragen automatisch einlesen'}
                    </button>
                  </div>

                  {googleFormImportMessage && (
                    <div className="flex items-start gap-2 rounded-lg border border-emerald-300 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span>{googleFormImportMessage}</span>
                    </div>
                  )}

                  {googleFormImportError && (
                    <div className="rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-800 dark:text-red-200 space-y-2">
                      <p>{googleFormImportError}</p>
                      {getSafeGoogleFormUrls(googleFormInputUrl) && newExamDeliveryMode !== 'google_form' && (
                        <button
                          type="button"
                          onClick={() => {
                            setNewExamDeliveryMode('google_form');
                            setGoogleFormImportError(null);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-md border border-sky-300 dark:border-sky-700/60 bg-sky-50 dark:bg-sky-950/60 px-2.5 py-1 text-[11px] font-semibold text-sky-800 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-900/70"
                        >
                          <Globe className="h-3 w-3" />
                          Stattdessen als Google Formular einbetten
                        </button>
                      )}
                    </div>
                  )}

                  {/* Modus-Auswahl */}
                  <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setNewExamDeliveryMode('native')}
                      className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                        newExamDeliveryMode === 'native'
                          ? 'border-amber-500/70 bg-amber-500/10 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 hover:border-slate-300 hover:dark:border-slate-700 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      <div className="text-xs font-semibold">Integrierte Prüfung (Empfohlen)</div>
                      <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                        Timer, Abgaben & Auswertung direkt in der App
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewExamDeliveryMode('google_form')}
                      className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                        newExamDeliveryMode === 'google_form'
                          ? 'border-sky-500/70 bg-sky-500/10 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 hover:border-slate-300 hover:dark:border-slate-700 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      <div className="text-xs font-semibold">Google Formular direkt einbetten</div>
                      <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                        Teilnehmer füllen das Google Formular im Portal aus
                      </div>
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Prüfungstitel
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={newExamTitle}
                    onChange={(e) => setNewExamTitle(e.target.value)}
                    placeholder="z. B. Prüfung Gruppenführer (B3)"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Untertitel / Lehrgang
                  </label>
                  <input
                    type="text"
                    value={newExamSubtitle}
                    onChange={(e) => setNewExamSubtitle(e.target.value)}
                    placeholder="z. B. BF-B3 Theorieprüfung"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Prüfungsdauer (Minuten)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={180}
                    value={newExamDuration}
                    onChange={(e) => setNewExamDuration(Number(e.target.value) || 45)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Bestehensgrenze (%)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={100}
                    value={newExamPassPct}
                    onChange={(e) => setNewExamPassPct(Number(e.target.value) || 50)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Hinweistext für Prüflinge
                </label>
                <textarea
                  rows={2}
                  value={newExamDescription}
                  onChange={(e) => setNewExamDescription(e.target.value)}
                  placeholder="Hinweise zu Ablauf, Zeitlimit und Bewertung…"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none"
                />
              </div>

              {newExamDeliveryMode === 'google_form' ? (
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-4 text-xs text-slate-700 dark:text-slate-300 space-y-1.5">
                  <div className="font-semibold text-sky-800 dark:text-sky-300">
                    Eingebettetes Google Formular aktiv
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    Wenn Mitarbeiter diese Prüfung starten, wird das oben angegebene Google Formular direkt im Prüfungsportal angezeigt (inkl. Direktlink zum Öffnen in einem neuen Tab). Die Antworten werden wie gewohnt in deinem Google-Forms-Konto gesammelt.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Prüfungsfragen ({newExamQuestions.length})
                      </span>
                      {(() => {
                        const sumPts = newExamQuestions.reduce(
                          (acc, item) => acc + (Number(item.maxPoints) || 0),
                          0
                        );
                        const passPts = Math.round((sumPts * (newExamPassPct / 100)) * 2) / 2;
                        return (
                          <span className="font-mono text-[11px] tabular-nums text-amber-700 dark:text-amber-400">
                            · Gesamt: {sumPts} Pkt. (Bestanden ab {newExamPassPct}% = {passPts} Pkt.)
                          </span>
                        );
                      })()}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setNewExamQuestions((prev) => [
                          ...prev,
                          {
                            id: `new_q_${Date.now()}_${prev.length}`,
                            prompt: '',
                            type: 'short_text',
                            required: true,
                            maxPoints: 2,
                            sampleAnswer: '',
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-white hover:bg-slate-300 dark:hover:bg-slate-700"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Frage hinzufügen
                    </button>
                  </div>

                  {newExamQuestions.map((q, idx) => (
                    <div
                      key={q.id}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs text-amber-600 dark:text-amber-400">
                          Frage {idx + 1}
                          {q.isIdentifierField ? ' · Kennungsfeld (0 Pkt.)' : ''}
                        </span>
                        {newExamQuestions.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setNewExamQuestions((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-xs text-slate-500 hover:text-red-400"
                          >
                            Entfernen
                          </button>
                        )}
                      </div>

                      <input
                        type="text"
                        required
                        value={q.prompt}
                        onChange={(e) =>
                          setNewExamQuestions((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, prompt: e.target.value } : item
                            )
                          )
                        }
                        placeholder="Fragetext eingeben…"
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none"
                      />

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                        <div className="sm:col-span-5">
                          <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                            Fragetyp
                          </label>
                          <select
                            value={q.type}
                            onChange={(e) => {
                              const nextType = e.target.value as ExamQuestionType;
                              setNewExamQuestions((prev) =>
                                prev.map((item, i) => {
                                  if (i !== idx) return item;
                                  const isChoice =
                                    nextType === 'single_choice' || nextType === 'multiple_choice';
                                  const nextOpts = isChoice
                                    ? item.options?.length
                                      ? item.options
                                      : ['Option A', 'Option B', 'Option C']
                                    : undefined;
                                  return {
                                    ...item,
                                    type: nextType,
                                    options: nextOpts,
                                    correctOptionIndex:
                                      nextType === 'single_choice'
                                        ? typeof item.correctOptionIndex === 'number'
                                          ? item.correctOptionIndex
                                          : 0
                                        : undefined,
                                    correctOptionIndices:
                                      nextType === 'multiple_choice'
                                        ? item.correctOptionIndices?.length
                                          ? item.correctOptionIndices
                                          : typeof item.correctOptionIndex === 'number'
                                          ? [item.correctOptionIndex]
                                          : [0]
                                        : undefined,
                                  };
                                })
                              );
                            }}
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                          >
                            <option value="short_text">Kurzantwort (Freitext · Prüferkontrolle)</option>
                            <option value="long_text">Langtext (Freitext · Prüferkontrolle)</option>
                            <option value="single_choice">Einzelauswahl (1 richtige Antwort)</option>
                            <option value="multiple_choice">Mehrfachauswahl (mehrere Antworten)</option>
                          </select>
                        </div>

                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                            Punkte
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={0.5}
                            value={q.maxPoints}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setNewExamQuestions((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? { ...item, maxPoints: Number.isFinite(val) ? Math.max(0, Math.min(100, val)) : 0 }
                                    : item
                                )
                              );
                            }}
                            placeholder="Punkte"
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="sm:col-span-5">
                          <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                            Musterlösung / Prüfer-Hinweis
                          </label>
                          <input
                            type="text"
                            value={q.sampleAnswer || ''}
                            onChange={(e) =>
                              setNewExamQuestions((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, sampleAnswer: e.target.value } : item
                                )
                              )
                            }
                            placeholder="Lösungshinweis für SG 1 BF / Prüfer…"
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>

                      {(q.type === 'single_choice' || q.type === 'multiple_choice') && (
                        <div className="space-y-1.5 pt-1">
                          <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                            {q.type === 'multiple_choice'
                              ? 'Antwortoptionen (eine oder mehrere richtige Antworten anhaken):'
                              : 'Antwortoptionen (richtige Antwort markieren):'}
                          </div>
                          {(q.options || []).map((opt, optIdx) => {
                            const isChecked =
                              q.type === 'multiple_choice'
                                ? (q.correctOptionIndices || []).includes(optIdx)
                                : q.correctOptionIndex === optIdx;
                            return (
                              <div
                                key={optIdx}
                                className={`flex items-center gap-2 rounded-lg border px-2 py-1 ${
                                  isChecked
                                    ? 'border-emerald-400/60 dark:border-emerald-700/70 bg-emerald-50/60 dark:bg-emerald-950/25'
                                    : 'border-transparent'
                                }`}
                              >
                                {q.type === 'multiple_choice' ? (
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    title="Als richtige Antwort markieren"
                                    onChange={() =>
                                      setNewExamQuestions((prev) =>
                                        prev.map((item, i) => {
                                          if (i !== idx) return item;
                                          const current = item.correctOptionIndices || [];
                                          const next = current.includes(optIdx)
                                            ? current.filter((v) => v !== optIdx)
                                            : [...current, optIdx].sort((a, b) => a - b);
                                          return { ...item, correctOptionIndices: next };
                                        })
                                      )
                                    }
                                    className="h-4 w-4 accent-emerald-500"
                                  />
                                ) : (
                                  <input
                                    type="radio"
                                    name={`correct_${q.id}`}
                                    checked={isChecked}
                                    title="Als richtige Antwort markieren"
                                    onChange={() =>
                                      setNewExamQuestions((prev) =>
                                        prev.map((item, i) =>
                                          i === idx ? { ...item, correctOptionIndex: optIdx } : item
                                        )
                                      )
                                    }
                                    className="h-4 w-4 accent-emerald-500"
                                  />
                                )}
                                <input
                                  type="text"
                                  value={opt}
                                  onChange={(e) =>
                                    setNewExamQuestions((prev) =>
                                      prev.map((item, i) => {
                                        if (i !== idx) return item;
                                        const nextOpts = [...(item.options || [])];
                                        nextOpts[optIdx] = e.target.value;
                                        return { ...item, options: nextOpts };
                                      })
                                    )
                                  }
                                  className="flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-900 dark:text-white"
                                />
                                {(q.options || []).length > 2 && (
                                  <button
                                    type="button"
                                    aria-label="Antwortoption entfernen"
                                    onClick={() =>
                                      setNewExamQuestions((prev) =>
                                        prev.map((item, i) => {
                                          if (i !== idx) return item;
                                          const nextOpts = (item.options || []).filter(
                                            (_, oi) => oi !== optIdx
                                          );
                                          let nextSingle = item.correctOptionIndex;
                                          if (typeof nextSingle === 'number') {
                                            if (nextSingle === optIdx) nextSingle = 0;
                                            else if (nextSingle > optIdx) nextSingle -= 1;
                                          }
                                          const nextMulti = item.correctOptionIndices
                                            ? item.correctOptionIndices
                                                .filter((v) => v !== optIdx)
                                                .map((v) => (v > optIdx ? v - 1 : v))
                                            : undefined;
                                          return {
                                            ...item,
                                            options: nextOpts,
                                            correctOptionIndex: nextSingle,
                                            correctOptionIndices: nextMulti,
                                          };
                                        })
                                      )
                                    }
                                    className="rounded p-1 text-slate-500 hover:bg-red-100 dark:hover:bg-red-950/40 hover:text-red-500"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                          {(q.options || []).length < 12 && (
                            <button
                              type="button"
                              onClick={() =>
                                setNewExamQuestions((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? {
                                          ...item,
                                          options: [
                                            ...(item.options || []),
                                            `Option ${(item.options?.length || 0) + 1}`,
                                          ],
                                        }
                                      : item
                                  )
                                )
                              }
                              className="text-[11px] font-medium text-amber-600 dark:text-amber-400 hover:text-amber-500"
                            >
                              + Weitere Antwortoption
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {error && (
                <div className="rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateExamModal(false);
                    setEditingExamId(null);
                  }}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-4 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={savingExam}
                  className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  {savingExam
                    ? 'Speichert…'
                    : editingExamId
                    ? 'Änderungen speichern'
                    : 'Prüfung speichern & freischalten'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
