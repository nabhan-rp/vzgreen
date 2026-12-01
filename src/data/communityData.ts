export type CommunityRoomId =
  | 'umum-hijau'
  | 'konservasi-satwa'
  | 'aksi-lapangan'
  | 'rendah-karbon';

export type CommunityPostCategory =
  | 'field_moment'
  | 'wildlife'
  | 'zero_waste'
  | 'restoration'
  | 'low_carbon';

export type CommunityPinCategory =
  | 'reforestation'
  | 'marine'
  | 'wildlife'
  | 'zero_waste'
  | 'education';

export interface CommunityChatRoomMeta {
  id: CommunityRoomId;
  slug: string;
  name: { id: string; en: string };
  topic: { id: string; en: string };
}

export const COMMUNITY_CHAT_ROOMS: CommunityChatRoomMeta[] = [
  {
    id: 'umum-hijau',
    slug: '#umum-hijau',
    name: { id: 'Lounge Umum Hijau', en: 'General Green Lounge' },
    topic: {
      id: 'Perkenalan relawan, kabar komunitas, dan obrolan santai seputar pelestarian alam.',
      en: 'Volunteer introductions, community announcements, and everyday conservation chat.',
    },
  },
  {
    id: 'konservasi-satwa',
    slug: '#konservasi-satwa',
    name: { id: 'Konservasi & Satwa', en: 'Wildlife & Habitats' },
    topic: {
      id: 'Diskusi flora-fauna dilindungi, habitat kunci Nusantara, dan laporan pelanggaran satwa.',
      en: 'Protected species updates, Indonesian key habitats, and wildlife welfare watch.',
    },
  },
  {
    id: 'aksi-lapangan',
    slug: '#aksi-lapangan',
    name: { id: 'Koordinasi Aksi Lapangan', en: 'Field Action Coordination' },
    topic: {
      id: 'Koordinasi tanam mangrove, bersih sungai/pantai, dan logistik relawan antarwilayah.',
      en: 'Mangrove planting, river/coastal cleanups, and cross-region volunteer logistics.',
    },
  },
  {
    id: 'rendah-karbon',
    slug: '#rendah-karbon',
    name: { id: 'Gaya Hidup Rendah Karbon', en: 'Low-Carbon Living' },
    topic: {
      id: 'Tips hemat listrik, transportasi publik, kompos rumahan, dan tantangan harian CO2e.',
      en: 'Energy saving tips, public transit commuting, home composting, and CO2e challenges.',
    },
  },
];

export const ECO_ROLE_OPTIONS = [
  { id: 'Penjaga Hutan', label: { id: 'Penjaga Hutan', en: 'Forest Steward' } },
  { id: 'Aktivis Pesisir', label: { id: 'Aktivis Pesisir', en: 'Coastal Guardian' } },
  { id: 'Pejuang Rendah Karbon', label: { id: 'Pejuang Rendah Karbon', en: 'Low-Carbon Advocate' } },
  { id: 'Edukator Satwa', label: { id: 'Edukator Satwa', en: 'Wildlife Educator' } },
  { id: 'Relawan Lapangan', label: { id: 'Relawan Lapangan', en: 'Field Volunteer' } },
] as const;

export const POST_CATEGORIES: {
  id: CommunityPostCategory;
  label: { id: string; en: string };
}[] = [
  { id: 'field_moment', label: { id: 'Jurnal Lapangan', en: 'Field Note' } },
  { id: 'wildlife', label: { id: 'Flora & Satwa', en: 'Wildlife & Flora' } },
  { id: 'restoration', label: { id: 'Restorasi & Tanam', en: 'Restoration' } },
  { id: 'zero_waste', label: { id: 'Nol Sampah', en: 'Zero Waste' } },
  { id: 'low_carbon', label: { id: 'Rendah Karbon', en: 'Low Carbon' } },
];

