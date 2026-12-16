import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Mail,
  MessageSquare,
  Phone,
  Printer,
  Radio,
  RotateCcw,
  Save,
  Search,
  UserCheck,
  UserMinus,
  X,
} from 'lucide-react';
import {
  EMPTY_ORG_CONTACT,
  hasAnyContactData,
  type OrganigrammState,
  type OrgContactInfo,
  type OrgSlot,
} from '../data/organigrammData';
import { isAdminOrHigher } from '../types/sg1AndExams';
import type { RpUser } from './RpLoginModal';

interface OrganigrammViewProps {
  organigramm: OrganigrammState;
  loading: boolean;
  rpUser: RpUser | null;
  onUpdateSlot: (
    slotId: string,
    payload: {
      roleTitle: string;
      name: string;
      vacant: boolean;
      contact: OrgContactInfo;
      syncSameName: boolean;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  onResetOrganigramm?: () => Promise<{ ok: boolean; error?: string }>;
}

interface SelectedSlotContext {
  slot: OrgSlot;
  sectionLabel: string;
}

const CompactContactSummary: React.FC<{
  contact: OrgContactInfo;
  vacant: boolean;
  isAdmin: boolean;
  showContacts: boolean;
}> = ({ contact, vacant, isAdmin, showContacts }) => {
  if (vacant || !showContacts) return null;

  const lines: { icon: React.ReactNode; text: string }[] = [];
  if (contact.phone) {
    lines.push({
      icon: <Phone className="w-3 h-3 text-slate-600 dark:text-slate-400 shrink-0" />,
      text: contact.phone,
    });
  }
  if (contact.radioCallsign) {
    lines.push({
      icon: <Radio className="w-3 h-3 text-amber-600 dark:text-amber-400/90 shrink-0" />,
      text: contact.radioCallsign,
    });
  }
  if (contact.discord) {
    lines.push({
      icon: <MessageSquare className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0" />,
      text: contact.discord,
    });
  }
  if (contact.email) {
    lines.push({
      icon: <Mail className="w-3 h-3 text-sky-600 dark:text-sky-400 shrink-0" />,
      text: contact.email,
    });
  }
  if (contact.office && lines.length < 3) {
    lines.push({
      icon: <Building2 className="w-3 h-3 text-slate-600 dark:text-slate-400 shrink-0" />,
      text: contact.office,
    });
  }

  if (lines.length === 0) {
    return (
      <div className="mt-2 pt-2 border-t border-slate-200/80 dark:border-slate-800/80 text-[11px] text-slate-500">
        {isAdmin ? 'Kontaktdaten noch offen · Klicken zum Pflegen' : 'Kontaktdaten folgen'}
      </div>
    );
  }

  return (
    <div className="mt-2 pt-2 border-t border-slate-200/80 dark:border-slate-800/80 space-y-1">
      {lines.slice(0, 3).map((item, idx) => (
        <div
          key={idx}
          className="flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-slate-300 font-mono tabular-nums truncate"
        >
          {item.icon}
          <span className="truncate">{item.text}</span>
        </div>
      ))}
    </div>
  );
};

export const OrganigrammView: React.FC<OrganigrammViewProps> = ({
  organigramm,
  loading,
  rpUser,
  onUpdateSlot,
  onResetOrganigramm,
}) => {
  const isAdmin = isAdminOrHigher(rpUser?.role);
  const [searchQuery, setSearchQuery] = useState('');
  const [showContactsOnTiles, setShowContactsOnTiles] = useState(true);
  const [selectedContext, setSelectedContext] = useState<SelectedSlotContext | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Edit form state
  const [draftRoleTitle, setDraftRoleTitle] = useState('');
  const [draftName, setDraftName] = useState('');
  const [draftVacant, setDraftVacant] = useState(false);
  const [draftContact, setDraftContact] = useState<OrgContactInfo>({ ...EMPTY_ORG_CONTACT });
  const [syncSameName, setSyncSameName] = useState(true);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const allSlots = useMemo(() => {
    const list: { slot: OrgSlot; sectionLabel: string }[] = [];
    for (const lvl of organigramm.hierarchyLevels) {
      for (const s of lvl.slots) {
        list.push({ slot: s, sectionLabel: lvl.title });
      }
    }
    for (const dept of organigramm.departments) {
      for (const s of dept.slots) {
        list.push({ slot: s, sectionLabel: dept.title });
      }
    }
    return list;
  }, [organigramm]);

  const stats = useMemo(() => {
    const totalPositions = allSlots.length;
    const vacantPositions = allSlots.filter((x) => x.slot.vacant).length;
    const withContacts = allSlots.filter(
      (x) => !x.slot.vacant && hasAnyContactData(x.slot.contact)
    ).length;
    return {
      totalPositions,
      occupiedPositions: totalPositions - vacantPositions,
      vacantPositions,
      withContacts,
    };
  }, [allSlots]);

  const slotMatchesQuery = (slot: OrgSlot, extraText = ''): boolean => {
    if (!normalizedQuery) return true;
    const haystack = [
      slot.name,
      slot.roleTitle,
      slot.contact.phone,
      slot.contact.radioCallsign,
      slot.contact.discord,
      slot.contact.email,
      slot.contact.office,
      slot.contact.note,
      extraText,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  };

  // Always read the freshest version of the selected slot from props
  const activeSelected: SelectedSlotContext | null = useMemo(() => {
    if (!selectedContext) return null;
    const latest = allSlots.find((entry) => entry.slot.id === selectedContext.slot.id);
    return latest || selectedContext;
  }, [selectedContext, allSlots]);

  const relatedRolesForSelected = useMemo(() => {
    if (!activeSelected || activeSelected.slot.vacant) return [];
    const targetName = activeSelected.slot.name.trim().toLowerCase();
    if (!targetName) return [];
    return allSlots.filter(
      (entry) =>
        entry.slot.id !== activeSelected.slot.id &&
        !entry.slot.vacant &&
        entry.slot.name.trim().toLowerCase() === targetName
    );
  }, [activeSelected, allSlots]);

  const openSlotModal = (slot: OrgSlot, sectionLabel: string, startInEdit = false) => {
    setSelectedContext({ slot, sectionLabel });
    setDraftRoleTitle(slot.roleTitle);
    setDraftName(slot.vacant ? '' : slot.name);
    setDraftVacant(slot.vacant);
    setDraftContact({ ...EMPTY_ORG_CONTACT, ...slot.contact });
    setSyncSameName(true);
    setFeedbackError(null);
    setIsEditing(Boolean(startInEdit && isAdmin));
  };

  const closeModal = () => {
    setSelectedContext(null);
    setIsEditing(false);
    setFeedbackError(null);
  };

  const handleCopy = (fieldKey: string, value: string) => {
    if (!value) return;
    void navigator.clipboard?.writeText(value);
    setCopiedField(fieldKey);
    window.setTimeout(() => {
      setCopiedField((prev) => (prev === fieldKey ? null : prev));
    }, 1500);
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSelected || !isAdmin) return;
    setFeedbackError(null);

    if (!draftVacant && draftName.trim().length < 2) {
      setFeedbackError('Bitte einen vollständigen Namen angeben oder Position als unbesetzt markieren.');
      return;
    }

    setSaving(true);
    try {
      const result = await onUpdateSlot(activeSelected.slot.id, {
        roleTitle: draftRoleTitle.trim() || activeSelected.slot.roleTitle,
        name: draftVacant ? 'Aktuell Unbesetzt' : draftName.trim(),
        vacant: draftVacant,
        contact: draftVacant ? { ...EMPTY_ORG_CONTACT } : draftContact,
        syncSameName,
      });
      if (!result.ok) {
        setFeedbackError(result.error || 'Speichern fehlgeschlagen.');
        return;
      }
      setIsEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const handleResetAll = async () => {
    if (!onResetOrganigramm || !isAdmin) return;
    setResetting(true);
    try {
      await onResetOrganigramm();
      setConfirmReset(false);
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-2">
              <span className="text-red-600 dark:text-red-400 font-semibold">{organigramm.organizationTitle}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {stats.occupiedPositions} besetzt / {stats.vacantPositions} unbesetzt
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {stats.withContacts} mit Kontaktdaten
              </span>
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight text-balance">
              Organigramm & Ansprechpartner
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
              Strukturierte Übersicht über die Amtsleitung, den Höheren Dienst sowie die drei
              Sachgebiete. Klicke auf eine Kachel, um Kontaktdaten anzuzeigen
              {isAdmin ? ' oder direkt zu bearbeiten.' : '.'}
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowContactsOnTiles((v) => !v)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              {showContactsOnTiles ? (
                <>
                  <EyeOff className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                  <span>Kontakte ausblenden</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                  <span>Kontakte einblenden</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
              <span>Drucken</span>
            </button>
          </div>
        </div>

        {/* Search bar */}
        <div className="no-print mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Nach Name, Dienstgrad, Sachgebiet oder Kontakt suchen..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-8 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-red-600"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Suche leeren"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 text-[11px] text-slate-500">
            {organigramm.updatedAt && (
              <span>
                Stand: {new Date(organigramm.updatedAt).toLocaleDateString('de-DE')}
                {organigramm.updatedBy ? ` · ${organigramm.updatedBy}` : ''}
              </span>
            )}
            {isAdmin && onResetOrganigramm && (
              <>
                {confirmReset ? (
                  <div className="inline-flex items-center gap-2">
                    <span className="text-amber-800 dark:text-amber-300">Standard wiederherstellen?</span>
                    <button
                      type="button"
                      disabled={resetting}
                      onClick={() => void handleResetAll()}
                      className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-500 text-white font-semibold"
                    >
                      {resetting ? 'Lädt...' : 'Ja'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white"
                    >
                      Abbrechen
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Standardstruktur</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </section>

      {loading ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
          <div className="xl:col-span-4 space-y-4">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-44 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 animate-pulse"
              />
            ))}
          </div>
          <div className="xl:col-span-8 space-y-4">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-28 max-w-xl mx-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 animate-pulse"
              />
            ))}
          </div>
        </div>
      ) : (
        /* Main 2-Column Organigramm Layout: Left = Sachgebiete (SG1–SG3), Right = Amtsleitung & Höherer Dienst */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
          {/* LINKE SPALTE: Sachgebiete 1–3 */}
          <section className="xl:col-span-4 space-y-5 order-2 xl:order-1">
            <div className="flex items-baseline justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <h2 className="font-display text-sm font-semibold text-slate-800 dark:text-slate-200 tracking-wide">
                Sachgebiete
              </h2>
              <span className="text-[11px] font-mono text-slate-500">SG 1 BF – SG 3 BF</span>
            </div>

            <div className="space-y-5">
              {organigramm.departments.map((dept) => {
                const deptMatches =
                  !normalizedQuery ||
                  dept.title.toLowerCase().includes(normalizedQuery) ||
                  dept.code.toLowerCase().includes(normalizedQuery) ||
                  dept.description.toLowerCase().includes(normalizedQuery) ||
                  dept.slots.some((s) => slotMatchesQuery(s, dept.title));

                return (
                  <article
                    key={dept.id}
                    className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden transition-opacity ${
                      deptMatches ? 'opacity-100' : 'opacity-30'
                    }`}
                  >
                    {/* Sachgebiet Crimson Header */}
                    <div className="bg-gradient-to-b from-red-900 to-red-950 border-b border-red-300 dark:border-red-800/70 px-4 py-3">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                        {dept.title}
                      </h3>
                      <p className="text-[11px] text-red-800 dark:text-red-100/75 mt-0.5 leading-snug">
                        {dept.description}
                      </p>
                    </div>

                    {/* Sachgebiet Leitung & Stv. Leitung Kacheln */}
                    <div className="divide-y divide-slate-200 dark:divide-slate-800">
                      {dept.slots.map((slot) => {
                        const isMatch = slotMatchesQuery(slot, `${dept.title} ${dept.code}`);
                        const hasContact = hasAnyContactData(slot.contact);
                        return (
                          <div
                            key={slot.id}
                            className={`group relative px-4 py-3.5 transition-colors hover:bg-slate-200/60 dark:hover:bg-slate-800/60 ${
                              normalizedQuery && !isMatch ? 'opacity-40' : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => openSlotModal(slot, dept.title, false)}
                              className="w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 rounded"
                            >
                              <div className="flex items-start justify-between gap-2 pr-7">
                                <div className="min-w-0">
                                  <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                                    {slot.roleTitle}
                                  </div>
                                  <div
                                    className={`text-sm font-semibold mt-0.5 ${
                                      slot.vacant
                                        ? 'text-slate-500 italic'
                                        : 'text-slate-900 dark:text-white group-hover:text-red-200 transition-colors'
                                    }`}
                                  >
                                    {slot.name}
                                  </div>
                                </div>
                                {hasContact && !slot.vacant && (
                                  <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5">
                                    Kontakt
                                  </span>
                                )}
                              </div>
                              <CompactContactSummary
                                contact={slot.contact}
                                vacant={slot.vacant}
                                isAdmin={isAdmin}
                                showContacts={showContactsOnTiles}
                              />
                            </button>

                            {isAdmin && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openSlotModal(slot, dept.title, true);
                                }}
                                title="Position & Kontaktdaten bearbeiten"
                                aria-label={`${slot.roleTitle} bearbeiten`}
                                className="no-print absolute top-3 right-3 p-1.5 rounded-md text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-300/80 dark:hover:bg-slate-700/80 transition-colors"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* RECHTE SPALTE: Amtsleitung & Höherer Dienst (Hierarchiebaum) */}
          <section className="xl:col-span-8 space-y-5 order-1 xl:order-2">
            <div className="flex items-baseline justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <h2 className="font-display text-sm font-semibold text-slate-800 dark:text-slate-200 tracking-wide">
                Amtsleitung & Höherer Dienst
              </h2>
              <span className="text-[11px] font-mono text-slate-500">
                Führungsebene · BF Köln
              </span>
            </div>

            <div className="flex flex-col items-center">
              {organigramm.hierarchyLevels.map((level, levelIdx) => {
                const isLast = levelIdx === organigramm.hierarchyLevels.length - 1;

                if (level.layout === 'split') {
                  // Ebene 1: Direktor der Berufsfeuerwehr + Stv. Direktor der Berufsfeuerwehr
                  return (
                    <div key={level.id} className="w-full max-w-2xl">
                      <div className="relative grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-8">
                        {/* Horizontale T-Verbindung zwischen den beiden Spitzenkacheln (Desktop) */}
                        <div
                          aria-hidden="true"
                          className="hidden sm:block absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-[2px] bg-slate-500"
                        />

                        {level.slots.map((slot) => {
                          const isMatch = slotMatchesQuery(slot, level.title);
                          const hasContact = hasAnyContactData(slot.contact);
                          return (
                            <div
                              key={slot.id}
                              className={`relative z-10 rounded-xl border border-slate-300/90 dark:border-slate-700/90 bg-white dark:bg-slate-900 overflow-hidden transition-all hover:border-red-600/70 ${
                                normalizedQuery && !isMatch ? 'opacity-30' : 'opacity-100'
                              }`}
                            >
                              <div className="bg-gradient-to-b from-red-800 to-red-950 border-b border-red-300 dark:border-red-700/70 px-4 py-2.5 flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-slate-900 dark:text-white tracking-tight">
                                  {slot.roleTitle}
                                </span>
                                {isAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => openSlotModal(slot, level.title, true)}
                                    title="Position & Kontaktdaten bearbeiten"
                                    aria-label={`${slot.roleTitle} bearbeiten`}
                                    className="no-print p-1 rounded text-red-800 dark:text-red-200/80 hover:text-slate-950 dark:hover:text-white hover:bg-red-800/80 transition-colors"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => openSlotModal(slot, level.title, false)}
                                className="w-full text-left px-4 py-3.5 hover:bg-slate-200/50 dark:hover:bg-slate-800/50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-500"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={`text-base font-bold ${
                                      slot.vacant ? 'text-slate-500 italic' : 'text-slate-900 dark:text-white'
                                    }`}
                                  >
                                    {slot.name}
                                  </span>
                                  {hasContact && !slot.vacant && (
                                    <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 shrink-0">
                                      Kontakt
                                    </span>
                                  )}
                                </div>
                                <CompactContactSummary
                                  contact={slot.contact}
                                  vacant={slot.vacant}
                                  isAdmin={isAdmin}
                                  showContacts={showContactsOnTiles}
                                />
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      {!isLast && (
                        <div
                          aria-hidden="true"
                          className="w-[2px] h-7 bg-slate-500 mx-auto"
                        />
                      )}
                    </div>
                  );
                }

                // Ebenen 2–6: Single oder Pair mit zentralem Kachel-Header & sauberer Trennung
                const isPair = level.layout === 'pair' || level.slots.length > 1;
                const levelMatches =
                  !normalizedQuery ||
                  level.title.toLowerCase().includes(normalizedQuery) ||
                  level.slots.some((s) => slotMatchesQuery(s, level.title));

                return (
                  <div
                    key={level.id}
                    className={`w-full ${isPair ? 'max-w-xl' : 'max-w-md'}`}
                  >
                    <div
                      className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden transition-opacity ${
                        levelMatches ? 'opacity-100' : 'opacity-30'
                      }`}
                    >
                      <div className="bg-gradient-to-b from-red-900 to-red-950 border-b border-red-300 dark:border-red-800/70 px-4 py-2.5 text-center">
                        <h3 className="text-xs font-bold text-slate-900 dark:text-white tracking-wide">
                          {level.title}
                        </h3>
                      </div>

                      <div
                        className={
                          isPair
                            ? 'grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800'
                            : ''
                        }
                      >
                        {level.slots.map((slot) => {
                          const isMatch = slotMatchesQuery(slot, level.title);
                          const hasContact = hasAnyContactData(slot.contact);
                          return (
                            <div
                              key={slot.id}
                              className={`group relative transition-colors hover:bg-slate-200/50 dark:hover:bg-slate-800/50 ${
                                normalizedQuery && !isMatch ? 'opacity-35' : ''
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => openSlotModal(slot, level.title, false)}
                                className={`w-full px-4 py-3.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-500 ${
                                  isPair ? 'text-left' : 'text-center'
                                }`}
                              >
                                <div
                                  className={`flex items-center gap-2 ${
                                    isPair ? 'justify-between pr-6' : 'justify-center'
                                  }`}
                                >
                                  <span
                                    className={`text-sm font-semibold ${
                                      slot.vacant
                                        ? 'text-slate-500 italic'
                                        : 'text-slate-900 dark:text-white group-hover:text-red-200 transition-colors'
                                    }`}
                                  >
                                    {slot.name}
                                  </span>
                                  {hasContact && !slot.vacant && (
                                    <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 shrink-0">
                                      Kontakt
                                    </span>
                                  )}
                                </div>

                                <div className={isPair ? 'text-left' : 'max-w-xs mx-auto text-left'}>
                                  <CompactContactSummary
                                    contact={slot.contact}
                                    vacant={slot.vacant}
                                    isAdmin={isAdmin}
                                    showContacts={showContactsOnTiles}
                                  />
                                </div>
                              </button>

                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openSlotModal(slot, level.title, true);
                                  }}
                                  title="Position & Kontaktdaten bearbeiten"
                                  aria-label={`${slot.name} bearbeiten`}
                                  className="no-print absolute top-2.5 right-2.5 p-1.5 rounded-md text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-300/80 dark:hover:bg-slate-700/80 transition-colors"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {!isLast && (
                      <div
                        aria-hidden="true"
                        className="w-[2px] h-7 bg-slate-500 mx-auto"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* Detail- & Kontakt-Modal */}
      {activeSelected && (
        <div
          className="no-print fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={closeModal}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="bg-gradient-to-b from-red-900 to-red-950 border-b border-red-300 dark:border-red-800/70 px-5 py-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] text-red-800 dark:text-red-200/85 font-medium">
                  {activeSelected.sectionLabel}
                </div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-0.5 truncate">
                  {activeSelected.slot.vacant
                    ? `${activeSelected.slot.roleTitle} (Unbesetzt)`
                    : activeSelected.slot.name}
                </h3>
                <div className="text-xs text-red-800 dark:text-red-100/80 mt-0.5">
                  {activeSelected.slot.roleTitle}
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Schließen"
                className="p-1.5 rounded-lg text-red-800 dark:text-red-200 hover:text-slate-950 dark:hover:text-white hover:bg-red-800/70 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!isEditing ? (
              /* Ansichtsmodus für alle Benutzer */
              <div className="p-5 space-y-4">
                {relatedRolesForSelected.length > 0 && (
                  <div className="text-xs text-slate-700 dark:text-slate-300 pb-3 border-b border-slate-200 dark:border-slate-800">
                    <span className="text-slate-500">Weitere Funktion im Organigramm: </span>
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {relatedRolesForSelected
                        .map((r) => `${r.slot.roleTitle} (${r.sectionLabel})`)
                        .join(' · ')}
                    </span>
                  </div>
                )}

                {activeSelected.slot.vacant ? (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 text-xs text-slate-600 dark:text-slate-400">
                    Diese Position ist aktuell unbesetzt.
                    {isAdmin &&
                      ' Über „Position & Kontakte bearbeiten“ kannst du sofort eine Person eintragen.'}
                  </div>
                ) : hasAnyContactData(activeSelected.slot.contact) ? (
                  <div className="space-y-2.5">
                    {[
                      {
                        key: 'phone',
                        label: 'Telefon / Dienstnummer',
                        value: activeSelected.slot.contact.phone,
                        icon: <Phone className="w-4 h-4 text-slate-600 dark:text-slate-400" />,
                      },
                      {
                        key: 'radioCallsign',
                        label: 'Funkrufname',
                        value: activeSelected.slot.contact.radioCallsign,
                        icon: <Radio className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
                      },
                      {
                        key: 'discord',
                        label: 'Discord',
                        value: activeSelected.slot.contact.discord,
                        icon: <MessageSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
                      },
                      {
                        key: 'email',
                        label: 'Dienst-E-Mail',
                        value: activeSelected.slot.contact.email,
                        icon: <Mail className="w-4 h-4 text-sky-600 dark:text-sky-400" />,
                      },
                      {
                        key: 'office',
                        label: 'Wache / Büro / Bereich',
                        value: activeSelected.slot.contact.office,
                        icon: <Building2 className="w-4 h-4 text-slate-600 dark:text-slate-400" />,
                      },
                    ]
                      .filter((entry) => entry.value.trim().length > 0)
                      .map((entry) => (
                        <div
                          key={entry.key}
                          className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {entry.icon}
                            <div className="min-w-0">
                              <div className="text-[11px] text-slate-500">{entry.label}</div>
                              <div className="text-xs font-mono text-slate-900 dark:text-slate-100 truncate">
                                {entry.value}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopy(entry.key, entry.value)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-300 shrink-0"
                          >
                            {copiedField === entry.key ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                <span className="text-emerald-800 dark:text-emerald-300">Kopiert</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Kopieren</span>
                              </>
                            )}
                          </button>
                        </div>
                      ))}

                    {activeSelected.slot.contact.note.trim() && (
                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-300">
                        <div className="text-[11px] text-slate-500 mb-0.5">
                          Erreichbarkeit / Hinweis
                        </div>
                        <p className="leading-relaxed">{activeSelected.slot.contact.note}</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 text-xs text-slate-600 dark:text-slate-400">
                    Für <strong className="text-slate-800 dark:text-slate-200">{activeSelected.slot.name}</strong>{' '}
                    wurden noch keine Kontaktdaten hinterlegt.
                  </div>
                )}

                <div className="pt-2 flex items-center justify-end gap-2">
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setIsEditing(true)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-700 hover:bg-red-600 text-xs font-semibold text-white transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Position & Kontakte bearbeiten</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={closeModal}
                    className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
                  >
                    Schließen
                  </button>
                </div>
              </div>
            ) : (
              /* Admin-Bearbeitungsformular für Name & Kontaktdaten */
              <form onSubmit={(e) => void handleSaveSlot(e)} className="p-5 space-y-4">
                {feedbackError && (
                  <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-xs text-red-800 dark:text-red-200">
                    {feedbackError}
                  </div>
                )}

                {/* Status Besetzt / Unbesetzt */}
                <div className="flex items-center gap-2 p-1 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setDraftVacant(false)}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-semibold transition-colors ${
                      !draftVacant
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Position besetzt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraftVacant(true)}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-semibold transition-colors ${
                      draftVacant
                        ? 'bg-slate-100 dark:bg-slate-800 text-amber-800 dark:text-amber-300'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <UserMinus className="w-3.5 h-3.5" />
                    <span>Aktuell unbesetzt</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Positionsbezeichnung
                    </label>
                    <input
                      type="text"
                      value={draftRoleTitle}
                      onChange={(e) => setDraftRoleTitle(e.target.value)}
                      maxLength={96}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Name
                    </label>
                    <input
                      type="text"
                      disabled={draftVacant}
                      value={draftVacant ? 'Aktuell Unbesetzt' : draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      placeholder="z. B. Dr. med. Sam Reynolds"
                      maxLength={96}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-red-600"
                    />
                  </div>
                </div>

                {!draftVacant && (
                  <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">Kontaktdaten</div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                          Telefon / Dienstnummer
                        </label>
                        <input
                          type="text"
                          value={draftContact.phone}
                          onChange={(e) =>
                            setDraftContact((prev) => ({ ...prev, phone: e.target.value }))
                          }
                          placeholder="z. B. 555-0142"
                          maxLength={48}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-red-600"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                          Funkrufname
                        </label>
                        <input
                          type="text"
                          value={draftContact.radioCallsign}
                          onChange={(e) =>
                            setDraftContact((prev) => ({
                              ...prev,
                              radioCallsign: e.target.value,
                            }))
                          }
                          placeholder="z. B. Florian Köln 01-KdoW-01"
                          maxLength={64}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-red-600"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">Discord</label>
                        <input
                          type="text"
                          value={draftContact.discord}
                          onChange={(e) =>
                            setDraftContact((prev) => ({ ...prev, discord: e.target.value }))
                          }
                          placeholder="z. B. @username"
                          maxLength={64}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                          Dienst-E-Mail
                        </label>
                        <input
                          type="text"
                          value={draftContact.email}
                          onChange={(e) =>
                            setDraftContact((prev) => ({ ...prev, email: e.target.value }))
                          }
                          placeholder="z. B. name@bf-koeln.rp"
                          maxLength={96}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                        Wache / Büro / Zuständigkeit
                      </label>
                      <input
                        type="text"
                        value={draftContact.office}
                        onChange={(e) =>
                          setDraftContact((prev) => ({ ...prev, office: e.target.value }))
                        }
                        placeholder="z. B. Feuerwache 1 · Amtsleitung"
                        maxLength={96}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                        Erreichbarkeit / Zusatzhinweis
                      </label>
                      <textarea
                        rows={2}
                        value={draftContact.note}
                        onChange={(e) =>
                          setDraftContact((prev) => ({ ...prev, note: e.target.value }))
                        }
                        placeholder="z. B. Erreichbar über Leitstelle oder Discord-Direktnachricht"
                        maxLength={240}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-600 resize-none"
                      />
                    </div>

                    {relatedRolesForSelected.length > 0 && (
                      <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none pt-1">
                        <input
                          type="checkbox"
                          checked={syncSameName}
                          onChange={(e) => setSyncSameName(e.target.checked)}
                          className="mt-0.5 accent-red-600"
                        />
                        <span>
                          Kontaktdaten automatisch auch für weitere Funktionen von{' '}
                          <strong className="text-slate-900 dark:text-white">{draftName || activeSelected.slot.name}</strong>{' '}
                          übernehmen ({relatedRolesForSelected.map((r) => r.slot.roleTitle).join(', ')})
                        </span>
                      </label>
                    )}
                  </div>
                )}

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Abbrechen
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-700 hover:bg-red-600 disabled:opacity-60 text-xs font-semibold text-white transition-colors"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? 'Speichert...' : 'Speichern'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
