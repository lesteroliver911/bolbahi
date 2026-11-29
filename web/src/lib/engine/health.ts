// Officer and bank view. The score is the group's marks on the grading sheet in grade.ts,
// so every number here can be traced to a meeting and explained to the group.
import portfolio from "../../data/demo-portfolio.json";
import { dueList } from "./gaps";
import { gradePeriod } from "./grade";
import { totals } from "./ledger";
import type { FollowUp, Health, HistoryRow, Meeting, Period, PortfolioRow, State } from "./types";

/** Grading looks at the last six months; this group meets monthly. */
const WINDOW = 6;

const corpusNow = (s: State) => s.group.bank_balance + s.group.members.reduce((a, m) => a + m.loan_outstanding, 0);

function rowOf(s: State, m: Meeting): HistoryRow {
  const paid = (id: string, type: string) => m.entries.filter((e) => e.member_id === id && e.type === type).reduce((a, e) => a + e.amount, 0);
  const due = dueList(s, m);
  const missed: Record<string, number> = {};
  let recovered = 0;
  for (const d of due) {
    const got = Math.min(paid(d.member_id, "repayment"), d.amount);
    recovered += got;
    if (got < d.amount) missed[d.member_id] = d.amount - got;
  }
  const t = totals(m);
  return {
    id: m.id, date: m.date, present: m.present_member_ids.length, total: s.group.members.length,
    savings_paid: s.group.members.filter((x) => paid(x.id, "savings") > 0).length,
    instalments_due: due.length, instalments_paid: due.filter((d) => paid(d.member_id, "repayment") > 0).length,
    collected: t.collected, closed_with_tally: m.cash_in_box !== null,
    demand: due.reduce((a, d) => a + d.amount, 0), recovered, lent: t.disbursed, corpus: corpusNow(s), missed,
  };
}

function rowsOf(s: State): HistoryRow[] {
  const closed = s.meetings.filter((m) => m.status === "closed").map((m) => rowOf(s, m));
  return [...s.history, ...closed].slice(-WINDOW);
}

function periodOf(s: State, rows: HistoryRow[]): Period {
  const sum = (f: (r: HistoryRow) => number) => rows.reduce((a, r) => a + f(r), 0);
  const rule = s.group.savings_per_meeting;
  return {
    required: WINDOW, held: rows.length, tallied: rows.filter((r) => r.closed_with_tally).length,
    attendance: sum((r) => r.present), member_slots: sum((r) => r.total),
    savings_paid: sum((r) => r.savings_paid) * rule, savings_due: sum((r) => r.total) * rule,
    lent: sum((r) => r.lent || 0),
    avg_corpus: rows.length ? Math.round(sum((r) => r.corpus ?? corpusNow(s)) / rows.length) : corpusNow(s),
    demand: sum((r) => r.demand || 0), recovered: sum((r) => r.recovered || 0),
  };
}

const TIPS: Record<string, { hi: string; en: string }> = {
  meetings: { hi: "हर महीने बैठक ज़रूर करें।", en: "Hold the meeting every month." },
  attendance: { hi: "सब सदस्य बैठक में आएँ।", en: "Get every member to the meeting." },
  savings: { hi: "हर सदस्य हर बैठक में बचत जमा करे।", en: "Every member saves at every meeting." },
  lending: { hi: "समूह का पैसा बैंक में पड़ा है। ज़रूरत हो तो सदस्यों को लोन दें।", en: "The group's own money is sitting idle. Lend more of it to members who need it." },
  repayment: { hi: "किस्त समय पर वापस लें।", en: "Collect instalments on time." },
  books: { hi: "हर बैठक का हिसाब उसी दिन लिखें।", en: "Write up every meeting on the day." },
  cash: { hi: "हर बैठक डिब्बा गिनकर बंद करें।", en: "Close every meeting with a cash count." },
};

function followUps(s: State, rows: HistoryRow[]): FollowUp[] {
  const by = new Map<string, { missed: number; overdue: number }>();
  for (const r of rows) for (const [id, amt] of Object.entries(r.missed || {})) {
    const x = by.get(id) || { missed: 0, overdue: 0 };
    by.set(id, { missed: x.missed + 1, overdue: x.overdue + amt });
  }
  const out: FollowUp[] = [];
  for (const [id, x] of by) {
    const m = s.group.members.find((y) => y.id === id);
    if (m) out.push({ member_id: id, name_hi: m.name_hi, name_en: m.name_en, ...x, loan_outstanding: m.loan_outstanding, instalment: m.instalment });
  }
  return out.sort((a, b) => b.overdue - a.overdue);
}

