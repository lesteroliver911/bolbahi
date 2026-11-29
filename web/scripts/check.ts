// `npm test`: every case in fixtures/ must pass. No server needed.
import assert from "node:assert/strict";
import demo from "../src/data/demo-group.json";
import script from "../src/data/demo-meeting.json";
import assistantScript from "../src/data/demo-assistant.json";
import cases from "../src/data/parser-cases.json";
import { closeMeeting, meetingCsv, memberSummary } from "../src/lib/engine/exports";
import { meetingGaps, nudgeFor } from "../src/lib/engine/gaps";
import { computeHealth, computePortfolio } from "../src/lib/engine/health";
import { openMeeting } from "../src/lib/engine/ledger";
import { findMentions } from "../src/lib/engine/names";
import { parseAmount, tokens } from "../src/lib/engine/numbers";
import { answerPending, processUtterance } from "../src/lib/engine/parse";
import type { ParseResult, State } from "../src/lib/engine/types";
import { seedState } from "../src/lib/store";

let passed = 0;
const nfc = (s: string) => s.normalize("NFC");
function ok(name: string, fn: () => void) {
  try { fn(); passed++; } catch (e) { console.error(`FAIL ${name}\n  ${(e as Error).message}`); process.exitCode = 1; }
}
const fresh = (): { s: State; id: string } => { const s = seedState(); return { s, id: openMeeting(s).id }; };

// Numbers
for (const [text, want] of cases.numbers as [string, number][]) ok(`number "${text}"`, () => assert.equal(parseAmount(text), want));

// Names
const roster = seedState().group.members;
for (const c of cases.names) ok(`name "${c.text}"`, () => {
  const ids = findMentions(tokens(c.text), roster, () => false).flatMap((m) => m.cands.map((x) => x.id));
  assert.deepEqual(ids, c.expect_member_ids);
});

// Intents
for (const c of cases.intents as any[]) ok(`intent "${c.text}"`, () => {
  const { s, id } = fresh();
  const r = processUtterance(s, id, c.text);
  assert.equal(r.kind, c.kind);
  if (c.entries) assert.deepEqual(r.entries_added.map((e) => [e.member_id, e.type, e.amount]), c.entries);
  if (c.cash_in_box !== undefined) assert.equal(r.cash_in_box, c.cash_in_box);
});

// How Chrome actually writes Hindi: Devanagari digits, short vowels, English words in Devanagari.
const variants: [string, string, string, number][] = [
  ["सुनिता देवी बचत 100 किश्त 500", "m01", "savings", 100],
  ["सुनीता देवी सेविंग्स १०० इंस्टॉलमेंट ५००", "m01", "savings", 100],
  ["मिना बचत ₹100", "m03", "savings", 100],
  ["गीता की बचत सौ रुपये", "m07", "savings", 100],
  ["Meena Devi savings 100", "m03", "savings", 100],
  ["पूजा बचत 100 किश्त साढ़े पाँच सौ", "m08", "savings", 100],
];
for (const [text, id, type, amt] of variants) ok(`variant "${text}"`, () => {
  const { s, id: mid } = fresh();
  const r = processUtterance(s, mid, text);
  assert.equal(r.kind, "entries");
  assert.deepEqual([r.entries_added[0].member_id, r.entries_added[0].type, r.entries_added[0].amount], [id, type, amt]);
});
ok("name without amount asks for the amount", () => {
  const { s, id } = fresh();
  const r = processUtterance(s, id, "सुनीता देवी");
  assert.equal(r.kind, "unknown");
  assert.ok(r.speak_text_hi.includes("कितने रुपये"));
});

// Attendance as people really say it, on the attendance step.
for (const [text, absent] of [
  ["Geeta Devi did not come", ["m07"]], ["Geeta Devi didnot come", ["m07"]], ["Geeta Devi", ["m07"]],
  ["गीता देवी", ["m07"]], ["कमला और रेखा", ["m04", "m05"]], ["Kamla Rekha absent", ["m04", "m05"]],
  ["everyone came except Kamla", ["m04"]], ["sab aaye", []], ["सब हाजिर हैं", []],
] as [string, string[]][]) ok(`attendance "${text}"`, () => {
  const { s, id } = fresh();
  const r = processUtterance(s, id, text, "attendance");
  assert.equal(r.kind, "attendance");
  assert.deepEqual(s.group.members.filter((m) => !r.present_member_ids!.includes(m.id)).map((m) => m.id), absent);
});

