export type LocalCategory =
  | "All"
  | "Hill & Mist"
  | "Heritage"
  | "Beach & Coast"
  | "Student Escape"
  | "Spiritual"
  | "Nature & Wild";

export interface LocalPlace {
  id: string;
  name: string;
  stateOrRegion: string;
  category: Exclude<LocalCategory, "All">;
  nearestHub: string;
  nearestCity: string;
  idealDays: number;
  budgetPerDayInr: number;
  bestMonths: string;
  tagline: string;
  lat: number;
  lng: number;
}

export interface CountryLocalPack {
  countryCode: string;
  countryName: string;
  flag: string;
  status: "live" | "coming_soon";
  summary: string;
  places: LocalPlace[];
}

export const LOCAL_CATEGORIES: LocalCategory[] = [
  "All",
  "Student Escape",
  "Hill & Mist",
  "Heritage",
  "Beach & Coast",
  "Spiritual",
  "Nature & Wild",
];

export const COUNTRY_LOCAL_PACKS: CountryLocalPack[] = [
  {
    countryCode: "IN",
    countryName: "India",
    flag: "🇮🇳",
    status: "live",
    summary:
      "First country spotlight: 24 local towns, hills, coastlines & student escapes across India — paired with nearest rail hubs and route comparisons.",
    places: [
      { id: "in-saputara", name: "Saputara", stateOrRegion: "Gujarat", category: "Hill & Mist", nearestHub: "BL", nearestCity: "Surat", idealDays: 2, budgetPerDayInr: 1600, bestMonths: "Jul–Feb", tagline: "Misty Dang plateau with sunrise viewpoints & budget hostels.", lat: 20.5794, lng: 73.7484 },
      { id: "in-diu", name: "Diu Island", stateOrRegion: "Diu (UT)", category: "Beach & Coast", nearestHub: "VRL", nearestCity: "Veraval", idealDays: 2, budgetPerDayInr: 1800, bestMonths: "Oct–Mar", tagline: "Quiet Portuguese fort, seafront cycling & calm beaches.", lat: 20.7144, lng: 70.9874 },
      { id: "in-patan-modhera", name: "Patan & Modhera", stateOrRegion: "Gujarat", category: "Heritage", nearestHub: "ADI", nearestCity: "Ahmedabad", idealDays: 1, budgetPerDayInr: 900, bestMonths: "Oct–Mar", tagline: "Rani ki Vav stepwell & Sun Temple day-trip circuit.", lat: 23.8588, lng: 72.1016 },
      { id: "in-dwarka", name: "Dwarka & Beyt", stateOrRegion: "Gujarat", category: "Spiritual", nearestHub: "DWK", nearestCity: "Rajkot", idealDays: 2, budgetPerDayInr: 1400, bestMonths: "Oct–Mar", tagline: "Arabian Sea temple town with boat ferry & quiet ghats.", lat: 22.2442, lng: 68.9685 },
      { id: "in-mount-abu", name: "Mount Abu", stateOrRegion: "Rajasthan", category: "Student Escape", nearestHub: "ABR", nearestCity: "Ahmedabad", idealDays: 2, budgetPerDayInr: 1500, bestMonths: "Oct–Mar", tagline: "Classic college getaway — Nakki Lake, Toad Rock & Dilwara.", lat: 24.5926, lng: 72.7156 },
      { id: "in-pushkar", name: "Pushkar", stateOrRegion: "Rajasthan", category: "Spiritual", nearestHub: "AII", nearestCity: "Ajmer", idealDays: 2, budgetPerDayInr: 1300, bestMonths: "Oct–Mar", tagline: "Sacred lake town, rooftop cafés & sunset desert dunes.", lat: 26.4897, lng: 74.5511 },
      { id: "in-bundi", name: "Bundi", stateOrRegion: "Rajasthan", category: "Heritage", nearestHub: "KOTA", nearestCity: "Kota", idealDays: 2, budgetPerDayInr: 1200, bestMonths: "Oct–Mar", tagline: "Blue alleys, painted palaces & quiet stepwells near Kota.", lat: 25.4305, lng: 75.6499 },
      { id: "in-kumbhalgarh", name: "Kumbhalgarh", stateOrRegion: "Rajasthan", category: "Heritage", nearestHub: "UDZ", nearestCity: "Udaipur", idealDays: 2, budgetPerDayInr: 1700, bestMonths: "Oct–Feb", tagline: "Massive Aravalli hilltop fort wall & serene forest views.", lat: 25.1489, lng: 73.5875 },
      { id: "in-mcleodganj", name: "McLeod Ganj", stateOrRegion: "Himachal Pradesh", category: "Hill & Mist", nearestHub: "PTKC", nearestCity: "Chandigarh", idealDays: 3, budgetPerDayInr: 1800, bestMonths: "Mar–Jun, Sep–Nov", tagline: "Triund ridge trek, Tibetan bakeries & Dhauladhar panoramas.", lat: 32.2426, lng: 76.3213 },
      { id: "in-kasol", name: "Kasol & Tosh", stateOrRegion: "Himachal Pradesh", category: "Student Escape", nearestHub: "CDG", nearestCity: "Chandigarh", idealDays: 3, budgetPerDayInr: 1700, bestMonths: "Mar–Jun, Oct–Nov", tagline: "Parvati Valley pine trails, riverside hostels & budget cafes.", lat: 32.01, lng: 77.315 },
      { id: "in-spiti", name: "Spiti (Kaza)", stateOrRegion: "Himachal Pradesh", category: "Nature & Wild", nearestHub: "CDG", nearestCity: "Manali", idealDays: 5, budgetPerDayInr: 2800, bestMonths: "Jun–Sep", tagline: "High-altitude monasteries, Key village & starlit skies.", lat: 32.2266, lng: 78.0715 },
      { id: "in-mussoorie", name: "Mussoorie & Landour", stateOrRegion: "Uttarakhand", category: "Hill & Mist", nearestHub: "DDN", nearestCity: "Dehradun", idealDays: 2, budgetPerDayInr: 1900, bestMonths: "Mar–Jun, Sep–Nov", tagline: "Deodar walks, old bakehouses & Himalayan valley overlooks.", lat: 30.4598, lng: 78.0644 },
      { id: "in-nainital", name: "Nainital & Bhimtal", stateOrRegion: "Uttarakhand", category: "Hill & Mist", nearestHub: "KGM", nearestCity: "Delhi", idealDays: 3, budgetPerDayInr: 1800, bestMonths: "Mar–Jun, Oct–Nov", tagline: "Kumaon lake circuit with budget boating & ridge trails.", lat: 29.3919, lng: 79.4542 },
      { id: "in-orchha", name: "Orchha", stateOrRegion: "Madhya Pradesh", category: "Heritage", nearestHub: "VGLJ", nearestCity: "Jhansi", idealDays: 2, budgetPerDayInr: 1200, bestMonths: "Oct–Mar", tagline: "Betwa river cenotaphs & peaceful medieval fort town.", lat: 25.3519, lng: 78.6419 },
      { id: "in-gokarna", name: "Gokarna", stateOrRegion: "Karnataka", category: "Beach & Coast", nearestHub: "GOK", nearestCity: "Goa", idealDays: 3, budgetPerDayInr: 1600, bestMonths: "Oct–Mar", tagline: "Cliffside beach-hop trek from Kudle to Om & Half Moon.", lat: 14.5479, lng: 74.3188 },
      { id: "in-coorg", name: "Coorg (Madikeri)", stateOrRegion: "Karnataka", category: "Nature & Wild", nearestHub: "MYS", nearestCity: "Mysuru", idealDays: 3, budgetPerDayInr: 2200, bestMonths: "Oct–Mar", tagline: "Coffee estate homestays, Abbey Falls & misty viewpoints.", lat: 12.4244, lng: 75.7382 },
      { id: "in-munnar", name: "Munnar", stateOrRegion: "Kerala", category: "Hill & Mist", nearestHub: "AWY", nearestCity: "Kochi", idealDays: 3, budgetPerDayInr: 2000, bestMonths: "Sep–Mar", tagline: "Rolling tea hills, Eravikulam ridge & cool morning mist.", lat: 10.0889, lng: 77.0595 },
      { id: "in-varkala", name: "Varkala", stateOrRegion: "Kerala", category: "Beach & Coast", nearestHub: "VAK", nearestCity: "Thiruvananthapuram", idealDays: 2, budgetPerDayInr: 1700, bestMonths: "Oct–Mar", tagline: "Dramatic red laterite sea cliffs & relaxed student cafés.", lat: 8.7379, lng: 76.7163 },
      { id: "in-kodaikanal", name: "Kodaikanal", stateOrRegion: "Tamil Nadu", category: "Student Escape", nearestHub: "MDU", nearestCity: "Madurai", idealDays: 3, budgetPerDayInr: 1600, bestMonths: "Oct–Jun", tagline: "Pine forests, Coaker's Walk & budget lake-side stays.", lat: 10.2381, lng: 77.4892 },
      { id: "in-mahabalipuram", name: "Mahabalipuram", stateOrRegion: "Tamil Nadu", category: "Heritage", nearestHub: "MAS", nearestCity: "Chennai", idealDays: 2, budgetPerDayInr: 1500, bestMonths: "Nov–Feb", tagline: "UNESCO Shore Temple, surf spots & rock-cut sculptures.", lat: 12.6208, lng: 80.1945 },
      { id: "in-puri-konark", name: "Puri & Konark", stateOrRegion: "Odisha", category: "Spiritual", nearestHub: "PURI", nearestCity: "Bhubaneswar", idealDays: 2, budgetPerDayInr: 1300, bestMonths: "Oct–Mar", tagline: "Sunrise coast drive to the iconic Sun Temple chariot.", lat: 19.8135, lng: 85.8312 },
      { id: "in-cherrapunji", name: "Cherrapunji (Sohra)", stateOrRegion: "Meghalaya", category: "Nature & Wild", nearestHub: "GHY", nearestCity: "Guwahati", idealDays: 3, budgetPerDayInr: 2000, bestMonths: "Oct–May", tagline: "Double-decker living root bridges & canyon waterfalls.", lat: 25.2702, lng: 91.7323 },
      { id: "in-ziro", name: "Ziro Valley", stateOrRegion: "Arunachal Pradesh", category: "Nature & Wild", nearestHub: "GHY", nearestCity: "Guwahati", idealDays: 3, budgetPerDayInr: 2100, bestMonths: "Sep–Nov, Mar–May", tagline: "Emerald Apatani rice valleys & pine-lined village trails.", lat: 27.5449, lng: 93.8196 },
      { id: "in-kalimpong", name: "Kalimpong", stateOrRegion: "West Bengal", category: "Hill & Mist", nearestHub: "NJP", nearestCity: "Darjeeling", idealDays: 2, budgetPerDayInr: 1600, bestMonths: "Oct–May", tagline: "Calm monastery ridge with clear Kanchenjunga views.", lat: 27.0594, lng: 88.4695 },
    ],
  },
  {
    countryCode: "JP",
    countryName: "Japan",
    flag: "🇯🇵",
    status: "coming_soon",
    summary: "Regional gems next: Kanazawa, Takayama, Naoshima & Nikko.",
    places: [],
  },
  {
    countryCode: "TH",
    countryName: "Thailand",
    flag: "🇹🇭",
    status: "coming_soon",
    summary: "Regional gems next: Pai, Koh Lanta, Ayutthaya & Kanchanaburi.",
    places: [],
  },
  {
    countryCode: "VN",
    countryName: "Vietnam",
    flag: "🇻🇳",
    status: "coming_soon",
    summary: "Regional gems next: Ninh Binh, Phong Nha, Hoi An & Da Lat.",
    places: [],
  },
  {
    countryCode: "IT",
    countryName: "Italy",
    flag: "🇮🇹",
    status: "coming_soon",
    summary: "Regional gems next: Matera, Lucca, Lecce & Bergamo.",
    places: [],
  },
];