export function computeHealth(s: State): Health {
  const rows = rowsOf(s);
  const p = periodOf(s, rows);
  const g = gradePeriod(p);
  // Advice to the group skips the lending line: borrowing more is the members' choice, not a score to chase.
  const worst = g.lines.filter((l) => l.key !== "lending").sort((a, b) => (b.max - b.marks) - (a.max - a.marks))[0];
  const pct = (a: number, b: number) => (b <= 0 ? 100 : Math.round((a / b) * 100));
  const sav = pct(p.savings_paid, p.savings_due);
  const rep = pct(p.recovered, p.demand);
  const last = [...s.meetings].reverse().find((m) => m.status === "closed");
  const corpus = corpusNow(s);
  return {
    group_id: s.group.id, score: g.marks, grade: g.grade, bank_ready: g.eligible, lines: g.lines,
    improve: worst && worst.max > worst.marks ? TIPS[worst.key] : null,
    panchasutra: [
      { key: "meetings", label_hi: "नियमित बैठक", label_en: "Regular meetings", ok: p.held >= p.required, value_hi: `${p.required} में से ${p.held}`, value_en: `${p.held} of ${p.required}` },
      { key: "savings", label_hi: "नियमित बचत", label_en: "Regular savings", ok: sav >= 80, value_hi: `${sav}%`, value_en: `${sav}%` },
      { key: "lending", label_hi: "आपसी लोन", label_en: "Regular inter-loaning", ok: p.lent > 0, value_hi: `₹${p.lent.toLocaleString("en-IN")}`, value_en: `₹${p.lent.toLocaleString("en-IN")}` },
      { key: "repayment", label_hi: "समय पर वापसी", label_en: "Timely repayment", ok: rep >= 80, value_hi: `${rep}%`, value_en: `${rep}%` },
      { key: "books", label_hi: "पूरा हिसाब", label_en: "Up-to-date books", ok: p.tallied >= p.required, value_hi: `${p.required} में से ${p.tallied}`, value_en: `${p.tallied} of ${p.required}` },
    ],
    corpus, first_loan: Math.max(6 * corpus, 150000),
    follow_up: followUps(s, rows),
    recent_meetings: rows.map((r) => ({ id: r.id, date: r.date, present: r.present, total: r.total, collected: r.collected, tallied: r.closed_with_tally })),
    trail: (last?.entries || []).map((e) => {
      const m = s.group.members.find((x) => x.id === e.member_id);
      return { name_hi: m?.name_hi || "", name_en: m?.name_en || "", type: e.type, amount: e.amount, source_text: e.source_text };
    }),
    note_en: "Indicative only. Not a credit decision.",
  };
}

/** A block officer's or bank branch's list: the live group, and sample groups graded by the same sheet. */
export function computePortfolio(s: State): PortfolioRow[] {
  const rows = rowsOf(s);
  const p = periodOf(s, rows);
  const g = gradePeriod(p);
  const pct = (a: number, b: number) => (b <= 0 ? 100 : Math.round((a / b) * 100));
  const live: PortfolioRow = {
    id: s.group.id, name_hi: s.group.name_hi, name_en: s.group.name_en, village_hi: s.group.village_hi, village_en: s.group.village_en,
    live: true, members: s.group.members.length, grade: g.grade, marks: g.marks,
    held: p.held, required: p.required, tallied: p.tallied, repayment_pct: pct(p.recovered, p.demand),
    loans_outstanding: s.group.members.reduce((a, m) => a + m.loan_outstanding, 0),
    overdue: followUps(s, rows).reduce((a, f) => a + f.overdue, 0),
  };
  const samples = (portfolio.groups as (Omit<PortfolioRow, "live" | "grade" | "marks" | "held" | "required" | "tallied" | "repayment_pct"> & { period: Period })[]).map((x) => {
    const sg = gradePeriod(x.period);
    return {
      id: x.id, name_hi: x.name_hi, name_en: x.name_en, village_hi: x.village_hi, village_en: x.village_en,
      live: false, members: x.members, grade: sg.grade, marks: sg.marks,
      held: x.period.held, required: x.period.required, tallied: x.period.tallied, repayment_pct: pct(x.period.recovered, x.period.demand),
      loans_outstanding: x.loans_outstanding, overdue: x.overdue,
    };
  });
  return [live, ...samples.sort((a, b) => a.marks - b.marks)];
}
