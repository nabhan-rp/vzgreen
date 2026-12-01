import { lazy, Suspense, useEffect, useState } from 'react';
import { Footer } from './components/Footer';
import { HomeView } from './components/HomeView';
import { SsoModal } from './components/SsoModal';
import { TopBar } from './components/TopBar';
import { UtilityBar } from './components/UtilityBar';
import { UI_COPY } from './data/i18n';
import { useGreenIdentity } from './hooks/useGreenIdentity';
import { useLanguage } from './hooks/useLanguage';
import { usePathRouter } from './hooks/usePathRouter';
import { useTheme } from './hooks/useTheme';

const LazyCarbonTrackerView = lazy(async () => {
  const mod = await import('./components/CarbonTrackerView');
  return { default: mod.CarbonTrackerView };
});

const LazyConservationView = lazy(async () => {
  const mod = await import('./components/ConservationView');
  return { default: mod.ConservationView };
});

const LazyCommunityView = lazy(async () => {
  const mod = await import('./components/community/CommunityView');
  return { default: mod.CommunityView };
});

const LazyActionsView = lazy(async () => {
  const mod = await import('./components/ActionsView');
  return { default: mod.ActionsView };
});

const LazyFeedsView = lazy(async () => {
  const mod = await import('./components/FeedsView');
  return { default: mod.FeedsView };
});

const LazyReportView = lazy(async () => {
  const mod = await import('./components/ReportView');
  return { default: mod.ReportView };
});

const LazyCharterView = lazy(async () => {
  const mod = await import('./components/CharterView');
  return { default: mod.CharterView };
});

const LazyAdminModerationView = lazy(async () => {
  const mod = await import('./components/AdminModerationView');
  return { default: mod.AdminModerationView };
});

function RouteLoadingSkeleton() {
  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12">
      <div className="h-7 w-64 rounded-lg bg-slate-200/70 dark:bg-[#191E28] animate-pulse" />
      <div className="mt-3 h-4 w-96 max-w-full rounded-lg bg-slate-200/50 dark:bg-[#151922] animate-pulse" />
      <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="h-52 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732]"
          />
        ))}
      </div>
    </div>
  );
}

export default function App() {
  const { theme, setTheme } = useTheme();
  const { lang, setLang } = useLanguage();
  const { route, navigate } = usePathRouter();
  const {
    identity,
    loginWithSso,
    signupWithSso,
    logoutSso,
    getAccessToken,
    saveGuestAlias,
    clearGuestAlias,
  } = useGreenIdentity();
  const [ssoModalOpen, setSsoModalOpen] = useState(false);

  useEffect(() => {
    const t = UI_COPY[lang];
    let pageTitle = 'VZ Green (green.vz.gay) — Edukasi Lingkungan, Jejak Karbon & Konservasi';
    if (route.view === 'carbon') {
      pageTitle = `${t.carbon.title} — green.vz.gay`;
    } else if (route.view === 'conservation') {
      pageTitle = `${t.conservation.title} — green.vz.gay`;
    } else if (route.view === 'community') {
      pageTitle = route.profileHandle
        ? `@${route.profileHandle} · Paspor Hijau — green.vz.gay`
        : `${t.community.title} — green.vz.gay`;
    } else if (route.view === 'actions') {
      pageTitle = `${t.actions.title} — green.vz.gay`;
    } else if (route.view === 'feeds') {
      pageTitle = `${t.feeds.title} — green.vz.gay`;
    } else if (route.view === 'report') {
      pageTitle = `${t.report.title} — green.vz.gay`;
    } else if (route.view === 'charter') {
      pageTitle = `${t.charter.title} — green.vz.gay`;
    } else if (route.view === 'admin') {
      pageTitle = `${t.admin.title} — green.vz.gay`;
    }
    document.title = pageTitle;

    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonical) {
      canonical.href = `https://green.vz.gay${route.pathname === '/' ? '/' : route.pathname}`;
    }
  }, [lang, route.pathname, route.profileHandle, route.view]);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-slate-900 dark:bg-[#0B0D11] dark:text-slate-100">
      <TopBar
        lang={lang}
        onChangeLang={setLang}
        theme={theme}
        onChangeTheme={setTheme}
        route={route}
        onNavigate={navigate}
        identity={identity}
        onOpenSsoModal={() => setSsoModalOpen(true)}
      />

      <UtilityBar
        lang={lang}
        onChangeLang={setLang}
        theme={theme}
        onChangeTheme={setTheme}
        route={route}
        onNavigate={navigate}
      />

      <main className="flex-1">
        {route.view === 'home' ? (
          <HomeView
            lang={lang}
            actorKey={identity.actorKey}
            onNavigate={navigate}
          />
        ) : (
          <Suspense fallback={<RouteLoadingSkeleton />}>
            {route.view === 'carbon' && (
              <LazyCarbonTrackerView
                lang={lang}
                identity={identity}
                onOpenSsoModal={() => setSsoModalOpen(true)}
              />
            )}
            {route.view === 'conservation' && (
              <LazyConservationView
                lang={lang}
                identity={identity}
                onOpenSsoModal={() => setSsoModalOpen(true)}
              />
            )}
            {route.view === 'community' && (
              <LazyCommunityView
                lang={lang}
                route={route}
                identity={identity}
                getAccessToken={getAccessToken}
                saveGuestAlias={saveGuestAlias}
                onNavigate={navigate}
                onOpenSsoModal={() => setSsoModalOpen(true)}
              />
            )}
            {route.view === 'actions' && (
              <LazyActionsView lang={lang} identity={identity} />
            )}
            {route.view === 'feeds' && (
              <LazyFeedsView lang={lang} onNavigate={navigate} />
            )}
            {route.view === 'report' && (
              <LazyReportView
                lang={lang}
                identity={identity}
                onOpenSsoModal={() => setSsoModalOpen(true)}
              />
            )}
            {route.view === 'charter' && (
              <LazyCharterView lang={lang} onNavigate={navigate} />
            )}
            {route.view === 'admin' && (
              <LazyAdminModerationView
                lang={lang}
                identity={identity}
                getAccessToken={getAccessToken}
                onOpenSsoModal={() => setSsoModalOpen(true)}
              />
            )}
          </Suspense>
        )}
      </main>

      <Footer lang={lang} onNavigate={navigate} />

      <SsoModal
        open={ssoModalOpen}
        lang={lang}
        identity={identity}
        onLoginWithSso={loginWithSso}
        onSignupWithSso={signupWithSso}
        onLogoutSso={logoutSso}
        onSaveGuestAlias={saveGuestAlias}
        onClearGuestAlias={clearGuestAlias}
        onNavigate={navigate}
        onClose={() => setSsoModalOpen(false)}
      />
    </div>
  );
}
