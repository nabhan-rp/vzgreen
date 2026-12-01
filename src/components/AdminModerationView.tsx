import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Eye,
  FileText,
  Image as ImageIcon,
  Loader2,
  Lock,
  MessageSquare,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Terminal,
  Trash2,
  Webhook,
} from 'lucide-react';
import { UI_COPY, type Language } from '../data/i18n';
import type { GreenIdentity } from '../hooks/useGreenIdentity';
import {
  deleteAdminContent,
  deleteAdminReport,
  fetchAdminContent,
  fetchAdminMe,
  fetchAdminReports,
  testAdminWebhook,
  updateAdminReport,
  type AdminContentPayload,
  type AdminMeResponse,
  type AdminReportCounts,
  type AdminReportRecord,
} from '../lib/api';

interface AdminModerationViewProps {
  lang: Language;
  identity: GreenIdentity;
  getAccessToken: () => Promise<string>;
  onOpenSsoModal: () => void;
}

type AdminTab = 'reports' | 'content' | 'settings';
type StatusFilter = 'all' | 'received' | 'reviewing' | 'escalated' | 'resolved';

export function AdminModerationView({
  lang,
  identity,
  getAccessToken,
  onOpenSsoModal,
}: AdminModerationViewProps) {
  const tReport = UI_COPY[lang].report;
  const tAdmin = UI_COPY[lang].admin;

  const [devPreview, setDevPreview] = useState(false);
  const [authState, setAuthState] = useState<AdminMeResponse | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeToken, setActiveToken] = useState('');

  const [activeTab, setActiveTab] = useState<AdminTab>('reports');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [reports, setReports] = useState<AdminReportRecord[]>([]);
  const [counts, setCounts] = useState<AdminReportCounts>({
    all: 0,
    received: 0,
    reviewing: 0,
    escalated: 0,
    resolved: 0,
  });
  const [loadingReports, setLoadingReports] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Report editor fields
  const [editStatus, setEditStatus] = useState<AdminReportRecord['status']>('received');
  const [editPublicNote, setEditPublicNote] = useState('');
  const [editPublicDigest, setEditPublicDigest] = useState(false);
  const [editNotifyWebhook, setEditNotifyWebhook] = useState(false);
  const [savingReport, setSavingReport] = useState(false);
  const [confirmDeleteReportId, setConfirmDeleteReportId] = useState<string | null>(null);

  // Content moderation state
  const [contentData, setContentData] = useState<AdminContentPayload | null>(null);
  const [loadingContent, setLoadingContent] = useState(false);

  // Webhook test state
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [webhookResult, setWebhookResult] = useState<{ ok: boolean; text: string } | null>(null);

  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const selectedReport = reports.find((r) => r.id === selectedId) || null;

  const loadReportsList = useCallback(
    async (token: string, filter: StatusFilter, useDev: boolean) => {
      setLoadingReports(true);
      try {
        const res = await fetchAdminReports(token, filter === 'all' ? '' : filter, useDev);
        setReports(res.reports);
        setCounts(res.counts);
        setSelectedId((prev) => {
          if (prev && res.reports.some((r) => r.id === prev)) return prev;
          return res.reports[0]?.id || null;
        });
      } catch (err) {
        setBanner({
          type: 'err',
          text: err instanceof Error ? err.message : 'Failed to load reports',
        });
      } finally {
        setLoadingReports(false);
      }
    },
    []
  );

  const loadContentList = useCallback(async (token: string, useDev: boolean) => {
    setLoadingContent(true);
    try {
      const res = await fetchAdminContent(token, useDev);
      setContentData(res);
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to load content',
      });
    } finally {
      setLoadingContent(false);
    }
  }, []);

  const verifyAccess = useCallback(
    async (useDev: boolean) => {
      setCheckingAuth(true);
      setBanner(null);
      try {
        const token = identity.mode === 'sso' ? await getAccessToken() : '';
        setActiveToken(token);
        const me = await fetchAdminMe(token, useDev);
        setAuthState(me);
        if (me.ok) {
          await loadReportsList(token, 'all', useDev);
        }
      } finally {
        setCheckingAuth(false);
      }
    },
    [getAccessToken, identity.mode, loadReportsList]
  );

  useEffect(() => {
    if (identity.isAuthLoading) return;
    void verifyAccess(devPreview);
  }, [devPreview, identity.isAuthLoading, identity.mode, verifyAccess]);

  useEffect(() => {
    if (!selectedReport) return;
    setEditStatus(selectedReport.status);
    setEditPublicNote(selectedReport.publicNote || '');
    setEditPublicDigest(selectedReport.isPublicDigest);
    setEditNotifyWebhook(false);
    setConfirmDeleteReportId(null);
  }, [selectedReport]);

  useEffect(() => {
    if (!authState?.ok) return;
    if (activeTab === 'content' && !contentData) {
      void loadContentList(activeToken, devPreview);
    }
  }, [activeTab, activeToken, authState?.ok, contentData, devPreview, loadContentList]);

  const handleFilterChange = (next: StatusFilter) => {
    setStatusFilter(next);
    void loadReportsList(activeToken, next, devPreview);
  };

  const handleSaveReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedReport) return;
    setSavingReport(true);
    setBanner(null);
    try {
      const updated = await updateAdminReport(
        activeToken,
        selectedReport.id,
        {
          status: editStatus,
          publicNote: editPublicNote.trim(),
          isPublicDigest: editPublicDigest,
          notifyWebhook: editNotifyWebhook,
        },
        devPreview
      );
      setReports((prev) =>
        prev.map((r) =>
          r.id === selectedReport.id
            ? {
                ...r,
                status: updated.status,
                publicNote: updated.publicNote,
                isPublicDigest: updated.isPublicDigest,
                updatedAt: updated.updatedAt,
              }
            : r
        )
      );
      await loadReportsList(activeToken, statusFilter, devPreview);
      setBanner({
        type: 'ok',
        text:
          lang === 'id'
            ? `Tiket ${selectedReport.referenceCode} berhasil diperbarui.`
            : `Ticket ${selectedReport.referenceCode} updated successfully.`,
      });
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save changes',
      });
    } finally {
      setSavingReport(false);
    }
  };

  const handleDeleteReport = async (reportId: string) => {
    setBanner(null);
    try {
      await deleteAdminReport(activeToken, reportId, devPreview);
      setConfirmDeleteReportId(null);
      await loadReportsList(activeToken, statusFilter, devPreview);
      setBanner({
        type: 'ok',
        text:
          lang === 'id'
            ? 'Laporan dan lampiran terkait telah dihapus.'
            : 'Report and associated attachments deleted.',
      });
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to delete report',
      });
    }
  };

  const handleDeleteContentItem = async (
    type: 'article' | 'species' | 'comment' | 'community_post' | 'chat_message' | 'map_pin',
    id: string
  ) => {
    setBanner(null);
    try {
      await deleteAdminContent(activeToken, type, id, devPreview);
      await loadContentList(activeToken, devPreview);
      setBanner({
        type: 'ok',
        text: lang === 'id' ? 'Konten berhasil dihapus.' : 'Content item removed.',
      });
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to delete content item',
      });
    }
  };

  const handleTestWebhook = async () => {
    setTestingWebhook(true);
    setWebhookResult(null);
    try {
      const res = await testAdminWebhook(activeToken, devPreview);
      if (res.sent) {
        setWebhookResult({
          ok: true,
          text:
            lang === 'id'
              ? `Uji webhook terkirim (HTTP ${res.status || 200}). Periksa saluran notifikasi Anda.`
              : `Test webhook delivered (HTTP ${res.status || 200}). Check your destination channel.`,
        });
      } else {
        setWebhookResult({
          ok: false,
          text:
            res.error ||
            (lang === 'id'
              ? 'Webhook gagal dikirim atau belum dikonfigurasi.'
              : 'Webhook delivery failed or is not configured.'),
        });
      }
    } finally {
      setTestingWebhook(false);
    }
  };

  const getUrgencyTextClass = (urgency: string) => {
    if (urgency === 'critical') return 'text-rose-700 dark:text-rose-400 font-semibold';
    if (urgency === 'high') return 'text-amber-700 dark:text-amber-400 font-semibold';
    return 'text-slate-600 dark:text-slate-300';
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-[#232732]">
        <div className="max-w-3xl">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <ShieldCheck className="w-4 h-4" />
            <span>
              {lang === 'id'
                ? 'green.vz.gay/admin · Auth0 SSO + Allowlist ADMIN_EMAILS'
                : 'green.vz.gay/admin · Auth0 SSO + ADMIN_EMAILS Allowlist'}
            </span>
          </div>
          <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {tAdmin.title}
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            {tAdmin.subtitle}
          </p>
        </div>

        {authState?.ok && authState.admin && (
          <div className="text-xs text-slate-500 dark:text-slate-400 md:text-right space-y-0.5">
            <p className="font-mono font-semibold text-slate-900 dark:text-white">
              {authState.admin.email}
            </p>
            <p>
              {authState.localPreviewMode
                ? lang === 'id'
                  ? 'Mode Pratinjau Lokal (Dev)'
                  : 'Local Dev Preview Mode'
                : lang === 'id'
                  ? 'Moderator Terverifikasi SSO'
                  : 'Verified SSO Moderator'}
            </p>
          </div>
        )}
      </div>

      {/* Loading Auth Gate */}
      {checkingAuth || identity.isAuthLoading ? (
        <div className="p-10 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] flex items-center justify-center gap-3 text-sm text-slate-600 dark:text-slate-300">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-600 dark:text-emerald-400" />
          <span>
            {lang === 'id'
              ? 'Memverifikasi sesi Auth0 SSO & izin moderator...'
              : 'Verifying Auth0 SSO session & moderator access...'}
          </span>
        </div>
      ) : !authState?.ok ? (
        /* Unauthorized / Not Signed In / Setup Instructions */
        <div className="max-w-2xl rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-3">
            <Lock className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {identity.mode !== 'sso'
                  ? lang === 'id'
                    ? 'Masuk dengan Auth0 SSO (accounts.vz.gay) Diperlukan'
                    : 'Auth0 SSO Sign-In (accounts.vz.gay) Required'
                  : lang === 'id'
                    ? 'Akun Belum Terdaftar di Allowlist Moderator'
                    : 'Account Not Authorized in Moderator Allowlist'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {identity.mode !== 'sso'
                  ? lang === 'id'
                    ? 'Panel moderasi laporan & konten VZ Green hanya dapat diakses oleh email tim yang terdaftar pada secret Cloudflare Worker ADMIN_EMAILS melalui autentikasi SSO accounts.vz.gay.'
                    : 'The VZ Green moderation console is restricted to verified team emails listed in the Cloudflare Worker ADMIN_EMAILS secret via accounts.vz.gay SSO.'
                  : authState?.error ||
                    (lang === 'id'
                      ? 'Email Anda belum tercantum di secret ADMIN_EMAILS.'
                      : 'Your email is not yet listed in ADMIN_EMAILS.')}
              </p>
              {authState?.email && (
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {lang === 'id' ? 'Email terdeteksi' : 'Detected email'}:{' '}
                  <span className="text-slate-900 dark:text-white font-semibold">
                    {authState.email}
                  </span>
                </p>
              )}
            </div>
          </div>

          <div className="p-4 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200 dark:border-[#232732] space-y-2 text-xs">
            <p className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>
                {lang === 'id'
                  ? 'Cara mengaktifkan akses admin di Cloudflare Workers:'
                  : 'How to enable admin access on Cloudflare Workers:'}
              </span>
            </p>
            <pre className="p-3 rounded-md bg-slate-900 text-emerald-300 font-mono text-[11px] overflow-x-auto leading-relaxed">
{`npx wrangler d1 execute vz_green_db --remote --file=./cloudflare/migrate_2026_moderation.sql
npx wrangler d1 execute vz_green_db --remote --file=./cloudflare/migrate_2026_community.sql
npx wrangler secret put ADMIN_EMAILS
# contoh isi: admin@vz.gay,moderator@vz.gay
npx wrangler secret put REPORT_WEBHOOK_URL`}
            </pre>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenSsoModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 dark:text-slate-950 rounded-lg transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>
                {identity.mode === 'sso'
                  ? lang === 'id'
                    ? 'Ganti Akun SSO'
                    : 'Switch SSO Account'
                  : lang === 'id'
                    ? 'Masuk via accounts.vz.gay'
                    : 'Sign In via accounts.vz.gay'}
              </span>
            </button>

            {authState?.localDevAvailable && (
              <button
                type="button"
                onClick={() => setDevPreview(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-[#2A303E] hover:border-emerald-600/60 rounded-lg transition-colors cursor-pointer"
              >
                <Eye className="w-4 h-4" />
                <span>
                  {lang === 'id' ? 'Buka Pratinjau Lokal (Dev)' : 'Open Local Dev Preview'}
                </span>
              </button>
            )}
          </div>
        </div>
      ) : (
        /* Authorized Moderation Workspace */
        <div className="space-y-6">
          {/* Workspace Tabs + Refresh */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#151922] border border-slate-200/80 dark:border-[#232732]">
              <button
                type="button"
                onClick={() => setActiveTab('reports')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                  activeTab === 'reports'
                    ? 'bg-white dark:bg-[#242A37] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>
                  {lang === 'id' ? 'Antrean Laporan' : 'Reports Queue'} ({counts.all})
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('content')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                  activeTab === 'content'
                    ? 'bg-white dark:bg-[#242A37] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>{lang === 'id' ? 'Moderasi Konten' : 'Content Moderation'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                  activeTab === 'settings'
                    ? 'bg-white dark:bg-[#242A37] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Webhook className="w-3.5 h-3.5" />
                <span>{lang === 'id' ? 'Webhook & Pengaturan' : 'Webhook & Settings'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                if (activeTab === 'reports') {
                  void loadReportsList(activeToken, statusFilter, devPreview);
                } else if (activeTab === 'content') {
                  void loadContentList(activeToken, devPreview);
                } else {
                  void verifyAccess(devPreview);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#2A303E] hover:border-emerald-600/60 rounded-lg cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{lang === 'id' ? 'Muat Ulang' : 'Refresh'}</span>
            </button>
          </div>

          {banner && (
            <div
              className={`p-3.5 rounded-lg border flex items-center gap-2 text-xs sm:text-sm ${
                banner.type === 'ok'
                  ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                  : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300'
              }`}
            >
              {banner.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{banner.text}</span>
            </div>
          )}

          {/* TAB 1: REPORTS QUEUE */}
          {activeTab === 'reports' && (
            <div className="space-y-4">
              {/* Status Filter Strip */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {(
                  [
                    { id: 'all', label: lang === 'id' ? 'Semua' : 'All', count: counts.all },
                    { id: 'received', label: lang === 'id' ? 'Diterima' : 'Received', count: counts.received },
                    { id: 'reviewing', label: lang === 'id' ? 'Ditinjau' : 'Reviewing', count: counts.reviewing },
                    { id: 'escalated', label: lang === 'id' ? 'Dieskalasi' : 'Escalated', count: counts.escalated },
                    { id: 'resolved', label: lang === 'id' ? 'Selesai' : 'Resolved', count: counts.resolved },
                  ] as const
                ).map((tab) => {
                  const active = statusFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => handleFilterChange(tab.id)}
                      className={`px-3 py-1.5 rounded-lg border font-medium transition-colors cursor-pointer tabular-nums ${
                        active
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-600 dark:border-emerald-500 text-emerald-800 dark:text-emerald-300'
                          : 'bg-white dark:bg-[#13161C] border-slate-200 dark:border-[#232732] text-slate-600 dark:text-slate-300 hover:border-slate-300'
                      }`}
                    >
                      {tab.label} ({tab.count})
                    </button>
                  );
                })}
              </div>

              {/* Master-Detail Reports Layout */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left List */}
                <div className="lg:col-span-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] overflow-hidden">
                  {loadingReports ? (
                    <div className="p-6 space-y-2.5">
                      {[0, 1, 2].map((i) => (
                        <div
                          key={i}
                          className="h-16 rounded-lg bg-slate-100 dark:bg-[#1A1F29] animate-pulse"
                        />
                      ))}
                    </div>
                  ) : reports.length === 0 ? (
                    <div className="p-8 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                      {lang === 'id'
                        ? 'Tidak ada laporan pada filter status ini.'
                        : 'No reports in this status filter.'}
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-[#1E232D] max-h-[640px] overflow-y-auto">
                      {reports.map((rep) => {
                        const isSelected = rep.id === selectedId;
                        return (
                          <button
                            key={rep.id}
                            type="button"
                            onClick={() => setSelectedId(rep.id)}
                            className={`w-full text-left p-4 transition-colors cursor-pointer space-y-1.5 ${
                              isSelected
                                ? 'bg-emerald-50/70 dark:bg-emerald-500/10'
                                : 'hover:bg-slate-50 dark:hover:bg-[#171B24]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                                {rep.referenceCode}
                              </span>
                              <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                {tReport.statusLabels[rep.status]}
                              </span>
                            </div>
                            <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                              {rep.locationText}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                              <span className={getUrgencyTextClass(rep.urgency)}>{rep.urgency}</span>
                              <span aria-hidden="true">·</span>
                              <span>{rep.evidenceKeys.length} R2</span>
                              <span aria-hidden="true">·</span>
                              <span>{rep.createdAt.slice(0, 10)}</span>
                              {rep.isPublicDigest && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-emerald-700 dark:text-emerald-400">Publik</span>
                                </>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Right Detail Inspector & Editor */}
                <div className="lg:col-span-7 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-5 sm:p-6">
                  {!selectedReport ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      {lang === 'id'
                        ? 'Pilih tiket laporan di sebelah kiri untuk melihat kronologi, foto bukti R2, dan memperbarui status.'
                        : 'Select a report ticket on the left to inspect chronology, R2 photos, and update status.'}
                    </p>
                  ) : (
                    <div className="space-y-5">
                      <div className="pb-4 border-b border-slate-200 dark:border-[#232732] flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                            <span className="text-base font-bold text-slate-900 dark:text-white">
                              {selectedReport.referenceCode}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className={getUrgencyTextClass(selectedReport.urgency)}>
                              {selectedReport.urgency.toUpperCase()}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{selectedReport.createdAt.slice(0, 16).replace('T', ' ')} UTC</span>
                          </div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {tReport.categories[
                              selectedReport.category as keyof typeof tReport.categories
                            ] || selectedReport.category}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            {selectedReport.locationText}
                          </p>
                        </div>

                        {confirmDeleteReportId === selectedReport.id ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleDeleteReport(selectedReport.id)}
                              className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
                            >
                              {lang === 'id' ? 'Ya, Hapus Permanen' : 'Confirm Delete'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteReportId(null)}
                              className="px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                            >
                              {lang === 'id' ? 'Batal' : 'Cancel'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteReportId(selectedReport.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 border border-slate-200 dark:border-[#2A303E] hover:border-rose-500/50 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{lang === 'id' ? 'Hapus' : 'Delete'}</span>
                          </button>
                        )}
                      </div>

                      {/* Chronology & Metadata */}
                      <div className="space-y-3 text-xs sm:text-sm">
                        <div className="p-4 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200/80 dark:border-[#232732] space-y-1.5">
                          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            {lang === 'id' ? 'Kronologi Laporan' : 'Incident Chronology'}
                          </p>
                          <p className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                            {selectedReport.description}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <div className="p-3 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200/80 dark:border-[#232732]">
                            <p className="text-slate-500 dark:text-slate-400">
                              {lang === 'id' ? 'Kontak Pelapor' : 'Reporter Contact'}
                            </p>
                            <p className="mt-0.5 font-mono font-medium text-slate-900 dark:text-white break-all">
                              {selectedReport.isAnonymous
                                ? lang === 'id'
                                  ? 'Anonim (tidak disimpan)'
                                  : 'Anonymous (not stored)'
                                : selectedReport.reporterContact || '—'}
                            </p>
                          </div>
                          <div className="p-3 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200/80 dark:border-[#232732]">
                            <p className="text-slate-500 dark:text-slate-400">
                              {lang === 'id' ? 'Tautan Bukti Daring' : 'Online Evidence URL'}
                            </p>
                            {selectedReport.targetUrl ? (
                              <a
                                href={selectedReport.targetUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-0.5 inline-flex items-center gap-1 font-mono text-emerald-700 dark:text-emerald-400 hover:underline break-all"
                              >
                                <span>{selectedReport.targetUrl}</span>
                                <ArrowUpRight className="w-3 h-3 shrink-0" />
                              </a>
                            ) : (
                              <p className="mt-0.5 text-slate-500 dark:text-slate-400">—</p>
                            )}
                          </div>
                        </div>

                        {/* R2 Photo Evidence Gallery */}
                        {selectedReport.evidenceKeys.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                              <ImageIcon className="w-3.5 h-3.5" />
                              <span>
                                {lang === 'id' ? 'Lampiran Foto Bukti R2' : 'R2 Photo Evidence'} (
                                {selectedReport.evidenceKeys.length})
                              </span>
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              {selectedReport.evidenceKeys.map((key) => {
                                const imgUrl = `/api/evidence/${key}`;
                                return (
                                  <a
                                    key={key}
                                    href={imgUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="block rounded-lg overflow-hidden border border-slate-200 dark:border-[#2A303E] bg-slate-100 dark:bg-[#171B24] hover:border-emerald-500 transition-colors"
                                  >
                                    <img
                                      src={imgUrl}
                                      alt={key}
                                      loading="lazy"
                                      className="w-full h-28 object-cover"
                                    />
                                  </a>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Status & Public Update Form */}
                      <form
                        onSubmit={handleSaveReport}
                        className="pt-4 border-t border-slate-200 dark:border-[#232732] space-y-4"
                      >
                        <div>
                          <label
                            htmlFor="adm-status"
                            className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                          >
                            {lang === 'id' ? 'Status Penanganan' : 'Handling Status'}
                          </label>
                          <select
                            id="adm-status"
                            value={editStatus}
                            onChange={(e) =>
                              setEditStatus(e.target.value as AdminReportRecord['status'])
                            }
                            className="w-full px-3 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                          >
                            <option value="received">{tReport.statusLabels.received}</option>
                            <option value="reviewing">{tReport.statusLabels.reviewing}</option>
                            <option value="escalated">{tReport.statusLabels.escalated}</option>
                            <option value="resolved">{tReport.statusLabels.resolved}</option>
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="adm-note"
                            className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                          >
                            {lang === 'id'
                              ? 'Catatan Publik untuk Pelapor & Ringkasan Transparansi (tanpa data pribadi)'
                              : 'Public Moderator Note (shown on ticket tracker & public digest; no PII)'}
                          </label>
                          <textarea
                            id="adm-note"
                            rows={3}
                            maxLength={500}
                            value={editPublicNote}
                            onChange={(e) => setEditPublicNote(e.target.value)}
                            placeholder={
                              lang === 'id'
                                ? 'Contoh: Laporan terverifikasi dan telah diteruskan ke BKSDA setempat untuk penanganan lapangan.'
                                : 'Example: Verified and forwarded to local BKSDA wildlife conservation office.'
                            }
                            className="w-full px-3 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                          />
                        </div>

                        <div className="space-y-2">
                          <label className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editPublicDigest}
                              onChange={(e) => setEditPublicDigest(e.target.checked)}
                              className="w-4 h-4 rounded accent-emerald-600"
                            />
                            <span>
                              {lang === 'id'
                                ? 'Tampilkan di Ringkasan Publik Laporan Terverifikasi (Anonim) di /report'
                                : 'Publish to Anonymous Verified Reports Digest on /report'}
                            </span>
                          </label>

                          {authState.webhookConfigured && (
                            <label className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editNotifyWebhook}
                                onChange={(e) => setEditNotifyWebhook(e.target.checked)}
                                className="w-4 h-4 rounded accent-emerald-600"
                              />
                              <span>
                                {lang === 'id'
                                  ? 'Kirim pembaruan status ini ke Webhook notifikasi'
                                  : 'Send this status update to outbound Webhook'}
                              </span>
                            </label>
                          )}
                        </div>

                        <button
                          type="submit"
                          disabled={savingReport}
                          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 dark:text-slate-950 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {savingReport ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Save className="w-4 h-4" />
                          )}
                          <span>
                            {lang === 'id' ? 'Simpan Perubahan Tiket' : 'Save Ticket Changes'}
                          </span>
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: COMMUNITY CONTENT MODERATION */}
          {activeTab === 'content' && (
            <div className="space-y-6">
              {loadingContent && !contentData ? (
                <div className="p-8 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] flex items-center justify-center gap-2 text-sm text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{lang === 'id' ? 'Memuat konten komunitas...' : 'Loading community content...'}</span>
                </div>
              ) : contentData ? (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Articles */}
                  <section className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-5 space-y-3">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      {lang === 'id' ? 'Artikel Konservasi SSO' : 'SSO Conservation Articles'} (
                      {contentData.articles.length})
                    </h2>
                    {contentData.articles.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {lang === 'id' ? 'Belum ada artikel komunitas.' : 'No community articles.'}
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-[#1E232D]">
                        {contentData.articles.map((art) => (
                          <div
                            key={art.id}
                            className="py-3 flex items-start justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 dark:text-white truncate">
                                {art.title}
                              </p>
                              <p className="text-slate-500 dark:text-slate-400">
                                {art.authorName} · {art.category} · {art.createdAt.slice(0, 10)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleDeleteContentItem('article', art.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer shrink-0"
                              title={lang === 'id' ? 'Hapus artikel' : 'Delete article'}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Community Species */}
                  <section className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-5 space-y-3">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      {lang === 'id' ? 'Profil Spesies Komunitas' : 'Community Species Profiles'} (
                      {contentData.species.length})
                    </h2>
                    {contentData.species.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {lang === 'id' ? 'Belum ada profil spesies tambahan.' : 'No community species.'}
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-[#1E232D]">
                        {contentData.species.map((sp) => (
                          <div
                            key={sp.id}
                            className="py-3 flex items-start justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 dark:text-white truncate">
                                {sp.commonName}{' '}
                                <span className="italic font-normal text-slate-500">
                                  ({sp.scientificName})
                                </span>
                              </p>
                              <p className="text-slate-500 dark:text-slate-400">
                                {sp.status} · {sp.authorName} · {sp.createdAt.slice(0, 10)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleDeleteContentItem('species', sp.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer shrink-0"
                              title={lang === 'id' ? 'Hapus spesies' : 'Delete species'}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Comments */}
                  <section className="lg:col-span-2 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-5 space-y-3">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      {lang === 'id' ? 'Komentar Diskusi Terbaru' : 'Recent Discussion Comments'} (
                      {contentData.comments.length})
                    </h2>
                    {contentData.comments.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {lang === 'id' ? 'Belum ada komentar tercatat.' : 'No comments found.'}
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-[#1E232D]">
                        {contentData.comments.map((cm) => (
                          <div
                            key={cm.id}
                            className="py-3 flex items-start justify-between gap-4 text-xs"
                          >
                            <div className="min-w-0 space-y-1">
                              <p className="text-slate-500 dark:text-slate-400">
                                <span className="font-semibold text-slate-900 dark:text-white">
                                  {cm.authorName}
                                </span>{' '}
                                · {cm.targetType}/{cm.targetId} · {cm.createdAt.slice(0, 10)}
                              </p>
                              <p className="text-slate-700 dark:text-slate-200 break-words">
                                {cm.body}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleDeleteContentItem('comment', cm.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer shrink-0"
                              title={lang === 'id' ? 'Hapus komentar' : 'Delete comment'}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Community Timeline Field Posts */}
                  <section className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-5 space-y-3">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      {lang === 'id' ? 'Linimasa Momen Komunitas' : 'Community Field Posts'} (
                      {contentData.communityPosts?.length ?? 0})
                    </h2>
                    {!contentData.communityPosts || contentData.communityPosts.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {lang === 'id' ? 'Belum ada kiriman linimasa.' : 'No community posts.'}
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-[#1E232D]">
                        {contentData.communityPosts.map((post) => (
                          <div
                            key={post.id}
                            className="py-3 flex items-start justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <p className="text-slate-500 dark:text-slate-400">
                                <span className="font-semibold text-slate-900 dark:text-white">
                                  {post.authorName}
                                </span>{' '}
                                {post.authorType === 'guest' ? '(--guest)' : '(SSO)'} ·{' '}
                                {post.category} · {post.createdAt.slice(0, 10)}
                              </p>
                              <p className="text-slate-700 dark:text-slate-200 line-clamp-2 break-words">
                                {post.body}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleDeleteContentItem('community_post', post.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer shrink-0"
                              title={lang === 'id' ? 'Hapus kiriman komunitas' : 'Delete community post'}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Community Map Pins */}
                  <section className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-5 space-y-3">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      {lang === 'id' ? 'Pin Peta Sebaran Aksi' : 'Archipelago Map Pins'} (
                      {contentData.mapPins?.length ?? 0})
                    </h2>
                    {!contentData.mapPins || contentData.mapPins.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {lang === 'id' ? 'Belum ada pin peta.' : 'No map pins.'}
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-[#1E232D]">
                        {contentData.mapPins.map((pin) => (
                          <div
                            key={pin.id}
                            className="py-3 flex items-start justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 dark:text-white truncate">
                                {pin.title}
                              </p>
                              <p className="text-slate-500 dark:text-slate-400">
                                {pin.province} · {pin.authorName}{' '}
                                {pin.authorType === 'guest' ? '(--guest)' : '(SSO)'} ·{' '}
                                {pin.createdAt.slice(0, 10)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleDeleteContentItem('map_pin', pin.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer shrink-0"
                              title={lang === 'id' ? 'Hapus pin peta' : 'Delete map pin'}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Community Chat Lounge Messages */}
                  <section className="lg:col-span-2 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-5 space-y-3">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      {lang === 'id' ? 'Pesan Lounge Obrolan Relawan' : 'Volunteer Lounge Chat Messages'} (
                      {contentData.chatMessages?.length ?? 0})
                    </h2>
                    {!contentData.chatMessages || contentData.chatMessages.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {lang === 'id' ? 'Belum ada pesan obrolan.' : 'No chat messages.'}
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-[#1E232D]">
                        {contentData.chatMessages.map((msg) => (
                          <div
                            key={msg.id}
                            className="py-3 flex items-start justify-between gap-4 text-xs"
                          >
                            <div className="min-w-0 space-y-1">
                              <p className="text-slate-500 dark:text-slate-400">
                                <span className="font-semibold text-slate-900 dark:text-white">
                                  {msg.authorName}
                                </span>{' '}
                                {msg.authorType === 'guest' ? '(--guest)' : '(SSO)'} · #{msg.roomId} ·{' '}
                                {msg.createdAt.slice(0, 10)}
                              </p>
                              <p className="text-slate-700 dark:text-slate-200 break-words">
                                {msg.body}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleDeleteContentItem('chat_message', msg.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer shrink-0"
                              title={lang === 'id' ? 'Hapus pesan obrolan' : 'Delete chat message'}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              ) : null}
            </div>
          )}

          {/* TAB 3: WEBHOOK & SETTINGS */}
          {activeTab === 'settings' && (
            <div className="max-w-2xl rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-6 space-y-5">
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {lang === 'id'
                    ? 'Notifikasi Webhook Laporan Masuk (Opsional)'
                    : 'Outbound Report Webhook Notifications (Optional)'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {lang === 'id'
                    ? 'Setiap laporan ekologi baru dapat langsung mengirim notifikasi JSON (kompatibel Discord, Slack, Telegram relay, atau endpoint support.vz.gay) menggunakan secret Cloudflare Worker REPORT_WEBHOOK_URL.'
                    : 'Every incoming ecological report can automatically dispatch a JSON notification (compatible with Discord, Slack, or custom support.vz.gay endpoints) via the Cloudflare Worker secret REPORT_WEBHOOK_URL.'}
                </p>
              </div>

              <div className="p-4 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200 dark:border-[#232732] flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'id' ? 'Status REPORT_WEBHOOK_URL' : 'REPORT_WEBHOOK_URL Status'}
                  </p>
                  <p
                    className={`text-sm font-semibold ${
                      authState.webhookConfigured
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {authState.webhookConfigured
                      ? lang === 'id'
                        ? 'Aktif (URL rahasia tersimpan di server)'
                        : 'Configured (secret URL stored server-side)'
                      : lang === 'id'
                        ? 'Belum disetel (opsional)'
                        : 'Not configured (optional)'}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={testingWebhook || !authState.webhookConfigured}
                  onClick={() => void handleTestWebhook()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  {testingWebhook ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>{lang === 'id' ? 'Kirim Uji Webhook' : 'Send Test Webhook'}</span>
                </button>
              </div>

              {webhookResult && (
                <div
                  className={`p-3 rounded-lg border text-xs ${
                    webhookResult.ok
                      ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                      : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {webhookResult.text}
                </div>
              )}

              <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <p className="font-semibold text-slate-800 dark:text-slate-200">
                  {lang === 'id' ? 'Perintah Wrangler Secret (HTTPS wajib):' : 'Wrangler Secret Command (HTTPS required):'}
                </p>
                <pre className="p-3 rounded-md bg-slate-900 text-emerald-300 font-mono text-[11px] overflow-x-auto leading-relaxed">
{`npx wrangler secret put REPORT_WEBHOOK_URL
# Masukkan URL HTTPS webhook Discord / Slack / support.vz.gay Anda`}
                </pre>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
