import { useState, type FormEvent } from 'react';
import { ArrowUpRight, LogOut, ShieldCheck, UserCheck, X } from 'lucide-react';
import { UI_COPY, type Language } from '../data/i18n';
import type { GreenIdentity } from '../hooks/useGreenIdentity';

interface SsoModalProps {
  open: boolean;
  lang: Language;
  identity: GreenIdentity;
  auth0LoginUrl: string;
  onConnectLocalSso: (username: string) => void;
  onDisconnectSso: () => void;
  onClose: () => void;
}

export function SsoModal({
  open,
  lang,
  identity,
  auth0LoginUrl,
  onConnectLocalSso,
  onDisconnectSso,
  onClose,
}: SsoModalProps) {
  const [handleInput, setHandleInput] = useState(identity.ssoUsername || '');
  const t = UI_COPY[lang].ssoModal;

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!handleInput.trim()) return;
    onConnectLocalSso(handleInput);
    onClose();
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
        className="w-full max-w-md rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] shadow-2xl p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {t.title}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {t.subtitle}
            </p>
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

        <div className="p-4 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200 dark:border-[#232732] space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              {identity.mode === 'sso' ? t.connectedAs : t.guestModeActive}
            </span>
          </div>
          <p className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
            {identity.mode === 'sso' ? `@${identity.ssoUsername}` : identity.guestId}
          </p>
        </div>

        {identity.mode === 'sso' ? (
          <div className="space-y-2.5">
            <a
              href="https://myaccount.vz.gay"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2.5 px-4 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 dark:text-slate-950 rounded-lg transition-colors"
            >
              <span>{t.openMyAccount}</span>
              <ArrowUpRight className="w-4 h-4" />
            </a>
            <button
              type="button"
              onClick={() => {
                onDisconnectSso();
                onClose();
              }}
              className="w-full py-2.5 px-4 inline-flex items-center justify-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-[#1A1F29] dark:hover:bg-[#232A38] rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>{t.signOutButton}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label
                  htmlFor="vz-sso-handle"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  {t.usernameLabel}
                </label>
                <input
                  id="vz-sso-handle"
                  type="text"
                  value={handleInput}
                  onChange={(e) => setHandleInput(e.target.value)}
                  placeholder={t.usernamePlaceholder}
                  required
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-500"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 px-4 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 dark:text-slate-950 rounded-lg transition-colors cursor-pointer"
              >
                <UserCheck className="w-4 h-4" />
                <span>{t.connectLocalButton}</span>
              </button>
            </form>

            <div className="pt-3 border-t border-slate-200 dark:border-[#232732] flex flex-col gap-2">
              <a
                href={auth0LoginUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#2A303E] hover:border-emerald-600/60 dark:hover:border-emerald-500/60 rounded-lg transition-colors"
              >
                <span>{identity.hasAuth0Client ? t.connectAuth0Button : t.openMyAccount}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
