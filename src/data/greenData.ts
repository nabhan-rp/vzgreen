export type ConservationStatus = 'CR' | 'EN' | 'VU' | 'KEY_HABITAT';

export interface SpeciesProfile {
  id: string;
  scientificName: string;
  status: ConservationStatus;
  basePledges: number;
  image?: string;
  accentTone: 'emerald' | 'teal' | 'amber' | 'rose';
  name: {
    id: string;
    en: string;
  };
  region: {
    id: string;
    en: string;
  };
  population: {
    id: string;
    en: string;
  };
  summary: {
    id: string;
    en: string;
  };
  threats: {
    id: string[];
    en: string[];
  };
  protectionSteps: {
    id: string[];
    en: string[];
  };
}

export const HERO_CANOPY_IMAGE = '/src/assets/images/vz_green_hero_canopy_1796020427886.jpg';
export const ACTION_REFORESTATION_IMAGE = '/src/assets/images/community_reforestation_action_1796020430420.jpg';

export const CONSERVATION_SPECIES: SpeciesProfile[] = [
  {
    id: 'orangutan-kalimantan',
    scientificName: 'Pongo pygmaeus',
    status: 'CR',
    basePledges: 64,
    image: '/src/assets/images/conservation_orangutan_forest_1796020429048.jpg',
    accentTone: 'emerald',
    name: {
      id: 'Orangutan Kalimantan',
      en: 'Bornean Orangutan',
    },
    region: {
      id: 'Hutan Hujan & Gambut Kalimantan',
      en: 'Borneo Rainforests & Peat Swamps',
    },
    population: {
      id: '± 57.000 individu di alam liar',
      en: '~57,000 individuals in the wild',
    },
    summary: {
      id: 'Kera besar pemencar biji utama di kanopi hutan hujan tropis Kalimantan yang berperan vital menjaga regenerasi alami ribuan pohon hutan.',
      en: 'Keystone arboreal seed-disperser of Borneo’s rainforest canopy, vital to natural regeneration of thousands of native tree species.',
    },
    threats: {
      id: [
        'Fragmentasi koridor hutan akibat pembukaan lahan dan kebakaran gambut',
        'Perburuan liar dan perdagangan bayi satwa secara ilegal',
      ],
      en: [
        'Habitat corridor fragmentation from deforestation and peatland fires',
        'Illegal poaching and wildlife pet trafficking',
      ],
    },
    protectionSteps: {
      id: [
        'Dukung restorasi koridor pohon pakan lokal di kawasan penyangga hutan',
        'Laporkan iklan atau unggahan perdagangan satwa liar melalui /report',
        'Pilih produk bersertifikat bebas deforestasi dan kurangi limbah kertas',
      ],
      en: [
        'Support native fruit-tree corridor restoration in forest buffer zones',
        'Report online wildlife trafficking listings via /report',
        'Choose deforestation-free certified products and cut paper waste',
      ],
    },
  },
  {
    id: 'penyu-hijau',
    scientificName: 'Chelonia mydas',
    status: 'EN',
    basePledges: 51,
    image: '/src/assets/images/conservation_mangrove_reef_1796020429744.jpg',
    accentTone: 'teal',
    name: {
      id: 'Penyu Hijau & Padang Lamun',
      en: 'Green Sea Turtle & Seagrass Beds',
    },
    region: {
      id: 'Pesisir Derawan, Bali, Sukabumi & Laut Nusantara',
      en: 'Derawan, Bali, Sukabumi & Coral Triangle Coasts',
    },
    population: {
      id: 'Menurun > 48% dalam tiga generasi terakhir',
      en: 'Declined > 48% over the past three generations',
    },
    summary: {
      id: 'Penjaga kesehatan padang lamun laut tropis yang membantu penyerapan karbon biru sekaligus menjaga keseimbangan ekosistem terumbu karang.',
      en: 'Marine grazer that keeps tropical seagrass meadows healthy, sustaining blue-carbon storage and coral reef nurseries.',
    },
    threats: {
      id: [
        'Sampah plastik laut yang tertelan karena menyerupai ubur-ubur',
        'Pengambilan telur penyu ilegal dan polusi cahaya di pantai peneluran',
      ],
      en: [
        'Marine plastic debris ingested as jellyfish',
        'Illegal egg harvesting and coastal light pollution on nesting beaches',
      ],
    },
    protectionSteps: {
      id: [
        'Hentikan penggunaan kantong plastik sekali pakai dan sedotan plastik',
        'Ikuti aksi bersih pesisir dan dukung penangkaran semi-alami resmi',
        'Jangan menyentuh atau menyinari penyu saat bertelur di malam hari',
      ],
      en: [
        'Eliminate single-use plastic bags and disposable straws',
        'Join coastal cleanups and support licensed community hatcheries',
        'Keep nesting beaches dark and undisturbed at night',
      ],
    },
  },
  {
    id: 'mangrove-nusantara',
    scientificName: 'Rhizophora mucronata & Avicennia spp.',
    status: 'KEY_HABITAT',
    basePledges: 48,
    image: '/src/assets/images/vz_green_hero_canopy_1796020427886.jpg',
    accentTone: 'emerald',
    name: {
      id: 'Hutan Mangrove Pesisir Nusantara',
      en: 'Archipelagic Coastal Mangrove Forests',
    },
    region: {
      id: 'Pesisir Jawa, Sumatera, Kalimantan & Papua (± 3,3 juta ha)',
      en: 'Java, Sumatra, Borneo & Papua Coastlines (~3.3M ha)',
    },
    population: {
      id: 'Menyimpan karbon hingga 4x lebih padat dari hutan darat',
      en: 'Stores up to 4x more carbon per hectare than terrestrial forests',
    },
    summary: {
      id: 'Benteng alami pencegah abrasi, penyaring polutan pesisir, ruang asuh ikan-kepiting, sekaligus penyerap karbon biru terkuat di planet ini.',
      en: 'Natural coastal barrier against erosion, estuarine bio-filter, marine nursery, and one of Earth’s densest blue-carbon sinks.',
    },
    threats: {
      id: [
        'Konversi lahan pesisir tak berkelanjutan dan reklamasi tanpa sabuk hijau',
        'Tumpukan sampah plastik kiriman sungai yang mencekik akar napas',
      ],
      en: [
        'Unsustainable coastal conversion and reclamation without green belts',
        'Riverborne plastic waste smothering mangrove breathing roots',
      ],
    },
    protectionSteps: {
      id: [
        'Bergabung pada aksi tanam mangrove terpantau di halaman /actions',
        'Pantau kualitas aliran sungai hulu agar tidak membuang limbah ke muara',
      ],
      en: [
        'Join monitored mangrove planting drives on /actions',
        'Protect upstream waterways from household plastic and chemical runoff',
      ],
    },
  },
  {
    id: 'harimau-sumatera',
    scientificName: 'Panthera tigris sumatrae',
    status: 'CR',
    basePledges: 39,
    accentTone: 'rose',
    name: {
      id: 'Harimau Sumatera',
      en: 'Sumatran Tiger',
    },
    region: {
      id: 'Taman Nasional Leuser, Kerinci Seblat & Bukit Barisan',
      en: 'Leuser, Kerinci Seblat & Bukit Barisan Landscapes',
    },
    population: {
      id: 'Diperkirakan < 600 individu tersisa di alam liar',
      en: 'Estimated < 600 individuals remaining in the wild',
    },
    summary: {
      id: 'Satu-satunya subspesies harimau Indonesia yang masih bertahan; predator puncak penyeimbang rantai ekologi hutan dataran rendah dan pegunungan Sumatera.',
      en: 'Indonesia’s last surviving tiger subspecies and apex predator regulating herbivore balance across Sumatran forests.',
    },
    threats: {
      id: [
        'Jerat kawat pemburu liar dan perdagangan bagian tubuh satwa ilegal',
        'Penyempitan habitat yang memicu konflik manusia dan satwa',
      ],
      en: [
        'Wire snares and illegal wildlife parts trafficking',
        'Shrinking forest territory causing human-wildlife conflict',
      ],
    },
    protectionSteps: {
      id: [
        'Tolak keras suvenir, obat, atau konten yang menormalisasi eksploitasi satwa liar',
        'Laporkan indikasi perdagangan bagian tubuh satwa secara rahasia melalui /report',
      ],
      en: [
        'Reject souvenirs, tonics, or media normalizing wildlife exploitation',
        'Report suspected wildlife trade confidentially through /report',
      ],
    },
  },
  {
    id: 'badak-jawa',
    scientificName: 'Rhinoceros sondaicus',
    status: 'CR',
    basePledges: 32,
    accentTone: 'rose',
    name: {
      id: 'Badak Jawa',
      en: 'Javan Rhinoceros',
    },
    region: {
      id: 'Taman Nasional Ujung Kulon, Banten',
      en: 'Ujung Kulon National Park, Banten',
    },
    population: {
      id: '± 76 individu dalam satu populasi terpusat',
      en: '~76 individuals in a single concentrated population',
    },
    summary: {
      id: 'Salah satu mamalia besar paling langka di dunia yang hidup khusus di hutan hujan tropis dataran rendah Semenanjung Ujung Kulon.',
      en: 'One of the rarest large mammals on Earth, surviving exclusively in the lowland tropical forests of Ujung Kulon.',
    },
    threats: {
      id: [
        'Kerentanan populasi tunggal terhadap penyakit dan bencana alam',
        'Invasi tanaman langkap yang mengurangi ketersediaan tumbuhan pakan',
      ],
      en: [
        'Single-habitat vulnerability to disease and natural disasters',
        'Invasive palm growth crowding out native browse plants',
      ],
    },
    protectionSteps: {
      id: [
        'Dukung program perlindungan kawasan konservasi dan habitat kedua yang aman',
        'Sebarkan literasi konservasi akurat bebas hoaks di lingkungan pendidikan',
      ],
      en: [
        'Support protected-area stewardship and second-habitat initiatives',
        'Share accurate conservation literacy across schools and communities',
      ],
    },
  },
  {
    id: 'rafflesia-arnoldii',
    scientificName: 'Rafflesia arnoldii',
    status: 'EN',
    basePledges: 27,
    accentTone: 'amber',
    name: {
      id: 'Padma Raksasa (Rafflesia Arnoldii)',
      en: 'Giant Corpse Lily (Rafflesia Arnoldii)',
    },
    region: {
      id: 'Hutan Hujan Bengkulu, Sumatera Barat & Jambi',
      en: 'Rainforests of Bengkulu, West Sumatra & Jambi',
    },
    population: {
      id: 'Tersebar sangat terbatas · bergantung penuh pada inang Tetrastigma',
      en: 'Highly localized · strictly dependent on Tetrastigma host vines',
    },
    summary: {
      id: 'Flora endemik ikonik dengan bunga tunggal terbesar di dunia yang hanya tumbuh sehat di lantai hutan primer yang lembap dan utuh.',
      en: 'Iconic endemic flora producing the world’s largest single flower, thriving solely on intact, shaded primary rainforest floors.',
    },
    threats: {
      id: [
        'Kerusakan tanaman inang Tetrastigma akibat pembukaan jalan dan kebun',
        'Wisata tak bertanggung jawab yang menginjak kuncup di sekitar bunga mekar',
      ],
      en: [
        'Loss of Tetrastigma host vines from clearing and road expansion',
        'Unregulated tourism trampling fragile buds around blooming sites',
      ],
    },
    protectionSteps: {
      id: [
        'Patuhi jarak aman pengamatan dan jalur pemandu lokal saat ekowisata',
        'Dukung pelestarian hutan primer berbasis desa wisata konservasi',
      ],
      en: [
        'Respect viewing boundaries and certified local guides during ecotourism',
        'Support village-led primary forest conservation programs',
      ],
    },
  },
  {
    id: 'elang-jawa',
    scientificName: 'Nisaetus bartelsi',
    status: 'EN',
    basePledges: 25,
    accentTone: 'amber',
    name: {
      id: 'Elang Jawa',
      en: 'Javan Hawk-Eagle',
    },
    region: {
      id: 'Hutan Pegunungan Pulau Jawa (Halimun, Gede Pangrango, Merapi, Bromo)',
      en: 'Montane Forests of Java (Halimun, Gede Pangrango, Merapi, Bromo)',
    },
    population: {
      id: 'Diperkirakan 300–500 pasangan dewasa',
      en: 'Estimated 300–500 mature pairs',
    },
    summary: {
      id: 'Raptor endemik Pulau Jawa yang menjadi indikator kesehatan hutan pegunungan sekaligus inspirasi lambang negara Garuda.',
      en: 'Endemic Javanese raptor serving as a living indicator of healthy montane forests and the cultural emblem of Indonesia.',
    },
    threats: {
      id: [
        'Perburuan anakan untuk diperdagangkan secara ilegal sebagai hewan peliharaan',
        'Hilangnya pohon tinggi tempat bersarang di lereng pegunungan',
      ],
      en: [
        'Poaching of chicks for illegal captive pet trade',
        'Loss of tall nesting canopy trees along mountain slopes',
      ],
    },
    protectionSteps: {
      id: [
        'Jangan pernah membeli atau memelihara burung pemangsa dilindungi',
        'Laporkan akun atau pasar yang menjual raptor dilindungi via /report',
      ],
      en: [
        'Never buy or keep protected raptors as private pets',
        'Report illegal raptor sellers promptly through /report',
      ],
    },
  },
  {
    id: 'komodo',
    scientificName: 'Varanus komodoensis',
    status: 'EN',
    basePledges: 29,
    accentTone: 'teal',
    name: {
      id: 'Komodo & Sabana Nusa Tenggara',
      en: 'Komodo Dragon & Lesser Sunda Savanna',
    },
    region: {
      id: 'Pulau Komodo, Rinca, Padar, Gili Motang & Pesisir Flores',
      en: 'Komodo, Rinca, Padar, Gili Motang & Flores Coast',
    },
    population: {
      id: '± 3.000–3.400 individu di habitat terbatas',
      en: '~3,000–3,400 individuals in restricted island habitats',
    },
    summary: {
      id: 'Kadal purba terbesar di dunia yang rentan terhadap kenaikan permukaan laut, pemanasan suhu global, dan perburuan satwa mangsa.',
      en: 'Earth’s largest living lizard, increasingly threatened by rising sea levels, warming savannas, and prey depletion.',
    },
    threats: {
      id: [
        'Perubahan iklim yang diproyeksikan menyusutkan > 30% habitat sesuai dalam 45 tahun',
        'Tekanan pembangunan wisata berlebihan dan berkurangnya populasi rusa mangsa',
      ],
      en: [
        'Climate warming projected to shrink > 30% of suitable habitat within 45 years',
        'Over-tourism pressure and poaching of natural prey species',
      ],
    },
    protectionSteps: {
      id: [
        'Tekan emisi karbon pribadi secara konsisten melalui pelacak di /carbon',
        'Dukung ekowisata berdampak rendah yang menghormati zona inti satwa',
      ],
      en: [
        'Consistently reduce personal carbon emissions via the /carbon tracker',
        'Choose low-impact ecotourism that respects wildlife core zones',
      ],
    },
  },
];

