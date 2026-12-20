import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Building2,
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  FolderPlus,
  GripVertical,
  Layers,
  Mail,
  Maximize2,
  MessageSquare,
  Phone,
  Plus,
  Printer,
  Radio,
  RotateCcw,
  Save,
  Search,
  Tag,
  Trash2,
  UserCheck,
  UserMinus,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  EMPTY_ORG_CONTACT,
  hasAnyContactData,
  type OrganigrammState,
  type OrgContactInfo,
  type OrgCustomField,
  type OrgDepartment,
  type OrgHierarchyLevel,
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
  onSaveOrganigramm: (next: OrganigrammState) => Promise<{ ok: boolean; error?: string }>;
  onResetOrganigramm?: () => Promise<{ ok: boolean; error?: string }>;
}

interface SelectedSlotContext {
  slot: OrgSlot;
  sectionLabel: string;
  containerType: 'level' | 'department';
  containerId: string;
}

type SectionEditModalState =
  | { kind: 'department'; isNew: boolean; id: string; code: string; title: string; description: string }
  | { kind: 'level'; isNew: boolean; id: string; title: string; layout: 'split' | 'single' | 'pair' }
  | { kind: 'orgTitle'; organizationTitle: string };

type BfDragPayload =
  | { kind: 'department'; deptId: string }
  | { kind: 'level'; levelId: string }
  | { kind: 'slot'; slotId: string; fromType: 'level' | 'department'; fromContainerId: string };

type BfDropTarget =
  | { kind: 'department'; deptId: string }
  | { kind: 'level'; levelId: string }
  | { kind: 'slot'; containerType: 'level' | 'department'; containerId: string; slotId: string }
  | { kind: 'container-slots'; containerType: 'level' | 'department'; containerId: string };

interface ActiveResizeDraft {
  targetType: 'department' | 'level' | 'slot';
  targetId: string;
  containerType?: 'level' | 'department';
  containerId?: string;
  axis: 'both' | 'height';
  widthPx?: number;
  minHeightPx?: number;
}