// Assistant mode: the whole room is heard. Chatter changes nothing, money that is short is flagged,
// and the books end exactly like the guided sample meeting.
for (const lang of ["hi", "en"] as const) {
  const s = seedState();
  const id = openMeeting(s).id;
  let prev: string | null = null;
  for (const step of assistantScript.steps) {
    const before = JSON.stringify(s.meetings[0].entries);
    const r = processUtterance(s, id, step[lang], undefined, true);
    ok(`assistant[${lang}] step ${step.n} "${step[lang]}"`, () => {
      assert.equal(r.kind, step.kind);
      if (step.kind === "unknown") assert.equal(JSON.stringify(s.meetings[0].entries), before, "chatter must not change the books");
    });
    const cur = r.entries_added.length ? r.entries_added[r.entries_added.length - 1].member_id : null;
    if (cur && prev && cur !== prev) {
      const n = nudgeFor(s, id, prev);
      ok(`assistant[${lang}] nudge after step ${step.n}`, () => {
        if ("nudge_member" in step) assert.equal(n?.text_hi.normalize("NFC"), assistantScript.nudge_hi.normalize("NFC"));
        else assert.equal(n, null, `unexpected nudge: ${n?.text_en}`);
      });
    }
    if (cur) prev = cur;
  }
  const closed = closeMeeting(s, id, assistantScript.close.cash_in_box);
  ok(`assistant[${lang}] books match the guided meeting`, () => {
    const f = script.final as { totals: unknown; difference: number; members: Record<string, unknown> };
    assert.deepEqual(closed.totals, f.totals);
    assert.equal(closed.difference, f.difference);
    for (const m of s.group.members) assert.deepEqual({ savings_total: m.savings_total, loan_outstanding: m.loan_outstanding, instalment: m.instalment }, f.members[m.id], m.id);
  });
}
for (const [text, why] of [
  ["नहीं, वो दो दिन बाद आएगी", "a 'no' sentence that is not a correction"],
  ["गीता के घर दो बकरी आई", "a name and a number with no money word"],
  ["हाँ हाँ ठीक है", "agreement"],
] as [string, string][]) ok(`assistant ignores ${why}`, () => {
  const s = seedState(); const id = openMeeting(s).id;
  processUtterance(s, id, "गीता, बचत सौ", undefined, true);
  const before = JSON.stringify(s.meetings[0].entries);
  const r = processUtterance(s, id, text, undefined, true);
  assert.equal(r.kind, "unknown");
  assert.equal(JSON.stringify(s.meetings[0].entries), before);
});
ok("assistant keeps a pending question through chatter", () => {
  const s = seedState(); const id = openMeeting(s).id;
  assert.equal(processUtterance(s, id, "सुनीता, बचत सौ", undefined, true).kind, "question");
  assert.equal(processUtterance(s, id, "चाय ठंडी हो गई", undefined, true).kind, "unknown");
  const r = processUtterance(s, id, "कुमारी", undefined, true);
  assert.deepEqual(r.entries_added.map((e) => e.member_id), ["m02"]);
});

// The scripted demo meeting
function runDemo(field: "utterance_hi" | "utterance_roman" | "utterance_en") {
  const s = seedState();
  let id = "";
  let closed: ReturnType<typeof closeMeeting> | null = null;
  for (const step of script.steps as any[]) {
    const label = `demo[${field}] step ${step.n}`;
    if (step.action === "reset") continue;
    if (step.action === "open_meeting") { id = openMeeting(s).id; ok(label, () => assert.equal(s.meetings[0].entries.length, 0)); continue; }
    if (step.action === "close") { closed = closeMeeting(s, id, step.body.cash_in_box); continue; }
    const r: ParseResult = processUtterance(s, id, step[field]);
    const ex = step.expect;
    ok(label, () => {
      assert.equal(r.kind, ex.kind);
      if (field === "utterance_hi" && ex.speak_text_hi) assert.equal(nfc(r.speak_text_hi), nfc(ex.speak_text_hi));
      if (ex.present_member_ids) assert.deepEqual(r.present_member_ids, ex.present_member_ids);
      if (ex.entries_added) assert.deepEqual(r.entries_added.map((e) => ({ member_id: e.member_id, type: e.type, amount: e.amount, ...(e.type === "loan_disbursed" ? { months: e.months } : {}) })), ex.entries_added);
      if (ex.entries_updated) assert.deepEqual(r.entries_updated.map((e) => ({ member_id: e.member_id, type: e.type, amount: e.amount })), ex.entries_updated);
      if (ex.question_option_member_ids) assert.deepEqual(r.question?.options.map((o) => o.member_id), ex.question_option_member_ids);
      if (ex.cash_in_box !== undefined) assert.equal(r.cash_in_box, ex.cash_in_box);
      if (ex.decision_hi) assert.equal(nfc(r.meeting.decisions_hi[0]), nfc(ex.decision_hi));
    });
  }
  const f = script.final as any;
  ok(`demo[${field}] final`, () => {
    assert.ok(closed);
    assert.deepEqual(closed!.totals, f.totals);
    assert.equal(closed!.cash_in_box, f.cash_in_box);
    assert.equal(closed!.difference, f.difference);
    assert.equal(s.group.bank_balance, f.bank_balance);
    for (const m of s.group.members) assert.deepEqual({ savings_total: m.savings_total, loan_outstanding: m.loan_outstanding, instalment: m.instalment }, f.members[m.id], m.id);
    assert.equal(closed!.meeting.present_member_ids.length, f.present_count);
    assert.equal(closed!.meeting.decisions_hi.length, f.decisions_count);
    const h = computeHealth(s);
    assert.equal(h.score, f.health_after_close.score);
    assert.equal(h.grade, f.health_after_close.grade);
    assert.equal(h.bank_ready, f.health_after_close.bank_ready);
    assert.deepEqual(closed!.gaps.map((g) => `${g.kind}:${g.member_id || ""}`), f.gaps);
  });
  return { s, id };
}
const { s: done, id: doneId } = runDemo("utterance_hi");
runDemo("utterance_roman");
runDemo("utterance_en");

