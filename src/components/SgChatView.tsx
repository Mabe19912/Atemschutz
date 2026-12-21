import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquare, RefreshCw, Send, Trash2 } from 'lucide-react';
import type { RpUser } from './RpLoginModal';
import type {
  ChatMessage,
  SgChatChannelId,
  SgChatMessagesMap,
} from './MiniChatWidget';
import {
  hasSg1Access,
  hasSg2Access,
  hasSg3Access,
} from '../types/sg1AndExams';

interface SgChatViewProps {
  rpToken: string;
  rpUser: RpUser;
  initialChannel?: SgChatChannelId;
  messagesByChannel: SgChatMessagesMap;
  onMessagesChange?: (next: SgChatMessagesMap) => void;
}

interface SgChannelMeta {
  id: SgChatChannelId;
  label: string;
  shortLabel: string;
  subtitle: string;
}

const SG_CHANNELS: readonly SgChannelMeta[] = [
  {
    id: 'sg1',
    label: 'Sachgebiet 1 BF',
    shortLabel: 'SG 1',
    subtitle: 'Feuerwehrschule, Ausbildung & Vorbeugende Gefahrenabwehr',
  },
  {
    id: 'sg2',
    label: 'Sachgebiet 2 BF',
    shortLabel: 'SG 2',
    subtitle: 'Personal, Verwaltung & Urkundenwesen',
  },
  {
    id: 'sg3',
    label: 'Sachgebiet 3 BF',
    shortLabel: 'SG 3',
    subtitle: 'Rettungsdienst & Einsatzkoordination',
  },
];

