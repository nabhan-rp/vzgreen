import { useEffect, useMemo, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  BadgeCheck,
  CornerDownRight,
  Loader2,
  MessageCircle,
  Send,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import type { Language } from '../data/i18n';
import type { GreenIdentity } from '../hooks/useGreenIdentity';
import {
  createComment,
  deleteComment,
  fetchComments,
  toggleCommentLike,
  type ConservationComment,
} from '../lib/api';
import { TurnstileWidget } from './TurnstileWidget';

interface NestedCommentsProps {
  targetType: 'species' | 'article' | 'timeline';
  targetId: string;
  lang: Language;
  identity: GreenIdentity;
  getAccessToken?: () => Promise<string>;
  onOpenSsoModal: () => void;
}

interface CommentNode extends ConservationComment {
  replies: CommentNode[];
}

type SortMode = 'newest' | 'popular';

function getInitials(name: string): string {
  const clean = name.replace(/^@/, '').trim();
  if (!clean) return 'VZ';
  const parts = clean.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function formatRelativeTime(iso: string, lang: Language): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso.slice(0, 10);
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return lang === 'id' ? 'Baru saja' : 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return lang === 'id' ? `${diffMin} mnt` : `${diffMin}m`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return lang === 'id' ? `${diffHour} jam` : `${diffHour}h`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return lang === 'id' ? `${diffDay} hr` : `${diffDay}d`;
  return new Date(ts).toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function AvatarCircle({
  name,
  avatarUrl,
  isSso,
  compact = false,
}: {
  name: string;
  avatarUrl?: string;
  isSso: boolean;
  compact?: boolean;
}) {
  const sizeClass = compact ? 'w-7 h-7 text-[11px]' : 'w-8 h-8 text-xs';
  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        referrerPolicy="no-referrer"
        className={`${sizeClass} rounded-full object-cover shrink-0 border border-slate-200 dark:border-[#2A303E]`}
      />
    );
  }
  return (
    <div
      className={`${sizeClass} rounded-full shrink-0 flex items-center justify-center font-semibold select-none ${
        isSso
          ? 'bg-emerald-600/15 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
          : 'bg-slate-200 text-slate-700 dark:bg-[#222836] dark:text-slate-300'
      }`}
    >
      {getInitials(name)}
    </div>
  );
}

