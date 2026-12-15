import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Copy,
  Download,
  Grid,
  HeartPulse,
  Map as MapIcon,
  Minus,
  MousePointer2,
  Pencil,
  Plus,
  Printer,
  Redo2,
  RotateCcw,
  RotateCw,
  Search,
  Square,
  Trash2,
  Truck,
  Type,
  Undo2,
} from 'lucide-react';
import type { VehicleRecord } from './VehiclesView';
import { TacticalSymbolSvg } from './TacticalSymbolSvg';
import {
  createEmptyTacticalMap,
  FW_CATEGORY_LABELS,
  FW_SYMBOL_TEMPLATES,
  isCommandVehicleType,
  isRdVehicleType,
  RD_CATEGORY_LABELS,
  RD_SYMBOL_TEMPLATES,
  resolveFleetVehicleIcon,
  resolveVehicleShortCode,
  TACTICAL_CANVAS_HEIGHT,
  TACTICAL_CANVAS_WIDTH,
  type DrawingTool,
  type PlacedTacticalItem,
  type TacticalBoardId,
  type TacticalGridMode,
  type TacticalMapState,
  type TacticalStroke,
  type TacticalSymbolIconKind,
  type TriageCategory,
} from '../types/tacticalMap';

interface TacticalMapViewProps {
  board: TacticalBoardId;
  state: TacticalMapState;
  loading: boolean;
  vehicles: VehicleRecord[];
  currentUserName: string;
  onChangeState: (next: TacticalMapState, immediate?: boolean) => void;
  onClearBoard: () => void;
  onNavigateToCreateVehicle: () => void;
}

interface DragTemplatePayload {
  icon: TacticalSymbolIconKind;
  shortCode: string;
  label: string;
  sublabel?: string;
  vehicleId?: string;
  triageCategory?: TriageCategory;
  count?: number;
}

const DRAW_COLORS = [
  { id: 'red', label: 'Feuerwehr-Rot', hex: '#DC2626' },
  { id: 'black', label: 'Schwarz', hex: '#0F172A' },
  { id: 'blue', label: 'Wasser-Blau', hex: '#1D4ED8' },
  { id: 'amber', label: 'Führung / Warnung', hex: '#D97706' },
  { id: 'green', label: 'Triage / Frei', hex: '#16A34A' },
  { id: 'purple', label: 'ABC / Gefahr', hex: '#7C3AED' },
];

