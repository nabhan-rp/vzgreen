import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  ArrowUpRight,
  BadgeCheck,
  CheckCircle2,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { UI_COPY, type Language } from '../data/i18n';
import type { GreenIdentity } from '../hooks/useGreenIdentity';
import { VzGreenMark } from './VzGreenMark';

interface SsoModalProps {
  open: boolean;
  lang: Language;
  identity: GreenIdentity;
  onLoginWithSso: () => Promise<void>;
  onSignupWithSso: () => Promise<void>;
  onLogoutSso: () => Promise<void>;
  onSaveGuestAlias: (alias: string) => string;
  onClearGuestAlias: () => void;
  onMigrateGuestCarbon?: () => Promise<{ imported: number; skipped: number }>;
  onClearAuthError?: () => void;
  onNavigate?: (to: string) => void;
  onClose: () => void;
}

export function SsoModal({
  open,
  lang,
  identity,
  onLoginWithSso,
  onSignupWithSso,
  onLogoutSso,
  onSaveGuestAlias,
  onClearGuestAlias,
  onMigrateGuestCarbon,
  onClearAuthError,
  onNavigate,
  onClose,
}: SsoModalProps) {
  const [aliasInput, setAliasInput] = useState(identity.guestAlias || '');
  const [guestFeedback, setGuestFeedback] = useState<string | null>(null);
  const [migrationNotice, setMigrationNotice] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<'login' | 'signup' | 'logout' | 'migrate' | null>(
    null
  );
  const t = UI_COPY[lang].ssoModal;

  useEffect(() => {
    if (open) {
      setAliasInput(identity.guestAlias || '');
      setGuestFeedback(null);
      setMigrationNotice(null);
      setBusyAction(null);
    }
  }, [identity.guestAlias, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open]);

  if (!open) return null;

  const handleSaveAlias = (e: FormEvent) => {
    e.preventDefault();
    const saved = onSaveGuestAlias(aliasInput);
    setAliasInput(saved);
    setGuestFeedback(saved ? t.guestSavedNotice : t.guestClearedNotice);
  };

  const handleClearAlias = () => {
    onClearGuestAlias();
    setAliasInput('');
    setGuestFeedback(t.guestClearedNotice);
  };

  const handleLoginClick = async () => {
    setBusyAction('login');
    await onLoginWithSso();
    setBusyAction(null);
  };

  const handleSignupClick = async () => {
    setBusyAction('signup');
    await onSignupWithSso();
    setBusyAction(null);
  };

  const handleLogoutClick = async () => {
    setBusyAction('logout');
    await onLogoutSso();
    setBusyAction(null);
  };

  const handleMigrateClick = async () => {
    if (!onMigrateGuestCarbon) return;
    setBusyAction('migrate');
    setMigrationNotice(null);
    try {
      const res = await onMigrateGuestCarbon();
      setMigrationNotice(
        lang === 'id'
          ? `${res.imported} catatan karbon tamu berhasil diimpor ke akun SSO${
              res.skipped > 0 ? ` (${res.skipped} duplikat dilewati)` : ''
            }.`
          : `${res.imported} guest carbon logs imported to your SSO account${
              res.skipped > 0 ? ` (${res.skipped} duplicates skipped)` : ''
            }.`
      );
    } catch {
      setMigrationNotice(
        lang === 'id'
          ? 'Gagal mengimpor sebagian catatan tamu. Silakan coba lagi.'
          : 'Unable to import guest logs right now. Please try again.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.title}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] shadow-2xl p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Bespoke VZ Green Monogram Mark */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <VzGreenMark className="w-9 h-9 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white leading-tight">
                {t.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {t.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1C212C] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Identity Status Card */}
        <div className="p-4 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200 dark:border-[#232732] space-y-2">
          {identity.isAuthLoading ? (
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{t.checkingSession}</span>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>{identity.mode === 'sso' ? t.connectedAs : t.guestModeActive}</span>
                </span>
                <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
                  {identity.auth0Domain}
                </span>
              </div>

              <div className="flex items-center gap-3 pt-0.5">
                {identity.mode === 'sso' && identity.avatarUrl && (
                  <img
                    src={identity.avatarUrl}
                    alt={identity.displayName}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-[#2A303E] shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <p className="font-mono text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {identity.mode === 'sso'
                      ? `@${identity.ssoUsername}`
                      : identity.guestAlias || identity.guestId}
                  </p>
                  {identity.mode === 'sso' && identity.email && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {identity.email}
                    </p>
                  )}
                  {identity.mode === 'guest' && identity.guestAlias && (
                    <p className="font-mono text-[11px] text-slate-400 dark:text-slate-500 truncate">
                      ID: {identity.guestId}
                    </p>
                  )}
                </div>
              </div>

              {identity.mode === 'sso' && (
                <p className="pt-1.5 border-t border-slate-200/70 dark:border-[#1E232D] text-[11px] text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
                  <BadgeCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {lang === 'id'
                      ? 'Sesi terverifikasi · Sinkron lintas perangkat & posting komunitas bebas captcha.'
                      : 'Verified session · Cross-device sync & captcha-free community posting.'}
                  </span>
                </p>
              )}
            </>
          )}
        </div>

        {/* Auth0 Error Callout with One-Click Retry */}
        {identity.authError && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 space-y-2 text-xs text-rose-700 dark:text-rose-300">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{identity.authError}</span>
            </div>
            <div className="flex items-center gap-3 pl-6">
              <button
                type="button"
                onClick={handleLoginClick}
                className="inline-flex items-center gap-1 font-semibold underline cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>{lang === 'id' ? 'Coba Ulang Sesi' : 'Retry Session'}</span>
              </button>
              {onClearAuthError && (
                <button
                  type="button"
                  onClick={onClearAuthError}
                  className="text-slate-500 dark:text-slate-400 hover:underline cursor-pointer"
                >
                  {lang === 'id' ? 'Tutup pesan' : 'Dismiss'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Guest-to-SSO Local Carbon Log Continuity Card */}
        {identity.mode === 'sso' && identity.pendingGuestCarbonCount > 0 && onMigrateGuestCarbon && (
          <div className="p-3.5 rounded-lg bg-emerald-50/75 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25 space-y-2.5 text-xs">
            <div className="space-y-0.5">
              <p className="font-semibold text-emerald-900 dark:text-emerald-200">
                {lang === 'id'
                  ? `Ditemukan ${identity.pendingGuestCarbonCount} catatan jejak karbon Tamu di perangkat ini`
                  : `Found ${identity.pendingGuestCarbonCount} local Guest carbon log(s) on this device`}
              </p>
              <p className="text-emerald-800/80 dark:text-emerald-300/80 leading-relaxed">
                {lang === 'id'
                  ? 'Gabungkan riwayat karbon lokal Anda ke akun Auth0 SSO agar tersinkronisasi di semua perangkat.'
                  : 'Merge your local guest carbon history into your Auth0 SSO account for cross-device sync.'}
              </p>
            </div>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleMigrateClick}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              {busyAction === 'migrate' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ArrowRightLeft className="w-3.5 h-3.5" />
              )}
              <span>
                {busyAction === 'migrate'
                  ? lang === 'id'
                    ? 'Mengimpor catatan...'
                    : 'Importing logs...'
                  : lang === 'id'
                    ? 'Impor Catatan Tamu ke Akun SSO'
                    : 'Import Guest Logs to SSO'}
              </span>
            </button>
          </div>
        )}

        {migrationNotice && (
          <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{migrationNotice}</span>
          </div>
        )}

        {identity.mode === 'sso' ? (
          <div className="space-y-2.5">
            <a
              href={identity.accountPortalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2.5 px-4 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 dark:text-slate-950 rounded-lg transition-colors"
            >
              <span>{t.openMyAccount}</span>
              <ArrowUpRight className="w-4 h-4" />
            </a>
            {onNavigate && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate('/admin');
                }}
                className="w-full py-2.5 px-4 inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-medium text-emerald-700 dark:text-emerald-300 border border-slate-200 dark:border-[#2A303E] hover:border-emerald-600/60 rounded-lg transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {lang === 'id' ? 'Panel Moderasi Tim (/admin)' : 'Team Moderation Panel (/admin)'}
                </span>
              </button>
            )}
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleLogoutClick}
              className="w-full py-2.5 px-4 inline-flex items-center justify-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-[#1A1F29] dark:hover:bg-[#232A38] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              {busyAction === 'logout' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LogOut className="w-4 h-4" />
              )}
              <span>{t.signOutButton}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Section 1: Official Auth0 SSO Direct to accounts.vz.gay */}
            <div className="space-y-3">
              <div className="space-y-1">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                  {t.ssoSectionTitle}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {t.ssoDirectNote}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={identity.isAuthLoading || busyAction !== null}
                  onClick={handleLoginClick}
                  className="py-2.5 px-3.5 inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 dark:text-slate-950 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                >
                  {busyAction === 'login' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <LogIn className="w-4 h-4 shrink-0" />
                  )}
                  <span>{t.loginAuth0Button}</span>
                </button>
                <button
                  type="button"
                  disabled={identity.isAuthLoading || busyAction !== null}
                  onClick={handleSignupClick}
                  className="py-2.5 px-3.5 inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#2A303E] hover:border-emerald-600/60 dark:hover:border-emerald-500/60 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                >
                  {busyAction === 'signup' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <UserPlus className="w-4 h-4 shrink-0" />
                  )}
                  <span>{t.signupAuth0Button}</span>
                </button>
              </div>

              <a
                href={identity.accountPortalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                <span>{t.openMyAccount}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>

            {/* Section 2: Local Guest Alias in localStorage (No SSO Required) */}
            <div className="pt-4 border-t border-slate-200 dark:border-[#232732] space-y-3">
              <div className="space-y-1">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                  {t.guestSectionTitle}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {t.guestSectionDesc}
                </p>
              </div>

              <form onSubmit={handleSaveAlias} className="space-y-2.5">
                <div>
                  <label
                    htmlFor="vz-guest-alias"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    {t.guestAliasLabel}
                  </label>
                  <input
                    id="vz-guest-alias"
                    type="text"
                    maxLength={36}
                    value={aliasInput}
                    onChange={(e) => setAliasInput(e.target.value)}
                    placeholder={t.guestAliasPlaceholder}
                    className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500"
                  />
                </div>

                {guestFeedback && (
                  <div className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{guestFeedback}</span>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="flex-1 py-2 px-3.5 inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 bg-slate-100 hover:bg-slate-200 dark:bg-[#1B202C] dark:hover:bg-[#242B3A] rounded-lg transition-colors cursor-pointer"
                  >
                    <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>{t.saveGuestButton}</span>
                  </button>
                  {identity.guestAlias && (
                    <button
                      type="button"
                      onClick={handleClearAlias}
                      className="py-2 px-3 inline-flex items-center justify-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 border border-slate-200 dark:border-[#2A303E] hover:border-rose-500/50 rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{t.clearGuestButton}</span>
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
