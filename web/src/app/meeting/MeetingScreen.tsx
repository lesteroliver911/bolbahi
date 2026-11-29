"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ChevronRight, Ear, Keyboard, ListChecks, Mic, Pause, Play, Send, Sparkles, Square, X } from "lucide-react";
import { EntryCard } from "@/components/EntryCard";
import { NumberPad } from "@/components/NumberPad";
import { TapSheet } from "@/components/TapSheet";
import type { TapResult } from "@/components/TapSheet";
import { Bi, Button, Sheet } from "@/components/ui";
import { api } from "@/lib/api";
import demoScript from "@/data/demo-meeting.json";
import assistantScript from "@/data/demo-assistant.json";
import type { Entry, Gap, Group, Meeting, ParseResult, Status } from "@/lib/engine/types";
import { TYPE_EN, TYPE_HI } from "@/lib/engine/types";
import { dateEn, dateHi, inr } from "@/lib/format";
import { LangSwitch, useLang } from "@/lib/lang";
import { S } from "@/lib/strings";
import { speak, stopSpeaking, useListener, useVoice } from "@/lib/voice";

const YES = /^(हाँ|हां|हा|haan|han|ha|yes|yeah)\b/i;
/** "Everyone is here", said in the room. */
const EVERYONE = /(सब|सभी|सारी|sab|everyone|everybody|all)\b.*(आ|हाज़िर|हाजिर|here|present|came)/i;
/** Said on the attendance page to move on. */
const DONE = /^(बस|बस इतना|हो गया|हो गई|आगे|आगे बढ़ो|आगे चलो|done|continue|next|that'?s all|that is all)[\s.!।]*$/i;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Two = { hi: string; en: string };
type Step = { action: string; utterance_hi?: string; utterance_en?: string; body?: { cash_in_box: number } };

export function MeetingScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const demoParam = params.get("demo");
  const listenStart = params.get("mode") === "listen"; // real meeting, assistant listening from the start
  const demo = demoParam === "1" || demoParam === "assistant"; // plays by itself
  const walk = demoParam === "walk" || demoParam === "walk-assistant"; // same sample, moved on by tapping Next
  const assistantDemo = demoParam === "assistant" || demoParam === "walk-assistant";
  const { lang, t } = useLang();
  const langRef = useRef(lang);
  langRef.current = lang;
  /** Speak a two-language line in whichever language is on. */
  const say = useCallback((x: Two) => {
    const out = () => speak(langRef.current === "hi" ? x.hi : x.en, langRef.current);
    const l = listenerRef.current;
    return l?.on ? l.hold(out) : out();
  }, []);

  const [group, setGroup] = useState<Group | null>(null);
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [live, setLive] = useState(false); // false = attendance step
  const [absent, setAbsent] = useState<string[]>([]);
  const [prompt, setPrompt] = useState<Two>({ hi: S.askAbsent, en: S.askAbsentEn });
  const [heard, setHeard] = useState("");
  const [reply, setReply] = useState<Two | null>(null);
  const [notUnderstood, setNotUnderstood] = useState(false);
  const [toast, setToast] = useState<Two | null>(null);
  const [question, setQuestion] = useState<ParseResult["question"]>(null);
  const [tapFor, setTapFor] = useState<string | null>(null); // null = closed, "" = pick a member first
  const [tapMode, setTapMode] = useState(false);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [showCash, setShowCash] = useState(false);
  const [gaps, setGaps] = useState<Gap[] | null>(null); // the "what is left?" sheet; null = closed
  const [closeGaps, setCloseGaps] = useState<Gap[]>([]); // shown above the close button
  const [cashText, setCashText] = useState("");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [demoState, setDemoState] = useState<"off" | "running" | "paused">(demo ? "running" : "off");
  const [assistantView, setAssistantView] = useState(assistantDemo); // the room is being listened to
  const [walkI, setWalkI] = useState(0); // next sample line in click-through mode
  const assistantRef = useRef(assistantDemo); // only the assistant talks back; step by step stays quiet
  assistantRef.current = assistantView;
  const [ignored, setIgnored] = useState<string[]>([]); // sentences the assistant heard and left alone
  const lastMember = useRef<string | null>(null);
  const nudged = useRef(new Set<string>());
  const listenerRef = useRef<{ on: boolean; hold: (fn: () => Promise<void>) => Promise<void> } | null>(null);
  const meetingRef = useRef<Meeting | null>(null);
  const groupRef = useRef<Group | null>(null);
  const finishRef = useRef<() => void>(() => {});
  const liveRef = useRef(false);
  const demoCtl = useRef({ paused: false, stopped: false });
  meetingRef.current = meeting;
  groupRef.current = group;
  liveRef.current = live;

  useEffect(() => { api.status().then(setStatus).catch(() => {}); }, []);

  const refresh = useCallback(async (id: string) => {
    const [m, g] = await Promise.all([api.meeting(id), api.group()]);
    setMeeting(m); setGroup(g);
  }, []);

  /** Show a parse result, speak it, and tell her what to do next. Resolves when the app has finished speaking. */
  const show = useCallback(async (r: ParseResult, before?: Meeting | null, quiet = false) => {
    setMeeting(r.meeting);
    api.group().then(setGroup).catch(() => {});
    setReply({ hi: r.speak_text_hi, en: r.display_en });
    setNotUnderstood(r.kind === "unknown");
    setQuestion(r.question);
    if (r.kind === "attendance") setLive(true);
    const upd = r.entries_updated[0];
    const old = r.kind === "correction" && before && upd ? before.entries.find((e) => e.id === upd.id) : undefined;
    setToast(old && upd ? { hi: `ठीक किया: ${inr(old.amount)} की जगह ${inr(upd.amount)}`, en: `Corrected: ${inr(old.amount)} to ${inr(upd.amount)}` } : null);

    let next = { hi: S.next, en: S.nextEn };
    if (r.kind === "attendance") next = { hi: S.askMoney, en: S.askMoneyEn };
    else if (r.kind === "entries" || r.kind === "loan" || r.kind === "correction") {
      const done = r.meeting.present_member_ids.every((id) => r.meeting.entries.some((e) => e.member_id === id));
      if (done) next = { hi: S.allDone, en: S.allDoneEn };
    } else if (r.kind === "cash") { setShowCash(true); next = { hi: S.confirmClose, en: S.confirmCloseEn }; }
    if (r.kind === "check") api.gaps(r.meeting.id).then(setGaps).catch(() => {});
    const tail = quiet || r.kind === "question" || r.kind === "unknown" || r.kind === "check";
    if (!tail) setPrompt(next);
    // The assistant listens to a room full of people: it only speaks to ask, to answer "what's left?",
    // to read the attendance and the cash count, never to read back each entry.
    const speakIt = !quiet || ["question", "check", "cash", "attendance"].includes(r.kind);
    if (speakIt && !walk && assistantRef.current) await say({ hi: r.speak_text_hi + (tail ? "" : ` ${next.hi}`), en: r.display_en + (tail ? "" : ` ${next.en}`) });
    if (r.kind === "check" && demo) setGaps(null); // the sample meeting moves on by itself
  }, [say, demo, walk]);

  const close = useCallback(async (cash: number) => {
    const m = meetingRef.current;
    if (!m) return;
    await api.close(m.id, cash);
    stopSpeaking();
    router.push(`/summary/${m.id}`);
  }, [router]);

  /** Attendance page: one sentence marks who is absent and the page stays put. "Done" moves on.
   *  From the listening assistant, anything that isn't about attendance is room chatter and is left out quietly. */
  const attendanceLine = useCallback(async (m: Meeting, text: string, fromRoom: boolean) => {
    if (DONE.test(text.trim())) { if (!fromRoom) voice.done(); finishRef.current(); return; }
    setBusy(true);
    try {
      const r = await api.say(m.id, text, "attendance");
      const g = groupRef.current;
      const gone = r.kind === "attendance" && g ? g.members.filter((x) => !r.meeting.present_member_ids.includes(x.id)) : [];
      // From the room, a sentence with no absent name only counts if it says everyone is here.
      const roomChatter = fromRoom && gone.length === 0 && !EVERYONE.test(text);
      if (r.kind === "attendance" && g && !roomChatter) {
        setAbsent((prev) => [...new Set([...prev, ...gone.map((x) => x.id)])]);
        setNotUnderstood(false);
        setReply(gone.length
          ? { hi: `${gone.map((x) => x.name_hi).join(", ")}: नहीं आईं। और नाम बोलिए, या “हो गया” कहिए।`, en: `${gone.map((x) => x.name_en).join(", ")}: marked absent. Say more names, or say "done".` }
          : { hi: "सब आए हैं। “हो गया” कहिए या आगे बढ़िए।", en: `Everyone is here. Say "done" or tap continue.` });
      } else if (fromRoom) {
        setIgnored((x) => [...x, text]);
      } else {
        setNotUnderstood(true);
        setReply({ hi: "नाम समझ नहीं आया। फिर बोलिए, या नाम दबाइए।", en: "Didn't catch a name. Say it again, or tap the name." });
      }
    } catch (e) { setToast({ hi: (e as Error).message, en: (e as Error).message }); }
    finally { setBusy(false); if (!fromRoom) voice.done(); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleText = useCallback(async (text: string, tapped = false) => {
    const m = meetingRef.current;
    if (!m || !text.trim()) return;
    setHeard(tapped ? "" : text);
    setReply(null);
    if (YES.test(text.trim()) && m.cash_in_box !== null && !listenerRef.current?.on) { await close(m.cash_in_box); return; }
    // Attendance page: each sentence only marks who is absent. She moves on when she says "done" or taps continue.
    if (!liveRef.current && !tapped && !demo && !walk) { await attendanceLine(m, text, false); return; }
    setBusy(true);
    try { await show(await api.say(m.id, text, liveRef.current ? undefined : "attendance"), m); }
    catch (e) { setToast({ hi: (e as Error).message, en: (e as Error).message }); }
    finally { setBusy(false); voice.done(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, close]);

  const voice = useVoice(handleText, (n) => {
    if (n >= 2) { setTapMode(true); setTapFor(""); }
  });
  /** After entries for a new member, speak up if the member before her is short. */
  const nudgeAfter = useCallback(async (r: ParseResult) => {
    const cur = r.entries_added.length ? r.entries_added[r.entries_added.length - 1].member_id : null;
    if (!cur) return;
    const prev = lastMember.current;
    lastMember.current = cur;
    if (!prev || prev === cur || nudged.current.has(prev)) return;
    const g = (await api.gaps(r.meeting.id)).find((x) => x.member_id === prev && (x.kind === "savings" || x.kind === "instalment"));
    if (!g) return;
    nudged.current.add(prev);
    setToast({ hi: g.text_hi, en: g.text_en });
    if (!walk) await say({ hi: g.text_hi, en: g.text_en });
  }, [say, walk]);

  /** Assistant mode: every sentence the room says comes here. */
  const handleRoom = useCallback(async (text: string) => {
    const m = meetingRef.current;
    if (!m || m.status !== "open") return;
    setHeard(text);
    setReply(null);
    if (!liveRef.current && !demo && !walk) { await attendanceLine(m, text, true); return; }
    const r = await api.say(m.id, text, undefined, true);
    if (r.kind === "unknown") { setIgnored((x) => [...x, text]); setNotUnderstood(false); return; }
    await show(r, m, true);
    await nudgeAfter(r);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, nudgeAfter, attendanceLine]);

  const listener = useListener(handleRoom);
  listenerRef.current = listener;
  useEffect(() => { if (listener.state === "blocked" || listener.state === "unsupported") setAssistantView(false); }, [listener.state]);
  const toggleAssistant = () => {
    if (listener.on) { listener.stop(); setAssistantView(false); return; }
    setAssistantView(true);
    assistantRef.current = true;
    listener.start();
    if (liveRef.current) say({ hi: "मैं बैठक सुन रही हूँ। कुछ छूटा तो बताऊँगी।", en: "I am listening to the meeting. I will tell you if something is missed." });
    else {
      setPrompt({ hi: "आज कौन नहीं आया? बस बोलिए, मैं सुन रही हूँ।", en: "Who did not come today? Just say it, I'm listening." });
      say({ hi: "मैं बैठक सुन रही हूँ। पहले बताइए, आज कौन नहीं आया?", en: "I am listening. First, who did not come today?" });
    }
  };

  // "Start meeting, let it listen": switch the listener on once the meeting is open.
  const listenStarted = useRef(false);
  useEffect(() => {
    if (!listenStart || demo || walk || !meeting || listenStarted.current) return;
    listenStarted.current = true;
    toggleAssistant();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listenStart, demo, walk, meeting]);

  const noVoice = voice.state === "unsupported" || voice.state === "blocked";
  useEffect(() => { if (noVoice) setTapMode(true); }, [noVoice]);

  // Before closing, show who is still open so nothing is found missing after the meeting.
  useEffect(() => {
    const m = meetingRef.current;
    if (showCash && m) api.gaps(m.id).then((g) => setCloseGaps(g.filter((x) => x.member_id))).catch(() => {});
  }, [showCash, meeting?.entries.length]);

  // Click-through sample: fresh books, nothing plays until she taps Next, and the app stays quiet.
  useEffect(() => {
    if (!walk) return;
    (async () => {
      await api.resetDemo();
      const g = await api.group();
      const m = await api.openMeeting(g.id);
      setGroup(g); setMeeting(m); meetingRef.current = m;
      if (assistantDemo) { setLive(true); liveRef.current = true; }
    })().catch((e) => setToast({ hi: String(e.message), en: String(e.message) }));
  }, [walk, assistantDemo]);

  const walkLines: Two[] = assistantDemo
    ? assistantScript.steps.map((x) => ({ hi: x.hi, en: x.en }))
    : (demoScript.steps as Step[]).filter((x) => x.action === "utterance" && x.utterance_hi).map((x) => ({ hi: x.utterance_hi!, en: x.utterance_en || x.utterance_hi! }));
  const walkNext = async () => {
    const line = walkLines[walkI];
    if (!line || busy) return;
    setWalkI((i) => i + 1);
    const text = lang === "en" ? line.en : line.hi;
    if (assistantDemo) { setBusy(true); try { await handleRoom(text); } finally { setBusy(false); } }
    else await handleText(text);
  };

  // Open (or resume) today's meeting. In demo mode the script below does this.
  useEffect(() => {
    if (demo || walk) return;
    (async () => {
      const g = await api.group();
      const m = await api.openMeeting(g.id);
      setGroup(g); setMeeting(m);
      if (m.entries.length) { setLive(true); setPrompt({ hi: S.next, en: S.nextEn }); }
      // Step by step is quiet: the prompt is on screen.
    })().catch((e) => setToast({ hi: String(e.message), en: String(e.message) }));
  }, [demo, walk, say, listenStart]);

  // "Play sample meeting": every step of the demo script, no microphone needed.
  // In English mode the sample speaks English sentences, which the same parser understands.
  useEffect(() => {
    if (!demo) return;
    const ctl = { paused: false, stopped: false };
    demoCtl.current = ctl;
    const pause = async () => { while (ctl.paused && !ctl.stopped) await sleep(200); };
    (async () => {
      await api.resetDemo();
      const g = await api.group();
      let m = await api.openMeeting(g.id);
      setGroup(g); setMeeting(m); meetingRef.current = m;
      if (assistantDemo) {
        setLive(true);
        await say({ hi: "मैं बैठक सुन रही हूँ। कुछ छूटा तो बताऊँगी।", en: "I am listening to the meeting. I will tell you if something is missed." });
        for (const step of assistantScript.steps) {
          if (ctl.stopped) return;
          await pause();
          const line = langRef.current === "en" ? step.en : step.hi;
          setReply(null);
          const words = line.split(" ");
          for (let i = 1; i <= words.length; i++) { setHeard(words.slice(0, i).join(" ")); await sleep(110); }
          const r = await api.say(m.id, line, undefined, true);
          if (ctl.stopped) return;
          if (r.kind === "unknown") setIgnored((x) => [...x, line]);
          else { await show(r, m, true); await nudgeAfter(r); }
          m = r.meeting; meetingRef.current = m;
          await sleep(r.kind === "unknown" ? 900 : 1300);
        }
        await sleep(2500);
        await api.close(m.id, assistantScript.close.cash_in_box);
        stopSpeaking();
        if (!ctl.stopped) router.push(`/summary/${m.id}`);
        return;
      }
      await sleep(1200);
      for (const step of demoScript.steps as Step[]) {
        if (ctl.stopped) return;
        await pause();
        if (step.action === "utterance" && step.utterance_hi) {
          const line = langRef.current === "en" && step.utterance_en ? step.utterance_en : step.utterance_hi;
          const words = line.split(" ");
          setReply(null);
          for (let i = 1; i <= words.length; i++) { setHeard(words.slice(0, i).join(" ")); await sleep(90); }
          const r = await api.say(m.id, line);
          if (ctl.stopped) return;
          await show(r, m);
          m = r.meeting; meetingRef.current = m;
          if (r.kind === "question") await sleep(1200);
        } else if (step.action === "close" && step.body) {
          await sleep(800);
          await api.close(m.id, step.body.cash_in_box);
          stopSpeaking();
          if (!ctl.stopped) router.push(`/summary/${m.id}`);
          return;
        }
        await sleep(1500);
      }
    })().catch((e) => setToast({ hi: String(e.message), en: String(e.message) }));
    return () => { ctl.stopped = true; stopSpeaking(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo]);

  const toggleDemo = () => {
    const c = demoCtl.current;
    c.paused = !c.paused;
    setDemoState(c.paused ? "paused" : "running");
    if (c.paused) stopSpeaking();
  };
  const stopDemo = () => { demoCtl.current.stopped = true; stopSpeaking(); router.push("/"); };

  if (!meeting || !group) return <p className="p-6 text-muted">…</p>;

  const byMember = new Map<string, Entry[]>();
  for (const e of meeting.entries) byMember.set(e.member_id, [...(byMember.get(e.member_id) || []), e]);
  const order = [...byMember.keys()].reverse();
  const collected = meeting.entries.filter((e) => e.type !== "loan_disbursed").reduce((a, e) => a + e.amount, 0);
  const presentMembers = group.members.filter((m) => meeting.present_member_ids.includes(m.id));
  const member = (id: string) => group.members.find((m) => m.id === id)!;
  const nm = (id: string) => t(member(id).name_hi, member(id).name_en);
  const first = (s: string) => s.split(" ")[0];
  const doneIds = new Set(meeting.entries.map((e) => e.member_id));
  const left = presentMembers.filter((m) => !doneIds.has(m.id));
  const listening = voice.state === "listening";

  const finishAttendance = () => {
    const names = group.members.filter((m) => absent.includes(m.id)).map((m) => m.name_hi);
    handleText(names.length ? `सब आए हैं, बस ${names.join(" और ")} नहीं आईं` : "सब आए हैं", true);
  };
  finishRef.current = finishAttendance;
  const addTap = async (r: TapResult) => {
    setTapFor(null);
    setHeard("");
    setBusy(true);
    try { await show(await api.addEntry(meeting.id, r), meeting); } catch (e) { setToast({ hi: (e as Error).message, en: (e as Error).message }); } finally { setBusy(false); }
  };
  const saveEdit = async (r: TapResult) => {
    if (!editing) return;
    await api.editEntry(editing.id, { amount: r.amount, type: r.type });
    setEditing(null);
    await refresh(meeting.id);
  };
  const removeEdit = async () => {
    if (!editing) return;
    await api.removeEntry(editing.id);
    setEditing(null);
    await refresh(meeting.id);
  };
  const micClick = () => (voice.state === "listening" ? voice.stop() : voice.listen());

  const errText: Two | null = !voice.error || voice.error === "aborted" ? null :
    voice.error === "no-speech" ? { hi: "कुछ सुनाई नहीं दिया। माइक दबाते ही बोलिए।", en: "Heard nothing. Speak right after tapping the mic." } :
    voice.error === "network" ? { hi: "आवाज़ की सेवा तक नहीं पहुँचे। इंटरनेट देखिए।", en: "Chrome could not reach its speech service. Check the internet." } :
    voice.error === "audio-capture" ? { hi: "माइक नहीं मिला।", en: "No microphone found." } :
    voice.error === "not-allowed" ? { hi: "माइक की अनुमति नहीं है।", en: "Microphone permission is blocked." } :
    { hi: `माइक में दिक्कत: ${voice.error}`, en: `Mic error: ${voice.error}` };

  const recorded = presentMembers.filter((m) => doneIds.has(m.id)).length;
  const pct = presentMembers.length ? Math.round((recorded / presentMembers.length) * 100) : 0;
  const pill = "flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm font-medium disabled:opacity-50";

  const dock = (
    <div className="no-print fixed inset-x-0 bottom-0 z-30 rounded-t-3xl border-t border-line bg-surface shadow-dock">
      <div className="mx-auto max-w-md px-4 pb-4 pt-3">
        {errText && <p className="mb-2 rounded-control bg-danger-soft px-3 py-1.5 text-sm font-medium text-danger">{t(errText.hi, errText.en)}</p>}
        {listener.error && listener.error !== "aborted" && (
          <p className="mb-2 rounded-control bg-danger-soft px-3 py-1.5 text-sm font-medium text-danger">
            {listener.error === "network" ? t("इंटरनेट देखिए, आवाज़ की सेवा तक नहीं पहुँचे।", "Check the internet: the speech service could not be reached.") : t(`माइक में दिक्कत: ${listener.error}`, `Mic error: ${listener.error}`)}
          </p>
        )}
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1" aria-live="polite">
            {assistantView && (
              <p className="mb-0.5 flex items-center gap-1.5 text-xs font-semibold text-bahi">
                <Ear size={14} /> {listener.state === "held" ? t("सहायक बोल रहा है", "Assistant is speaking") : t("बैठक सुन रहा है", "Listening to the meeting")}
              </p>
            )}
            {assistantView && listener.interim ? (
              <p className="text-base font-medium text-primary">{listener.interim}</p>
            ) : listening ? (
              <p className="text-base font-medium text-primary">{voice.interim || t(S.listening.hi, S.listening.en)}</p>
            ) : heard || reply ? (
              <>
                {heard && <p className="line-clamp-2 text-base font-medium leading-snug">“{heard}”</p>}
                {reply && <p className={`mt-0.5 line-clamp-2 text-sm ${notUnderstood ? "text-danger" : "text-muted"}`}>{t(reply.hi, reply.en)}</p>}
                {assistantView && !reply && heard && ignored[ignored.length - 1] === heard && (
                  <p className="mt-0.5 text-sm text-muted">{t("बातचीत, लिखा नहीं गया", "Conversation, not recorded")}</p>
                )}
              </>
            ) : (
              <p className="text-base leading-snug">{t(prompt.hi, prompt.en)}</p>
            )}
            {assistantView && ignored.length > 0 && (
              <p className="mt-1 text-xs text-muted">{t(`${ignored.length} बातचीत छोड़ी`, `${ignored.length} chatter left out`)}</p>
            )}
          </div>
          {live && (
            <button onClick={() => setTapFor("")} aria-label={t(S.tapInstead.hi, S.tapInstead.en)}
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-full border ${tapMode ? "border-primary bg-primary-soft text-primary" : "border-line text-muted"}`}>
              <Keyboard size={20} />
            </button>
          )}
          {assistantView ? (
            <button onClick={toggleAssistant} aria-label={t("सुनना बंद करें", "Stop listening")} disabled={demoState !== "off" || walk}
              className={`grid h-16 w-16 shrink-0 place-items-center rounded-full bg-bahi text-white ${listener.state === "held" ? "" : "listening"}`}>
              <Ear size={28} />
            </button>
          ) : (
            <button onClick={micClick} aria-label={listening ? t("रोकें", "Stop") : t(S.speak.hi, S.speak.en)} disabled={busy || demoState !== "off"}
              className={`grid h-16 w-16 shrink-0 place-items-center rounded-full text-white transition-colors disabled:opacity-50 ${listening ? "listening bg-bahi" : "bg-primary"}`}>
              {listening ? <Square size={24} fill="currentColor" /> : <Mic size={28} />}
            </button>
          )}
        </div>
        {!assistantView && demoState === "off" && !walk && listener.state !== "unsupported" && listener.state !== "blocked" && (
          <button onClick={toggleAssistant} className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-full bg-bahi-soft text-sm font-medium text-bahi">
            <Ear size={16} /> {t("पूरी बैठक सुनने दें", "Let it listen to the whole meeting")}
          </button>
        )}
        {notUnderstood && (
          <p className="mt-2 flex items-start gap-2 text-xs text-muted">
            <Sparkles size={14} className="mt-0.5 shrink-0" />
            {status?.llm_configured ? t(S.aiOnHi, S.aiOnEn) : t(S.aiOffHi, S.aiOffEn)}
          </p>
        )}
      </div>
    </div>
  );

  return (
    <div className="pb-48">
      <header className="cover sticky top-0 z-20 px-4 pb-3 pt-3">
        <div className="mx-auto max-w-md">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-lg leading-snug">{t(`बैठक, ${dateHi(meeting.date)}`, `Meeting, ${dateEn(meeting.date)}`)}</h1>
              <p className="text-sm text-muted">{t(`${group.members.length} में से ${meeting.present_member_ids.length} हाज़िर`, `${meeting.present_member_ids.length} of ${group.members.length} present`)}</p>
            </div>
            <LangSwitch />
          </div>

          {live && (
            <div className="mt-3">
              <div className="mb-1 flex items-baseline justify-between text-sm">
                <span className="text-muted">{t(`${presentMembers.length} में से ${recorded} दर्ज`, `${recorded} of ${presentMembers.length} recorded`)}</span>
                <span className="text-muted">{t("जमा", "Collected")} <b className="num text-base text-ink">{inr(collected)}</b></span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${pct}%` }} /></div>
              {demoState === "off" && (
                <div className="mt-2.5 flex gap-2">
                  <button onClick={() => handleText("क्या बाकी है", true)} disabled={busy} className={`${pill} border-bahi/30 bg-bahi-soft text-bahi`}>
                    <ListChecks size={16} /> {t("क्या बाकी है?", "What's left?")}
                  </button>
                  <button onClick={() => setShowCash(true)} className={`${pill} border-line bg-surface`}>
                    <Check size={16} /> {t("बैठक बंद करें", "Close meeting")}
                  </button>
                </div>
              )}
            </div>
          )}

          {walk && (
            <div className="no-print mt-2.5 flex items-center gap-2 rounded-full border border-accent/60 bg-accent-soft py-1 pl-3 pr-1">
              <p className="min-w-0 flex-1 truncate text-sm">
                <span className="font-semibold">{t("नमूना", "Sample")} {Math.min(walkI, walkLines.length)}/{walkLines.length}</span>
                <span className="text-muted"> · {walkI < walkLines.length ? `“${t(walkLines[walkI].hi, walkLines[walkI].en)}”` : t("बैठक बंद करें", "close the meeting")}</span>
              </p>
              {walkI < walkLines.length ? (
                <button onClick={walkNext} disabled={busy || !!question} className="flex h-8 shrink-0 items-center gap-0.5 rounded-full bg-primary pl-3 pr-2 text-sm font-semibold text-white disabled:opacity-50">
                  {t("आगे", "Next")}<ChevronRight size={16} />
                </button>
              ) : (
                <button onClick={() => router.push("/")} className="flex h-8 shrink-0 items-center gap-1 rounded-full bg-surface px-3 text-sm font-medium"><X size={14} />{t("बंद", "Exit")}</button>
              )}
            </div>
          )}

          {demoState !== "off" && (
            <div className="no-print mt-2.5 flex items-center justify-between gap-2 rounded-full border border-accent/60 bg-accent-soft py-1 pl-3 pr-1">
              <span className="text-sm font-medium">{t("नमूना बैठक चल रही है", "Sample meeting playing")}</span>
              <span className="flex gap-1">
                <button onClick={toggleDemo} className="flex h-8 items-center gap-1 rounded-full bg-surface px-3 text-sm font-medium">
                  {demoState === "paused" ? <Play size={14} /> : <Pause size={14} />}{demoState === "paused" ? t("चलाएँ", "Resume") : t("रोकें", "Pause")}
                </button>
                <button onClick={stopDemo} className="flex h-8 items-center gap-1 rounded-full bg-surface px-3 text-sm font-medium"><X size={14} />{t("बंद", "Stop")}</button>
              </span>
            </div>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-md">
        {noVoice && (
          <div className="m-4 rounded-card border border-accent bg-accent-soft p-3">
            <p className="text-sm font-medium">{t(S.voiceBanner, S.voiceBannerEn)}</p>
            <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); const x = typed; setTyped(""); handleText(x); }}>
              <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t("सुनीता देवी, बचत सौ", "Sunita Devi, savings 100")} className="h-12 min-w-0 flex-1 rounded-control border border-line bg-surface px-3" />
              <button aria-label={t("भेजें", "Send")} className="grid h-12 w-12 place-items-center rounded-control bg-primary text-white"><Send size={18} /></button>
            </form>
          </div>
        )}

        {!live ? (
          <section className="p-4">
            <h2 className="text-xl">{t("आज कौन नहीं आया?", "Who is absent today?")}</h2>
            <p className="mb-4 text-sm text-muted">{t("बोलिए, या नाम दबाइए।", "Say it, or tap their names.")}</p>
            <div className="mb-4 grid grid-cols-2 gap-2">
              {group.members.map((m) => {
                const off = absent.includes(m.id);
                return (
                  <button key={m.id} aria-pressed={off} onClick={() => setAbsent((a) => (off ? a.filter((x) => x !== m.id) : [...a, m.id]))}
                    className={`flex h-12 items-center gap-2 rounded-full border px-3 text-left transition-colors ${off ? "border-danger/40 bg-danger-soft text-danger" : "border-line bg-surface"}`}>
                    <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${off ? "bg-danger text-white" : "bg-ok-soft text-ok"}`}>{off ? <X size={14} /> : <Check size={14} />}</span>
                    <span className="min-w-0 truncate text-sm font-medium">{t(m.name_hi, m.name_en)}</span>
                  </button>
                );
              })}
            </div>
            <button onClick={finishAttendance} disabled={busy} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary font-semibold text-white disabled:opacity-50">
              <Check size={18} /> {t(`${group.members.length - absent.length} हाज़िर, आगे बढ़ें`, `${group.members.length - absent.length} present, continue`)}
            </button>
          </section>
        ) : (
          <>
            <nav aria-label={t("सदस्य", "Members")} className="no-print -mx-0 flex gap-1.5 overflow-x-auto px-4 pb-1 pt-3">
              {presentMembers.map((m) => {
                const done = doneIds.has(m.id);
                const full = t(m.name_hi, m.name_en);
                const dup = presentMembers.filter((x) => first(t(x.name_hi, x.name_en)) === first(full)).length > 1;
                return (
                  <button key={m.id} onClick={() => setTapFor(m.id)} disabled={demoState !== "off"}
                    className={`flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-sm ${done ? "bg-ok-soft font-medium text-ok" : "border border-line bg-surface"}`}>
                    {done && <Check size={14} />}{dup ? full : first(full)}
                  </button>
                );
              })}
            </nav>
            {toast && <p className="mx-4 mt-2 rounded-control bg-accent-soft px-3 py-2 text-sm font-medium text-warning">{t(toast.hi, toast.en)}</p>}
            <section className="p-4 pt-3">
              {order.length === 0 && (
                <p className="rounded-card border-2 border-dashed border-line p-5 text-base text-muted">{t(S.askMoney, S.askMoneyEn)}</p>
              )}
              {order.map((id, i) => (
                <EntryCard key={id} member={member(id)} entries={byMember.get(id)!} fresh={i === 0}
                  onPlay={() => say({
                    hi: `${member(id).name_hi}: ${byMember.get(id)!.map((e) => `${TYPE_HI[e.type]} ${e.amount} रुपये`).join(", ")}`,
                    en: `${member(id).name_en}: ${byMember.get(id)!.map((e) => `${TYPE_EN[e.type]} ${e.amount} rupees`).join(", ")}`,
                  })}
                  onEdit={setEditing} />
              ))}
            </section>
          </>
        )}
      </div>

      {dock}

      {question && (
        <Sheet label={t("सवाल", "Question")} title={t(question.text_hi, question.text_en)}>
          <div className="grid gap-2">
            {question.options.map((o) => (
              <button key={o.member_id} onClick={async () => { setQuestion(null); setBusy(true); try { await show(await api.answer(meeting.id, o.member_id), meeting); } finally { setBusy(false); } }}
                className="min-h-14 rounded-card border border-primary bg-surface p-3 text-left shadow-card"><Bi hi={o.label_hi} en={o.label_en} /></button>
            ))}
          </div>
          <p className="mt-3 text-sm text-muted">{t("या माइक दबाकर बोलिए।", "Or tap the mic and say it.")}</p>
        </Sheet>
      )}

      {gaps && !question && (
        <Sheet label={t("क्या बाकी है", "What is left")} onClose={() => setGaps(null)}
          title={gaps.length ? t(`${gaps.length} बातें बाकी`, `${gaps.length} left`) : t("सब पूरा है", "Everything is covered")}>
          <div className="grid gap-2">
            {gaps.map((x, i) => {
              const canTap = !!x.member_id && meeting.present_member_ids.includes(x.member_id);
              return (
                <button key={i} disabled={!canTap} onClick={() => { setGaps(null); setTapFor(x.member_id); }}
                  className="flex min-h-14 items-center justify-between gap-2 rounded-card border border-line bg-surface p-3 text-left text-base shadow-card disabled:cursor-default">
                  <span>{t(x.text_hi, x.text_en)}</span>
                  {canTap && <ChevronRight className="shrink-0 text-muted" />}
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-sm text-muted">{gaps.some((x) => x.member_id) ? t("बोलकर भरिए, या नाम दबाइए।", "Say it, or tap a name to fill it in.") : ""}</p>
          <Button onClick={() => setGaps(null)} className="mt-3 w-full">{t("ठीक है", "OK")}</Button>
        </Sheet>
      )}

      {tapFor !== null && (
        <TapSheet members={presentMembers} memberOf={tapFor ? member(tapFor) : undefined} onDone={addTap} onClose={() => setTapFor(null)} />
      )}
      {editing && <TapSheet members={group.members} edit={editing} memberOf={member(editing.member_id)} onDone={saveEdit} onRemove={removeEdit} onClose={() => setEditing(null)} />}

      {showCash && (
        <Sheet label={t("डिब्बे का हिसाब", "Cash tally")} title={t("डिब्बे का हिसाब", "Cash tally")} onClose={() => setShowCash(false)}>
          {(() => {
            const cash = cashText ? Number(cashText) : meeting.cash_in_box;
            const diff = cash === null || cash === undefined ? null : cash - collected;
            return (
              <div className="mb-3 overflow-hidden rounded-card border border-line bg-surface shadow-card">
                <div className="flex items-baseline justify-between px-4 py-3">
                  <Bi hi="होना चाहिए" en="Should be in the box" size="sm" />
                  <span className="num text-2xl font-bold">{inr(collected)}</span>
                </div>
                <div className="flex items-baseline justify-between border-t border-line px-4 py-3">
                  <Bi hi="डिब्बे में है" en="Counted in the box" size="sm" />
                  <span className="num text-2xl font-bold">{cash === null || cash === undefined ? "—" : inr(cash)}</span>
                </div>
                {diff !== null && (
                  <div className={`px-4 py-3 ${diff === 0 ? "bg-ok-soft text-ok" : "bg-danger-soft text-danger"}`}>
                    <p className="text-lg font-semibold">
                      {diff === 0 ? t("सब ठीक है", "It matches") : t(`अंतर ${inr(Math.abs(diff))} ${diff < 0 ? "कम" : "ज़्यादा"}`, `${inr(Math.abs(diff))} ${diff < 0 ? "short" : "extra"}`)}
                    </p>
                    {diff !== 0 && <p className="text-sm">{t("एक बार फिर गिनिए, या बंद करें। यह ब्योरे में लिखा जाएगा।", "Count once more, or close. It will be written in the minutes.")}</p>}
                  </div>
                )}
              </div>
            );
          })()}
          {closeGaps.length > 0 && (
            <div className="mb-3 rounded-card border border-accent bg-accent-soft p-3">
              <p className="mb-1 text-sm font-medium text-warning">{t(`बंद करने से पहले देख लें: ${closeGaps.length} बातें बाकी`, `Before you close: ${closeGaps.length} still open`)}</p>
              {closeGaps.slice(0, 4).map((x, i) => <p key={i} className="text-sm">{t(x.text_hi, x.text_en)}</p>)}
              {closeGaps.length > 4 && <p className="text-sm text-muted">{t(`और ${closeGaps.length - 4}`, `and ${closeGaps.length - 4} more`)}</p>}
            </div>
          )}
          <p className="mb-2 text-sm text-muted">{t("गिनकर बोलिए या नीचे लिखिए।", "Say the amount, or type it below.")}</p>
          <NumberPad value={cashText} onChange={setCashText} quick={[collected]} />
          <Button onClick={() => close(cashText ? Number(cashText) : meeting.cash_in_box ?? collected)}
            disabled={!cashText && meeting.cash_in_box === null}
            className="mt-3 w-full">
            <Check size={20} /> {t("बैठक बंद करें", "Close the meeting")}
          </Button>
        </Sheet>
      )}
    </div>
  );
}
