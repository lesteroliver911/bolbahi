// Rule-based parser: one spoken (or typed) sentence in, a ParseResult out. No outside calls.
import { gapsReply, meetingGaps } from "./gaps";
import { findMentions, pickOption } from "./names";
import type { Mention } from "./names";
import { addEntry, addMember, getMeeting, getMember, totals, updateEntry } from "./ledger";
import { norm, numberSpans, tokens } from "./numbers";
import type { Span } from "./numbers";
import { HttpError, TYPE_EN, TYPE_HI, TYPE_ORDER } from "./types";
import type { Entry, EntryType, Meeting, Member, Pair, ParseKind, ParseResult, Question, State } from "./types";

const set = (...w: string[]) => new Set(w.map(norm));

const TYPE_WORDS: Record<string, EntryType> = {};
const addTypes = (t: EntryType, ...w: string[]) => w.forEach((x) => (TYPE_WORDS[norm(x)] = t));
addTypes("savings", "बचत", "bachat", "bachhat", "savings", "saving", "सेविंग्स", "सेविंग", "सेविन्ग्स", "बचतें");
addTypes("repayment", "किस्त", "क़िस्त", "किश्त", "किस्ते", "किश्ते", "kist", "kisht", "qist", "instalment", "installment", "repayment", "emi", "इंस्टॉलमेंट", "इंस्टालमेंट", "इन्स्टॉलमेंट", "इंस्टॉलमेन्ट", "इएमआई");
addTypes("interest", "ब्याज", "बयाज", "byaj", "byaaj", "interest", "इंटरेस्ट", "इन्टरेस्ट");
addTypes("fine", "जुर्माना", "जुरमाना", "jurmana", "fine", "फाइन");

const NEG = set("नहीं", "नही", "nahi", "nahin", "not");
const ARRIVED = set("आई", "आईं", "आए", "आये", "आयी", "आयीं", "आएं", "aayi", "aayin", "aaye", "aai", "aayee", "aayeen", "aaya");
const ALL = set("सब", "सभी", "sab", "sabhi", "everyone", "everybody");
const CASH = set("कैश", "कैश", "डिब्बे", "डिब्बा", "डिब्बे में", "बक्से", "बक्सा", "dibbe", "dibba", "cash", "box");
const LOAN = set("लोन", "ऋण", "कर्ज", "कर्ज़", "कर्जा", "loan", "karz", "karza");
const GIVEN = set("दिया", "दी", "दिये", "दिए", "दिया गया", "diya", "di", "given", "gave", "give");
const MONTH = set("महीने", "महीना", "महीनों", "mahine", "mahina", "mahino", "months", "month");
const ABSENT_WORDS = set("absent", "missing", "chhutti", "छुट्टी", "गैरहाजिर", "गैर", "गायब", "gayab", "except", "सिवाय", "छोड़कर", "छोडकर");
const COME = set("come", "came", "coming", "here", "आई", "आईं", "आए", "आये", "आयी", "aayi", "aaye", "aai", "ayi", "aya", "aaya");
const NOTISH = set("not", "t", "didn", "didnt", "didnot", "isn", "isnt", "wasn", "never", "no", "नहीं", "नही", "nahi", "nahin", "nai");
const EACH = set("सबकी", "sabki", "each", "हर");
const NEWNAME = /(नाम जोडो|नाम जोड़ो|naam jodo|add member)\s*(.*)$/;

// "क्या बाकी है?", "kuch chhoota to nahi?", "what is left?", "anything missing?"
const WHATS_LEFT = /(क्या|कुछ|कौन|kya|kuch|kuchh|kaun|what|whats|who|anything|something).*(बाकी|छूट|छुट|रह गय|baki|baaki|chhoot|chhut|chut|reh gay|rah gay|left|missing|remaining|pending)/;

const lastOf = <T,>(a: T[]) => a[a.length - 1];
const rs = (n: number) => `₹${n}`;

function isKeyword(t: string): boolean {
  return t in TYPE_WORDS || NEG.has(t) || ARRIVED.has(t) || ALL.has(t) || CASH.has(t) || LOAN.has(t) || GIVEN.has(t) || MONTH.has(t) || EACH.has(t);
}

function blank(kind: ParseKind, meeting: Meeting, p: Partial<ParseResult> = {}): ParseResult {
  return {
    kind, entries_added: [], entries_updated: [], present_member_ids: null, question: null, cash_in_box: null,
    speak_text_hi: "", display_en: "", ...p, meeting: structuredClone(meeting),
  };
}