ok("health before demo", () => {
  const h = computeHealth(seedState());
  assert.equal(h.score, demo.expected_health_before_demo.score);
  assert.equal(h.grade, demo.expected_health_before_demo.grade);
  assert.deepEqual(Object.fromEntries(h.lines.map((l) => [l.key, l.marks])), demo.expected_health_before_demo.lines);
  assert.equal(h.lines.reduce((a, l) => a + l.max, 0), 100);
  assert.deepEqual(h.follow_up.map((x) => [x.member_id, x.missed, x.overdue]), [["m10", 2, 500], ["m07", 1, 300]]);
  assert.equal(h.first_loan, 6 * 58000);
});

// "What is left?": the gap check, asked by voice and shown before closing.
ok("gaps on a new meeting", () => {
  const { s, id } = fresh();
  const g = meetingGaps(s, id);
  assert.equal(g.filter((x) => x.kind === "no_entry").length, 12);
  assert.equal(g[g.length - 1].kind, "cash_not_counted");
});
ok("gaps: short savings, missed instalment, absent with a loan", () => {
  const { s, id } = fresh();
  processUtterance(s, id, "Geeta Devi did not come", "attendance");
  processUtterance(s, id, "Sunita Devi, savings 50");
  const kinds = meetingGaps(s, id).filter((x) => x.member_id === "m01" || x.member_id === "m07").map((x) => `${x.kind}:${x.member_id}`);
  assert.deepEqual(kinds, ["savings:m01", "instalment:m01", "absent_due:m07"]);
});
for (const text of ["क्या बाकी है", "कुछ छूटा तो नहीं", "kya baki hai", "what is left", "anything missing?"]) ok(`check "${text}"`, () => {
  const { s, id } = fresh();
  processUtterance(s, id, "Meena, savings 100");
  const r = processUtterance(s, id, text);
  assert.equal(r.kind, "check");
  assert.equal(r.meeting.entries.length, 1);
  assert.ok(r.display_en.startsWith("12 things left"));
});
ok("check does not drop a pending question", () => {
  const { s, id } = fresh();
  assert.equal(processUtterance(s, id, "Sunita, savings 100").kind, "question");
  assert.equal(processUtterance(s, id, "kya baki hai").kind, "check");
  assert.equal(processUtterance(s, id, "Kumari").kind, "entries");
});
ok("block view grades every group on the same sheet", () => {
  const rows = computePortfolio(seedState());
  assert.equal(rows.length, 8);
  assert.deepEqual([rows[0].live, rows[0].grade, rows[0].marks], [true, "B", 74]);
  assert.deepEqual([...new Set(rows.map((r) => r.grade))].sort(), ["A", "B", "C", "D"]);
});
ok("csv", () => {
  const csv = meetingCsv(done, doneId);
  assert.ok(csv.includes("# Arranged in LokOS meeting order. Not an official LokOS import file."));
  assert.equal(csv.trim().split("\n").length, 1 + 1 + 12 + 1);
  assert.ok(csv.split("\n").some((l) => l.startsWith("loan,") && l.includes("10000,10")));
});
ok("member summary", () => assert.ok(memberSummary(done, doneId, "m01").speak_text_hi.includes("₹2500")));
ok("tap-mode type question", () => {
  const { s, id } = fresh();
  const r = processUtterance(s, id, "रेखा, तीन सौ");
  assert.equal(r.kind, "question");
  const a = answerPending(s, id, "m05|repayment");
  assert.equal(a.entries_added[0].type, "repayment");
});
console.log(process.exitCode ? "\nSome checks FAILED" : `\nAll ${passed} checks passed`);
