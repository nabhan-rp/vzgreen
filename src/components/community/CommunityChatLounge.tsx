import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  BadgeCheck,
  Hash,
  Loader2,
  MessageSquare,
  RefreshCw,
  Reply,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { COMMUNITY_CHAT_ROOMS, type CommunityRoomId } from '../../data/communityData';
import type { Language } from '../../data/i18n';
import type { GreenIdentity } from '../../hooks/useGreenIdentity';
import {
  fetchCommunityChat,
  sendCommunityChatMessage,
  type CommunityChatMessage,
} from '../../lib/api';
import { TurnstileWidget } from '../TurnstileWidget';

interface CommunityChatLoungeProps {
  lang: Language;
  identity: GreenIdentity;
  myHandle: string;
  getAccessToken: () => Promise<string>;
  onNavigate: (to: string) => void;
  onOpenSsoModal: () => void;
  onMutated: () => void;
}

function formatChatTime(iso: string, lang: Language): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso.slice(11, 16);
    return dt.toLocaleTimeString(lang === 'id' ? 'id-ID' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function CommunityChatLounge({
  lang,
  identity,
  myHandle,
  getAccessToken,
  onNavigate,
  onOpenSsoModal,
  onMutated,
}: CommunityChatLoungeProps) {
  const [activeRoom, setActiveRoom] = useState<CommunityRoomId>('umum-hijau');
  const [messages, setMessages] = useState<CommunityChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  // Composer state
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<CommunityChatMessage | null>(null);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const lastCreatedAtRef = useRef<string>('');
  const isInitialLoadRef = useRef<boolean>(true);

  const activeRoomMeta =
    COMMUNITY_CHAT_ROOMS.find((r) => r.id === activeRoom) || COMMUNITY_CHAT_ROOMS[0];

  const appendUniqueMessages = useCallback((incoming: CommunityChatMessage[]) => {
    if (incoming.length === 0) return;
    setMessages((prev) => {
      const seen = new Set(prev.map((m) => m.id));
      const added = incoming.filter((m) => !seen.has(m.id));
      if (added.length === 0) return prev;
      const merged = [...prev, ...added].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      const latest = merged[merged.length - 1];
      if (latest) lastCreatedAtRef.current = latest.createdAt;
      return merged.slice(-120);
    });
  }, []);

  const loadRoomFull = useCallback(async (roomId: CommunityRoomId) => {
    setLoading(true);
    setErrorMsg(null);
    isInitialLoadRef.current = true;
    lastCreatedAtRef.current = '';
    try {
      const data = await fetchCommunityChat(roomId);
      setMessages(data.messages);
      if (data.messages.length > 0) {
        lastCreatedAtRef.current = data.messages[data.messages.length - 1].createdAt;
      }
    } catch {
      setMessages([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const syncDelta = useCallback(
    async (roomId: CommunityRoomId, showIndicator = false) => {
      if (showIndicator) setSyncing(true);
      try {
        const data = await fetchCommunityChat(roomId, lastCreatedAtRef.current);
        if (data.messages.length > 0) {
          appendUniqueMessages(data.messages);
        }
      } catch {
        // Ignore transient polling failures
      } finally {
        if (showIndicator) setSyncing(false);
      }
    },
    [appendUniqueMessages]
  );

  useEffect(() => {
    setReplyTo(null);
    void loadRoomFull(activeRoom);

    // Try SSE stream (active on Express dev bridge); gracefully fall back to 6s delta sync (Cloudflare Worker)
    let eventSource: EventSource | null = null;
    try {
      if (typeof EventSource !== 'undefined') {
        eventSource = new EventSource(
          `/api/community/chat/stream?room=${encodeURIComponent(activeRoom)}`
        );
        eventSource.addEventListener('message', (evt) => {
          try {
            const parsed = JSON.parse(evt.data) as {
              type?: string;
              message?: CommunityChatMessage;
            };
            if (parsed.message && parsed.message.roomId === activeRoom) {
              appendUniqueMessages([parsed.message]);
            }
          } catch {
            // Ignore malformed SSE frame
          }
        });
        eventSource.onerror = () => {
          // On Cloudflare Workers, SSE route is not used; close cleanly and rely on delta polling.
          if (eventSource) {
            eventSource.close();
            eventSource = null;
          }
        };
      }
    } catch {
      // EventSource unavailable
    }

    const timer = window.setInterval(() => {
      void syncDelta(activeRoom, false);
    }, 6000);

    return () => {
      window.clearInterval(timer);
      if (eventSource) {
        eventSource.close();
      }
    };
  }, [activeRoom, appendUniqueMessages, loadRoomFull, syncDelta]);

  useEffect(() => {
    if (!loading && listEndRef.current) {
      listEndRef.current.scrollIntoView({
        behavior: isInitialLoadRef.current ? 'auto' : 'smooth',
        block: 'nearest',
      });
      isInitialLoadRef.current = false;
    }
  }, [messages.length, loading]);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const body = draft.trim();
    if (!body) {
      setErrorMsg(lang === 'id' ? 'Tulis pesan terlebih dahulu.' : 'Please type a message first.');
      return;
    }
    if (identity.mode === 'guest' && !turnstileToken) {
      setErrorMsg(
        lang === 'id'
          ? 'Tamu wajib menyelesaikan verifikasi Cloudflare Turnstile sebelum mengirim pesan.'
          : 'Guests must complete Cloudflare Turnstile verification before sending messages.'
      );
      return;
    }

    setSending(true);
    try {
      const token = identity.mode === 'sso' ? await getAccessToken() : undefined;
      const authorName =
        identity.mode === 'sso'
          ? identity.displayName
          : identity.guestAlias.trim() || 'Tamu Hijau';
      const replyPreview = replyTo
        ? `${replyTo.authorName}: ${replyTo.body.slice(0, 80)}`
        : '';

      const created = await sendCommunityChatMessage(
        {
          roomId: activeRoom,
          actorKey: identity.actorKey,
          authorName,
          authorHandle: myHandle || undefined,
          body,
          replyToId: replyTo?.id || null,
          replyPreview,
          turnstileToken: identity.mode === 'guest' ? turnstileToken : undefined,
        },
        token
      );

      appendUniqueMessages([created]);
      setDraft('');
      setReplyTo(null);
      if (identity.mode === 'guest') {
        setTurnstileToken('');
        setTurnstileReset((v) => v + 1);
      }
      onMutated();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'id'
            ? 'Gagal mengirim pesan obrolan.'
            : 'Failed to send chat message.'
      );
      if (identity.mode === 'guest') {
        setTurnstileToken('');
        setTurnstileReset((v) => v + 1);
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Channel Sidebar */}
      <aside className="lg:col-span-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-[#232732]">
          <p className="font-mono text-[11px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            {lang === 'id' ? 'Kanal Lounge Relawan' : 'Volunteer Lounge Channels'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'id'
              ? 'Pilih topik diskusi lintas komunitas Nusantara.'
              : 'Pick a topic room to coordinate with members.'}
          </p>
        </div>

        <nav className="divide-y divide-slate-100 dark:divide-[#1E232D]" aria-label="Chat channels">
          {COMMUNITY_CHAT_ROOMS.map((room) => {
            const isSelected = room.id === activeRoom;
            return (
              <button
                key={room.id}
                type="button"
                onClick={() => setActiveRoom(room.id)}
                className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-50/80 dark:bg-emerald-500/10'
                    : 'hover:bg-slate-50 dark:hover:bg-[#171B23]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-mono text-xs font-semibold ${
                      isSelected
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {room.slug}
                  </span>
                  {isSelected && (
                    <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      {lang === 'id' ? 'Aktif' : 'Active'}
                    </span>
                  )}
                </div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                  {room.name[lang]}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed line-clamp-2">
                  {room.topic[lang]}
                </p>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Active Chat Stream + Composer */}
      <section className="lg:col-span-8 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] flex flex-col overflow-hidden">
        {/* Room Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#232732] flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Hash className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                {activeRoomMeta.name[lang]}
              </h2>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                {activeRoomMeta.slug}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {activeRoomMeta.topic[lang]}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void syncDelta(activeRoom, true)}
            disabled={syncing || loading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#252B38] text-xs text-slate-600 dark:text-slate-300 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{lang === 'id' ? 'Segarkan' : 'Sync'}</span>
          </button>
        </div>

        {/* Messages Viewport */}
        <div className="h-[420px] overflow-y-auto px-5 py-4 space-y-3 bg-[#FAFAFA] dark:bg-[#0D1016]">
          {loading ? (
            <div className="h-full flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{lang === 'id' ? 'Memuat percakapan kanal...' : 'Loading channel messages...'}</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center gap-2 text-slate-500 dark:text-slate-400">
              <MessageSquare className="w-6 h-6 opacity-50" />
              <p className="text-xs">
                {lang === 'id'
                  ? 'Belum ada pesan di kanal ini. Mulai obrolan pertama!'
                  : 'No messages in this channel yet. Start the conversation!'}
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = msg.authorActorKey === identity.actorKey;
              return (
                <article
                  key={msg.id}
                  className={`rounded-lg border p-3.5 transition-colors ${
                    isMine
                      ? 'bg-emerald-50/60 dark:bg-emerald-500/10 border-emerald-200/80 dark:border-emerald-500/25'
                      : 'bg-white dark:bg-[#13161C] border-slate-200/80 dark:border-[#232732]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span className="font-semibold text-slate-900 dark:text-white truncate">
                        {msg.authorName}
                      </span>
                      {msg.authorType === 'sso' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                          <BadgeCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {msg.authorHandle ? `@${msg.authorHandle}` : 'SSO'} · Akun VZ
                          </span>
                        </span>
                      ) : (
                        <span className="font-mono text-[11px] text-amber-700 dark:text-amber-400">
                          --guest · {lang === 'id' ? 'Pengguna Tamu' : 'Guest User'}
                        </span>
                      )}
                      {msg.authorHandle && (
                        <button
                          type="button"
                          onClick={() => onNavigate(`/u/${msg.authorHandle}`)}
                          className="font-mono text-[11px] text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 underline underline-offset-2 cursor-pointer"
                        >
                          {lang === 'id' ? 'Paspor' : 'Passport'}
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-[11px] tabular-nums text-slate-400">
                        {formatChatTime(msg.createdAt, lang)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setReplyTo(msg)}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-emerald-700 dark:text-slate-400 dark:hover:text-emerald-400 cursor-pointer"
                        title={lang === 'id' ? 'Balas pesan ini' : 'Reply to message'}
                      >
                        <Reply className="w-3 h-3" />
                        <span>{lang === 'id' ? 'Balas' : 'Reply'}</span>
                      </button>
                    </div>
                  </div>

                  {msg.replyPreview && (
                    <div className="mt-2 px-2.5 py-1.5 rounded bg-slate-100 dark:bg-[#191E28] text-[11px] text-slate-600 dark:text-slate-400 truncate">
                      ↳ {msg.replyPreview}
                    </div>
                  )}

                  <p className="mt-2 text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line break-words">
                    {msg.body}
                  </p>
                </article>
              );
            })
          )}
          <div ref={listEndRef} />
        </div>

        {/* Composer Footer */}
        <form
          onSubmit={handleSend}
          className="p-4 border-t border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] space-y-3"
        >
          {replyTo && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0D1016] border border-slate-200 dark:border-[#232732] text-xs">
              <span className="truncate text-slate-600 dark:text-slate-300">
                {lang === 'id' ? 'Membalas' : 'Replying to'}{' '}
                <strong className="text-slate-900 dark:text-white">{replyTo.authorName}</strong>:{' '}
                {replyTo.body.slice(0, 72)}
              </span>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer shrink-0"
                aria-label="Cancel reply"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={600}
              placeholder={
                lang === 'id'
                  ? `Kirim pesan ke ${activeRoomMeta.slug}...`
                  : `Message ${activeRoomMeta.slug}...`
              }
              className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200 dark:border-[#252B38] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
            />
            <button
              type="submit"
              disabled={sending || (identity.mode === 'guest' && !turnstileToken)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 shrink-0"
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>{lang === 'id' ? 'Kirim' : 'Send'}</span>
            </button>
          </div>

          {identity.mode === 'sso' ? (
            <div className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>
                {lang === 'id'
                  ? `Tersambung sebagai ${identity.displayName} (Akun VZ SSO) · Bebas Captcha.`
                  : `Connected as ${identity.displayName} (VZ SSO) · Captcha-free.`}
              </span>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {lang === 'id' ? 'Mengirim sebagai' : 'Sending as'}{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {identity.guestAlias.trim() || 'Tamu Hijau'}
                  </strong>{' '}
                  <span className="font-mono text-amber-700 dark:text-amber-400">
                    --guest · {lang === 'id' ? 'Pengguna Tamu' : 'Guest'}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={onOpenSsoModal}
                  className="text-emerald-700 dark:text-emerald-400 hover:underline font-medium cursor-pointer"
                >
                  {lang === 'id' ? 'Masuk SSO agar bebas captcha' : 'Sign in with SSO for captcha-free chat'}
                </button>
              </div>
              <TurnstileWidget
                lang={lang}
                action="community_chat"
                resetSignal={turnstileReset}
                onTokenChange={setTurnstileToken}
              />
            </div>
          )}

          {errorMsg && (
            <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{errorMsg}</p>
          )}
        </form>
      </section>
    </div>
  );
}
