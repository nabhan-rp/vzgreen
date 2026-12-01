import type { MouseEvent } from 'react';
import { CURRENT_APP_VERSION } from '../data/changelogData';
import { UI_COPY, type Language } from '../data/i18n';
import { VzGreenMark } from './VzGreenMark';

interface FooterProps {
  lang: Language;
  onNavigate: (to: string) => void;
}

export function Footer({ lang, onNavigate }: FooterProps) {
  const t = UI_COPY[lang].footer;

  const handleRouteClick = (e: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <footer className="border-t border-slate-200 dark:border-[#232732] bg-white dark:bg-[#101319]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/"
              onClick={(e) => handleRouteClick(e, '/')}
              className="inline-flex items-center gap-1.5 font-display font-bold text-slate-900 dark:text-white hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors"
            >
              <VzGreenMark className="w-4 h-4 shrink-0" />
              <span>green.vz.gay</span>
            </a>
            <span aria-hidden="true">·</span>
            <a
              href="/changelog"
              onClick={(e) => handleRouteClick(e, '/changelog')}
              className="font-mono text-xs text-emerald-700 dark:text-emerald-400 hover:underline underline-offset-4 whitespace-nowrap"
            >
              {CURRENT_APP_VERSION} · Changelog
            </a>
            <span aria-hidden="true">·</span>
            <span>{t.rights}</span>
          </div>
          <p className="text-xs text-slate-400 dark:text-slate-500">{t.umbrellaNote}</p>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
          <a
            href="/community"
            onClick={(e) => handleRouteClick(e, '/community')}
            className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
          >
            {t.communityLink}
          </a>
          <a
            href="/feeds"
            onClick={(e) => handleRouteClick(e, '/feeds')}
            className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
          >
            {t.feedsLink}
          </a>
          <a
            href="/charter"
            onClick={(e) => handleRouteClick(e, '/charter')}
            className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
          >
            {t.charterLink}
          </a>
          <a
            href="/changelog"
            onClick={(e) => handleRouteClick(e, '/changelog')}
            className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
          >
            Changelog
          </a>
          <a
            href="/report"
            onClick={(e) => handleRouteClick(e, '/report')}
            className="text-slate-700 dark:text-slate-200 font-medium hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap"
          >
            {t.reportLink}
          </a>
          <a
            href="/admin"
            onClick={(e) => handleRouteClick(e, '/admin')}
            className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
          >
            {t.adminLink}
          </a>
          <a
            href="https://vz.gay"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
          >
            {t.portalLink}
          </a>
          <a
            href="https://myaccount.vz.gay"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
          >
            {t.dashboardLink}
          </a>
          <a
            href="https://support.vz.gay"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
          >
            {t.supportLink}
          </a>
          <a
            href="https://search.vz.gay"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
          >
            {t.searchLink}
          </a>
          <a
            href="https://files.vz.gay"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
          >
            {t.filesLink}
          </a>
          <a
            href="https://jajanserver.com"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
          >
            {t.sponsorLink}
          </a>
          <a
            href="http://nabhanrp.me"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
          >
            nabhanrp.me
          </a>
        </div>
      </div>
    </footer>
  );
}
