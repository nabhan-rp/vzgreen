import { useEffect, useMemo, useRef, useState } from 'react';
import { Award, Check, Copy, Download, ShieldCheck, X } from 'lucide-react';
import type { SpeciesProfile } from '../data/greenData';
import type { Language } from '../data/i18n';
import type { GreenIdentity } from '../hooks/useGreenIdentity';

interface PledgeBadgeModalProps {
  open: boolean;
  lang: Language;
  identity: GreenIdentity;
  pledgedSpecies: SpeciesProfile[];
  onClose: () => void;
}

export function PledgeBadgeModal({
  open,
  lang,
  identity,
  pledgedSpecies,
  onClose,
}: PledgeBadgeModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [copied, setCopied] = useState(false);

  const tier = useMemo(() => {
    const count = pledgedSpecies.length;
    if (count >= 6) {
      return {
        titleId: 'Pelindung Nusantara',
        titleEn: 'Archipelago Protector',
        subtitleId: 'Lencana Tingkat III · Komitmen Lintas Ekosistem',
        subtitleEn: 'Tier III Badge · Cross-Ecosystem Commitment',
        accent: '#34d399',
      };
    }
    if (count >= 3) {
      return {
        titleId: 'Sahabat Rimba',
        titleEn: 'Forest Ally',
        subtitleId: 'Lencana Tingkat II · Pembela Satwa & Habitat',
        subtitleEn: 'Tier II Badge · Wildlife & Habitat Defender',
        accent: '#10b981',
      };
    }
    return {
      titleId: 'Penjaga Pemula',
      titleEn: 'Emerging Guardian',
      subtitleId: 'Lencana Tingkat I · Langkah Awal Perlindungan',
      subtitleEn: 'Tier I Badge · First Step for Protection',
      accent: '#2dd4bf',
    };
  }, [pledgedSpecies.length]);

  const supporterLabel =
    identity.mode === 'sso' ? `@${identity.ssoUsername}` : identity.displayName || 'Guest';
  const todayStr = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 1200;
    const h = 630;
    canvas.width = w;
    canvas.height = h;

    // Background obsidian + deep emerald wash
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#09110E');
    bg.addColorStop(0.55, '#0F1B16');
    bg.addColorStop(1, '#0B0D11');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle geometric framing border
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(32, 32, w - 64, h - 64);

    // Accent corner highlight
    ctx.fillStyle = tier.accent;
    ctx.fillRect(32, 32, 160, 5);

    // Header brand
    ctx.fillStyle = '#34d399';
    ctx.font = '700 22px system-ui, -apple-system, sans-serif';
    ctx.fillText('VZ GREEN · GREEN.VZ.GAY', 72, 92);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 18px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(todayStr, w - 196, 92);

    // Badge tier
    ctx.fillStyle = '#a7f3d0';
    ctx.font = '600 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(lang === 'id' ? tier.subtitleId : tier.subtitleEn, 72, 164);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 54px system-ui, -apple-system, sans-serif';
    ctx.fillText(lang === 'id' ? tier.titleId : tier.titleEn, 72, 228);

    // Supporter name
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 22px system-ui, -apple-system, sans-serif';
    const pledgedLine =
      lang === 'id'
        ? `Diberikan kepada ${supporterLabel} atas ikrar perlindungan ${pledgedSpecies.length} spesies & habitat.`
        : `Awarded to ${supporterLabel} for pledging to protect ${pledgedSpecies.length} species & habitats.`;
    ctx.fillText(pledgedLine, 72, 282);

    // Divider
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(72, 320);
    ctx.lineTo(w - 72, 320);
    ctx.stroke();

    // Pledged species list (up to 6 shown cleanly)
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 17px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      lang === 'id' ? 'SPESIES & HABITAT YANG DILINDUNGI:' : 'PLEDGED SPECIES & HABITATS:',
      72,
      362
    );

    const visibleSpecies = pledgedSpecies.slice(0, 6);
    visibleSpecies.forEach((sp, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 72 + col * 535;
      const y = 408 + row * 46;

      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(x + 7, y - 6, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 21px system-ui, -apple-system, sans-serif';
      const label = `${sp.name[lang]} (${sp.scientificName})`;
      ctx.fillText(label.length > 44 ? `${label.slice(0, 42)}…` : label, x + 22, y);
    });

    if (pledgedSpecies.length > 6) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 17px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        lang === 'id'
          ? `+ ${pledgedSpecies.length - 6} spesies lainnya tercatat di green.vz.gay/conservation`
          : `+ ${pledgedSpecies.length - 6} more species recorded on green.vz.gay/conservation`,
        72,
        544
      );
    }

    // Footer charter note
    ctx.fillStyle = '#64748b';
    ctx.font = '500 16px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      lang === 'id'
        ? 'Piagam Perlindungan Seluruh Makhluk Hidup · Ekosistem vz.gay · green.vz.gay/conservation'
        : 'All-Beings Protection Charter · vz.gay Ecosystem · green.vz.gay/conservation',
      72,
      574
    );
  }, [lang, open, pledgedSpecies, supporterLabel, tier, todayStr]);

  if (!open) return null;

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `vz-green-ikrar-${todayStr}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handleCopyShareText = async () => {
    const names = pledgedSpecies
      .slice(0, 4)
      .map((s) => s.name[lang])
      .join(', ');
    const shareText =
      lang === 'id'
        ? `Saya (${supporterLabel}) meraih lencana "${tier.titleId}" di VZ Green dengan berikrar melindungi ${pledgedSpecies.length} flora-fauna (${names}${pledgedSpecies.length > 4 ? ', dll.' : ''}). Ikut lindungi makhluk hidup di https://green.vz.gay/conservation`
        : `I (${supporterLabel}) earned the "${tier.titleEn}" badge on VZ Green by pledging to protect ${pledgedSpecies.length} species (${names}${pledgedSpecies.length > 4 ? ', etc.' : ''}). Join us at https://green.vz.gay/conservation`;
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'id' ? 'Kartu & Lencana Ikrar Konservasi' : 'Conservation Pledge Badge Card'}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] shadow-2xl p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-200 dark:border-[#232732]">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <Award className="w-4 h-4" />
              <span>{lang === 'id' ? tier.subtitleId : tier.subtitleEn}</span>
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              {lang === 'id' ? 'Kartu & Lencana Ikrar Konservasi' : 'Conservation Pledge Certificate'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'id' ? 'Tutup' : 'Close'}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* High-res Canvas Preview (1200x630) */}
        <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-[#2A303E] bg-[#0B0D11]">
          <canvas ref={canvasRef} className="w-full h-auto block" />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              {lang === 'id'
                ? 'Dirender langsung di browser (PNG 1200×630 siap bagikan).'
                : 'Rendered locally in your browser (1200×630 PNG ready to share).'}
            </span>
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyShareText}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#2A303E] hover:border-emerald-600/60 rounded-lg transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>
                {copied
                  ? lang === 'id'
                    ? 'Teks Tersalin'
                    : 'Copied'
                  : lang === 'id'
                    ? 'Salin Teks Bagikan'
                    : 'Copy Share Text'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 dark:text-slate-950 rounded-lg transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{lang === 'id' ? 'Unduh Kartu PNG' : 'Download PNG Card'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
