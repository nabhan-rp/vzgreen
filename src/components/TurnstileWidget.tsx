import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react';
import type { Language } from '../data/i18n';

interface TurnstileRenderOptions {
  sitekey: string;
  action?: string;
  theme?: 'light' | 'dark' | 'auto';
  language?: string;
  callback?: (token: string) => void;
  'expired-callback'?: () => void;
  'error-callback'?: () => void;
}

interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const TURNSTILE_SCRIPT_ID = 'cf-turnstile-api-script';
const TURNSTILE_SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const DEFAULT_SITE_KEY = '0x4AAAAAAGWaOorjmzmCqhEP';

function getSiteKey(): string {
  const raw = import.meta.env.VITE_SUPPORT_TURNSTILE_SITE_KEY;
  if (typeof raw === 'string' && raw.trim().length > 0) return raw.trim();
  return DEFAULT_SITE_KEY;
}

interface TurnstileWidgetProps {
  lang: Language;
  action: string;
  resetSignal: number;
  onTokenChange: (token: string) => void;
}

export function TurnstileWidget({
  lang,
  action,
  resetSignal,
  onTokenChange,
}: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [mode, setMode] = useState<'loading' | 'live' | 'preview_fallback'>('loading');
  const [fallbackChecked, setFallbackChecked] = useState(false);

  const isPreviewHost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname.endsWith('.run.app') ||
      window.location.hostname.endsWith('.workers.dev'));

  useEffect(() => {
    setFallbackChecked(false);
    onTokenChange('');

    if (isPreviewHost) {
      setMode('preview_fallback');
      return;
    }

    let cancelled = false;
    const renderWidget = () => {
      if (cancelled || !containerRef.current || !window.turnstile) return;
      if (widgetIdRef.current) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Ignore remove error
        }
        widgetIdRef.current = null;
      }

      const isDark = document.documentElement.classList.contains('dark');
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: getSiteKey(),
        action,
        theme: isDark ? 'dark' : 'light',
        language: lang === 'id' ? 'id' : 'en',
        callback: (token: string) => {
          setMode('live');
          onTokenChange(token);
        },
        'expired-callback': () => {
          onTokenChange('');
        },
        'error-callback': () => {
          setMode('preview_fallback');
        },
      });
      setMode('live');
    };

    if (window.turnstile) {
      renderWidget();
    } else {
      let script = document.getElementById(TURNSTILE_SCRIPT_ID) as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement('script');
        script.id = TURNSTILE_SCRIPT_ID;
        script.src = TURNSTILE_SCRIPT_SRC;
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      script.addEventListener('load', renderWidget);
      script.addEventListener('error', () => {
        if (!cancelled) setMode('preview_fallback');
      });
    }

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Ignore
        }
        widgetIdRef.current = null;
      }
    };
  }, [action, isPreviewHost, lang, onTokenChange, resetSignal]);

  const handleToggleFallback = () => {
    const next = !fallbackChecked;
    setFallbackChecked(next);
    onTokenChange(next ? `preview-local-verified-${Date.now()}` : '');
  };

  if (mode === 'preview_fallback') {
    return (
      <div className="p-3.5 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200 dark:border-[#252B38] flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleToggleFallback}
          aria-pressed={fallbackChecked}
          className="flex items-center gap-3 text-left cursor-pointer group"
        >
          <span
            className={`w-5 h-5 rounded border flex items-center justify-center transition-colors shrink-0 ${
              fallbackChecked
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'bg-white dark:bg-[#141821] border-slate-300 dark:border-[#343C4F] group-hover:border-emerald-600'
            }`}
          >
            {fallbackChecked && <CheckCircle2 className="w-3.5 h-3.5" />}
          </span>
          <div>
            <div className="text-xs sm:text-sm font-medium text-slate-900 dark:text-white">
              {lang === 'id'
                ? 'Verifikasi Manusia (Cloudflare Turnstile · Mode Pratinjau)'
                : 'Human Verification (Cloudflare Turnstile · Preview Mode)'}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'id'
                ? 'Widget Turnstile penuh aktif otomatis pada domain green.vz.gay.'
                : 'Full Turnstile challenge activates automatically on green.vz.gay.'}
            </div>
          </div>
        </button>
        <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div ref={containerRef} className="min-h-[65px]" />
      {mode === 'loading' && (
        <div className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          <span>
            {lang === 'id'
              ? 'Memuat verifikasi Cloudflare Turnstile...'
              : 'Loading Cloudflare Turnstile verification...'}
          </span>
        </div>
      )}
    </div>
  );
}
