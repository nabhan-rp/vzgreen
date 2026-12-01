import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowUpRight,
  BadgeCheck,
  Compass,
  Loader2,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import {
  INDONESIA_PROVINCE_PRESETS,
  INDONESIA_SVG_ISLANDS,
  MAP_BOUNDS,
  PIN_CATEGORIES,
  projectGeoToSvg,
  type CommunityPinCategory,
} from '../../data/communityData';
import type { Language } from '../../data/i18n';
import type { GreenIdentity } from '../../hooks/useGreenIdentity';
import {
  createCommunityPin,
  fetchCommunityPins,
  type CommunityMapPin,
  type CommunityProfileRecord,
} from '../../lib/api';
import { TurnstileWidget } from '../TurnstileWidget';

interface ArchipelagoMapDirectoryProps {
  lang: Language;
  identity: GreenIdentity;
  myHandle: string;
  profiles: CommunityProfileRecord[];
  getAccessToken: () => Promise<string>;
  onNavigate: (to: string) => void;
  onOpenSsoModal: () => void;
  onMutated: () => void;
}

export function ArchipelagoMapDirectory({
  lang,
  identity,
  myHandle,
  profiles,
  getAccessToken,
  onNavigate,
  onOpenSsoModal,
  onMutated,
}: ArchipelagoMapDirectoryProps) {
  const [pins, setPins] = useState<CommunityMapPin[]>([]);
  const [loadingPins, setLoadingPins] = useState(true);
  const [filterCat, setFilterCat] = useState<'all' | CommunityPinCategory>('all');
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  // Directory search
  const [memberQuery, setMemberQuery] = useState('');

  // Pin form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<CommunityPinCategory>('reforestation');
  const [province, setProvince] = useState(INDONESIA_PROVINCE_PRESETS[8].name); // Jawa Barat
  const [lat, setLat] = useState(String(INDONESIA_PROVINCE_PRESETS[8].lat));
  const [lng, setLng] = useState(String(INDONESIA_PROVINCE_PRESETS[8].lng));
  const [summary, setSummary] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingPins(true);
    fetchCommunityPins()
      .then((list) => {
        if (!active) return;
        setPins(list);
        if (list.length > 0) setSelectedPinId(list[0].id);
      })
      .finally(() => {
        if (active) setLoadingPins(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredPins = useMemo(() => {
    if (filterCat === 'all') return pins;
    return pins.filter((p) => p.category === filterCat);
  }, [pins, filterCat]);

  const selectedPin = useMemo(
    () => filteredPins.find((p) => p.id === selectedPinId) || filteredPins[0] || null,
    [filteredPins, selectedPinId]
  );

  const filteredProfiles = useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter(
      (p) =>
        p.displayName.toLowerCase().includes(q) ||
        p.handle.toLowerCase().includes(q) ||
        p.region.toLowerCase().includes(q) ||
        p.roleBadge.toLowerCase().includes(q)
    );
  }, [profiles, memberQuery]);

  const handleProvinceChange = (nextProv: string) => {
    setProvince(nextProv);
    const preset = INDONESIA_PROVINCE_PRESETS.find((item) => item.name === nextProv);
    if (preset) {
      setLat(String(preset.lat));
      setLng(String(preset.lng));
    }
  };

  const handleCreatePin = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const numLat = Number(lat);
    const numLng = Number(lng);

    if (title.trim().length < 4 || summary.trim().length < 10) {
      setFormError(
        lang === 'id'
          ? 'Judul aksi minimal 4 karakter dan deskripsi lapangan minimal 10 karakter.'
          : 'Title must be at least 4 characters and summary at least 10 characters.'
      );
      return;
    }
    if (!Number.isFinite(numLat) || !Number.isFinite(numLng)) {
      setFormError(
        lang === 'id' ? 'Koordinat lintang/bujur tidak valid.' : 'Invalid latitude/longitude coordinates.'
      );
      return;
    }
    if (identity.mode === 'guest' && !turnstileToken) {
      setFormError(
        lang === 'id'
          ? 'Pengguna tamu wajib menyelesaikan Cloudflare Turnstile sebelum menambah pin peta.'
          : 'Guests must complete Cloudflare Turnstile before adding a map pin.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const token = identity.mode === 'sso' ? await getAccessToken() : undefined;
      const authorName =
        identity.mode === 'sso'
          ? identity.displayName
          : identity.guestAlias.trim() || 'Tamu Hijau';
      const created = await createCommunityPin(
        {
          actorKey: identity.actorKey,
          authorName,
          authorHandle: myHandle || undefined,
          title: title.trim(),
          category,
          province,
          lat: numLat,
          lng: numLng,
          summary: summary.trim(),
          turnstileToken: identity.mode === 'guest' ? turnstileToken : undefined,
        },
        token
      );
      setPins((prev) => [created, ...prev]);
      setSelectedPinId(created.id);
      setTitle('');
      setSummary('');
      setShowAddForm(false);
      if (identity.mode === 'guest') {
        setTurnstileToken('');
        setTurnstileReset((v) => v + 1);
      }
      onMutated();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : lang === 'id'
            ? 'Gagal menambahkan pin peta.'
            : 'Failed to add map pin.'
      );
      if (identity.mode === 'guest') {
        setTurnstileToken('');
        setTurnstileReset((v) => v + 1);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const getPinColor = (cat: CommunityPinCategory) =>
    PIN_CATEGORIES.find((c) => c.id === cat)?.color || '#10B981';

  const getPinLabel = (cat: CommunityPinCategory) =>
    PIN_CATEGORIES.find((c) => c.id === cat)?.label[lang] || cat;

  return (
    <div className="space-y-8">
      {/* Interactive SVG Archipelago Action Map */}
      <section className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#232732] flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {lang === 'id'
                  ? 'Peta Sebaran Aksi Hijau Nusantara'
                  : 'Indonesia Archipelago Eco-Action Map'}
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'id'
                ? 'Klik titik koordinat untuk melihat detail inisiatif relawan atau tandai aksi di wilayah Anda.'
                : 'Click any coordinate pin to inspect volunteer initiatives or log an action in your region.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            {showAddForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>
              {showAddForm
                ? lang === 'id'
                  ? 'Tutup Form Pin'
                  : 'Close Form'
                : lang === 'id'
                  ? 'Tandai Pin Aksi'
                  : 'Add Action Pin'}
            </span>
          </button>
        </div>

        {/* Category filter bar */}
        <div className="px-5 py-3 border-b border-slate-200 dark:border-[#232732] flex flex-wrap items-center gap-4 text-xs">
          <button
            type="button"
            onClick={() => setFilterCat('all')}
            className={`pb-0.5 font-medium transition-colors cursor-pointer ${
              filterCat === 'all'
                ? 'text-emerald-700 dark:text-emerald-400 border-b-2 border-emerald-600 dark:border-emerald-400'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {lang === 'id' ? 'Semua Titik' : 'All Pins'} ({pins.length})
          </button>
          {PIN_CATEGORIES.map((cat) => {
            const count = pins.filter((p) => p.category === cat.id).length;
            const active = filterCat === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setFilterCat(cat.id)}
                className={`inline-flex items-center gap-1.5 pb-0.5 font-medium transition-colors cursor-pointer ${
                  active
                    ? 'text-slate-900 dark:text-white border-b-2 border-emerald-600 dark:border-emerald-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: cat.color }}
                />
                <span>
                  {cat.label[lang]} ({count})
                </span>
              </button>
            );
          })}
        </div>

        {/* Add Pin Inline Form */}
        {showAddForm && (
          <form
            onSubmit={handleCreatePin}
            className="p-5 border-b border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0D1016] space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {lang === 'id' ? 'Nama Aksi / Lokasi Lapangan' : 'Initiative / Site Title'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    lang === 'id'
                      ? 'Contoh: Bank Bibit Mangrove Pesisir Demak'
                      : 'e.g. Demak Coastal Mangrove Nursery'
                  }
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#252B38] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {lang === 'id' ? 'Kategori Aksi' : 'Action Category'}
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CommunityPinCategory)}
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#252B38] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                >
                  {PIN_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label[lang]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {lang === 'id' ? 'Provinsi (Otomatis isi koordinat)' : 'Province (Auto-fills coordinates)'}
                </label>
                <select
                  value={province}
                  onChange={(e) => handleProvinceChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#252B38] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                >
                  {INDONESIA_PROVINCE_PRESETS.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Latitude
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="-12"
                    max="7"
                    value={lat}
                    onChange={(e) => setLat(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#252B38] font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Longitude
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="94"
                    max="142"
                    value={lng}
                    onChange={(e) => setLng(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#252B38] font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {lang === 'id' ? 'Ringkasan Kegiatan & Dampak' : 'Activity Summary & Impact'}
              </label>
              <textarea
                rows={2}
                required
                maxLength={400}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder={
                  lang === 'id'
                    ? 'Jelaskan jenis aksi, jadwal rutin, atau kebutuhan relawan di lokasi tersebut...'
                    : 'Describe the activity, schedule, or local volunteer needs...'
                }
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#252B38] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
              />
            </div>

            {identity.mode === 'sso' ? (
              <div className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  {lang === 'id'
                    ? 'Akun VZ SSO terverifikasi · Langsung simpan tanpa captcha (+20 poin).'
                    : 'Verified VZ SSO account · Submit directly without captcha (+20 pts).'}
                </span>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    {lang === 'id' ? 'Ditandai oleh' : 'Pinned by'}{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {identity.guestAlias.trim() || 'Tamu Hijau'}
                    </strong>{' '}
                    <span className="font-mono text-amber-700 dark:text-amber-400">
                      --guest · {lang === 'id' ? 'Pengguna Tamu' : 'Guest'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={onOpenSsoModal}
                    className="text-emerald-700 dark:text-emerald-400 hover:underline font-medium cursor-pointer"
                  >
                    {lang === 'id' ? 'Masuk SSO (bebas captcha)' : 'Sign in SSO (no captcha)'}
                  </button>
                </div>
                <TurnstileWidget
                  lang={lang}
                  action="community_pin"
                  resetSignal={turnstileReset}
                  onTokenChange={setTurnstileToken}
                />
              </div>
            )}

            {formError && (
              <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{formError}</p>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting || (identity.mode === 'guest' && !turnstileToken)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 text-white dark:text-slate-950 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <MapPin className="w-3.5 h-3.5" />
                )}
                <span>{lang === 'id' ? 'Simpan ke Peta Nusantara' : 'Save Pin to Map'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Map Canvas + Selected Pin Inspector */}
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-8 p-4 sm:p-5 bg-[#F4F7F5] dark:bg-[#0B0F14] relative">
            {loadingPins ? (
              <div className="h-[260px] flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{lang === 'id' ? 'Memuat sebaran koordinat...' : 'Loading coordinates...'}</span>
              </div>
            ) : (
              <svg
                viewBox={`0 0 ${MAP_BOUNDS.width} ${MAP_BOUNDS.height}`}
                className="w-full h-auto block select-none"
                role="img"
                aria-label={
                  lang === 'id'
                    ? 'Peta geografis sebaran aksi hijau Indonesia'
                    : 'Geographic map of Indonesian green initiatives'
                }
              >
                {/* Equator & subtle graticule grid */}
                {[95, 105, 115, 125, 135].map((meridian) => {
                  const { x } = projectGeoToSvg(0, meridian);
                  return (
                    <line
                      key={meridian}
                      x1={x}
                      y1={0}
                      x2={x}
                      y2={MAP_BOUNDS.height}
                      className="stroke-slate-300/50 dark:stroke-slate-700/40"
                      strokeWidth="1"
                      strokeDasharray="3 4"
                    />
                  );
                })}
                {[5, 0, -5, -10].map((parallel) => {
                  const { y } = projectGeoToSvg(parallel, 110);
                  return (
                    <line
                      key={parallel}
                      x1={0}
                      y1={y}
                      x2={MAP_BOUNDS.width}
                      y2={y}
                      className={
                        parallel === 0
                          ? 'stroke-emerald-500/35'
                          : 'stroke-slate-300/50 dark:stroke-slate-700/40'
                      }
                      strokeWidth={parallel === 0 ? '1.2' : '1'}
                      strokeDasharray={parallel === 0 ? '6 4' : '3 4'}
                    />
                  );
                })}

                {/* Stylized archipelago landmass polygons */}
                {INDONESIA_SVG_ISLANDS.map((island) => (
                  <polygon
                    key={island.id}
                    points={island.points}
                    className="fill-emerald-900/12 dark:fill-emerald-400/12 stroke-emerald-700/40 dark:stroke-emerald-400/35"
                    strokeWidth="1.25"
                    strokeLinejoin="round"
                  />
                ))}

                {/* Interactive action pins */}
                {filteredPins.map((pin) => {
                  const { x, y } = projectGeoToSvg(pin.lat, pin.lng);
                  const isSelected = selectedPin?.id === pin.id;
                  const fill = getPinColor(pin.category);
                  return (
                    <g
                      key={pin.id}
                      transform={`translate(${x}, ${y})`}
                      onClick={() => setSelectedPinId(pin.id)}
                      className="cursor-pointer"
                    >
                      {isSelected && (
                        <circle r="15" fill={fill} opacity="0.22" />
                      )}
                      <circle
                        r={isSelected ? '7.5' : '5.5'}
                        fill={fill}
                        stroke="#ffffff"
                        strokeWidth={isSelected ? '2.2' : '1.5'}
                      />
                    </g>
                  );
                })}
              </svg>
            )}

            <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-slate-500 dark:text-slate-400">
              <span>94.5°E — 141.8°E · KATULISTIWA 0°</span>
              <span>
                {filteredPins.length} {lang === 'id' ? 'titik aktif' : 'active pins'}
              </span>
            </div>
          </div>

          {/* Selected Pin Detail Card */}
          <div className="lg:col-span-4 p-5 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-[#232732] flex flex-col justify-between gap-4">
            {selectedPin ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: getPinColor(selectedPin.category) }}
                  />
                  <span className="font-mono uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    {getPinLabel(selectedPin.category)}
                  </span>
                </div>

                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white leading-snug">
                    {selectedPin.title}
                  </h3>
                  <p className="font-mono text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                    {selectedPin.province} · {selectedPin.lat.toFixed(2)}, {selectedPin.lng.toFixed(2)}
                  </p>
                </div>

                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {selectedPin.summary}
                </p>

                <div className="pt-3 border-t border-slate-100 dark:border-[#1E232D] text-xs space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {selectedPin.authorName}
                    </span>
                    {selectedPin.authorType === 'sso' ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                        <BadgeCheck className="w-3.5 h-3.5" />
                        <span>Akun VZ</span>
                      </span>
                    ) : (
                      <span className="font-mono text-[11px] text-amber-700 dark:text-amber-400">
                        --guest · {lang === 'id' ? 'Pengguna Tamu' : 'Guest'}
                      </span>
                    )}
                  </div>
                  {selectedPin.authorHandle && (
                    <button
                      type="button"
                      onClick={() => onNavigate(`/u/${selectedPin.authorHandle}`)}
                      className="inline-flex items-center gap-1 font-mono text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      <span>/u/{selectedPin.authorHandle}</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'id'
                  ? 'Belum ada titik aksi pada filter ini.'
                  : 'No action pins match this category.'}
              </p>
            )}

            {/* Quick pin switcher list */}
            {filteredPins.length > 1 && (
              <div className="pt-3 border-t border-slate-200 dark:border-[#232732] space-y-1.5 max-h-40 overflow-y-auto">
                <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                  {lang === 'id' ? 'Daftar Titik Wilayah' : 'Regional Pin List'}
                </p>
                {filteredPins.map((pin) => (
                  <button
                    key={pin.id}
                    type="button"
                    onClick={() => setSelectedPinId(pin.id)}
                    className={`w-full text-left px-2.5 py-1.5 rounded text-xs transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      selectedPin?.id === pin.id
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-[#191E28]'
                    }`}
                  >
                    <span className="truncate">{pin.title}</span>
                    <span className="font-mono text-[10px] shrink-0 opacity-75">{pin.province}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Volunteer & Eco-Passport Directory */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {lang === 'id'
                  ? 'Direktori Relawan & Pemegang Paspor Hijau'
                  : 'Volunteer & Eco-Passport Directory'}
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'id'
                ? 'Kunjungi halaman Link-in-Bio publik tiap relawan dan jejaring aksi lokal mereka.'
                : 'Explore public Link-in-Bio pages of volunteers and their local initiatives.'}
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={memberQuery}
              onChange={(e) => setMemberQuery(e.target.value)}
              placeholder={
                lang === 'id'
                  ? 'Cari nama, @handle, peran, kota...'
                  : 'Search name, @handle, role, city...'
              }
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-600"
            />
          </div>
        </div>

        {filteredProfiles.length === 0 ? (
          <div className="p-8 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] text-center text-xs text-slate-500 dark:text-slate-400">
            {lang === 'id'
              ? 'Tidak ada relawan yang cocok dengan pencarian Anda.'
              : 'No volunteers match your search query.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredProfiles.map((member) => (
              <article
                key={member.handle}
                className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-4 flex flex-col justify-between gap-4 hover:border-emerald-500/60 transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                        {member.displayName}
                      </h3>
                      <p className="font-mono text-xs text-slate-500 dark:text-slate-400 truncate">
                        @{member.handle} · {member.passportCode}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                      {member.ecoPoints} pts
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {member.roleBadge}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500 dark:text-slate-400">{member.region}</span>
                  </div>

                  {member.actorType === 'sso' ? (
                    <p className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                      <BadgeCheck className="w-3.5 h-3.5" />
                      <span>{lang === 'id' ? 'Terverifikasi Akun VZ SSO' : 'Verified VZ SSO'}</span>
                    </p>
                  ) : (
                    <p className="font-mono text-[11px] text-amber-700 dark:text-amber-400">
                      --guest · {lang === 'id' ? 'Pengguna Tamu' : 'Guest User'}
                    </p>
                  )}

                  {member.bio && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                      {member.bio}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-[#1E232D] flex items-center justify-between text-xs">
                  <span className="font-mono text-[11px] text-slate-400">
                    {member.links.length} {lang === 'id' ? 'tautan bio' : 'bio links'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate(`/u/${member.handle}`)}
                    className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    <span>{lang === 'id' ? 'Buka Paspor & Bio' : 'Open Passport & Bio'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