function unknown(meeting: Meeting): ParseResult {
  return blank("unknown", meeting, {
    speak_text_hi: "माफ़ कीजिए, फिर से बोलिए।",
    display_en: "Sorry, please say that again.",
  });
}

const orJoin = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} या ${lastOf(xs)}`);
const orJoinEn = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} or ${lastOf(xs)}`);

function nameQuestion(s: State, meeting: Meeting, options: Member[], pairs: Pair[], source: string): ParseResult {
  s.pending[meeting.id] = { kind: "name", pairs, options: options.map((m) => m.id), source };
  const q: Question = {
    text_hi: orJoin(options.map((m) => m.name_hi)) + "?",
    text_en: orJoinEn(options.map((m) => m.name_en)) + "?",
    options: options.map((m) => ({ member_id: m.id, label_hi: m.name_hi, label_en: m.name_en })),
  };
  return blank("question", meeting, { question: q, speak_text_hi: q.text_hi, display_en: q.text_en });
}

function typeQuestion(s: State, meeting: Meeting, m: Member, amount: number, source: string): ParseResult {
  s.pending[meeting.id] = { kind: "type", member_id: m.id, amount, source };
  const q: Question = {
    text_hi: "बचत या किस्त?", text_en: "Savings or instalment?",
    options: [
      { member_id: `${m.id}|savings`, label_hi: "बचत", label_en: "Savings" },
      { member_id: `${m.id}|repayment`, label_hi: "किस्त", label_en: "Instalment" },
    ],
  };
  return blank("question", meeting, { question: q, speak_text_hi: q.text_hi, display_en: q.text_en });
}

/** Add entries for one or more members and build the spoken read-back. */
export function commitPairs(s: State, meeting: Meeting, members: Member[], pairs: Pair[], source: string): ParseResult {
  s.pending[meeting.id] = null;
  const added: Entry[] = [];
  for (const m of members) for (const p of pairs) added.push(addEntry(s, meeting, m.id, p.type, p.amount, p.months ?? null, source));

  const loan = added.find((e) => e.type === "loan_disbursed");
  if (loan) {
    const m = getMember(s, loan.member_id);
    const dh = `${m.name_hi} को ${rs(loan.amount)} का लोन ${loan.months} महीने के लिए दिया गया।`;
    const de = `Group gave ${m.name_en} a loan of ${rs(loan.amount)} for ${loan.months} months.`;
    meeting.decisions_hi.push(dh);
    meeting.decisions_en.push(de);
    return blank("loan", meeting, {
      entries_added: added,
      speak_text_hi: `${m.name_hi} को ${rs(loan.amount)} का लोन, ${loan.months} महीने। किस्त ${rs(m.instalment)}।`,
      display_en: `Loan of ${rs(loan.amount)} to ${m.name_en} for ${loan.months} months. Instalment ${rs(m.instalment)}.`,
    });
  }

  const sum = (t: EntryType) => pairs.filter((p) => p.type === t).reduce((a, p) => a + p.amount, 0);
  const parts = TYPE_ORDER.filter((t) => sum(t) > 0);
  const hi = parts.map((t) => `${TYPE_HI[t]} ${rs(sum(t))}`).join(", ");
  const en = parts.map((t) => `${TYPE_EN[t]} ${rs(sum(t))}`).join(", ");
  if (members.length > 1) {
    return blank("entries", meeting, {
      entries_added: added,
      speak_text_hi: `${members.map((m) => m.name_hi).join(", ")}: ${hi} हर एक।`,
      display_en: `${members.map((m) => m.name_en).join(", ")}: ${en} each.`,
    });
  }
  const m = members[0];
  const left = m.loan_outstanding > 0;
  return blank("entries", meeting, {
    entries_added: added,
    speak_text_hi: `${m.name_hi}: ${hi}।${left ? ` बाकी लोन ${rs(m.loan_outstanding)}।` : ""}`,
    display_en: `${m.name_en}: ${en}.${left ? ` Loan left ${rs(m.loan_outstanding)}.` : ""}`,
  });
}

