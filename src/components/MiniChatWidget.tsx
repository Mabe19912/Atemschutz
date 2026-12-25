import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Maximize2,
  MessageSquare,
  RefreshCw,
  Send,
} from 'lucide-react';
import { playChatNotificationTone } from '../utils/soundAlerts';
import type { DispatchAlarm } from '../types/dispatch';
import {
  hasSg1Access,
  hasSg2Access,
  hasSg3Access,
  type OwnerBroadcastMessage,
} from '../types/sg1AndExams';
import type { TrainingRoomSummary } from '../types/trainingRooms';
import type { RpUser } from './RpLoginModal';

export type ChatChannelId = 'general' | 'sg1' | 'sg2' | 'sg3';
export type SgChatChannelId = 'sg1' | 'sg2' | 'sg3';

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRank: string;
  text: string;
  createdAt: string;
}

export type SgChatMessagesMap = Record<SgChatChannelId, ChatMessage[]>;

const CHANNEL_LABELS: Record<ChatChannelId, string> = {
  general: 'Funk',
  sg1: 'SG 1',
  sg2: 'SG 2',
  sg3: 'SG 3',
};

interface MiniChatWidgetProps {
  rpToken: string | null;
  rpUser?: RpUser | null;
  currentUserId?: string;
  nowMs: number;
  soundEnabled: boolean;
  onSgChatMessagesChange?: (messagesByChannel: SgChatMessagesMap) => void;
  onOpenFullSgChat?: (channel: SgChatChannelId) => void;
  onRealtimeEvent?: (
    eventType:
      | 'users:updated'
      | 'vehicles:updated'
      | 'firefighters:updated'
      | 'dispatch:updated'
      | 'watch_roster:updated'
      | 'tactical_map:fw:updated'
      | 'tactical_map:rd:updated'
      | 'ukk_roster:updated'
      | 'bf_rd_roster:updated'
      | 'ukk_documents:updated'
      | 'organigramm:updated'
      | 'ukk_organigramm:updated'
      | 'duty_schedule:updated'
      | 'asu_state:updated'
      | 'sg1_files:updated'
      | 'sg1_lists:updated'
      | 'sg1_ticker:updated'
      | 'training_ticker:updated'
      | 'sg_todos:updated'
      | 'raffle:updated'
      | 'live_tv:updated'
      | 'colleague_streams:updated'
      | 'exams:updated'
      | 'exam_archive:updated'
  ) => void;
  onFmeAlarm?: (alarm: DispatchAlarm) => void;
  onOwnerBroadcast?: (broadcast: OwnerBroadcastMessage | null) => void;
  onTrainingRoomsUpdated?: (rooms: TrainingRoomSummary[]) => void;
  onConnected?: () => void;
}

