import { useEffect } from 'react';
import { UI_COPY, type Language } from '../data/i18n';
import type { ParsedRoute } from './usePathRouter';

const SITE_ORIGIN = 'https://green.vz.gay';
const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/og-banner.jpg`;

function upsertMeta(selector: string, attrs: Record<string, string>, content: string) {
  let el = document.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    Object.entries(attrs).forEach(([k, v]) => el!.setAttribute(k, v));
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

/**
 * Synchronizes document <title>, meta description, canonical URL,
 * OpenGraph/Twitter social cards, and robots directives on every SPA route change.
 */
export function useRouteSeo(route: ParsedRoute, lang: Language) {
  useEffect(() => {
    const t = UI_COPY[lang];

    let title =
      lang === 'id'
        ? 'VZ Green (green.vz.gay) — Edukasi Lingkungan, Jejak Karbon & Konservasi'
        : 'VZ Green (green.vz.gay) — Environmental Education, Carbon Tracker & Conservation';
    let description =
      lang === 'id'
        ? 'Layanan edukasi lingkungan hidup, pelacak indeks jejak karbon harian Nusantara, konservasi flora-fauna, portal komunitas aksi hijau, dan pelaporan perlindungan satwa dalam ekosistem vz.gay.'
        : 'Environmental education, daily Indonesian carbon footprint tracker, wildlife conservation catalog, green community portal, and wildlife protection desk in the vz.gay ecosystem.';
    let robotsContent: string | null = 'index, follow, max-image-preview:large, max-snippet:-1';

    if (route.view === 'carbon') {
      title = `${t.carbon.title} — VZ Green`;
      description =
        lang === 'id'
          ? 'Hitung jejak karbon harian Nusantara (transportasi, listrik PLN regional, label emisi pola makan, sampah), pantau CO2 & kualitas udara real-time, dan lihat grafik tren 7h–Lifetime.'
          : 'Calculate daily carbon emissions (transport, regional grid electricity, Nusantara food emissions label, waste), monitor live air quality, and view 7d–Lifetime gap-aware trends.';
    } else if (route.view === 'conservation') {
      title = `${t.conservation.title} — VZ Green`;
      description =
        lang === 'id'
          ? 'Katalog konservasi flora, fauna endemik Indonesia, dan habitat kritis (IUCN), dilengkapi ikrar dukungan, catatan lapangan warga, serta diskusi terstruktur.'
          : 'Indonesian endangered flora, fauna, and critical habitat catalog (IUCN), featuring conservation pledges, field notes, and threaded community discussions.';
    } else if (route.view === 'community') {
      if (route.profileHandle) {
        title = `@${route.profileHandle} · Paspor Hijau — VZ Green`;
        description =
          lang === 'id'
            ? `Profil Paspor Hijau & Link-in-Bio relawan @${route.profileHandle} di Portal Komunitas VZ Green (green.vz.gay).`
            : `Eco-Passport & Link-in-Bio profile for @${route.profileHandle} on the VZ Green Community Portal.`;
        // Defer robots tag for /u/<handle> to PublicProfileView when shareKey or private status applies
        robotsContent = route.profileShareKey ? 'noindex, nofollow' : null;
      } else {
        title = `${t.community.title} — VZ Green`;
        description =
          lang === 'id'
            ? 'Portal Komunitas VZ Green: Linimasa momen alam, Paspor Hijau PNG & Link-in-Bio bervisibilitas 3-tingkat, Lounge obrolan relawan, Peta sebaran aksi Nusantara, dan Tantangan mingguan.'
            : 'VZ Green Community Portal: field moments feed, downloadable Eco-Passport PNG & Link-in-Bio with 3-tier visibility, volunteer chat lounge, action map, and weekly challenges.';
      }
    } else if (route.view === 'actions') {
      title = `${t.actions.title} — VZ Green`;
      description =
        lang === 'id'
          ? 'Temukan dan bergabung dalam aksi reboisasi, penanaman mangrove pesisir, nol sampah, dan perlindungan satwa liar lintas wilayah Indonesia.'
          : 'Discover and join regional reforestation, coastal mangrove restoration, zero-waste, and wildlife conservation volunteer actions across Indonesia.';
    } else if (route.view === 'feeds') {
      title = `${t.feeds.title} — VZ Green`;
      description =
        lang === 'id'
          ? 'Kumpulan berita dan pembaruan resmi konservasi, iklim, dan keanekaragaman hayati dari KLHK, BMKG, IUCN, WWF, Mongabay, dan lembaga internasional.'
          : 'Aggregated official conservation, climate, and biodiversity news feeds from Indonesian ministries and international organizations.';
    } else if (route.view === 'report') {
      title = `${t.report.title} — VZ Green`;
      description =
        lang === 'id'
          ? 'Kanal pelaporan aman & rahasia untuk kekejaman hewan, perdagangan satwa dilindungi, perusakan habitat, pencemaran, atau pelanggaran ekosistem vz.gay.'
          : 'Confidential ecological reporting desk for animal cruelty, illegal wildlife trade, habitat destruction, pollution, and vz.gay ecosystem violations.';
    } else if (route.view === 'charter') {
      title = `${t.charter.title} — VZ Green`;
      description =
        lang === 'id'
          ? 'Piagam Ekologi VZ Green: komitmen perlindungan seluruh makhluk hidup, etika data lingkungan terbuka, dan prinsip tata kelola PT Galeri Langkah Bahagia Yuwana.'
          : 'VZ Green Ecological Charter: institutional commitment to protecting all living beings, open ecological data ethics, and stewardship principles.';
    } else if (route.view === 'changelog') {
      title =
        lang === 'id'
          ? 'Rekam Jejak Pengembangan (Changelog) — VZ Green'
          : 'Development Changelog — VZ Green';
      description =
        lang === 'id'
          ? 'Catatan kronologis rilis VZ Green (green.vz.gay) dari v0.1.0-dev, alpha, hingga beta — mencakup fitur baru, optimasi SEO/SSO, keamanan, dan infrastruktur.'
          : 'Chronological SemVer release history of VZ Green (green.vz.gay) from v0.1.0-dev through alpha and beta milestones.';
    } else if (route.view === 'admin') {
      title = `${t.admin.title} — VZ Green`;
      description =
        lang === 'id'
          ? 'Panel moderasi internal tim VZ Green (akses terbatas Auth0 SSO).'
          : 'VZ Green internal team moderation console (restricted Auth0 SSO access).';
      robotsContent = 'noindex, nofollow';
    }

    const canonicalUrl = `${SITE_ORIGIN}${route.pathname === '/' ? '/' : route.pathname}`;

    document.title = title;
    document.documentElement.lang = lang;

    upsertMeta('meta[name="description"]', { name: 'description' }, description);
    if (robotsContent !== null) {
      upsertMeta('meta[name="robots"]', { name: 'robots' }, robotsContent);
    }

    upsertMeta('meta[property="og:title"]', { property: 'og:title' }, title);
    upsertMeta('meta[property="og:description"]', { property: 'og:description' }, description);
    upsertMeta('meta[property="og:url"]', { property: 'og:url' }, canonicalUrl);
    upsertMeta('meta[property="og:image"]', { property: 'og:image' }, DEFAULT_OG_IMAGE);
    upsertMeta(
      'meta[property="og:image:secure_url"]',
      { property: 'og:image:secure_url' },
      DEFAULT_OG_IMAGE
    );
    upsertMeta('meta[property="og:image:type"]', { property: 'og:image:type' }, 'image/jpeg');
    upsertMeta(
      'meta[property="og:locale"]',
      { property: 'og:locale' },
      lang === 'id' ? 'id_ID' : 'en_US'
    );

    upsertMeta('meta[name="twitter:url"]', { name: 'twitter:url' }, canonicalUrl);
    upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title' }, title);
    upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description' }, description);
    upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image' }, DEFAULT_OG_IMAGE);

    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonical) {
      canonical.href = canonicalUrl;
    }
  }, [lang, route.pathname, route.profileHandle, route.profileShareKey, route.view]);
}