/** Pull (type, amount) pairs out of tokens[from, to). Returns also any amount with no type word. */
function pairsIn(ts: string[], spans: Span[], from: number, to: number): { pairs: Pair[]; untyped: number | null } {
  const typeIdx: number[] = [];
  for (let i = from; i < to; i++) if (ts[i] in TYPE_WORDS) typeIdx.push(i);
  const used = new Set<Span>();
  const pairs: Pair[] = [];
  typeIdx.forEach((ti, k) => {
    const limit = k + 1 < typeIdx.length ? typeIdx[k + 1] : to;
    const sp = spans.find((x) => x.start > ti && x.start < limit);
    if (sp) { used.add(sp); pairs.push({ type: TYPE_WORDS[ts[ti]], amount: sp.value }); }
  });
  const free = spans.filter((x) => x.start >= from && x.end <= to && !used.has(x));
  return { pairs, untyped: pairs.length === 0 && free.length ? free[0].value : null };
}

function tryAttendance(s: State, meeting: Meeting, ts: string[], attendanceStep = false): ParseResult | null {
  let all = false, absentFlag = false;
  for (let i = 0; i < ts.length; i++) {
    if (ts[i] === "everyone" || ts[i] === "everybody") all = true;
    if (ALL.has(ts[i]) && ARRIVED.has(ts[i + 1] ?? "")) all = true;
    if (NEG.has(ts[i]) && ARRIVED.has(ts[i + 1] ?? "")) absentFlag = true;
    if (ts[i] === "absent") absentFlag = true;
  }
  // English: "didn't come", "did not come", "not here".
  if (ts.some((t) => ABSENT_WORDS.has(t))) absentFlag = true;
  if (ts.some((t) => COME.has(t)) && ts.some((t) => NOTISH.has(t))) absentFlag = true;
  if (attendanceStep && !all && !absentFlag) {
    // The app just asked "who did not come?", so names said now are the absent ones.
    if (ts.some((t) => ALL.has(t) || t === "present" || t === "हाजिर")) all = true;
    else if (findMentions(ts, s.group.members, isKeyword).length) absentFlag = true;
  }
  if (!all && !absentFlag) return null;
  const absent = new Set<string>();
  if (absentFlag) {
    for (const m of findMentions(ts, s.group.members, isKeyword)) if (m.cands.length === 1) absent.add(m.cands[0].id);
  }
  const present = s.group.members.filter((m) => !absent.has(m.id));
  meeting.present_member_ids = present.map((m) => m.id);
  const gone = s.group.members.filter((m) => absent.has(m.id));
  const speak = gone.length
    ? `${present.length} सदस्य हाज़िर, ${gone.length} नहीं आईं: ${gone.map((m) => m.name_hi).join(", ")}।`
    : `सभी ${present.length} सदस्य हाज़िर।`;
  const en = gone.length
    ? `${present.length} present, ${gone.length} absent: ${gone.map((m) => m.name_en).join(", ")}.`
    : `All ${present.length} members present.`;
  return blank("attendance", meeting, { present_member_ids: meeting.present_member_ids.slice(), speak_text_hi: speak, display_en: en });
}

function tryCorrection(s: State, meeting: Meeting, ts: string[], spans: Span[], assistant = false): ParseResult | null {
  if (!(NEG.has(ts[0]) || ts[0] === "no") || !spans.length) return null;
  const fresh = lastOf(spans).value;
  const old = spans.length > 1 ? spans[0].value : null;
  const pool = meeting.entries.filter((e) => e.type !== "loan_disbursed");
  // While the assistant listens to the whole room, "नहीं, वो दो दिन बाद आएगी" must not change an entry:
  // the old amount has to match an entry, or the sentence has to be short and the amount realistic.
  if (assistant && !(old !== null ? pool.some((e) => e.amount === old) : ts.length <= 6 && fresh >= 10)) return null;
  const target = [...pool].reverse().find((e) => e.amount === old) ?? lastOf(pool);
  if (!target) return null;
  updateEntry(s, target, { amount: fresh });
  const m = getMember(s, target.member_id);
  const left = m.loan_outstanding > 0;
  return blank("correction", meeting, {
    entries_updated: [target],
    speak_text_hi: `ठीक किया। ${m.name_hi}: ${TYPE_HI[target.type]} ${rs(fresh)}।${left ? ` बाकी लोन ${rs(m.loan_outstanding)}।` : ""}`,
    display_en: `Corrected. ${m.name_en}: ${TYPE_EN[target.type]} ${rs(fresh)}.${left ? ` Loan left ${rs(m.loan_outstanding)}.` : ""}`,
  });
}

