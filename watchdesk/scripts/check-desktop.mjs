#!/usr/bin/env node
// WatchDesk Vault desktop build gate. Run from the repo root after building.
//   node watchdesk/scripts/check-desktop.mjs
// Fails (exit 1) when:
//   - the packaging identity in electron-builder.json is still Bitwarden's, or still points at
//     their update feed or Microsoft Store identity;
//   - the built app in apps/desktop/build shows "Bitwarden" in UI text, apart from the legal forms
//     "Bitwarden®" (attribution) and "Bitwarden Inc." / "Bitwarden, Inc." (copyright);
//   - the commercial SDK is present, or SDK wasm is not byte-identical to @bitwarden/sdk-internal;
//   - the shipped desktop icons are not the WatchDesk ones.
//
// It deliberately duplicates a little of check-build.mjs rather than importing from it: that gate
// is wired into the extension workflow and is green, and a shared module would put both at risk
// for the sake of about twenty lines.
//
// What it cannot see, exactly as check-build.mjs cannot: strings compiled into the JS bundles.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const APP = path.join(ROOT, "apps/desktop");
const BUILD = path.resolve(ROOT, process.argv[2] || "apps/desktop/build");
const DIST = path.join(APP, "dist");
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

// 1. Packaging identity. This is configuration rather than output, but it is what decides the
//    identity of everything that ships, so the gate owns it.
const ebPath = path.join(APP, "electron-builder.json");
if (!fs.existsSync(ebPath)) {
  problems.push("apps/desktop/electron-builder.json is missing");
} else {
  const j = JSON.parse(fs.readFileSync(ebPath, "utf8"));
  if (j.productName !== BRAND.productName) {
    problems.push(`productName is ${j.productName}, expected ${BRAND.productName}`);
  }
  if (j.appId !== BRAND.desktop.appId) {
    problems.push(`appId is ${j.appId}, expected ${BRAND.desktop.appId}`);
  }
  if (j.extraMetadata?.name !== BRAND.desktop.packageName) {
    problems.push(
      `extraMetadata.name is ${j.extraMetadata?.name}, expected ${BRAND.desktop.packageName}`,
    );
  }
  // Becomes the exe's CompanyName and the Publisher in Add/Remove Programs. Left unset it falls
  // back to upstream's author, "Bitwarden Inc.", which claims Bitwarden published our build.
  // Must be {name}, not a bare string: app-builder-lib reads author?.name, so a string silently
  // yields an empty Publisher and leaves Electron's "GitHub, Inc." as the exe CompanyName.
  const author = j.extraMetadata?.author;
  if (typeof author === "string") {
    problems.push(
      `extraMetadata.author is the string ${JSON.stringify(author)}; it must be {"name": ...} or app-builder-lib reads author.name as undefined`,
    );
  } else if (author?.name !== BRAND.author) {
    problems.push(
      `extraMetadata.author.name is ${JSON.stringify(author?.name)}, expected ${JSON.stringify(BRAND.author)}`,
    );
  }
  // The updater feed must be gone: Intune ships updates, and leaving it would have the app ask
  // Bitwarden's artifact server what the current version is.
  // An empty array is the intended "no publishers" value, and [] is truthy, so test for content.
  const publishers = Array.isArray(j.publish) ? j.publish : j.publish ? [j.publish] : [];
  if (publishers.length) {
    problems.push(`publish is still configured: ${JSON.stringify(j.publish)}`);
  } else if (j.publish === undefined) {
    problems.push("publish is absent; set it to [] so electron-builder cannot infer a provider");
  }
  // Bitwarden's Microsoft Store identity must not ship under our name.
  if (j.appx)
    problems.push("an appx block is still present; it carries Bitwarden's Store identity");
  const targets = j.win?.target ?? [];
  if (targets.includes("nsis-web")) {
    problems.push("win.target includes nsis-web, which needs the publish feed that was removed");
  }
  if (targets.includes("appx")) problems.push("win.target includes appx");
  if (!targets.includes("nsis"))
    warnings.push(`win.target is ${JSON.stringify(targets)}; expected nsis`);
  // Intune deploys in SYSTEM context: a per-user install lands in SYSTEM's profile and registers
  // its uninstall entry under HKCU, where Intune's detection rule cannot see it.
  if (j.nsisWeb) {
    problems.push("an nsisWeb block is still present; it should have become nsis");
  }
  if (!j.nsis) {
    problems.push("no nsis block; the Windows installer options are missing");
  } else if (j.nsis.perMachine !== true) {
    problems.push(
      `nsis.perMachine is ${JSON.stringify(j.nsis.perMachine)}, expected true for Intune`,
    );
  }
  const publisher = j.win?.signtoolOptions?.publisherName;
  if (publisher !== BRAND.desktop.certificateName) {
    problems.push(`win publisherName is ${publisher}, expected ${BRAND.desktop.certificateName}`);
  }
  if (!String(j.win?.signtoolOptions?.sign).endsWith("watchdesk/scripts/sign-windows.cjs")) {
    problems.push("the Windows build doesn't use watchdesk/scripts/sign-windows.cjs for signing");
  }
  // The copyright carries both required legal forms, so check it says what it should rather than
  // that it omits "Bitwarden".
  if (j.copyright !== BRAND.desktop.copyright) {
    problems.push(`copyright is ${JSON.stringify(j.copyright)}, expected the brand.json value`);
  }
}