export const SgChatView: React.FC<SgChatViewProps> = ({
  rpToken,
  rpUser,
  initialChannel,
  messagesByChannel,
  onMessagesChange,
}) => {
  const allowedChannels = useMemo<SgChannelMeta[]>(() => {
    return SG_CHANNELS.filter((ch) => {
      if (ch.id === 'sg1') return hasSg1Access(rpUser.role, rpUser.sgMemberships);
      if (ch.id === 'sg2') return hasSg2Access(rpUser.role, rpUser.sgMemberships);
      if (ch.id === 'sg3') return hasSg3Access(rpUser.role, rpUser.sgMemberships);
      return false;
    });
  }, [rpUser.role, rpUser.sgMemberships]);

  const [activeChannel, setActiveChannel] = useState<SgChatChannelId>(() => {
    if (initialChannel && allowedChannels.some((c) => c.id === initialChannel)) {
      return initialChannel;
    }
    return allowedChannels[0]?.id || 'sg1';
  });
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialChannel && allowedChannels.some((c) => c.id === initialChannel)) {
      setActiveChannel(initialChannel);
    }
  }, [initialChannel, allowedChannels]);

  useEffect(() => {
    if (allowedChannels.length > 0 && !allowedChannels.some((c) => c.id === activeChannel)) {
      setActiveChannel(allowedChannels[0].id);
    }
  }, [allowedChannels, activeChannel]);

  const currentMeta =
    allowedChannels.find((c) => c.id === activeChannel) || allowedChannels[0] || SG_CHANNELS[0];
  const currentMessages = messagesByChannel[activeChannel] || [];

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [currentMessages.length, activeChannel]);

  const refreshChannel = async (channel: SgChatChannelId) => {
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/chat?channel=${encodeURIComponent(channel)}`, {
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json()) as { messages?: ChatMessage[]; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || 'Chat konnte nicht aktualisiert werden.');
        return;
      }
      if (Array.isArray(data.messages)) {
        onMessagesChange?.({
          ...messagesByChannel,
          [channel]: data.messages,
        });
      }
    } catch {
      setErrorMsg('Verbindung zum Chat-Server fehlgeschlagen.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || sending) return;
    setSending(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({ channel: activeChannel, text: clean }),
      });
      const data = (await res.json()) as { message?: ChatMessage; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || 'Nachricht konnte nicht gesendet werden.');
        return;
      }
      setDraft('');
      if (data.message) {
        const msg = data.message;
        const existing = messagesByChannel[activeChannel] || [];
        if (!existing.some((m) => m.id === msg.id)) {
          onMessagesChange?.({
            ...messagesByChannel,
            [activeChannel]: [...existing, msg].slice(-150),
          });
        }
      }
    } catch {
      setErrorMsg('Nachricht konnte nicht gesendet werden.');
    } finally {
      setSending(false);
    }
  };

  const handleClear = async () => {
    if (clearing || currentMessages.length === 0) return;
    setClearing(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/chat?channel=${encodeURIComponent(activeChannel)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(data.error || 'Chat konnte nicht geleert werden.');
        return;
      }
      onMessagesChange?.({
        ...messagesByChannel,
        [activeChannel]: [],
      });
    } finally {
      setClearing(false);
    }
  };

  if (allowedChannels.length === 0) {
    return (
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-2">
        <MessageSquare className="w-8 h-8 mx-auto text-slate-400" />
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
          Sachgebiets-Chat (SG 1–3 BF)
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Du bist aktuell keinem Sachgebiet (SG 1, SG 2 oder SG 3) zugeordnet.
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col min-h-[540px]">
      {/* Header & Channel Switcher */}
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Sachgebiets-Chat · {currentMeta.label}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {currentMeta.subtitle} · Echtzeit-Kanal für zugeordnete Mitarbeiter &amp; Leitung
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="tablist"
            aria-label="Sachgebiets-Chat wählen"
            className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
          >
            {allowedChannels.map((ch) => {
              const isCurrent = ch.id === activeChannel;
              const count = (messagesByChannel[ch.id] || []).length;
              return (
                <button
                  key={ch.id}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  onClick={() => {
                    setActiveChannel(ch.id);
                    setErrorMsg(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                    isCurrent
                      ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>{ch.shortLabel}</span>
                  {count > 0 && (
                    <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => void refreshChannel(activeChannel)}
            title="Nachrichten aktualisieren"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            disabled={clearing || currentMessages.length === 0}
            onClick={() => void handleClear()}
            title={`${currentMeta.shortLabel}-Verlauf leeren`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-red-400/60 hover:text-red-600 dark:hover:text-red-400 text-xs font-medium text-slate-600 dark:text-slate-400 transition-colors disabled:opacity-40 whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Leeren</span>
          </button>
        </div>
      </div>

      {/* Messages Stream */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3 bg-slate-50/50 dark:bg-slate-950/40 max-h-[58vh] min-h-[340px]">
        {currentMessages.length === 0 ? (
          <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-6 space-y-2">
            <MessageSquare className="w-7 h-7 text-slate-400" />
            <div className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Noch keine Nachrichten in {currentMeta.label}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
              Schreibe die erste Nachricht an das Team von {currentMeta.shortLabel}. Alle berechtigten Kollegen erhalten sie live in Echtzeit.
            </p>
          </div>
        ) : (
          currentMessages.map((msg) => {
            const isOwn = msg.senderId === rpUser.id;
            const dateObj = new Date(msg.createdAt);
            const timeStr = Number.isFinite(dateObj.getTime())
              ? dateObj.toLocaleString('de-DE', {
                  day: '2-digit',
                  month: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : '';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[82%] sm:max-w-[70%] rounded-xl border px-3.5 py-2.5 ${
                    isOwn
                      ? 'bg-amber-500/12 border-amber-500/35 text-slate-900 dark:text-slate-100'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 text-[11px] mb-1">
                    <span className="font-semibold text-amber-800 dark:text-amber-300">
                      {msg.senderRank ? `${msg.senderRank} ` : ''}
                      {msg.senderName}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {timeStr}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed whitespace-pre-wrap break-words text-slate-800 dark:text-slate-100">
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
        <div className="px-5 py-2 border-t border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/50 text-xs text-red-800 dark:text-red-200">
          {errorMsg}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => void handleSend(e)}
        className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2.5"
      >
        <input
          type="text"
          maxLength={600}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={`Nachricht an ${currentMeta.label} schreiben…`}
          aria-label={`Nachricht an ${currentMeta.label}`}
          className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
        <button
          type="submit"
          disabled={!draft.trim() || sending}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          <span>Senden</span>
        </button>
      </form>
    </section>
  );
};