function tryCash(meeting: Meeting, ts: string[], spans: Span[]): ParseResult | null {
  if (!ts.some((t) => CASH.has(t)) || !spans.length) return null;
  const cash = spans[0].value;
  meeting.cash_in_box = cash;
  const should = totals(meeting).collected;
  const diff = cash - should;
  const hi = diff < 0 ? `अंतर ${rs(-diff)} कम` : diff > 0 ? `अंतर ${rs(diff)} ज़्यादा` : "सब ठीक है";
  const en = diff < 0 ? `${rs(-diff)} short` : diff > 0 ? `${rs(diff)} extra` : "all matches";
  return blank("cash", meeting, {
    cash_in_box: cash,
    speak_text_hi: `डिब्बे में ${rs(cash)}। होना चाहिए ${rs(should)}। ${hi}।`,
    display_en: `Cash in box ${rs(cash)}. Should be ${rs(should)}. ${en[0].toUpperCase() + en.slice(1)}.`,
  });
}

function tryLoan(s: State, meeting: Meeting, ts: string[], spans: Span[], text: string): ParseResult | null {
  if (!ts.some((t) => LOAN.has(t)) || !ts.some((t) => GIVEN.has(t))) return null;
  const ms = findMentions(ts, s.group.members, isKeyword);
  if (!ms.length) return null;
  const monthSpan = spans.find((sp) => MONTH.has(ts[sp.end] ?? ""));
  const amountSpan = spans.find((sp) => sp !== monthSpan);
  if (!amountSpan) return null;
  const pair: Pair = { type: "loan_disbursed", amount: amountSpan.value, months: monthSpan ? monthSpan.value : 12 };
  const m = ms[0];
  if (m.cands.length > 1) return nameQuestion(s, meeting, m.cands, [pair], text);
  return commitPairs(s, meeting, [m.cands[0]], [pair], text);
}

function tryEntries(s: State, meeting: Meeting, ts: string[], spans: Span[], text: string, assistant = false): ParseResult | null {
  const ms: Mention[] = findMentions(ts, s.group.members, isKeyword);
  if (!ms.length) return null;
  const spm = s.group.savings_per_meeting;
  const each = ts.some((t, i) => EACH.has(t) || (t === norm("सब") && ts[i + 1] === norm("की"))) || spans.some((sp) => sp.each);

  if (ms.length === 1) {
    const m = ms[0];
    const { pairs, untyped } = pairsIn(ts, spans, 0, ts.length);
    let use = pairs;
    if (!use.length && untyped !== null) {
      if (untyped === spm) use = [{ type: "savings", amount: untyped }];
      else if (m.cands.length === 1 && !assistant) return typeQuestion(s, meeting, m.cands[0], untyped, text);
      else return null;
    }
    if (!use.length) return null;
    if (m.cands.length > 1) return nameQuestion(s, meeting, m.cands, use, text);
    return commitPairs(s, meeting, [m.cands[0]], use, text);
  }

  if (ms.some((m) => m.cands.length > 1)) return null;
  if (each) {
    const { pairs, untyped } = pairsIn(ts, spans, lastOf(ms).end, ts.length);
    const use = pairs.length ? pairs : untyped === spm ? [{ type: "savings" as EntryType, amount: spm }] : [];
    if (!use.length) return null;
    return commitPairs(s, meeting, ms.map((m) => m.cands[0]), use, text);
  }
  // One segment per name: "गीता सौ बचत, पूजा पाँच सौ किस्त".
  const results: ParseResult[] = [];
  ms.forEach((m, k) => {
    const to = k + 1 < ms.length ? ms[k + 1].start : ts.length;
    const { pairs, untyped } = pairsIn(ts, spans, m.end, to);
    const use = pairs.length ? pairs : untyped === spm ? [{ type: "savings" as EntryType, amount: spm }] : [];
    if (use.length) results.push(commitPairs(s, meeting, [m.cands[0]], use, text));
  });
  if (!results.length) return null;
  return blank("entries", meeting, {
    entries_added: results.flatMap((r) => r.entries_added),
    speak_text_hi: results.map((r) => r.speak_text_hi).join(" "),
    display_en: results.map((r) => r.display_en).join(" "),
  });
}

function tryNewMember(s: State, meeting: Meeting, joined: string): ParseResult | null {
  const hit = NEWNAME.exec(joined);
  if (!hit || !hit[2].trim()) return null;
  const m = addMember(s, hit[2].trim());
  return blank("member_added", meeting, {
    speak_text_hi: `${m.name_hi} को जोड़ दिया।`,
    display_en: `Added ${m.name_en}.`,
  });
}

