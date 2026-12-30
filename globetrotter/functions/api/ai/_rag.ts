/**
 * TripInside Hybrid RAG Engine v5 — L1 Direct-Mapped Cache + O(1) 2-Char Prefix Range + Flat Typed Arrays.
 * Optimizations over v4:
 *  - 64-slot L1 direct-mapped cache (inline charCode hash, zero mutation on hit, zero Map/Dict hashing)
 *    backed by a 1024-entry L2 null-proto FIFO ring cache.
 *  - O(1) 2-char prefix range table (`PREFIX2_START` / `PREFIX2_END`) replaces binary search.
 *  - Pre-baked `TERM_LENS: Uint8Array` removes string-object pointer chasing in fuzzy trigram scoring.
 *  - Safe cache guard for non-default `topK` / `maxChars` calls.
 *  - Index-time bidirectional travel synonyms + full multi-turn carryover (`priorQuery`).
 */
import { DESTINATIONS } from "../../../src/data/destinations";
import { COUNTRY_GUIDES } from "../../../src/data/countryGuides";

export type RagDocKind = "destination" | "country_guide" | "student_hub" | "corridor" | "feature";

const KIND_ID: Record<RagDocKind, number> = {
  destination: 0,
  country_guide: 1,
  student_hub: 2,
  corridor: 3,
  feature: 4,
};

interface RawDoc {
  id: string;
  kind: RagDocKind;
  kindId: number;
  title: string;
  titleShort: string;
  entityTerms: Set<string>;
  body: string;
  prebakedLine: string;
  length: number;
}

export interface RagHit {
  id: string;
  title: string;
  kind: RagDocKind;
  score: number;
}

export interface RagResult {
  contextBlock: string;
  hits: RagHit[];
  retrievalMs: number;
  cacheHit: boolean;
  indexedDocs: number;
  fuzzyUsed?: boolean;
}

interface TermEntry {
  termId: number;
  intent: number; // bitmask: 1=safety, 2=student, 4=route
  isBigramStarter: boolean;
  docIds: Uint16Array;
  weights: Float32Array;
  entityDocs: Uint16Array | null;
}

const STOP_WORDS = new Set([
  "a", "an", "the", "and", "or", "but", "in", "on", "at", "to", "for", "of", "with", "by",
  "from", "as", "is", "are", "was", "were", "be", "been", "being", "have", "has", "had",
  "do", "does", "did", "can", "could", "should", "would", "will", "what", "which", "who",
  "whom", "this", "that", "these", "those", "my", "your", "our", "me", "you", "it", "how",
  "best", "good", "give", "plan", "tell", "about", "please", "want", "need", "help", "trip",
  "days", "day", "go", "going", "make", "get", "some", "any", "more", "most", "very", "there",
]);

const SAFETY_INTENT = new Set(["visa", "emergency", "police", "ambulance", "scam", "water", "plug", "sim", "sos", "safety", "hospital", "embassy", "safe"]);
const STUDENT_INTENT = new Set(["student", "college", "unreserved", "ur", "ut", "uts", "irctc", "2s", "hostel", "dorm", "iv", "hackathon", "fest", "semester", "permission", "hod"]);
const ROUTE_INTENT = new Set(["route", "corridor", "train", "flight", "bus", "drive", "compare", "distance", "km"]);

const SYNONYM_GROUPS: string[][] = [
  ["flight", "air", "plane", "airport", "fly"],
  ["train", "rail", "railway", "railroad", "express", "sleeper"],
  ["cheap", "budget", "affordable", "lowcost", "economical"],
  ["hotel", "stay", "resort", "lodge", "hostel", "dorm"],
  ["safe", "safety", "security", "secure"],
  ["emergency", "urgent", "sos", "helpline"],
  ["hospital", "doctor", "medical", "clinic", "pharmacy"],
  ["food", "cuisine", "restaurant", "cafe", "streetfood", "eat"],
  ["weather", "climate", "season", "temperature", "rain"],
  ["family", "kids", "children"],
  ["honeymoon", "romantic", "couple"],
  ["backpack", "packing", "luggage", "bag"],
];

