// "What is left?": what a meeting has not covered yet, worked out from the roster and the loans.
// No AI. The same list serves the bookkeeper during the meeting and the summary after it.
import { getMeeting, getMember, totals } from "./ledger";
import type { Gap, Meeting, State } from "./types";

const rs = (n: number) => `₹${n}`;

/** Instalments due at this meeting. Older saved meetings only kept the member ids. */
export function dueList(s: State, meeting: Meeting): { member_id: string; amount: number }[] {
  if (meeting.due) return meeting.due;
  return (s.due[meeting.id] || []).map((id) => ({ member_id: id, amount: getMember(s, id).instalment }));
}

export function meetingGaps(s: State, meetingId: string): Gap[] {
  const meeting = getMeeting(s, meetingId);
  const rule = s.group.savings_per_meeting;
  const due = new Map(dueList(s, meeting).map((d) => [d.member_id, d.amount]));
  const gaps: Gap[] = [];
  const paid = (id: string, type: string) =>
    meeting.entries.filter((e) => e.member_id === id && e.type === type).reduce((a, e) => a + e.amount, 0);

  for (const m of s.group.members) {
    const owes = due.get(m.id) || 0;
    if (!meeting.present_member_ids.includes(m.id)) {
      const got = paid(m.id, "repayment");
      if (owes > got) gaps.push({
        kind: "absent_due", member_id: m.id,
        text_hi: `${m.name_hi} नहीं आईं, किस्त ${rs(owes - got)} बाकी।`,
        text_en: `${m.name_en} was absent, instalment ${rs(owes - got)} not paid.`,
      });
      continue;
    }
    if (!meeting.entries.some((e) => e.member_id === m.id)) {
      gaps.push({
        kind: "no_entry", member_id: m.id,
        text_hi: `${m.name_hi}: कुछ दर्ज नहीं।${owes ? ` किस्त ${rs(owes)} भी बाकी।` : ""}`,
        text_en: `${m.name_en}: nothing recorded.${owes ? ` Instalment ${rs(owes)} is also due.` : ""}`,
      });
      continue;
    }
    const saved = paid(m.id, "savings");
    if (saved < rule) gaps.push({
      kind: "savings", member_id: m.id,
      text_hi: saved ? `${m.name_hi}: बचत ${rs(rule)} होनी थी, ${rs(saved)} आई।` : `${m.name_hi}: बचत ${rs(rule)} नहीं आई।`,
      text_en: saved ? `${m.name_en}: savings ${rs(saved)} of ${rs(rule)}.` : `${m.name_en}: savings ${rs(rule)} not paid.`,
    });
    const got = paid(m.id, "repayment");
    if (owes > got) gaps.push({
      kind: "instalment", member_id: m.id,
      text_hi: got ? `${m.name_hi}: किस्त ${rs(owes)} होनी थी, ${rs(got)} आई।` : `${m.name_hi}: किस्त ${rs(owes)} नहीं आई।`,
      text_en: got ? `${m.name_en}: instalment ${rs(got)} of ${rs(owes)}.` : `${m.name_en}: instalment ${rs(owes)} not paid.`,
    });
  }

  if (s.pending[meeting.id]) gaps.push({
    kind: "question", member_id: null, text_hi: "एक सवाल का जवाब बाकी है।", text_en: "One question is still unanswered.",
  });
  if (meeting.cash_in_box === null) {
    if (meeting.status === "open") gaps.push({
      kind: "cash_not_counted", member_id: null, text_hi: "डिब्बा गिनना बाकी है।", text_en: "The cash box is not counted yet.",
    });
  } else {
    const diff = meeting.cash_in_box - totals(meeting).collected;
    if (diff !== 0) gaps.push({
      kind: "cash_mismatch", member_id: null,
      text_hi: `डिब्बे में ${rs(Math.abs(diff))} ${diff < 0 ? "कम" : "ज़्यादा"}।`,
      text_en: `Cash box ${rs(Math.abs(diff))} ${diff < 0 ? "short" : "extra"}.`,
    });
  }
  return gaps;
}

/** The list as one spoken reply. Long lists are cut so she is not read a whole register. */
export function gapsReply(gaps: Gap[]): { hi: string; en: string } {
  if (!gaps.length) return { hi: "सब पूरा है। बैठक बंद कर सकती हैं।", en: "Everything is covered. You can close the meeting." };
  if (gaps.length === 1 && gaps[0].kind === "cash_not_counted") {
    return { hi: "सबका हिसाब हो गया। बस डिब्बा गिनना बाकी है।", en: "Everyone is recorded. Only the cash count is left." };
  }
  const head = gaps.slice(0, 4);
  const more = gaps.length - head.length;
  return {
    hi: `${gaps.length === 1 ? "एक बात बाकी है" : `${gaps.length} बातें बाकी हैं`}। ${head.map((g) => g.text_hi).join(" ")}${more ? ` और ${more} बातें।` : ""}`,
    en: `${gaps.length === 1 ? "One thing left" : `${gaps.length} things left`}. ${head.map((g) => g.text_en).join(" ")}${more ? ` And ${more} more.` : ""}`,
  };
}

/**
 * Assistant mode: when the room moves on from a member, is anything short for her?
 * Only money gaps count here (savings or instalment), so the app speaks up rarely and only when it matters.
 */
export function nudgeFor(s: State, meetingId: string, memberId: string): Gap | null {
  return meetingGaps(s, meetingId).find((g) => g.member_id === memberId && (g.kind === "savings" || g.kind === "instalment")) ?? null;
}
