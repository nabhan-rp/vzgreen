import { useEffect, useState, type MouseEvent } from 'react';
import {
  ArrowUpRight,
  ChevronRight,
  Globe,
  History,
  Leaf,
  Loader2,
  LogIn,
  Menu,
  Monitor,
  Moon,
  Scale,
  Settings2,
  ShieldCheck,
  Sun,
  User,
  X,
} from 'lucide-react';
import { CURRENT_APP_VERSION } from '../data/changelogData';
import { UI_COPY, type Language } from '../data/i18n';
import type { GreenIdentity } from '../hooks/useGreenIdentity';
import type { ParsedRoute } from '../hooks/usePathRouter';
import type { ThemePreference } from '../hooks/useTheme';
import { VzGreenMark } from './VzGreenMark';

interface TopBarProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  theme: ThemePreference;
  onChangeTheme: (theme: ThemePreference) => void;
  route: ParsedRoute;
  onNavigate: (to: string) => void;
  identity: GreenIdentity;
  onOpenSsoModal: () => void;
}

export function TopBar({
  lang,
  onChangeLang,
  theme,
  onChangeTheme,
  route,
  onNavigate,
  identity,
  onOpenSsoModal,
}: TopBarProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const t = UI_COPY[lang];
  const navCopy = t.nav;

  useEffect(() => {
    setDrawerOpen(false);
  }, [route.pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [drawerOpen]);

  const handleLinkClick = (e: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setDrawerOpen(false);
    onNavigate(path);
  };

  const navItems: { view: ParsedRoute['view']; path: string; label: string }[] = [
    { view: 'home', path: '/', label: navCopy.home },
    { view: 'carbon', path: '/carbon', label: navCopy.carbon },
    { view: 'conservation', path: '/conservation', label: navCopy.conservation },
    { view: 'community', path: '/community', label: navCopy.community },
    { view: 'actions', path: '/actions', label: navCopy.actions },
    { view: 'feeds', path: '/feeds', label: navCopy.feeds },
    { view: 'report', path: '/report', label: navCopy.report },
  ];

  const primaryCtaLabel =
    identity.mode === 'sso'
      ? `@${identity.ssoUsername}`
      : identity.guestAlias
        ? identity.guestAlias
        : navCopy.ssoCta;

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-[#232732] bg-[#FAFAFA]/95 dark:bg-[#0B0D11]/95 backdrop-blur-md">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-6">
          {/* Zone 1: Single-line Brand Wordmark + Custom VZ Green Mark */}
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, '/')}
            className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-sm"
          >
            <VzGreenMark className="w-6 h-6 shrink-0" />
            <span>green.vz.gay</span>
          </a>

          {/* Zone 2: Desktop Primary Navigation (single-line links) */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-3.5 lg:gap-5 text-[13px] lg:text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            {navItems.map((item) => {
              const isActive = route.view === item.view;
              return (
                <a
                  key={item.path}
                  href={item.path}
                  onClick={(e) => handleLinkClick(e, item.path)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`transition-colors duration-150 whitespace-nowrap shrink-0 underline-offset-8 ${
                    isActive
                      ? 'text-emerald-700 dark:text-emerald-400 underline font-semibold'
                      : 'hover:text-slate-900 dark:hover:text-white hover:underline'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          {/* Zone 3: Direct Profile Link (myaccount.vz.gay) + Session Action + Mobile Drawer Trigger */}
          <div className="flex items-center gap-2 shrink-0">
            {identity.mode === 'sso' ? (
              <>
                <a
                  href={identity.accountPortalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={
                    lang === 'id'
                      ? 'Buka profil Akun VZ di myaccount.vz.gay'
                      : 'Open VZ Account profile at myaccount.vz.gay'
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 dark:text-slate-950 rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 max-w-[185px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0B0D11]"
                >
                  {identity.avatarUrl ? (
                    <img
                      src={identity.avatarUrl}
                      alt={identity.displayName}
                      referrerPolicy="no-referrer"
                      className="w-4 h-4 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <User className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate">{primaryCtaLabel}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-85" />
                </a>
                <button
                  type="button"
                  onClick={onOpenSsoModal}
                  aria-label={lang === 'id' ? 'Pengaturan sesi Akun VZ' : 'VZ Account session options'}
                  title={lang === 'id' ? 'Pengaturan sesi Akun VZ' : 'VZ Account session options'}
                  className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-[#252A36] bg-white dark:bg-[#141821] text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400 hover:border-emerald-500/50 transition-colors cursor-pointer shrink-0"
                >
                  <Settings2 className="w-4 h-4" />
                </button>
              </>
            ) : (
              <>
                <a
                  href={identity.accountPortalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={
                    lang === 'id'
                      ? 'Profil Akun VZ (myaccount.vz.gay)'
                      : 'VZ Account Profile (myaccount.vz.gay)'
                  }
                  title={
                    lang === 'id'
                      ? 'Buka Profil Akun VZ di myaccount.vz.gay'
                      : 'Open VZ Account Profile at myaccount.vz.gay'
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#141821] border border-slate-200 dark:border-[#252A36] hover:border-emerald-600/60 hover:text-emerald-700 dark:hover:text-emerald-400 rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  <User className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">{lang === 'id' ? 'Profil' : 'Profile'}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
                </a>
                <button
                  type="button"
                  onClick={onOpenSsoModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 dark:text-slate-950 rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 max-w-[165px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0B0D11]"
                >
                  {identity.isAuthLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <LogIn className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate">{primaryCtaLabel}</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setDrawerOpen((prev) => !prev)}
              aria-expanded={drawerOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={
                drawerOpen
                  ? lang === 'id'
                    ? 'Tutup menu navigasi'
                    : 'Close navigation menu'
                  : lang === 'id'
                    ? 'Buka menu navigasi'
                    : 'Open navigation menu'
              }
              className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 dark:border-[#252A36] bg-white dark:bg-[#141821] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1D222F] transition-colors cursor-pointer shrink-0"
            >
              {drawerOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {drawerOpen && (
        <div
          id="mobile-nav-drawer"
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'id' ? 'Menu Navigasi VZ Green' : 'VZ Green Navigation Menu'}
          className="fixed inset-0 z-50 md:hidden flex justify-end bg-black/55 backdrop-blur-xs"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="w-full max-w-[340px] h-full overflow-y-auto bg-white dark:bg-[#101319] border-l border-slate-200 dark:border-[#232732] shadow-2xl flex flex-col justify-between p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-[#232732]">
                <div className="flex items-center gap-2.5">
                  <VzGreenMark className="w-7 h-7 shrink-0" />
                  <div>
                    <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white block leading-none">
                      green.vz.gay
                    </span>
                    <p className="mt-1 text-xs font-mono text-slate-500 dark:text-slate-400">
                      VZ Green · {CURRENT_APP_VERSION}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label={lang === 'id' ? 'Tutup menu' : 'Close menu'}
                  className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 dark:border-[#252A36] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 dark:text-slate-500 mb-2.5">
                  <Leaf className="w-3.5 h-3.5" />
                  <span>{lang === 'id' ? 'Menu VZ Green' : 'VZ Green Modules'}</span>
                </div>
                <nav className="space-y-1">
                  {navItems.map((item) => {
                    const isActive = route.view === item.view;
                    return (
                      <a
                        key={item.path}
                        href={item.path}
                        onClick={(e) => handleLinkClick(e, item.path)}
                        className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-semibold'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#181C26]'
                        }`}
                      >
                        <span>{item.label}</span>
                        <ChevronRight className="w-4 h-4 opacity-60" />
                      </a>
                    );
                  })}
                  <a
                    href="/charter"
                    onClick={(e) => handleLinkClick(e, '/charter')}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      route.view === 'charter'
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-semibold'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#181C26]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Scale className="w-4 h-4" />
                      <span>{navCopy.charter}</span>
                    </span>
                    <ChevronRight className="w-4 h-4 opacity-60" />
                  </a>
                  <a
                    href="/changelog"
                    onClick={(e) => handleLinkClick(e, '/changelog')}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      route.view === 'changelog'
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-semibold'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#181C26]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <History className="w-4 h-4" />
                      <span>{lang === 'id' ? 'Changelog' : 'Changelog'}</span>
                      <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                        {CURRENT_APP_VERSION}
                      </span>
                    </span>
                    <ChevronRight className="w-4 h-4 opacity-60" />
                  </a>
                </nav>
              </div>

              {/* Language & Theme Controls inside Mobile Drawer */}
              <div className="pt-4 border-t border-slate-200 dark:border-[#232732] space-y-4">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 dark:text-slate-500 mb-2">
                    <Globe className="w-3.5 h-3.5" />
                    <span>{lang === 'id' ? 'Bahasa' : 'Language'}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#171B24] border border-slate-200/80 dark:border-[#242A38]">
                    <button
                      type="button"
                      onClick={() => onChangeLang('id')}
                      aria-pressed={lang === 'id'}
                      className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                        lang === 'id'
                          ? 'bg-white dark:bg-[#242A37] text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Indonesia (ID)
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeLang('en')}
                      aria-pressed={lang === 'en'}
                      className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                        lang === 'en'
                          ? 'bg-white dark:bg-[#242A37] text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      English (EN)
                    </button>
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-slate-400 dark:text-slate-500 mb-2">
                    {lang === 'id' ? 'Tema Tampilan' : 'Display Theme'}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#171B24] border border-slate-200/80 dark:border-[#242A38]">
                    <button
                      type="button"
                      onClick={() => onChangeTheme('system')}
                      aria-pressed={theme === 'system'}
                      className={`inline-flex items-center justify-center gap-1 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                        theme === 'system'
                          ? 'bg-white dark:bg-[#242A37] text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Monitor className="w-3.5 h-3.5" />
                      <span>{t.controls.themeSystem}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeTheme('light')}
                      aria-pressed={theme === 'light'}
                      className={`inline-flex items-center justify-center gap-1 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                        theme === 'light'
                          ? 'bg-white dark:bg-[#242A37] text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Sun className="w-3.5 h-3.5" />
                      <span>{t.controls.themeLight}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeTheme('dark')}
                      aria-pressed={theme === 'dark'}
                      className={`inline-flex items-center justify-center gap-1 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                        theme === 'dark'
                          ? 'bg-white dark:bg-[#242A37] text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Moon className="w-3.5 h-3.5" />
                      <span>{t.controls.themeDark}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-200 dark:border-[#232732] space-y-2">
              <a
                href="https://vz.gay"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setDrawerOpen(false)}
                className="w-full py-2.5 px-4 inline-flex items-center justify-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#171B24] rounded-xl transition-colors"
              >
                <span>{navCopy.backToPortal}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
              <a
                href="https://myaccount.vz.gay"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setDrawerOpen(false)}
                className="w-full py-2.5 px-4 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 rounded-xl transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>myaccount.vz.gay</span>
                <ArrowUpRight className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