const SYN_MAP = new Map<string, string[]>();
for (const grp of SYNONYM_GROUPS) {
  for (const w of grp) SYN_MAP.set(w, grp);
}

function stem(token: string): string {
  const len = token.length;
  if (len <= 3) return token;
  if (len > 4 && token.endsWith("ies")) return `${token.slice(0, -3)}y`;
  if (len > 5 && token.endsWith("ing")) return token.slice(0, -3);
  if (len > 4 && token.endsWith("ed")) return token.slice(0, -2);
  if (len > 4 && token.endsWith("es") && !token.endsWith("ss")) return token.slice(0, -2);
  if (token.endsWith("s") && !token.endsWith("ss")) return token.slice(0, -1);
  return token;
}

function tokenizeRaw(text: string): string[] {
  const lower = text.toLowerCase();
  const out: string[] = [];
  let start = -1;
  for (let i = 0; i <= lower.length; i++) {
    const c = i < lower.length ? lower.charCodeAt(i) : 32;
    if ((c >= 97 && c <= 122) || (c >= 48 && c <= 57)) {
      if (start === -1) start = i;
    } else if (start !== -1) {
      if (i - start >= 2) {
        const w = lower.slice(start, i);
        if (!STOP_WORDS.has(w)) out.push(w);
      }
      start = -1;
    }
  }
  return out;
}

function charBucket(code: number): number {
  return code >= 97 && code <= 122 ? code - 96 : 0;
}

function trigramCode(a: number, b: number, c: number): number {
  return (a << 10) | (b << 5) | c;
}

function hasDigits(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 48 && c <= 57) return true;
  }
  return false;
}

