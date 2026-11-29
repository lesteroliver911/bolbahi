// Shared types. Money is integer rupees.

export type EntryType = "savings" | "repayment" | "interest" | "fine" | "loan_disbursed";

export type Member = {
  id: string;
  name_hi: string;
  name_en: string;
  aliases?: string[];
  role: "member" | "bookkeeper";
  savings_total: number;
  loan_outstanding: number;
  instalment: number;
};

export type Group = {
  id: string;
  name_hi: string;
  name_en: string;
  village_hi: string;
  village_en: string;
  savings_per_meeting: number;
  interest_pct_month: number;
  bank_balance: number;
  members: Member[];
};

export type Entry = {
  id: string;
  meeting_id: string;
  member_id: string;
  type: EntryType;
  amount: number;
  months: number | null;
  source_text: string;
  created_at: string;
};

export type Meeting = {
  id: string;
  group_id: string;
  date: string;
  status: "open" | "closed";
  present_member_ids: string[];
  entries: Entry[];
  decisions_hi: string[];
  decisions_en: string[];
  cash_in_box: number | null;
  /** Instalments that fell due at this meeting, fixed when it opened. */
  due?: { member_id: string; amount: number }[];
};

export type Question = {
  text_hi: string;
  text_en: string;
  options: { member_id: string; label_hi: string; label_en: string }[];
};

export type ParseKind =
  | "attendance" | "entries" | "loan" | "correction" | "cash" | "member_added" | "check" | "question" | "unknown";

export type ParseResult = {
  kind: ParseKind;
  entries_added: Entry[];
  entries_updated: Entry[];
  present_member_ids: string[] | null;
  question: Question | null;
  cash_in_box: number | null;
  speak_text_hi: string;
  display_en: string;
  meeting: Meeting;
};

export type Totals = {
  savings: number; repayment: number; interest: number; fine: number; collected: number; disbursed: number;
};

export type CloseResult = {
  totals: Totals;
  cash_in_box: number;
  difference: number;
  minutes_hi: string;
  minutes_en: string;
  /** What this meeting left open: who paid nothing, a short instalment, a cash difference. */
  gaps: Gap[];
  meeting: Meeting;
};

export type GapKind =
  | "no_entry" | "savings" | "instalment" | "absent_due" | "question" | "cash_not_counted" | "cash_mismatch";
export type Gap = { kind: GapKind; member_id: string | null; text_hi: string; text_en: string };

export type MemberSummary = { member_id: string; speak_text_hi: string; text_en: string; share_text_hi: string };

/** Six months of a group's meetings, added up. The grading sheet is worked out from this alone. */
export type Period = {
  required: number; held: number; tallied: number;
  attendance: number; member_slots: number;
  savings_paid: number; savings_due: number;
  lent: number; avg_corpus: number;
  demand: number; recovered: number;
};

export type GradeLine = { key: string; label_hi: string; label_en: string; marks: number; max: number; basis_hi: string; basis_en: string };
export type Grade = { grade: "A" | "B" | "C" | "D"; marks: number; eligible: boolean; lines: GradeLine[] };

export type FollowUp = {
  member_id: string; name_hi: string; name_en: string;
  missed: number; overdue: number; loan_outstanding: number; instalment: number;
};

export type Health = {
  group_id: string;
  score: number;
  grade: Grade["grade"];
  bank_ready: boolean;
  lines: GradeLine[];
  /** The line that loses the most marks, in plain words, for the group itself. */
  improve: { hi: string; en: string } | null;
  panchasutra: { key: string; label_hi: string; label_en: string; ok: boolean; value_hi: string; value_en: string }[];
  corpus: number;
  first_loan: number;
  follow_up: FollowUp[];
  recent_meetings: { id?: string; date: string; present: number; total: number; collected: number; tallied: boolean }[];
  /** The latest meeting's entries with the sentence each one came from. */
  trail: { name_hi: string; name_en: string; type: EntryType; amount: number; source_text: string }[];
  note_en: "Indicative only. Not a credit decision.";
};

export type PortfolioRow = {
  id: string; name_hi: string; name_en: string; village_hi: string; village_en: string;
  live: boolean; members: number; grade: Grade["grade"]; marks: number;
  held: number; required: number; tallied: number; repayment_pct: number;
  loans_outstanding: number; overdue: number;
};

export type Status = { voice_engine: "browser" | "sarvam"; sarvam_configured: boolean; llm_configured: boolean };

export type HistoryRow = {
  /** Set for meetings recorded in this app, so they can be opened. */
  id?: string;
  date: string; present: number; total: number; savings_paid: number;
  instalments_due: number; instalments_paid: number; collected: number; closed_with_tally: boolean;
  /** Rupees due and recovered on instalments, rupees lent from the group's own money, and its corpus. */
  demand?: number; recovered?: number; lent?: number; corpus?: number;
  /** Member id to rupees not paid at this meeting. */
  missed?: Record<string, number>;
};

export type Pair = { type: EntryType; amount: number; months?: number | null };

export type Pending =
  | { kind: "name"; pairs: Pair[]; options: string[]; source: string }
  | { kind: "type"; member_id: string; amount: number; source: string };

export type State = {
  group: Group;
  history: HistoryRow[];
  meetings: Meeting[];
  due: Record<string, string[]>;
  pending: Record<string, Pending | null>;
  seq: number;
};

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const TYPE_HI: Record<EntryType, string> = {
  savings: "बचत", repayment: "किस्त", interest: "ब्याज", fine: "जुर्माना", loan_disbursed: "लोन",
};
export const TYPE_EN: Record<EntryType, string> = {
  savings: "savings", repayment: "instalment", interest: "interest", fine: "fine", loan_disbursed: "loan",
};
export const TYPE_ORDER: EntryType[] = ["savings", "repayment", "interest", "fine", "loan_disbursed"];