// 2. Built app: translations and static HTML.
if (!fs.existsSync(BUILD)) {
  warnings.push(`no build output at ${rel(BUILD)}; identity was still checked`);
} else {
  const files = walk(BUILD);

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

  for (const f of files.filter((p) => p.endsWith(".html"))) {
    const text = fs.readFileSync(f, "utf8").replace(/<!--[\s\S]*?-->/g, "");
    for (const m of text.matchAll(/>([^<]+)</g)) {
      if (BRAND_RE.test(m[1])) problems.push(`${rel(f)}: ${m[1].trim().slice(0, 90)}`);
    }
  }

  // 3. SDK licence, same rule as the extension.
  const gplDir = path.join(ROOT, "node_modules/@bitwarden/sdk-internal");
  const gplWasm = new Set(
    fs.existsSync(gplDir)
      ? walk(gplDir)
          .filter((p) => p.endsWith(".wasm"))
          .map(sha)
      : [],
  );
  for (const f of files.filter((p) => p.endsWith(".wasm"))) {
    if (gplWasm.size && !gplWasm.has(sha(f))) {
      const name = path.basename(f);
      (/sdk|bitwarden/i.test(name) ? problems : warnings).push(
        `${rel(f)} is not identical to the GPL SDK wasm`,
      );
    }
  }
}

if (fs.existsSync(path.join(ROOT, "node_modules/@bitwarden/commercial-sdk-internal"))) {
  problems.push("node_modules/@bitwarden/commercial-sdk-internal is present");
}

// 4. Icons actually shipped must be the WatchDesk ones.
for (const name of ["icon.ico", "icon.png"]) {
  const ours = path.join(ROOT, "watchdesk/assets/desktop", name);
  const shipped = path.join(APP, "resources", name);
  if (!fs.existsSync(ours)) {
    problems.push(`watchdesk/assets/desktop/${name} is missing`);
  } else if (!fs.existsSync(shipped)) {
    problems.push(`apps/desktop/resources/${name} is missing`);
  } else if (sha(ours) !== sha(shipped)) {
    problems.push(`apps/desktop/resources/${name} is not the WatchDesk icon (rebrand not run?)`);
  }
}

// 5. Outbound links to Bitwarden's own properties that rebrand.mjs does not catch, because its
//    URL rule only covers bitwarden.com / bitwarden.eu hosts. The Help menu still carries
//    "File bug report" (Bitwarden's issue tracker) and a "Follow us" submenu of Bitwarden's
//    social accounts, which are wrong in a WatchDesk-branded internal app but need an owner
//    decision on what replaces them. A warning now, a failure for a release build.
{
  // Only what the desktop app itself ships. Stories and specs never reach a build, and libs is
  // mostly shared code whose Bitwarden URLs are inert sentinels rather than fetch targets --
  // DEFAULT_FILL_ASSIST_RULES_URL, for instance, is only compared against, never requested.
  const root = path.join(ROOT, "apps/desktop/src");
  const byFile = new Map();
  if (fs.existsSync(root)) {
    for (const f of walk(root)) {
      if (!/\.(ts|html)$/.test(f) || /\.(spec|stories)\.ts$/.test(f)) continue;
      const raw = fs.readFileSync(f, "utf8");
      // Join string concatenations before matching. menu.help.ts built its store links as
      //   "https://itunes.apple.com/app/" + "bitwarden-free-password-manager/id1137397744?mt=8"
      // and neither fragment matches on its own -- the first has no "bitwarden", the second no
      // scheme -- so seven of the thirteen Bitwarden links in that one file went unreported until
      // they were found by hand. Collapsing `" + "` first makes the concatenated form visible.
      //
      // This still only finds URLs containing "bitwarden". Two of that file's links never could be:
      // the Edge listing was an opaque extension id (detail/jbkfoedoll...), and the Safari one was
      // bitwarden.com/download, which rebrand.mjs rewrites to vault.watchdesk.biz and the lookahead
      // then skips. A store link under an opaque id is invisible to this check by construction, so
      // do not read a clean run as proof there are none.
      const text = raw.replace(/["'`]\s*\+\s*["'`]/g, "");
      for (const m of text.matchAll(
        /["'`](https?:\/\/(?!\S*vault\.watchdesk\.biz)\S*bitwarden[^"'`\s]*)["'`]/gi,
      )) {
        if (!byFile.has(f)) byFile.set(f, new Set());
        byFile.get(f).add(m[1].slice(0, 70));
      }
    }
  }
  if (byFile.size) {
    const sink = process.env.WATCHDESK_RELEASE === "1" ? problems : warnings;
    const total = [...byFile.values()].reduce((n, s) => n + s.size, 0);
    sink.push(`${total} link(s) to Bitwarden properties in ${byFile.size} desktop file(s):`);
    for (const [f, urls] of byFile) sink.push(`  ${rel(f)} -> ${[...urls].join(", ")}`);
  }
}

// 6. Installer, when electron-builder has run.
if (fs.existsSync(DIST)) {
  const installers = fs.readdirSync(DIST).filter((n) => n.endsWith(".exe"));
  if (!installers.length) warnings.push("apps/desktop/dist has no .exe");
  for (const n of installers) {
    if (/bitwarden/i.test(n)) problems.push(`installer is named ${n}`);
  }
}

for (const w of warnings) console.log(`WARN  ${w}`);
for (const p of problems) console.log(`FAIL  ${p}`);
console.log(`check-desktop: ${problems.length} problem(s), ${warnings.length} warning(s)`);
process.exit(problems.length ? 1 : 0);