export const PIN_CATEGORIES: {
  id: CommunityPinCategory;
  label: { id: string; en: string };
  color: string;
}[] = [
  { id: 'reforestation', label: { id: 'Penghijauan & Bibit', en: 'Reforestation' }, color: '#10B981' },
  { id: 'marine', label: { id: 'Pesisir & Mangrove', en: 'Coastal & Marine' }, color: '#0EA5E9' },
  { id: 'wildlife', label: { id: 'Perlindungan Satwa', en: 'Wildlife Watch' }, color: '#F59E0B' },
  { id: 'zero_waste', label: { id: 'Kompos & Nol Sampah', en: 'Zero Waste' }, color: '#8B5CF6' },
  { id: 'education', label: { id: 'Literasi & Sekolah', en: 'Eco Literacy' }, color: '#EC4899' },
];

export interface WeeklyEcoChallenge {
  id: string;
  code: string;
  points: number;
  category: CommunityPostCategory;
  title: { id: string; en: string };
  summary: { id: string; en: string };
  verificationHint: { id: string; en: string };
}

export const WEEKLY_ECO_CHALLENGES: WeeklyEcoChallenge[] = [
  {
    id: 'chl-zero-single-use',
    code: '01',
    points: 30,
    category: 'zero_waste',
    title: {
      id: '3 Hari Tanpa Plastik Sekali Pakai',
      en: '3 Days Without Single-Use Plastics',
    },
    summary: {
      id: 'Bawa botol minum, tas kain, dan wadah makan sendiri saat beraktivitas minimal tiga hari minggu ini.',
      en: 'Carry your own tumbler, tote bag, and reusable meal box for at least three days this week.',
    },
    verificationHint: {
      id: 'Tuliskan ringkasan singkat kebiasaan apa yang paling mudah dan menantang untuk Anda.',
      en: 'Share a brief note on what habit was easiest or most challenging.',
    },
  },
  {
    id: 'chl-ac-energy-trim',
    code: '02',
    points: 25,
    category: 'low_carbon',
    title: {
      id: 'Audit Listrik & Atur AC di 25°C',
      en: 'Home Energy Trim & Set AC to 25°C',
    },
    summary: {
      id: 'Cabut perangkat standby dan atur pendingin ruangan minimal 25°C atau ganti dengan ventilasi alami.',
      en: 'Unplug idle standby loads and set air conditioning to 25°C+ or switch to natural ventilation.',
    },
    verificationHint: {
      id: 'Catat perkiraan penghematan jam AC atau kWh harian Anda minggu ini.',
      en: 'Note your estimated AC hours or daily kWh saved this week.',
    },
  },
  {
    id: 'chl-local-biodiversity',
    code: '03',
    points: 35,
    category: 'wildlife',
    title: {
      id: 'Dokumentasi 1 Flora atau Satwa Sekitar',
      en: 'Document 1 Local Flora or Wildlife Sighting',
    },
    summary: {
      id: 'Amati burung lokal, serangga penyerbuk, atau pohon asli di sekitar rumah/taman tanpa mengganggu habitatnya.',
      en: 'Observe a local bird, pollinator, or native tree near your home or park without disturbing its habitat.',
    },
    verificationHint: {
      id: 'Sebutkan nama jenis/ciri flora-fauna dan lokasi umum pengamatan Anda.',
      en: 'Share the species or traits observed and general neighborhood area.',
    },
  },
  {
    id: 'chl-green-commute',
    code: '04',
    points: 30,
    category: 'low_carbon',
    title: {
      id: 'Perjalanan Rendah Emisi (Jalan / Sepeda / KRL)',
      en: 'Low-Emission Commute (Walk / Cycle / Transit)',
    },
    summary: {
      id: 'Ganti minimal dua perjalanan kendaraan pribadi bermotor minggu ini dengan berjalan kaki, bersepeda, atau angkutan umum.',
      en: 'Replace at least two solo motorized trips this week with walking, cycling, or public transit.',
    },
    verificationHint: {
      id: 'Tuliskan rute ringkas atau estimasi jarak (km) yang ditempuh tanpa kendaraan pribadi.',
      en: 'Write your rough route or distance (km) traveled without a private motor vehicle.',
    },
  },
];

