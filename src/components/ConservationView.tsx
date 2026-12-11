import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Award,
  BadgeCheck,
  BookOpen,
  CheckCircle2,
  Compass,
  FileText,
  HeartHandshake,
  Image as ImageIcon,
  ImagePlus,
  Leaf,
  Link2,
  Loader2,
  PenLine,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trees,
  X,
} from 'lucide-react';
import {
  CONSERVATION_SPECIES,
  type ConservationStatus,
  type SpeciesProfile,
} from '../data/greenData';
import { UI_COPY, type Language } from '../data/i18n';
import type { GreenIdentity } from '../hooks/useGreenIdentity';
import {
  createCommunitySpecies,
  createConservationArticle,
  fetchCommunitySpecies,
  fetchConservationArticles,
  fetchConservationPledges,
  submitConservationPledge,
  uploadEvidencePhoto,
  type CommunitySpeciesItem,
  type ConservationArticle,
} from '../lib/api';
import {
  COMPRESSION_PRESETS,
  compressImageForUpload,
  formatBytes,
  type CompressionPreset,
  type CompressionResult,
} from '../lib/imageCompression';
import { NestedComments } from './NestedComments';
import { PledgeBadgeModal } from './PledgeBadgeModal';
import { TurnstileWidget } from './TurnstileWidget';

interface ConservationViewProps {
  lang: Language;
  identity: GreenIdentity;
  getAccessToken: () => Promise<string>;
  onOpenSsoModal: () => void;
}

type FilterOption = 'all' | ConservationStatus;
type ComposerTab = 'article' | 'species';
type MediaMode = 'none' | 'url' | 'r2';

function mapCommunitySpeciesToProfile(item: CommunitySpeciesItem): SpeciesProfile {
  const tone: SpeciesProfile['accentTone'] =
    item.status === 'CR'
      ? 'rose'
      : item.status === 'EN' || item.status === 'VU'
        ? 'amber'
        : 'emerald';

  return {
    id: item.id,
    scientificName: item.scientificName,
    status: item.status,
    basePledges: 1,
    image: item.imageUrl || undefined,
    accentTone: tone,
    isCommunity: true,
    authorName: item.authorName,
    sourceUrl: item.sourceUrl,
    createdAt: item.createdAt,
    name: { id: item.commonName, en: item.commonName },
    region: { id: item.region, en: item.region },
    population: {
      id: item.population || 'Kontribusi anggota komunitas',
      en: item.population || 'Community member contribution',
    },
    summary: { id: item.summary, en: item.summary },
    threats: { id: item.threats, en: item.threats },
    protectionSteps: { id: item.protectionSteps, en: item.protectionSteps },
  };
}