export const MiniChatWidget: React.FC<MiniChatWidgetProps> = ({
  rpToken,
  rpUser,
  currentUserId,
  nowMs,
  soundEnabled,
  onSgChatMessagesChange,
  onOpenFullSgChat,
  onRealtimeEvent,
  onFmeAlarm,
  onOwnerBroadcast,
  onTrainingRoomsUpdated,
  onConnected,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [activeChannel, setActiveChannel] = useState<ChatChannelId>('general');
  const [generalMessages, setGeneralMessages] = useState<ChatMessage[]>([]);
  const [sgMessages, setSgMessages] = useState<SgChatMessagesMap>({
    sg1: [],
    sg2: [],
    sg3: [],
  });
  const [draft, setDraft] = useState('');
  const [unreadByChannel, setUnreadByChannel] = useState<Record<ChatChannelId, number>>({
    general: 0,
    sg1: 0,
    sg2: 0,
    sg3: 0,
  });
  const [connected, setConnected] = useState(false);
  const [busyClear, setBusyClear] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const accessibleChannels = useMemo<ChatChannelId[]>(() => {
    const channels: ChatChannelId[] = ['general'];
    if (rpUser && !rpUser.isTemporary) {
      if (hasSg1Access(rpUser.role, rpUser.sgMemberships)) channels.push('sg1');
      if (hasSg2Access(rpUser.role, rpUser.sgMemberships)) channels.push('sg2');
      if (hasSg3Access(rpUser.role, rpUser.sgMemberships)) channels.push('sg3');
    }
    return channels;
  }, [rpUser]);

  const hasAnySgChannel = accessibleChannels.length > 1;
  const sgAccessKey = accessibleChannels.join(',');

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const isOpenRef = useRef(isOpen);
  const activeChannelRef = useRef<ChatChannelId>(activeChannel);
  const soundEnabledRef = useRef(soundEnabled);
  const onSgChatMessagesChangeRef = useRef(onSgChatMessagesChange);
  const onRealtimeEventRef = useRef(onRealtimeEvent);
  const onFmeAlarmRef = useRef(onFmeAlarm);
  const onOwnerBroadcastRef = useRef(onOwnerBroadcast);
  const onTrainingRoomsUpdatedRef = useRef(onTrainingRoomsUpdated);
  const onConnectedRef = useRef(onConnected);

  // If user loses access to the currently selected SG channel, fall back cleanly to general
  useEffect(() => {
    if (!accessibleChannels.includes(activeChannel)) {
      setActiveChannel('general');
    }
  }, [accessibleChannels, activeChannel]);

  useEffect(() => {
    isOpenRef.current = isOpen;
    activeChannelRef.current = activeChannel;
    if (isOpen) {
      setUnreadByChannel((prev) =>
        prev[activeChannel] > 0 ? { ...prev, [activeChannel]: 0 } : prev
      );
    }
  }, [isOpen, activeChannel]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    onSgChatMessagesChangeRef.current = onSgChatMessagesChange;
  }, [onSgChatMessagesChange]);

  useEffect(() => {
    onRealtimeEventRef.current = onRealtimeEvent;
  }, [onRealtimeEvent]);

  useEffect(() => {
    onFmeAlarmRef.current = onFmeAlarm;
  }, [onFmeAlarm]);

  useEffect(() => {
    onOwnerBroadcastRef.current = onOwnerBroadcast;
  }, [onOwnerBroadcast]);

  useEffect(() => {
    onTrainingRoomsUpdatedRef.current = onTrainingRoomsUpdated;
  }, [onTrainingRoomsUpdated]);

  useEffect(() => {
    onConnectedRef.current = onConnected;
  }, [onConnected]);

  // Propagate live SG chat messages to parent (used by full-screen SgChatView)
  useEffect(() => {
    onSgChatMessagesChangeRef.current?.(sgMessages);
  }, [sgMessages]);

  // Just-in-time permission sync: whenever user's SG memberships change, ask WS for updated SG channels
  useEffect(() => {
    const ws = wsRef.current;
    if (connected && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'sg_chat:sync' }));
    }
  }, [sgAccessKey, connected]);

  const currentMessages =
    activeChannel === 'general' ? generalMessages : sgMessages[activeChannel];

  useEffect(() => {
    if (isOpen && listEndRef.current) {
      listEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [currentMessages, isOpen, activeChannel]);

  useEffect(() => {
    if (!rpToken) {
      seenIdsRef.current.clear();
      setGeneralMessages([]);
      setSgMessages({ sg1: [], sg2: [], sg3: [] });
      setUnreadByChannel({ general: 0, sg1: 0, sg2: 0, sg3: 0 });
      setConnected(false);
      return;
    }

    let disposed = false;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/chat`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'auth', token: rpToken }));
      };

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(String(event.data)) as {
            type?: string;
            channel?: ChatChannelId;
            messages?: ChatMessage[];
            sgMessages?: Partial<Record<SgChatChannelId, ChatMessage[]>>;
            message?: ChatMessage;
            error?: string;
            alarm?: DispatchAlarm;
            broadcast?: OwnerBroadcastMessage;
            rooms?: TrainingRoomSummary[];
          };

          if (payload.type === 'chat:init' && Array.isArray(payload.messages)) {
            setConnected(true);
            setErrorMsg(null);
            const nextSeen = new Set(payload.messages.map((m) => m.id));
            const nextSg: SgChatMessagesMap = {
              sg1: Array.isArray(payload.sgMessages?.sg1) ? payload.sgMessages.sg1 : [],
              sg2: Array.isArray(payload.sgMessages?.sg2) ? payload.sgMessages.sg2 : [],
              sg3: Array.isArray(payload.sgMessages?.sg3) ? payload.sgMessages.sg3 : [],
            };
            for (const ch of ['sg1', 'sg2', 'sg3'] as const) {
              for (const m of nextSg[ch]) nextSeen.add(m.id);
            }
            seenIdsRef.current = nextSeen;
            setGeneralMessages(payload.messages);
            setSgMessages(nextSg);
            onConnectedRef.current?.();
          } else if (payload.type === 'sg_chat:init' && payload.sgMessages) {
            const nextSg: SgChatMessagesMap = {
              sg1: Array.isArray(payload.sgMessages.sg1) ? payload.sgMessages.sg1 : [],
              sg2: Array.isArray(payload.sgMessages.sg2) ? payload.sgMessages.sg2 : [],
              sg3: Array.isArray(payload.sgMessages.sg3) ? payload.sgMessages.sg3 : [],
            };
            for (const ch of ['sg1', 'sg2', 'sg3'] as const) {
              for (const m of nextSg[ch]) seenIdsRef.current.add(m.id);
            }
            setSgMessages(nextSg);
          } else if (payload.type === 'chat:message' && payload.message) {
            const incoming = payload.message;
            if (seenIdsRef.current.has(incoming.id)) return;
            seenIdsRef.current.add(incoming.id);
            setGeneralMessages((prev) =>
              prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming].slice(-120)
            );
            if (soundEnabledRef.current) {
              playChatNotificationTone();
            }
            if (!isOpenRef.current || activeChannelRef.current !== 'general') {
              setUnreadByChannel((prev) => ({ ...prev, general: prev.general + 1 }));
            }
          } else if (
            payload.type === 'sg_chat:message' &&
            payload.message &&
            (payload.channel === 'sg1' || payload.channel === 'sg2' || payload.channel === 'sg3')
          ) {
            const ch = payload.channel;
            const incoming = payload.message;
            if (seenIdsRef.current.has(incoming.id)) return;
            seenIdsRef.current.add(incoming.id);
            setSgMessages((prev) => ({
              ...prev,
              [ch]: prev[ch].some((m) => m.id === incoming.id)
                ? prev[ch]
                : [...prev[ch], incoming].slice(-150),
            }));
            if (soundEnabledRef.current) {
              playChatNotificationTone();
            }
            if (!isOpenRef.current || activeChannelRef.current !== ch) {
              setUnreadByChannel((prev) => ({ ...prev, [ch]: prev[ch] + 1 }));
            }
          } else if (payload.type === 'chat:cleared') {
            setGeneralMessages([]);
            setUnreadByChannel((prev) => ({ ...prev, general: 0 }));
          } else if (
            payload.type === 'sg_chat:cleared' &&
            (payload.channel === 'sg1' || payload.channel === 'sg2' || payload.channel === 'sg3')
          ) {
            const ch = payload.channel;
            setSgMessages((prev) => ({ ...prev, [ch]: [] }));
            setUnreadByChannel((prev) => ({ ...prev, [ch]: 0 }));
          } else if (payload.type === 'chat:error' && payload.error) {
            setErrorMsg(payload.error);
          } else if (payload.type === 'dispatch:fme' && payload.alarm) {
            onFmeAlarmRef.current?.(payload.alarm);
          } else if (payload.type === 'owner:broadcast' && payload.broadcast) {
            onOwnerBroadcastRef.current?.(payload.broadcast);
          } else if (payload.type === 'owner:broadcast:cleared') {
            onOwnerBroadcastRef.current?.(null);
          } else if (payload.type === 'training:rooms:updated' && Array.isArray(payload.rooms)) {
            onTrainingRoomsUpdatedRef.current?.(payload.rooms);
          } else if (
            payload.type === 'users:updated' ||
            payload.type === 'vehicles:updated' ||
            payload.type === 'firefighters:updated' ||
            payload.type === 'dispatch:updated' ||
            payload.type === 'watch_roster:updated' ||
            payload.type === 'tactical_map:fw:updated' ||
            payload.type === 'tactical_map:rd:updated' ||
            payload.type === 'ukk_roster:updated' ||
            payload.type === 'bf_rd_roster:updated' ||
            payload.type === 'ukk_documents:updated' ||
            payload.type === 'organigramm:updated' ||
            payload.type === 'ukk_organigramm:updated' ||
            payload.type === 'duty_schedule:updated' ||
            payload.type === 'asu_state:updated' ||
            payload.type === 'sg1_files:updated' ||
            payload.type === 'sg1_lists:updated' ||
            payload.type === 'sg1_ticker:updated' ||
            payload.type === 'training_ticker:updated' ||
            payload.type === 'sg_todos:updated' ||
            payload.type === 'raffle:updated' ||
            payload.type === 'live_tv:updated' ||
            payload.type === 'colleague_streams:updated' ||
            payload.type === 'exams:updated' ||
            payload.type === 'exam_archive:updated'
          ) {
            onRealtimeEventRef.current?.(payload.type);
          }
        } catch {
          // ignore malformed payload
        }
      };

      ws.onclose = () => {
        setConnected(false);
        wsRef.current = null;
        if (!disposed) {
          reconnectTimerRef.current = window.setTimeout(connect, 2500);
        }
      };

      ws.onerror = () => {
        setConnected(false);
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [rpToken]);

  const sendMessage = async () => {
    const clean = draft.trim();
    if (!clean || !rpToken) return;
    const channel = activeChannel;
    setErrorMsg(null);
    setDraft('');

    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'chat:send', channel, text: clean }));
      return;
    }

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({ channel, text: clean }),
      });
      if (!res.ok) {
        const errData = (await res.json()) as { error?: string };
        setErrorMsg(errData.error || 'Nachricht konnte nicht gesendet werden.');
        setDraft(clean);
        return;
      }
      const data = (await res.json()) as { message?: ChatMessage };
      if (data.message && !seenIdsRef.current.has(data.message.id)) {
        const msg = data.message;
        seenIdsRef.current.add(msg.id);
        if (channel === 'general') {
          setGeneralMessages((prev) =>
            prev.some((m) => m.id === msg.id) ? prev : [...prev, msg].slice(-120)
          );
        } else {
          setSgMessages((prev) => ({
            ...prev,
            [channel]: prev[channel].some((m) => m.id === msg.id)
              ? prev[channel]
              : [...prev[channel], msg].slice(-150),
          }));
        }
        if (soundEnabledRef.current) {
          playChatNotificationTone();
        }
      }
    } catch {
      setErrorMsg('Verbindung fehlgeschlagen.');
      setDraft(clean);
    }
  };

  const handleClearChat = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!rpToken || busyClear) return;
    const channel = activeChannel;
    setErrorMsg(null);
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'chat:clear', channel }));
      if (channel === 'general') {
        setGeneralMessages([]);
      } else {
        setSgMessages((prev) => ({ ...prev, [channel]: [] }));
      }
      setUnreadByChannel((prev) => ({ ...prev, [channel]: 0 }));
      return;
    }
    setBusyClear(true);
    try {
      const res = await fetch(`/api/chat?channel=${encodeURIComponent(channel)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      if (res.ok) {
        if (channel === 'general') {
          setGeneralMessages([]);
        } else {
          setSgMessages((prev) => ({ ...prev, [channel]: [] }));
        }
        setUnreadByChannel((prev) => ({ ...prev, [channel]: 0 }));
      }
    } finally {
      setBusyClear(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage();
  };

  const totalUnread = accessibleChannels.reduce((acc, ch) => acc + (unreadByChannel[ch] || 0), 0);

  const currentTimeStr = new Date(nowMs).toLocaleTimeString('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  if (!rpToken) {
    return null;
  }

  return (
    <aside
      aria-label="Funk- und SG-Chat"
      className={`no-print fixed bottom-3 right-3 md:right-[15.75rem] xl:right-[16.75rem] z-40 max-w-[calc(100vw-1.5rem)] rounded-xl border border-slate-300 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 shadow-2xl backdrop-blur-sm overflow-hidden transition-[width] duration-150 ${
        isOpen ? 'w-[356px]' : 'w-auto'
      }`}
    >
      {/* Kompakte Chat-Kopfzeile */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setIsOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsOpen((v) => !v);
          }
        }}
        title={isOpen ? 'Chat schließen' : 'Chat öffnen'}
        className={`w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-2.5 cursor-pointer select-none ${
          isOpen ? 'border-b border-slate-200 dark:border-slate-800' : ''
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
          <span className="text-xs font-semibold text-slate-900 dark:text-white whitespace-nowrap">
            {hasAnySgChannel ? 'Funk & SG-Chat' : 'Funk-Chat'}
          </span>
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              connected ? 'bg-emerald-400' : 'bg-slate-500'
            }`}
            title={connected ? 'Live verbunden' : 'Verbindung wird hergestellt'}
          />
          {!isOpen && totalUnread > 0 && (
            <span className="font-mono text-[10px] font-bold text-amber-600 dark:text-amber-400 tabular-nums">
              +{totalUnread}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isOpen && (
            <>
              <span className="font-mono tabular-nums text-[11px] text-slate-700 dark:text-slate-300 mr-1">
                {currentTimeStr}
              </span>
              {activeChannel !== 'general' && onOpenFullSgChat && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenFullSgChat(activeChannel);
                    setIsOpen(false);
                  }}
                  title="SG-Chat groß öffnen"
                  aria-label="SG-Chat groß öffnen"
                  className="p-1 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-amber-500 transition-colors"
                >
                  <Maximize2 className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                disabled={busyClear}
                onClick={(e) => void handleClearChat(e)}
                title={`${CHANNEL_LABELS[activeChannel]}-Chat leeren`}
                aria-label="Chat leeren"
                className="p-1 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-amber-400 transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${busyClear ? 'animate-spin' : ''}`} />
              </button>
            </>
          )}
          <span className="p-0.5 text-slate-600 dark:text-slate-400" aria-hidden="true">
            {isOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </span>
        </div>
      </div>

      {isOpen && (
        <div className="flex flex-col">
          {/* Kanal-Auswahl (Funk + SG 1 / SG 2 / SG 3 je nach Berechtigung) */}
          {hasAnySgChannel && (
            <div
              role="tablist"
              aria-label="Chat-Kanal wählen"
              className="px-2 py-1.5 bg-slate-100/80 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1"
            >
              {accessibleChannels.map((ch) => {
                const active = activeChannel === ch;
                const unread = unreadByChannel[ch] || 0;
                return (
                  <button
                    key={ch}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setActiveChannel(ch);
                      setErrorMsg(null);
                    }}
                    className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <span>{CHANNEL_LABELS[ch]}</span>
                    {!active && unread > 0 && (
                      <span className="font-mono text-[10px] font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                        +{unread}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Nachrichtenverlauf */}
          <div className="h-56 overflow-y-auto px-3 py-2.5 space-y-2 bg-white/90 dark:bg-slate-900/90">
            {currentMessages.length === 0 ? (
              <div className="h-full flex items-center justify-center text-center text-[11px] text-slate-500 px-3">
                {activeChannel === 'general'
                  ? 'Noch keine Nachrichten im Funk-Chat.'
                  : `Noch keine Nachrichten im ${CHANNEL_LABELS[activeChannel]}-Chat.`}
              </div>
            ) : (
              currentMessages.map((msg) => {
                const isOwn = Boolean(currentUserId && msg.senderId === currentUserId);
                const msgTime = new Date(msg.createdAt).toLocaleTimeString('de-DE', {
                  hour: '2-digit',
                  minute: '2-digit',
                });
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-lg border px-2.5 py-1.5 text-xs ${
                        isOwn
                          ? 'bg-amber-500/15 border-amber-500/35 text-slate-900 dark:text-slate-100'
                          : 'bg-slate-100/90 dark:bg-slate-800/90 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] mb-0.5">
                        <span className="font-semibold text-amber-800 dark:text-amber-300 truncate">
                          {msg.senderRank ? `${msg.senderRank} ` : ''}
                          {msg.senderName}
                        </span>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400 shrink-0">
                          {msgTime}
                        </span>
                      </div>
                      <p className="text-xs leading-snug break-words text-slate-900 dark:text-slate-100">
                        {msg.text}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={listEndRef} />
          </div>

          {errorMsg && (
            <div className="px-3 py-1 bg-red-50 dark:bg-red-950/60 border-t border-red-300 dark:border-red-900 text-[10px] text-red-800 dark:text-red-200">
              {errorMsg}
            </div>
          )}

          {/* Eingabezeile mit ENTER-Versand & Senden-Button */}
          <form
            onSubmit={handleSubmit}
            className="p-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center gap-1.5"
          >
            <input
              type="text"
              maxLength={500}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage();
                }
              }}
              placeholder={
                activeChannel === 'general'
                  ? 'Funk-Nachricht (Enter)...'
                  : `Nachricht an ${CHANNEL_LABELS[activeChannel]} (Enter)...`
              }
              aria-label="Chat-Nachricht eingeben"
              className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-45 disabled:hover:bg-amber-500 text-xs font-semibold text-slate-950 transition-colors shrink-0"
            >
              <Send className="w-3 h-3" />
              <span>Senden</span>
            </button>
          </form>
        </div>
      )}
    </aside>
  );
};