export function getCurrentIsoWeekKey(date = new Date()): string {
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export interface IndonesiaProvincePreset {
  name: string;
  lat: number;
  lng: number;
}

export const INDONESIA_PROVINCE_PRESETS: IndonesiaProvincePreset[] = [
  { name: 'Aceh', lat: 4.69, lng: 96.75 },
  { name: 'Sumatera Utara', lat: 2.11, lng: 99.54 },
  { name: 'Sumatera Barat', lat: -0.74, lng: 100.8 },
  { name: 'Riau', lat: 0.29, lng: 101.7 },
  { name: 'Sumatera Selatan', lat: -3.31, lng: 103.91 },
  { name: 'Lampung', lat: -4.55, lng: 105.4 },
  { name: 'DKI Jakarta', lat: -6.2, lng: 106.84 },
  { name: 'Banten', lat: -6.4, lng: 106.06 },
  { name: 'Jawa Barat', lat: -6.91, lng: 107.61 },
  { name: 'Jawa Tengah', lat: -7.15, lng: 110.14 },
  { name: 'DI Yogyakarta', lat: -7.8, lng: 110.36 },
  { name: 'Jawa Timur', lat: -7.53, lng: 112.23 },
  { name: 'Bali', lat: -8.34, lng: 115.09 },
  { name: 'Nusa Tenggara Barat', lat: -8.65, lng: 117.36 },
  { name: 'Nusa Tenggara Timur', lat: -8.65, lng: 121.07 },
  { name: 'Kalimantan Barat', lat: -0.28, lng: 111.47 },
  { name: 'Kalimantan Tengah', lat: -1.68, lng: 113.38 },
  { name: 'Kalimantan Timur', lat: 0.54, lng: 116.42 },
  { name: 'Kalimantan Selatan', lat: -3.09, lng: 115.28 },
  { name: 'Sulawesi Utara', lat: 1.47, lng: 124.84 },
  { name: 'Sulawesi Tengah', lat: -1.43, lng: 121.44 },
  { name: 'Sulawesi Selatan', lat: -3.66, lng: 119.97 },
  { name: 'Maluku', lat: -3.23, lng: 130.14 },
  { name: 'Papua Barat Daya', lat: -0.86, lng: 131.25 },
  { name: 'Papua', lat: -4.27, lng: 138.08 },
];

// Geographic equirectangular projection bounds covering Indonesia (Sabang to Merauke)
export const MAP_BOUNDS = {
  minLng: 94.5,
  maxLng: 141.8,
  minLat: -11.4,
  maxLat: 6.4,
  width: 960,
  height: 370,
};

export function projectGeoToSvg(lat: number, lng: number): { x: number; y: number } {
  const clampedLng = Math.max(MAP_BOUNDS.minLng, Math.min(MAP_BOUNDS.maxLng, lng));
  const clampedLat = Math.max(MAP_BOUNDS.minLat, Math.min(MAP_BOUNDS.maxLat, lat));
  const x =
    ((clampedLng - MAP_BOUNDS.minLng) / (MAP_BOUNDS.maxLng - MAP_BOUNDS.minLng)) *
    MAP_BOUNDS.width;
  const y =
    ((MAP_BOUNDS.maxLat - clampedLat) / (MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat)) *
    MAP_BOUNDS.height;
  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
}

// Clean stylized geographic island polygons projected with the exact same bounds above
const RAW_ISLAND_POLYGONS: { id: string; name: string; coords: [number, number][] }[] = [
  {
    id: 'sumatera',
    name: 'Sumatera',
    coords: [
      [5.55, 95.3],
      [4.2, 98.1],
      [2.1, 100.3],
      [0.6, 102.9],
      [-1.0, 104.2],
      [-3.1, 105.9],
      [-5.9, 105.7],
      [-5.6, 104.4],
      [-3.7, 102.2],
      [-1.2, 100.4],
      [1.8, 98.7],
      [4.0, 96.2],
    ],
  },
  {
    id: 'jawa',
    name: 'Jawa',
    coords: [
      [-6.0, 105.9],
      [-6.2, 108.4],
      [-6.8, 111.5],
      [-7.2, 114.4],
      [-8.6, 114.2],
      [-8.3, 111.2],
      [-7.7, 108.5],
      [-6.9, 105.8],
    ],
  },
  {
    id: 'bali-nt',
    name: 'Bali & Nusa Tenggara',
    coords: [
      [-8.1, 114.6],
      [-8.3, 115.6],
      [-8.8, 115.2],
      [-8.5, 114.5],
    ],
  },
  {
    id: 'lombok-sumbawa',
    name: 'Lombok & Sumbawa',
    coords: [
      [-8.3, 116.1],
      [-8.4, 119.1],
      [-9.0, 118.8],
      [-8.9, 116.1],
    ],
  },
  {
    id: 'flores-timor',
    name: 'Flores & Timor',
    coords: [
      [-8.3, 119.9],
      [-8.2, 123.1],
      [-8.7, 122.9],
      [-8.9, 120.1],
    ],
  },
  {
    id: 'timor-barat',
    name: 'Timor Barat',
    coords: [
      [-9.3, 123.6],
      [-9.0, 125.1],
      [-10.2, 124.2],
      [-10.2, 123.5],
    ],
  },
  {
    id: 'kalimantan',
    name: 'Kalimantan',
    coords: [
      [1.9, 109.0],
      [4.2, 115.3],
      [4.1, 117.9],
      [1.0, 118.8],
      [-1.3, 116.9],
      [-3.9, 116.1],
      [-3.5, 114.4],
      [-3.0, 111.3],
      [-1.5, 109.9],
      [0.3, 109.0],
    ],
  },
  {
    id: 'sulawesi',
    name: 'Sulawesi',
    coords: [
      [1.6, 125.1],
      [1.1, 120.8],
      [-1.4, 119.3],
      [-3.5, 119.0],
      [-5.5, 119.4],
      [-5.5, 120.4],
      [-3.3, 120.4],
      [-4.9, 122.3],
      [-3.6, 122.8],
      [-1.5, 121.6],
      [-0.8, 123.3],
      [0.5, 121.5],
      [0.6, 124.4],
    ],
  },
  {
    id: 'halmahera',
    name: 'Maluku Utara',
    coords: [
      [2.1, 127.9],
      [1.4, 128.7],
      [-0.7, 128.3],
      [-0.2, 127.4],
    ],
  },
  {
    id: 'seram',
    name: 'Maluku',
    coords: [
      [-2.8, 128.0],
      [-3.0, 130.8],
      [-3.8, 130.5],
      [-3.5, 127.9],
    ],
  },
  {
    id: 'papua',
    name: 'Papua',
    coords: [
      [-0.5, 131.0],
      [-0.9, 134.1],
      [-2.4, 136.4],
      [-1.8, 138.8],
      [-2.6, 141.0],
      [-8.5, 141.0],
      [-8.1, 138.7],
      [-5.5, 138.0],
      [-4.2, 134.8],
      [-2.7, 132.2],
      [-1.6, 131.1],
    ],
  },
];

export const INDONESIA_SVG_ISLANDS = RAW_ISLAND_POLYGONS.map((island) => ({
  id: island.id,
  name: island.name,
  points: island.coords
    .map(([lat, lng]) => {
      const { x, y } = projectGeoToSvg(lat, lng);
      return `${x},${y}`;
    })
    .join(' '),
}));
