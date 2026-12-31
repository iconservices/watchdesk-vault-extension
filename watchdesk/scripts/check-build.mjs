#!/usr/bin/env node
// WatchDesk Vault build gate. Run from the repo root after building.
//   node watchdesk/scripts/check-build.mjs apps/browser/build
// Fails (exit 1) when the output:
//   - shows "Bitwarden" in UI text (manifest, translations, static HTML), apart from the legal forms
//     "Bitwarden®" (attribution) and "Bitwarden Inc." / "Bitwarden, Inc." (copyright);
//   - links to bitwarden.com / .eu in translations;
//   - contains SDK wasm that is not byte-identical to the GPL package @bitwarden/sdk-internal,
//     or the commercial SDK package is present in node_modules at all.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const OUT = path.resolve(ROOT, process.argv[2] || "apps/browser/build");
const BRAND = JSON.parse(fs.readFileSync(path.join(ROOT, "watchdesk/brand.json"), "utf8"));
const problems = [];
const warnings = [];
const BRAND_RE = /Bitwarden(?!®|,? Inc\b)/;
const URL_RE = /https?:\/\/(?:[a-z0-9-]+\.)*bitwarden\.(?:com|eu)\b/i;

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    e.isDirectory() ? walk(p, out) : out.push(p);
  }
  return out;
}
const rel = (p) => path.relative(ROOT, p);
const sha = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");

if (!fs.existsSync(OUT)) {
  console.error(`No build output at ${rel(OUT)}`);
  process.exit(1);
}
const files = walk(OUT);

// 1. Manifest.
const manifestPath = path.join(OUT, "manifest.json");
if (fs.existsSync(manifestPath)) {
  const m = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  for (const k of ["name", "short_name", "description", "author", "homepage_url"]) {
    if (typeof m[k] === "string" && /bitwarden/i.test(m[k]))
      problems.push(`manifest.${k}: ${m[k]}`);
  }
  const title = m.action?.default_title ?? m.browser_action?.default_title;
  if (title && /bitwarden/i.test(title)) problems.push(`manifest default_title: ${title}`);

  // The Chrome Web Store refuses a package whose manifest has update_url.
  if (m.update_url) problems.push(`manifest has update_url: ${m.update_url}`);
}

// 2. Translations.
for (const f of files.filter((p) => p.endsWith("messages.json"))) {
  const data = JSON.parse(fs.readFileSync(f, "utf8"));
  for (const [key, val] of Object.entries(data)) {
    const msg = val?.message;
    if (typeof msg !== "string") continue;
    if (BRAND_RE.test(msg)) problems.push(`${rel(f)} ${key}: ${msg.slice(0, 90)}`);
    else if (URL_RE.test(msg))
      problems.push(`${rel(f)} ${key} links to Bitwarden: ${msg.slice(0, 90)}`);
  }
}

// 3. Static HTML text.
for (const f of files.filter((p) => p.endsWith(".html"))) {
  const text = fs.readFileSync(f, "utf8").replace(/<!--[\s\S]*?-->/g, "");
  for (const m of text.matchAll(/>([^<]+)</g)) {
    if (BRAND_RE.test(m[1])) problems.push(`${rel(f)}: ${m[1].trim().slice(0, 90)}`);
  }
}

// 4. SDK licence.
const commercial = path.join(ROOT, "node_modules/@bitwarden/commercial-sdk-internal");
if (fs.existsSync(commercial))
  problems.push("node_modules/@bitwarden/commercial-sdk-internal is present");
const gplDir = path.join(ROOT, "node_modules/@bitwarden/sdk-internal");
const gplWasm = new Set(
  fs.existsSync(gplDir)
    ? walk(gplDir)
        .filter((p) => p.endsWith(".wasm"))
        .map(sha)
    : [],
);
const outWasm = files.filter((p) => p.endsWith(".wasm"));
if (outWasm.length === 0) warnings.push("no .wasm in the output (SDK not bundled as a file?)");
for (const f of outWasm) {
  if (gplWasm.size && !gplWasm.has(sha(f))) {
    // Only SDK wasm is checked; other wasm (e.g. argon2) is reported for review.
    const name = path.basename(f);
    (/sdk|bitwarden/i.test(name) ? problems : warnings).push(
      `${rel(f)} is not identical to the GPL SDK wasm`,
    );
  }
}

// 5. Icons still upstream? (Only a warning until WatchDesk assets are in watchdesk/assets.)
const assetDir = path.join(ROOT, "watchdesk/assets/browser");
const haveAssets =
  fs.existsSync(assetDir) && fs.readdirSync(assetDir).some((n) => n.endsWith(".png"));
if (!haveAssets) {
  // A release build must not ship Bitwarden's icons; test builds may, until the assets arrive.
  (process.env.WATCHDESK_RELEASE === "1" ? problems : warnings).push(
    "watchdesk/assets/browser has no icons yet: the extension still shows upstream icons",
  );
}

for (const w of warnings) console.log(`WARN  ${w}`);
for (const p of problems) console.log(`FAIL  ${p}`);
console.log(
  `check-build: ${problems.length} problem(s), ${warnings.length} warning(s) in ${rel(OUT)}`,
);
process.exit(problems.length ? 1 : 0);