function makeClientId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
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
  if (Array.isArray(contact.customFields)) {
    for (const field of contact.customFields) {
      if (lines.length >= 4) break;
      const label = field.label?.trim();
      const value = field.value?.trim();
      if (!label && !value) continue;
      lines.push({
        icon: <Tag className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />,
        text: label && value ? `${label}: ${value}` : label || value,
      });
    }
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
      {lines.slice(0, 4).map((item, idx) => (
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
  onSaveOrganigramm,
  onResetOrganigramm,
}) => {
  const isAdmin = isAdminOrHigher(rpUser?.role);
  const [searchQuery, setSearchQuery] = useState('');
  const [showContactsOnTiles, setShowContactsOnTiles] = useState(true);
  const [structureEditMode, setStructureEditMode] = useState(false);
  const [selectedContext, setSelectedContext] = useState<SelectedSlotContext | null>(null);
  const [sectionModal, setSectionModal] = useState<SectionEditModalState | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [structureBusy, setStructureBusy] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteSlot, setConfirmDeleteSlot] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [globalFeedback, setGlobalFeedback] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Edit form state
  const [draftRoleTitle, setDraftRoleTitle] = useState('');
  const [draftName, setDraftName] = useState('');
  const [draftVacant, setDraftVacant] = useState(false);
  const [draftContact, setDraftContact] = useState<OrgContactInfo>({
    ...EMPTY_ORG_CONTACT,
    customFields: [],
  });
  const [syncSameName, setSyncSameName] = useState(true);

  // Zoom, column split, Drag & Drop, and interactive resize state
  const [localZoom, setLocalZoom] = useState<number>(organigramm.layoutSettings?.zoomPercent ?? 100);
  const [draftSidebarPct, setDraftSidebarPct] = useState<number | null>(null);
  const [dragItem, setDragItem] = useState<BfDragPayload | null>(null);
  const [dropTarget, setDropTarget] = useState<BfDropTarget | null>(null);
  const [activeResize, setActiveResize] = useState<ActiveResizeDraft | null>(null);
  const layoutGridRef = useRef<HTMLDivElement | null>(null);
  const organigrammRef = useRef(organigramm);
  organigrammRef.current = organigramm;

  useEffect(() => {
    setLocalZoom(organigramm.layoutSettings?.zoomPercent ?? 100);
  }, [organigramm.layoutSettings?.zoomPercent]);

  const effectiveSidebarPct = draftSidebarPct ?? organigramm.layoutSettings?.sidebarWidthPercent ?? 34;
  const reverseColumns = Boolean(organigramm.layoutSettings?.reverseColumns);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const allSlots = useMemo(() => {
    const list: SelectedSlotContext[] = [];
    for (const lvl of organigramm.hierarchyLevels) {
      for (const s of lvl.slots) {
        list.push({
          slot: s,
          sectionLabel: lvl.title,
          containerType: 'level',
          containerId: lvl.id,
        });
      }
    }
    for (const dept of organigramm.departments) {
      for (const s of dept.slots) {
        list.push({
          slot: s,
          sectionLabel: dept.title,
          containerType: 'department',
          containerId: dept.id,
        });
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
    const customText = (slot.contact.customFields || [])
      .map((f) => `${f.label} ${f.value}`)
      .join(' ');
    const haystack = [
      slot.name,
      slot.roleTitle,
      slot.contact.phone,
      slot.contact.radioCallsign,
      slot.contact.discord,
      slot.contact.email,
      slot.contact.office,
      slot.contact.note,
      customText,
      extraText,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  };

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

  const commitFullOrganigramm = async (next: OrganigrammState, successMessage?: string) => {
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
        window.setTimeout(() => setGlobalFeedback((prev) => (prev === successMessage ? null : prev)), 2500);
      }
      return true;
    } finally {
      setStructureBusy(false);
    }
  };

  const handleZoomChange = (nextZoomRaw: number) => {
    const clamped = Math.round(Math.min(140, Math.max(65, nextZoomRaw)));
    setLocalZoom(clamped);
    if (isAdmin && structureEditMode) {
      const current = organigrammRef.current;
      void commitFullOrganigramm(
        {
          ...current,
          layoutSettings: {
            ...(current.layoutSettings || {}),
            zoomPercent: clamped,
          },
        },
        `Ansichtsgröße auf ${clamped}% gespeichert.`
      );
    }
  };

  const handleToggleReverseColumns = () => {
    if (!isAdmin || !structureEditMode) return;
    const current = organigrammRef.current;
    void commitFullOrganigramm(
      {
        ...current,
        layoutSettings: {
          ...(current.layoutSettings || {}),
          reverseColumns: !current.layoutSettings?.reverseColumns,
        },
      },
      'Spaltenreihenfolge getauscht.'
    );
  };

  const handleResetAllSizes = () => {
    if (!isAdmin || !structureEditMode) return;
    const current = organigrammRef.current;
    setLocalZoom(100);
    setDraftSidebarPct(null);
    const next: OrganigrammState = {
      ...current,
      layoutSettings: { zoomPercent: 100, sidebarWidthPercent: 34, reverseColumns: false },
      hierarchyLevels: current.hierarchyLevels.map((lvl) => ({
        ...lvl,
        widthPx: undefined,
        minHeightPx: undefined,
        slots: lvl.slots.map((s) => ({ ...s, widthPx: undefined, minHeightPx: undefined })),
      })),
      departments: current.departments.map((dept) => ({
        ...dept,
        widthPx: undefined,
        minHeightPx: undefined,
        slots: dept.slots.map((s) => ({ ...s, widthPx: undefined, minHeightPx: undefined })),
      })),
    };
    void commitFullOrganigramm(next, 'Alle Kachel- und Spaltengrößen zurückgesetzt.');
  };

  const handleResetCardSize = (
    targetType: 'department' | 'level' | 'slot',
    targetId: string,
    containerType?: 'level' | 'department',
    containerId?: string
  ) => {
    if (!isAdmin || !structureEditMode) return;
    const current = organigrammRef.current;
    const next: OrganigrammState = {
      ...current,
      departments:
        targetType === 'department'
          ? current.departments.map((d) =>
              d.id === targetId ? { ...d, widthPx: undefined, minHeightPx: undefined } : d
            )
          : targetType === 'slot' && containerType === 'department'
          ? current.departments.map((d) =>
              d.id === containerId
                ? {
                    ...d,
                    slots: d.slots.map((s) =>
                      s.id === targetId ? { ...s, widthPx: undefined, minHeightPx: undefined } : s
                    ),
                  }
                : d
            )
          : current.departments,
      hierarchyLevels:
        targetType === 'level'
          ? current.hierarchyLevels.map((l) =>
              l.id === targetId ? { ...l, widthPx: undefined, minHeightPx: undefined } : l
            )
          : targetType === 'slot' && containerType === 'level'
          ? current.hierarchyLevels.map((l) =>
              l.id === containerId
                ? {
                    ...l,
                    slots: l.slots.map((s) =>
                      s.id === targetId ? { ...s, widthPx: undefined, minHeightPx: undefined } : s
                    ),
                  }
                : l
            )
          : current.hierarchyLevels,
    };
    void commitFullOrganigramm(next, 'Kachelgröße zurückgesetzt.');
  };

  const startResize = (
    e: React.PointerEvent<HTMLElement>,
    opts: {
      targetType: 'department' | 'level' | 'slot';
      targetId: string;
      containerType?: 'level' | 'department';
      containerId?: string;
      axis: 'both' | 'height';
      minWidth?: number;
      maxWidth?: number;
      minHeight?: number;
      maxHeight?: number;
    }
  ) => {
    if (!isAdmin || !structureEditMode) return;
    e.preventDefault();
    e.stopPropagation();

    const targetEl = e.currentTarget.closest('[data-resizable-card]') as HTMLElement | null;
    if (!targetEl) return;

    const zoomFactor = localZoom / 100;
    const rect = targetEl.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const initialW = Math.round(rect.width / zoomFactor);
    const initialH = Math.round(rect.height / zoomFactor);
    const minW = opts.minWidth ?? 240;
    const maxW = opts.maxWidth ?? 1200;
    const minH = opts.minHeight ?? 64;
    const maxH = opts.maxHeight ?? 900;

    let latestW = opts.axis === 'both' ? initialW : undefined;
    let latestH = initialH;

    setActiveResize({
      targetType: opts.targetType,
      targetId: opts.targetId,
      containerType: opts.containerType,
      containerId: opts.containerId,
      axis: opts.axis,
      widthPx: latestW,
      minHeightPx: latestH,
    });

    const onPointerMove = (moveEvent: PointerEvent) => {
      const dx = (moveEvent.clientX - startX) / zoomFactor;
      const dy = (moveEvent.clientY - startY) / zoomFactor;
      if (opts.axis === 'both') {
        latestW = Math.round(Math.min(maxW, Math.max(minW, initialW + dx)));
      }
      latestH = Math.round(Math.min(maxH, Math.max(minH, initialH + dy)));
      setActiveResize({
        targetType: opts.targetType,
        targetId: opts.targetId,
        containerType: opts.containerType,
        containerId: opts.containerId,
        axis: opts.axis,
        widthPx: latestW,
        minHeightPx: latestH,
      });
    };

    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      setActiveResize(null);

      const current = organigrammRef.current;
      const next: OrganigrammState = {
        ...current,
        departments:
          opts.targetType === 'department'
            ? current.departments.map((d) =>
                d.id === opts.targetId
                  ? { ...d, widthPx: latestW, minHeightPx: latestH }
                  : d
              )
            : opts.targetType === 'slot' && opts.containerType === 'department'
            ? current.departments.map((d) =>
                d.id === opts.containerId
                  ? {
                      ...d,
                      slots: d.slots.map((s) =>
                        s.id === opts.targetId
                          ? {
                              ...s,
                              ...(latestW !== undefined ? { widthPx: latestW } : {}),
                              minHeightPx: latestH,
                            }
                          : s
                      ),
                    }
                  : d
              )
            : current.departments,
        hierarchyLevels:
          opts.targetType === 'level'
            ? current.hierarchyLevels.map((l) =>
                l.id === opts.targetId
                  ? { ...l, widthPx: latestW, minHeightPx: latestH }
                  : l
              )
            : opts.targetType === 'slot' && opts.containerType === 'level'
            ? current.hierarchyLevels.map((l) =>
                l.id === opts.containerId
                  ? {
                      ...l,
                      slots: l.slots.map((s) =>
                        s.id === opts.targetId
                          ? {
                              ...s,
                              ...(latestW !== undefined ? { widthPx: latestW } : {}),
                              minHeightPx: latestH,
                            }
                          : s
                      ),
                    }
                  : l
              )
            : current.hierarchyLevels,
      };
      void commitFullOrganigramm(next, 'Größe gespeichert.');
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  const startColumnResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isAdmin || !structureEditMode || !layoutGridRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    const containerRect = layoutGridRef.current.getBoundingClientRect();
    let latestPct = effectiveSidebarPct;

    const onPointerMove = (moveEvent: PointerEvent) => {
      const relX = moveEvent.clientX - containerRect.left;
      const rawPct = reverseColumns
        ? ((containerRect.width - relX) / containerRect.width) * 100
        : (relX / containerRect.width) * 100;
      latestPct = Math.round(Math.min(58, Math.max(22, rawPct)));
      setDraftSidebarPct(latestPct);
    };

    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      setDraftSidebarPct(null);
      const current = organigrammRef.current;
      void commitFullOrganigramm(
        {
          ...current,
          layoutSettings: {
            ...(current.layoutSettings || {}),
            sidebarWidthPercent: latestPct,
          },
        },
        `Spaltenbreite auf ${latestPct}% angepasst.`
      );
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  const clearDragState = () => {
    setDragItem(null);
    setDropTarget(null);
  };

  const handleDropDepartment = (targetDeptId: string) => {
    if (!dragItem || dragItem.kind !== 'department' || dragItem.deptId === targetDeptId) {
      clearDragState();
      return;
    }
    const list = [...organigramm.departments];
    const fromIdx = list.findIndex((d) => d.id === dragItem.deptId);
    const toIdx = list.findIndex((d) => d.id === targetDeptId);
    if (fromIdx === -1 || toIdx === -1) {
      clearDragState();
      return;
    }
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    clearDragState();
    void commitFullOrganigramm({ ...organigramm, departments: list }, 'Sachgebiet verschoben.');
  };

  const handleDropLevel = (targetLevelId: string) => {
    if (!dragItem || dragItem.kind !== 'level' || dragItem.levelId === targetLevelId) {
      clearDragState();
      return;
    }
    const list = [...organigramm.hierarchyLevels];
    const fromIdx = list.findIndex((l) => l.id === dragItem.levelId);
    const toIdx = list.findIndex((l) => l.id === targetLevelId);
    if (fromIdx === -1 || toIdx === -1) {
      clearDragState();
      return;
    }
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    clearDragState();
    void commitFullOrganigramm({ ...organigramm, hierarchyLevels: list }, 'Ebene verschoben.');
  };

  const handleDropSlot = (
    targetContainerType: 'level' | 'department',
    targetContainerId: string,
    targetSlotId?: string
  ) => {
    if (!dragItem || dragItem.kind !== 'slot') {
      clearDragState();
      return;
    }
    if (
      targetSlotId &&
      dragItem.slotId === targetSlotId &&
      dragItem.fromType === targetContainerType &&
      dragItem.fromContainerId === targetContainerId
    ) {
      clearDragState();
      return;
    }

    let movedSlot: OrgSlot | null = null;
    const stripSlot = (slots: OrgSlot[]) => {
      const idx = slots.findIndex((s) => s.id === dragItem.slotId);
      if (idx === -1) return slots;
      const copy = [...slots];
      [movedSlot] = copy.splice(idx, 1);
      return copy;
    };

    let nextLevels = organigramm.hierarchyLevels.map((lvl) =>
      dragItem.fromType === 'level' && lvl.id === dragItem.fromContainerId
        ? { ...lvl, slots: stripSlot(lvl.slots) }
        : lvl
    );
    let nextDepartments = organigramm.departments.map((dept) =>
      dragItem.fromType === 'department' && dept.id === dragItem.fromContainerId
        ? { ...dept, slots: stripSlot(dept.slots) }
        : dept
    );

    if (!movedSlot) {
      clearDragState();
      return;
    }
    const slotToInsert = movedSlot;

    const insertSlot = (slots: OrgSlot[]) => {
      const copy = [...slots];
      if (targetSlotId) {
        const idx = copy.findIndex((s) => s.id === targetSlotId);
        if (idx !== -1) {
          copy.splice(idx, 0, slotToInsert);
          return copy;
        }
      }
      copy.push(slotToInsert);
      return copy;
    };

    if (targetContainerType === 'level') {
      nextLevels = nextLevels.map((lvl) =>
        lvl.id === targetContainerId ? { ...lvl, slots: insertSlot(lvl.slots) } : lvl
      );
    } else {
      nextDepartments = nextDepartments.map((dept) =>
        dept.id === targetContainerId ? { ...dept, slots: insertSlot(dept.slots) } : dept
      );
    }

    clearDragState();
    void commitFullOrganigramm(
      { ...organigramm, hierarchyLevels: nextLevels, departments: nextDepartments },
      'Position per Drag & Drop verschoben.'
    );
  };

  const getEffectiveCardSize = (
    targetType: 'department' | 'level' | 'slot',
    targetId: string,
    storedWidth?: number,
    storedMinHeight?: number
  ) => {
    if (
      activeResize &&
      activeResize.targetType === targetType &&
      activeResize.targetId === targetId
    ) {
      return {
        widthPx: activeResize.widthPx ?? storedWidth,
        minHeightPx: activeResize.minHeightPx ?? storedMinHeight,
        isResizing: true,
      };
    }
    return { widthPx: storedWidth, minHeightPx: storedMinHeight, isResizing: false };
  };

  const openSlotModal = (
    slot: OrgSlot,
    sectionLabel: string,
    containerType: 'level' | 'department',
    containerId: string,
    startInEdit = false
  ) => {
    setSelectedContext({ slot, sectionLabel, containerType, containerId });
    setDraftRoleTitle(slot.roleTitle);
    setDraftName(slot.vacant ? '' : slot.name);
    setDraftVacant(slot.vacant);
    setDraftContact({
      ...EMPTY_ORG_CONTACT,
      ...slot.contact,
      customFields: Array.isArray(slot.contact.customFields)
        ? slot.contact.customFields.map((f) => ({ ...f }))
        : [],
    });
    setSyncSameName(true);
    setFeedbackError(null);
    setConfirmDeleteSlot(false);
    setIsEditing(Boolean(startInEdit && isAdmin));
  };

  const closeModal = () => {
    setSelectedContext(null);
    setIsEditing(false);
    setConfirmDeleteSlot(false);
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

  const handleAddCustomField = () => {
    setDraftContact((prev) => ({
      ...prev,
      customFields: [
        ...(prev.customFields || []),
        { id: makeClientId('cf'), label: '', value: '' },
      ],
    }));
  };

  const handleUpdateCustomField = (
    id: string,
    key: 'label' | 'value',
    nextVal: string
  ) => {
    setDraftContact((prev) => ({
      ...prev,
      customFields: (prev.customFields || []).map((f) =>
        f.id === id ? { ...f, [key]: nextVal } : f
      ),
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
      setFeedbackError('Bitte einen vollständigen Namen angeben oder Position als unbesetzt markieren.');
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
      const result = await onUpdateSlot(activeSelected.slot.id, {
        roleTitle: draftRoleTitle.trim() || activeSelected.slot.roleTitle,
        name: draftVacant ? 'Aktuell Unbesetzt' : draftName.trim(),
        vacant: draftVacant,
        contact: draftVacant
          ? { ...EMPTY_ORG_CONTACT, customFields: [] }
          : { ...draftContact, customFields: cleanedCustomFields },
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

  const handleDeleteSlot = async (
    containerType: 'level' | 'department',
    containerId: string,
    slotId: string
  ) => {
    if (!isAdmin) return;
    const next: OrganigrammState = {
      ...organigramm,
      hierarchyLevels:
        containerType === 'level'
          ? organigramm.hierarchyLevels.map((lvl) =>
              lvl.id === containerId
                ? { ...lvl, slots: lvl.slots.filter((s) => s.id !== slotId) }
                : lvl
            )
          : organigramm.hierarchyLevels,
      departments:
        containerType === 'department'
          ? organigramm.departments.map((dept) =>
              dept.id === containerId
                ? { ...dept, slots: dept.slots.filter((s) => s.id !== slotId) }
                : dept
            )
          : organigramm.departments,
    };
    const ok = await commitFullOrganigramm(next, 'Position entfernt.');
    if (ok && selectedContext?.slot.id === slotId) {
      closeModal();
    }
  };

  const handleAddSlotToContainer = async (
    containerType: 'level' | 'department',
    containerId: string,
    defaultRoleTitle: string,
    sectionLabel: string
  ) => {
    if (!isAdmin) return;
    const newSlot: OrgSlot = {
      id: makeClientId('slot'),
      roleTitle: defaultRoleTitle || 'Neue Position',
      name: 'Aktuell Unbesetzt',
      vacant: true,
      contact: { ...EMPTY_ORG_CONTACT, customFields: [] },
    };
    const next: OrganigrammState = {
      ...organigramm,
      hierarchyLevels:
        containerType === 'level'
          ? organigramm.hierarchyLevels.map((lvl) =>
              lvl.id === containerId ? { ...lvl, slots: [...lvl.slots, newSlot] } : lvl
            )
          : organigramm.hierarchyLevels,
      departments:
        containerType === 'department'
          ? organigramm.departments.map((dept) =>
              dept.id === containerId ? { ...dept, slots: [...dept.slots, newSlot] } : dept
            )
          : organigramm.departments,
    };
    const ok = await commitFullOrganigramm(next);
    if (ok) {
      openSlotModal(newSlot, sectionLabel, containerType, containerId, true);
    }
  };

  const handleMoveSlot = async (
    containerType: 'level' | 'department',
    containerId: string,
    slotIndex: number,
    direction: -1 | 1
  ) => {
    if (!isAdmin) return;
    const reorder = (slots: OrgSlot[]) => {
      const target = slotIndex + direction;
      if (target < 0 || target >= slots.length) return slots;
      const copy = [...slots];
      [copy[slotIndex], copy[target]] = [copy[target], copy[slotIndex]];
      return copy;
    };
    const next: OrganigrammState = {
      ...organigramm,
      hierarchyLevels:
        containerType === 'level'
          ? organigramm.hierarchyLevels.map((lvl) =>
              lvl.id === containerId ? { ...lvl, slots: reorder(lvl.slots) } : lvl
            )
          : organigramm.hierarchyLevels,
      departments:
        containerType === 'department'
          ? organigramm.departments.map((dept) =>
              dept.id === containerId ? { ...dept, slots: reorder(dept.slots) } : dept
            )
          : organigramm.departments,
    };
    await commitFullOrganigramm(next);
  };

  const handleMoveDepartment = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= organigramm.departments.length) return;
    const copy = [...organigramm.departments];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    await commitFullOrganigramm({ ...organigramm, departments: copy });
  };

  const handleDeleteDepartment = async (deptId: string) => {
    const next: OrganigrammState = {
      ...organigramm,
      departments: organigramm.departments.filter((d) => d.id !== deptId),
    };
    await commitFullOrganigramm(next, 'Sachgebiet gelöscht.');
  };

  const handleMoveLevel = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= organigramm.hierarchyLevels.length) return;
    const copy = [...organigramm.hierarchyLevels];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    await commitFullOrganigramm({ ...organigramm, hierarchyLevels: copy });
  };

  const handleDeleteLevel = async (levelId: string) => {
    const next: OrganigrammState = {
      ...organigramm,
      hierarchyLevels: organigramm.hierarchyLevels.filter((l) => l.id !== levelId),
    };
    await commitFullOrganigramm(next, 'Ebene gelöscht.');
  };

  const handleSaveSectionModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sectionModal || !isAdmin) return;

    if (sectionModal.kind === 'orgTitle') {
      const nextTitle = sectionModal.organizationTitle.trim() || organigramm.organizationTitle;
      const ok = await commitFullOrganigramm(
        { ...organigramm, organizationTitle: nextTitle },
        'Organisationstitel aktualisiert.'
      );
      if (ok) setSectionModal(null);
      return;
    }

    if (sectionModal.kind === 'department') {
      const code = sectionModal.code.trim() || 'SG';
      const title = sectionModal.title.trim() || code;
      const description = sectionModal.description.trim();
      let departments: OrgDepartment[];
      if (sectionModal.isNew) {
        const newDept: OrgDepartment = {
          id: makeClientId('dept'),
          code,
          title,
          description,
          slots: [
            {
              id: makeClientId('slot'),
              roleTitle: `Leitung ${code}`,
              name: 'Aktuell Unbesetzt',
              vacant: true,
              contact: { ...EMPTY_ORG_CONTACT, customFields: [] },
            },
          ],
        };
        departments = [...organigramm.departments, newDept];
      } else {
        departments = organigramm.departments.map((d) =>
          d.id === sectionModal.id ? { ...d, code, title, description } : d
        );
      }
      const ok = await commitFullOrganigramm(
        { ...organigramm, departments },
        sectionModal.isNew ? 'Neues Sachgebiet angelegt.' : 'Sachgebiet gespeichert.'
      );
      if (ok) setSectionModal(null);
      return;
    }

    if (sectionModal.kind === 'level') {
      const title = sectionModal.title.trim() || 'Neue Ebene';
      let hierarchyLevels: OrgHierarchyLevel[];
      if (sectionModal.isNew) {
        const newLevel: OrgHierarchyLevel = {
          id: makeClientId('level'),
          title,
          layout: sectionModal.layout,
          slots: [
            {
              id: makeClientId('slot'),
              roleTitle: title,
              name: 'Aktuell Unbesetzt',
              vacant: true,
              contact: { ...EMPTY_ORG_CONTACT, customFields: [] },
            },
          ],
        };
        hierarchyLevels = [...organigramm.hierarchyLevels, newLevel];
      } else {
        hierarchyLevels = organigramm.hierarchyLevels.map((l) =>
          l.id === sectionModal.id ? { ...l, title, layout: sectionModal.layout } : l
        );
      }
      const ok = await commitFullOrganigramm(
        { ...organigramm, hierarchyLevels },
        sectionModal.isNew ? 'Neue Ebene angelegt.' : 'Ebene gespeichert.'
      );
      if (ok) setSectionModal(null);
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
              <span className="text-red-600 dark:text-red-400 font-semibold">
                {organigramm.organizationTitle}
              </span>
              {isAdmin && structureEditMode && (
                <button
                  type="button"
                  onClick={() =>
                    setSectionModal({
                      kind: 'orgTitle',
                      organizationTitle: organigramm.organizationTitle,
                    })
                  }
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-amber-500/50 bg-amber-50 dark:bg-amber-950/50 text-[10px] font-semibold text-amber-800 dark:text-amber-300"
                >
                  <Edit3 className="w-2.5 h-2.5" />
                  Titel ändern
                </button>
              )}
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
              Organigramm &amp; Ansprechpartner
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
              Strukturierte Übersicht über die Amtsleitung, den Höheren Dienst sowie alle
              Sachgebiete. Klicke auf eine Kachel, um Kontaktdaten anzuzeigen
              {isAdmin
                ? ' – oder aktiviere „Organigramm bearbeiten“, um Ebenen, Sachgebiete, Positionen und eigene Felder frei hinzuzufügen oder zu ändern.'
                : '.'}
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setStructureEditMode((v) => !v)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  structureEditMode
                    ? 'border-emerald-500 bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
                    : 'border-red-600/80 bg-red-700 hover:bg-red-600 text-white shadow-sm'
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

        {/* Active Edit Mode Toolbar */}
        {isAdmin && structureEditMode && (
          <div className="no-print mt-4 rounded-lg border border-amber-400/60 bg-amber-50 dark:bg-amber-950/35 px-4 py-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-amber-900 dark:text-amber-200">
                <strong>Bearbeitungsmodus aktiv:</strong> Ziehe Sachgebiete, Ebenen und Positionen
                per <strong>Drag &amp; Drop</strong> (auch zwischen Bereichen) und passe jede Kachel
                oder die Spaltenbreite direkt am <strong>Größen-Griff</strong> an.
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={structureBusy}
                  onClick={() =>
                    setSectionModal({
                      kind: 'department',
                      isNew: true,
                      id: '',
                      code: `SG ${organigramm.departments.length + 1} BF`,
                      title: `SG ${organigramm.departments.length + 1} BF · Neuer Bereich`,
                      description: '',
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-600 text-xs font-semibold text-white transition-colors disabled:opacity-50"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>Neues Sachgebiet</span>
                </button>
                <button
                  type="button"
                  disabled={structureBusy}
                  onClick={() =>
                    setSectionModal({
                      kind: 'level',
                      isNew: true,
                      id: '',
                      title: 'Neue Führungsebene',
                      layout: 'pair',
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-amber-500 hover:bg-slate-800 dark:hover:bg-amber-400 text-xs font-semibold text-white dark:text-slate-950 transition-colors disabled:opacity-50"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Neue Ebene</span>
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-amber-300/60 dark:border-amber-800/60 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 text-amber-950 dark:text-amber-100 font-medium">
                  <span>Spaltenbreite Sachgebiete:</span>
                  <input
                    type="range"
                    min={22}
                    max={58}
                    value={effectiveSidebarPct}
                    onChange={(e) => setDraftSidebarPct(Number(e.target.value))}
                    onPointerUp={(e) => {
                      const val = Number((e.target as HTMLInputElement).value);
                      setDraftSidebarPct(null);
                      const current = organigrammRef.current;
                      void commitFullOrganigramm(
                        {
                          ...current,
                          layoutSettings: {
                            ...(current.layoutSettings || {}),
                            sidebarWidthPercent: val,
                          },
                        },
                        `Spaltenbreite auf ${val}% gespeichert.`
                      );
                    }}
                    className="w-28 accent-red-700 cursor-pointer"
                  />
                  <span className="font-mono text-[11px] tabular-nums w-9">
                    {effectiveSidebarPct}%
                  </span>
                </label>

                <button
                  type="button"
                  disabled={structureBusy}
                  onClick={handleToggleReverseColumns}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-amber-400/70 dark:border-amber-700 bg-white/80 dark:bg-slate-900/80 text-amber-950 dark:text-amber-100 hover:bg-white dark:hover:bg-slate-900 font-medium"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span>Spalten tauschen</span>
                </button>
              </div>

              <button
                type="button"
                disabled={structureBusy}
                onClick={handleResetAllSizes}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-amber-400/70 dark:border-amber-700 bg-white/80 dark:bg-slate-900/80 text-amber-950 dark:text-amber-100 hover:bg-white dark:hover:bg-slate-900 font-medium"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Alle Größen zurücksetzen</span>
              </button>
            </div>
          </div>
        )}

        {globalFeedback && (
          <div className="no-print mt-3 rounded-lg border border-emerald-400/50 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 text-xs text-emerald-800 dark:text-emerald-200">
            {globalFeedback}
          </div>
        )}

        {/* Search & Zoom bar */}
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

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
            {/* Zoom / Darstellungsgröße */}
            <div
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-1.5 py-1"
              title={
                isAdmin && structureEditMode
                  ? 'Größe für alle Benutzer anpassen'
                  : 'Ansichtsgröße anpassen'
              }
            >
              <button
                type="button"
                onClick={() => handleZoomChange(localZoom - 5)}
                disabled={localZoom <= 65}
                aria-label="Verkleinern"
                className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-35"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleZoomChange(100)}
                className="px-1.5 py-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums min-w-[44px] text-center"
                title="Auf 100% zurücksetzen"
              >
                {localZoom}%
              </button>
              <button
                type="button"
                onClick={() => handleZoomChange(localZoom + 5)}
                disabled={localZoom >= 140}
                aria-label="Vergrößern"
                className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-35"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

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
                    <span className="text-amber-800 dark:text-amber-300">
                      Standard wiederherstellen?
                    </span>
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
        <div className="overflow-x-auto pb-2">
          <div
            ref={layoutGridRef}
            style={localZoom !== 100 ? { zoom: localZoom / 100 } : undefined}
            className="flex flex-col xl:flex-row gap-6 items-start"
          >
            {/* SPALTE: Sachgebiete */}
            <section
              style={{ flexBasis: `${effectiveSidebarPct}%` }}
              className={`w-full xl:w-auto xl:shrink-0 space-y-5 ${
                reverseColumns ? 'order-2 xl:order-3' : 'order-2 xl:order-1'
              }`}
            >
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2 gap-2">
                <h2 className="font-display text-sm font-semibold text-slate-800 dark:text-slate-200 tracking-wide">
                  Sachgebiete ({organigramm.departments.length})
                </h2>
                {isAdmin && structureEditMode ? (
                  <button
                    type="button"
                    disabled={structureBusy}
                    onClick={() =>
                      setSectionModal({
                        kind: 'department',
                        isNew: true,
                        id: '',
                        code: `SG ${organigramm.departments.length + 1} BF`,
                        title: `SG ${organigramm.departments.length + 1} BF · Neuer Bereich`,
                        description: '',
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-700 hover:bg-red-600 text-[11px] font-semibold text-white"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Sachgebiet</span>
                  </button>
                ) : (
                  <span className="text-[11px] font-mono text-slate-500">
                    {organigramm.departments.map((d) => d.code).join(' · ') || 'Keine'}
                  </span>
                )}
              </div>

              <div className="space-y-5">
                {organigramm.departments.map((dept, deptIdx) => {
                  const deptMatches =
                    !normalizedQuery ||
                    dept.title.toLowerCase().includes(normalizedQuery) ||
                    dept.code.toLowerCase().includes(normalizedQuery) ||
                    dept.description.toLowerCase().includes(normalizedQuery) ||
                    dept.slots.some((s) => slotMatchesQuery(s, dept.title));

                  const canDrag = isAdmin && structureEditMode && !activeResize;
                  const isDeptDragged =
                    dragItem?.kind === 'department' && dragItem.deptId === dept.id;
                  const isDeptDropTarget =
                    dropTarget?.kind === 'department' && dropTarget.deptId === dept.id;
                  const isDeptSlotsDropTarget =
                    dropTarget?.kind === 'container-slots' &&
                    dropTarget.containerType === 'department' &&
                    dropTarget.containerId === dept.id;
                  const deptSize = getEffectiveCardSize(
                    'department',
                    dept.id,
                    dept.widthPx,
                    dept.minHeightPx
                  );
                  const hasCustomDeptSize = Boolean(dept.widthPx || dept.minHeightPx);

                  return (
                    <article
                      key={dept.id}
                      data-resizable-card="true"
                      draggable={canDrag}
                      onDragStart={(e) => {
                        if (!canDrag) return;
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', `dept:${dept.id}`);
                        setDragItem({ kind: 'department', deptId: dept.id });
                      }}
                      onDragEnd={clearDragState}
                      onDragOver={(e) => {
                        if (!isAdmin || !structureEditMode || !dragItem) return;
                        if (dragItem.kind === 'department' && dragItem.deptId !== dept.id) {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          setDropTarget({ kind: 'department', deptId: dept.id });
                        } else if (dragItem.kind === 'slot') {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          setDropTarget({
                            kind: 'container-slots',
                            containerType: 'department',
                            containerId: dept.id,
                          });
                        }
                      }}
                      onDrop={(e) => {
                        if (!isAdmin || !structureEditMode || !dragItem) return;
                        e.preventDefault();
                        e.stopPropagation();
                        if (dragItem.kind === 'department') {
                          handleDropDepartment(dept.id);
                        } else if (dragItem.kind === 'slot') {
                          handleDropSlot('department', dept.id);
                        }
                      }}
                      style={{
                        ...(deptSize.widthPx ? { width: `${deptSize.widthPx}px`, maxWidth: '100%' } : {}),
                        ...(deptSize.minHeightPx ? { minHeight: `${deptSize.minHeightPx}px` } : {}),
                      }}
                      className={`relative flex flex-col rounded-xl border bg-white dark:bg-slate-900 overflow-hidden transition-all ${
                        isDeptDropTarget || isDeptSlotsDropTarget
                          ? 'border-amber-500 ring-2 ring-amber-400/80 shadow-md'
                          : 'border-slate-200 dark:border-slate-800'
                      } ${isDeptDragged ? 'opacity-45 scale-[0.99]' : deptMatches ? 'opacity-100' : 'opacity-30'}`}
                    >
                      {/* Sachgebiet Header */}
                      <div
                        className={`bg-gradient-to-b from-red-900 to-red-950 border-b border-red-800/70 px-4 py-3 flex items-start justify-between gap-2 ${
                          canDrag ? 'cursor-grab active:cursor-grabbing' : ''
                        }`}
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          {isAdmin && structureEditMode && (
                            <GripVertical
                              className="no-print w-4 h-4 text-red-200/80 shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                          )}
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-white leading-snug">
                              {dept.title}
                            </h3>
                            {dept.description && (
                              <p className="text-[11px] text-red-100/80 mt-0.5 leading-snug">
                                {dept.description}
                              </p>
                            )}
                          </div>
                        </div>
                        {isAdmin && structureEditMode && (
                          <div className="no-print flex items-center gap-1 shrink-0">
                            {hasCustomDeptSize && (
                              <button
                                type="button"
                                disabled={structureBusy}
                                onClick={() => handleResetCardSize('department', dept.id)}
                                title="Kachelgröße zurücksetzen"
                                className="p-1 rounded text-amber-200 hover:bg-white/15"
                              >
                                <RotateCcw className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={structureBusy || deptIdx === 0}
                              onClick={() => void handleMoveDepartment(deptIdx, -1)}
                              title="Nach oben verschieben"
                              className="p-1 rounded text-red-100 hover:bg-white/15 disabled:opacity-30"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={
                                structureBusy || deptIdx === organigramm.departments.length - 1
                              }
                              onClick={() => void handleMoveDepartment(deptIdx, 1)}
                              title="Nach unten verschieben"
                              className="p-1 rounded text-red-100 hover:bg-white/15 disabled:opacity-30"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setSectionModal({
                                  kind: 'department',
                                  isNew: false,
                                  id: dept.id,
                                  code: dept.code,
                                  title: dept.title,
                                  description: dept.description,
                                })
                              }
                              title="Sachgebiet umbenennen / Beschreibung bearbeiten"
                              className="p-1 rounded text-red-100 hover:bg-white/15"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={structureBusy}
                              onClick={() => void handleDeleteDepartment(dept.id)}
                              title="Sachgebiet löschen"
                              className="p-1 rounded text-rose-200 hover:bg-red-700/80 hover:text-white"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Positionen */}
                      <div className="flex-1 divide-y divide-slate-200 dark:divide-slate-800">
                        {dept.slots.length === 0 && isAdmin && structureEditMode && (
                          <div className="px-4 py-4 text-center text-[11px] text-slate-500 border-dashed border-slate-300 dark:border-slate-700">
                            Position hierher ziehen oder unten neu hinzufügen
                          </div>
                        )}
                        {dept.slots.map((slot, slotIdx) => {
                          const isMatch = slotMatchesQuery(slot, `${dept.title} ${dept.code}`);
                          const hasContact = hasAnyContactData(slot.contact);
                          const isSlotDragged =
                            dragItem?.kind === 'slot' && dragItem.slotId === slot.id;
                          const isSlotDropTarget =
                            dropTarget?.kind === 'slot' && dropTarget.slotId === slot.id;
                          const slotSize = getEffectiveCardSize(
                            'slot',
                            slot.id,
                            slot.widthPx,
                            slot.minHeightPx
                          );

                          return (
                            <div
                              key={slot.id}
                              data-resizable-card="true"
                              draggable={canDrag}
                              onDragStart={(e) => {
                                if (!canDrag) return;
                                e.stopPropagation();
                                e.dataTransfer.effectAllowed = 'move';
                                e.dataTransfer.setData('text/plain', `slot:${slot.id}`);
                                setDragItem({
                                  kind: 'slot',
                                  slotId: slot.id,
                                  fromType: 'department',
                                  fromContainerId: dept.id,
                                });
                              }}
                              onDragEnd={clearDragState}
                              onDragOver={(e) => {
                                if (!isAdmin || !structureEditMode || dragItem?.kind !== 'slot')
                                  return;
                                if (dragItem.slotId === slot.id) return;
                                e.preventDefault();
                                e.stopPropagation();
                                e.dataTransfer.dropEffect = 'move';
                                setDropTarget({
                                  kind: 'slot',
                                  containerType: 'department',
                                  containerId: dept.id,
                                  slotId: slot.id,
                                });
                              }}
                              onDrop={(e) => {
                                if (!isAdmin || !structureEditMode || dragItem?.kind !== 'slot')
                                  return;
                                e.preventDefault();
                                e.stopPropagation();
                                handleDropSlot('department', dept.id, slot.id);
                              }}
                              style={
                                slotSize.minHeightPx
                                  ? { minHeight: `${slotSize.minHeightPx}px` }
                                  : undefined
                              }
                              className={`group relative px-4 py-3.5 transition-all hover:bg-slate-200/60 dark:hover:bg-slate-800/60 ${
                                isSlotDropTarget
                                  ? 'bg-amber-50/90 dark:bg-amber-950/50 ring-2 ring-inset ring-amber-500'
                                  : ''
                              } ${isSlotDragged ? 'opacity-40' : normalizedQuery && !isMatch ? 'opacity-40' : ''}`}
                            >
                              <div className="flex items-start gap-2">
                                {isAdmin && structureEditMode && (
                                  <GripVertical
                                    className="no-print w-3.5 h-3.5 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 shrink-0 mt-1 cursor-grab active:cursor-grabbing"
                                    aria-hidden="true"
                                  />
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    openSlotModal(slot, dept.title, 'department', dept.id, false)
                                  }
                                  className="w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 rounded"
                                >
                                  <div className="flex items-start justify-between gap-2 pr-14">
                                    <div className="min-w-0">
                                      <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                                        {slot.roleTitle}
                                      </div>
                                      <div
                                        className={`text-sm font-semibold mt-0.5 ${
                                          slot.vacant
                                            ? 'text-slate-500 italic'
                                            : 'text-slate-900 dark:text-white group-hover:text-red-700 dark:group-hover:text-red-200 transition-colors'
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
                              </div>

                              {isAdmin && (
                                <div className="no-print absolute top-2.5 right-2.5 flex items-center gap-0.5">
                                  {structureEditMode && (
                                    <>
                                      {slot.minHeightPx && (
                                        <button
                                          type="button"
                                          disabled={structureBusy}
                                          onClick={() =>
                                            handleResetCardSize(
                                              'slot',
                                              slot.id,
                                              'department',
                                              dept.id
                                            )
                                          }
                                          title="Höhe zurücksetzen"
                                          className="p-1 rounded text-amber-600 dark:text-amber-400 hover:bg-slate-200 dark:hover:bg-slate-700"
                                        >
                                          <RotateCcw className="w-3 h-3" />
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        disabled={structureBusy || slotIdx === 0}
                                        onClick={() =>
                                          void handleMoveSlot('department', dept.id, slotIdx, -1)
                                        }
                                        title="Position nach oben"
                                        className="p-1 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30"
                                      >
                                        <ArrowUp className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={
                                          structureBusy || slotIdx === dept.slots.length - 1
                                        }
                                        onClick={() =>
                                          void handleMoveSlot('department', dept.id, slotIdx, 1)
                                        }
                                        title="Position nach unten"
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
                                      openSlotModal(slot, dept.title, 'department', dept.id, true);
                                    }}
                                    title="Position & Kontaktdaten bearbeiten"
                                    aria-label={`${slot.roleTitle} bearbeiten`}
                                    className="p-1.5 rounded-md text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-300/80 dark:hover:bg-slate-700/80 transition-colors"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  {structureEditMode && (
                                    <button
                                      type="button"
                                      disabled={structureBusy}
                                      onClick={() =>
                                        void handleDeleteSlot('department', dept.id, slot.id)
                                      }
                                      title="Position löschen"
                                      className="p-1.5 rounded-md text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/60"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              )}

                              {isAdmin && structureEditMode && (
                                <div
                                  draggable={false}
                                  onMouseDown={(e) => e.stopPropagation()}
                                  onPointerDown={(e) =>
                                    startResize(e, {
                                      targetType: 'slot',
                                      targetId: slot.id,
                                      containerType: 'department',
                                      containerId: dept.id,
                                      axis: 'height',
                                      minHeight: 56,
                                      maxHeight: 500,
                                    })
                                  }
                                  title="Ziehen, um Höhe anzupassen"
                                  className="no-print absolute bottom-0 inset-x-6 h-2 cursor-ns-resize flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                                >
                                  <span className="w-10 h-1 rounded-full bg-amber-500/80" />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {isAdmin && structureEditMode && (
                        <div className="no-print border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 px-3 py-2 pr-8">
                          <button
                            type="button"
                            disabled={structureBusy}
                            onClick={() =>
                              void handleAddSlotToContainer(
                                'department',
                                dept.id,
                                `Mitarbeiter ${dept.code}`,
                                dept.title
                              )
                            }
                            className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg border border-dashed border-red-400/70 dark:border-red-700/70 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Neues Feld / Position hinzufügen</span>
                          </button>
                        </div>
                      )}

                      {isAdmin && structureEditMode && (
                        <button
                          type="button"
                          draggable={false}
                          onMouseDown={(e) => e.stopPropagation()}
                          onPointerDown={(e) =>
                            startResize(e, {
                              targetType: 'department',
                              targetId: dept.id,
                              axis: 'both',
                              minWidth: 240,
                              maxWidth: 1000,
                              minHeight: 110,
                              maxHeight: 900,
                            })
                          }
                          title="Ecke ziehen, um Breite & Höhe des Sachgebiets anzupassen"
                          aria-label="Sachgebiet Größe ändern"
                          className="no-print absolute bottom-0 right-0 w-6 h-6 cursor-nwse-resize flex items-end justify-end p-1 text-amber-600 dark:text-amber-400 hover:text-red-600"
                        >
                          <svg className="w-3.5 h-3.5" viewBox="0 0 12 12" fill="none">
                            <path
                              d="M11 1L1 11M11 5.5L5.5 11M11 9.5L9.5 11"
                              stroke="currentColor"
                              strokeWidth="1.6"
                              strokeLinecap="round"
                            />
                          </svg>
                        </button>
                      )}

                      {deptSize.isResizing && (
                        <div className="no-print pointer-events-none absolute bottom-2 left-2 rounded bg-slate-900/90 text-white text-[10px] font-mono px-2 py-0.5">
                          {deptSize.widthPx ?? 'Auto'} × {deptSize.minHeightPx ?? 'Auto'} px
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>

            {/* INTERAKTIVER SPALTENTRENNER (Desktop Edit Mode) */}
            {isAdmin && structureEditMode && (
              <div
                onPointerDown={startColumnResize}
                title="Ziehen, um Spaltenbreite zwischen Sachgebieten und Amtsleitung anzupassen"
                className="no-print hidden xl:flex order-2 self-stretch w-3 -mx-2 cursor-col-resize items-center justify-center group select-none"
              >
                <div className="w-1 h-full min-h-[240px] rounded-full bg-slate-200 dark:bg-slate-800 group-hover:bg-amber-500 transition-colors flex items-center justify-center">
                  <div className="w-3.5 h-10 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 group-hover:border-amber-500 flex items-center justify-center shadow-sm">
                    <GripVertical className="w-3 h-3 text-slate-400 group-hover:text-amber-600" />
                  </div>
                </div>
              </div>
            )}

            {/* SPALTE: Amtsleitung & Höherer Dienst */}
            <section
              className={`w-full xl:flex-1 min-w-0 space-y-5 ${
                reverseColumns ? 'order-1 xl:order-1' : 'order-1 xl:order-3'
              }`}
            >
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2 gap-2">
                <h2 className="font-display text-sm font-semibold text-slate-800 dark:text-slate-200 tracking-wide">
                  Amtsleitung &amp; Höherer Dienst
                </h2>
                {isAdmin && structureEditMode ? (
                  <button
                    type="button"
                    disabled={structureBusy}
                    onClick={() =>
                      setSectionModal({
                        kind: 'level',
                        isNew: true,
                        id: '',
                        title: 'Neue Führungsebene',
                        layout: 'pair',
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-700 hover:bg-red-600 text-[11px] font-semibold text-white"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Neue Ebene</span>
                  </button>
                ) : (
                  <span className="text-[11px] font-mono text-slate-500">
                    Führungsebene · {organigramm.organizationTitle}
                  </span>
                )}
              </div>

              <div className="flex flex-col items-center">
                {organigramm.hierarchyLevels.map((level, levelIdx) => {
                  const isLast = levelIdx === organigramm.hierarchyLevels.length - 1;
                  const canDrag = isAdmin && structureEditMode && !activeResize;
                  const isLevelDragged =
                    dragItem?.kind === 'level' && dragItem.levelId === level.id;
                  const isLevelDropTarget =
                    dropTarget?.kind === 'level' && dropTarget.levelId === level.id;
                  const isLevelSlotsDropTarget =
                    dropTarget?.kind === 'container-slots' &&
                    dropTarget.containerType === 'level' &&
                    dropTarget.containerId === level.id;
                  const levelSize = getEffectiveCardSize(
                    'level',
                    level.id,
                    level.widthPx,
                    level.minHeightPx
                  );
                  const hasCustomLevelSize = Boolean(level.widthPx || level.minHeightPx);

                  if (level.layout === 'split') {
                    return (
                      <div
                        key={level.id}
                        data-resizable-card="true"
                        draggable={canDrag}
                        onDragStart={(e) => {
                          if (!canDrag) return;
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', `level:${level.id}`);
                          setDragItem({ kind: 'level', levelId: level.id });
                        }}
                        onDragEnd={clearDragState}
                        onDragOver={(e) => {
                          if (!isAdmin || !structureEditMode || !dragItem) return;
                          if (dragItem.kind === 'level' && dragItem.levelId !== level.id) {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            setDropTarget({ kind: 'level', levelId: level.id });
                          } else if (dragItem.kind === 'slot') {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            setDropTarget({
                              kind: 'container-slots',
                              containerType: 'level',
                              containerId: level.id,
                            });
                          }
                        }}
                        onDrop={(e) => {
                          if (!isAdmin || !structureEditMode || !dragItem) return;
                          e.preventDefault();
                          e.stopPropagation();
                          if (dragItem.kind === 'level') {
                            handleDropLevel(level.id);
                          } else if (dragItem.kind === 'slot') {
                            handleDropSlot('level', level.id);
                          }
                        }}
                        style={
                          levelSize.widthPx
                            ? { width: `${levelSize.widthPx}px`, maxWidth: '100%' }
                            : undefined
                        }
                        className={`relative w-full ${levelSize.widthPx ? '' : 'max-w-2xl'} rounded-xl transition-all ${
                          isLevelDropTarget || isLevelSlotsDropTarget
                            ? 'ring-2 ring-amber-400/90 bg-amber-50/40 dark:bg-amber-950/20 p-1 -m-1'
                            : ''
                        } ${isLevelDragged ? 'opacity-45 scale-[0.99]' : ''}`}
                      >
                        {isAdmin && structureEditMode && (
                          <div
                            className={`no-print mb-2 flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900 px-3 py-1.5 text-[11px] ${
                              canDrag ? 'cursor-grab active:cursor-grabbing' : ''
                            }`}
                          >
                            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
                              <GripVertical className="w-3.5 h-3.5 text-slate-400" />
                              <span>Ebene: {level.title} (Getrennte Kacheln)</span>
                            </span>
                            <div className="flex items-center gap-1">
                              {hasCustomLevelSize && (
                                <button
                                  type="button"
                                  disabled={structureBusy}
                                  onClick={() => handleResetCardSize('level', level.id)}
                                  title="Ebenengröße zurücksetzen"
                                  className="p-1 rounded text-amber-600 dark:text-amber-400 hover:bg-slate-200 dark:hover:bg-slate-800"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={structureBusy}
                                onClick={() =>
                                  void handleAddSlotToContainer(
                                    'level',
                                    level.id,
                                    level.title,
                                    level.title
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-700 hover:bg-red-600 text-white font-semibold"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Feld</span>
                              </button>
                              <button
                                type="button"
                                disabled={structureBusy || levelIdx === 0}
                                onClick={() => void handleMoveLevel(levelIdx, -1)}
                                className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={
                                  structureBusy ||
                                  levelIdx === organigramm.hierarchyLevels.length - 1
                                }
                                onClick={() => void handleMoveLevel(levelIdx, 1)}
                                className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setSectionModal({
                                    kind: 'level',
                                    isNew: false,
                                    id: level.id,
                                    title: level.title,
                                    layout: level.layout,
                                  })
                                }
                                className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={structureBusy}
                                onClick={() => void handleDeleteLevel(level.id)}
                                className="p-1 rounded text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/60"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        )}

                        <div
                          style={
                            levelSize.minHeightPx
                              ? { minHeight: `${levelSize.minHeightPx}px` }
                              : undefined
                          }
                          className="relative grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-8"
                        >
                          {level.slots.length === 2 && (
                            <div
                              aria-hidden="true"
                              className="hidden sm:block absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-[2px] bg-slate-500"
                            />
                          )}

                          {level.slots.map((slot, slotIdx) => {
                            const isMatch = slotMatchesQuery(slot, level.title);
                            const hasContact = hasAnyContactData(slot.contact);
                            const isSlotDragged =
                              dragItem?.kind === 'slot' && dragItem.slotId === slot.id;
                            const isSlotDropTarget =
                              dropTarget?.kind === 'slot' && dropTarget.slotId === slot.id;
                            const slotSize = getEffectiveCardSize(
                              'slot',
                              slot.id,
                              slot.widthPx,
                              slot.minHeightPx
                            );
                            return (
                              <div
                                key={slot.id}
                                data-resizable-card="true"
                                draggable={canDrag}
                                onDragStart={(e) => {
                                  if (!canDrag) return;
                                  e.stopPropagation();
                                  e.dataTransfer.effectAllowed = 'move';
                                  e.dataTransfer.setData('text/plain', `slot:${slot.id}`);
                                  setDragItem({
                                    kind: 'slot',
                                    slotId: slot.id,
                                    fromType: 'level',
                                    fromContainerId: level.id,
                                  });
                                }}
                                onDragEnd={clearDragState}
                                onDragOver={(e) => {
                                  if (!isAdmin || !structureEditMode || dragItem?.kind !== 'slot')
                                    return;
                                  if (dragItem.slotId === slot.id) return;
                                  e.preventDefault();
                                  e.stopPropagation();
                                  e.dataTransfer.dropEffect = 'move';
                                  setDropTarget({
                                    kind: 'slot',
                                    containerType: 'level',
                                    containerId: level.id,
                                    slotId: slot.id,
                                  });
                                }}
                                onDrop={(e) => {
                                  if (!isAdmin || !structureEditMode || dragItem?.kind !== 'slot')
                                    return;
                                  e.preventDefault();
                                  e.stopPropagation();
                                  handleDropSlot('level', level.id, slot.id);
                                }}
                                style={
                                  slotSize.minHeightPx
                                    ? { minHeight: `${slotSize.minHeightPx}px` }
                                    : undefined
                                }
                                className={`relative z-10 flex flex-col rounded-xl border bg-white dark:bg-slate-900 overflow-hidden transition-all hover:border-red-600/70 ${
                                  isSlotDropTarget
                                    ? 'border-amber-500 ring-2 ring-amber-400'
                                    : 'border-slate-300/90 dark:border-slate-700/90'
                                } ${
                                  isSlotDragged
                                    ? 'opacity-40'
                                    : normalizedQuery && !isMatch
                                    ? 'opacity-30'
                                    : 'opacity-100'
                                }`}
                              >
                                <div
                                  className={`bg-gradient-to-b from-red-800 to-red-950 border-b border-red-700/70 px-4 py-2.5 flex items-center justify-between gap-2 ${
                                    canDrag ? 'cursor-grab active:cursor-grabbing' : ''
                                  }`}
                                >
                                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white tracking-tight truncate">
                                    {isAdmin && structureEditMode && (
                                      <GripVertical className="no-print w-3.5 h-3.5 text-red-200/80 shrink-0" />
                                    )}
                                    <span className="truncate">{slot.roleTitle}</span>
                                  </span>
                                  {isAdmin && (
                                    <div className="no-print flex items-center gap-0.5 shrink-0">
                                      {structureEditMode && (
                                        <>
                                          <button
                                            type="button"
                                            disabled={structureBusy || slotIdx === 0}
                                            onClick={() =>
                                              void handleMoveSlot('level', level.id, slotIdx, -1)
                                            }
                                            className="p-1 rounded text-red-100 hover:bg-white/15 disabled:opacity-30"
                                          >
                                            <ArrowUp className="w-3 h-3" />
                                          </button>
                                          <button
                                            type="button"
                                            disabled={
                                              structureBusy || slotIdx === level.slots.length - 1
                                            }
                                            onClick={() =>
                                              void handleMoveSlot('level', level.id, slotIdx, 1)
                                            }
                                            className="p-1 rounded text-red-100 hover:bg-white/15 disabled:opacity-30"
                                          >
                                            <ArrowDown className="w-3 h-3" />
                                          </button>
                                        </>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openSlotModal(slot, level.title, 'level', level.id, true)
                                        }
                                        title="Position & Kontaktdaten bearbeiten"
                                        aria-label={`${slot.roleTitle} bearbeiten`}
                                        className="p-1 rounded text-red-100 hover:text-white hover:bg-white/15 transition-colors"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </button>
                                      {structureEditMode && (
                                        <button
                                          type="button"
                                          disabled={structureBusy}
                                          onClick={() =>
                                            void handleDeleteSlot('level', level.id, slot.id)
                                          }
                                          title="Position löschen"
                                          className="p-1 rounded text-rose-200 hover:bg-red-700 hover:text-white"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  onClick={() =>
                                    openSlotModal(slot, level.title, 'level', level.id, false)
                                  }
                                  className="flex-1 w-full text-left px-4 py-3.5 hover:bg-slate-200/50 dark:hover:bg-slate-800/50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-500"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span
                                      className={`text-base font-bold ${
                                        slot.vacant
                                          ? 'text-slate-500 italic'
                                          : 'text-slate-900 dark:text-white'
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

                                {isAdmin && structureEditMode && (
                                  <div
                                    draggable={false}
                                    onMouseDown={(e) => e.stopPropagation()}
                                    onPointerDown={(e) =>
                                      startResize(e, {
                                        targetType: 'slot',
                                        targetId: slot.id,
                                        containerType: 'level',
                                        containerId: level.id,
                                        axis: 'height',
                                        minHeight: 84,
                                        maxHeight: 500,
                                      })
                                    }
                                    title="Ziehen, um Kachelhöhe anzupassen"
                                    className="no-print absolute bottom-0 inset-x-4 h-2 cursor-ns-resize flex items-center justify-center opacity-40 hover:opacity-100"
                                  >
                                    <span className="w-10 h-1 rounded-full bg-amber-500/80" />
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {isAdmin && structureEditMode && (
                          <button
                            type="button"
                            draggable={false}
                            onMouseDown={(e) => e.stopPropagation()}
                            onPointerDown={(e) =>
                              startResize(e, {
                                targetType: 'level',
                                targetId: level.id,
                                axis: 'both',
                                minWidth: 320,
                                maxWidth: 1200,
                                minHeight: 90,
                                maxHeight: 700,
                              })
                            }
                            title="Ecke ziehen, um Breite der Ebene anzupassen"
                            aria-label="Ebene Größe ändern"
                            className="no-print absolute bottom-6 right-0 w-6 h-6 cursor-nwse-resize flex items-end justify-end p-1 text-amber-600 dark:text-amber-400 hover:text-red-600"
                          >
                            <svg className="w-3.5 h-3.5" viewBox="0 0 12 12" fill="none">
                              <path
                                d="M11 1L1 11M11 5.5L5.5 11M11 9.5L9.5 11"
                                stroke="currentColor"
                                strokeWidth="1.6"
                                strokeLinecap="round"
                              />
                            </svg>
                          </button>
                        )}

                        {levelSize.isResizing && (
                          <div className="no-print pointer-events-none absolute top-1 right-1 z-20 rounded bg-slate-900/90 text-white text-[10px] font-mono px-2 py-0.5">
                            {levelSize.widthPx ?? 'Auto'} × {levelSize.minHeightPx ?? 'Auto'} px
                          </div>
                        )}

                        {!isLast && (
                          <div
                            aria-hidden="true"
                            className="w-[2px] h-7 bg-slate-500 mx-auto"
                          />
                        )}
                      </div>
                    );
                  }

                  // Single oder Pair / Multi-Slot Ebene
                  const isPair = level.layout === 'pair' || level.slots.length > 1;
                  const levelMatches =
                    !normalizedQuery ||
                    level.title.toLowerCase().includes(normalizedQuery) ||
                    level.slots.some((s) => slotMatchesQuery(s, level.title));

                  return (
                    <div
                      key={level.id}
                      style={
                        levelSize.widthPx
                          ? { width: `${levelSize.widthPx}px`, maxWidth: '100%' }
                          : undefined
                      }
                      className={`w-full ${
                        levelSize.widthPx ? '' : isPair ? 'max-w-2xl' : 'max-w-md'
                      }`}
                    >
                      <div
                        data-resizable-card="true"
                        draggable={canDrag}
                        onDragStart={(e) => {
                          if (!canDrag) return;
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', `level:${level.id}`);
                          setDragItem({ kind: 'level', levelId: level.id });
                        }}
                        onDragEnd={clearDragState}
                        onDragOver={(e) => {
                          if (!isAdmin || !structureEditMode || !dragItem) return;
                          if (dragItem.kind === 'level' && dragItem.levelId !== level.id) {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            setDropTarget({ kind: 'level', levelId: level.id });
                          } else if (dragItem.kind === 'slot') {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            setDropTarget({
                              kind: 'container-slots',
                              containerType: 'level',
                              containerId: level.id,
                            });
                          }
                        }}
                        onDrop={(e) => {
                          if (!isAdmin || !structureEditMode || !dragItem) return;
                          e.preventDefault();
                          e.stopPropagation();
                          if (dragItem.kind === 'level') {
                            handleDropLevel(level.id);
                          } else if (dragItem.kind === 'slot') {
                            handleDropSlot('level', level.id);
                          }
                        }}
                        style={
                          levelSize.minHeightPx
                            ? { minHeight: `${levelSize.minHeightPx}px` }
                            : undefined
                        }
                        className={`relative flex flex-col rounded-xl border bg-white dark:bg-slate-900 overflow-hidden transition-all ${
                          isLevelDropTarget || isLevelSlotsDropTarget
                            ? 'border-amber-500 ring-2 ring-amber-400/80 shadow-md'
                            : 'border-slate-200 dark:border-slate-800'
                        } ${
                          isLevelDragged
                            ? 'opacity-45 scale-[0.99]'
                            : levelMatches
                            ? 'opacity-100'
                            : 'opacity-30'
                        }`}
                      >
                        <div
                          className={`bg-gradient-to-b from-red-900 to-red-950 border-b border-red-800/70 px-4 py-2.5 flex items-center justify-between gap-2 ${
                            canDrag ? 'cursor-grab active:cursor-grabbing' : ''
                          }`}
                        >
                          <h3
                            className={`text-xs font-bold text-white tracking-wide flex items-center gap-1.5 ${
                              isAdmin && structureEditMode
                                ? 'text-left'
                                : 'w-full justify-center text-center'
                            }`}
                          >
                            {isAdmin && structureEditMode && (
                              <GripVertical className="no-print w-3.5 h-3.5 text-red-200/80 shrink-0" />
                            )}
                            <span>{level.title}</span>
                          </h3>
                          {isAdmin && structureEditMode && (
                            <div className="no-print flex items-center gap-1 shrink-0">
                              {hasCustomLevelSize && (
                                <button
                                  type="button"
                                  disabled={structureBusy}
                                  onClick={() => handleResetCardSize('level', level.id)}
                                  title="Ebenengröße zurücksetzen"
                                  className="p-1 rounded text-amber-200 hover:bg-white/15"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={structureBusy || levelIdx === 0}
                                onClick={() => void handleMoveLevel(levelIdx, -1)}
                                title="Ebene nach oben"
                                className="p-1 rounded text-red-100 hover:bg-white/15 disabled:opacity-30"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={
                                  structureBusy ||
                                  levelIdx === organigramm.hierarchyLevels.length - 1
                                }
                                onClick={() => void handleMoveLevel(levelIdx, 1)}
                                title="Ebene nach unten"
                                className="p-1 rounded text-red-100 hover:bg-white/15 disabled:opacity-30"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setSectionModal({
                                    kind: 'level',
                                    isNew: false,
                                    id: level.id,
                                    title: level.title,
                                    layout: level.layout,
                                  })
                                }
                                title="Ebene umbenennen / Layout ändern"
                                className="p-1 rounded text-red-100 hover:bg-white/15"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={structureBusy}
                                onClick={() => void handleDeleteLevel(level.id)}
                                title="Ebene löschen"
                                className="p-1 rounded text-rose-200 hover:bg-red-700 hover:text-white"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div
                          className={`flex-1 ${
                            isPair
                              ? 'grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800'
                              : ''
                          }`}
                        >
                          {level.slots.length === 0 && isAdmin && structureEditMode && (
                            <div className="col-span-full px-4 py-4 text-center text-[11px] text-slate-500">
                              Position hierher ziehen oder unten neu hinzufügen
                            </div>
                          )}
                          {level.slots.map((slot, slotIdx) => {
                            const isMatch = slotMatchesQuery(slot, level.title);
                            const hasContact = hasAnyContactData(slot.contact);
                            const isSlotDragged =
                              dragItem?.kind === 'slot' && dragItem.slotId === slot.id;
                            const isSlotDropTarget =
                              dropTarget?.kind === 'slot' && dropTarget.slotId === slot.id;
                            const slotSize = getEffectiveCardSize(
                              'slot',
                              slot.id,
                              slot.widthPx,
                              slot.minHeightPx
                            );
                            return (
                              <div
                                key={slot.id}
                                data-resizable-card="true"
                                draggable={canDrag}
                                onDragStart={(e) => {
                                  if (!canDrag) return;
                                  e.stopPropagation();
                                  e.dataTransfer.effectAllowed = 'move';
                                  e.dataTransfer.setData('text/plain', `slot:${slot.id}`);
                                  setDragItem({
                                    kind: 'slot',
                                    slotId: slot.id,
                                    fromType: 'level',
                                    fromContainerId: level.id,
                                  });
                                }}
                                onDragEnd={clearDragState}
                                onDragOver={(e) => {
                                  if (!isAdmin || !structureEditMode || dragItem?.kind !== 'slot')
                                    return;
                                  if (dragItem.slotId === slot.id) return;
                                  e.preventDefault();
                                  e.stopPropagation();
                                  e.dataTransfer.dropEffect = 'move';
                                  setDropTarget({
                                    kind: 'slot',
                                    containerType: 'level',
                                    containerId: level.id,
                                    slotId: slot.id,
                                  });
                                }}
                                onDrop={(e) => {
                                  if (!isAdmin || !structureEditMode || dragItem?.kind !== 'slot')
                                    return;
                                  e.preventDefault();
                                  e.stopPropagation();
                                  handleDropSlot('level', level.id, slot.id);
                                }}
                                style={
                                  slotSize.minHeightPx
                                    ? { minHeight: `${slotSize.minHeightPx}px` }
                                    : undefined
                                }
                                className={`group relative transition-all hover:bg-slate-200/50 dark:hover:bg-slate-800/50 border-b sm:border-b border-slate-200/70 dark:border-slate-800/70 last:border-b-0 ${
                                  isSlotDropTarget
                                    ? 'bg-amber-50/90 dark:bg-amber-950/50 ring-2 ring-inset ring-amber-500'
                                    : ''
                                } ${
                                  isSlotDragged
                                    ? 'opacity-40'
                                    : normalizedQuery && !isMatch
                                    ? 'opacity-35'
                                    : ''
                                }`}
                              >
                                {isAdmin && structureEditMode && (
                                  <GripVertical
                                    className="no-print absolute top-3 left-2 w-3.5 h-3.5 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 cursor-grab active:cursor-grabbing"
                                    aria-hidden="true"
                                  />
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    openSlotModal(slot, level.title, 'level', level.id, false)
                                  }
                                  className={`w-full py-3.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-500 ${
                                    isAdmin && structureEditMode ? 'pl-7 pr-4' : 'px-4'
                                  } ${isPair ? 'text-left' : 'text-center'}`}
                                >
                                  {slot.roleTitle && slot.roleTitle !== level.title && (
                                    <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-0.5 pr-12">
                                      {slot.roleTitle}
                                    </div>
                                  )}
                                  <div
                                    className={`flex items-center gap-2 ${
                                      isPair ? 'justify-between pr-12' : 'justify-center'
                                    }`}
                                  >
                                    <span
                                      className={`text-sm font-semibold ${
                                        slot.vacant
                                          ? 'text-slate-500 italic'
                                          : 'text-slate-900 dark:text-white group-hover:text-red-700 dark:group-hover:text-red-200 transition-colors'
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

                                  <div
                                    className={isPair ? 'text-left' : 'max-w-xs mx-auto text-left'}
                                  >
                                    <CompactContactSummary
                                      contact={slot.contact}
                                      vacant={slot.vacant}
                                      isAdmin={isAdmin}
                                      showContacts={showContactsOnTiles}
                                    />
                                  </div>
                                </button>

                                {isAdmin && (
                                  <div className="no-print absolute top-2 right-2 flex items-center gap-0.5">
                                    {structureEditMode && (
                                      <>
                                        {slot.minHeightPx && (
                                          <button
                                            type="button"
                                            disabled={structureBusy}
                                            onClick={() =>
                                              handleResetCardSize(
                                                'slot',
                                                slot.id,
                                                'level',
                                                level.id
                                              )
                                            }
                                            title="Höhe zurücksetzen"
                                            className="p-1 rounded text-amber-600 dark:text-amber-400 hover:bg-slate-200 dark:hover:bg-slate-700"
                                          >
                                            <RotateCcw className="w-3 h-3" />
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          disabled={structureBusy || slotIdx === 0}
                                          onClick={() =>
                                            void handleMoveSlot('level', level.id, slotIdx, -1)
                                          }
                                          className="p-1 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30"
                                        >
                                          <ArrowUp className="w-3 h-3" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={
                                            structureBusy || slotIdx === level.slots.length - 1
                                          }
                                          onClick={() =>
                                            void handleMoveSlot('level', level.id, slotIdx, 1)
                                          }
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
                                        openSlotModal(slot, level.title, 'level', level.id, true);
                                      }}
                                      title="Position & Kontaktdaten bearbeiten"
                                      aria-label={`${slot.name} bearbeiten`}
                                      className="p-1.5 rounded-md text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-300/80 dark:hover:bg-slate-700/80 transition-colors"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    {structureEditMode && (
                                      <button
                                        type="button"
                                        disabled={structureBusy}
                                        onClick={() =>
                                          void handleDeleteSlot('level', level.id, slot.id)
                                        }
                                        title="Position löschen"
                                        className="p-1.5 rounded-md text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/60"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                )}

                                {isAdmin && structureEditMode && (
                                  <div
                                    draggable={false}
                                    onMouseDown={(e) => e.stopPropagation()}
                                    onPointerDown={(e) =>
                                      startResize(e, {
                                        targetType: 'slot',
                                        targetId: slot.id,
                                        containerType: 'level',
                                        containerId: level.id,
                                        axis: 'height',
                                        minHeight: 56,
                                        maxHeight: 500,
                                      })
                                    }
                                    title="Ziehen, um Höhe anzupassen"
                                    className="no-print absolute bottom-0 inset-x-6 h-2 cursor-ns-resize flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                                  >
                                    <span className="w-10 h-1 rounded-full bg-amber-500/80" />
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {isAdmin && structureEditMode && (
                          <div className="no-print border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 px-3 py-2 pr-8">
                            <button
                              type="button"
                              disabled={structureBusy}
                              onClick={() =>
                                void handleAddSlotToContainer(
                                  'level',
                                  level.id,
                                  level.title,
                                  level.title
                                )
                              }
                              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg border border-dashed border-red-400/70 dark:border-red-700/70 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Neues Feld / Position in „{level.title}“ hinzufügen</span>
                            </button>
                          </div>
                        )}

                        {isAdmin && structureEditMode && (
                          <button
                            type="button"
                            draggable={false}
                            onMouseDown={(e) => e.stopPropagation()}
                            onPointerDown={(e) =>
                              startResize(e, {
                                targetType: 'level',
                                targetId: level.id,
                                axis: 'both',
                                minWidth: 260,
                                maxWidth: 1200,
                                minHeight: 80,
                                maxHeight: 900,
                              })
                            }
                            title="Ecke ziehen, um Breite & Höhe der Ebene anzupassen"
                            aria-label="Ebene Größe ändern"
                            className="no-print absolute bottom-0 right-0 w-6 h-6 cursor-nwse-resize flex items-end justify-end p-1 text-amber-600 dark:text-amber-400 hover:text-red-600"
                          >
                            <svg className="w-3.5 h-3.5" viewBox="0 0 12 12" fill="none">
                              <path
                                d="M11 1L1 11M11 5.5L5.5 11M11 9.5L9.5 11"
                                stroke="currentColor"
                                strokeWidth="1.6"
                                strokeLinecap="round"
                              />
                            </svg>
                          </button>
                        )}

                        {levelSize.isResizing && (
                          <div className="no-print pointer-events-none absolute bottom-2 left-2 rounded bg-slate-900/90 text-white text-[10px] font-mono px-2 py-0.5">
                            {levelSize.widthPx ?? 'Auto'} × {levelSize.minHeightPx ?? 'Auto'} px
                          </div>
                        )}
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
        </div>
      )}

      {/* Bereichs- / Ebenen- / Titel-Bearbeitungsmodal */}
      {sectionModal && isAdmin && (
        <div
          className="no-print fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setSectionModal(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-b from-red-900 to-red-950 px-5 py-3.5 flex items-center justify-between gap-2 text-white">
              <h3 className="font-display text-base font-bold">
                {sectionModal.kind === 'orgTitle'
                  ? 'Organisationstitel bearbeiten'
                  : sectionModal.kind === 'department'
                  ? sectionModal.isNew
                    ? 'Neues Sachgebiet anlegen'
                    : 'Sachgebiet bearbeiten'
                  : sectionModal.isNew
                  ? 'Neue Ebene anlegen'
                  : 'Ebene bearbeiten'}
              </h3>
              <button
                type="button"
                onClick={() => setSectionModal(null)}
                className="p-1 rounded-lg text-red-100 hover:bg-white/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveSectionModal(e)} className="p-5 space-y-4">
              {sectionModal.kind === 'orgTitle' && (
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Name der Organisation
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
              )}

              {sectionModal.kind === 'department' && (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Kürzel
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={32}
                        value={sectionModal.code}
                        onChange={(e) =>
                          setSectionModal({ ...sectionModal, code: e.target.value })
                        }
                        placeholder="z. B. SG 4 BF"
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Überschrift
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={sectionModal.title}
                        onChange={(e) =>
                          setSectionModal({ ...sectionModal, title: e.target.value })
                        }
                        placeholder="z. B. SG 4 BF · Technik & Einsatzplanung"
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Beschreibung / Aufgabenbereich
                    </label>
                    <textarea
                      rows={2}
                      maxLength={220}
                      value={sectionModal.description}
                      onChange={(e) =>
                        setSectionModal({ ...sectionModal, description: e.target.value })
                      }
                      placeholder="Kurze Beschreibung des Aufgabenbereichs..."
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white resize-none"
                    />
                  </div>
                </>
              )}

              {sectionModal.kind === 'level' && (
                <>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Bezeichnung der Ebene
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={96}
                      value={sectionModal.title}
                      onChange={(e) =>
                        setSectionModal({ ...sectionModal, title: e.target.value })
                      }
                      placeholder="z. B. Oberbrandrat / Wachleitung"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Darstellungsart
                    </label>
                    <select
                      value={sectionModal.layout}
                      onChange={(e) =>
                        setSectionModal({
                          ...sectionModal,
                          layout: e.target.value as 'split' | 'single' | 'pair',
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="pair">Mehrspaltige Kachel (nebeneinander)</option>
                      <option value="single">Einzelne zentrierte Kachel</option>
                      <option value="split">Getrennte Spitzenkacheln (wie Amtsleitung)</option>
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
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-700 hover:bg-red-600 text-xs font-semibold text-white disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{structureBusy ? 'Speichert...' : 'Speichern'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail- & Kontakt-Modal */}
      {activeSelected && (
        <div
          className="no-print fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto"
          onClick={closeModal}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden shadow-2xl my-auto max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="bg-gradient-to-b from-red-900 to-red-950 border-b border-red-800/70 px-5 py-4 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="text-[11px] text-red-200/90 font-medium">
                  {activeSelected.sectionLabel}
                </div>
                <h3 className="font-display text-lg font-bold text-white mt-0.5 truncate">
                  {activeSelected.slot.vacant
                    ? `${activeSelected.slot.roleTitle} (Unbesetzt)`
                    : activeSelected.slot.name}
                </h3>
                <div className="text-xs text-red-100/85 mt-0.5">
                  {activeSelected.slot.roleTitle}
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Schließen"
                className="p-1.5 rounded-lg text-red-100 hover:text-white hover:bg-white/15 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto">
              {!isEditing ? (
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
                        ' Über „Position & Felder bearbeiten“ kannst du sofort eine Person und eigene Felder eintragen.'}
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
                          icon: (
                            <MessageSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                          ),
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
                        ...(activeSelected.slot.contact.customFields || []).map((cf) => ({
                          key: `custom_${cf.id}`,
                          label: cf.label || 'Zusatzfeld',
                          value: cf.value,
                          icon: <Tag className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
                        })),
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
                                  <span className="text-emerald-800 dark:text-emerald-300">
                                    Kopiert
                                  </span>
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
                      Für{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {activeSelected.slot.name}
                      </strong>{' '}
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
                        <span>Position &amp; Felder bearbeiten</span>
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
                          ? 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white'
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
                          ? 'bg-slate-200 dark:bg-slate-800 text-amber-800 dark:text-amber-300'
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
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Kontaktdaten
                      </div>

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
                          <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                            Discord
                          </label>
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

                      {/* Eigene Zusatzfelder */}
                      <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                            Eigene Zusatzfelder
                          </span>
                          <button
                            type="button"
                            onClick={handleAddCustomField}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-500/60 bg-emerald-50 dark:bg-emerald-950/40 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Neues Feld</span>
                          </button>
                        </div>

                        {(draftContact.customFields || []).length === 0 ? (
                          <p className="text-[11px] text-slate-500">
                            Optional: Eigene Felder hinzufügen (z. B. Dienstgrad, Vertretung,
                            Qualifikation, Bürozeiten).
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
                                  placeholder="Feldname (z. B. Vertretung)"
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
                                  title="Feld entfernen"
                                  className="p-1.5 rounded-md text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/60"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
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
                            <strong className="text-slate-900 dark:text-white">
                              {draftName || activeSelected.slot.name}
                            </strong>{' '}
                            übernehmen ({relatedRolesForSelected.map((r) => r.slot.roleTitle).join(', ')})
                          </span>
                        </label>
                      )}
                    </div>
                  )}

                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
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
                                activeSelected.containerType,
                                activeSelected.containerId,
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
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