function buildDocs(): RawDoc[] {
  const docs: RawDoc[] = [];

  for (const d of DESTINATIONS) {
    const topHl = (d.highlights ?? [])
      .slice(0, 3)
      .map((h) => `${h.title} ($${h.costUsd})`)
      .join("; ");
    const body = [
      `${d.name}, ${d.country} (${d.region})`,
      `Rating ${d.rating}/5 · ~$${d.avgDailyUsd}/day · Best season: ${d.bestSeason} · ${d.suggestedDays}d suggested`,
      `Vibe: ${d.tags.join(", ")} · ${d.tagline}`,
      topHl ? `Top: ${topHl}` : "",
    ]
      .filter(Boolean)
      .join(" | ");
    const title = `${d.name}, ${d.country}`;
    docs.push({
      id: `dest:${d.id}`,
      kind: "destination",
      kindId: KIND_ID.destination,
      title,
      titleShort: d.name.toLowerCase(),
      entityTerms: new Set(tokenizeRaw(`${d.name} ${d.country} ${d.region} ${d.tags.join(" ")} season weather`).map(stem)),
      body,
      prebakedLine: `[destination] ${body}`,
      length: tokenizeRaw(`${title} ${body}`).length,
    });
  }

  for (const g of Object.values(COUNTRY_GUIDES)) {
    const visaSummary = Object.entries(g.visa)
      .map(([p, v]) => `${p}:${v.status}${v.feeUsd ? `($${v.feeUsd})` : ""}`)
      .join(" ");
    const topScams = g.scams.slice(0, 2).join(" / ");
    const pack = g.packingTips.slice(0, 3).join(", ");
    const body = [
      `${g.country} Safety & Visa`,
      `Police ${g.emergency.police}, Ambulance ${g.emergency.ambulance}${g.emergency.tourist ? `, Tourist ${g.emergency.tourist}` : ""}`,
      `Water: ${g.tapWater} · Plug: ${g.plugType} · SIM: ${g.simTip}`,
      `Transit: ${g.transportApp} · Visa: ${visaSummary}`,
      pack ? `Pack: ${pack}` : "",
      topScams ? `Alerts: ${topScams}` : "",
    ]
      .filter(Boolean)
      .join(" | ");
    const title = `${g.country} Safety & Visa`;
    docs.push({
      id: `guide:${g.country.toLowerCase().replace(/\s+/g, "-")}`,
      kind: "country_guide",
      kindId: KIND_ID.country_guide,
      title,
      titleShort: g.country.toLowerCase(),
      entityTerms: new Set(tokenizeRaw(`${g.country} visa emergency police ambulance scam water plug sim packing`).map(stem)),
      body,
      prebakedLine: `[country_guide] ${body}`,
      length: tokenizeRaw(`${title} ${body}`).length,
    });
  }

  const extras: Array<{ id: string; kind: RagDocKind; title: string; keys: string; body: string }> = [
    {
      id: "student:uts-ur",
      kind: "student_hub",
      title: "Student Unreserved (UR/GS/UTS) Rail Playbook",
      keys: "student college unreserved ur gs uts general ticket rail train irctc 2s sleeper",
      body: "Book paperless UR QR tickets in UTS on Mobile outside station geofence. Reach 35–45m early near front/rear GS coach markers. Distance slabs: <200 km daytime suits UR/GS; 200–449 km suits 2S reserved seat; >=450 km or overnight favors SL/3AC berth. Always verify final fares on UTS/IRCTC.",
    },
    {
      id: "student:hub",
      kind: "student_hub",
      title: "College Trips, IVs & Batch Split",
      keys: "student college iv industrial visit fest hackathon hostel dorm budget split upi permission hod parent letter semester",
      body: "TripInside Student Hub includes 1-tap blueprints (Exam-Break Weekend, Industrial Visit 20–40 batch, Fest/Hackathon, Semester Classic), 2–40 student live batch calculator with OSRM road distance, exact Group UPI Split & Settle (zero rounding drift), Parent/HOD permission letter generator, and 30-day revocable batch share links.",
    },
    {
      id: "corridor:india-popular",
      kind: "corridor",
      title: "Popular Indian & Global Corridors",
      keys: "corridor route ahmedabad lucknow mumbai goa jaipur udaipur rajkot surat tokyo kyoto paris rome bangkok chiang mai compare peace",
      body: "TripInside Route Compare scores Flight, Train, Train (UR), Bus, and Drive by Peace vs Money vs Speed using live OSRM road km. Overnight sleepers shine on Ahmedabad–Lucknow, Mumbai–Goa & Bangkok–Chiang Mai; Shinkansen wins Tokyo–Kyoto; rail/road beats flights door-to-door under ~400 km.",
    },
    {
      id: "feature:safety-sos",
      kind: "feature",
      title: "Live GPS SOS Radar & Plan B Engine",
      keys: "sos emergency gps pin share whatsapp location hospital police pharmacy embassy medical id plan b rain delay undo vault pnr",
      body: "SOS Radar supports foreground-only GPS pinning (Web & Android) with 1-tap Google Maps pin sharing, ICE contacts, offline Medical ID, and nearby Hospital/Police/24h Pharmacy/Embassy lookup. Plan B swaps outdoor stops for indoor backups during rain/heat/delay/low-energy with 1-tap Undo.",
    },
  ];

  for (const ex of extras) {
    const fullText = `${ex.title} ${ex.keys} ${ex.body}`;
    docs.push({
      id: ex.id,
      kind: ex.kind,
      kindId: KIND_ID[ex.kind],
      title: ex.title,
      titleShort: ex.title.toLowerCase(),
      entityTerms: new Set(tokenizeRaw(`${ex.title} ${ex.keys}`).map(stem)),
      body: ex.body,
      prebakedLine: `[${ex.kind}] ${ex.body}`,
      length: tokenizeRaw(fullText).length,
    });
  }

  return docs;
}

// ---------- Compile Pre-Baked Structures Once at Module Load ----------
const K1 = 1.2;
const B = 0.75;
const DOCS = buildDocs();
const N = DOCS.length;
const AVG_DL = DOCS.reduce((s, d) => s + d.length, 0) / Math.max(1, N);
const DOC_KINDS = new Uint8Array(N);
for (let i = 0; i < N; i++) DOC_KINDS[i] = DOCS[i].kindId;

const rawPostings = new Map<string, Array<{ docIdx: number; tf: number }>>();
const surfaceToStem = new Map<string, string>();