/** She asks what is still open. Nothing is changed; the app reads the list back. */
function tryCheck(s: State, meeting: Meeting, joined: string): ParseResult | null {
  if (!WHATS_LEFT.test(joined)) return null;
  const r = gapsReply(meetingGaps(s, meeting.id));
  return blank("check", meeting, { speak_text_hi: r.hi, display_en: r.en });
}

/** A short reply that resolves the question the app just asked. */
function tryPending(s: State, meeting: Meeting, ts: string[]): ParseResult | null {
  const p = s.pending[meeting.id];
  if (!p) return null;
  if (p.kind === "name") {
    const options = p.options.map((id) => getMember(s, id));
    const pick = pickOption(ts, options);
    return pick ? commitPairs(s, meeting, [pick], p.pairs, p.source) : null;
  }
  const t = ts.map((x) => TYPE_WORDS[x]).find((x) => x === "savings" || x === "repayment");
  return t ? commitPairs(s, meeting, [getMember(s, p.member_id)], [{ type: t, amount: p.amount }], p.source) : null;
}

/** A name was heard but no amount: say which name, so she only has to repeat the money. */
function askAmount(s: State, meeting: Meeting, ts: string[]): ParseResult | null {
  const ms = findMentions(ts, s.group.members, isKeyword);
  if (ms.length !== 1 || ms[0].cands.length !== 1) return null;
  const m = ms[0].cands[0];
  return blank("unknown", meeting, {
    speak_text_hi: `${m.name_hi}, कितने रुपये? बचत या किस्त बोलिए।`,
    display_en: `${m.name_en}: how much? Say savings or instalment with the amount.`,
  });
}

/**
 * One sentence in. `assistant` means the app is listening to the whole room, not only to sentences
 * the bookkeeper meant for it: it then only acts on sentences that are clearly entries, and chatter
 * never clears a question it is waiting on.
 */
export function processUtterance(s: State, meetingId: string, text: string, context?: string, assistant = false): ParseResult {
  const meeting = getMeeting(s, meetingId);
  if (meeting.status !== "open") throw new HttpError(409, "meeting is closed");
  const ts = tokens(text);
  if (!ts.length) return unknown(meeting);

  const resolved = tryPending(s, meeting, ts);
  if (resolved) return resolved;
  const check = tryCheck(s, meeting, norm(text));
  if (check) return check;
  const waiting = s.pending[meetingId];
  s.pending[meetingId] = null;

  const spans = numberSpans(ts);
  const r =
    tryNewMember(s, meeting, norm(text)) ||
    tryAttendance(s, meeting, ts, context === "attendance" && !assistant) ||
    tryCorrection(s, meeting, ts, spans, assistant) ||
    tryCash(meeting, ts, spans) ||
    tryLoan(s, meeting, ts, spans, text) ||
    tryEntries(s, meeting, ts, spans, text, assistant) ||
    askAmount(s, meeting, ts) ||
    unknown(meeting);
  if (assistant && r.kind === "unknown") s.pending[meetingId] = waiting ?? null;
  return r;
}

/** The bookkeeper tapped an option of the pending question (member id, or "<id>|savings"). */
export function answerPending(s: State, meetingId: string, memberId: string): ParseResult {
  const meeting = getMeeting(s, meetingId);
  const p = s.pending[meetingId];
  if (!p) return unknown(meeting);
  if (p.kind === "name") {
    if (!p.options.includes(memberId)) throw new HttpError(400, "not one of the options");
    return commitPairs(s, meeting, [getMember(s, memberId)], p.pairs, p.source);
  }
  const [id, type] = memberId.split("|");
  if (id !== p.member_id || (type !== "savings" && type !== "repayment")) throw new HttpError(400, "not one of the options");
  return commitPairs(s, meeting, [getMember(s, id)], [{ type, amount: p.amount }], p.source);
}

/** Tap mode: the same result as speaking, from buttons. */
export function addManualEntry(
  s: State, meetingId: string, b: { member_id: string; type: EntryType; amount: number; months?: number },
): ParseResult {
  const meeting = getMeeting(s, meetingId);
  const m = getMember(s, b.member_id);
  return commitPairs(s, meeting, [m], [{ type: b.type, amount: b.amount, months: b.months }], "tap");
}
