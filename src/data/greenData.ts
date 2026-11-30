import heroCanopyImg from '../assets/images/vz_green_hero_canopy_1796020427886.jpg';
import actionReforestationImg from '../assets/images/community_reforestation_action_1796020430420.jpg';
import orangutanImg from '../assets/images/conservation_orangutan_forest_1796020429048.jpg';
import greenTurtleImg from '../assets/images/conservation_mangrove_reef_1796020429744.jpg';
import sumatranTigerImg from '../assets/images/species_sumatran_tiger_1796026487550.jpg';
import javanRhinoImg from '../assets/images/species_javan_rhino_1796026488231.jpg';
import rafflesiaImg from '../assets/images/species_rafflesia_arnoldii_1796026491026.jpg';
import javanEagleImg from '../assets/images/species_javan_eagle_1796026490573.jpg';
import komodoImg from '../assets/images/species_komodo_dragon_1796026490954.jpg';
import sumatranElephantImg from '../assets/images/species_sumatran_elephant_1796026491381.jpg';
import baliMynaSvg from '../assets/images/species_bali_myna.svg';
import proboscisMonkeySvg from '../assets/images/species_proboscis_monkey.svg';
import blackOrchidSvg from '../assets/images/species_black_orchid.svg';

export type ConservationStatus = 'CR' | 'EN' | 'VU' | 'KEY_HABITAT';

