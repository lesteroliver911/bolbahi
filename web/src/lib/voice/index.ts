"use client";
// All voice code lives here. Components only use useVoice() and speak().
import { useCallback, useEffect, useRef, useState } from "react";

export type VoiceState = "idle" | "listening" | "processing" | "unsupported" | "blocked";

type Rec = {
  lang: string; interimResults: boolean; continuous: boolean;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

function recognitionCtor(): (new () => Rec) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export const speechSupported = () => typeof window !== "undefined" && "speechSynthesis" in window;

/** Say it out loud (Hindi by default). Resolves when finished (or after a safety timeout). */
export function speak(text: string, lang: "hi" | "en" = "hi"): Promise<void> {
  if (!speechSupported() || !text) return Promise.resolve();
  const synth = window.speechSynthesis;
  synth.cancel();
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === "hi" ? "hi-IN" : "en-IN";
    const vs = synth.getVoices();
    const v = lang === "hi"
      ? vs.find((x) => x.lang.toLowerCase().startsWith("hi"))
      : vs.find((x) => x.lang.toLowerCase() === "en-in") || vs.find((x) => x.lang.toLowerCase().startsWith("en"));
    if (v) u.voice = v;
    const done = () => { clearTimeout(t); resolve(); };
    const t = setTimeout(done, Math.min(9000, 1200 + text.length * 70));
    u.onend = done;
    u.onerror = done;
    synth.speak(u);
  });
}

export function stopSpeaking() {
  if (speechSupported()) window.speechSynthesis.cancel();
}

export function useVoice(onFinal: (text: string) => void, onFail?: (failsInARow: number) => void) {
  const [state, setState] = useState<VoiceState>("idle");
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const lastText = useRef("");
  const retried = useRef(false);
  const listenRef = useRef<(() => void) | null>(null);
  const recRef = useRef<Rec | null>(null);
  const fails = useRef(0);
  const heard = useRef(false);
  const cb = useRef({ onFinal, onFail });
  cb.current = { onFinal, onFail };

  useEffect(() => {
    if (!recognitionCtor()) setState("unsupported");
    return () => recRef.current?.abort();
  }, []);

  const listen = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor) { setState("unsupported"); return; }
    stopSpeaking();
    const rec = new Ctor();
    rec.lang = "hi-IN";
    rec.interimResults = true;
    rec.continuous = false;
    heard.current = false;
    lastText.current = "";
    setError("");
    rec.onresult = (e) => {
      let text = "";
      let final = false;
      for (let i = 0; i < e.results.length; i++) {
        text += e.results[i][0].transcript;
        if (e.results[i].isFinal) final = true;
      }
      setInterim(text);
      lastText.current = text;
      if (final) {
        heard.current = true;
        fails.current = 0;
        retried.current = false;
        setError("");
        setState("processing");
        cb.current.onFinal(text);
      }
    };
    rec.onerror = (e) => {
      if (e.error === "network" && !retried.current) {
        // One quiet retry: Chrome's speech service often drops the first request after waking up.
        retried.current = true;
        setTimeout(() => listenRef.current?.(), 600);
        return;
      }
      setError(e.error);
      if (e.error === "not-allowed" || e.error === "service-not-allowed") { setState("blocked"); return; }
      if (e.error !== "aborted") { fails.current++; cb.current.onFail?.(fails.current); }
    };
    rec.onend = () => {
      // Chrome sometimes ends without marking the last words final. Use what we heard.
      if (!heard.current && lastText.current.trim()) {
        heard.current = true;
        fails.current = 0;
        setState("processing");
        cb.current.onFinal(lastText.current);
        return;
      }
      setState((s) => (s === "listening" || s === "processing" ? "idle" : s));
    };
    recRef.current = rec;
    setInterim("");
    try { rec.start(); setState("listening"); } catch { setState("idle"); }
  }, []);

  listenRef.current = listen;
  const stop = useCallback(() => recRef.current?.stop(), []);
  const done = useCallback(() => setState((s) => (s === "processing" ? "idle" : s)), []);
  return { state, interim, error, listen, stop, done, supported: state !== "unsupported" };
}

export type ListenerState = "off" | "on" | "held" | "unsupported" | "blocked";

/**
 * Assistant mode: listens for the whole meeting. Chrome stops a recognition session after silence
 * or about a minute, so the listener restarts itself. While the app speaks it is held, so it never
 * records its own voice as an entry. Sentences are handed over one at a time, in order.
 */
export function useListener(onSentence: (text: string) => Promise<void>) {
  const [state, setState] = useState<ListenerState>("off");
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const want = useRef(false);
  const held = useRef(false);
  const recRef = useRef<Rec | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const netFails = useRef(0); // network errors in a row; Chrome's speech service sometimes drops a session
  const cb = useRef(onSentence);
  cb.current = onSentence;

  useEffect(() => {
    if (!recognitionCtor()) setState("unsupported");
    return () => { want.current = false; recRef.current?.abort(); };
  }, []);

  const begin = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor) { setState("unsupported"); return; }
    if (!want.current || held.current) return;
    const rec = new Ctor();
    rec.lang = "hi-IN";
    rec.interimResults = true;
    rec.continuous = true;
    let handled = 0;
    rec.onresult = (e) => {
      let live = "";
      for (let i = handled; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          handled = i + 1;
          netFails.current = 0;
          setError("");
          const text = r[0].transcript.trim();
          if (text) queue.current = queue.current.then(() => cb.current(text)).catch(() => {});
        } else live += r[0].transcript;
      }
      setInterim(live);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        want.current = false;
        setError(e.error);
        setState("blocked");
      } else if (e.error === "network") {
        // Usually a blip: retry quietly, and only tell her if it keeps happening.
        netFails.current++;
        if (netFails.current >= 3) setError("network");
      } else if (e.error !== "no-speech" && e.error !== "aborted") setError(e.error);
    };
    rec.onend = () => {
      setInterim("");
      if (recRef.current === rec) recRef.current = null;
      // Back off after network errors (0.25 s, then 1, 2, 4, up to 8 s) instead of hammering the service.
      const wait = netFails.current ? Math.min(8000, 500 * 2 ** netFails.current) : 250;
      if (want.current && !held.current) setTimeout(begin, wait);
    };
    recRef.current = rec;
    try { rec.start(); setState("on"); setError(""); } catch { setTimeout(begin, 500); }
  }, []);

  const start = useCallback(() => { stopSpeaking(); want.current = true; held.current = false; netFails.current = 0; setError(""); begin(); }, [begin]);
  const stop = useCallback(() => { want.current = false; recRef.current?.abort(); setState((s) => (s === "unsupported" || s === "blocked" ? s : "off")); setInterim(""); }, []);

  /** Run fn (usually the app speaking) with the microphone paused, then carry on listening. */
  const hold = useCallback(async (fn: () => Promise<void>) => {
    if (!want.current) { await fn(); return; }
    held.current = true;
    setState("held");
    recRef.current?.abort();
    try { await fn(); } finally {
      await new Promise((r) => setTimeout(r, 400)); // let the speaker's echo die away
      held.current = false;
      if (want.current) begin();
    }
  }, [begin]);

  return { state, interim, error, start, stop, hold, on: state === "on" || state === "held" };
}
