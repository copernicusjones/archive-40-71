/**
 * qa.mjs — the launch gate.
 *
 * Checks copy, files, identity hygiene, commerce wiring and size honesty.
 * FAIL blocks a launch. WARN is a known gap that a human has to close.
 * Exit code 1 only on FAIL.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const read = (p) => readFileSync(path.join(ROOT, p), "utf8");
const fails = [];
const warns = [];
const pass = [];
const fail = (m) => fails.push(m);
const warn = (m) => warns.push(m);
const ok = (m) => pass.push(m);

const plates = JSON.parse(read("content/plates.json")).plates;
const config = read("site.config.ts");
const tiers = [...config.matchAll(/id:\s*"([^"]+)"[\s\S]*?longEdge:\s*(\d+)[\s\S]*?checkoutUrl:\s*"([^"]*)"/g)].map(
  ([, id, longEdge, url]) => ({ id, longEdge: Number(longEdge), url }),
);
const cfg = {
  url: config.match(/url:\s*"([^"]*)"/)?.[1] ?? "",
  email: config.match(/email:\s*"([^"]*)"/)?.[1] ?? "",
  tradeEmail: config.match(/tradeEmail:\s*"([^"]*)"/)?.[1] ?? "",
  checkoutEnabled: /checkoutEnabled:\s*true/.test(config),
  fallback: config.match(/fallbackCheckoutUrl:\s*"([^"]*)"/)?.[1] ?? "",
};

/* ── copy ─────────────────────────────────────────────────────────────── */
const BANNED = [/in black and white/i, /in colou?r/i, /monochrome/i, /this chapter/i];
const GEAR = [/\b\d{2,3}mm\b/, /\bf\/\d/, /\bISO\s?\d/i, /\b\d+\/\d+\s?s\b/, /canon|nikon|sony|leica|fuji/i];
const seen = new Map();
for (const p of plates) {
  const c = (p.caption ?? "").trim();
  if (!c) {
    fail(`caption missing: ${p.slug}`);
    continue;
  }
  const words = c.split(/\s+/).length;
  if (words < 20 || words > 60) fail(`caption ${p.slug} is ${words} words (want 20-60)`);
  for (const re of [...BANNED, ...GEAR]) if (re.test(c)) fail(`caption ${p.slug} trips ${re}`);
  if (/[;!]|—/.test(c)) fail(`caption ${p.slug} has a semicolon, bang or em dash`);
  if (seen.has(c)) fail(`caption ${p.slug} duplicates ${seen.get(c)}`);
  seen.set(c, p.slug);
}
if (!fails.length) ok(`${plates.length}/${plates.length} captions clean`);

/* ── files ────────────────────────────────────────────────────────────── */
for (const p of plates) {
  const dir = path.join(ROOT, "public", p.basePath.replace(/^\//, ""));
  const widest = Math.max(...(p.widths ?? [0]));
  const file = path.join(dir, `${widest}.webp`);
  if (!existsSync(file)) fail(`master missing: public${p.basePath}/${widest}.webp`);
  if (!p.lqip) warn(`${p.slug} has no lqip placeholder`);
  if (!p.printCap?.maxLongEdge200) warn(`${p.slug} has no 200 ppi ceiling — sizes unfiltered`);
}
if (!fails.some((f) => f.startsWith("master missing"))) ok("every plate's widest webp is on disk");

/* ── identity ─────────────────────────────────────────────────────────── */
const IDENTITY = /jasper|adkins|hermes agent|next\.js|built with/i;
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : /\.(tsx?|json|md)$/.test(name) ? [full] : [];
  });
const leaks = [...walk(path.join(ROOT, "src")), path.join(ROOT, "site.config.ts")]
  .filter((f) => IDENTITY.test(readFileSync(f, "utf8")))
  .map((f) => path.relative(ROOT, f));
if (leaks.length) fail(`identity leak in ${leaks.join(", ")}`);
else ok("no personal name or software brand in public copy");

/* ── commerce ─────────────────────────────────────────────────────────── */
for (const [label, value] of [
  ["site url", cfg.url],
  ["contact email", cfg.email],
  ["trade email", cfg.tradeEmail],
]) {
  if (!value) fail(`${label} is empty`);
  else if (/\.example$|example\.com$/.test(value.replace(/^https?:\/\//, "").split("/")[0]))
    fail(`${label} is still a placeholder: ${value}`);
}
const resolvable = (t) => Boolean(t.url || cfg.fallback);
if (cfg.checkoutEnabled) {
  const dead = tiers.filter((t) => !resolvable(t));
  if (dead.length) fail(`checkout is on but these tiers have no URL: ${dead.map((t) => t.id).join(", ")}`);
} else warn("checkout disabled — the store renders Enquire and takes no money");

if (tiers.length !== 4) warn(`parsed ${tiers.length} tiers from site.config.ts (expected 4)`);

/* ── size honesty ─────────────────────────────────────────────────────── */
const page = read("src/app/plate/[slug]/page.tsx") + read("src/components/AcquireDrawer.tsx");
if (!/printCap[\s\S]{0,120}filter/.test(page)) fail("plate page no longer filters offered sizes by printCap");
else ok("offered sizes filtered by the real 200 ppi ceiling");
const overCap = plates.filter((p) => p.printCap?.maxLongEdge200 && p.printCap.maxLongEdge200 < 12);
if (overCap.length) warn(`${overCap.length} plate(s) cannot carry the smallest tier`);

/* ── report ───────────────────────────────────────────────────────────── */
const line = (tag, list, indent = "  ") => list.forEach((m) => console.log(`${indent}${tag} ${m}`));
console.log(`\nQA — ${plates.length} plates, ${tiers.length} tiers, checkout ${cfg.checkoutEnabled ? "ON" : "OFF"}\n`);
line("PASS", pass);
line("WARN", warns);
line("FAIL", fails);
console.log(
  `\n${fails.length ? "BLOCKED" : warns.length ? "SHIPPABLE WITH GAPS" : "CLEAN"} — ${fails.length} fail, ${warns.length} warn\n`,
);
process.exit(fails.length ? 1 : 0);
