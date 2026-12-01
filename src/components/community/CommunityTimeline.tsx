import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  BadgeCheck,
  Heart,
  ImagePlus,
  Loader2,
  MapPin,
  MessageCircle,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { POST_CATEGORIES, type CommunityPostCategory } from '../../data/communityData';
import type { Language } from '../../data/i18n';
import type { GreenIdentity } from '../../hooks/useGreenIdentity';
import {
  createCommunityPost,
  deleteCommunityPost,
  fetchCommunityPosts,
  toggleCommunityPostLike,
  uploadEvidencePhoto,
  type CommunityPostRecord,
} from '../../lib/api';
import {
  COMPRESSION_PRESETS,
  compressImageForUpload,
  formatBytes,
  type CompressionPreset,
} from '../../lib/imageCompression';
import { NestedComments } from '../NestedComments';
import { TurnstileWidget } from '../TurnstileWidget';

interface CommunityTimelineProps {
  lang: Language;
  identity: GreenIdentity;
  myHandle: string;
  getAccessToken: () => Promise<string>;
  onNavigate: (to: string) => void;
  onOpenSsoModal: () => void;
  onMutated: () => void;
}

export function CommunityTimeline({
  lang,
  identity,
  myHandle,
  getAccessToken,
  onNavigate,
  onOpenSsoModal,
  onMutated,
}: CommunityTimelineProps) {
  const [posts, setPosts] = useState<CommunityPostRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterCategory, setFilterCategory] = useState<'all' | CommunityPostCategory>('all');

  // Composer state
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<CommunityPostCategory>('field_moment');
  const [locationLabel, setLocationLabel] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [preset, setPreset] = useState<CompressionPreset>('webp_standard');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadMeta, setUploadMeta] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileNonce, setTurnstileNonce] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchCommunityPosts(identity.actorKey, filterCategory)
      .then((list) => {
        if (active) setPosts(list);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filterCategory, identity.actorKey]);

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setErrorMsg(null);
    setUploadMeta('');
    try {
      const compressed = await compressImageForUpload(file, preset);
      const uploaded = await uploadEvidencePhoto(compressed.file);
      setImageUrl(uploaded.url);
      setUploadMeta(
        `${compressed.actualLabel} · ${formatBytes(compressed.compressedBytes)} (-${compressed.savedPercent}%)`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'id'
            ? 'Gagal mengunggah foto ke R2.'
            : 'Failed to upload photo to R2.'
      );
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (body.trim().length < 6) {
      setErrorMsg(
        lang === 'id'
          ? 'Tulis minimal 6 karakter untuk membagikan momen lapangan.'
          : 'Write at least 6 characters to share a field moment.'
      );
      return;
    }
    if (identity.mode !== 'sso' && !turnstileToken) {
      setErrorMsg(
        lang === 'id'
          ? 'Pengguna tamu wajib menyelesaikan Cloudflare Turnstile sebelum memposting.'
          : 'Guest users must complete Cloudflare Turnstile verification before posting.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const accessToken = identity.mode === 'sso' ? await getAccessToken() : undefined;
      const created = await createCommunityPost(
        {
          actorKey: identity.actorKey,
          authorName: identity.displayName,
          authorHandle: myHandle || identity.ssoUsername,
          category,
          locationLabel: locationLabel.trim(),
          body: body.trim(),
          imageUrl: imageUrl.trim(),
          turnstileToken: identity.mode !== 'sso' ? turnstileToken : undefined,
        },
        accessToken
      );
      setPosts((prev) => [created, ...prev]);
      setBody('');
      setLocationLabel('');
      setImageUrl('');
      setUploadMeta('');
      if (identity.mode !== 'sso') {
        setTurnstileToken('');
        setTurnstileNonce((n) => n + 1);
      }
      onMutated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menerbitkan kiriman.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleLike = async (postId: string) => {
    try {
      const res = await toggleCommunityPostLike(postId, identity.actorKey);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, likedByMe: res.liked, likesCount: res.likesCount } : p
        )
      );
    } catch {
      // Keep calm
    }
  };

  const handleDelete = async (postId: string) => {
    try {
      const accessToken = identity.mode === 'sso' ? await getAccessToken() : undefined;
      await deleteCommunityPost(postId, identity.actorKey, accessToken);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      onMutated();
    } catch {
      // Keep calm
    }
  };

  const getCategoryLabel = (cat: string) =>
    POST_CATEGORIES.find((c) => c.id === cat)?.label[lang] || cat;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Feed Column */}
      <div className="lg:col-span-8 space-y-5">
        {/* Field Moment Composer */}
        <form
          onSubmit={handleSubmit}
          className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-[#1E232D]">
            <p className="font-mono text-[11px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              01 / {lang === 'id' ? 'TULIS JURNAL LAPANGAN & MOMEN ALAM' : 'SHARE FIELD MOMENT'}
            </p>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {identity.mode === 'sso' ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                  <BadgeCheck className="w-3.5 h-3.5" />
                  <span>@{identity.ssoUsername} · SSO</span>
                </span>
              ) : (
                <span className="font-mono">
                  {identity.displayName} · --guest ({lang === 'id' ? 'Pengguna Tamu' : 'Guest'})
                </span>
              )}
            </span>
          </div>

          <textarea
            rows={3}
            maxLength={1500}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={
              lang === 'id'
                ? 'Bagikan catatan penanaman pohon, pengamatan satwa liar, tips kompos, atau dokumentasi aksi hijau hari ini...'
                : 'Share tree planting progress, wildlife sightings, home composting tips, or green actions today...'
            }
            className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as CommunityPostCategory)}
              className="px-3 py-2 text-xs sm:text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
            >
              {POST_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label[lang]}
                </option>
              ))}
            </select>
            <input
              type="text"
              maxLength={100}
              value={locationLabel}
              onChange={(e) => setLocationLabel(e.target.value)}
              placeholder={
                lang === 'id'
                  ? 'Lokasi pengamatan (opsional, misal: Sayung, Demak)'
                  : 'Observation location (optional)'
              }
              className="px-3 py-2 text-xs sm:text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
            />
          </div>

          {/* R2 Image Upload with 4 Compression Presets */}
          <div className="p-3 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200/80 dark:border-[#232732] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#2A303E] bg-white dark:bg-[#141821] text-slate-700 dark:text-slate-200 hover:border-emerald-600/60 cursor-pointer disabled:opacity-50"
                >
                  {uploadingPhoto ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ImagePlus className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {uploadingPhoto
                      ? lang === 'id'
                        ? 'Mengompresi & Unggah R2...'
                        : 'Compressing & Uploading...'
                      : lang === 'id'
                        ? 'Lampirkan Foto Alam (R2)'
                        : 'Attach Nature Photo (R2)'}
                  </span>
                </button>
                <select
                  aria-label="Compression preset"
                  value={preset}
                  onChange={(e) => setPreset(e.target.value as CompressionPreset)}
                  className="px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-[#141821] border border-slate-300 dark:border-[#2A303E] text-slate-700 dark:text-slate-200"
                >
                  {COMPRESSION_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              {uploadMeta && (
                <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                  {uploadMeta}
                </span>
              )}
            </div>

            {imageUrl && (
              <div className="relative inline-block">
                <img
                  src={imageUrl}
                  alt="Preview"
                  className="max-h-44 rounded-lg border border-slate-200 dark:border-[#2A303E] object-cover"
                />
                <button
                  type="button"
                  onClick={() => {
                    setImageUrl('');
                    setUploadMeta('');
                  }}
                  aria-label="Remove photo"
                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Captcha policy split */}
          {identity.mode !== 'sso' ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span>
                  {lang === 'id'
                    ? 'Posting sebagai Pengguna Tamu (--guest) wajib Turnstile.'
                    : 'Guest posting (--guest) requires Cloudflare Turnstile.'}
                </span>
                <button
                  type="button"
                  onClick={onOpenSsoModal}
                  className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  {lang === 'id' ? 'Masuk Auth0 SSO (bebas captcha)' : 'Sign in Auth0 SSO (no captcha)'}
                </button>
              </div>
              <TurnstileWidget
                lang={lang}
                action="community_post"
                resetSignal={turnstileNonce}
                onTokenChange={setTurnstileToken}
              />
            </div>
          ) : (
            <p className="inline-flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>
                {lang === 'id'
                  ? 'Terhubung Auth0 SSO · Posting bebas captcha (+10 Eco-Points).'
                  : 'Auth0 SSO verified · Captcha-free posting (+10 Eco-Points).'}
              </span>
            </p>
          )}

          {errorMsg && <p className="text-xs text-rose-600 dark:text-rose-400">{errorMsg}</p>}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting || body.trim().length < 6}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 dark:text-slate-950 rounded-lg transition-colors cursor-pointer disabled:opacity-55"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>{lang === 'id' ? 'Terbitkan Momen' : 'Publish Moment'}</span>
            </button>
          </div>
        </form>

        {/* Category Filter Bar */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setFilterCategory('all')}
            className={`px-3 py-1.5 rounded-lg border font-medium cursor-pointer transition-colors ${
              filterCategory === 'all'
                ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-600 dark:border-emerald-500 text-emerald-800 dark:text-emerald-300'
                : 'bg-white dark:bg-[#13161C] border-slate-200 dark:border-[#232732] text-slate-600 dark:text-slate-300'
            }`}
          >
            {lang === 'id' ? 'Semua Jurnal' : 'All Entries'}
          </button>
          {POST_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setFilterCategory(c.id)}
              className={`px-3 py-1.5 rounded-lg border font-medium cursor-pointer transition-colors ${
                filterCategory === c.id
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-600 dark:border-emerald-500 text-emerald-800 dark:text-emerald-300'
                  : 'bg-white dark:bg-[#13161C] border-slate-200 dark:border-[#232732] text-slate-600 dark:text-slate-300'
              }`}
            >
              {c.label[lang]}
            </button>
          ))}
        </div>

        {/* Feed Stream */}
        {loading ? (
          <div className="space-y-4">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-40 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] animate-pulse"
              />
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            {lang === 'id'
              ? 'Belum ada catatan lapangan pada kategori ini. Jadilah yang pertama membagikan momen alam!'
              : 'No field moments in this category yet. Share the first observation!'}
          </div>
        ) : (
          <div className="space-y-4">
            {posts.map((post) => {
              const isOwn = post.authorActorKey === identity.actorKey;
              const commentsOpen = openCommentsId === post.id;
              return (
                <article
                  key={post.id}
                  className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-5 space-y-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm">
                        {post.authorHandle ? (
                          <button
                            type="button"
                            onClick={() => onNavigate(`/u/${post.authorHandle}`)}
                            className="font-semibold text-slate-900 dark:text-white hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline cursor-pointer"
                          >
                            {post.authorName}
                          </button>
                        ) : (
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {post.authorName}
                          </span>
                        )}

                        {post.authorType === 'sso' ? (
                          <span className="inline-flex items-center gap-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            <BadgeCheck className="w-3.5 h-3.5" />
                            <span>@{post.authorHandle || 'sso'}</span>
                          </span>
                        ) : (
                          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            --guest · {lang === 'id' ? 'Pengguna Tamu' : 'Guest User'}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        <span>{getCategoryLabel(post.category)}</span>
                        {post.locationLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-0.5 font-sans">
                              <MapPin className="w-3 h-3" />
                              {post.locationLabel}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{post.createdAt.slice(0, 10)}</span>
                      </div>
                    </div>

                    {isOwn && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(post.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                        title={lang === 'id' ? 'Hapus kiriman' : 'Delete post'}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line max-w-2xl">
                    {post.body}
                  </p>

                  {post.imageUrl && (
                    <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-[#232732] bg-slate-100 dark:bg-[#0D1016]">
                      <img
                        src={post.imageUrl}
                        alt={post.locationLabel || post.authorName}
                        loading="lazy"
                        className="w-full max-h-[420px] object-cover"
                      />
                    </div>
                  )}

                  <div className="pt-3 border-t border-slate-100 dark:border-[#1E232D] flex items-center gap-5 text-xs text-slate-600 dark:text-slate-400">
                    <button
                      type="button"
                      onClick={() => void handleToggleLike(post.id)}
                      className={`inline-flex items-center gap-1.5 font-medium transition-colors cursor-pointer ${
                        post.likedByMe
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${post.likedByMe ? 'fill-current' : ''}`} />
                      <span className="font-mono tabular-nums">{post.likesCount}</span>
                      <span>{lang === 'id' ? 'Dukungan' : 'Support'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setOpenCommentsId(commentsOpen ? null : post.id)}
                      className="inline-flex items-center gap-1.5 font-medium hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span className="font-mono tabular-nums">{post.commentsCount}</span>
                      <span>{lang === 'id' ? 'Komentar Berjenjang' : 'Threaded Replies'}</span>
                    </button>
                  </div>

                  {commentsOpen && (
                    <div className="pt-2">
                      <NestedComments
                        targetType="timeline"
                        targetId={post.id}
                        lang={lang}
                        identity={identity}
                        getAccessToken={getAccessToken}
                        onOpenSsoModal={onOpenSsoModal}
                      />
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Right Editorial Margin Sidebar */}
      <aside className="lg:col-span-4 space-y-4">
        <div className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-5 space-y-3">
          <p className="font-mono text-[11px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            {lang === 'id' ? 'ETIKA JURNAL LAPANGAN' : 'FIELD JOURNAL ETHICS'}
          </p>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            {lang === 'id' ? 'Berbagi Aman untuk Satwa & Alam' : 'Wildlife-Safe Sharing Rules'}
          </h3>
          <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed list-disc pl-4">
            <li>
              {lang === 'id'
                ? 'Jangan sebutkan koordinat persis sarang satwa langka agar terhindar dari pemburu liar.'
                : 'Avoid sharing exact nest coordinates of endangered species to deter poachers.'}
            </li>
            <li>
              {lang === 'id'
                ? 'Foto yang diunggah otomatis dikompresi (WebP HQ / Standar / AVIF / JPEG XL) sebelum disimpan ke Cloudflare R2.'
                : 'Uploaded photos are compressed client-side before storing in Cloudflare R2.'}
            </li>
            <li>
              {lang === 'id'
                ? 'Tamu (--guest) tetap dapat berkontribusi dengan verifikasi Turnstile; akun Auth0 SSO bebas captcha.'
                : 'Guests (--guest) can participate via Turnstile; Auth0 SSO members post captcha-free.'}
            </li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
