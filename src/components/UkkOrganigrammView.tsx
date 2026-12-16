import React, { useMemo, useState } from 'react';
import {
  Ambulance,
  Building2,
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  GraduationCap,
  Mail,
  MessageSquare,
  Phone,
  Printer,
  Radio,
  RotateCcw,
  Save,
  Search,
  Settings,
  Stethoscope,
  UserCheck,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { EMPTY_ORG_CONTACT, hasAnyContactData, type OrgContactInfo } from '../data/organigrammData';
import type {
  UkkOrganigrammState,
  UkkOrgBlock,
  UkkOrgSectionIcon,
  UkkOrgSlot,
} from '../data/ukkOrganigrammData';
import { isAdminOrHigher } from '../types/sg1AndExams';
import type { RpUser } from './RpLoginModal';
import { UkkLogo } from './UkkLogo';

interface UkkOrganigrammViewProps {
  organigramm: UkkOrganigrammState;
  loading: boolean;
  rpUser: RpUser | null;
  onUpdateSlot: (
    slotId: string,
    payload: {
      code: string;
      roleTitle: string;
      name: string;
      vacant: boolean;
      contact: OrgContactInfo;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  onResetOrganigramm?: () => Promise<{ ok: boolean; error?: string }>;
}

interface SelectedUkkSlotContext {
  slot: UkkOrgSlot;
  sectionLabel: string;
}

const renderBlockIcon = (icon: UkkOrgSectionIcon) => {
  switch (icon) {
    case 'klinikleitung':
      return <Users className="w-4 h-4 text-white shrink-0" />;
    case 'verwaltung':
      return <Settings className="w-4 h-4 text-white shrink-0" />;
    case 'aerztlich':
      return <Stethoscope className="w-4 h-4 text-white shrink-0" />;
    case 'rettungsdienst':
      return <Ambulance className="w-4 h-4 text-white shrink-0" />;
    case 'personal':
      return <Users className="w-4 h-4 text-white shrink-0" />;
    case 'schulleitung':
      return <GraduationCap className="w-4 h-4 text-white shrink-0" />;
  }
};

export const UkkOrganigrammView: React.FC<UkkOrganigrammViewProps> = ({
  organigramm,
  loading,
  rpUser,
  onUpdateSlot,
  onResetOrganigramm,
}) => {
  const isAdmin = isAdminOrHigher(rpUser?.role);
  const [searchQuery, setSearchQuery] = useState('');
  const [showContactsOnTiles, setShowContactsOnTiles] = useState(true);
  const [selectedContext, setSelectedContext] = useState<SelectedUkkSlotContext | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Edit drafts
  const [draftCode, setDraftCode] = useState('');
  const [draftRoleTitle, setDraftRoleTitle] = useState('');
  const [draftName, setDraftName] = useState('');
  const [draftVacant, setDraftVacant] = useState(false);
  const [draftContact, setDraftContact] = useState<OrgContactInfo>({ ...EMPTY_ORG_CONTACT });

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const allSlots = useMemo(() => {
    const list: SelectedUkkSlotContext[] = [];
    const pushBlock = (b: UkkOrgBlock) => {
      for (const s of b.slots) {
        list.push({ slot: s, sectionLabel: b.title });
      }
    };
    pushBlock(organigramm.klinikleitung);
    pushBlock(organigramm.verwaltung);
    for (const fb of organigramm.fachbereiche) pushBlock(fb);
    pushBlock(organigramm.schulleitung);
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

  const activeSelected = useMemo(() => {
    if (!selectedContext) return null;
    return allSlots.find((x) => x.slot.id === selectedContext.slot.id) || selectedContext;
  }, [selectedContext, allSlots]);

  const slotMatchesQuery = (slot: UkkOrgSlot, sectionTitle: string): boolean => {
    if (!normalizedQuery) return true;
    return [
      slot.code,
      slot.name,
      slot.roleTitle,
      sectionTitle,
      slot.contact.phone,
      slot.contact.radioCallsign,
      slot.contact.discord,
      slot.contact.email,
      slot.contact.office,
      slot.contact.note,
    ]
      .join(' ')
      .toLowerCase()
      .includes(normalizedQuery);
  };

  const openSlotModal = (slot: UkkOrgSlot, sectionLabel: string, startEditing = false) => {
    setSelectedContext({ slot, sectionLabel });
    setDraftCode(slot.code);
    setDraftRoleTitle(slot.roleTitle);
    setDraftName(slot.vacant ? '' : slot.name);
    setDraftVacant(slot.vacant);
    setDraftContact({ ...EMPTY_ORG_CONTACT, ...(slot.contact || {}) });
    setFeedbackError(null);
    setIsEditing(startEditing && isAdmin);
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSelected || !isAdmin) return;
    setFeedbackError(null);
    setSaving(true);
    try {
      const res = await onUpdateSlot(activeSelected.slot.id, {
        code: draftCode.trim() || activeSelected.slot.code,
        roleTitle: draftRoleTitle.trim() || activeSelected.slot.roleTitle,
        name: draftVacant ? 'Aktuell Unbesetzt' : draftName.trim(),
        vacant: draftVacant,
        contact: draftVacant ? { ...EMPTY_ORG_CONTACT } : draftContact,
      });
      if (!res.ok) {
        setFeedbackError(res.error || 'Änderungen konnten nicht gespeichert werden.');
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

  const copyValue = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedField(key);
      window.setTimeout(() => setCopiedField(null), 1600);
    } catch {
      // ignore clipboard error
    }
  };

  const renderSlotButton = (slot: UkkOrgSlot, blockTitle: string) => {
    const matches = slotMatchesQuery(slot, blockTitle);
    const hasContact = hasAnyContactData(slot.contact);

    return (
      <div
        key={slot.id}
        className={`group relative px-4 py-3 transition-colors hover:bg-slate-100/80 dark:hover:bg-slate-800/70 ${
          normalizedQuery && !matches ? 'opacity-30' : 'opacity-100'
        }`}
      >
        <button
          type="button"
          onClick={() => openSlotModal(slot, blockTitle, false)}
          className="w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded"
        >
          <div className="flex items-center justify-between gap-2 pr-6">
            <div className="flex items-baseline gap-2 min-w-0">
              <span className="font-mono text-xs font-bold text-[#C8102E] dark:text-rose-400 tabular-nums shrink-0">
                {slot.code}
              </span>
              <span className="text-slate-400 shrink-0">·</span>
              <span
                className={`text-sm font-semibold truncate ${
                  slot.vacant
                    ? 'text-slate-500 italic'
                    : 'text-slate-900 dark:text-white group-hover:text-[#C8102E] dark:group-hover:text-rose-300 transition-colors'
                }`}
              >
                {slot.name}
              </span>
            </div>
            {hasContact && !slot.vacant && (
              <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 shrink-0">
                Kontakt
              </span>
            )}
          </div>

          {showContactsOnTiles && !slot.vacant && hasContact && (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-slate-600 dark:text-slate-400">
              {slot.contact.phone && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3 h-3" />
                  {slot.contact.phone}
                </span>
              )}
              {slot.contact.radioCallsign && (
                <span className="inline-flex items-center gap-1">
                  <Radio className="w-3 h-3 text-rose-600 dark:text-rose-400" />
                  {slot.contact.radioCallsign}
                </span>
              )}
              {slot.contact.discord && (
                <span className="inline-flex items-center gap-1">
                  <MessageSquare className="w-3 h-3 text-indigo-500" />
                  {slot.contact.discord}
                </span>
              )}
            </div>
          )}
        </button>

        {isAdmin && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openSlotModal(slot, blockTitle, true);
            }}
            title="Position & Kontaktdaten bearbeiten"
            aria-label={`${slot.name} bearbeiten`}
            className="no-print absolute top-2.5 right-2.5 p-1 rounded-md text-slate-500 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  };

  const renderTreeBlock = (block: UkkOrgBlock, layout: 'horizontal' | 'vertical' | 'single') => {
    const blockMatches =
      !normalizedQuery ||
      block.title.toLowerCase().includes(normalizedQuery) ||
      block.subtitle.toLowerCase().includes(normalizedQuery) ||
      block.slots.some((s) => slotMatchesQuery(s, block.title));

    return (
      <article
        className={`rounded-xl border border-slate-300/90 dark:border-slate-700/90 bg-white dark:bg-slate-900 shadow-sm overflow-hidden transition-opacity ${
          blockMatches ? 'opacity-100' : 'opacity-30'
        }`}
      >
        {/* UKK Crimson Header Bar (identisch zur Originalvorlage) */}
        <div className="bg-gradient-to-b from-[#9E0B1D] to-[#5B0611] px-4 py-2.5 flex items-center justify-center gap-2 border-b border-rose-950/70">
          {renderBlockIcon(block.icon)}
          <h3 className="font-display text-xs sm:text-sm font-bold tracking-wider uppercase text-white">
            {block.title}
          </h3>
        </div>

        {/* Slots */}
        {layout === 'horizontal' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
            {block.slots.map((s) => renderSlotButton(s, block.title))}
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {block.slots.map((s) => renderSlotButton(s, block.title))}
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="space-y-6">
      {/* Kopfzeile mit offiziellem UKK Logo, Kennzahlen & Suche */}
      <section className="rounded-xl border border-rose-300/80 dark:border-rose-900/60 bg-white dark:bg-slate-900 p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2.5 min-w-0">
            <UkkLogo variant="full" />
            <div className="text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-2">
              <span className="text-[#C8102E] dark:text-rose-400 font-semibold">
                {organigramm.organizationTitle}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {stats.occupiedPositions} besetzt / {stats.vacantPositions} unbesetzt
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{stats.withContacts} mit Kontaktdaten</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              UKK Organigramm &amp; Ansprechpartner
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
              Offizielle Führungs- und Abteilungsstruktur der Unfallkliniken Köln (Klinikleitung,
              Verwaltungsdirektor, Ärztliche Direktion, Rettungsdienst, Personalabteilung &amp;
              Schulleitung). Klicke auf eine Person, um Kontaktdaten anzuzeigen
              {isAdmin ? ' oder direkt zu bearbeiten.' : '.'}
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowContactsOnTiles((v) => !v)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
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
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
              <span>Drucken</span>
            </button>
          </div>
        </div>

        {/* Suchleiste + Stand + Reset */}
        <div className="no-print mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Nach Name, Kennziffer (01–31), Abteilung oder Kontakt suchen..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-8 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#C8102E]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Suche leeren"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white"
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
                    <span className="text-amber-700 dark:text-amber-300">
                      UKK-Standard wiederherstellen?
                    </span>
                    <button
                      type="button"
                      disabled={resetting}
                      onClick={() => void handleResetAll()}
                      className="px-2.5 py-1 rounded bg-[#C8102E] hover:bg-rose-600 text-white font-semibold"
                    >
                      {resetting ? 'Lädt...' : 'Ja'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                    >
                      Abbrechen
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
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

      {/* Organigramm-Hierarchiebaum (1:1 Aufbau nach Original-Organigramm UKK) */}
      {loading ? (
        <div className="space-y-5 max-w-4xl mx-auto">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-28 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-5 sm:p-7">
          {/* Zier-Kopfzeile "— ORGANIGRAMM —" */}
          <div className="flex items-center justify-center gap-4 mb-6">
            <span className="h-[2px] w-16 sm:w-28 bg-gradient-to-r from-transparent to-[#C8102E]" />
            <span className="font-display text-xs sm:text-sm font-semibold tracking-[0.35em] uppercase text-slate-700 dark:text-slate-300">
              ORGANIGRAMM
            </span>
            <span className="h-[2px] w-16 sm:w-28 bg-gradient-to-l from-transparent to-[#C8102E]" />
          </div>

          <div className="flex flex-col items-center">
            {/* EBENE 1: KLINIKLEITUNG */}
            <div className="w-full max-w-2xl">
              {renderTreeBlock(organigramm.klinikleitung, 'horizontal')}
            </div>

            {/* Vertikaler Verbinder */}
            <div aria-hidden="true" className="w-[2px] h-7 bg-slate-400 dark:bg-slate-600" />

            {/* EBENE 2: VERWALTUNGSDIREKTOR */}
            <div className="w-full max-w-md">
              {renderTreeBlock(organigramm.verwaltung, 'single')}
            </div>

            {/* 3-Wege Verzweigung auf Desktop */}
            <div aria-hidden="true" className="w-[2px] h-6 bg-slate-400 dark:bg-slate-600" />
            <div className="hidden lg:block w-full max-w-5xl px-[16.66%]">
              <div className="h-[2px] bg-slate-400 dark:bg-slate-600 relative">
                <div className="absolute left-0 top-0 w-[2px] h-6 bg-slate-400 dark:bg-slate-600" />
                <div className="absolute left-1/2 -translate-x-1/2 top-0 w-[2px] h-6 bg-slate-400 dark:bg-slate-600" />
                <div className="absolute right-0 top-0 w-[2px] h-6 bg-slate-400 dark:bg-slate-600" />
              </div>
            </div>

            {/* EBENE 3: ÄRZTLICHE DIREKTION | RETTUNGSDIENST | PERSONALABTEILUNG */}
            <div className="w-full max-w-5xl lg:mt-6 grid grid-cols-1 lg:grid-cols-3 gap-5">
              {organigramm.fachbereiche.map((block) => (
                <div key={block.id}>{renderTreeBlock(block, 'vertical')}</div>
              ))}
            </div>

            {/* Zusammenführung zur Schulleitung */}
            <div className="hidden lg:block w-full max-w-5xl px-[16.66%]">
              <div className="h-6 relative">
                <div className="absolute left-0 top-0 w-[2px] h-6 bg-slate-400 dark:bg-slate-600" />
                <div className="absolute left-1/2 -translate-x-1/2 top-0 w-[2px] h-6 bg-slate-400 dark:bg-slate-600" />
                <div className="absolute right-0 top-0 w-[2px] h-6 bg-slate-400 dark:bg-slate-600" />
              </div>
              <div className="h-[2px] bg-slate-400 dark:bg-slate-600" />
            </div>
            <div aria-hidden="true" className="w-[2px] h-6 bg-slate-400 dark:bg-slate-600" />

            {/* EBENE 4: SCHULLEITUNG */}
            <div className="w-full max-w-2xl">
              {renderTreeBlock(organigramm.schulleitung, 'horizontal')}
            </div>
          </div>

          {/* Fußleiste mit offiziellem UKK Leitspruch */}
          <div className="mt-8 pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 text-sm sm:text-base">
              <span className="font-display font-bold text-slate-900 dark:text-white">
                Gemeinsam für <span className="text-[#C8102E] dark:text-rose-400">Köln.</span>
              </span>
              <span aria-hidden="true" className="text-[#C8102E] font-bold">
                |
              </span>
              <span className="text-slate-600 dark:text-slate-300 font-medium">
                Für die Stadt, die uns verbindet.
              </span>
            </div>
            <UkkLogo variant="mark" className="w-8 h-8" />
          </div>
        </section>
      )}

      {/* Detail- & Admin-Bearbeitungsmodal */}
      {activeSelected && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => setSelectedContext(null)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-r from-[#9E0B1D] to-[#5B0611] px-5 py-4 flex items-start justify-between gap-3 text-white">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-rose-200">
                  {activeSelected.sectionLabel} · Kennziffer {activeSelected.slot.code}
                </div>
                <h2 className="font-display text-lg font-bold mt-0.5">
                  {activeSelected.slot.vacant ? 'Aktuell Unbesetzt' : activeSelected.slot.name}
                </h2>
                <div className="text-xs text-rose-100/85">{activeSelected.slot.roleTitle}</div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedContext(null)}
                className="p-1.5 rounded-lg text-rose-100 hover:bg-white/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isEditing && isAdmin ? (
              <form onSubmit={(e) => void handleSaveSlot(e)} className="p-5 space-y-4">
                {feedbackError && (
                  <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                    {feedbackError}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Kennziffer
                    </label>
                    <input
                      type="text"
                      value={draftCode}
                      onChange={(e) => setDraftCode(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="col-span-2 space-y-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Funktion / Titel
                    </label>
                    <input
                      type="text"
                      value={draftRoleTitle}
                      onChange={(e) => setDraftRoleTitle(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftVacant}
                    onChange={(e) => setDraftVacant(e.target.checked)}
                    className="rounded border-slate-300 text-[#C8102E] focus:ring-[#C8102E]"
                  />
                  <span>Position als „Aktuell Unbesetzt“ markieren</span>
                </label>

                {!draftVacant && (
                  <>
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Name
                      </label>
                      <input
                        type="text"
                        required
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                          Telefon / Durchwahl
                        </label>
                        <input
                          type="text"
                          value={draftContact.phone}
                          onChange={(e) =>
                            setDraftContact((c) => ({ ...c, phone: e.target.value }))
                          }
                          placeholder="z. B. 0221-UKK-01"
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                          Funkrufname
                        </label>
                        <input
                          type="text"
                          value={draftContact.radioCallsign}
                          onChange={(e) =>
                            setDraftContact((c) => ({ ...c, radioCallsign: e.target.value }))
                          }
                          placeholder="z. B. UKK 01 / LNA"
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                          Discord
                        </label>
                        <input
                          type="text"
                          value={draftContact.discord}
                          onChange={(e) =>
                            setDraftContact((c) => ({ ...c, discord: e.target.value }))
                          }
                          placeholder="@benutzername"
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                          E-Mail / Büro
                        </label>
                        <input
                          type="text"
                          value={draftContact.email}
                          onChange={(e) =>
                            setDraftContact((c) => ({ ...c, email: e.target.value }))
                          }
                          placeholder="name@ukk-koeln.de"
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Hinweis / Erreichbarkeit
                      </label>
                      <input
                        type="text"
                        value={draftContact.note}
                        onChange={(e) => setDraftContact((c) => ({ ...c, note: e.target.value }))}
                        placeholder="z. B. Ansprechpartner für Bewerbungen & Praktika"
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Abbrechen
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C8102E] hover:bg-rose-600 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? 'Speichert...' : 'Speichern'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-5 space-y-4">
                <div className="flex items-center gap-2 text-xs">
                  {activeSelected.slot.vacant ? (
                    <span className="inline-flex items-center gap-1.5 text-slate-500">
                      <UserMinus className="w-4 h-4" />
                      <span>Diese Stelle ist aktuell unbesetzt.</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
                      <UserCheck className="w-4 h-4" />
                      <span>Besetzt · Unfallkliniken Köln</span>
                    </span>
                  )}
                </div>

                {!activeSelected.slot.vacant && (
                  <div className="space-y-2">
                    {[
                      {
                        key: 'phone',
                        label: 'Telefon',
                        val: activeSelected.slot.contact.phone,
                        icon: <Phone className="w-3.5 h-3.5 text-slate-500" />,
                      },
                      {
                        key: 'radio',
                        label: 'Funkrufname',
                        val: activeSelected.slot.contact.radioCallsign,
                        icon: <Radio className="w-3.5 h-3.5 text-[#C8102E] dark:text-rose-400" />,
                      },
                      {
                        key: 'discord',
                        label: 'Discord',
                        val: activeSelected.slot.contact.discord,
                        icon: <MessageSquare className="w-3.5 h-3.5 text-indigo-500" />,
                      },
                      {
                        key: 'email',
                        label: 'E-Mail',
                        val: activeSelected.slot.contact.email,
                        icon: <Mail className="w-3.5 h-3.5 text-sky-500" />,
                      },
                      {
                        key: 'office',
                        label: 'Dienstzimmer',
                        val: activeSelected.slot.contact.office,
                        icon: <Building2 className="w-3.5 h-3.5 text-slate-500" />,
                      },
                    ]
                      .filter((x) => Boolean(x.val))
                      .map((row) => (
                        <div
                          key={row.key}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {row.icon}
                            <span className="text-slate-500">{row.label}:</span>
                            <span className="font-mono text-slate-900 dark:text-white truncate">
                              {row.val}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => void copyValue(row.key, row.val)}
                            className="p-1 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0"
                            title="Kopieren"
                          >
                            {copiedField === row.key ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      ))}

                    {!hasAnyContactData(activeSelected.slot.contact) && (
                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-3 text-xs text-slate-500">
                        Für diese UKK-Position wurden noch keine Kontaktdaten hinterlegt.
                      </div>
                    )}

                    {activeSelected.slot.contact.note && (
                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-300">
                        {activeSelected.slot.contact.note}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setIsEditing(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#C8102E] hover:bg-rose-600 text-xs font-semibold text-white"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Bearbeiten</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedContext(null)}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Schließen
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