export function ConservationView({
  lang,
  identity,
  getAccessToken,
  onOpenSsoModal,
}: ConservationViewProps) {
  const t = UI_COPY[lang].conservation;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterOption>('all');
  const [selectedSpecies, setSelectedSpecies] = useState<SpeciesProfile | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<ConservationArticle | null>(null);

  const [pledgeCounts, setPledgeCounts] = useState<Record<string, number>>({});
  const [myPledges, setMyPledges] = useState<string[]>([]);
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  const [communitySpecies, setCommunitySpecies] = useState<CommunitySpeciesItem[]>([]);
  const [articles, setArticles] = useState<ConservationArticle[]>([]);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  // Composer & Pledge Badge Modal state
  const [composerOpen, setComposerOpen] = useState(false);
  const [badgeModalOpen, setBadgeModalOpen] = useState(false);
  const [composerTab, setComposerTab] = useState<ComposerTab>('article');
  const [mediaMode, setMediaMode] = useState<MediaMode>('none');
  const [compressionPreset, setCompressionPreset] = useState<CompressionPreset>('webp_standard');
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [r2UploadedUrl, setR2UploadedUrl] = useState('');
  const [r2CompressionInfo, setR2CompressionInfo] = useState<CompressionResult | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);

  // Article form fields
  const [articleTitle, setArticleTitle] = useState('');
  const [articleSpeciesTag, setArticleSpeciesTag] = useState('');
  const [articleCategory, setArticleCategory] = useState('edukasi');
  const [articleSummary, setArticleSummary] = useState('');
  const [articleContent, setArticleContent] = useState('');
  const [articleSourceUrl, setArticleSourceUrl] = useState('');

  // Community Species form fields
  const [spCommonName, setSpCommonName] = useState('');
  const [spScientificName, setSpScientificName] = useState('');
  const [spStatus, setSpStatus] = useState<ConservationStatus>('EN');
  const [spRegion, setSpRegion] = useState('');
  const [spPopulation, setSpPopulation] = useState('');
  const [spSummary, setSpSummary] = useState('');
  const [spThreatsText, setSpThreatsText] = useState('');
  const [spStepsText, setSpStepsText] = useState('');
  const [spSourceUrl, setSpSourceUrl] = useState('');

  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [submittingContribution, setSubmittingContribution] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const token = identity.mode === 'sso' ? await getAccessToken().catch(() => '') : undefined;
      const [pledges, commSpecies, artList] = await Promise.all([
        fetchConservationPledges(identity.actorKey, token || undefined).catch(() => ({
          counts: {},
          myPledges: [],
        })),
        fetchCommunitySpecies().catch(() => []),
        fetchConservationArticles().catch(() => []),
      ]);
      if (!active) return;
      setPledgeCounts(pledges.counts || {});
      setMyPledges(pledges.myPledges || []);
      setCommunitySpecies(commSpecies);
      setArticles(artList);
    };
    void load();
    return () => {
      active = false;
    };
  }, [getAccessToken, identity.actorKey, identity.mode]);

  const allSpecies = useMemo(() => {
    const mapped = communitySpecies.map(mapCommunitySpeciesToProfile);
    return [...mapped, ...CONSERVATION_SPECIES];
  }, [communitySpecies]);

  const pledgedSpeciesProfiles = useMemo(
    () => allSpecies.filter((sp) => myPledges.includes(sp.id)),
    [allSpecies, myPledges]
  );

  const filteredSpecies = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allSpecies.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = [
        item.name[lang],
        item.scientificName,
        item.region[lang],
        item.summary[lang],
        item.authorName || '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [allSpecies, lang, query, statusFilter]);

  const filteredArticles = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return articles;
    return articles.filter((a) =>
      `${a.title} ${a.summary} ${a.speciesTag} ${a.category} ${a.authorName}`
        .toLowerCase()
        .includes(q)
    );
  }, [articles, query]);

  const handlePledge = async (speciesId: string) => {
    if (myPledges.includes(speciesId) || submittingId) return;
    setSubmittingId(speciesId);
    try {
      const token = identity.mode === 'sso' ? await getAccessToken().catch(() => '') : undefined;
      const res = await submitConservationPledge(
        {
          speciesId,
          actorKey: identity.actorKey,
          supporterName: identity.displayName,
        },
        token || undefined
      );
      setMyPledges((prev) => (prev.includes(speciesId) ? prev : [...prev, speciesId]));
      if (!res.alreadyPledged) {
        setPledgeCounts((prev) => ({
          ...prev,
          [speciesId]: (prev[speciesId] || 0) + 1,
        }));
      }
    } catch {
      // Keep UI responsive
    } finally {
      setSubmittingId(null);
    }
  };

  const resetComposer = () => {
    setMediaMode('none');
    setImageUrlInput('');
    setR2UploadedUrl('');
    setR2CompressionInfo(null);
    setMediaError(null);
    setComposerError(null);
    setArticleTitle('');
    setArticleSpeciesTag('');
    setArticleSummary('');
    setArticleContent('');
    setArticleSourceUrl('');
    setSpCommonName('');
    setSpScientificName('');
    setSpStatus('EN');
    setSpRegion('');
    setSpPopulation('');
    setSpSummary('');
    setSpThreatsText('');
    setSpStepsText('');
    setSpSourceUrl('');
    setTurnstileReset((n) => n + 1);
  };

  const handleMediaFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;
    e.target.value = '';
    setMediaError(null);

    const lower = rawFile.name.toLowerCase();
    const supported =
      ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/jxl'].includes(rawFile.type) ||
      lower.endsWith('.avif') ||
      lower.endsWith('.jxl');
    if (!supported) {
      setMediaError(
        lang === 'id'
          ? 'Format gambar harus JPG, PNG, WebP, AVIF, atau JPEG XL (JXL).'
          : 'Image must be JPG, PNG, WebP, AVIF, or JPEG XL (JXL).'
      );
      return;
    }

    if (rawFile.size > 12 * 1024 * 1024) {
      setMediaError(
        lang === 'id'
          ? 'Ukuran file mentah terlalu besar (maks. 12 MB sebelum kompresi).'
          : 'Raw file is too large (max 12 MB before compression).'
      );
      return;
    }

    setUploadingMedia(true);
    try {
      const compressed = await compressImageForUpload(rawFile, compressionPreset);
      if (compressed.file.size > 5 * 1024 * 1024) {
        throw new Error(
          lang === 'id'
            ? 'Hasil kompresi masih melebihi batas 5 MB. Coba preset WebP Standar atau AVIF.'
            : 'Compressed image still exceeds 5 MB. Try WebP Standard or AVIF.'
        );
      }
      const uploaded = await uploadEvidencePhoto(compressed.file);
      setR2UploadedUrl(uploaded.url);
      setR2CompressionInfo(compressed);
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploadingMedia(false);
    }
  };

  const resolveSelectedImageUrl = (): string => {
    if (mediaMode === 'url') return imageUrlInput.trim();
    if (mediaMode === 'r2') return r2UploadedUrl.trim();
    return '';
  };

  const handleSubmitContribution = async (e: FormEvent) => {
    e.preventDefault();
    setComposerError(null);

    if (identity.mode !== 'sso') {
      setComposerError(
        lang === 'id'
          ? 'Silakan masuk menggunakan Akun VZ terlebih dahulu.'
          : 'Please sign in with your VZ Account first.'
      );
      return;
    }

    if (!turnstileToken) {
      setComposerError(
        lang === 'id'
          ? 'Selesaikan verifikasi keamanan terlebih dahulu.'
          : 'Please complete the security verification first.'
      );
      return;
    }

    const finalImageUrl = resolveSelectedImageUrl();
    if (mediaMode === 'url' && finalImageUrl && !finalImageUrl.startsWith('https://')) {
      setComposerError(
        lang === 'id'
          ? 'URL gambar eksternal wajib diawali https://'
          : 'External image URL must start with https://'
      );
      return;
    }

    setSubmittingContribution(true);
    try {
      const accessToken = await getAccessToken().catch(() => '');
      if (composerTab === 'article') {
        const created = await createConservationArticle(
          {
            title: articleTitle,
            speciesTag: articleSpeciesTag,
            category: articleCategory,
            summary: articleSummary,
            content: articleContent,
            imageUrl: finalImageUrl,
            sourceUrl: articleSourceUrl.trim(),
            actorKey: identity.actorKey,
            actorType: 'sso',
            authorName: `@${identity.ssoUsername}`,
            authorAvatar: identity.avatarUrl || '',
            turnstileToken,
          },
          accessToken || undefined
        );
        setArticles((prev) => [created, ...prev]);
        setSuccessBanner(
          lang === 'id'
            ? 'Artikel konservasi Anda berhasil diterbitkan ke halaman Konservasi.'
            : 'Your conservation article has been published.'
        );
      } else {
        const threats = spThreatsText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean);
        const steps = spStepsText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean);

        const created = await createCommunitySpecies(
          {
            commonName: spCommonName,
            scientificName: spScientificName,
            status: spStatus,
            region: spRegion,
            population: spPopulation,
            summary: spSummary,
            threats: threats.length > 0 ? threats : [lang === 'id' ? 'Perubahan habitat alami' : 'Natural habitat degradation'],
            protectionSteps:
              steps.length > 0
                ? steps
                : [lang === 'id' ? 'Dukung perlindungan habitat lokal dan edukasi publik' : 'Support local habitat conservation and public literacy'],
            imageUrl: finalImageUrl,
            sourceUrl: spSourceUrl.trim(),
            actorKey: identity.actorKey,
            actorType: 'sso',
            authorName: `@${identity.ssoUsername}`,
            turnstileToken,
          },
          accessToken || undefined
        );
        setCommunitySpecies((prev) => [created, ...prev]);
        setSuccessBanner(
          lang === 'id'
            ? `Profil spesies "${created.commonName}" berhasil ditambahkan ke katalog Konservasi.`
            : `Species profile "${created.commonName}" has been added to the Conservation catalog.`
        );
      }

      resetComposer();
      setComposerOpen(false);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Failed to publish');
    } finally {
      setSubmittingContribution(false);
    }
  };

  const getStatusTextClass = (status: ConservationStatus) => {
    if (status === 'CR') return 'text-rose-700 dark:text-rose-400';
    if (status === 'EN') return 'text-amber-700 dark:text-amber-400';
    if (status === 'VU') return 'text-amber-600 dark:text-amber-300';
    return 'text-emerald-700 dark:text-emerald-400';
  };

  const getVisualGradient = (tone: SpeciesProfile['accentTone']) => {
    if (tone === 'rose') return 'from-rose-950 via-slate-900 to-emerald-950';
    if (tone === 'amber') return 'from-amber-950 via-stone-900 to-emerald-950';
    if (tone === 'teal') return 'from-teal-950 via-slate-900 to-emerald-950';
    return 'from-emerald-950 via-slate-900 to-teal-950';
  };

  const filterButtons: { id: FilterOption; label: string }[] = [
    { id: 'all', label: t.filters.all },
    { id: 'CR', label: t.filters.CR },
    { id: 'EN', label: t.filters.EN },
    { id: 'VU', label: t.filters.VU },
    { id: 'KEY_HABITAT', label: t.filters.KEY_HABITAT },
  ];

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-10">
      {/* Header + SSO Contribution Action */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-3xl">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
            {t.title}
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            {t.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {pledgedSpeciesProfiles.length > 0 && (
            <button
              type="button"
              onClick={() => setBadgeModalOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 hover:border-emerald-500 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Award className="w-4 h-4" />
              <span>
                {lang === 'id'
                  ? `Kartu Ikrar (${pledgedSpeciesProfiles.length})`
                  : `Pledge Card (${pledgedSpeciesProfiles.length})`}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setComposerError(null);
              setComposerOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 dark:text-slate-950 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t.contributeButton}</span>
          </button>
        </div>
      </div>

      {successBanner && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 flex items-center justify-between gap-3 text-xs sm:text-sm text-emerald-800 dark:text-emerald-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessBanner(null)}
            className="text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
          >
            {t.closeModal}
          </button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-[#232732]">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#151922] border border-slate-200/80 dark:border-[#232732]">
          {filterButtons.map((btn) => {
            const active = statusFilter === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setStatusFilter(btn.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#242A37] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-white dark:bg-[#13161C] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-600"
          />
        </div>
      </div>

      {/* Species Catalog Grid */}
      {filteredSpecies.length === 0 ? (
        <div className="p-10 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] text-center text-sm text-slate-500 dark:text-slate-400">
          {t.emptySearch}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredSpecies.map((sp) => {
            const totalPledges = sp.basePledges + (pledgeCounts[sp.id] || 0);
            const isPledged = myPledges.includes(sp.id);
            const showImage = Boolean(sp.image && !brokenImages[sp.id]);

            return (
              <article
                key={sp.id}
                className="rounded-xl overflow-hidden bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] flex flex-col justify-between"
              >
                <div>
                  {showImage ? (
                    <div className="aspect-4/3 bg-slate-100 dark:bg-[#1A1F29] overflow-hidden">
                      <img
                        src={sp.image}
                        alt={sp.name[lang]}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [sp.id]: true }))
                        }
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div
                      className={`aspect-4/3 bg-gradient-to-br ${getVisualGradient(sp.accentTone)} p-5 flex flex-col justify-between text-white`}
                    >
                      <div className="flex items-center justify-between text-xs text-white/75 font-mono">
                        <span>{sp.status}</span>
                        <Trees className="w-4 h-4 text-emerald-300" />
                      </div>
                      <div>
                        <p className="text-xs italic text-emerald-200/90">{sp.scientificName}</p>
                        <p className="mt-1 font-display text-lg font-bold leading-snug">
                          {sp.name[lang]}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="p-5">
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                      <span className="italic">{sp.scientificName}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${getStatusTextClass(sp.status)}`}>
                        {t.filters[sp.status]}
                      </span>
                      {sp.isCommunity && sp.authorName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                            {sp.authorName}
                          </span>
                        </>
                      )}
                    </div>

                    <h2 className="mt-1.5 font-display text-lg font-semibold text-slate-900 dark:text-white">
                      {sp.name[lang]}
                    </h2>
                    <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {sp.summary[lang]}
                    </p>
                    <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Compass className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                      <span>{sp.region[lang]}</span>
                    </p>
                  </div>
                </div>

                <div className="px-5 pb-5 pt-3 border-t border-slate-100 dark:border-[#1E232D] space-y-3">
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {totalPledges.toLocaleString()} {t.pledgesLabel}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handlePledge(sp.id)}
                      disabled={isPledged || submittingId === sp.id}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                        isPledged
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                          : 'bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 text-white dark:text-slate-950'
                      }`}
                    >
                      {isPledged ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <HeartHandshake className="w-3.5 h-3.5" />
                      )}
                      <span>{isPledged ? t.pledgedButton : t.pledgeButton}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedSpecies(sp)}
                      className="px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#2A303E] hover:border-emerald-600/60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {t.detailButton}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Community SSO Conservation Articles Section */}
      <section className="pt-8 border-t border-slate-200 dark:border-[#232732] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {t.articlesTitle}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {t.articlesSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setComposerTab('article');
              setComposerError(null);
              setComposerOpen(true);
            }}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer shrink-0"
          >
            <PenLine className="w-4 h-4" />
            <span>{t.writeArticleCta}</span>
          </button>
        </div>

        {filteredArticles.length === 0 ? (
          <div className="p-8 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {t.emptyArticles}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredArticles.map((article) => {
              const showArticleImg = Boolean(
                article.imageUrl && !brokenImages[`art-${article.id}`]
              );
              return (
                <article
                  key={article.id}
                  className="rounded-xl overflow-hidden bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] flex flex-col justify-between"
                >
                  <div>
                    {showArticleImg && (
                      <div className="aspect-16/9 bg-slate-100 dark:bg-[#1A1F29] overflow-hidden">
                        <img
                          src={article.imageUrl}
                          alt={article.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenImages((prev) => ({
                              ...prev,
                              [`art-${article.id}`]: true,
                            }))
                          }
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="p-5 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400 capitalize">
                          {article.category}
                        </span>
                        {article.speciesTag && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{article.speciesTag}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 font-medium">
                          <BadgeCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>{article.authorName}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[11px] tabular-nums">
                          {article.createdAt.slice(0, 10)}
                        </span>
                      </div>

                      <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white leading-snug">
                        {article.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                        {article.summary}
                      </p>
                    </div>
                  </div>

                  <div className="px-5 pb-5 pt-3 border-t border-slate-100 dark:border-[#1E232D] flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedArticle(article)}
                      className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>{t.readArticleButton}</span>
                    </button>

                    {article.sourceUrl && (
                      <a
                        href={article.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      >
                        <span>{t.referenceLabel}</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Species Field Guide Detail Modal + Nested Comments */}
      {selectedSpecies && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedSpecies.name[lang]}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setSelectedSpecies(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] shadow-2xl p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-[#232732]">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                  <span className="italic">{selectedSpecies.scientificName}</span>
                  <span aria-hidden="true">·</span>
                  <span className={`font-semibold ${getStatusTextClass(selectedSpecies.status)}`}>
                    {t.filters[selectedSpecies.status]}
                  </span>
                  {selectedSpecies.isCommunity && selectedSpecies.authorName && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                        {selectedSpecies.authorName}
                      </span>
                    </>
                  )}
                </p>
                <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">
                  {selectedSpecies.name[lang]}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSpecies(null)}
                aria-label={t.closeModal}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedSpecies.image && !brokenImages[selectedSpecies.id] && (
              <div className="aspect-16/9 rounded-lg overflow-hidden bg-slate-100 dark:bg-[#1A1F29]">
                <img
                  src={selectedSpecies.image}
                  alt={selectedSpecies.name[lang]}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {selectedSpecies.summary[lang]}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
              <div className="p-4 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200/80 dark:border-[#232732]">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t.habitatLabel}
                </p>
                <p className="mt-1 font-medium text-slate-900 dark:text-white">
                  {selectedSpecies.region[lang]}
                </p>
              </div>
              <div className="p-4 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200/80 dark:border-[#232732]">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t.populationLabel}
                </p>
                <p className="mt-1 font-medium text-slate-900 dark:text-white">
                  {selectedSpecies.population[lang]}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t.threatsLabel}
              </h3>
              <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-700 dark:text-slate-200">
                {selectedSpecies.threats[lang].map((threat, idx) => (
                  <li key={idx}>{threat}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <Leaf className="w-3.5 h-3.5" />
                <span>{t.howToHelpLabel}</span>
              </h3>
              <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-700 dark:text-slate-200">
                {selectedSpecies.protectionSteps[lang].map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ul>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-[#232732] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handlePledge(selectedSpecies.id)}
                  disabled={myPledges.includes(selectedSpecies.id)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                >
                  <HeartHandshake className="w-4 h-4" />
                  <span>
                    {myPledges.includes(selectedSpecies.id) ? t.pledgedButton : t.pledgeButton}
                  </span>
                </button>
                {selectedSpecies.sourceUrl && (
                  <a
                    href={selectedSpecies.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400"
                  >
                    <span>{t.referenceLabel}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedSpecies(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:underline cursor-pointer"
              >
                {t.closeModal}
              </button>
            </div>

            {/* Facebook 2025/2026-Style Threaded Comments */}
            <NestedComments
              targetType="species"
              targetId={selectedSpecies.id}
              lang={lang}
              identity={identity}
              getAccessToken={getAccessToken}
              onOpenSsoModal={onOpenSsoModal}
            />
          </div>
        </div>
      )}

      {/* Article Reader Modal + Nested Comments */}
      {selectedArticle && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedArticle.title}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setSelectedArticle(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] shadow-2xl p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-[#232732]">
              <div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400 capitalize">
                    {selectedArticle.category}
                  </span>
                  {selectedArticle.speciesTag && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{selectedArticle.speciesTag}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                    <BadgeCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>{selectedArticle.authorName}</span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{selectedArticle.createdAt.slice(0, 10)}</span>
                </div>
                <h2 className="mt-1.5 font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">
                  {selectedArticle.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedArticle(null)}
                aria-label={t.closeModal}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedArticle.imageUrl && !brokenImages[`art-${selectedArticle.id}`] && (
              <div className="aspect-16/9 rounded-lg overflow-hidden bg-slate-100 dark:bg-[#1A1F29]">
                <img
                  src={selectedArticle.imageUrl}
                  alt={selectedArticle.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <p className="text-sm font-medium text-slate-800 dark:text-slate-100 leading-relaxed max-w-[68ch]">
              {selectedArticle.summary}
            </p>

            <div className="space-y-3.5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed max-w-[68ch]">
              {selectedArticle.content
                .split(/\n+/)
                .map((para) => para.trim())
                .filter(Boolean)
                .map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
            </div>

            {selectedArticle.sourceUrl && (
              <div className="pt-2">
                <a
                  href={selectedArticle.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-emerald-700 dark:text-emerald-400 hover:underline break-all"
                >
                  <span>{t.referenceLabel}: {selectedArticle.sourceUrl}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                </a>
              </div>
            )}

            {/* Facebook 2025/2026-Style Threaded Comments */}
            <NestedComments
              targetType="article"
              targetId={selectedArticle.id}
              lang={lang}
              identity={identity}
              getAccessToken={getAccessToken}
              onOpenSsoModal={onOpenSsoModal}
            />
          </div>
        </div>
      )}

      {/* SSO Contribution Composer Modal (Article OR Species Profile + 3 Image Modes + 4-Type R2 Compression) */}
      {composerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.composerTitle}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setComposerOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] shadow-2xl p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-[#232732]">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  {t.composerTitle}
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {t.composerSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                aria-label={t.closeModal}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {identity.mode !== 'sso' ? (
              <div className="p-6 rounded-xl bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200 dark:border-[#232732] space-y-4">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {t.ssoRequiredTitle}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {t.ssoRequiredDesc}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setComposerOpen(false);
                      onOpenSsoModal();
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 rounded-lg cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>{t.ssoRequiredCta}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setComposerOpen(false)}
                    className="px-3 py-2 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                  >
                    {t.closeModal}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitContribution} className="space-y-4">
                {/* Mode Switcher: Article vs Species Profile */}
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-[#171B24] border border-slate-200/80 dark:border-[#242A37]">
                  <button
                    type="button"
                    onClick={() => setComposerTab('article')}
                    className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      composerTab === 'article'
                        ? 'bg-white dark:bg-[#242A37] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{t.tabArticle}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setComposerTab('species')}
                    className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      composerTab === 'species'
                        ? 'bg-white dark:bg-[#242A37] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Trees className="w-3.5 h-3.5" />
                    <span>{t.tabSpecies}</span>
                  </button>
                </div>

                {composerTab === 'article' ? (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {lang === 'id' ? 'Judul Artikel Konservasi' : 'Conservation Article Title'}
                      </label>
                      <input
                        type="text"
                        required
                        minLength={6}
                        maxLength={140}
                        value={articleTitle}
                        onChange={(e) => setArticleTitle(e.target.value)}
                        placeholder={
                          lang === 'id'
                            ? 'Contoh: Panduan Menjaga Koridor Satwa di Lereng Gunung'
                            : 'Example: Field Guide to Protecting Montane Wildlife Corridors'
                        }
                        className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          {lang === 'id' ? 'Kategori' : 'Category'}
                        </label>
                        <select
                          value={articleCategory}
                          onChange={(e) => setArticleCategory(e.target.value)}
                          className="w-full px-3 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                        >
                          <option value="edukasi">
                            {lang === 'id' ? 'Edukasi Konservasi' : 'Conservation Literacy'}
                          </option>
                          <option value="habitat">
                            {lang === 'id' ? 'Restorasi Habitat' : 'Habitat Restoration'}
                          </option>
                          <option value="fauna">
                            {lang === 'id' ? 'Perlindungan Fauna' : 'Wildlife Protection'}
                          </option>
                          <option value="flora">
                            {lang === 'id' ? 'Konservasi Flora' : 'Flora Conservation'}
                          </option>
                          <option value="pesisir">
                            {lang === 'id' ? 'Pesisir & Laut' : 'Coastal & Marine'}
                          </option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          {lang === 'id' ? 'Tag Spesies / Wilayah (Opsional)' : 'Species / Region Tag (Optional)'}
                        </label>
                        <input
                          type="text"
                          maxLength={80}
                          value={articleSpeciesTag}
                          onChange={(e) => setArticleSpeciesTag(e.target.value)}
                          placeholder="Contoh: Jalak Bali · TN Bali Barat"
                          className="w-full px-3 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {lang === 'id' ? 'Ringkasan Singkat' : 'Short Summary'}
                      </label>
                      <textarea
                        rows={2}
                        required
                        minLength={15}
                        maxLength={320}
                        value={articleSummary}
                        onChange={(e) => setArticleSummary(e.target.value)}
                        placeholder={
                          lang === 'id'
                            ? 'Ringkasan 1–2 kalimat yang tampil pada kartu daftar artikel...'
                            : '1–2 sentence overview displayed on the article card...'
                        }
                        className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {lang === 'id' ? 'Isi Artikel Edukasi Lengkap' : 'Full Educational Article Body'}
                      </label>
                      <textarea
                        rows={5}
                        required
                        minLength={40}
                        maxLength={8000}
                        value={articleContent}
                        onChange={(e) => setArticleContent(e.target.value)}
                        placeholder={
                          lang === 'id'
                            ? 'Tulis artikel edukasi konservasi Anda di sini (pisahkan paragraf dengan baris baru)...'
                            : 'Write your conservation guide here (separate paragraphs with new lines)...'
                        }
                        className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {lang === 'id' ? 'Tautan Referensi / Sumber Resmi (Opsional)' : 'Official Reference URL (Optional)'}
                      </label>
                      <input
                        type="url"
                        maxLength={500}
                        value={articleSourceUrl}
                        onChange={(e) => setArticleSourceUrl(e.target.value)}
                        placeholder="https://ksdae.kehutanan.go.id/..."
                        className="w-full px-3.5 py-2 text-sm font-mono rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          {lang === 'id' ? 'Nama Umum Spesies / Habitat' : 'Common Name'}
                        </label>
                        <input
                          type="text"
                          required
                          minLength={3}
                          maxLength={100}
                          value={spCommonName}
                          onChange={(e) => setSpCommonName(e.target.value)}
                          placeholder="Contoh: Cenderawasih Kuning Kecil"
                          className="w-full px-3 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          {lang === 'id' ? 'Nama Ilmiah (Latin)' : 'Scientific Name'}
                        </label>
                        <input
                          type="text"
                          required
                          minLength={3}
                          maxLength={100}
                          value={spScientificName}
                          onChange={(e) => setSpScientificName(e.target.value)}
                          placeholder="Contoh: Paradisaea minor"
                          className="w-full px-3 py-2 text-sm italic rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          {lang === 'id' ? 'Status Konservasi' : 'Conservation Status'}
                        </label>
                        <select
                          value={spStatus}
                          onChange={(e) => setSpStatus(e.target.value as ConservationStatus)}
                          className="w-full px-3 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                        >
                          <option value="CR">{t.filters.CR}</option>
                          <option value="EN">{t.filters.EN}</option>
                          <option value="VU">{t.filters.VU}</option>
                          <option value="KEY_HABITAT">{t.filters.KEY_HABITAT}</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          {lang === 'id' ? 'Sebaran Habitat / Wilayah' : 'Habitat Region'}
                        </label>
                        <input
                          type="text"
                          required
                          minLength={3}
                          maxLength={140}
                          value={spRegion}
                          onChange={(e) => setSpRegion(e.target.value)}
                          placeholder="Contoh: Hutan Dataran Rendah Papua & Kepulauan Yapen"
                          className="w-full px-3 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {lang === 'id' ? 'Estimasi Populasi / Status Hukum' : 'Estimated Population / Legal Status'}
                      </label>
                      <input
                        type="text"
                        maxLength={140}
                        value={spPopulation}
                        onChange={(e) => setSpPopulation(e.target.value)}
                        placeholder="Contoh: Dilindungi penuh P.106/MENLHK · populasi menurun akibat hilangnya pohon sarang"
                        className="w-full px-3 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {lang === 'id' ? 'Ringkasan Ekologis' : 'Ecological Summary'}
                      </label>
                      <textarea
                        rows={3}
                        required
                        minLength={20}
                        maxLength={600}
                        value={spSummary}
                        onChange={(e) => setSpSummary(e.target.value)}
                        placeholder={
                          lang === 'id'
                            ? 'Jelaskan peran ekologis dan keunikan spesies atau habitat ini...'
                            : 'Describe the ecological role and significance of this species or habitat...'
                        }
                        className="w-full px-3.5 py-2 text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          {lang === 'id' ? 'Ancaman Utama (1 poin per baris)' : 'Primary Threats (1 per line)'}
                        </label>
                        <textarea
                          rows={3}
                          value={spThreatsText}
                          onChange={(e) => setSpThreatsText(e.target.value)}
                          placeholder={
                            lang === 'id'
                              ? 'Alih fungsi hutan primer\nPerburuan liar untuk koleksi'
                              : 'Primary forest loss\nIllegal wildlife trapping'
                          }
                          className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          {lang === 'id' ? 'Langkah Perlindungan (1 poin per baris)' : 'Protection Steps (1 per line)'}
                        </label>
                        <textarea
                          rows={3}
                          value={spStepsText}
                          onChange={(e) => setSpStepsText(e.target.value)}
                          placeholder={
                            lang === 'id'
                              ? 'Dukung ekowisata desa adat\nLaporkan perdagangan ilegal via /report'
                              : 'Support community ecotourism\nReport illegal trade via /report'
                          }
                          className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        {lang === 'id' ? 'Tautan Sumber IUCN / KLHK (Opsional)' : 'IUCN / Official Reference URL (Optional)'}
                      </label>
                      <input
                        type="url"
                        maxLength={500}
                        value={spSourceUrl}
                        onChange={(e) => setSpSourceUrl(e.target.value)}
                        placeholder="https://www.iucnredlist.org/..."
                        className="w-full px-3.5 py-2 text-sm font-mono rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                  </>
                )}

                {/* 3 Flexible Media Options: None | HTTPS URL | R2 Upload with 4-Mode Compression */}
                <div className="pt-3 border-t border-slate-200 dark:border-[#232732] space-y-3">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {t.mediaSectionLabel}
                  </label>

                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-[#171B24] border border-slate-200/80 dark:border-[#242A37]">
                    <button
                      type="button"
                      onClick={() => setMediaMode('none')}
                      className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        mediaMode === 'none'
                          ? 'bg-white dark:bg-[#242A37] text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>{t.mediaNone}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMediaMode('url')}
                      className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        mediaMode === 'url'
                          ? 'bg-white dark:bg-[#242A37] text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>{t.mediaUrl}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMediaMode('r2')}
                      className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        mediaMode === 'r2'
                          ? 'bg-white dark:bg-[#242A37] text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>{t.mediaR2}</span>
                    </button>
                  </div>

                  {mediaMode === 'url' && (
                    <div className="space-y-2">
                      <input
                        type="url"
                        maxLength={500}
                        value={imageUrlInput}
                        onChange={(e) => setImageUrlInput(e.target.value)}
                        placeholder="https://upload.wikimedia.org/... atau URL gambar HTTPS lain"
                        className="w-full px-3.5 py-2 text-sm font-mono rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-300 dark:border-[#2A303E] text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                      />
                      {imageUrlInput.trim().startsWith('https://') && (
                        <div className="aspect-16/9 max-h-40 rounded-lg overflow-hidden bg-slate-100 dark:bg-[#1A1F29] border border-slate-200 dark:border-[#242A37]">
                          <img
                            src={imageUrlInput.trim()}
                            alt="Preview"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {mediaMode === 'r2' && (
                    <div className="p-3.5 rounded-lg bg-[#FAFAFA] dark:bg-[#0D1016] border border-slate-200 dark:border-[#232732] space-y-3">
                      <div>
                        <p className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>
                            {lang === 'id'
                              ? 'Mode Kompresi Otomatis Sebelum Unggah Foto'
                              : 'Auto-Compression Preset Before Photo Upload'}
                          </span>
                        </p>
                        <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                          {COMPRESSION_PRESETS.map((preset) => {
                            const active = compressionPreset === preset.id;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => setCompressionPreset(preset.id)}
                                className={`text-left p-2 rounded-lg border transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500 text-slate-900 dark:text-white'
                                    : 'bg-white dark:bg-[#13161C] border-slate-200 dark:border-[#242A37] text-slate-600 dark:text-slate-400 hover:border-slate-300'
                                }`}
                              >
                                <div className="text-xs font-semibold">{preset.label}</div>
                                <div className="text-[10px] opacity-80 leading-tight mt-0.5">
                                  {lang === 'id' ? preset.shortDescId : preset.shortDescEn}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/avif,image/jxl,.avif,.jxl"
                          onChange={handleMediaFileChange}
                          className="hidden"
                        />
                        <button
                          type="button"
                          disabled={uploadingMedia}
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 bg-white dark:bg-[#13161C] border border-slate-300 dark:border-[#2A303E] hover:border-emerald-600 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {uploadingMedia ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <ImagePlus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          )}
                          <span>
                            {uploadingMedia
                              ? lang === 'id'
                                ? 'Mengompresi & Mengunggah...'
                                : 'Compressing & Uploading...'
                              : r2UploadedUrl
                                ? lang === 'id'
                                  ? 'Ganti Foto'
                                  : 'Replace Photo'
                                : lang === 'id'
                                  ? 'Pilih & Kompresi Foto'
                                  : 'Choose & Compress Photo'}
                          </span>
                        </button>

                        {r2CompressionInfo && (
                          <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {r2CompressionInfo.actualLabel} ·{' '}
                            {formatBytes(r2CompressionInfo.originalBytes)} →{' '}
                            {formatBytes(r2CompressionInfo.compressedBytes)}
                            {r2CompressionInfo.savedPercent > 0
                              ? ` (-${r2CompressionInfo.savedPercent}%)`
                              : ''}
                          </span>
                        )}
                      </div>

                      {r2CompressionInfo?.fallbackUsed && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {lang === 'id'
                            ? `Browser ini belum mendukung encoding kanvas ${r2CompressionInfo.requestedPreset.toUpperCase()} langsung, otomatis dikonversi aman ke ${r2CompressionInfo.actualLabel}. File .avif/.jxl siap-pakai tetap diterima langsung.`
                            : `This browser lacks native ${r2CompressionInfo.requestedPreset.toUpperCase()} canvas encoding; automatically encoded to ${r2CompressionInfo.actualLabel}. Pre-encoded .avif/.jxl files are accepted natively.`}
                        </p>
                      )}

                      {mediaError && (
                        <p className="text-xs text-rose-600 dark:text-rose-400">{mediaError}</p>
                      )}

                      {r2UploadedUrl && (
                        <div className="aspect-16/9 max-h-40 rounded-lg overflow-hidden bg-slate-100 dark:bg-[#1A1F29] border border-slate-200 dark:border-[#242A37]">
                          <img
                            src={r2UploadedUrl}
                            alt={lang === 'id' ? 'Pratinjau foto unggahan' : 'Uploaded photo preview'}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <TurnstileWidget
                  lang={lang}
                  action="conservation_contribute"
                  resetSignal={turnstileReset}
                  onTokenChange={setTurnstileToken}
                />

                {composerError && (
                  <div className="flex items-center gap-2 text-xs sm:text-sm text-rose-600 dark:text-rose-400">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{composerError}</span>
                  </div>
                )}

                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setComposerOpen(false)}
                    className="px-4 py-2 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                  >
                    {t.closeModal}
                  </button>
                  <button
                    type="submit"
                    disabled={submittingContribution || uploadingMedia}
                    className="inline-flex items-center gap-2 px-5 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {submittingContribution && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>
                      {submittingContribution
                        ? lang === 'id'
                          ? 'Menerbitkan...'
                          : 'Publishing...'
                        : composerTab === 'article'
                          ? t.publishArticleBtn
                          : t.publishSpeciesBtn}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
      <PledgeBadgeModal
        open={badgeModalOpen}
        lang={lang}
        identity={identity}
        pledgedSpecies={pledgedSpeciesProfiles}
        onClose={() => setBadgeModalOpen(false)}
      />
    </div>
  );
}
