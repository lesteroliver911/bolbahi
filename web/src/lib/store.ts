// All state is one JSON document. By default it lives in a file (Docker, local runs).
// When a Redis-compatible store is connected (Upstash through Vercel's Marketplace sets
// KV_REST_API_URL and KV_REST_API_TOKEN), the same document lives there instead, so a
// hosted copy keeps a meeting between requests. Without those variables nothing changes.
import fs from "node:fs";
import path from "node:path";
import demo from "../data/demo-group.json";
import type { HistoryRow, State } from "./engine/types";

const KEY = "bolbahi:state";
const file = () => path.join(process.env.DATA_DIR || path.join(process.cwd(), "data"), "bolbahi.json");

const real = (v?: string) => (v && !/^your-.*-here$/.test(v.trim()) ? v.trim() : "");
function kv(): { url: string; token: string } | null {
  const url = real(process.env.KV_REST_API_URL) || real(process.env.UPSTASH_REDIS_REST_URL);
  const token = real(process.env.KV_REST_API_TOKEN) || real(process.env.UPSTASH_REDIS_REST_TOKEN);
  return url && token ? { url: url.replace(/\/$/, ""), token } : null;
}

export function seedState(): State {
  return {
    group: structuredClone(demo.group) as State["group"],
    history: structuredClone(demo.history) as HistoryRow[],
    meetings: [], due: {}, pending: {}, seq: 0,
  };
}

/** A file saved before the grading sheet has history rows without rupee amounts: fill them from the seed. */
function upgrade(s: State): State {
  for (const row of s.history) {
    const seed = (demo.history as HistoryRow[]).find((d) => d.date === row.date);
    if (seed && row.demand === undefined) Object.assign(row, seed);
  }
  return s;
}

async function readRaw(): Promise<string | null> {
  const k = kv();
  if (k) {
    const res = await fetch(`${k.url}/get/${KEY}`, { headers: { Authorization: `Bearer ${k.token}` }, cache: "no-store" });
    if (!res.ok) throw new Error(`storage read failed (${res.status})`);
    const j = (await res.json()) as { result: string | null };
    return j.result;
  }
  try { return fs.readFileSync(file(), "utf8"); } catch { return null; }
}

async function writeRaw(text: string): Promise<void> {
  const k = kv();
  if (k) {
    const res = await fetch(`${k.url}/set/${KEY}`, { method: "POST", headers: { Authorization: `Bearer ${k.token}` }, body: text, cache: "no-store" });
    if (!res.ok) throw new Error(`storage write failed (${res.status})`);
    return;
  }
  const f = file();
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, f);
}

/** Run fn on the stored state and save it if fn changed it. Throw inside fn to leave the store untouched. */
export async function withState<T>(fn: (s: State) => T): Promise<T> {
  const raw = await readRaw();
  const s = raw ? upgrade(JSON.parse(raw) as State) : seedState();
  const before = raw ? JSON.stringify(s) : "";
  const out = fn(s);
  const after = JSON.stringify(s);
  if (after !== before) await writeRaw(after);
  return out;
}

export async function resetState(): Promise<State> {
  const s = seedState();
  await writeRaw(JSON.stringify(s));
  return s;
}
