// The grading sheet a group is marked on before a bank loan.
// Indicators, marks and bands follow a state format for fresh linkage (Odisha Mission Shakti,
// "Format 1", 100 marks, usually the last six months). See docs/RESEARCH.md.
// The real grading is done by the federation or block staff; this is the same sum, done early.
import type { Grade, GradeLine, Period } from "./types";

const ratio = (a: number, b: number) => (b <= 0 ? 1 : Math.min(1, Math.max(0, a / b)));
const r1 = (n: number) => Math.round(n * 10) / 10;
const pc = (a: number, b: number) => Math.round(ratio(a, b) * 100);
const rs = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");

/** Marks for lending the group's own money: amount lent to members ÷ average corpus. */
function velocityMarks(v: number): number {
  return v > 1.5 ? 20 : v > 1 ? 15 : v > 0.5 ? 10 : v > 0.2 ? 5 : 0;
}

/** Up to date in every meeting = full marks, in some = half, in none = no marks. */
const bookMarks = (done: number, required: number, max: number) => (done >= required ? max : done > 0 ? max / 2 : 0);

export function velocity(p: Period): number {
  return p.avg_corpus > 0 ? p.lent / p.avg_corpus : 0;
}

export function gradePeriod(p: Period): Grade {
  const v = velocity(p);
  const lines: GradeLine[] = [
    {
      key: "meetings", label_hi: "बैठकें समय पर", label_en: "Meetings held", max: 10,
      marks: r1(ratio(p.held, p.required) * 10),
      basis_hi: `${p.required} में से ${p.held} बैठकें हुईं`, basis_en: `${p.held} of ${p.required} meetings held`,
    },
    {
      key: "attendance", label_hi: "हाज़िरी", label_en: "Attendance", max: 10,
      marks: r1(ratio(p.attendance, p.member_slots) * 10),
      basis_hi: `औसत हाज़िरी ${pc(p.attendance, p.member_slots)}%`, basis_en: `Average attendance ${pc(p.attendance, p.member_slots)}%`,
    },
    {
      key: "savings", label_hi: "नियमित बचत", label_en: "Regular savings", max: 10,
      marks: r1(ratio(p.savings_paid, p.savings_due) * 10),
      basis_hi: `${rs(p.savings_due)} में से ${rs(p.savings_paid)} जमा`, basis_en: `${rs(p.savings_paid)} saved of ${rs(p.savings_due)} due`,
    },
    {
      key: "lending", label_hi: "अपने पैसे से लोन", label_en: "Lending from own funds", max: 20,
      marks: velocityMarks(v),
      basis_hi: `${rs(p.lent)} लोन दिया, समूह का पैसा ${rs(p.avg_corpus)} (${v.toFixed(2)} गुना)`,
      basis_en: `${rs(p.lent)} lent against a corpus of ${rs(p.avg_corpus)} (velocity ${v.toFixed(2)})`,
    },
    {
      key: "repayment", label_hi: "किस्त समय पर", label_en: "Repayment on time", max: 20,
      marks: r1(ratio(p.recovered, p.demand) * 20),
      basis_hi: `${rs(p.demand)} में से ${rs(p.recovered)} वापस आए`, basis_en: `${rs(p.recovered)} recovered of ${rs(p.demand)} due`,
    },
    {
      key: "books", label_hi: "रजिस्टर हर बैठक में लिखे", label_en: "Books written at every meeting", max: 16,
      marks: bookMarks(p.held, p.required, 16),
      basis_hi: "फ़ैसले, बचत खाता, लोन खाता, पासबुक", basis_en: "Resolution book, savings ledger, loan ledger, passbooks",
    },
    {
      key: "cash", label_hi: "डिब्बा गिनकर बैठक बंद", label_en: "Cash book closed with a count", max: 14,
      marks: bookMarks(p.tallied, p.required, 14),
      basis_hi: `${p.required} में से ${p.tallied} बैठकें डिब्बा गिनकर बंद हुईं`,
      basis_en: `${p.tallied} of ${p.required} meetings closed with a cash count (cash book, general ledger)`,
    },
  ];
  const marks = Math.round(lines.reduce((a, l) => a + l.marks, 0));
  const grade = marks >= 80 ? "A" : marks >= 70 ? "B" : marks >= 60 ? "C" : "D";
  return { grade, marks, eligible: marks >= 70, lines };
}