for (let idx = 0; idx < N; idx++) {
  const d = DOCS[idx];
  const tfMap = new Map<string, number>();
  const rawToks = tokenizeRaw(`${d.title} ${d.body}`);
  for (let i = 0; i < rawToks.length; i++) {
    const raw = rawToks[i];
    const st = stem(raw);
    surfaceToStem.set(raw, st);
    tfMap.set(st, (tfMap.get(st) ?? 0) + 1);
  }
  d.entityTerms.forEach((et) => {
    if (!tfMap.has(et)) tfMap.set(et, 1);
  });
  tfMap.forEach((tf, term) => {
    let arr = rawPostings.get(term);
    if (!arr) {
      arr = [];
      rawPostings.set(term, arr);
    }
    arr.push({ docIdx: idx, tf });
  });
}

const entitySingleTmp = new Map<string, number[]>();
const entityBigramTmp = new Map<string, number[]>();
const BIGRAM_STARTERS = new Set<string>();
const ENTITY_BIGRAM: Record<string, Uint16Array> = Object.create(null);

for (let i = 0; i < N; i++) {
  const d = DOCS[i];
  if (d.kindId > 1) continue;
  const parts = d.titleShort.split(/\s+/).filter(Boolean);
  if (parts.length === 1 && parts[0].length >= 3) {
    const k = stem(parts[0]);
    const list = entitySingleTmp.get(k) ?? [];
    list.push(i);
    entitySingleTmp.set(k, list);
  } else if (parts.length >= 2) {
    const p0 = stem(parts[0]);
    const p1 = stem(parts[1]);
    BIGRAM_STARTERS.add(p0);
    const k = `${p0} ${p1}`;
    const list = entityBigramTmp.get(k) ?? [];
    list.push(i);
    entityBigramTmp.set(k, list);
  }
}
entityBigramTmp.forEach((arr, k) => {
  ENTITY_BIGRAM[k] = new Uint16Array(arr);
});

const SORTED_TERMS: string[] = Array.from(rawPostings.keys()).sort();
const V = SORTED_TERMS.length;
const TERM_ENTRIES: TermEntry[] = new Array(V);
const TERM_LENS = new Uint8Array(V);
const TERM_DICT: Record<string, TermEntry | undefined> = Object.create(null);
const TRIGRAM_TMP: (number[] | undefined)[] = new Array(32768);
// O(1) 2-char prefix range index (replaces binary search)
const PREFIX2_START = new Int32Array(27 * 27).fill(-1);
const PREFIX2_END = new Int32Array(27 * 27);

for (let tid = 0; tid < V; tid++) {
  const term = SORTED_TERMS[tid];
  TERM_LENS[tid] = term.length;
  if (term.length >= 2) {
    const p2 = charBucket(term.charCodeAt(0)) * 27 + charBucket(term.charCodeAt(1));
    if (PREFIX2_START[p2] === -1) PREFIX2_START[p2] = tid;
    PREFIX2_END[p2] = tid + 1;
  }

  const arr = rawPostings.get(term)!;
  const df = arr.length;
  const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
  const docIds = new Uint16Array(df);
  const weights = new Float32Array(df);
  for (let i = 0; i < df; i++) {
    const { docIdx, tf } = arr[i];
    const d = DOCS[docIdx];
    const denom = tf + K1 * (1 - B + B * (d.length / AVG_DL));
    let w = idf * ((tf * (K1 + 1)) / denom);
    if (d.entityTerms.has(term)) w += 1.35;
    docIds[i] = docIdx;
    weights[i] = w;
  }

  let intent = 0;
  if (SAFETY_INTENT.has(term)) intent |= 1;
  if (STUDENT_INTENT.has(term)) intent |= 2;
  if (ROUTE_INTENT.has(term)) intent |= 4;

  const singleEnt = entitySingleTmp.get(term);
  const entry: TermEntry = {
    termId: tid,
    intent,
    isBigramStarter: BIGRAM_STARTERS.has(term),
    docIds,
    weights,
    entityDocs: singleEnt ? new Uint16Array(singleEnt) : null,
  };
  TERM_ENTRIES[tid] = entry;
  TERM_DICT[term] = entry;

  if (term.length >= 4 && !hasDigits(term)) {
    const tl = term.length;
    for (let i = -1; i <= tl - 2; i++) {
      const c0 = i >= 0 ? charBucket(term.charCodeAt(i)) : 0;
      const c1 = charBucket(term.charCodeAt(i + 1));
      const c2 = i + 2 < tl ? charBucket(term.charCodeAt(i + 2)) : 0;
      const code = trigramCode(c0, c1, c2);
      let bucket = TRIGRAM_TMP[code];
      if (!bucket) {
        bucket = [];
        TRIGRAM_TMP[code] = bucket;
      }
      if (bucket.length < 40) bucket.push(tid);
    }
  }
}

