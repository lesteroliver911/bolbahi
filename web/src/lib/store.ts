// One JSON file holds all state. Written atomically. Seeded from the demo fixtures.
import fs from "node:fs";
import path from "node:path";
import demo from "../data/demo-group.json";
import type { HistoryRow, State } from "./engine/types";

const file = () => path.join(process.env.DATA_DIR || path.join(process.cwd(), "data"), "bolbahi.json");

export function seedState(): State {
  return {
    group: structuredClone(demo.group) as State["group"],
    history: structuredClone(demo.history) as HistoryRow[],
    meetings: [], due: {}, pending: {}, seq: 0,
  };
}

function load(): State {
  try {
    const s = JSON.parse(fs.readFileSync(file(), "utf8")) as State;
    // A file saved before the grading sheet has history rows without rupee amounts: fill them from the seed.
    for (const row of s.history) {
      const seed = (demo.history as HistoryRow[]).find((d) => d.date === row.date);
      if (seed && row.demand === undefined) Object.assign(row, seed);
    }
    return s;
  } catch {
    const s = seedState();
    save(s);
    return s;
  }
}

function save(s: State) {
  const f = file();
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(s, null, 2));
  fs.renameSync(tmp, f);
}

/** Run fn on the stored state and save the result. Throw inside fn to leave the file untouched. */
export function withState<T>(fn: (s: State) => T): T {
  const s = load();
  const out = fn(s);
  save(s);
  return out;
}

export function resetState(): State {
  const s = seedState();
  save(s);
  return s;
}
