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
  Trash2,
} from 'lucide-react';
import { UI_COPY, type Language } from '../data/i18n';
import {
  lookupReportStatus,
  submitEcologyReport,
  uploadEvidencePhoto,
  type EvidenceUploadResult,
  type ReportReceipt,
} from '../lib/api';
import { TurnstileWidget } from './TurnstileWidget';

interface ReportViewProps {
  lang: Language;
}

const LOCAL_REPORTS_KEY = 'vz_green_report_history_v1';

interface UploadedPhotoItem extends EvidenceUploadResult {
  localPreviewUrl: string;
  fileName: string;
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

export function ReportView({ lang }: ReportViewProps) {
  const t = UI_COPY[lang].report;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [category, setCategory] = useState('animal_cruelty');
  const [urgency, setUrgency] = useState('high');
  const [locationText, setLocationText] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [description, setDescription] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [reporterContact, setReporterContact] = useState('');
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

    if (photos.length >= 3) {
      setPhotoError(
        lang === 'id'
          ? 'Maksimal 3 foto bukti per laporan.'
          : 'Maximum 3 evidence photos per report.'
      );
      return;
    }

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setPhotoError(
        lang === 'id'
          ? 'Hanya format foto JPG, PNG, atau WebP yang diperbolehkan.'
          : 'Only JPG, PNG, or WebP images are permitted.'
      );
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setPhotoError(
        lang === 'id'
          ? 'Ukuran foto melebihi batas maksimal 5 MB.'
          : 'Image size exceeds the 5 MB limit.'
      );
      return;
    }

    setUploadingPhoto(true);
    try {
      const uploaded = await uploadEvidencePhoto(file);
      const localPreviewUrl = URL.createObjectURL(file);
      setPhotos((prev) => [...prev, { ...uploaded, localPreviewUrl, fileName: file.name }]);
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

          {/* R2 Photo Evidence Uploader */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-[#1E232D]">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {t.evidenceLabel}
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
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

            {photoError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{photoError}</p>
            )}

            {photos.length > 0 && (
              <div className="grid grid-cols-3 gap-3 pt-2">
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
              <div className="p-4 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200 dark:border-[#232732] space-y-1.5 text-xs sm:text-sm">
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
    </div>
  );
}
