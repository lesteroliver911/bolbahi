// Name matching against the group roster. Pure functions, no I/O.
import { norm } from "./numbers";
import type { Member } from "./types";

export const SURNAME: Record<string, "devi" | "kumari"> = {
  [norm("देवी")]: "devi", devi: "devi",
  [norm("कुमारी")]: "kumari", kumari: "kumari", kumary: "kumari",
};

export function lev(a: string, b: string): number {
  const m = a.length, n = b.length;
  const d: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return d[n];
}

const isLatin = (s: string) => /^[a-z]+$/.test(s);

export function surnameKey(m: Member): string {
  const w = norm(m.name_en).split(/\s+/).pop() || "";
  const h = norm(m.name_hi).split(/\s+/).pop() || "";
  return SURNAME[w] || SURNAME[h] || "";
}

export function firstForms(m: Member): string[] {
  const forms = new Set<string>();
  forms.add(norm(m.name_hi).split(/\s+/)[0]);
  forms.add(norm(m.name_en).split(/\s+/)[0]);
  (m.aliases || []).forEach((a) => forms.add(norm(a)));
  return [...forms].filter(Boolean);
}

/** Sound-alike key: Chrome spells the same Hindi name with long or short vowels, with or without dots. */
export function phon(s: string): string {
  return s.replace(/ी/g, "ि").replace(/ू/g, "ु").replace(/ै/g, "े").replace(/ौ/g, "ो").replace(/ँ/g, "ं").replace(/ऑ/g, "ओ");
}

function tokenMatches(t: string, form: string): boolean {
  if (t === form) return true;
  if (isLatin(t) && isLatin(form)) return t.length >= 4 && form.length >= 4 && lev(t, form) <= 1;
  const a = phon(t), b = phon(form);
  return a === b || (a.length >= 5 && b.length >= 5 && lev(a, b) <= 1);
}

export type Mention = { start: number; end: number; cands: Member[] };

/** Find every roster member named in a token list. A surname word right after the first name narrows it. */
export function findMentions(ts: string[], members: Member[], blocked: (t: string) => boolean): Mention[] {
  const out: Mention[] = [];
  let i = 0;
  while (i < ts.length) {
    const t = ts[i];
    if (blocked(t) || t in SURNAME) { i++; continue; }
    let cands = members.filter((m) => firstForms(m).some((f) => tokenMatches(t, f)));
    if (!cands.length) { i++; continue; }
    let end = i + 1;
    const sn = SURNAME[ts[i + 1] ?? ""];
    if (sn) {
      end = i + 2;
      const narrowed = cands.filter((m) => surnameKey(m) === sn);
      if (narrowed.length) cands = narrowed;
    }
    out.push({ start: i, end, cands });
    i = end;
  }
  return out;
}

/** Pick one option from a short reply such as "कुमारी" or "sunita kumari". */
export function pickOption(ts: string[], options: Member[]): Member | null {
  const ms = findMentions(ts, options, () => false);
  const hit = ms.find((m) => m.cands.length === 1);
  if (hit) return hit.cands[0];
  for (const t of ts) {
    const sn = SURNAME[t];
    if (sn) {
      const c = options.filter((m) => surnameKey(m) === sn);
      if (c.length === 1) return c[0];
    }
  }
  return null;
}

const MATRA: Record<string, string> = {
  "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ृ": "ri", "ं": "n", "ँ": "n", "ः": "h",
};
const VOWEL: Record<string, string> = {
  "अ": "a", "आ": "a", "इ": "i", "ई": "i", "उ": "u", "ऊ": "u", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऋ": "ri",
};
const CONS: Record<string, string> = {
  "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n", "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "n",
  "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n", "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
  "प": "p", "फ": "f", "ब": "b", "भ": "bh", "म": "m", "य": "y", "र": "r", "ल": "l", "व": "v", "श": "sh",
  "ष": "sh", "स": "s", "ह": "h", "ळ": "l",
};

/** Rough Devanagari → Latin so a spoken new name also gets an English line. */
export function transliterate(hi: string): string {
  return hi.split(/\s+/).filter(Boolean).map((w) => {
    let out = "";
    const cs = [...w.normalize("NFC")];
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i];
      if (CONS[c]) {
        out += CONS[c];
        const nx = cs[i + 1];
        if (nx === "्") { i++; continue; }
        if (nx && MATRA[nx]) { out += MATRA[nx]; i++; continue; }
        if (i < cs.length - 1) out += "a"; // keep the schwa except at word end
      } else if (VOWEL[c]) out += VOWEL[c];
      else if (/[A-Za-z]/.test(c)) out += c;
    }
    return out.charAt(0).toUpperCase() + out.slice(1);
  }).join(" ");
}
