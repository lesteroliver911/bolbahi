// The only place the browser talks to the server.
import type {
  CloseResult, Entry, EntryType, Gap, Group, Health, Meeting, MemberSummary, ParseResult, PortfolioRow, Status,
} from "./engine/types";

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    cache: "no-store",
    headers: init?.body ? { "content-type": "application/json" } : undefined,
  });
  if (!res.ok) {
    let msg = res.statusText;
    try { msg = (await res.json()).error || msg; } catch { /* keep status text */ }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}
const post = <T,>(path: string, body?: unknown) =>
  call<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

export const api = {
  status: () => call<Status>("/status"),
  group: () => call<Group[]>("/groups").then((g) => g[0]),
  health: (groupId: string) => call<Health>(`/groups/${groupId}/health`),
  portfolio: () => call<PortfolioRow[]>("/portfolio"),
  gaps: (meetingId: string) => call<Gap[]>(`/meetings/${meetingId}/gaps`),
  openMeeting: (groupId: string) => post<Meeting>(`/groups/${groupId}/meetings`),
  meeting: (id: string) => call<Meeting>(`/meetings/${id}`),
  say: (meetingId: string, text: string, context?: "attendance", assistant = false) =>
    post<ParseResult>(`/meetings/${meetingId}/utterances`, { text, lang: "hi-IN", context, assistant }),
  answer: (meetingId: string, memberId: string) => post<ParseResult>(`/meetings/${meetingId}/answer`, { member_id: memberId }),
  addEntry: (meetingId: string, b: { member_id: string; type: EntryType; amount: number; months?: number }) =>
    post<ParseResult>(`/meetings/${meetingId}/entries`, b),
  editEntry: (id: string, b: { amount?: number; type?: EntryType; member_id?: string }) =>
    call<Entry>(`/entries/${id}`, { method: "PATCH", body: JSON.stringify(b) }),
  removeEntry: (id: string) => call<{ ok: true }>(`/entries/${id}`, { method: "DELETE" }),
  close: (meetingId: string, cash: number) => post<CloseResult>(`/meetings/${meetingId}/close`, { cash_in_box: cash }),
  report: (meetingId: string) => call<CloseResult>(`/meetings/${meetingId}/report`),
  csvUrl: (meetingId: string) => `/api/meetings/${meetingId}/export.csv`,
  summary: (meetingId: string, memberId: string) => call<MemberSummary>(`/meetings/${meetingId}/members/${memberId}/summary`),
  resetDemo: () => post<Group>("/demo/reset"),
};
