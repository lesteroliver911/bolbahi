// Optional keys. Empty values and the placeholders from .env.example count as "not set".
export function key(name: "SARVAM_API_KEY" | "OPENROUTER_API_KEY"): string | null {
  const v = (process.env[name] || "").trim();
  return !v || /^your-.*-here$/.test(v) ? null : v;
}