export interface SpeciesProfile {
  id: string;
  scientificName: string;
  status: ConservationStatus;
  basePledges: number;
  image?: string;
  accentTone: 'emerald' | 'teal' | 'amber' | 'rose';
  isCommunity?: boolean;
  authorName?: string;
  sourceUrl?: string;
  createdAt?: string;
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

export interface OfficialPortalItem {
  id: string;
  name: string;
  scope: 'national_gov' | 'national_conservation' | 'international';
  url: string;
  hotline?: string;
  role: {
    id: string;
    en: string;
  };
}

// Static Vite ES imports: di-bundle langsung ke Workers Static Assets (dist/assets/), tanpa memakai kuota R2
export const HERO_CANOPY_IMAGE = heroCanopyImg;
export const ACTION_REFORESTATION_IMAGE = actionReforestationImg;

export const CONSERVATION_SPECIES: SpeciesProfile[] = [
  {
    id: 'orangutan-kalimantan',
    scientificName: 'Pongo pygmaeus',
    status: 'CR',
    basePledges: 64,
    image: orangutanImg,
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
    image: greenTurtleImg,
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
    image: heroCanopyImg,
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
    image: sumatranTigerImg,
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
    image: javanRhinoImg,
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
    image: rafflesiaImg,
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
    image: javanEagleImg,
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
    image: komodoImg,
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
  {
    id: 'gajah-sumatera',
    scientificName: 'Elephas maximus sumatranus',
    status: 'CR',
    basePledges: 36,
    image: sumatranElephantImg,
    accentTone: 'emerald',
    name: {
      id: 'Gajah Sumatera',
      en: 'Sumatran Elephant',
    },
    region: {
      id: 'Taman Nasional Way Kambas, Tesso Nilo, Bukit Barisan & Aceh',
      en: 'Way Kambas, Tesso Nilo, Bukit Barisan & Aceh Forests',
    },
    population: {
      id: 'Diperkirakan 900–1.300 individu di alam liar',
      en: 'Estimated 900–1,300 individuals in the wild',
    },
    summary: {
      id: 'Arsitek ekosistem hutan Sumatera yang membuka jalur cahaya alami dan menyebarkan biji pohon keras lintas puluhan kilometer setiap hari.',
      en: 'Forest ecosystem engineer across Sumatra that opens canopy light corridors and disperses hardwood seeds across tens of kilometers daily.',
    },
    threats: {
      id: [
        'Hilangnya > 69% hutan dataran rendah dalam satu generasi akibat alih fungsi lahan',
        'Perburuan gading ilegal dan konflik mitigasi satwa di tepi perkebunan',
      ],
      en: [
        'Loss of > 69% of lowland forest within one generation from land conversion',
        'Illegal ivory poaching and human-elephant conflict along plantation edges',
      ],
    },
    protectionSteps: {
      id: [
        'Dukung koridor jelajah satwa bebas pagar kawat listrik berbahaya',
        'Laporkan perdagangan gading atau produk bagian tubuh gajah melalui /report',
      ],
      en: [
        'Support safe wildlife roaming corridors free of lethal wire fencing',
        'Report any ivory or elephant-part trade immediately via /report',
      ],
    },
  },
  {
    id: 'jalak-bali',
    scientificName: 'Leucopsar rothschildi',
    status: 'CR',
    basePledges: 31,
    image: baliMynaSvg,
    accentTone: 'teal',
    name: {
      id: 'Jalak Bali (Curik Bali)',
      en: 'Bali Myna',
    },
    region: {
      id: 'Taman Nasional Bali Barat & Pulau Nusa Penida, Bali',
      en: 'West Bali National Park & Nusa Penida Sanctuary, Bali',
    },
    population: {
      id: '± 400–600 individu hasil pemulihan & pelepasliaran terpantau',
      en: '~400–600 wild individuals through monitored reintroduction',
    },
    summary: {
      id: 'Burung kicau endemik berbulu putih bersih dengan topeng biru kobalt ikonik; simbol keberhasilan kolaborasi konservasi desa adat dan taman nasional.',
      en: 'Endemic snow-white songbird with a vivid cobalt-blue eye mask; a flagship emblem of village-led sanctuary conservation in Bali.',
    },
    threats: {
      id: [
        'Perburuan liar untuk pasar burung sangkar ilegal bernilai tinggi',
        'Degradasi hutan musim dataran rendah tempat bersarang alami',
      ],
      en: [
        'Illegal trapping for the high-value caged songbird trade',
        'Degradation of lowland monsoon forest nesting cavities',
      ],
    },
    protectionSteps: {
      id: [
        'Dukung program suaka berbasis desa adat dan wisata pengamatan burung liar',
        'Tolak membeli burung dilindungi tanpa sertifikat penangkaran legal KLHK',
      ],
      en: [
        'Support village-based bird sanctuaries and ethical wild birdwatching',
        'Refuse purchasing protected songbirds lacking official conservation permits',
      ],
    },
  },
  {
    id: 'bekantan-kalimantan',
    scientificName: 'Nasalis larvatus',
    status: 'EN',
    basePledges: 28,
    image: proboscisMonkeySvg,
    accentTone: 'amber',
    name: {
      id: 'Bekantan Kalimantan',
      en: 'Bornean Proboscis Monkey',
    },
    region: {
      id: 'Hutan Mangrove, Rawa Gambut & Tepian Sungai Kalimantan',
      en: 'Riverine, Mangrove & Peat Swamp Forests of Borneo',
    },
    population: {
      id: 'Menurun > 50% dalam 40 tahun terakhir',
      en: 'Declined > 50% over the last 40 years',
    },
    summary: {
      id: 'Primata endemik perenang andal yang bergantung sepenuhnya pada hutan mangrove dan rawa tepi sungai Kalimantan untuk pakan daun muda dan tidur malam.',
      en: 'Endemic river-swimming primate wholly reliant on intact Bornean mangrove and riparian canopies for young foliage and roosting safety.',
    },
    threats: {
      id: [
        'Pengeringan rawa gambut, tambak tak berkelanjutan, dan kebakaran lahan',
        'Pencemaran sungai dan fragmentasi hutan tepi air (riparian)',
      ],
      en: [
        'Peatland drainage, unsustainable aquaculture, and seasonal land fires',
        'River pollution and clearing of vital riparian forest buffers',
      ],
    },
    protectionSteps: {
      id: [
        'Jaga sabuk hijau sempadan sungai dan dukung rehabilitasi gambut Kalimantan',
        'Ikuti kampanye pemulihan mangrove di halaman /actions',
      ],
      en: [
        'Protect riverfront forest buffers and Borneo peatland rewetting programs',
        'Join coastal mangrove rehabilitation initiatives on /actions',
      ],
    },
  },
  {
    id: 'anggrek-hitam-kalimantan',
    scientificName: 'Coelogyne pandurata',
    status: 'EN',
    basePledges: 34,
    image: blackOrchidSvg,
    accentTone: 'emerald',
    name: {
      id: 'Anggrek Hitam Kalimantan',
      en: 'Bornean Black Orchid',
    },
    region: {
      id: 'Cagar Alam Kersik Luway & Hutan Lembap Kalimantan Timur',
      en: 'Kersik Luway Reserve & Humid Lowland Forests of East Kalimantan',
    },
    population: {
      id: 'Dilindungi penuh berdasarkan P.106/MENLHK · populasi alami kian langka',
      en: 'Fully protected under Indonesian law · increasingly scarce in the wild',
    },
    summary: {
      id: 'Flora maskot Kalimantan Timur dengan kelopak hijau limau segar dan lidah bunga (labellum) hitam beludru; indikator kelembapan alami hutan primer tropis.',
      en: 'Iconic East Kalimantan floral emblem featuring luminous lime-green petals and a velvety jet-black lip, thriving in humid primary canopy shade.',
    },
    threats: {
      id: [
        'Pengambilan langsung dari habitat liar untuk koleksi ilegal',
        'Kebakaran hutan dan berkurangnya pohon inang epifit tua',
      ],
      en: [
        'Wild harvesting for illegal ornamental plant collections',
        'Wildfires and loss of mature host trees needed for epiphytic growth',
      ],
    },
    protectionSteps: {
      id: [
        'Beli hanya anggrek hasil kultur jaringan resmi, bukan cabutan alam liar',
        'Dukung konservasi in-situ cagar alam anggrek dan kebun raya daerah',
      ],
      en: [
        'Purchase only lab-propagated orchids rather than wild-harvested specimens',
        'Support in-situ orchid reserves and regional botanical gardens',
      ],
    },
  },
];

// Direktori portal resmi instansi pemerintah RI & organisasi konservasi nasional-internasional
export const OFFICIAL_CONSERVATION_PORTALS: OfficialPortalItem[] = [
  {
    id: 'kemenhut',
    name: 'Kementerian Kehutanan RI',
    scope: 'national_gov',
    url: 'https://www.kehutanan.go.id',
    role: {
      id: 'Kebijakan kehutanan nasional, restorasi gambut, rehabilitasi hutan, dan perhutanan sosial.',
      en: 'Indonesian forestry policy, peatland restoration, forest rehabilitation, and social forestry.',
    },
  },
  {
    id: 'ksdae-bksda',
    name: 'Ditjen KSDAE & Jaringan BKSDA RI',
    scope: 'national_gov',
    url: 'https://ksdae.kehutanan.go.id',
    role: {
      id: 'Konservasi sumber daya alam hayati, taman nasional, cagar alam, dan penanganan satwa liar dilindungi (BKSDA).',
      en: 'Natural resources & ecosystem conservation, national parks, wildlife rescue, and BKSDA regional offices.',
    },
  },
  {
    id: 'kemenlh',
    name: 'Kementerian Lingkungan Hidup RI',
    scope: 'national_gov',
    url: 'https://www.kemenlh.go.id',
    role: {
      id: 'Pengendalian pencemaran, pengelolaan sampah nasional, kualitas udara-air, dan Satu Data LH.',
      en: 'Pollution control, national waste management, air & water quality governance, and open environmental data.',
    },
  },
  {
    id: 'bnpb',
    name: 'BNPB & InaRISK Indonesia',
    scope: 'national_gov',
    url: 'https://www.bnpb.go.id',
    hotline: 'Call Center 117',
    role: {
      id: 'Penanggulangan bencana hidrometeorologi, kebakaran hutan & lahan (karhutla), serta peta risiko InaRISK.',
      en: 'National disaster management, wildfire & flood response, and InaRISK multi-hazard mapping.',
    },
  },
  {
    id: 'basarnas',
    name: 'BASARNAS (SAR Nasional)',
    scope: 'national_gov',
    url: 'https://www.basarnas.go.id',
    hotline: 'Darurat 115',
    role: {
      id: 'Operasi pencarian dan pertolongan darurat di gunung, hutan, pesisir, dan perairan Nusantara.',
      en: 'National search and rescue operations across Indonesian mountains, forests, coastlines, and waters.',
    },
  },
  {
    id: 'bmkg',
    name: 'BMKG (Info Iklim, Cuaca & Gempa)',
    scope: 'national_gov',
    url: 'https://www.bmkg.go.id',
    role: {
      id: 'Peringatan dini cuaca ekstrem, indeks kualitas udara, titik panas karhutla, dan gempa/tsunami real-time.',
      en: 'Real-time severe weather alerts, air-quality monitoring, wildfire hotspots, and seismic/tsunami data.',
    },
  },
  {
    id: 'mongabay-id',
    name: 'Mongabay Indonesia',
    scope: 'national_conservation',
    url: 'https://www.mongabay.co.id',
    role: {
      id: 'Jurnalisme sains lingkungan independen terkait hutan hujan, satwa liar, pesisir, dan masyarakat adat Nusantara.',
      en: 'Independent environmental science reporting covering Indonesian rainforests, wildlife, oceans, and indigenous rights.',
    },
  },
  {
    id: 'wwf-id',
    name: 'WWF Indonesia',
    scope: 'national_conservation',
    url: 'https://www.wwf.id',
    role: {
      id: 'Program konservasi spesies prioritas, laut berkelanjutan, restorasi hutan, dan edukasi publik Indonesia.',
      en: 'Priority wildlife conservation, sustainable marine stewardship, forest restoration, and public literacy.',
    },
  },
  {
    id: 'iucn',
    name: 'IUCN Red List of Threatened Species',
    scope: 'international',
    url: 'https://www.iucnredlist.org',
    role: {
      id: 'Standar ilmiah global untuk status keterancaman flora, fauna, jamur, dan kesehatan ekosistem dunia.',
      en: 'Global scientific authority assessing extinction risk for species and ecosystem health worldwide.',
    },
  },
  {
    id: 'unep',
    name: 'UN Environment Programme (UNEP)',
    scope: 'international',
    url: 'https://www.unep.org',
    role: {
      id: 'Laporan iklim PBB, perjanjian keanekaragaman hayati global, dan inisiatif restorasi ekosistem dunia.',
      en: 'United Nations environmental reports, global biodiversity frameworks, and ecosystem restoration initiatives.',
    },
  },
  {
    id: 'cites',
    name: 'CITES (Perdagangan Satwa & Flora)',
    scope: 'international',
    url: 'https://cites.org',
    role: {
      id: 'Konvensi internasional pengawasan perdagangan satwa dan tumbuhan liar lintas negara agar tidak punah.',
      en: 'International treaty ensuring cross-border trade in wild animals and plants never threatens survival.',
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
      body: 'VZ Green berjalan 100% di atas Cloudflare Workers dengan Static Assets, D1 Database untuk pencatatan karbon, aksi hijau, artikel konservasi, komentar berjenjang, dan tiket laporan, KV untuk cache publik & feed resmi, serta R2 untuk penyimpanan bukti foto terisolasi. Pengguna tamu dapat menggunakan layanan tanpa wajib membuat akun, sementara laporan anonim tidak menyimpan informasi kontak pelapor.',
    },
    {
      heading: '4. Perlindungan Bukti Foto & Verifikasi Anti-Spam',
      body: 'Setiap bukti foto yang diunggah pada kanal /report atau kontribusi komunitas divalidasi secara ketat di server Worker berdasarkan tanda tangan biner gambar (JPEG, PNG, WebP, AVIF, atau JPEG XL ≤ 5 MB) dan disajikan dalam mode sandbox aman. Seluruh pengiriman publik dilindungi Cloudflare Turnstile tanpa pelacak iklan pihak ketiga.',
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
      body: 'VZ Green runs end-to-end on Cloudflare Workers with Static Assets, D1 for carbon logs, community actions, conservation articles, threaded comments, and incident reports, KV for low-latency public caching and official feeds, and R2 for isolated photo evidence storage. Guests can participate immediately without registration, and anonymous reports store zero personal contact details.',
    },
    {
      heading: '4. Photo Evidence Hardening & Turnstile Protection',
      body: 'Every uploaded photo is strictly inspected server-side by binary magic bytes (JPEG, PNG, WebP, AVIF, or JPEG XL ≤ 5 MB) and served under strict sandbox headers. Public submissions are protected by Cloudflare Turnstile with zero third-party ad tracking.',
    },
  ],
} as const;
