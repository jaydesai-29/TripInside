export interface PlaceInsight {
  bestWay: string;
  bestTimeOfDay: string;
  mustTryDish: string;
  bestThing: string;
  avoidMistake: string;
}

/**
 * Practical insider field notes for TripInside's 24 global destinations.
 * Covers the best way to arrive/move, peak calm hours, local food, standout experience, and common mistake to skip.
 */
export const PLACE_INSIGHTS: Record<string, PlaceInsight> = {
  jaipur: {
    bestWay: "Train / Vande Bharat from Delhi or Ahmedabad; Uber/Ola inside the walled city.",
    bestTimeOfDay: "7:00 AM at Amber Fort before heat and tour buses build up.",
    mustTryDish: "Pyaaz kachori, Dal Baati Churma & Kulhad lassi near MI Road.",
    bestThing: "Catching soft golden light on Hawa Mahal from a quiet opposite rooftop café.",
    avoidMistake: "Don't pack Amber, Nahargarh, and City Palace into one rushed midday slot.",
  },
  udaipur: {
    bestWay: "Overnight train from Ahmedabad/Jaipur (most peaceful & scenic arrival).",
    bestTimeOfDay: "Late afternoon (4:45–6:30 PM) around Lake Pichola & Ambrai Ghat.",
    mustTryDish: "Gatte ki sabzi, Mewari thali & masala chai overlooking the water.",
    bestThing: "Slow sunset boat crossing past Jag Mandir as the Aravallis turn amber.",
    avoidMistake: "Skip roadside touts promising 'free' miniature painting galleries.",
  },
  goa: {
    bestWay: "Konkan Railway / Vande Bharat from Mumbai for views, or direct flight to MOPA/Dabolim.",
    bestTimeOfDay: "7:30–10:00 AM for peaceful beaches & pastel Fontainhas lanes.",
    mustTryDish: "Goan fish curry rice, poi bread, bebinca & fresh sol kadhi.",
    bestThing: "Trading crowded North beaches for South Goa coves (Palolem / Agonda).",
    avoidMistake: "Inspect rented scooters on video and carry your valid license to avoid fines.",
  },
  leh: {
    bestWay: "Morning flight into Leh Airport; road trip via Manali/Srinagar only with 2+ buffer days.",
    bestTimeOfDay: "First 36 hours strictly restful at low pace to acclimatize smoothly.",
    mustTryDish: "Warm Ladakhi thukpa, butter tea, momos & apricot jam.",
    bestThing: "Watching Shanti Stupa glow quiet amber over the Indus valley at dusk.",
    avoidMistake: "Never drive straight to Khardung La or Pangong on Day 1 without acclimatizing.",
  },
  tokyo: {
    bestWay: "Narita Express / Skyliner + Suica IC card loaded inside your phone wallet.",
    bestTimeOfDay: "6:30–8:00 AM at Senso-ji before crowds fill Nakamise Street.",
    mustTryDish: "Fresh Tsukiji bowl, tonkotsu ramen, crispy tonkatsu & konbini onigiri.",
    bestThing: "Strolling backstreets of Yanaka or Shimokitazawa between major neon districts.",
    avoidMistake: "Don't take long taxis — Yamanote Line & Metro are faster and a fraction of the price.",
  },
  kyoto: {
    bestWay: "Shinkansen bullet train from Tokyo (book right/left side seat E for Mt. Fuji views).",
    bestTimeOfDay: "Before 7:30 AM for Fushimi Inari torii gates and Arashiyama bamboo grove.",
    mustTryDish: "Uji matcha parfait, yudofu (silken tofu) & Kyoto obanzai lunch sets.",
    bestThing: "Evening lantern walk along Philosopher's Path or quiet side lanes in Higashiyama.",
    avoidMistake: "Don't rely solely on crowded city buses — pair local rail + walking.",
  },
  paris: {
    bestWay: "Eurostar / TGV rail or CDG RER B; walk + Metro within central arrondissements.",
    bestTimeOfDay: "Early morning along the Seine or Trocadéro before 8:30 AM.",
    mustTryDish: "Warm butter croissant from a neighborhood boulangerie, crêpe & French onion soup.",
    bestThing: "Picnic at Canal Saint-Martin or Jardin du Luxembourg like a local.",
    avoidMistake: "Always validate Metro tickets and pre-book Louvre / Eiffel timed slots weeks ahead.",
  },
  london: {
    bestWay: "Elizabeth Line from Heathrow; tap any contactless bank card on Tube & buses.",
    bestTimeOfDay: "Morning for Borough Market & museums (free entry, quietest before 11 AM).",
    mustTryDish: "Fish & chips, Sunday roast & Dishoom-style London brunch or flat white.",
    bestThing: "Walking South Bank from Westminster Bridge all the way to Tower Bridge.",
    avoidMistake: "Don't buy paper single Tube tickets — contactless daily caps save heavily.",
  },
  rome: {
    bestWay: "Frecciarossa high-speed rail from Florence/Milan; walk the compact historic center.",
    bestTimeOfDay: "Sunrise at Trevi Fountain & late afternoon golden hour in Trastevere.",
    mustTryDish: "Cacio e pepe, Roman-style crisp pizza al taglio & pistachio gelato.",
    bestThing: "Refilling cold spring water free from historic 'nasoni' street fountains.",
    avoidMistake: "Avoid restaurants with laminated photo menus directly beside the Colosseum.",
  },
  dubai: {
    bestWay: "Red Line Metro + Careem/Uber (cheap, spotless, avoids highway traffic surges).",
    bestTimeOfDay: "4:30–10:00 PM — keep indoor malls/museums for hot afternoons.",
    mustTryDish: "Levantine shawarma, saffron karak chai & Emirati luqaimat sweets.",
    bestThing: "Riding a traditional AED 1 wooden abra boat across Old Dubai Creek.",
    avoidMistake: "Never plan heavy outdoor desert walks between 12 PM and 3:30 PM.",
  },
  singapore: {
    bestWay: "MRT directly from Changi Airport using any contactless card.",
    bestTimeOfDay: "Evening (7:45 PM) for Supertree Grove light show & breezy Marina walks.",
    mustTryDish: "Hainanese chicken rice, laksa & kaya toast at hawker centers.",
    bestThing: "Exploring Gardens by the Bay Cloud Forest + Maxwell Food Centre on foot.",
    avoidMistake: "Skip pricey hotel buffets — Michelin-Bib hawker stalls cost a fraction and taste better.",
  },
  bangkok: {
    bestWay: "Airport Rail Link + BTS Skytrain / MRT + Chao Phraya River boats to bypass traffic.",
    bestTimeOfDay: "8:00 AM for Grand Palace / Wat Pho; after 6:00 PM for street markets.",
    mustTryDish: "Boat noodles, mango sticky rice & wok-tossed pad kra pao.",
    bestThing: "Orange-flag river ferry ride at sunset past Wat Arun.",
    avoidMistake: "Never enter unmetered tuk-tuks telling you major temples are 'closed today'.",
  },
  bali: {
    bestWay: "Blue Bird taxi from airport + Grab/Gojek or pre-arranged private day driver.",
    bestTimeOfDay: "Dawn (6:00 AM) at rice terraces and waterfalls before heat & traffic.",
    mustTryDish: "Nasi campur, Balinese satay lilit & fresh smoothie bowls in Ubud.",
    bestThing: "Splitting stay between green Ubud hills and calm southern/east coasts.",
    avoidMistake: "Avoid staying solely in Kuta traffic — plan neighborhood clusters per day.",
  },
  cairo: {
    bestWay: "Uber/Careem from airport and between Giza, Islamic Cairo, and Zamalek.",
    bestTimeOfDay: "8:00 AM sharp at Giza Pyramids before midday glare.",
    mustTryDish: "Koshari, fresh ta'ameya (fava falafel) & hibiscus karkadeh tea.",
    bestThing: "Quiet Nile felucca sail around Zamalek at sunset.",
    avoidMistake: "Agree explicitly on any camel/photo tip before accepting help.",
  },
  "cape-town": {
    bestWay: "Uber across city hubs; pre-book Chapman's Peak / Cape Point rental car or day tour.",
    bestTimeOfDay: "Early clear morning for Table Mountain cableway (afternoon winds often close it).",
    mustTryDish: "Cape Malay bobotie, fresh grilled seafood & local rooibos tea.",
    bestThing: "Driving Chapman's Peak at golden hour + penguins at Boulders Beach.",
    avoidMistake: "Keep Table Mountain backup days open since clouds shift rapidly.",
  },
  sydney: {
    bestWay: "Tap contactless card on Opal trains, buses & iconic harbor ferries.",
    bestTimeOfDay: "Morning for Bondi-to-Coogee coastal cliff walk in gentle sunlight.",
    mustTryDish: "Flat white coffee, smashed avo brunch & fresh Sydney rock oysters.",
    bestThing: "Late-afternoon Circular Quay to Manly ferry — world-class harbor skyline view.",
    avoidMistake: "Apply SPF 50+ even on cool breezy overcast days (high UV index).",
  },
  queenstown: {
    bestWay: "Scenic rental car or regional shuttle — public transit is limited outside town.",
    bestTimeOfDay: "Clear mornings along Lake Wakatipu & Skyline Gondola views.",
    mustTryDish: "South Island lamb, local Fergburger & Central Otago Pinot.",
    bestThing: "Glenorchy lakeside scenic drive — dramatic Alpine vistas in 45 minutes.",
    avoidMistake: "Book Milford Sound & accommodation months ahead during peak season.",
  },
  istanbul: {
    bestWay: "Istanbulkart covering trams, metro, funicular & Bosphorus ferries.",
    bestTimeOfDay: "Opening hour at Hagia Sophia / Topkapi; twilight ferry across continents.",
    mustTryDish: "Sesame simit, Turkish breakfast spread, testi kebab & warm baklava.",
    bestThing: "Crossing from Karaköy to Kadıköy by public ferry as minarets light up.",
    avoidMistake: "Insist on 'taksimetre' (meter) in yellow cabs or stick to BiTaksi/Uber.",
  },
};

export function getPlaceInsight(id: string): PlaceInsight | null {
  return PLACE_INSIGHTS[id] ?? null;
}
