import React, { useMemo, useState } from 'react';
import {
  Ambulance,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Building2,
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  FolderPlus,
  GraduationCap,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  Printer,
  Radio,
  RotateCcw,
  Save,
  Search,
  Settings,
  Stethoscope,
  Tag,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import {
  EMPTY_ORG_CONTACT,
  hasAnyContactData,
  type OrgContactInfo,
  type OrgCustomField,
} from '../data/organigrammData';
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
  onSaveOrganigramm: (next: UkkOrganigrammState) => Promise<{ ok: boolean; error?: string }>;
  onResetOrganigramm?: () => Promise<{ ok: boolean; error?: string }>;
}

type UkkBlockTarget = 'klinikleitung' | 'verwaltung' | 'fachbereich' | 'schulleitung';

interface SelectedUkkSlotContext {
  slot: UkkOrgSlot;
  sectionLabel: string;
  blockTarget: UkkBlockTarget;
  blockId: string;
}

type UkkSectionModalState =
  | { kind: 'meta'; organizationTitle: string; tagline: string }
  | {
      kind: 'block';
      target: UkkBlockTarget;
      isNew: boolean;
      id: string;
      title: string;
      subtitle: string;
      icon: UkkOrgSectionIcon;
    };

function makeClientId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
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
  onSaveOrganigramm,
  onResetOrganigramm,
}) => {
  const isAdmin = isAdminOrHigher(rpUser?.role);
  const [searchQuery, setSearchQuery] = useState('');
  const [showContactsOnTiles, setShowContactsOnTiles] = useState(true);
  const [structureEditMode, setStructureEditMode] = useState(false);
  const [selectedContext, setSelectedContext] = useState<SelectedUkkSlotContext | null>(null);
  const [sectionModal, setSectionModal] = useState<UkkSectionModalState | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [structureBusy, setStructureBusy] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteSlot, setConfirmDeleteSlot] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [globalFeedback, setGlobalFeedback] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Edit drafts
  const [draftCode, setDraftCode] = useState('');
  const [draftRoleTitle, setDraftRoleTitle] = useState('');
  const [draftName, setDraftName] = useState('');
  const [draftVacant, setDraftVacant] = useState(false);
  const [draftContact, setDraftContact] = useState<OrgContactInfo>({
    ...EMPTY_ORG_CONTACT,
    customFields: [],
  });

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const allSlots = useMemo(() => {
    const list: SelectedUkkSlotContext[] = [];
    const pushBlock = (b: UkkOrgBlock, blockTarget: UkkBlockTarget) => {
      for (const s of b.slots) {
        list.push({ slot: s, sectionLabel: b.title, blockTarget, blockId: b.id });
      }
    };
    pushBlock(organigramm.klinikleitung, 'klinikleitung');
    pushBlock(organigramm.verwaltung, 'verwaltung');
    for (const fb of organigramm.fachbereiche) pushBlock(fb, 'fachbereich');
    pushBlock(organigramm.schulleitung, 'schulleitung');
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
    const customText = (slot.contact.customFields || [])
      .map((f) => `${f.label} ${f.value}`)
      .join(' ');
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
      customText,
    ]
      .join(' ')
      .toLowerCase()
      .includes(normalizedQuery);
  };

  const commitFullOrganigramm = async (next: UkkOrganigrammState, successMessage?: string) => {
    setStructureBusy(true);
    setGlobalFeedback(null);
    try {
      const res = await onSaveOrganigramm(next);
      if (!res.ok) {
        setGlobalFeedback(res.error || 'Änderung konnte nicht gespeichert werden.');
        return false;
      }
      if (successMessage) {
        setGlobalFeedback(successMessage);
        window.setTimeout(
          () => setGlobalFeedback((prev) => (prev === successMessage ? null : prev)),
          2500
        );
      }
      return true;
    } finally {
      setStructureBusy(false);
    }
  };

  const mapBlockSlots = (
    target: UkkBlockTarget,
    blockId: string,
    updater: (slots: UkkOrgSlot[]) => UkkOrgSlot[]
  ): UkkOrganigrammState => ({
    ...organigramm,
    klinikleitung:
      target === 'klinikleitung'
        ? { ...organigramm.klinikleitung, slots: updater(organigramm.klinikleitung.slots) }
        : organigramm.klinikleitung,
    verwaltung:
      target === 'verwaltung'
        ? { ...organigramm.verwaltung, slots: updater(organigramm.verwaltung.slots) }
        : organigramm.verwaltung,
    fachbereiche:
      target === 'fachbereich'
        ? organigramm.fachbereiche.map((fb) =>
            fb.id === blockId ? { ...fb, slots: updater(fb.slots) } : fb
          )
        : organigramm.fachbereiche,
    schulleitung:
      target === 'schulleitung'
        ? { ...organigramm.schulleitung, slots: updater(organigramm.schulleitung.slots) }
        : organigramm.schulleitung,
  });

  const openSlotModal = (
    slot: UkkOrgSlot,
    sectionLabel: string,
    blockTarget: UkkBlockTarget,
    blockId: string,
    startEditing = false
  ) => {
    setSelectedContext({ slot, sectionLabel, blockTarget, blockId });
    setDraftCode(slot.code);
    setDraftRoleTitle(slot.roleTitle);
    setDraftName(slot.vacant ? '' : slot.name);
    setDraftVacant(slot.vacant);
    setDraftContact({
      ...EMPTY_ORG_CONTACT,
      ...(slot.contact || {}),
      customFields: Array.isArray(slot.contact?.customFields)
        ? slot.contact.customFields.map((f) => ({ ...f }))
        : [],
    });
    setFeedbackError(null);
    setConfirmDeleteSlot(false);
    setIsEditing(startEditing && isAdmin);
  };

  const handleAddCustomField = () => {
    setDraftContact((prev) => ({
      ...prev,
      customFields: [
        ...(prev.customFields || []),
        { id: makeClientId('cf'), label: '', value: '' },
      ],
    }));
  };

  const handleUpdateCustomField = (id: string, key: 'label' | 'value', val: string) => {
    setDraftContact((prev) => ({
      ...prev,
      customFields: (prev.customFields || []).map((f) => (f.id === id ? { ...f, [key]: val } : f)),
    }));
  };

  const handleRemoveCustomField = (id: string) => {
    setDraftContact((prev) => ({
      ...prev,
      customFields: (prev.customFields || []).filter((f) => f.id !== id),
    }));
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSelected || !isAdmin) return;
    setFeedbackError(null);
    if (!draftVacant && draftName.trim().length < 2) {
      setFeedbackError('Bitte einen Namen (mind. 2 Zeichen) angeben oder Position als unbesetzt markieren.');
      return;
    }

    const cleanedCustomFields: OrgCustomField[] = (draftContact.customFields || [])
      .map((f) => ({
        id: f.id || makeClientId('cf'),
        label: f.label.trim(),
        value: f.value.trim(),
      }))
      .filter((f) => f.label.length > 0 || f.value.length > 0);

    setSaving(true);
    try {
      const res = await onUpdateSlot(activeSelected.slot.id, {
        code: draftCode.trim() || activeSelected.slot.code,
        roleTitle: draftRoleTitle.trim() || activeSelected.slot.roleTitle,
        name: draftVacant ? 'Aktuell Unbesetzt' : draftName.trim(),
        vacant: draftVacant,
        contact: draftVacant
          ? { ...EMPTY_ORG_CONTACT, customFields: [] }
          : { ...draftContact, customFields: cleanedCustomFields },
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

  const handleAddSlot = async (block: UkkOrgBlock, blockTarget: UkkBlockTarget) => {
    if (!isAdmin) return;
    const newSlot: UkkOrgSlot = {
      id: makeClientId('ukk_slot'),
      code: String(allSlots.length + 1).padStart(2, '0'),
      roleTitle: block.title,
      name: 'Aktuell Unbesetzt',
      vacant: true,
      contact: { ...EMPTY_ORG_CONTACT, customFields: [] },
    };
    const next = mapBlockSlots(blockTarget, block.id, (slots) => [...slots, newSlot]);
    const ok = await commitFullOrganigramm(next);
    if (ok) {
      openSlotModal(newSlot, block.title, blockTarget, block.id, true);
    }
  };

  const handleDeleteSlot = async (
    blockTarget: UkkBlockTarget,
    blockId: string,
    slotId: string
  ) => {
    if (!isAdmin) return;
    const next = mapBlockSlots(blockTarget, blockId, (slots) =>
      slots.filter((s) => s.id !== slotId)
    );
    const ok = await commitFullOrganigramm(next, 'Position entfernt.');
    if (ok && selectedContext?.slot.id === slotId) {
      setSelectedContext(null);
      setIsEditing(false);
      setConfirmDeleteSlot(false);
    }
  };

  const handleMoveSlot = async (
    blockTarget: UkkBlockTarget,
    blockId: string,
    slotIdx: number,
    dir: -1 | 1
  ) => {
    const next = mapBlockSlots(blockTarget, blockId, (slots) => {
      const target = slotIdx + dir;
      if (target < 0 || target >= slots.length) return slots;
      const copy = [...slots];
      [copy[slotIdx], copy[target]] = [copy[target], copy[slotIdx]];
      return copy;
    });
    await commitFullOrganigramm(next);
  };

  const handleMoveFachbereich = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= organigramm.fachbereiche.length) return;
    const copy = [...organigramm.fachbereiche];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    await commitFullOrganigramm({ ...organigramm, fachbereiche: copy });
  };

  const handleDeleteFachbereich = async (blockId: string) => {
    const next: UkkOrganigrammState = {
      ...organigramm,
      fachbereiche: organigramm.fachbereiche.filter((fb) => fb.id !== blockId),
    };
    await commitFullOrganigramm(next, 'Fachbereich gelöscht.');
  };

  const handleSaveSectionModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sectionModal || !isAdmin) return;

    if (sectionModal.kind === 'meta') {
      const ok = await commitFullOrganigramm(
        {
          ...organigramm,
          organizationTitle: sectionModal.organizationTitle.trim() || organigramm.organizationTitle,
          tagline: sectionModal.tagline.trim() || organigramm.tagline,
        },
        'UKK-Kopftexte gespeichert.'
      );
      if (ok) setSectionModal(null);
      return;
    }

    const title = sectionModal.title.trim() || 'NEUER BEREICH';
    const subtitle = sectionModal.subtitle.trim();
    const icon = sectionModal.icon;

    if (sectionModal.target === 'fachbereich') {
      const fachbereiche = sectionModal.isNew
        ? [
            ...organigramm.fachbereiche,
            {
              id: makeClientId('ukk_fb'),
              title,
              subtitle,
              icon,
              slots: [
                {
                  id: makeClientId('ukk_slot'),
                  code: String(allSlots.length + 1).padStart(2, '0'),
                  roleTitle: title,
                  name: 'Aktuell Unbesetzt',
                  vacant: true,
                  contact: { ...EMPTY_ORG_CONTACT, customFields: [] },
                },
              ],
            },
          ]
        : organigramm.fachbereiche.map((fb) =>
            fb.id === sectionModal.id ? { ...fb, title, subtitle, icon } : fb
          );
      const ok = await commitFullOrganigramm(
        { ...organigramm, fachbereiche },
        sectionModal.isNew ? 'Neuer Fachbereich angelegt.' : 'Fachbereich aktualisiert.'
      );
      if (ok) setSectionModal(null);
      return;
    }

    const targetKey = sectionModal.target;
    const next: UkkOrganigrammState = {
      ...organigramm,
      [targetKey]: {
        ...organigramm[targetKey],
        title,
        subtitle,
        icon,
      },
    };
    const ok = await commitFullOrganigramm(next, 'Bereich gespeichert.');
    if (ok) setSectionModal(null);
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

  const renderSlotButton = (
    slot: UkkOrgSlot,
    slotIdx: number,
    totalSlots: number,
    block: UkkOrgBlock,
    blockTarget: UkkBlockTarget
  ) => {
    const matches = slotMatchesQuery(slot, block.title);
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
          onClick={() => openSlotModal(slot, block.title, blockTarget, block.id, false)}
          className="w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded"
        >
          <div className="flex items-center justify-between gap-2 pr-14">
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

          {slot.roleTitle && slot.roleTitle.toUpperCase() !== block.title.toUpperCase() && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate pr-12">
              {slot.roleTitle}
            </div>
          )}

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
              {(slot.contact.customFields || []).slice(0, 2).map((cf) => (
                <span key={cf.id} className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                  <Tag className="w-3 h-3" />
                  {cf.label ? `${cf.label}: ${cf.value}` : cf.value}
                </span>
              ))}
            </div>
          )}
        </button>

        {isAdmin && (
          <div className="no-print absolute top-2 right-2 flex items-center gap-0.5">
            {structureEditMode && (
              <>
                <button
                  type="button"
                  disabled={structureBusy || slotIdx === 0}
                  onClick={() => void handleMoveSlot(blockTarget, block.id, slotIdx, -1)}
                  className="p-1 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={structureBusy || slotIdx === totalSlots - 1}
                  onClick={() => void handleMoveSlot(blockTarget, block.id, slotIdx, 1)}
                  className="p-1 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openSlotModal(slot, block.title, blockTarget, block.id, true);
              }}
              title="Position & Kontaktdaten bearbeiten"
              aria-label={`${slot.name} bearbeiten`}
              className="p-1 rounded-md text-slate-500 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
            {structureEditMode && (
              <button
                type="button"
                disabled={structureBusy}
                onClick={() => void handleDeleteSlot(blockTarget, block.id, slot.id)}
                title="Position löschen"
                className="p-1 rounded-md text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/60"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderTreeBlock = (
    block: UkkOrgBlock,
    layout: 'horizontal' | 'vertical' | 'single',
    blockTarget: UkkBlockTarget,
    fachbereichIndex?: number
  ) => {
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
        {/* UKK Crimson Header Bar */}
        <div className="bg-gradient-to-b from-[#9E0B1D] to-[#5B0611] px-4 py-2.5 flex items-center justify-between gap-2 border-b border-rose-950/70">
          <div
            className={`flex items-center gap-2 min-w-0 ${
              isAdmin && structureEditMode ? '' : 'w-full justify-center'
            }`}
          >
            {renderBlockIcon(block.icon)}
            <h3 className="font-display text-xs sm:text-sm font-bold tracking-wider uppercase text-white truncate">
              {block.title}
            </h3>
          </div>
          {isAdmin && structureEditMode && (
            <div className="no-print flex items-center gap-0.5 shrink-0">
              {blockTarget === 'fachbereich' && typeof fachbereichIndex === 'number' && (
                <>
                  <button
                    type="button"
                    disabled={structureBusy || fachbereichIndex === 0}
                    onClick={() => void handleMoveFachbereich(fachbereichIndex, -1)}
                    title="Nach links verschieben"
                    className="p-1 rounded text-rose-100 hover:bg-white/15 disabled:opacity-30"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={
                      structureBusy || fachbereichIndex === organigramm.fachbereiche.length - 1
                    }
                    onClick={() => void handleMoveFachbereich(fachbereichIndex, 1)}
                    title="Nach rechts verschieben"
                    className="p-1 rounded text-rose-100 hover:bg-white/15 disabled:opacity-30"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() =>
                  setSectionModal({
                    kind: 'block',
                    target: blockTarget,
                    isNew: false,
                    id: block.id,
                    title: block.title,
                    subtitle: block.subtitle,
                    icon: block.icon,
                  })
                }
                title="Bereich umbenennen / Symbol ändern"
                className="p-1 rounded text-rose-100 hover:bg-white/15"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              {blockTarget === 'fachbereich' && (
                <button
                  type="button"
                  disabled={structureBusy}
                  onClick={() => void handleDeleteFachbereich(block.id)}
                  title="Fachbereich löschen"
                  className="p-1 rounded text-rose-200 hover:bg-red-700 hover:text-white"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Slots */}
        {layout === 'horizontal' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
            {block.slots.map((s, idx) =>
              renderSlotButton(s, idx, block.slots.length, block, blockTarget)
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {block.slots.map((s, idx) =>
              renderSlotButton(s, idx, block.slots.length, block, blockTarget)
            )}
          </div>
        )}

        {isAdmin && structureEditMode && (
          <div className="no-print border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 px-3 py-2">
            <button
              type="button"
              disabled={structureBusy}
              onClick={() => void handleAddSlot(block, blockTarget)}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg border border-dashed border-rose-400/70 dark:border-rose-700/70 text-xs font-semibold text-[#C8102E] dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Neues Feld / Position hinzufügen</span>
            </button>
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
              {isAdmin && structureEditMode && (
                <button
                  type="button"
                  onClick={() =>
                    setSectionModal({
                      kind: 'meta',
                      organizationTitle: organigramm.organizationTitle,
                      tagline: organigramm.tagline,
                    })
                  }
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-amber-500/50 bg-amber-50 dark:bg-amber-950/50 text-[10px] font-semibold text-amber-800 dark:text-amber-300"
                >
                  <Edit3 className="w-2.5 h-2.5" />
                  Titel &amp; Leitspruch ändern
                </button>
              )}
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
              Offizielle Führungs- und Abteilungsstruktur der Unfallkliniken Köln. Klicke auf eine
              Person, um Kontaktdaten anzuzeigen
              {isAdmin
                ? ' – oder aktiviere „Organigramm bearbeiten“, um Fachbereiche, Positionen und eigene Zusatzfelder frei hinzuzufügen oder zu ändern.'
                : '.'}
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setStructureEditMode((v) => !v)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                  structureEditMode
                    ? 'border-emerald-500 bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
                    : 'border-[#C8102E] bg-[#C8102E] hover:bg-rose-600 text-white shadow-sm'
                }`}
              >
                {structureEditMode ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Bearbeitung beenden</span>
                  </>
                ) : (
                  <>
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Organigramm bearbeiten</span>
                  </>
                )}
              </button>
            )}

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

        {isAdmin && structureEditMode && (
          <div className="no-print mt-4 rounded-lg border border-amber-400/60 bg-amber-50 dark:bg-amber-950/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-amber-900 dark:text-amber-200">
              <strong>Bearbeitungsmodus aktiv:</strong> Du kannst Fachbereiche, Positionen, Namen,
              Kennziffern und eigene Zusatzfelder frei hinzufügen, umbenennen, sortieren oder
              löschen.
            </div>
            <button
              type="button"
              disabled={structureBusy}
              onClick={() =>
                setSectionModal({
                  kind: 'block',
                  target: 'fachbereich',
                  isNew: true,
                  id: '',
                  title: 'NEUER FACHBEREICH',
                  subtitle: '',
                  icon: 'aerztlich',
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C8102E] hover:bg-rose-600 text-xs font-semibold text-white transition-colors disabled:opacity-50"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>Neuer Fachbereich</span>
            </button>
          </div>
        )}

        {globalFeedback && (
          <div className="no-print mt-3 rounded-lg border border-emerald-400/50 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 text-xs text-emerald-800 dark:text-emerald-200">
            {globalFeedback}
          </div>
        )}

        {/* Suchleiste + Stand + Reset */}
        <div className="no-print mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Nach Name, Kennziffer, Abteilung oder Kontakt suchen..."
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

      {/* Organigramm-Hierarchiebaum */}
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
              {renderTreeBlock(organigramm.klinikleitung, 'horizontal', 'klinikleitung')}
            </div>

            <div aria-hidden="true" className="w-[2px] h-7 bg-slate-400 dark:bg-slate-600" />

            {/* EBENE 2: VERWALTUNGSDIREKTOR */}
            <div className="w-full max-w-md">
              {renderTreeBlock(organigramm.verwaltung, 'single', 'verwaltung')}
            </div>

            <div aria-hidden="true" className="w-[2px] h-6 bg-slate-400 dark:bg-slate-600" />
            {organigramm.fachbereiche.length === 3 && (
              <div className="hidden lg:block w-full max-w-5xl px-[16.66%]">
                <div className="h-[2px] bg-slate-400 dark:bg-slate-600 relative">
                  <div className="absolute left-0 top-0 w-[2px] h-6 bg-slate-400 dark:bg-slate-600" />
                  <div className="absolute left-1/2 -translate-x-1/2 top-0 w-[2px] h-6 bg-slate-400 dark:bg-slate-600" />
                  <div className="absolute right-0 top-0 w-[2px] h-6 bg-slate-400 dark:bg-slate-600" />
                </div>
              </div>
            )}

            {/* EBENE 3: FACHBEREICHE */}
            <div
              className={`w-full max-w-5xl ${
                organigramm.fachbereiche.length === 3 ? 'lg:mt-6' : ''
              } grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5`}
            >
              {organigramm.fachbereiche.map((block, idx) => (
                <div key={block.id}>{renderTreeBlock(block, 'vertical', 'fachbereich', idx)}</div>
              ))}
            </div>

            {organigramm.fachbereiche.length === 3 && (
              <div className="hidden lg:block w-full max-w-5xl px-[16.66%]">
                <div className="h-6 relative">
                  <div className="absolute left-0 top-0 w-[2px] h-6 bg-slate-400 dark:bg-slate-600" />
                  <div className="absolute left-1/2 -translate-x-1/2 top-0 w-[2px] h-6 bg-slate-400 dark:bg-slate-600" />
                  <div className="absolute right-0 top-0 w-[2px] h-6 bg-slate-400 dark:bg-slate-600" />
                </div>
                <div className="h-[2px] bg-slate-400 dark:bg-slate-600" />
              </div>
            )}
            <div aria-hidden="true" className="w-[2px] h-6 bg-slate-400 dark:bg-slate-600" />

            {/* EBENE 4: SCHULLEITUNG */}
            <div className="w-full max-w-2xl">
              {renderTreeBlock(organigramm.schulleitung, 'horizontal', 'schulleitung')}
            </div>
          </div>

          {/* Fußleiste mit Leitspruch */}
          <div className="mt-8 pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div className="text-sm sm:text-base font-medium text-slate-700 dark:text-slate-200">
              {organigramm.tagline}
            </div>
            <UkkLogo variant="mark" className="w-8 h-8" />
          </div>
        </section>
      )}

      {/* Bereichs- / Kopftext-Modal */}
      {sectionModal && isAdmin && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65"
          onClick={() => setSectionModal(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-r from-[#9E0B1D] to-[#5B0611] px-5 py-3.5 flex items-center justify-between text-white">
              <h3 className="font-display text-base font-bold">
                {sectionModal.kind === 'meta'
                  ? 'UKK-Titel & Leitspruch bearbeiten'
                  : sectionModal.isNew
                  ? 'Neuen Fachbereich anlegen'
                  : 'Bereich bearbeiten'}
              </h3>
              <button
                type="button"
                onClick={() => setSectionModal(null)}
                className="p-1 rounded-lg text-rose-100 hover:bg-white/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveSectionModal(e)} className="p-5 space-y-4">
              {sectionModal.kind === 'meta' ? (
                <>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Organisationsname
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={sectionModal.organizationTitle}
                      onChange={(e) =>
                        setSectionModal({ ...sectionModal, organizationTitle: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Leitspruch (Fußzeile)
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={180}
                      value={sectionModal.tagline}
                      onChange={(e) =>
                        setSectionModal({ ...sectionModal, tagline: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Bereichsname
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={96}
                      value={sectionModal.title}
                      onChange={(e) =>
                        setSectionModal({ ...sectionModal, title: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Beschreibung / Untertitel
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      value={sectionModal.subtitle}
                      onChange={(e) =>
                        setSectionModal({ ...sectionModal, subtitle: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Symbol
                    </label>
                    <select
                      value={sectionModal.icon}
                      onChange={(e) =>
                        setSectionModal({
                          ...sectionModal,
                          icon: e.target.value as UkkOrgSectionIcon,
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="klinikleitung">Leitung / Team</option>
                      <option value="verwaltung">Verwaltung</option>
                      <option value="aerztlich">Ärztlicher Bereich</option>
                      <option value="rettungsdienst">Rettungsdienst</option>
                      <option value="personal">Personalabteilung</option>
                      <option value="schulleitung">Schulleitung / Ausbildung</option>
                    </select>
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSectionModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={structureBusy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C8102E] hover:bg-rose-600 text-xs font-semibold text-white disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{structureBusy ? 'Speichert...' : 'Speichern'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail- & Admin-Bearbeitungsmodal */}
      {activeSelected && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto"
          onClick={() => setSelectedContext(null)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden my-auto max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-r from-[#9E0B1D] to-[#5B0611] px-5 py-4 flex items-start justify-between gap-3 text-white shrink-0">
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

            <div className="overflow-y-auto">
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
                          onChange={(e) =>
                            setDraftContact((c) => ({ ...c, note: e.target.value }))
                          }
                          placeholder="z. B. Ansprechpartner für Bewerbungen & Praktika"
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                        />
                      </div>

                      {/* Eigene Zusatzfelder */}
                      <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                            Eigene Zusatzfelder
                          </span>
                          <button
                            type="button"
                            onClick={handleAddCustomField}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-500/60 bg-emerald-50 dark:bg-emerald-950/40 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Neues Feld</span>
                          </button>
                        </div>

                        {(draftContact.customFields || []).length === 0 ? (
                          <p className="text-[11px] text-slate-500">
                            Optional: Eigene Felder hinzufügen (z. B. Fachrichtung, Dienstzimmer,
                            Vertretung).
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {(draftContact.customFields || []).map((cf) => (
                              <div key={cf.id} className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={cf.label}
                                  onChange={(e) =>
                                    handleUpdateCustomField(cf.id, 'label', e.target.value)
                                  }
                                  placeholder="Feldname"
                                  maxLength={64}
                                  className="w-2/5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                                />
                                <input
                                  type="text"
                                  value={cf.value}
                                  onChange={(e) =>
                                    handleUpdateCustomField(cf.id, 'value', e.target.value)
                                  }
                                  placeholder="Wert"
                                  maxLength={180}
                                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleRemoveCustomField(cf.id)}
                                  className="p-1.5 rounded-md text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/60"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                    <div>
                      {confirmDeleteSlot ? (
                        <div className="inline-flex items-center gap-1.5 text-xs">
                          <span className="text-red-700 dark:text-red-300 font-medium">
                            Position löschen?
                          </span>
                          <button
                            type="button"
                            disabled={structureBusy}
                            onClick={() =>
                              void handleDeleteSlot(
                                activeSelected.blockTarget,
                                activeSelected.blockId,
                                activeSelected.slot.id
                              )
                            }
                            className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-500 text-white font-semibold"
                          >
                            Ja
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSlot(false)}
                            className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                          >
                            Nein
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSlot(true)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-300 dark:border-red-800/80 text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Position entfernen</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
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
                        <span>Besetzt · {organigramm.organizationTitle}</span>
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
                        ...(activeSelected.slot.contact.customFields || []).map((cf) => ({
                          key: `custom_${cf.id}`,
                          label: cf.label || 'Zusatzfeld',
                          val: cf.value,
                          icon: <Tag className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />,
                        })),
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
                        <span>Position &amp; Felder bearbeiten</span>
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
        </div>
      )}
    </div>
  );
};