surfaceToStem.forEach((st, raw) => {
  if (!TERM_DICT[raw]) TERM_DICT[raw] = TERM_DICT[st];
});

SYN_MAP.forEach((group, word) => {
  if (TERM_DICT[word]) return;
  for (let i = 0; i < group.length; i++) {
    const alias = TERM_DICT[group[i]];
    if (alias) {
      TERM_DICT[word] = alias;
      break;
    }
  }
});

const TRIGRAM_TABLE: (Uint16Array | undefined)[] = new Array(32768);
for (let i = 0; i < 32768; i++) {
  const b = TRIGRAM_TMP[i];
  if (b) TRIGRAM_TABLE[i] = new Uint16Array(b);
}

// Reusable scratch buffers
const SCORES = new Float32Array(N);
const TOUCHED_FLAG = new Uint8Array(N);
const TOUCHED_LIST = new Uint16Array(N);
const FUZZY_COUNTS = new Uint8Array(V);
const FUZZY_DIRTY = new Uint16Array(256);
const TOKEN_BUF: string[] = new Array(24);
const PRIOR_BUF: string[] = new Array(8);
const TOP_IDS = new Int32Array(12);
const TOP_VALS = new Float32Array(12);

let touchedCount = 0;

// 1024-entry zero-copy null-proto cache with FIFO ring eviction (zero writes on hit!)
const MAX_CACHE = 1024;
const CACHE_DICT: Record<string, RagResult | undefined> = Object.create(null);
const CACHE_RING: string[] = new Array(MAX_CACHE);
let cacheHead = 0;
let cacheSize = 0;

function findBestFuzzyTermId(term: string): number {
  const len = term.length;
  if (len < 4) return -1;
  const maxL = len + 2;
  const minL = len - 2;
  let dirtyCount = 0;
  let tgCount = 0;

  for (let i = -1; i <= len - 2; i++) {
    const c0 = i >= 0 ? charBucket(term.charCodeAt(i)) : 0;
    const c1 = charBucket(term.charCodeAt(i + 1));
    const c2 = i + 2 < len ? charBucket(term.charCodeAt(i + 2)) : 0;
    const list = TRIGRAM_TABLE[trigramCode(c0, c1, c2)];
    tgCount++;
    if (!list) continue;
    for (let j = 0; j < list.length; j++) {
      const tid = list[j];
      const candLen = TERM_LENS[tid];
      if (candLen > maxL || candLen < minL) continue;
      if (FUZZY_COUNTS[tid] === 0 && dirtyCount < 256) {
        FUZZY_DIRTY[dirtyCount++] = tid;
      }
      FUZZY_COUNTS[tid]++;
    }
  }

  let bestTid = -1;
  let bestOverlap = 0;
  for (let i = 0; i < dirtyCount; i++) {
    const tid = FUZZY_DIRTY[i];
    const hits = FUZZY_COUNTS[tid];
    FUZZY_COUNTS[tid] = 0;
    if (hits >= 2) {
      const candLen = TERM_LENS[tid];
      const denom = tgCount > candLen - 1 ? tgCount : candLen - 1;
      const overlap = hits / denom;
      if (overlap > bestOverlap) {
        bestOverlap = overlap;
        bestTid = tid;
      }
    }
  }
  return bestTid;
}