export function NestedComments({
  targetType,
  targetId,
  lang,
  identity,
  getAccessToken,
  onOpenSsoModal,
}: NestedCommentsProps) {
  const [comments, setComments] = useState<ConservationComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortMode, setSortMode] = useState<SortMode>('popular');
  const [newBody, setNewBody] = useState('');
  const [postingRoot, setPostingRoot] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [replyingTo, setReplyingTo] = useState<{ id: string; authorName: string } | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [postingReply, setPostingReply] = useState(false);

  const [expandedThreads, setExpandedThreads] = useState<Record<string, boolean>>({});
  const [likingId, setLikingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileNonce, setTurnstileNonce] = useState(0);

  const requiresGuestTurnstile = targetType === 'timeline' && identity.mode !== 'sso';

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg(null);
    setReplyingTo(null);
    setReplyBody('');
    fetchComments(targetType, targetId, identity.actorKey)
      .then((list) => {
        if (!active) return;
        setComments(list);
      })
      .catch(() => {
        if (active) setComments([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [targetType, targetId, identity.actorKey]);

  // Build hierarchical tree (depth 0 -> 1 -> 2 -> 3)
  const commentTree = useMemo(() => {
    const map = new Map<string, CommentNode>();
    for (const c of comments) {
      map.set(c.id, { ...c, replies: [] });
    }
    const roots: CommentNode[] = [];
    for (const node of map.values()) {
      if (node.parentId && map.has(node.parentId)) {
        map.get(node.parentId)!.replies.push(node);
      } else {
        roots.push(node);
      }
    }

    const sortRepliesAsc = (nodes: CommentNode[]) => {
      nodes.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
      for (const n of nodes) sortRepliesAsc(n.replies);
    };
    for (const r of roots) sortRepliesAsc(r.replies);

    if (sortMode === 'popular') {
      roots.sort((a, b) => {
        const scoreA = a.likesCount * 2 + a.replies.length;
        const scoreB = b.likesCount * 2 + b.replies.length;
        if (scoreB !== scoreA) return scoreB - scoreA;
        return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      });
    } else {
      roots.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    }

    return roots;
  }, [comments, sortMode]);

  const countTotalDescendants = (node: CommentNode): number =>
    node.replies.reduce((sum, child) => sum + 1 + countTotalDescendants(child), 0);

  const handleCreateRoot = async (e?: FormEvent) => {
    e?.preventDefault();
    const trimmed = newBody.trim();
    if (trimmed.length < 2 || postingRoot) return;
    if (requiresGuestTurnstile && !turnstileToken) {
      setErrorMsg(
        lang === 'id'
          ? 'Selesaikan verifikasi keamanan terlebih dahulu atau masuk dengan Akun VZ.'
          : 'Complete the security check first or sign in with your VZ Account.'
      );
      return;
    }
    setPostingRoot(true);
    setErrorMsg(null);
    try {
      const accessToken =
        identity.mode === 'sso' && getAccessToken ? await getAccessToken() : undefined;
      const created = await createComment(
        {
          targetType,
          targetId,
          parentId: null,
          actorKey: identity.actorKey,
          actorType: identity.mode,
          authorName: identity.mode === 'sso' ? `@${identity.ssoUsername}` : identity.displayName,
          authorAvatar: identity.avatarUrl || '',
          body: trimmed,
          turnstileToken: requiresGuestTurnstile ? turnstileToken : undefined,
        },
        accessToken
      );
      setComments((prev) => [...prev, created]);
      setNewBody('');
      if (requiresGuestTurnstile) {
        setTurnstileToken('');
        setTurnstileNonce((n) => n + 1);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'id'
            ? 'Gagal mengirim komentar.'
            : 'Failed to post comment.'
      );
    } finally {
      setPostingRoot(false);
    }
  };

  const handleCreateReply = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!replyingTo) return;
    const trimmed = replyBody.trim();
    if (trimmed.length < 2 || postingReply) return;
    if (requiresGuestTurnstile && !turnstileToken) {
      setErrorMsg(
        lang === 'id'
          ? 'Selesaikan verifikasi keamanan pada panel komentar di atas, atau masuk dengan Akun VZ.'
          : 'Complete the security check above, or sign in with your VZ Account.'
      );
      return;
    }
    setPostingReply(true);
    setErrorMsg(null);
    try {
      const accessToken =
        identity.mode === 'sso' && getAccessToken ? await getAccessToken() : undefined;
      const created = await createComment(
        {
          targetType,
          targetId,
          parentId: replyingTo.id,
          actorKey: identity.actorKey,
          actorType: identity.mode,
          authorName: identity.mode === 'sso' ? `@${identity.ssoUsername}` : identity.displayName,
          authorAvatar: identity.avatarUrl || '',
          body: trimmed,
          turnstileToken: requiresGuestTurnstile ? turnstileToken : undefined,
        },
        accessToken
      );
      setComments((prev) => [...prev, created]);
      setExpandedThreads((prev) => ({ ...prev, [replyingTo.id]: true }));
      setReplyingTo(null);
      setReplyBody('');
      if (requiresGuestTurnstile) {
        setTurnstileToken('');
        setTurnstileNonce((n) => n + 1);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'id'
            ? 'Gagal mengirim balasan.'
            : 'Failed to post reply.'
      );
    } finally {
      setPostingReply(false);
    }
  };

  const handleToggleLike = async (commentId: string) => {
    if (likingId) return;
    setLikingId(commentId);
    try {
      const res = await toggleCommentLike(commentId, identity.actorKey);
      setComments((prev) =>
        prev.map((c) =>
          c.id === commentId ? { ...c, likedByMe: res.liked, likesCount: res.likesCount } : c
        )
      );
    } catch {
      // Keep UI calm
    } finally {
      setLikingId(null);
    }
  };

  const handleDelete = async (commentId: string) => {
    if (deletingId) return;
    setDeletingId(commentId);
    try {
      const accessToken =
        identity.mode === 'sso' && getAccessToken ? await getAccessToken() : undefined;
      await deleteComment(commentId, identity.actorKey, accessToken);
      // Remove node and any orphaned descendants locally
      setComments((prev) => {
        const toRemove = new Set<string>([commentId]);
        let changed = true;
        while (changed) {
          changed = false;
          for (const item of prev) {
            if (item.parentId && toRemove.has(item.parentId) && !toRemove.has(item.id)) {
              toRemove.add(item.id);
              changed = true;
            }
          }
        }
        return prev.filter((item) => !toRemove.has(item.id));
      });
    } catch {
      // Ignore error
    } finally {
      setDeletingId(null);
    }
  };

  const handleKeySubmit = (
    e: KeyboardEvent<HTMLTextAreaElement>,
    submitFn: () => Promise<void>
  ) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitFn();
    }
  };

  const renderNode = (node: CommentNode, level: number, isLastSibling: boolean) => {
    const isOwn = node.authorActorKey === identity.actorKey;
    const isReplyingHere = replyingTo?.id === node.id;
    const hasReplies = node.replies.length > 0;
    const descendantCount = countTotalDescendants(node);
    const shouldCollapseByDefault = level === 0 && descendantCount > 2;
    const isExpanded = expandedThreads[node.id] ?? !shouldCollapseByDefault;
    const canNestFurther = level < 3;

    return (
      <div key={node.id} className="relative">
        {/* Curved connector from parent vertical rail into child reply (Facebook 2025/2026 style) */}
        {level > 0 && (
          <>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -left-[22px] top-0 w-[18px] h-[18px] border-l-2 border-b-2 border-slate-200 dark:border-[#2A303E] rounded-bl-xl"
            />
            {!isLastSibling && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -left-[22px] top-[16px] bottom-0 border-l-2 border-slate-200 dark:border-[#2A303E]"
              />
            )}
          </>
        )}

        <div className="flex items-start gap-2.5">
          {/* Avatar column with downward vertical connector rail if replies or inline reply box are visible */}
          <div className="relative flex flex-col items-center shrink-0">
            <AvatarCircle
              name={node.authorName}
              avatarUrl={node.authorAvatar}
              isSso={node.authorType === 'sso'}
              compact={level > 0}
            />
            {((hasReplies && isExpanded) || isReplyingHere) && (
              <span
                aria-hidden="true"
                className="w-0.5 flex-1 min-h-3 mt-1 bg-slate-200 dark:bg-[#2A303E]"
              />
            )}
          </div>

          <div className="flex-1 min-w-0">
            {/* Soft rounded comment bubble */}
            <div className="inline-block max-w-full rounded-2xl bg-slate-100/95 dark:bg-[#191E28] px-3.5 py-2.5 border border-slate-200/70 dark:border-[#242B3A]">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {node.authorName}
                </span>
                {node.authorType === 'sso' ? (
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    <BadgeCheck className="w-3.5 h-3.5" />
                    <span>{lang === 'id' ? 'Terverifikasi' : 'Verified'}</span>
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400 dark:text-slate-500">
                    {lang === 'id' ? 'Tamu' : 'Guest'}
                  </span>
                )}
              </div>
              <p className="mt-1 text-[13px] sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line break-words">
                {node.body}
              </p>
            </div>

            {/* Inline Facebook-style action bar */}
            <div className="mt-1 px-1.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono text-[11px] tabular-nums">
                {formatRelativeTime(node.createdAt, lang)}
              </span>
              <button
                type="button"
                onClick={() => handleToggleLike(node.id)}
                disabled={likingId === node.id}
                className={`inline-flex items-center gap-1 font-semibold transition-colors cursor-pointer ${
                  node.likedByMe
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <ThumbsUp className="w-3 h-3" />
                <span>{lang === 'id' ? 'Suka' : 'Like'}</span>
                {node.likesCount > 0 && (
                  <span className="font-mono tabular-nums">({node.likesCount})</span>
                )}
              </button>

              {canNestFurther && (
                <button
                  type="button"
                  onClick={() => {
                    if (isReplyingHere) {
                      setReplyingTo(null);
                      setReplyBody('');
                    } else {
                      setReplyingTo({ id: node.id, authorName: node.authorName });
                      setReplyBody('');
                      setExpandedThreads((prev) => ({ ...prev, [node.id]: true }));
                    }
                  }}
                  className="font-semibold hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  {lang === 'id' ? 'Balas' : 'Reply'}
                </button>
              )}

              {isOwn && (
                <button
                  type="button"
                  onClick={() => handleDelete(node.id)}
                  disabled={deletingId === node.id}
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>{lang === 'id' ? 'Hapus' : 'Delete'}</span>
                </button>
              )}
            </div>

            {/* Collapsed replies trigger */}
            {hasReplies && !isExpanded && (
              <button
                type="button"
                onClick={() => setExpandedThreads((prev) => ({ ...prev, [node.id]: true }))}
                className="mt-2 ml-1 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                <CornerDownRight className="w-3.5 h-3.5" />
                <span>
                  {lang === 'id'
                    ? `Lihat ${descendantCount} balasan`
                    : `View ${descendantCount} ${descendantCount === 1 ? 'reply' : 'replies'}`}
                </span>
              </button>
            )}

            {/* Expanded child replies container */}
            {hasReplies && isExpanded && (
              <div className="mt-2.5 pl-4 space-y-2.5">
                {node.replies.map((child, idx) =>
                  renderNode(child, level + 1, idx === node.replies.length - 1 && !isReplyingHere)
                )}
                {shouldCollapseByDefault && (
                  <button
                    type="button"
                    onClick={() => setExpandedThreads((prev) => ({ ...prev, [node.id]: false }))}
                    className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:underline cursor-pointer"
                  >
                    {lang === 'id' ? 'Sembunyikan balasan' : 'Hide replies'}
                  </button>
                )}
              </div>
            )}

            {/* Inline Reply Composer */}
            {isReplyingHere && (
              <form
                onSubmit={handleCreateReply}
                className="relative mt-2.5 pl-4 flex items-start gap-2"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-[6px] top-0 w-[18px] h-[18px] border-l-2 border-b-2 border-slate-200 dark:border-[#2A303E] rounded-bl-xl"
                />
                <AvatarCircle
                  name={identity.mode === 'sso' ? `@${identity.ssoUsername}` : identity.displayName}
                  avatarUrl={identity.avatarUrl}
                  isSso={identity.mode === 'sso'}
                  compact
                />
                <div className="flex-1 min-w-0 rounded-2xl bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-300 dark:border-[#2A303E] focus-within:border-emerald-600 p-2">
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    onKeyDown={(e) => handleKeySubmit(e, handleCreateReply)}
                    placeholder={
                      lang === 'id'
                        ? `Balas ${node.authorName}...`
                        : `Reply to ${node.authorName}...`
                    }
                    className="w-full bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 resize-none focus:outline-none px-1.5"
                    autoFocus
                  />
                  <div className="mt-1.5 flex items-center justify-between gap-2 px-1">
                    <span className="text-[11px] text-slate-400 dark:text-slate-500">
                      {lang === 'id' ? 'Enter untuk kirim' : 'Press Enter to post'}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setReplyingTo(null);
                          setReplyBody('');
                        }}
                        className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                      >
                        {lang === 'id' ? 'Batal' : 'Cancel'}
                      </button>
                      <button
                        type="submit"
                        disabled={postingReply || replyBody.trim().length < 2}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 text-white disabled:opacity-50 cursor-pointer"
                      >
                        {postingReply ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Send className="w-3 h-3" />
                        )}
                        <span>{lang === 'id' ? 'Balas' : 'Reply'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <section className="pt-5 border-t border-slate-200 dark:border-[#232732] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <MessageCircle className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            {lang === 'id' ? 'Diskusi & Komentar' : 'Discussion & Comments'}
          </h3>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            · {comments.length}
          </span>
        </div>

        <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-[#161B24] border border-slate-200/80 dark:border-[#242A37] text-xs">
          <button
            type="button"
            onClick={() => setSortMode('popular')}
            className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
              sortMode === 'popular'
                ? 'bg-white dark:bg-[#242A37] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {lang === 'id' ? 'Terpopuler' : 'Most relevant'}
          </button>
          <button
            type="button"
            onClick={() => setSortMode('newest')}
            className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
              sortMode === 'newest'
                ? 'bg-white dark:bg-[#242A37] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {lang === 'id' ? 'Terbaru' : 'Newest'}
          </button>
        </div>
      </div>

      {/* Top-level Comment Composer */}
      <form onSubmit={handleCreateRoot} className="flex items-start gap-2.5">
        <AvatarCircle
          name={identity.mode === 'sso' ? `@${identity.ssoUsername}` : identity.displayName}
          avatarUrl={identity.avatarUrl}
          isSso={identity.mode === 'sso'}
        />
        <div className="flex-1 min-w-0 rounded-2xl bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-300 dark:border-[#2A303E] focus-within:border-emerald-600 p-2.5">
          <textarea
            rows={2}
            maxLength={1000}
            value={newBody}
            onChange={(e) => setNewBody(e.target.value)}
            onKeyDown={(e) => handleKeySubmit(e, handleCreateRoot)}
            placeholder={
              lang === 'id'
                ? 'Tulis komentar, pengamatan lapangan, atau pertanyaan konservasi...'
                : 'Write a comment, field observation, or conservation question...'
            }
            className="w-full bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 resize-none focus:outline-none px-1"
          />
          <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-[#1E232E] space-y-2.5">
            {requiresGuestTurnstile && (
              <TurnstileWidget
                lang={lang}
                action="community_comment"
                resetSignal={turnstileNonce}
                onTokenChange={setTurnstileToken}
              />
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <span>
                  {identity.mode === 'sso'
                    ? `@${identity.ssoUsername} · ${lang === 'id' ? 'Akun VZ' : 'VZ Account'}`
                    : `${identity.displayName} · ${lang === 'id' ? 'Tamu' : 'Guest'}`}
                </span>
                {identity.mode !== 'sso' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={onOpenSsoModal}
                      className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      {lang === 'id' ? 'Masuk Akun VZ' : 'Sign in with VZ Account'}
                    </button>
                  </>
                )}
              </div>
              <button
                type="submit"
                disabled={postingRoot || newBody.trim().length < 2}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 text-white disabled:opacity-50 cursor-pointer"
              >
                {postingRoot ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>{lang === 'id' ? 'Kirim' : 'Post'}</span>
              </button>
            </div>
          </div>
        </div>
      </form>

      {errorMsg && <p className="text-xs text-rose-600 dark:text-rose-400">{errorMsg}</p>}

      {/* Thread List */}
      {loading ? (
        <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>{lang === 'id' ? 'Memuat diskusi...' : 'Loading discussion...'}</span>
        </div>
      ) : commentTree.length === 0 ? (
        <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
          {lang === 'id'
            ? 'Belum ada komentar. Mulai diskusi pertama tentang konservasi ini.'
            : 'No comments yet. Start the first conversation on this conservation topic.'}
        </p>
      ) : (
        <div className="space-y-4 pt-1">
          {commentTree.map((root, idx) => renderNode(root, 0, idx === commentTree.length - 1))}
        </div>
      )}
    </section>
  );
}
