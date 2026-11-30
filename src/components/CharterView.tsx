import type { MouseEvent } from 'react';
import { ArrowRight, ArrowUpRight, Scale } from 'lucide-react';
import { CHARTER_CLAUSES } from '../data/greenData';
import { UI_COPY, type Language } from '../data/i18n';

interface CharterViewProps {
  lang: Language;
  onNavigate: (to: string) => void;
}

export function CharterView({ lang, onNavigate }: CharterViewProps) {
  const t = UI_COPY[lang].charter;
  const clauses = CHARTER_CLAUSES[lang];

  const handleLink = (e: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <div className="max-w-[920px] mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
      <div className="space-y-2 pb-6 border-b border-slate-200 dark:border-[#232732]">
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          <Scale className="w-4 h-4 shrink-0" />
          <span>green.vz.gay/charter · PT Galeri Langkah Bahagia Yuwana (galbay)</span>
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
          {t.title}
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          {t.subtitle}
        </p>
      </div>

      <div className="space-y-4">
        {clauses.map((clause) => (
          <section
            key={clause.heading}
            className="p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-2"
          >
            <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
              {clause.heading}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {clause.body}
            </p>
          </section>
        ))}
      </div>

      <div className="pt-4 flex flex-wrap items-center gap-3">
        <a
          href="/report"
          onClick={(e) => handleLink(e, '/report')}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 rounded-lg transition-colors"
        >
          <span>{t.backReport}</span>
          <ArrowRight className="w-4 h-4" />
        </a>
        <a
          href="https://vz.gay/legal/terms"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#2A303E] hover:border-emerald-600/60 rounded-lg transition-colors"
        >
          <span>{t.openVzLegal}</span>
          <ArrowUpRight className="w-4 h-4" />
        </a>
      </div>
    </div>
  );
}