// Emission factors grounded in Indonesian & IPCC average lifecycle estimates (kg CO2e per unit)
export const CARBON_FACTORS = {
  motorcyclePerKm: 0.082,
  carPerKm: 0.192,
  transitPerKm: 0.041,
  evPerKm: 0.055,
  electricityPerKwh: 0.78, // Indonesian grid avg ~0.78 kg CO2e/kWh
  acPerHour: 0.62,
  diet: {
    plant: 1.8,
    flexitarian: 3.4,
    high_meat: 6.2,
  },
  plasticItem: 0.085,
  compostCredit: 0.4,
  dailySustainableTargetKg: 6.5,
} as const;

export const CHARTER_CLAUSES = {
  id: [
    {
      heading: '1. Perluasan Kebijakan Non-Kekerasan TLD .gay untuk Seluruh Makhluk Hidup',
      body: 'Registri TLD .gay melarang keras ujaran kebencian, pelecehan, dan kekerasan terhadap sesama manusia. Melalui VZ Green (green.vz.gay), PT Galeri Langkah Bahagia Yuwana (galbay) secara resmi memperluas komitmen etis tersebut agar mencakup seluruh makhluk hidup: hewan peliharaan, satwa liar, flora dilindungi, serta integritas ekosistem tempat mereka bernaung.',
    },
    {
      heading: '2. Nol Toleransi terhadap Kekejaman Hewan & Perdagangan Satwa Ilegal',
      body: 'Seluruh subdomain *.vz.gay dilarang menerbitkan, mendistribusikan, mempromosikan, atau memfasilitasi konten penyiksaan hewan (animal cruelty), adu satwa, perdagangan ilegal spesies dilindungi (CITES/KLHK), maupun hasutan perusakan hutan dan pencemaran lingkungan.',
    },
    {
      heading: '3. Transparansi Data & Arsitektur Cloudflare Workers',
      body: 'VZ Green berjalan 100% di atas Cloudflare Workers dengan Static Assets, D1 Database untuk pencatatan karbon, aksi hijau, dan tiket laporan, KV untuk cache publik ringan, serta R2 untuk penyimpanan bukti foto terisolasi. Pengguna tamu dapat menggunakan layanan tanpa wajib membuat akun, sementara laporan anonim tidak menyimpan informasi kontak pelapor.',
    },
    {
      heading: '4. Perlindungan Bukti Foto & Verifikasi Anti-Spam',
      body: 'Setiap bukti foto yang diunggah pada kanal /report divalidasi secara ketat di server Worker berdasarkan tanda tangan biner gambar (hanya JPEG, PNG, WebP ≤ 5 MB) dan disajikan dalam mode sandbox aman. Seluruh pengiriman publik dilindungi Cloudflare Turnstile tanpa pelacak iklan pihak ketiga.',
    },
  ],
  en: [
    {
      heading: '1. Expanding the .gay TLD Non-Violence Standard to All Living Beings',
      body: 'The .gay TLD registry strictly prohibits hate speech, harassment, and violence against people. Through VZ Green (green.vz.gay), PT Galeri Langkah Bahagia Yuwana (galbay) formally extends this ethical commitment to protect all living beings—companion animals, wild fauna, endangered flora, and the habitats they depend on.',
    },
    {
      heading: '2. Zero Tolerance for Animal Cruelty & Illegal Wildlife Trade',
      body: 'All *.vz.gay subdomains strictly forbid hosting, linking, or facilitating animal cruelty content, staged animal fighting, illegal trade of protected flora/fauna (CITES/national conservation laws), or incitement of ecological destruction.',
    },
    {
      heading: '3. Data Minimization & Cloudflare Workers Architecture',
      body: 'VZ Green runs end-to-end on Cloudflare Workers with Static Assets, D1 for carbon logs, community actions, and incident reports, KV for low-latency public caching, and R2 for isolated photo evidence storage. Guests can participate immediately without registration, and anonymous reports store zero personal contact details.',
    },
    {
      heading: '4. Photo Evidence Hardening & Turnstile Protection',
      body: 'Every uploaded photo on /report is strictly inspected server-side by binary magic bytes (JPEG, PNG, WebP ≤ 5 MB only) and served under strict sandbox headers. Public submissions are protected by Cloudflare Turnstile with zero third-party ad tracking.',
    },
  ],
} as const;
