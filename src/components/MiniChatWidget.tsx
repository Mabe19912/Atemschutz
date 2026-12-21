import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  MessageSquare,
  RefreshCw,
  Send,
} from 'lucide-react';
import { playChatNotificationTone } from '../utils/soundAlerts';
import type { DispatchAlarm } from '../types/dispatch';
import type { OwnerBroadcastMessage } from '../types/sg1AndExams';
import type { TrainingRoomSummary } from '../types/trainingRooms';

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRank: string;
  text: string;
  createdAt: string;
}

interface MiniChatWidgetProps {
  rpToken: string | null;
  currentUserId?: string;
  nowMs: number;
  soundEnabled: boolean;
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
      | 'sg_todos:updated'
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
  currentUserId,
  nowMs,
  soundEnabled,
  onRealtimeEvent,
  onFmeAlarm,
  onOwnerBroadcast,
  onTrainingRoomsUpdated,
  onConnected,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [connected, setConnected] = useState(false);
  const [busyClear, setBusyClear] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const isOpenRef = useRef(isOpen);
  const soundEnabledRef = useRef(soundEnabled);
  const onRealtimeEventRef = useRef(onRealtimeEvent);
  const onFmeAlarmRef = useRef(onFmeAlarm);
  const onOwnerBroadcastRef = useRef(onOwnerBroadcast);
  const onTrainingRoomsUpdatedRef = useRef(onTrainingRoomsUpdated);
  const onConnectedRef = useRef(onConnected);

  useEffect(() => {
    isOpenRef.current = isOpen;
    if (isOpen) {
      setUnreadCount(0);
    }
  }, [isOpen]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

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

  useEffect(() => {
    if (isOpen && listEndRef.current) {
      listEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  useEffect(() => {
    if (!rpToken) {
      seenIdsRef.current.clear();
      setMessages([]);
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
            messages?: ChatMessage[];
            message?: ChatMessage;
            alarm?: DispatchAlarm;
            broadcast?: OwnerBroadcastMessage;
            rooms?: TrainingRoomSummary[];
          };

          if (payload.type === 'chat:init' && Array.isArray(payload.messages)) {
            setConnected(true);
            setErrorMsg(null);
            seenIdsRef.current = new Set(payload.messages.map((m) => m.id));
            setMessages(payload.messages);
            onConnectedRef.current?.();
          } else if (payload.type === 'chat:message' && payload.message) {
            const incoming = payload.message;
            if (seenIdsRef.current.has(incoming.id)) return;
            seenIdsRef.current.add(incoming.id);
            setMessages((prev) =>
              prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming].slice(-100)
            );
            if (soundEnabledRef.current) {
              playChatNotificationTone();
            }
            if (!isOpenRef.current) {
              setUnreadCount((c) => c + 1);
            }
          } else if (payload.type === 'chat:cleared') {
            seenIdsRef.current.clear();
            setMessages([]);
            setUnreadCount(0);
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
            payload.type === 'sg_todos:updated' ||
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
    setErrorMsg(null);
    setDraft('');

    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'chat:send', text: clean }));
      return;
    }

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({ text: clean }),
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
        setMessages((prev) =>
          prev.some((m) => m.id === msg.id) ? prev : [...prev, msg].slice(-100)
        );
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
    setErrorMsg(null);
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'chat:clear' }));
      setMessages([]);
      setUnreadCount(0);
      return;
    }
    setBusyClear(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      if (res.ok) {
        setMessages([]);
        setUnreadCount(0);
      }
    } finally {
      setBusyClear(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage();
  };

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
      aria-label="Funk-Chat"
      className={`no-print fixed bottom-3 right-3 md:right-[15.75rem] xl:right-[16.75rem] z-40 max-w-[calc(100vw-1.5rem)] rounded-xl border border-slate-300 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 shadow-2xl backdrop-blur-sm overflow-hidden transition-[width] duration-150 ${
        isOpen ? 'w-[332px]' : 'w-auto'
      }`}
    >
      {/* Kompakte Chat-Kopfzeile – eingeklappt nur als Button, öffnet sich erst bei Klick */}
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
        title={isOpen ? 'Funk-Chat schließen' : 'Funk-Chat öffnen'}
        className={`w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-2.5 cursor-pointer select-none ${
          isOpen ? 'border-b border-slate-200 dark:border-slate-800' : ''
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
          <span className="text-xs font-semibold text-slate-900 dark:text-white whitespace-nowrap">Funk-Chat</span>
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              connected ? 'bg-emerald-400' : 'bg-slate-500'
            }`}
            title={connected ? 'Live verbunden' : 'Verbindung wird hergestellt'}
          />
          {!isOpen && unreadCount > 0 && (
            <span className="font-mono text-[10px] font-bold text-amber-600 dark:text-amber-400">
              +{unreadCount}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isOpen && (
            <>
              <span className="font-mono tabular-nums text-[11px] text-slate-700 dark:text-slate-300 mr-1">
                {currentTimeStr}
              </span>
              <button
                type="button"
                disabled={busyClear}
                onClick={(e) => void handleClearChat(e)}
                title="Chat leeren (Refresh)"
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
          {/* Nachrichtenverlauf */}
          <div className="h-52 overflow-y-auto px-3 py-2.5 space-y-2 bg-white/90 dark:bg-slate-900/90">
            {messages.length === 0 ? (
              <div className="h-full flex items-center justify-center text-center text-[11px] text-slate-500 px-3">
                Noch keine Nachrichten im Funk-Chat.
              </div>
            ) : (
              messages.map((msg) => {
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
              placeholder="Nachricht (Enter zum Senden)..."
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