const SECTOR_COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const SECTOR_ROWS = ['1', '2', '3', '4', '5'];

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const TacticalMapView: React.FC<TacticalMapViewProps> = ({
  board,
  state,
  loading,
  vehicles,
  currentUserName,
  onChangeState,
  onClearBoard,
  onNavigateToCreateVehicle,
}) => {
  const isRd = board === 'rd';
  const boardRef = useRef<HTMLDivElement | null>(null);

  const [tool, setTool] = useState<DrawingTool>('select');
  const [drawColor, setDrawColor] = useState<string>(isRd ? '#0F172A' : '#DC2626');
  const [strokeWidth, setStrokeWidth] = useState<number>(3);
  const [dashedLine, setDashedLine] = useState<boolean>(false);
  const [pendingText, setPendingText] = useState<string>('');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [paletteSearch, setPaletteSearch] = useState<string>('');
  const [showAllFleetVehicles, setShowAllFleetVehicles] = useState<boolean>(false);
  const [confirmClear, setConfirmClear] = useState<boolean>(false);
  const [isDragOverCanvas, setIsDragOverCanvas] = useState<boolean>(false);

  // Undo / Redo local stacks per board
  const [undoStack, setUndoStack] = useState<Array<{ items: PlacedTacticalItem[]; strokes: TacticalStroke[] }>>([]);
  const [redoStack, setRedoStack] = useState<Array<{ items: PlacedTacticalItem[]; strokes: TacticalStroke[] }>>([]);

  // Active drawing stroke in progress
  const [draftStroke, setDraftStroke] = useState<TacticalStroke | null>(null);

  // Active pointer drag of an already-placed symbol
  const draggingRef = useRef<{
    itemId: string;
    offsetX: number;
    offsetY: number;
    moved: boolean;
    snapshotPushed: boolean;
  } | null>(null);

  // Reset UI selection & undo stack when switching between FW and RD boards
  useEffect(() => {
    setSelectedItemId(null);
    setDraftStroke(null);
    setUndoStack([]);
    setRedoStack([]);
    setConfirmClear(false);
    setDrawColor(board === 'rd' ? '#0F172A' : '#DC2626');
  }, [board]);

  const pushUndoSnapshot = (items: PlacedTacticalItem[], strokes: TacticalStroke[]) => {
    setUndoStack((prev) => [...prev.slice(-29), { items, strokes }]);
    setRedoStack([]);
  };

  const commitState = (
    patch: Partial<TacticalMapState>,
    options?: { immediate?: boolean; recordUndo?: boolean }
  ) => {
    if (options?.recordUndo) {
      pushUndoSnapshot(state.items, state.strokes);
    }
    onChangeState(
      {
        ...state,
        ...patch,
        board,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUserName,
      },
      options?.immediate ?? false
    );
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prevSnap = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r.slice(-29), { items: state.items, strokes: state.strokes }]);
    setUndoStack((u) => u.slice(0, -1));
    commitState({ items: prevSnap.items, strokes: prevSnap.strokes }, { immediate: true });
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const nextSnap = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u.slice(-29), { items: state.items, strokes: state.strokes }]);
    setRedoStack((r) => r.slice(0, -1));
    commitState({ items: nextSnap.items, strokes: nextSnap.strokes }, { immediate: true });
  };

  // Keyboard shortcuts: Delete selected item, Ctrl+Z undo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedItemId) {
        e.preventDefault();
        commitState(
          { items: state.items.filter((i) => i.id !== selectedItemId) },
          { immediate: true, recordUndo: true }
        );
        setSelectedItemId(null);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Convert pointer client coordinates to logical 1200x760 board coordinates
  const clientToLogical = (clientX: number, clientY: number): { x: number; y: number } => {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) {
      return { x: TACTICAL_CANVAS_WIDTH / 2, y: TACTICAL_CANVAS_HEIGHT / 2 };
    }
    const x = ((clientX - rect.left) / rect.width) * TACTICAL_CANVAS_WIDTH;
    const y = ((clientY - rect.top) / rect.height) * TACTICAL_CANVAS_HEIGHT;
    return {
      x: clamp(Math.round(x), 24, TACTICAL_CANVAS_WIDTH - 24),
      y: clamp(Math.round(y), 24, TACTICAL_CANVAS_HEIGHT - 24),
    };
  };

  const placeSymbolAt = (payload: DragTemplatePayload, x: number, y: number) => {
    const newItem: PlacedTacticalItem = {
      id: makeId('sym'),
      icon: payload.icon,
      shortCode: payload.shortCode,
      label: payload.label,
      sublabel: payload.sublabel,
      note: '',
      x: clamp(Math.round(x), 36, TACTICAL_CANVAS_WIDTH - 36),
      y: clamp(Math.round(y), 36, TACTICAL_CANVAS_HEIGHT - 36),
      scale: 1,
      rotation: 0,
      vehicleId: payload.vehicleId,
      triageCategory: payload.triageCategory,
      count: payload.count,
    };
    commitState(
      { items: [...state.items, newItem] },
      { immediate: true, recordUndo: true }
    );
    setSelectedItemId(newItem.id);
    setTool('select');
  };

  const placeSymbolQuick = (payload: DragTemplatePayload) => {
    const offset = (state.items.length % 7) * 28;
    placeSymbolAt(payload, 360 + offset, 260 + (state.items.length % 5) * 24);
  };

  // HTML5 Drag & Drop from palette onto whiteboard
  const handlePaletteDragStart = (e: React.DragEvent, payload: DragTemplatePayload) => {
    e.dataTransfer.setData('application/x-tactical-symbol', JSON.stringify(payload));
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleCanvasDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!isDragOverCanvas) setIsDragOverCanvas(true);
  };

  const handleCanvasDragLeave = () => {
    setIsDragOverCanvas(false);
  };

  const handleCanvasDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOverCanvas(false);
    const raw = e.dataTransfer.getData('application/x-tactical-symbol');
    if (!raw) return;
    try {
      const payload = JSON.parse(raw) as DragTemplatePayload;
      const pt = clientToLogical(e.clientX, e.clientY);
      placeSymbolAt(payload, pt.x, pt.y);
    } catch {
      // ignore invalid drag payload
    }
  };

  // Pointer handlers on the canvas background (for drawing tools & deselect)
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const pt = clientToLogical(e.clientX, e.clientY);

    if (tool === 'select') {
      setSelectedItemId(null);
      return;
    }

    if (tool === 'text') {
      const textValue = pendingText.trim();
      if (!textValue) return;
      const textStroke: TacticalStroke = {
        id: makeId('txt'),
        kind: 'text',
        color: drawColor,
        width: strokeWidth,
        points: [pt],
        text: textValue,
      };
      commitState(
        { strokes: [...state.strokes, textStroke] },
        { immediate: true, recordUndo: true }
      );
      setPendingText('');
      setTool('select');
      return;
    }

    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    const nextDraft: TacticalStroke = {
      id: makeId('str'),
      kind: tool,
      color: drawColor,
      width: strokeWidth,
      points: [pt, pt],
      dashed: dashedLine,
    };
    setDraftStroke(nextDraft);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingRef.current) {
      const drag = draggingRef.current;
      const pt = clientToLogical(e.clientX, e.clientY);
      const nextX = clamp(Math.round(pt.x - drag.offsetX), 28, TACTICAL_CANVAS_WIDTH - 28);
      const nextY = clamp(Math.round(pt.y - drag.offsetY), 28, TACTICAL_CANVAS_HEIGHT - 28);
      if (!drag.snapshotPushed) {
        pushUndoSnapshot(state.items, state.strokes);
        drag.snapshotPushed = true;
      }
      drag.moved = true;
      const updatedItems = state.items.map((item) =>
        item.id === drag.itemId ? { ...item, x: nextX, y: nextY } : item
      );
      onChangeState(
        {
          ...state,
          items: updatedItems,
          updatedAt: new Date().toISOString(),
          updatedBy: currentUserName,
        },
        false
      );
      return;
    }

    if (!draftStroke) return;
    const pt = clientToLogical(e.clientX, e.clientY);
    if (draftStroke.kind === 'pen') {
      const last = draftStroke.points[draftStroke.points.length - 1];
      const dist = Math.hypot(pt.x - last.x, pt.y - last.y);
      if (dist < 4) return;
      setDraftStroke({ ...draftStroke, points: [...draftStroke.points, pt] });
    } else {
      setDraftStroke({ ...draftStroke, points: [draftStroke.points[0], pt] });
    }
  };

  const handleCanvasPointerUp = () => {
    if (draggingRef.current) {
      const wasMoved = draggingRef.current.moved;
      draggingRef.current = null;
      if (wasMoved) {
        commitState({ items: state.items }, { immediate: true });
      }
      return;
    }

    if (draftStroke) {
      const start = draftStroke.points[0];
      const end = draftStroke.points[draftStroke.points.length - 1];
      const dist = Math.hypot(end.x - start.x, end.y - start.y);
      if (dist >= 6 || draftStroke.points.length > 3) {
        commitState(
          { strokes: [...state.strokes, draftStroke] },
          { immediate: true, recordUndo: true }
        );
      }
      setDraftStroke(null);
    }
  };

  const handleItemPointerDown = (e: React.PointerEvent, item: PlacedTacticalItem) => {
    if (tool !== 'select') return;
    e.stopPropagation();
    if (e.button !== 0) return;
    setSelectedItemId(item.id);
    const pt = clientToLogical(e.clientX, e.clientY);
    draggingRef.current = {
      itemId: item.id,
      offsetX: pt.x - item.x,
      offsetY: pt.y - item.y,
      moved: false,
      snapshotPushed: false,
    };
    boardRef.current?.setPointerCapture(e.pointerId);
  };

  // Selected item mutations
  const selectedItem = useMemo(
    () => state.items.find((i) => i.id === selectedItemId) || null,
    [state.items, selectedItemId]
  );

  const updateSelectedItem = (patch: Partial<PlacedTacticalItem>) => {
    if (!selectedItemId) return;
    commitState(
      {
        items: state.items.map((item) =>
          item.id === selectedItemId ? { ...item, ...patch } : item
        ),
      },
      { immediate: false }
    );
  };

  const duplicateSelectedItem = () => {
    if (!selectedItem) return;
    const clone: PlacedTacticalItem = {
      ...selectedItem,
      id: makeId('sym'),
      x: clamp(selectedItem.x + 34, 36, TACTICAL_CANVAS_WIDTH - 36),
      y: clamp(selectedItem.y + 28, 36, TACTICAL_CANVAS_HEIGHT - 36),
    };
    commitState({ items: [...state.items, clone] }, { immediate: true, recordUndo: true });
    setSelectedItemId(clone.id);
  };

  const deleteSelectedItem = () => {
    if (!selectedItemId) return;
    commitState(
      { items: state.items.filter((i) => i.id !== selectedItemId) },
      { immediate: true, recordUndo: true }
    );
    setSelectedItemId(null);
  };

  const deleteLastStroke = () => {
    if (state.strokes.length === 0) return;
    commitState(
      { strokes: state.strokes.slice(0, -1) },
      { immediate: true, recordUndo: true }
    );
  };

  // Export crisp white PNG snapshot
  const handleExportPng = () => {
    const canvas = document.createElement('canvas');
    canvas.width = TACTICAL_CANVAS_WIDTH * 2;
    canvas.height = TACTICAL_CANVAS_HEIGHT * 2;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(2, 2);

    // Pure white background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, TACTICAL_CANVAS_WIDTH, TACTICAL_CANVAS_HEIGHT);

    // Grid if enabled
    if (state.gridMode === 'grid' || state.gridMode === 'sectors') {
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      for (let x = 40; x < TACTICAL_CANVAS_WIDTH; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, TACTICAL_CANVAS_HEIGHT);
        ctx.stroke();
      }
      for (let y = 40; y < TACTICAL_CANVAS_HEIGHT; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(TACTICAL_CANVAS_WIDTH, y);
        ctx.stroke();
      }
    }

    // Header stamp on white board
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(
      `${isRd ? 'LAGEKARTE RETTUNGSDIENST' : 'LAGEKARTE FEUERWEHR'} · ${state.title || ''}`,
      20,
      28
    );
    if (state.incidentRef || state.windDirection) {
      ctx.fillStyle = '#475569';
      ctx.font = '12px monospace';
      ctx.fillText(
        [
          state.incidentRef ? `Einsatz: ${state.incidentRef}` : '',
          state.windDirection ? `Wind: ${state.windDirection}` : '',
          `Stand: ${new Date().toLocaleString('de-DE')}`,
        ]
          .filter(Boolean)
          .join('  |  '),
        20,
        46
      );
    }

    // Draw strokes
    for (const s of state.strokes) {
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.fillStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (s.dashed) ctx.setLineDash([8, 6]);

      if (s.kind === 'pen' && s.points.length > 1) {
        ctx.beginPath();
        ctx.moveTo(s.points[0].x, s.points[0].y);
        for (let i = 1; i < s.points.length; i++) {
          ctx.lineTo(s.points[i].x, s.points[i].y);
        }
        ctx.stroke();
      } else if ((s.kind === 'line' || s.kind === 'arrow') && s.points.length >= 2) {
        const a = s.points[0];
        const b = s.points[s.points.length - 1];
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        if (s.kind === 'arrow') {
          const angle = Math.atan2(b.y - a.y, b.x - a.x);
          const headLen = 14;
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(
            b.x - headLen * Math.cos(angle - Math.PI / 6),
            b.y - headLen * Math.sin(angle - Math.PI / 6)
          );
          ctx.lineTo(
            b.x - headLen * Math.cos(angle + Math.PI / 6),
            b.y - headLen * Math.sin(angle + Math.PI / 6)
          );
          ctx.closePath();
          ctx.fill();
        }
      } else if (s.kind === 'zone' && s.points.length >= 2) {
        const a = s.points[0];
        const b = s.points[s.points.length - 1];
        const rx = Math.min(a.x, b.x);
        const ry = Math.min(a.y, b.y);
        const rw = Math.abs(b.x - a.x);
        const rh = Math.abs(b.y - a.y);
        ctx.globalAlpha = 0.12;
        ctx.fillRect(rx, ry, rw, rh);
        ctx.globalAlpha = 1;
        ctx.strokeRect(rx, ry, rw, rh);
      } else if (s.kind === 'text' && s.text && s.points[0]) {
        ctx.font = 'bold 15px sans-serif';
        ctx.fillText(s.text, s.points[0].x, s.points[0].y);
      }
      ctx.restore();
    }

    // Draw placed symbols cleanly
    for (const item of state.items) {
      ctx.save();
      ctx.translate(item.x, item.y);
      ctx.rotate((item.rotation * Math.PI) / 180);
      ctx.scale(item.scale, item.scale);
      const isTriage = Boolean(item.triageCategory);
      const boxBg =
        item.triageCategory === 'sk1'
          ? '#DC2626'
          : item.triageCategory === 'sk2'
          ? '#FACC15'
          : item.triageCategory === 'sk3'
          ? '#16A34A'
          : item.triageCategory === 'sk4'
          ? '#2563EB'
          : item.triageCategory === 'ex'
          ? '#0F172A'
          : item.icon === 'veh_fw' || item.icon.startsWith('fw_')
          ? '#DC2626'
          : '#FFFFFF';
      const boxText =
        boxBg === '#FFFFFF' || boxBg === '#FACC15' ? '#0F172A' : '#FFFFFF';
      ctx.fillStyle = boxBg;
      ctx.strokeStyle = isTriage ? '#0F172A' : '#DC2626';
      ctx.lineWidth = 2.4;
      ctx.fillRect(-34, -20, 68, 34);
      ctx.strokeRect(-34, -20, 68, 34);
      ctx.fillStyle = boxText;
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        item.count && isTriage ? `${item.shortCode} (${item.count}x)` : item.shortCode,
        0,
        1
      );
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(item.label, 0, 27);
      if (item.note) {
        ctx.fillStyle = '#475569';
        ctx.font = '10px sans-serif';
        ctx.fillText(item.note, 0, 40);
      }
      ctx.restore();
    }

    const link = document.createElement('a');
    link.download = `lagekarte_${board}_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  // Dynamic Fleet Vehicles filtered for FW / RD (with automatic fallback to all fleet if RD has none yet)
  const fleetVehiclesForBoard = useMemo(() => {
    const q = paletteSearch.trim().toLowerCase();
    const matchingSearch = vehicles.filter((v) => {
      if (!q) return true;
      return (
        v.callsign.toLowerCase().includes(q) ||
        v.vehicleType.toLowerCase().includes(q) ||
        v.station.toLowerCase().includes(q)
      );
    });
    if (showAllFleetVehicles) return matchingSearch;

    const preferred = matchingSearch.filter((v) => {
      const rd = isRdVehicleType(v.vehicleType, v.callsign);
      const cmd = isCommandVehicleType(v.vehicleType, v.callsign);
      return isRd ? rd || cmd : !rd || cmd;
    });
    return preferred.length > 0 ? preferred : matchingSearch;
  }, [vehicles, paletteSearch, showAllFleetVehicles, isRd]);

  const placedVehicleIds = useMemo(
    () => new Set(state.items.map((i) => i.vehicleId).filter(Boolean)),
    [state.items]
  );

  // Symbol templates grouped by category
  const templates = isRd ? RD_SYMBOL_TEMPLATES : FW_SYMBOL_TEMPLATES;
  const categoryLabels = isRd ? RD_CATEGORY_LABELS : FW_CATEGORY_LABELS;

  const groupedTemplates = useMemo(() => {
    const q = paletteSearch.trim().toLowerCase();
    const filtered = templates.filter((t) => {
      if (!q) return true;
      return (
        t.label.toLowerCase().includes(q) ||
        t.shortCode.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
      );
    });
    const groups: Array<{ key: string; title: string; items: typeof filtered }> = [];
    for (const [key, title] of Object.entries(categoryLabels)) {
      const items = filtered.filter((t) => t.category === key);
      if (items.length > 0) {
        groups.push({ key, title, items });
      }
    }
    return groups;
  }, [templates, categoryLabels, paletteSearch]);

  // Live mSTaRT Triage counter for RD board
  const triageSummary = useMemo(() => {
    const counts: Record<TriageCategory, number> = {
      sk1: 0,
      sk2: 0,
      sk3: 0,
      sk4: 0,
      ex: 0,
    };
    for (const item of state.items) {
      if (item.triageCategory && item.triageCategory in counts) {
        const qty = typeof item.count === 'number' && item.count > 0 ? item.count : 1;
        counts[item.triageCategory] += qty;
      }
    }
    const total = counts.sk1 + counts.sk2 + counts.sk3 + counts.sk4 + counts.ex;
    return { ...counts, total };
  }, [state.items]);

  const allStrokesToRender = draftStroke ? [...state.strokes, draftStroke] : state.strokes;

  return (
    <div className="space-y-4">
      {/* Header row */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            {isRd ? (
              <HeartPulse className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
            ) : (
              <MapIcon className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
            )}
            <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              {isRd ? 'Lagekarte Rettungsdienst (RD & MANV)' : 'Lagekarte Feuerwehr (FW & Führungsdienst)'}
            </h1>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            {isRd
              ? 'Weiße taktische Lagekarte für LNA, OrgL & Rettungsdienst · Symbole, Triage (SK I–IV) und Fahrzeuge per Drag & Drop platzieren'
              : 'Weiße taktische Lagekarte nach DV 102 für Einsatzleitung & Führungsdienst · Taktische Zeichen und Fahrzeuge per Drag & Drop platzieren'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportPng}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Als PNG speichern</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5 text-slate-700 dark:text-slate-300" />
            <span>Drucken</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!confirmClear) {
                setConfirmClear(true);
                window.setTimeout(() => setConfirmClear(false), 5000);
                return;
              }
              setConfirmClear(false);
              setSelectedItemId(null);
              pushUndoSnapshot(state.items, state.strokes);
              onClearBoard();
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              confirmClear
                ? 'border-red-500 bg-red-600 text-white hover:bg-red-500'
                : 'border-red-500/40 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/50'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{confirmClear ? 'Wirklich komplett leeren?' : 'Karte leeren'}</span>
          </button>
        </div>
      </div>

      {/* Metadata strip: Lage-Titel, Einsatz-Nr., Windrichtung */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Lagebezeichnung / Objekt
          </label>
          <input
            type="text"
            maxLength={100}
            value={state.title}
            onChange={(e) => commitState({ title: e.target.value })}
            placeholder={isRd ? 'z. B. MANV 25 · Messehalle Nord' : 'z. B. FEU 3 Y · Industriehalle Deutz'}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Einsatznummer / Stichwort
          </label>
          <input
            type="text"
            maxLength={60}
            value={state.incidentRef}
            onChange={(e) => commitState({ incidentRef: e.target.value })}
            placeholder="z. B. BFK-2026-0412 · MANV-Stufe 2"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Windrichtung / Führungsnotiz
          </label>
          <input
            type="text"
            maxLength={60}
            value={state.windDirection}
            onChange={(e) => commitState({ windDirection: e.target.value })}
            placeholder="z. B. Wind West → Ost · Anfahrt über B55"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>
      </div>

      {/* RD Triage Live Overview Bar (only on Lagekarte RD) */}
      {isRd && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-2.5">
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              Sichtungs- & Triage-Übersicht (mSTaRT · live von der Karte)
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
              Gesamt erfasst: <span className="font-bold text-slate-900 dark:text-white">{triageSummary.total}</span> Patienten
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {(
              [
                {
                  key: 'sk1' as const,
                  icon: 'triage_sk1' as const,
                  code: 'SK I',
                  title: 'Rot · Sofort',
                  bg: 'bg-red-600/20 border-red-500/50 text-red-800 dark:text-red-200',
                  countColor: 'text-red-600 dark:text-red-400',
                },
                {
                  key: 'sk2' as const,
                  icon: 'triage_sk2' as const,
                  code: 'SK II',
                  title: 'Gelb · Dringend',
                  bg: 'bg-amber-500/15 border-amber-400/50 text-amber-800 dark:text-amber-200',
                  countColor: 'text-amber-800 dark:text-amber-300',
                },
                {
                  key: 'sk3' as const,
                  icon: 'triage_sk3' as const,
                  code: 'SK III',
                  title: 'Grün · Später',
                  bg: 'bg-emerald-600/15 border-emerald-500/50 text-emerald-800 dark:text-emerald-200',
                  countColor: 'text-emerald-600 dark:text-emerald-400',
                },
                {
                  key: 'sk4' as const,
                  icon: 'triage_sk4' as const,
                  code: 'SK IV',
                  title: 'Blau · Abwartend',
                  bg: 'bg-blue-600/20 border-blue-500/50 text-blue-800 dark:text-blue-200',
                  countColor: 'text-blue-600 dark:text-blue-400',
                },
                {
                  key: 'ex' as const,
                  icon: 'triage_ex' as const,
                  code: 'EX / TOT',
                  title: 'Schwarz · Tot',
                  bg: 'bg-slate-100/80 dark:bg-slate-800/80 border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-200',
                  countColor: 'text-slate-900 dark:text-slate-100',
                },
              ] as const
            ).map((cat) => (
              <div
                key={cat.key}
                className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-2 ${cat.bg}`}
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-mono font-bold">{cat.code}</div>
                  <div className="text-[11px] opacity-85 truncate">{cat.title}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`font-mono text-lg font-bold tabular-nums ${cat.countColor}`}>
                    {triageSummary[cat.key]}
                  </span>
                  <button
                    type="button"
                    title={`${cat.code} auf Karte legen`}
                    onClick={() =>
                      placeSymbolQuick({
                        icon: cat.icon,
                        shortCode: cat.code,
                        label: `Triage ${cat.code}`,
                        triageCategory: cat.key,
                        count: 1,
                      })
                    }
                    className="p-1 rounded bg-slate-50/60 dark:bg-slate-950/60 hover:bg-slate-100 dark:hover:bg-slate-950 text-slate-900 dark:text-white transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Split Workspace: Left Tactical Symbol & Vehicle Palette + Right White Drawing Board */}
      <div className="grid grid-cols-1 xl:grid-cols-[310px_minmax(0,1fr)] gap-4 items-start">
        {/* Left Palette: Fleet Vehicles + DV 102 Symbols */}
        <aside className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col max-h-[780px] overflow-hidden">
          <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                Taktische Zeichen & Fahrzeuge
              </span>
              <span className="text-[11px] text-slate-600 dark:text-slate-400">Ziehen oder klicken</span>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={paletteSearch}
                onChange={(e) => setPaletteSearch(e.target.value)}
                placeholder="Symbol oder Fahrzeug suchen..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-4">
            {/* Section 1: Dynamic Fleet Vehicles (auto-updates whenever a new vehicle is created!) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                  <Truck className="w-3.5 h-3.5 shrink-0" />
                  <span>Fuhrpark ({fleetVehiclesForBoard.length})</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowAllFleetVehicles((v) => !v)}
                    className="text-[10px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white underline underline-offset-2 whitespace-nowrap"
                  >
                    {showAllFleetVehicles ? (isRd ? 'Nur RD/FüD' : 'Nur FW/FüD') : 'Alle Kfz'}
                  </button>
                  <button
                    type="button"
                    onClick={onNavigateToCreateVehicle}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-[10px] font-semibold text-amber-800 dark:text-amber-300 transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Kfz</span>
                  </button>
                </div>
              </div>

              {fleetVehiclesForBoard.length === 0 ? (
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 p-2.5 text-[11px] text-slate-600 dark:text-slate-400">
                  Keine Fahrzeuge gefunden. Lege unter „Kfz anlegen“ neue Fahrzeuge an – sie erscheinen sofort hier.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1.5">
                  {fleetVehiclesForBoard.map((veh) => {
                    const icon = resolveFleetVehicleIcon(veh.vehicleType, veh.callsign);
                    const shortCode = resolveVehicleShortCode(veh.vehicleType, veh.callsign);
                    const isPlaced = placedVehicleIds.has(veh.id);
                    const payload: DragTemplatePayload = {
                      icon,
                      shortCode,
                      label: veh.callsign,
                      sublabel: `${veh.vehicleType} · ${veh.station}`,
                      vehicleId: veh.id,
                    };
                    return (
                      <div
                        key={veh.id}
                        draggable
                        onDragStart={(e) => handlePaletteDragStart(e, payload)}
                        onClick={() => placeSymbolQuick(payload)}
                        title={`${veh.callsign} (${veh.vehicleType}) auf die Lagekarte ziehen oder anklicken`}
                        className={`group cursor-grab active:cursor-grabbing rounded-lg border p-2 transition-colors select-none flex flex-col items-center text-center gap-1 ${
                          isPlaced
                            ? 'border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/20 hover:bg-slate-200 dark:hover:bg-slate-800'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 hover:border-amber-500/60 hover:bg-slate-200/80 dark:hover:bg-slate-800/80'
                        }`}
                      >
                        <div className="w-full flex justify-center bg-white rounded p-1">
                          <TacticalSymbolSvg icon={icon} shortCode={shortCode} className="w-14 h-9" />
                        </div>
                        <span className="text-[10px] font-semibold text-slate-900 dark:text-slate-100 leading-tight line-clamp-2 w-full">
                          {veh.callsign}
                        </span>
                        {isPlaced && (
                          <span className="text-[9px] font-mono text-emerald-600 dark:text-emerald-400">auf Karte</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Section 2: Tactical Symbol Categories */}
            {groupedTemplates.map((group) => (
              <div key={group.key} className="space-y-2 pt-2 border-t border-slate-200/80 dark:border-slate-800/80">
                <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">{group.title}</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {group.items.map((tpl) => {
                    const payload: DragTemplatePayload = {
                      icon: tpl.icon,
                      shortCode: tpl.shortCode,
                      label: tpl.label,
                      triageCategory: tpl.triageCategory,
                      count: tpl.defaultCount,
                    };
                    return (
                      <div
                        key={tpl.templateId}
                        draggable
                        onDragStart={(e) => handlePaletteDragStart(e, payload)}
                        onClick={() => placeSymbolQuick(payload)}
                        title={`${tpl.label}: ${tpl.description} (ziehen oder klicken)`}
                        className="cursor-grab active:cursor-grabbing rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 hover:border-amber-500/60 hover:bg-slate-200/80 dark:hover:bg-slate-800/80 p-2 transition-colors select-none flex flex-col items-center text-center gap-1"
                      >
                        <div className="w-full flex justify-center bg-white rounded p-1">
                          <TacticalSymbolSvg
                            icon={tpl.icon}
                            shortCode={tpl.shortCode}
                            count={tpl.defaultCount}
                            className="w-14 h-9"
                          />
                        </div>
                        <span className="text-[10px] font-medium text-slate-800 dark:text-slate-200 leading-tight line-clamp-2 w-full">
                          {tpl.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Right Workspace: Toolbar + Inspector + Crisp White Drawing Canvas */}
        <div className="space-y-3 min-w-0">
          {/* Drawing & Grid Toolbar */}
          <div className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'select' as const, label: 'Verschieben', Icon: MousePointer2 },
                  { id: 'pen' as const, label: 'Stift', Icon: Pencil },
                  { id: 'line' as const, label: 'Linie', Icon: Minus },
                  { id: 'arrow' as const, label: 'Pfeil', Icon: ArrowUpRight },
                  { id: 'zone' as const, label: 'Zone', Icon: Square },
                  { id: 'text' as const, label: 'Text', Icon: Type },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTool(id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    tool === id
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {/* Colors, Line style, Grid & Undo/Redo */}
            <div className="flex flex-wrap items-center gap-2">
              {tool !== 'select' && (
                <div className="flex items-center gap-1.5 pr-2 border-r border-slate-200 dark:border-slate-800">
                  {DRAW_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      title={c.label}
                      onClick={() => setDrawColor(c.hex)}
                      style={{ backgroundColor: c.hex }}
                      className={`w-5 h-5 rounded-full border-2 transition-transform ${
                        drawColor === c.hex ? 'border-white scale-110' : 'border-slate-300 dark:border-slate-700'
                      }`}
                    />
                  ))}
                  {(tool === 'line' || tool === 'arrow' || tool === 'zone') && (
                    <button
                      type="button"
                      onClick={() => setDashedLine((v) => !v)}
                      className={`ml-1 px-2 py-1 rounded text-[11px] font-medium border whitespace-nowrap ${
                        dashedLine
                          ? 'border-amber-500 bg-amber-500/20 text-amber-800 dark:text-amber-300'
                          : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      Gestrichelt
                    </button>
                  )}
                  <select
                    value={strokeWidth}
                    onChange={(e) => setStrokeWidth(Number(e.target.value))}
                    aria-label="Linienstärke"
                    className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-1.5 py-1 text-[11px] text-slate-800 dark:text-slate-200"
                  >
                    <option value={2}>Dünn</option>
                    <option value={3}>Mittel</option>
                    <option value={5}>Stark</option>
                  </select>
                </div>
              )}

              {/* Grid selector */}
              <div className="inline-flex items-center gap-1 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-0.5">
                {(
                  [
                    ['plain', 'Weiß'],
                    ['grid', 'Raster'],
                    ['sectors', 'Planquadrate'],
                  ] as Array<[TacticalGridMode, string]>
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => commitState({ gridMode: mode }, { immediate: true })}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                      state.gridMode === mode
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    {mode !== 'plain' && <Grid className="w-3 h-3" />}
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              {/* Undo / Redo / Remove last line */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={undoStack.length === 0}
                  title="Rückgängig (Strg+Z)"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-35"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={redoStack.length === 0}
                  title="Wiederholen"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-35"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
                {state.strokes.length > 0 && (
                  <button
                    type="button"
                    onClick={deleteLastStroke}
                    className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap"
                  >
                    Letzte Linie weg
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Inline Text Tool Prompt (no window.prompt!) */}
          {tool === 'text' && (
            <div className="no-print rounded-xl border border-amber-500/40 bg-white dark:bg-slate-900 p-3 flex flex-wrap items-center gap-2.5">
              <Type className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <input
                type="text"
                autoFocus
                maxLength={80}
                value={pendingText}
                onChange={(e) => setPendingText(e.target.value)}
                placeholder="Beschriftung eingeben (z. B. Hauptstraße, EA 1, Nordseite) und danach auf die weiße Karte klicken..."
                className="flex-1 min-w-[220px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <span className="text-[11px] text-amber-800 dark:text-amber-300">
                Danach Position auf der weißen Karte anklicken
              </span>
            </div>
          )}

          {/* Selected Symbol Inspector */}
          {selectedItem && (
            <div className="no-print rounded-xl border border-amber-500/40 bg-white dark:bg-slate-900 p-3 flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[150px]">
                <label className="block text-[10px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Bezeichnung auf Karte
                </label>
                <input
                  type="text"
                  maxLength={48}
                  value={selectedItem.label}
                  onChange={(e) => updateSelectedItem({ label: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              <div className="w-28">
                <label className="block text-[10px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Kürzel im Zeichen
                </label>
                <input
                  type="text"
                  maxLength={10}
                  value={selectedItem.shortCode}
                  onChange={(e) => updateSelectedItem({ shortCode: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              <div className="flex-1 min-w-[140px]">
                <label className="block text-[10px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Auftrag / Zusatznotiz
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={selectedItem.note || ''}
                  onChange={(e) => updateSelectedItem({ note: e.target.value })}
                  placeholder="z. B. 1. OG, 2 C-Rohre, Klinik Merheim"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {selectedItem.triageCategory && (
                <div className="w-24">
                  <label className="block text-[10px] font-medium text-amber-800 dark:text-amber-300 mb-1">
                    Patienten
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={selectedItem.count ?? 1}
                    onChange={(e) =>
                      updateSelectedItem({
                        count: Math.max(1, Math.min(999, Number(e.target.value) || 1)),
                      })
                    }
                    className="w-full rounded-lg border border-amber-500/50 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              )}

              <div className="flex items-center gap-1.5">
                <select
                  value={selectedItem.scale}
                  onChange={(e) => updateSelectedItem({ scale: Number(e.target.value) })}
                  aria-label="Symbolgröße"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5 text-xs text-slate-800 dark:text-slate-200"
                >
                  <option value={0.8}>Klein</option>
                  <option value={1}>Mittel</option>
                  <option value={1.25}>Groß</option>
                </select>
                <button
                  type="button"
                  title="Um 45° links drehen"
                  onClick={() =>
                    updateSelectedItem({ rotation: (selectedItem.rotation - 45 + 360) % 360 })
                  }
                  className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Um 45° rechts drehen"
                  onClick={() =>
                    updateSelectedItem({ rotation: (selectedItem.rotation + 45) % 360 })
                  }
                  className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Duplizieren"
                  onClick={duplicateSelectedItem}
                  className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Symbol entfernen"
                  onClick={deleteSelectedItem}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-500/50 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/60 text-xs font-medium text-red-800 dark:text-red-200"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Löschen</span>
                </button>
              </div>
            </div>
          )}

          {/* Crisp Pure White Tactical Whiteboard Surface */}
          <div className="rounded-xl border border-slate-700 bg-white overflow-hidden shadow-sm">
            {/* Printable Whiteboard Top Header Strip */}
            <div className="px-4 py-2 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
              <div className="flex flex-wrap items-center gap-2 font-medium">
                <span className="font-bold text-slate-950">
                  {isRd ? 'LAGEKARTE RD' : 'LAGEKARTE FW'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-800">{state.title || 'Ohne Titel'}</span>
                {state.incidentRef && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-600">{state.incidentRef}</span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-slate-500">
                {state.windDirection && <span>{state.windDirection}</span>}
                <span>{state.items.length} Zeichen</span>
                {loading && <span>Synchronisiert...</span>}
              </div>
            </div>

            {/* Interactive White Canvas */}
            <div
              ref={boardRef}
              onDragOver={handleCanvasDragOver}
              onDragLeave={handleCanvasDragLeave}
              onDrop={handleCanvasDrop}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              className={`relative w-full aspect-[1200/760] bg-white select-none touch-none overflow-hidden ${
                tool === 'select'
                  ? 'cursor-default'
                  : tool === 'text'
                  ? 'cursor-text'
                  : 'cursor-crosshair'
              } ${isDragOverCanvas ? 'ring-4 ring-inset ring-amber-400/70' : ''}`}
            >
              {/* SVG Layer: Grid, Planquadrate, Drawings, Arrows, Zones, Free Text */}
              <svg
                viewBox={`0 0 ${TACTICAL_CANVAS_WIDTH} ${TACTICAL_CANVAS_HEIGHT}`}
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                <defs>
                  <pattern id="tactical-grid-small" width="40" height="40" patternUnits="userSpaceOnUse">
                    <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#E2E8F0" strokeWidth="1" />
                  </pattern>
                </defs>

                {state.gridMode === 'grid' && (
                  <rect width={TACTICAL_CANVAS_WIDTH} height={TACTICAL_CANVAS_HEIGHT} fill="url(#tactical-grid-small)" />
                )}

                {state.gridMode === 'sectors' && (
                  <g>
                    <rect width={TACTICAL_CANVAS_WIDTH} height={TACTICAL_CANVAS_HEIGHT} fill="url(#tactical-grid-small)" />
                    {SECTOR_COLS.map((col, idx) => {
                      const x = (idx * TACTICAL_CANVAS_WIDTH) / SECTOR_COLS.length;
                      const w = TACTICAL_CANVAS_WIDTH / SECTOR_COLS.length;
                      return (
                        <g key={col}>
                          {idx > 0 && (
                            <line
                              x1={x}
                              y1={0}
                              x2={x}
                              y2={TACTICAL_CANVAS_HEIGHT}
                              stroke="#CBD5E1"
                              strokeWidth="1.5"
                            />
                          )}
                          <text
                            x={x + w / 2}
                            y={18}
                            textAnchor="middle"
                            fill="#64748B"
                            fontSize="12"
                            fontWeight="700"
                            fontFamily="ui-monospace, monospace"
                          >
                            {col}
                          </text>
                        </g>
                      );
                    })}
                    {SECTOR_ROWS.map((row, idx) => {
                      const y = (idx * TACTICAL_CANVAS_HEIGHT) / SECTOR_ROWS.length;
                      const h = TACTICAL_CANVAS_HEIGHT / SECTOR_ROWS.length;
                      return (
                        <g key={row}>
                          {idx > 0 && (
                            <line
                              x1={0}
                              y1={y}
                              x2={TACTICAL_CANVAS_WIDTH}
                              y2={y}
                              stroke="#CBD5E1"
                              strokeWidth="1.5"
                            />
                          )}
                          <text
                            x={12}
                            y={y + h / 2 + 4}
                            textAnchor="start"
                            fill="#64748B"
                            fontSize="12"
                            fontWeight="700"
                            fontFamily="ui-monospace, monospace"
                          >
                            {row}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                )}

                {/* User Drawn Strokes / Lines / Arrows / Zones / Text */}
                {allStrokesToRender.map((s) => {
                  if (s.kind === 'pen' && s.points.length > 1) {
                    const d = s.points
                      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
                      .join(' ');
                    return (
                      <path
                        key={s.id}
                        d={d}
                        fill="none"
                        stroke={s.color}
                        strokeWidth={s.width}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    );
                  }
                  if ((s.kind === 'line' || s.kind === 'arrow') && s.points.length >= 2) {
                    const a = s.points[0];
                    const b = s.points[s.points.length - 1];
                    const angle = Math.atan2(b.y - a.y, b.x - a.x);
                    const headLen = 14 + s.width;
                    const p1x = b.x - headLen * Math.cos(angle - Math.PI / 6);
                    const p1y = b.y - headLen * Math.sin(angle - Math.PI / 6);
                    const p2x = b.x - headLen * Math.cos(angle + Math.PI / 6);
                    const p2y = b.y - headLen * Math.sin(angle + Math.PI / 6);
                    return (
                      <g key={s.id}>
                        <line
                          x1={a.x}
                          y1={a.y}
                          x2={b.x}
                          y2={b.y}
                          stroke={s.color}
                          strokeWidth={s.width}
                          strokeLinecap="round"
                          strokeDasharray={s.dashed ? '9 6' : undefined}
                        />
                        {s.kind === 'arrow' && (
                          <polygon points={`${b.x},${b.y} ${p1x},${p1y} ${p2x},${p2y}`} fill={s.color} />
                        )}
                      </g>
                    );
                  }
                  if (s.kind === 'zone' && s.points.length >= 2) {
                    const a = s.points[0];
                    const b = s.points[s.points.length - 1];
                    return (
                      <rect
                        key={s.id}
                        x={Math.min(a.x, b.x)}
                        y={Math.min(a.y, b.y)}
                        width={Math.abs(b.x - a.x)}
                        height={Math.abs(b.y - a.y)}
                        rx={4}
                        fill={s.color}
                        fillOpacity={0.12}
                        stroke={s.color}
                        strokeWidth={s.width}
                        strokeDasharray={s.dashed ? '8 6' : undefined}
                      />
                    );
                  }
                  if (s.kind === 'text' && s.text && s.points[0]) {
                    return (
                      <text
                        key={s.id}
                        x={s.points[0].x}
                        y={s.points[0].y}
                        fill={s.color}
                        fontSize={13 + s.width}
                        fontWeight="800"
                        fontFamily="ui-sans-serif, system-ui, sans-serif"
                      >
                        {s.text}
                      </text>
                    );
                  }
                  return null;
                })}
              </svg>

              {/* Empty Hint on White Canvas */}
              {state.items.length === 0 && state.strokes.length === 0 && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center p-6">
                  <div className="text-sm font-semibold text-slate-600 dark:text-slate-400">
                    {isRd
                      ? 'Ziehe Triage-Zeichen, MANV-Einrichtungen oder Rettungsmittel auf diese weiße Lagekarte'
                      : 'Ziehe taktische Zeichen oder Fahrzeuge aus der linken Leiste auf diese weiße Lagekarte'}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                    Alternativ links ein Symbol anklicken oder oben mit Stift, Linie, Pfeil & Zone zeichnen
                  </div>
                </div>
              )}

              {/* Placed Draggable Tactical Symbols */}
              {state.items.map((item) => {
                const isSelected = item.id === selectedItemId;
                const leftPct = (item.x / TACTICAL_CANVAS_WIDTH) * 100;
                const topPct = (item.y / TACTICAL_CANVAS_HEIGHT) * 100;
                return (
                  <div
                    key={item.id}
                    onPointerDown={(e) => handleItemPointerDown(e, item)}
                    style={{
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      transform: `translate(-50%, -50%) scale(${item.scale})`,
                    }}
                    className={`absolute flex flex-col items-center select-none ${
                      tool === 'select'
                        ? 'cursor-grab active:cursor-grabbing pointer-events-auto'
                        : 'pointer-events-none'
                    }`}
                  >
                    <div
                      style={{ transform: `rotate(${item.rotation}deg)` }}
                      className={`rounded-md p-0.5 transition-shadow ${
                        isSelected
                          ? 'ring-2 ring-amber-500 ring-offset-2 ring-offset-white bg-amber-50/40'
                          : 'hover:ring-2 hover:ring-slate-400/60'
                      }`}
                    >
                      <TacticalSymbolSvg
                        icon={item.icon}
                        shortCode={item.shortCode}
                        count={item.count}
                        className="w-[74px] h-[50px]"
                      />
                    </div>
                    <div className="mt-0.5 px-1.5 py-0.5 rounded bg-white/95 border border-slate-200/90 text-center max-w-[140px]">
                      <div className="text-[10px] font-bold text-slate-900 leading-tight truncate">
                        {item.label}
                      </div>
                      {item.note && (
                        <div className="text-[9px] text-slate-600 leading-tight truncate">
                          {item.note}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Quiet Footer Info */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 px-1">
            <span>
              Tipp: Symbol anklicken zum Beschriften, Drehen, Skalieren oder Patientenanzahl ändern · Entf-Taste löscht markiertes Zeichen
            </span>
            {state.updatedAt && (
              <span className="font-mono tabular-nums">
                Zuletzt aktualisiert: {new Date(state.updatedAt).toLocaleTimeString('de-DE')}
                {state.updatedBy ? ` · ${state.updatedBy}` : ''}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export { createEmptyTacticalMap };
