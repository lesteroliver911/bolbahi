// Closing a meeting, minutes, LokOS-order CSV and per-member summaries.
import { meetingGaps } from "./gaps";
import { getMeeting, getMember, totals } from "./ledger";
import { HttpError, TYPE_EN, TYPE_HI } from "./types";
import type { CloseResult, MemberSummary, State } from "./types";

export function buildReport(s: State, meetingId: string): CloseResult {
  const meeting = getMeeting(s, meetingId);
  const t = totals(meeting);
  const cash = meeting.cash_in_box ?? 0;
  const difference = cash - t.collected;
  const g = s.group;
  const present = meeting.present_member_ids.length;
  const diffHi = difference < 0 ? `₹${-difference} कम` : difference > 0 ? `₹${difference} ज़्यादा` : "₹0";
  const diffEn = difference < 0 ? `₹${-difference} short` : difference > 0 ? `₹${difference} extra` : "₹0";
  const fineHi = t.fine ? `, जुर्माना ₹${t.fine}` : "";
  const fineEn = t.fine ? `, fine ₹${t.fine}` : "";
  const minutes_hi =
    `दिनांक ${meeting.date} को ${g.name_hi} की बैठक हुई। ${present}/${g.members.length} सदस्य हाज़िर रहीं। ` +
    `बचत ₹${t.savings}, किस्त ₹${t.repayment}, ब्याज ₹${t.interest}${fineHi} जमा हुए। ` +
    `${meeting.decisions_hi.join(" ")}${meeting.decisions_hi.length ? " " : ""}डिब्बे में ₹${cash} मिले, अंतर ${diffHi}।`;
  const minutes_en =
    `On ${meeting.date}, ${g.name_en} held its meeting. ${present}/${g.members.length} members attended. ` +
    `Collected: savings ₹${t.savings}, instalments ₹${t.repayment}, interest ₹${t.interest}${fineEn}. ` +
    `${meeting.decisions_en.join(" ")}${meeting.decisions_en.length ? " " : ""}Cash in box ₹${cash}, difference ${diffEn}.`;
  return { totals: t, cash_in_box: cash, difference, minutes_hi, minutes_en, gaps: meetingGaps(s, meetingId), meeting: structuredClone(meeting) };
}

export function closeMeeting(s: State, meetingId: string, cash: number): CloseResult {
  const meeting = getMeeting(s, meetingId);
  if (meeting.status !== "open") throw new HttpError(409, "meeting already closed");
  if (!Number.isFinite(cash) || cash < 0) throw new HttpError(400, "cash_in_box must be a number");
  meeting.cash_in_box = Math.round(cash);
  meeting.status = "closed";
  s.pending[meetingId] = null;
  return buildReport(s, meetingId);
}

const cell = (v: string | number) => {
  const x = String(v);
  return /[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x;
};

export function meetingCsv(s: State, meetingId: string): string {
  const meeting = getMeeting(s, meetingId);
  const rows: (string | number)[][] = [[
    "section", "meeting_date", "member_name_hi", "member_name_en", "present",
    "savings", "loan_repayment", "interest", "fine", "loan_disbursed", "loan_months",
  ]];
  const sum = (mid: string, type: string) => meeting.entries.filter((e) => e.member_id === mid && e.type === type).reduce((a, e) => a + e.amount, 0);
  for (const m of s.group.members) {
    rows.push([
      "member", meeting.date, m.name_hi, m.name_en, meeting.present_member_ids.includes(m.id) ? "Y" : "N",
      sum(m.id, "savings"), sum(m.id, "repayment"), sum(m.id, "interest"), sum(m.id, "fine"), 0, "",
    ]);
  }
  for (const e of meeting.entries.filter((x) => x.type === "loan_disbursed")) {
    const m = getMember(s, e.member_id);
    rows.push(["loan", meeting.date, m.name_hi, m.name_en, "", "", "", "", "", e.amount, e.months ?? ""]);
  }
  return "﻿# Arranged in LokOS meeting order. Not an official LokOS import file.\n" + rows.map((r) => r.map(cell).join(",")).join("\n") + "\n";
}

export function memberSummary(s: State, meetingId: string, memberId: string): MemberSummary {
  const meeting = getMeeting(s, meetingId);
  const m = getMember(s, memberId);
  const mine = meeting.entries.filter((e) => e.member_id === m.id && e.type !== "loan_disbursed");
  const today = (["savings", "repayment", "interest", "fine"] as const)
    .map((t) => [t, mine.filter((e) => e.type === t).reduce((a, e) => a + e.amount, 0)] as const)
    .filter(([, v]) => v > 0);
  const todayHi = today.map(([t, v]) => `${TYPE_HI[t]} ₹${v}`).join(", ");
  const todayEn = today.map(([t, v]) => `${TYPE_EN[t]} ₹${v}`).join(", ");
  const loanHi = m.loan_outstanding > 0 ? `बाकी लोन ₹${m.loan_outstanding}, किस्त ₹${m.instalment}।` : "कोई लोन बाकी नहीं है।";
  const loanEn = m.loan_outstanding > 0 ? `Loan left ₹${m.loan_outstanding}, instalment ₹${m.instalment}.` : "No loan outstanding.";
  const speak = `${m.name_hi}, आपकी कुल बचत ₹${m.savings_total} है। ${loanHi}${todayHi ? ` आज आपने ${todayHi} जमा किया।` : ""}`;
  return {
    member_id: m.id,
    speak_text_hi: speak,
    text_en: `${m.name_en}: total savings ₹${m.savings_total}. ${loanEn}${todayEn ? ` Today: ${todayEn}.` : ""}`,
    share_text_hi: `*${s.group.name_hi}*\n${meeting.date}\n\n${speak}`,
  };
}
