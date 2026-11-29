// Balances, entries, meetings. Mutates the State it is given; no I/O.
import { transliterate } from "./names";
import { HttpError } from "./types";
import type { Entry, EntryType, Meeting, Member, State, Totals } from "./types";

export const nextId = (s: State, prefix: string) => `${prefix}${++s.seq}`;

export function getMember(s: State, id: string): Member {
  const m = s.group.members.find((x) => x.id === id);
  if (!m) throw new HttpError(404, `member ${id} not found`);
  return m;
}

export function getMeeting(s: State, id: string): Meeting {
  const m = s.meetings.find((x) => x.id === id);
  if (!m) throw new HttpError(404, `meeting ${id} not found`);
  return m;
}

export function findEntry(s: State, id: string): { meeting: Meeting; entry: Entry } {
  for (const meeting of s.meetings) {
    const entry = meeting.entries.find((e) => e.id === id);
    if (entry) return { meeting, entry };
  }
  throw new HttpError(404, `entry ${id} not found`);
}

function apply(s: State, e: Entry, sign: 1 | -1) {
  const m = getMember(s, e.member_id);
  if (e.type === "savings") m.savings_total += sign * e.amount;
  else if (e.type === "repayment") m.loan_outstanding -= sign * e.amount;
  else if (e.type === "loan_disbursed") {
    m.loan_outstanding += sign * e.amount;
    s.group.bank_balance -= sign * e.amount;
    if (sign === 1) m.instalment = Math.round(e.amount / (e.months || 12));
    else if (m.loan_outstanding <= 0) m.instalment = 0;
  }
}

export function addEntry(
  s: State, meeting: Meeting, memberId: string, type: EntryType, amount: number, months: number | null, source: string,
): Entry {
  if (meeting.status !== "open") throw new HttpError(409, "meeting is closed");
  getMember(s, memberId);
  if (!Number.isFinite(amount) || amount <= 0) throw new HttpError(400, "amount must be a positive number");
  const e: Entry = {
    id: nextId(s, "e"), meeting_id: meeting.id, member_id: memberId, type, amount: Math.round(amount),
    months: type === "loan_disbursed" ? months || 12 : null, source_text: source, created_at: new Date().toISOString(),
  };
  meeting.entries.push(e);
  apply(s, e, 1);
  return e;
}

export function updateEntry(s: State, e: Entry, patch: { amount?: number; type?: EntryType; member_id?: string }): Entry {
  const meeting = getMeeting(s, e.meeting_id);
  if (meeting.status !== "open") throw new HttpError(409, "meeting is closed");
  if (patch.member_id) getMember(s, patch.member_id);
  if (patch.amount !== undefined && !(patch.amount > 0)) throw new HttpError(400, "amount must be positive");
  apply(s, e, -1);
  if (patch.amount !== undefined) e.amount = Math.round(patch.amount);
  if (patch.type) e.type = patch.type;
  if (patch.member_id) e.member_id = patch.member_id;
  if (e.type === "loan_disbursed" && !e.months) e.months = 12;
  apply(s, e, 1);
  return e;
}

export function deleteEntry(s: State, id: string) {
  const { meeting, entry } = findEntry(s, id);
  if (meeting.status !== "open") throw new HttpError(409, "meeting is closed");
  apply(s, entry, -1);
  meeting.entries = meeting.entries.filter((x) => x.id !== id);
}

export function totals(meeting: Meeting): Totals {
  const t: Totals = { savings: 0, repayment: 0, interest: 0, fine: 0, collected: 0, disbursed: 0 };
  for (const e of meeting.entries) {
    if (e.type === "loan_disbursed") t.disbursed += e.amount;
    else t[e.type] += e.amount;
  }
  t.collected = t.savings + t.repayment + t.interest + t.fine;
  return t;
}

export function openMeeting(s: State): Meeting {
  const open = s.meetings.find((m) => m.status === "open");
  if (open) return open;
  const meeting: Meeting = {
    id: nextId(s, "mt"), group_id: s.group.id, date: new Date().toISOString().slice(0, 10), status: "open",
    present_member_ids: s.group.members.map((m) => m.id), entries: [], decisions_hi: [], decisions_en: [], cash_in_box: null,
  };
  meeting.due = s.group.members.filter((m) => m.loan_outstanding > 0)
    .map((m) => ({ member_id: m.id, amount: Math.min(m.instalment, m.loan_outstanding) }));
  s.due[meeting.id] = meeting.due.map((d) => d.member_id);
  s.meetings.push(meeting);
  return meeting;
}

export function addMember(s: State, nameHi: string, nameEn?: string): Member {
  const name_hi = nameHi.trim();
  if (!name_hi) throw new HttpError(400, "name_hi is required");
  const latin = !/[ऀ-ॿ]/.test(name_hi);
  const max = Math.max(0, ...s.group.members.map((m) => Number(m.id.slice(1)) || 0));
  const m: Member = {
    id: "m" + String(max + 1).padStart(2, "0"), name_hi,
    name_en: (nameEn || (latin ? name_hi.replace(/\b\w/g, (c) => c.toUpperCase()) : transliterate(name_hi))).trim(),
    role: "member", savings_total: 0, loan_outstanding: 0, instalment: 0,
  };
  s.group.members.push(m);
  const open = s.meetings.find((x) => x.status === "open");
  if (open) open.present_member_ids.push(m.id);
  return m;
}
