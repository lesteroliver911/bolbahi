// Text normalisation and Hindi / English number parsing.

const NUKTA = /़/g;
const CHANDRABINDU = /ँ/g;

const DEV_DIGITS = "०१२३४५६७८९";

export function norm(s: string): string {
  return s
    .replace(/[०-९]/g, (d) => String(DEV_DIGITS.indexOf(d)))
    .toLowerCase()
    .normalize("NFC")
    .replace(NUKTA, "")
    .replace(CHANDRABINDU, "ं")
    .replace(/छः/g, "छह")
    .replace(/(\d),(\d)/g, "$1$2")
    .replace(/₹/g, " ")
    .trim();
}

export function tokens(s: string): string[] {
  return norm(s)
    .split(/[\s,।.!?;:\-—"'()]+/)
    .filter((t) => t && !STOP.has(t));
}

// Currency words carry no meaning for parsing.
const STOP = new Set(["रुपये", "रुपए", "रुपया", "रुपयों", "rupaye", "rupaiye", "rupees", "rs"]);

const HI_1_99 =
  "एक दो तीन चार पांच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस " +
  "इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अडतीस उनतालीस चालीस " +
  "इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अडतालीस उनचास पचास इक्यावन बावन तिरेपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ " +
  "इकसठ बासठ तिरेसठ चौंसठ पैंसठ छियासठ सडसठ अडसठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी अस्सी " +
  "इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे";

const ROMAN_1_99 =
  "ek do teen char paanch chhah saat aath nau das gyarah barah terah chaudah pandrah solah satrah atharah unnees bees " +
  "ikkees baees teis chaubees pachchees chhabbees sattaees atthaees untees tees iktees battees taintees chauntees paintees chhattees saintees adtees untalees chalees " +
  "iktalees bayalees taintalees chavalees paintalees chhiyalees saintalees adtalees unchaas pachaas ikyavan baavan tirepan chauvan pachpan chhappan sattavan atthavan unsath saath " +
  "iksath baasath tiresath chaunsath painsath chhiyasath sadsath adsath unhattar sattar ikhattar bahattar tihattar chauhattar pachhattar chhihattar sathattar athhattar unyasi assi " +
  "ikyasi bayasi tirasi chaurasi pachasi chhiyasi sattasi atthasi navasi nabbe ikyanave baanave tiranave chauranave pachanave chhiyanave sattanave atthanave ninyanave";

const EN_UNITS = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const EN_TENS = ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

const WORD: Record<string, number> = {};
HI_1_99.split(" ").forEach((w, i) => (WORD[norm(w)] = i + 1));
ROMAN_1_99.split(" ").forEach((w, i) => (WORD[w] = i + 1));
EN_UNITS.forEach((w, i) => (WORD[w] = i + 1));
EN_TENS.forEach((w, i) => (WORD[w] = (i + 2) * 10));
Object.assign(WORD, {
  paanch: 5, panch: 5, chhe: 6, chah: 6, chha: 6, chaar: 4, teen: 3, bara: 12, baara: 12, pachas: 50, pachaas: 50, assi: 80, asi: 80,
  "छ": 6, "छे": 6,
});

const MULT: Record<string, number> = {
  [norm("सौ")]: 100, sau: 100, hundred: 100,
  [norm("हज़ार")]: 1000, hazaar: 1000, hazar: 1000, hajar: 1000, thousand: 1000,
  [norm("लाख")]: 100000, lakh: 100000, lac: 100000,
};

const FRACTION: Record<string, number> = {
  [norm("डेढ़")]: 1.5, dedh: 1.5, [norm("ढाई")]: 2.5, dhai: 2.5, dhaai: 2.5,
};

const MODIFIER: Record<string, number> = {
  [norm("सवा")]: 0.25, sawa: 0.25, sava: 0.25,
  [norm("साढ़े")]: 0.5, saadhe: 0.5, sadhe: 0.5, sade: 0.5,
  [norm("पौने")]: -0.25, paune: -0.25,
};

export function isNumberToken(t: string): boolean {
  return /^\d+$/.test(t) || t in WORD || t in MULT || t in FRACTION || t in MODIFIER;
}

/** Parse a run of number tokens into one value. Returns null if nothing numeric. */
export function parseNumberTokens(ts: string[]): number | null {
  if (!ts.length) return null;
  let total = 0;
  let current = 0;
  let mod = 0;
  let seen = false;
  for (const t of ts) {
    if (/^\d+$/.test(t)) { current += Number(t) + mod; mod = 0; seen = true; }
    else if (t in WORD) { current += WORD[t] + mod; mod = 0; seen = true; }
    else if (t in FRACTION) { current += FRACTION[t]; seen = true; }
    else if (t in MODIFIER) { mod = MODIFIER[t]; }
    else if (t in MULT) {
      const m = MULT[t];
      if (m === 100) current = (current || 1) * 100;
      else { total += (current || 1) * m; current = 0; }
      seen = true;
    }
  }
  return seen ? Math.round(total + current) : null;
}

export type Span = { start: number; end: number; value: number; each: boolean };

/** Find every run of number tokens in a token list. "सौ सौ" style repeats mean "each". */
export function numberSpans(ts: string[]): Span[] {
  const spans: Span[] = [];
  let i = 0;
  while (i < ts.length) {
    if (!isNumberToken(ts[i])) { i++; continue; }
    let j = i + 1;
    // Two digit tokens side by side are two separate numbers ("600 550").
    while (j < ts.length && isNumberToken(ts[j]) && !(/^\d+$/.test(ts[j]) && /^\d+$/.test(ts[j - 1]))) j++;
    const run = ts.slice(i, j);
    const half = run.length / 2;
    const repeated = run.length % 2 === 0 && run.slice(0, half).join(" ") === run.slice(half).join(" ");
    const value = parseNumberTokens(repeated ? run.slice(0, half) : run);
    if (value !== null) spans.push({ start: i, end: j, value, each: repeated });
    i = j;
  }
  return spans;
}

export function parseAmount(s: string): number | null {
  const sp = numberSpans(tokens(s));
  return sp.length ? sp[0].value : null;
}

export const rupees = (n: number) => "₹" + n.toLocaleString("en-IN");
