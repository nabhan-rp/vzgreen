import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Copy,
  ImagePlus,
  Loader2,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { UI_COPY, type Language } from '../data/i18n';
import type { GreenIdentity } from '../hooks/useGreenIdentity';
import {
  fetchPublicReports,
  lookupReportStatus,
  submitEcologyReport,
  uploadEvidencePhoto,
  type EvidenceUploadResult,
  type ReportReceipt,
} from '../lib/api';
import {
  COMPRESSION_PRESETS,
  compressImageForUpload,
  formatBytes,
  type CompressionPreset,
} from '../lib/imageCompression';
import { TurnstileWidget } from './TurnstileWidget';

interface ReportViewProps {
  lang: Language;
  identity: GreenIdentity;
  onOpenSsoModal: () => void;
}

const LOCAL_REPORTS_KEY = 'vz_green_report_history_v1';

interface UploadedPhotoItem extends EvidenceUploadResult {
  localPreviewUrl: string;
  fileName: string;
  compressionLabel: string;
  originalBytes: number;
  savedPercent: number;
}

function readRecentTickets(): ReportReceipt[] {
  try {
    const raw = localStorage.getItem(LOCAL_REPORTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ReportReceipt[];
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch {
    return [];
  }
}

function saveRecentTicket(ticket: ReportReceipt): ReportReceipt[] {
  const updated = [ticket, ...readRecentTickets().filter((t) => t.referenceCode !== ticket.referenceCode)].slice(0, 8);
  try {
    localStorage.setItem(LOCAL_REPORTS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage error
  }
  return updated;
}

export function ReportView({ lang, identity, onOpenSsoModal }: ReportViewProps) {
  const t = UI_COPY[lang].report;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [category, setCategory] = useState('animal_cruelty');
  const [urgency, setUrgency] = useState('high');
  const [locationText, setLocationText] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [description, setDescription] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [reporterContact, setReporterContact] = useState(() =>
    identity.mode === 'sso' ? identity.email : ''
  );
  const [compressionPreset, setCompressionPreset] = useState<CompressionPreset>('webp_standard');
  const [compressionNotice, setCompressionNotice] = useState<string | null>(null);
  const [photos, setPhotos] = useState<UploadedPhotoItem[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ReportReceipt | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  // Status Tracker state
  const [lookupInput, setLookupInput] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<ReportReceipt | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [recentTickets, setRecentTickets] = useState<ReportReceipt[]>(() => readRecentTickets());
  const [publicDigest, setPublicDigest] = useState<ReportReceipt[]>([]);
  const [loadingDigest, setLoadingDigest] = useState(true);

  useEffect(() => {
    let active = true;
    fetchPublicReports()
      .then((rows) => {
        if (active) setPublicDigest(rows);
      })
      .catch(() => {
        if (active) setPublicDigest([]);
      })
      .finally(() => {
        if (active) setLoadingDigest(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isAnonymous && identity.mode === 'sso' && identity.email && !reporterContact) {
      setReporterContact(identity.email);
    }
  }, [identity.email, identity.mode, isAnonymous, reporterContact]);

  useEffect(() => {
    return () => {
      photos.forEach((p) => URL.revokeObjectURL(p.localPreviewUrl));
    };
  }, [photos]);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setPhotoError(null);
    setCompressionNotice(null);

    if (photos.length >= 3) {
      setPhotoError(
        lang === 'id'
          ? 'Maksimal 3 foto bukti per laporan.'
          : 'Maximum 3 evidence photos per report.'
      );
      return;
    }

    const lower = file.name.toLowerCase();
    const allowed =
      ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/jxl'].includes(file.type) ||
      lower.endsWith('.avif') ||
      lower.endsWith('.jxl');
    if (!allowed) {
      setPhotoError(
        lang === 'id'
          ? 'Hanya format foto JPG, PNG, WebP, AVIF, atau JPEG XL (JXL) yang diperbolehkan.'
          : 'Only JPG, PNG, WebP, AVIF, or JPEG XL (JXL) images are permitted.'
      );
      return;
    }

    if (file.size > 12 * 1024 * 1024) {
      setPhotoError(
        lang === 'id'
          ? 'Ukuran foto mentah melebihi batas 12 MB sebelum kompresi.'
          : 'Raw image exceeds the 12 MB limit before compression.'
      );
      return;
    }

    setUploadingPhoto(true);
    try {
      const compressed = await compressImageForUpload(file, compressionPreset);
      if (compressed.file.size > 5 * 1024 * 1024) {
        throw new Error(
          lang === 'id'
            ? 'Hasil kompresi masih melebihi batas 5 MB. Gunakan WebP Standar atau AVIF.'
            : 'Compressed image still exceeds 5 MB. Try WebP Standard or AVIF.'
        );
      }

      const uploaded = await uploadEvidencePhoto(compressed.file);
      const localPreviewUrl = URL.createObjectURL(compressed.file);
      setPhotos((prev) => [
        ...prev,
        {
          ...uploaded,
          localPreviewUrl,
          fileName: compressed.file.name,
          compressionLabel: compressed.actualLabel,
          originalBytes: compressed.originalBytes,
          savedPercent: compressed.savedPercent,
        },
      ]);

      if (compressed.fallbackUsed) {
        setCompressionNotice(
          lang === 'id'
            ? `Browser ini belum mendukung encoding kanvas ${compressed.requestedPreset.toUpperCase()} langsung, foto dikonversi otomatis ke ${compressed.actualLabel}. File .avif/.jxl siap-pakai tetap diterima langsung.`
            : `This browser lacks native ${compressed.requestedPreset.toUpperCase()} canvas encoding; converted safely to ${compressed.actualLabel}. Pre-encoded .avif/.jxl files are accepted natively.`
        );
      }
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = (key: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.key === key);
      if (target) URL.revokeObjectURL(target.localPreviewUrl);
      return prev.filter((p) => p.key !== key);
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setReceipt(null);

    if (!turnstileToken) {
      setFormError(
        lang === 'id'
          ? 'Selesaikan verifikasi Cloudflare Turnstile sebelum mengirim laporan.'
          : 'Please complete the Cloudflare Turnstile check before submitting.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const created = await submitEcologyReport({
        category,
        urgency,
        locationText,
        targetUrl,
        description,
        isAnonymous,
        reporterContact: isAnonymous ? '' : reporterContact,
        evidenceKeys: photos.map((p) => p.key),
        turnstileToken,
      });

      setReceipt(created);
      setRecentTickets(saveRecentTicket(created));
      setLocationText('');
      setTargetUrl('');
      setDescription('');
      setReporterContact('');
      setPhotos([]);
      setTurnstileReset((n) => n + 1);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to submit report');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyRef = async (refCode: string) => {
    try {
      await navigator.clipboard.writeText(refCode);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      // Ignore clipboard restrictions
    }
  };

  const handleLookup = async (e: FormEvent, overrideCode?: string) => {
    e.preventDefault();
    const code = (overrideCode ?? lookupInput).trim().toUpperCase();
    if (!code) return;
    setLookupInput(code);
    setLookupLoading(true);
    setLookupError(null);
    setLookupResult(null);

    try {
      const found = await lookupReportStatus(code);
      setLookupResult(found);
    } catch {
      setLookupError(t.trackerNotFound);
    } finally {
      setLookupLoading(false);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-8">
      <div className="max-w-3xl">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
          {t.title}
        </h1>
        <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          {t.subtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Official Incident Report Form + R2 Evidence Upload */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-5"
        >
          <div className="pb-4 border-b border-slate-200 dark:border-[#232732] flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {t.formTitle}
            </h2>
          </div>

          {receipt && (
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{t.successTitle}</span>
              </div>
              <p className="text-xs text-emerald-800/90 dark:text-emerald-200/90">
                {t.successDesc}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums">
                  {receipt.referenceCode}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyRef(receipt.referenceCode)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-[#171B24] border border-emerald-300 dark:border-emerald-500/40 text-slate-900 dark:text-white rounded-lg cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedRef ? t.copiedRef : t.copyRef}</span>
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="rep-category"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                {t.categoryLabel}
              </label>
              <select
                id="rep-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
              >
                {Object.entries(t.categories).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="rep-urgency"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                {t.urgencyLabel}
              </label>
              <select
                id="rep-urgency"
                value={urgency}
                onChange={(e) => setUrgency(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
              >
                {Object.entries(t.urgencies).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="rep-location"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              {t.locationLabel}
            </label>
            <input
              id="rep-location"
              type="text"
              required
              minLength={3}
              maxLength={180}
              value={locationText}
              onChange={(e) => setLocationText(e.target.value)}
              placeholder={t.locationPlaceholder}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div>
            <label
              htmlFor="rep-url"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              {t.targetUrlLabel}
            </label>
            <input
              id="rep-url"
              type="url"
              maxLength={1024}
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              placeholder={t.targetUrlPlaceholder}
              className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div>
            <label
              htmlFor="rep-desc"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              {t.descLabel}
            </label>
            <textarea
              id="rep-desc"
              rows={4}
              required
              minLength={20}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t.descPlaceholder}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
            />
          </div>

          {/* R2 Photo Evidence Uploader + 4-Type Compression */}
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-[#1E232D]">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {t.evidenceLabel}
            </label>

            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>
                  {lang === 'id'
                    ? 'Pilih Mode Kompresi Sebelum Unggah ke R2:'
                    : 'Choose Auto-Compression Preset Before R2 Upload:'}
                </span>
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {COMPRESSION_PRESETS.map((preset) => {
                  const active = compressionPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setCompressionPreset(preset.id)}
                      className={`text-left p-2 rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500 text-slate-900 dark:text-white'
                          : 'bg-[#FAFAFA] dark:bg-[#0D1016] border-slate-200 dark:border-[#242A37] text-slate-600 dark:text-slate-400 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-xs font-semibold">{preset.label}</div>
                      <div className="text-[10px] opacity-80 leading-tight mt-0.5">
                        {lang === 'id' ? preset.shortDescId : preset.shortDescEn}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif,image/jxl,.avif,.jxl"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingPhoto || photos.length >= 3}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-300 dark:border-[#2A303E] hover:border-emerald-600 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {uploadingPhoto ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ImagePlus className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                )}
                <span>{uploadingPhoto ? t.uploadingPhoto : t.evidenceUploadCta}</span>
              </button>
              <span className="font-mono text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                {photos.length} / 3
              </span>
            </div>

            {compressionNotice && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {compressionNotice}
              </p>
            )}

            {photoError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{photoError}</p>
            )}

            {photos.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                {photos.map((photo) => (
                  <div
                    key={photo.key}
                    className="relative rounded-lg overflow-hidden border border-slate-200 dark:border-[#252B38] bg-slate-100 dark:bg-[#171B24]"
                  >
                    <img
                      src={photo.localPreviewUrl}
                      alt={photo.fileName}
                      className="w-full h-24 object-cover"
                    />
                    <div className="px-2 py-1.5 bg-white dark:bg-[#101319] border-t border-slate-200/80 dark:border-[#232732] text-[10px] font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                      <div className="font-semibold text-emerald-700 dark:text-emerald-400 truncate">
                        {photo.compressionLabel}
                      </div>
                      <div className="truncate">
                        {formatBytes(photo.originalBytes)} → {formatBytes(photo.size)}
                        {photo.savedPercent > 0 ? ` (-${photo.savedPercent}%)` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemovePhoto(photo.key)}
                      aria-label={t.removePhoto}
                      className="absolute top-1.5 right-1.5 p-1 rounded-md bg-black/70 text-white hover:bg-rose-600 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Anonymity & Contact */}
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-[#1E232D]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>
                {identity.mode === 'sso'
                  ? lang === 'id'
                    ? `Masuk via SSO: @${identity.ssoUsername} (tetap bisa melapor anonim)`
                    : `Signed in via SSO: @${identity.ssoUsername} (anonymous option available)`
                  : identity.guestAlias
                    ? lang === 'id'
                      ? `Mode Tamu Lokal: ${identity.guestAlias} · Unggah bukti & lapor tanpa SSO`
                      : `Local Guest Mode: ${identity.guestAlias} · Evidence upload & reporting open without SSO`
                    : lang === 'id'
                      ? 'Mode Tamu Aktif · Pelaporan anonim & unggah foto R2 terbuka tanpa SSO'
                      : 'Guest Mode Active · Anonymous reporting & R2 photo uploads open without SSO'}
              </span>
              <button
                type="button"
                onClick={onOpenSsoModal}
                className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                {identity.mode === 'sso'
                  ? lang === 'id'
                    ? 'Info Akun'
                    : 'Account'
                  : lang === 'id'
                    ? 'Atur Alias / SSO'
                    : 'Set Alias / SSO'}
              </button>
            </div>

            <label className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
                className="w-4 h-4 rounded accent-emerald-600"
              />
              <span>{t.anonymousLabel}</span>
            </label>

            {!isAnonymous && (
              <div>
                <label
                  htmlFor="rep-contact"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  {t.contactLabel}
                </label>
                <input
                  id="rep-contact"
                  type="email"
                  maxLength={120}
                  value={reporterContact}
                  onChange={(e) => setReporterContact(e.target.value)}
                  placeholder={t.contactPlaceholder}
                  className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                />
              </div>
            )}
          </div>

          <TurnstileWidget
            lang={lang}
            action="ecology_report"
            resetSignal={turnstileReset}
            onTokenChange={setTurnstileToken}
          />

          {formError && (
            <div className="flex items-center gap-2 text-xs sm:text-sm text-rose-600 dark:text-rose-400">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || uploadingPhoto}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 dark:text-slate-950 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>{submitting ? t.submittingReport : t.submitReport}</span>
          </button>
        </form>

        {/* Right: Ticket Tracker & Ecosystem Escalation */}
        <div className="lg:col-span-5 space-y-5">
          <div className="p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4">
            <div>
              <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
                {t.trackerTitle}
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                {t.trackerSubtitle}
              </p>
            </div>

            <form onSubmit={(e) => handleLookup(e)} className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  placeholder={t.trackerPlaceholder}
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm font-mono uppercase rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                />
              </div>
              <button
                type="submit"
                disabled={lookupLoading}
                className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {lookupLoading ? '...' : t.trackerButton}
              </button>
            </form>

            {lookupError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{lookupError}</p>
            )}

            {lookupResult && (
              <div className="p-4 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200 dark:border-[#232732] space-y-2 text-xs sm:text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {lookupResult.referenceCode}
                  </span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {t.statusLabels[lookupResult.status]}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {lookupResult.locationText}
                </p>
                {lookupResult.publicNote && (
                  <div className="pt-2 border-t border-slate-200/80 dark:border-[#232732] space-y-0.5">
                    <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      {t.moderatorNoteLabel}
                    </p>
                    <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                      {lookupResult.publicNote}
                    </p>
                  </div>
                )}
                <p className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                  {lookupResult.evidenceCount} {lang === 'id' ? 'bukti foto R2' : 'R2 photos'} ·{' '}
                  {lookupResult.createdAt.slice(0, 10)}
                </p>
              </div>
            )}

            {recentTickets.length > 0 && (
              <div className="pt-3 border-t border-slate-100 dark:border-[#1E232D] space-y-2">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t.recentLocalTitle}
                </p>
                <div className="space-y-1.5">
                  {recentTickets.map((item) => (
                    <button
                      key={item.referenceCode}
                      type="button"
                      onClick={(e) => handleLookup(e, item.referenceCode)}
                      className="w-full text-left px-3 py-2 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200/80 dark:border-[#232732] hover:border-emerald-600/60 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {item.referenceCode}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
                        {item.locationText}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Ecosystem Abuse / DMCA Cross-Link */}
          <div className="p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-3">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {t.escalationTitle}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {t.escalationDesc}
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-medium">
              <a
                href="https://vz.gay/legal/abuse"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                <span>vz.gay/legal/abuse</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
              <a
                href="https://support.vz.gay"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 hover:underline"
              >
                <span>support.vz.gay</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      </div>
      {/* Public Verified Reports Digest (Anonymous, Zero PII) */}
      <section className="pt-6 border-t border-slate-200 dark:border-[#232732] space-y-4">
        <div className="max-w-3xl space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <ShieldCheck className="w-4 h-4" />
            <span>
              {lang === 'id'
                ? 'Transparansi Publik · Tanpa Data Pribadi'
                : 'Public Transparency · Zero Personal Data'}
            </span>
          </div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
            {t.publicDigestTitle}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {t.publicDigestSubtitle}
          </p>
        </div>

        {loadingDigest ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="h-28 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] animate-pulse"
              />
            ))}
          </div>
        ) : publicDigest.length === 0 ? (
          <div className="p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {t.publicDigestEmpty}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {publicDigest.map((item) => (
              <article
                key={item.referenceCode}
                className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                    {item.referenceCode}
                  </span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {t.statusLabels[item.status]}
                  </span>
                </div>
                <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                  {t.categories[item.category as keyof typeof t.categories] || item.category}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">{item.locationText}</p>
                {item.publicNote && (
                  <p className="text-xs text-slate-700 dark:text-slate-200 pt-2 border-t border-slate-100 dark:border-[#1E232D] leading-relaxed">
                    {item.publicNote}
                  </p>
                )}
                <p className="font-mono text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                  {item.evidenceCount} {lang === 'id' ? 'bukti foto R2' : 'R2 photos'} ·{' '}
                  {(item.updatedAt || item.createdAt).slice(0, 10)}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