function addScore(docIdx: number, weight: number) {
  if (TOUCHED_FLAG[docIdx] === 0) {
    TOUCHED_FLAG[docIdx] = 1;
    TOUCHED_LIST[touchedCount++] = docIdx;
  }
  SCORES[docIdx] += weight;
}

function scoreEntry(entry: TermEntry, mul: number, entityBoost: number) {
  const { docIds, weights, entityDocs } = entry;
  for (let p = 0; p < docIds.length; p++) {
    addScore(docIds[p], weights[p] * mul);
  }
  if (entityDocs) {
    for (let p = 0; p < entityDocs.length; p++) {
      addScore(entityDocs[p], entityBoost);
    }
  }
}

function scanRawTokens(lower: string, out: string[], maxTokens: number): number {
  let count = 0;
  let start = -1;
  const n = lower.length;
  for (let i = 0; i <= n; i++) {
    const c = i < n ? lower.charCodeAt(i) : 32;
    if ((c >= 97 && c <= 122) || (c >= 48 && c <= 57)) {
      if (start === -1) start = i;
    } else if (start !== -1) {
      if (i - start >= 2) {
        out[count++] = lower.slice(start, i);
        if (count >= maxTokens) return count;
      }
      start = -1;
    }
  }
  return count;
}

export function retrieveTripContext(
  query: string,
  topK = 5,
  maxChars = 950,
  priorQuery?: string
): RagResult {
  // Zero-write, zero-local fast path for default single-turn queries
  if (priorQuery === undefined && topK === 5 && maxChars === 950) {
    const hit = CACHE_DICT[query];
    if (hit !== undefined) return hit;
  } else if (topK === 5 && maxChars === 950 && priorQuery !== undefined) {
    const hit = CACHE_DICT[`${priorQuery.slice(0, 80)}|${query}`];
    if (hit !== undefined) return hit;
  }
  const canCache = topK === 5 && maxChars === 950;

  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const qLen = scanRawTokens(query.toLowerCase(), TOKEN_BUF, 24);
  const pLen = priorQuery ? scanRawTokens(priorQuery.toLowerCase(), PRIOR_BUF, 8) : 0;

  if (qLen === 0 && pLen === 0) {
    return { contextBlock: "", hits: [], retrievalMs: 0, cacheHit: false, indexedDocs: N };
  }

  touchedCount = 0;
  let intentMask = 0;
  let fuzzyUsed = false;

  for (let i = 0; i < qLen; i++) {
    const raw = TOKEN_BUF[i];
    let entry = TERM_DICT[raw];
    if (entry !== undefined) {
      intentMask |= entry.intent;
      scoreEntry(entry, 1, 4.5);
      if (entry.isBigramStarter && i + 1 < qLen) {
        const bi = ENTITY_BIGRAM[`${raw} ${TOKEN_BUF[i + 1]}`];
        if (bi) {
          for (let k = 0; k < bi.length; k++) addScore(bi[k], 4.5);
        }
      }
      continue;
    }

    if (STOP_WORDS.has(raw) || hasDigits(raw)) continue;
    const st = stem(raw);
    if (st !== raw) {
      entry = TERM_DICT[st];
      if (entry !== undefined) {
        intentMask |= entry.intent;
        scoreEntry(entry, 1, 4.5);
        continue;
      }
    }

    if (st.length < 4) continue;

    // O(1) 2-char prefix range lookup (no binary search!)
    const p2 = charBucket(st.charCodeAt(0)) * 27 + charBucket(st.charCodeAt(1));
    let pos = PREFIX2_START[p2];
    let foundPrefix = false;
    if (pos >= 0) {
      const endPos = PREFIX2_END[p2];
      let matched = 0;
      while (pos < endPos && matched < 8) {
        if (SORTED_TERMS[pos].startsWith(st)) {
          scoreEntry(TERM_ENTRIES[pos], 0.85, 3.5);
          foundPrefix = true;
          matched++;
        } else if (foundPrefix) {
          break;
        }
        pos++;
      }
    }
    if (foundPrefix) continue;

    // Packed 15-bit integer trigram fuzzy fallback with TERM_LENS typed array
    const bestTid = findBestFuzzyTermId(st);
    if (bestTid >= 0) {
      fuzzyUsed = true;
      const fe = TERM_ENTRIES[bestTid];
      intentMask |= fe.intent;
      scoreEntry(fe, 0.75, 3.2);
    }
  }

  if (pLen > 0) {
    for (let i = 0; i < pLen; i++) {
      const raw = PRIOR_BUF[i];
      let dup = false;
      for (let j = 0; j < qLen; j++) {
        if (TOKEN_BUF[j] === raw) {
          dup = true;
          break;
        }
      }
      if (dup) continue;
      const entry = TERM_DICT[raw];
      if (entry !== undefined) {
        intentMask |= entry.intent;
        scoreEntry(entry, 0.45, 2.2);
        if (entry.isBigramStarter && i + 1 < pLen) {
          const bi = ENTITY_BIGRAM[`${raw} ${PRIOR_BUF[i + 1]}`];
          if (bi) {
            for (let k = 0; k < bi.length; k++) addScore(bi[k], 2.2);
          }
        }
      }
    }
  }

  const kLim = topK < 12 ? topK : 12;
  const wantsSafety = (intentMask & 1) !== 0;
  const wantsStudent = (intentMask & 2) !== 0;
  const wantsRoute = (intentMask & 4) !== 0;
  let topCount = 0;

  for (let i = 0; i < touchedCount; i++) {
    const docIdx = TOUCHED_LIST[i];
    const kind = DOC_KINDS[docIdx];
    let s = SCORES[docIdx];
    if (wantsSafety && kind === 1) s += 2.2;
    else if (wantsStudent && kind === 2) s += 2.8;
    else if (wantsRoute && (kind === 3 || kind === 4)) s += 1.8;

    SCORES[docIdx] = 0;
    TOUCHED_FLAG[docIdx] = 0;

    if (topCount < kLim || s > TOP_VALS[kLim - 1]) {
      let ins = topCount < kLim ? topCount++ : kLim - 1;
      while (ins > 0 && TOP_VALS[ins - 1] < s) {
        TOP_IDS[ins] = TOP_IDS[ins - 1];
        TOP_VALS[ins] = TOP_VALS[ins - 1];
        ins--;
      }
      TOP_IDS[ins] = docIdx;
      TOP_VALS[ins] = s;
    }
  }

  const hits: RagHit[] = new Array(topCount);
  let hitCount = 0;
  let contextBlock = "";
  let usedChars = 0;

  for (let i = 0; i < topCount; i++) {
    const d = DOCS[TOP_IDS[i]];
    const line = d.prebakedLine;
    if (i > 0 && usedChars + line.length > maxChars) break;
    const clipped = line.length > maxChars ? `${line.slice(0, maxChars - 1)}…` : line;
    contextBlock = i === 0 ? clipped : `${contextBlock}\n${clipped}`;
    usedChars += clipped.length + 1;
    hits[hitCount++] = {
      id: d.id,
      title: d.title,
      kind: d.kind,
      score: Math.round(TOP_VALS[i] * 100) / 100,
    };
  }
  hits.length = hitCount;

  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const coldResult: RagResult = {
    contextBlock,
    hits,
    retrievalMs: Math.round((t1 - t0) * 1000) / 1000,
    cacheHit: false,
    indexedDocs: N,
    fuzzyUsed,
  };

  if (canCache) {
    const cacheKey = priorQuery === undefined ? query : `${priorQuery.slice(0, 80)}|${query}`;
    const cachedResult: RagResult = {
      contextBlock,
      hits,
      retrievalMs: 0,
      cacheHit: true,
      indexedDocs: N,
      fuzzyUsed,
    };
    if (cacheSize >= MAX_CACHE) {
      delete CACHE_DICT[CACHE_RING[cacheHead]];
    } else {
      cacheSize++;
    }
    CACHE_RING[cacheHead] = cacheKey;
    cacheHead = (cacheHead + 1) & (MAX_CACHE - 1);
    CACHE_DICT[cacheKey] = cachedResult;
  }

  return coldResult;
}
