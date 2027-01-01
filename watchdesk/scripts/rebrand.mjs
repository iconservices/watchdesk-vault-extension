#!/usr/bin/env node
// WatchDesk Vault rebrand: run from the repo root BEFORE building.
//   node watchdesk/scripts/rebrand.mjs [--check]
// Idempotent. It rewrites the working tree only (CI runs it on a fresh checkout),
// so upstream merges never conflict on the 60+ translation files.
// Code changes that need review (server lock, picker, updater) are NOT here:
// they are changed in the source directly.
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const BRAND = JSON.parse(fs.readFileSync(path.join(ROOT, "watchdesk/brand.json"), "utf8"));
const NAME = BRAND.productName;
const checkOnly = process.argv.includes("--check");
const changed = [];

// Legal notices stay: "Bitwarden Inc." / "Bitwarden, Inc." is the copyright holder (GPL-3.0 §5),
// and the attribution "Bitwarden® open source software" is the form the trademark guidelines allow.
const KEEP_KEYS = new Set(["watchdeskAttribution"]);

// Ordered: specific phrases first, then the generic name.
const PHRASES = [
  [/Bitwarden Password Manager/g, NAME],
  [/Bitwarden Authenticator/g, "an authenticator app"],
  [/Contact Bitwarden (Customer Success|support)/gi, `Contact ${BRAND.supportText}`],
  [/Bitwarden (Customer Success|support)/gi, BRAND.supportText],
  [/Bitwarden Help( Center)?/g, `${NAME} help`],
  [/Bitwarden community( forums)?/g, `${NAME} help`],
  [/Bitwarden (Families|Secrets Manager|Send|Teams|Enterprise|Premium)/g, "$1"],
  [/Bitwarden [Vv]ault/g, NAME],
];
const URL_RE = /https?:\/\/(?:www\.|vault\.|help\.)?bitwarden\.(?:com|eu)(?:\/[^\s"'`)<>\]]*)?/g;

function rebrandText(s) {
  let out = s.replace(URL_RE, BRAND.helpUrl);
  for (const [re, to] of PHRASES) out = out.replace(re, to);
  // Generic: every remaining "Bitwarden" except the legal forms.
  out = out.replace(/Bitwarden(?!®|,? Inc\b)/g, NAME);
  out = out.replace(/\bbitwarden\.com\b/g, new URL(BRAND.homepageUrl).host);
  out = out.replace(/(^|[.!?]\s+)an authenticator app/g, "$1An authenticator app");
  return out;
}

function write(file, before, after) {
  if (before === after) return;
  changed.push(path.relative(ROOT, file));
  if (!checkOnly) fs.writeFileSync(file, after);
}

// 1. Translation files (browser + desktop, all locales).
const LOCALE_DIRS = ["apps/browser/src/_locales", "apps/desktop/src/locales"];
for (const dir of LOCALE_DIRS) {
  for (const loc of fs.readdirSync(path.join(ROOT, dir))) {
    const file = path.join(ROOT, dir, loc, "messages.json");
    if (!fs.existsSync(file)) continue;
    const raw = fs.readFileSync(file, "utf8");
    const data = JSON.parse(raw);
    for (const [key, val] of Object.entries(data)) {
      if (KEEP_KEYS.has(key) || typeof val?.message !== "string") continue;
      val.message = rebrandText(val.message);
    }
    if (loc === "en") {
      data.extName = { message: NAME, description: "Extension name" };
      data.extDesc = { message: BRAND.extensionDescription, description: "Extension description" };
      data.watchdeskAttribution = { message: BRAND.attribution };
    } else {
      // Other locales: the name is not translated.
      if (data.extName) data.extName.message = NAME;
    }
    write(file, raw, JSON.stringify(data, null, 2) + "\n");
  }
}

// The version people see in the extension and in the browser's extension list: raise it by hand for
// each release. "version" stays Bitwarden's long number, because browsers only update to a higher
// one, the Vault server refuses some accounts to clients below 2026.10.1, and the code sends that one.
const EXTENSION_VERSION_NAME = "1.0.0";
// The extension id. The desktop app and the Vault server only accept this one.
const EXT_ID = BRAND.extension?.id || "";
if (!/^[a-p]{32}$/.test(EXT_ID)) {
  throw new Error("rebrand: brand.json extension.id must be 32 characters a-p");
}

// 2. Browser manifests.
for (const m of ["apps/browser/src/manifest.json", "apps/browser/src/manifest.v3.json"]) {
  const file = path.join(ROOT, m);
  if (!fs.existsSync(file)) continue;
  const raw = fs.readFileSync(file, "utf8");
  const j = JSON.parse(raw);
  j.short_name = BRAND.shortName;
  j.version_name = EXTENSION_VERSION_NAME;
  j.author = BRAND.author;
  j.homepage_url = BRAND.homepageUrl;
  for (const k of ["action", "browser_action"]) if (j[k]) j[k].default_title = NAME;
  // No update_url: the Chrome Web Store updates the extension itself and refuses a package that has it.
  write(file, raw, JSON.stringify(j, null, 2) + "\n");
}

// 3. UI source: links everywhere, plus visible text in markup.
//    Network constants are excluded on purpose: the server URL is locked in
//    code, not here.
const SRC_ROOTS = ["apps/browser/src", "apps/desktop/src", "libs"];
const SKIP =
  /(\.spec\.ts|\.stories\.ts|\/test\/|__mocks__|default-environment\.service\.ts|phishing-resources\.ts|autofill\/constants\/index\.ts|\/node_modules\/)/;
function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== "node_modules" && e.name !== "dist") walk(p, out);
    } else if (/\.(ts|html|ejs)$/.test(e.name) && !SKIP.test(p)) out.push(p);
  }
  return out;
}

// Text between tags, in STATIC pages only — the same shape check-build.mjs
// scans the built output for, so anything the gate can see is rebranded here
// first.
//
// Never .ts: a blanket pass over TypeScript would rename identifiers like
// BitwardenClient and break the build.
//
// Never *.component.html either. Angular templates are compiled into the JS
// bundle, so the gate never scans them — and they are full of code the name
// appears in. "@if (showDownloadBitwardenNudge$ | async)" is an identifier, and
// "{{ 'downloadBitwardenApps' | i18n }}" is a message key; rewriting either
// breaks the build or the runtime lookup. Visible text in a component template
// is reached through the translation files (step 1), or through the
// exact-match list in step 3b when it is written inline.
const isComponentTemplate = (file) => /\.component\.html$/.test(file);

function rebrandMarkupText(src) {
  return src.replace(/>([^<]+)</g, (whole, text) =>
    text.includes("{{") || text.includes("@") ? whole : ">" + rebrandText(text) + "<",
  );
}

for (const r of SRC_ROOTS) {
  for (const file of walk(path.join(ROOT, r), [])) {
    const raw = fs.readFileSync(file, "utf8");
    let out = raw;
    if (URL_RE.test(out)) {
      URL_RE.lastIndex = 0;
      out = out.replace(URL_RE, BRAND.helpUrl);
    }
    URL_RE.lastIndex = 0;
    if (/\.(html|ejs)$/.test(file) && !isComponentTemplate(file)) out = rebrandMarkupText(out);
    write(file, raw, out);
  }
}

// 3b. Literal UI strings the gate cannot see.
//
// check-build.mjs scans the manifest, translations and static HTML. Strings
// compiled into the JS bundle are invisible to it, so an extension can pass
// the gate and still say "Bitwarden" in the toolbar and the right-click menu.
//
// Exact matches, and every one MUST still apply. If upstream rewrites one of
// these lines the replacement stops matching and this fails loudly, which is
// the point: the alternative is shipping Bitwarden's name without noticing.
const CODE_STRINGS = [
  {
    file: "apps/browser/src/platform/badge/badge-browser-api.ts",
    from: 'const title = `Bitwarden${Utils.isNullOrEmpty(text) ? "" : ` [${text}]`}`;',
    to: "const title = `" + NAME + '${Utils.isNullOrEmpty(text) ? "" : ` [${text}]`}`;',
    why: "Firefox sidebar title",
  },
  {
    file: "apps/browser/src/autofill/browser/main-context-menu-handler.ts",
    from: '        title: "Bitwarden",',
    to: '        title: "' + NAME + '",',
    why: "right-click context menu root",
  },
  {
    file: "apps/browser/src/dirt/phishing-detection/popup/protected-by-component.html",
    from: '{{ "protectedBy" | i18n: "Bitwarden phishing blocker" }}',
    to: '{{ "protectedBy" | i18n: "' + NAME + ' phishing blocker" }}',
    why: "i18n argument, not a key",
  },
  {
    file: "apps/desktop/src/main/native-messaging.main.ts",
    from: '    const ids: Set<string> = new Set([\n      // Chrome extension\n      "chrome-extension://nngceckbapebfimnlniiiahkandclblb/",\n      // Chrome beta extension\n      "chrome-extension://hccnnhgbibccigepcmlgppchkpfdophk/",\n      // Edge extension\n      "chrome-extension://jbkfoedolllekgbhcbcoahefnbanhhlh/",\n      // Opera extension\n      "chrome-extension://ccnckbpmaceehanjmeomladnmlffdjgn/",\n    ]);',
    // EXT_ID is concatenated in, not embedded in the literal: the replacement text has to
    // carry the real id, since native-messaging.main.ts has no such binding of its own.
    to:
      "    const ids: Set<string> = new Set([\n      // WatchDesk Vault extension. Bitwarden's four store ids are deliberately not kept:\n      // this desktop build talks to our extension, and an extension from the Chrome Web\n      // Store has no business driving a vault pointed at our server.\n      \"chrome-extension://" +
      EXT_ID +
      '/",\n    ]);',
    why: "native messaging allow-list",
  },
];

for (const { file, from, to, why } of CODE_STRINGS) {
  const full = path.join(ROOT, file);
  if (!fs.existsSync(full))
    throw new Error(`rebrand: ${file} is gone (${why}) — update CODE_STRINGS`);
  const raw = fs.readFileSync(full, "utf8");
  if (raw.includes(to)) continue; // already applied; the script is idempotent
  if (!raw.includes(from)) {
    throw new Error(
      `rebrand: could not find the ${why} string in ${file}. Upstream changed it — update CODE_STRINGS.`,
    );
  }
  write(full, raw, raw.replace(from, to));
}

// 3b. Native messaging host name.
//
// Upstream calls the host com.8bit.bitwarden in three different shapes: the "name" inside the
// manifest, the manifest's own filename, and the Windows registry subkey under
// NativeMessagingHosts. Browsers key off that name, so two apps using the same one fight over a
// single manifest path and a single registry key. A technician running the real Bitwarden
// desktop app alongside this one gets whichever app wrote last, and if that is Bitwarden our
// extension loses desktop integration entirely -- biometric unlock included.
//
// Counted rather than listed line by line: there are 28 occurrences across three files, and
// spelling each out would be unreadable and no safer. If an upstream merge adds or removes one,
// the count stops matching and the build stops here rather than renaming only some of them and
// leaving the two sides disagreeing, which fails silently at runtime.
const NM_HOST = BRAND.desktop?.nativeMessagingHost || "";
if (!/^[a-z0-9]+(\.[a-z0-9_-]+)+$/.test(NM_HOST)) {
  throw new Error(
    "rebrand: brand.json desktop.nativeMessagingHost must be a dotted lowercase name",
  );
}
if (NM_HOST.includes("bitwarden")) {
  throw new Error(
    "rebrand: desktop.nativeMessagingHost must not collide with Bitwarden's own host name",
  );
}
const NM_HOST_UPSTREAM = "com.8bit.bitwarden";
const NM_HOST_FILES = [
  {
    file: "apps/desktop/src/main/native-messaging.main.ts",
    count: 21,
    why: "manifest name, manifest filenames and registry subkeys",
  },
  {
    file: "apps/browser/src/platform/ipc/transports/desktop-ipc.transport.ts",
    count: 1,
    why: "the host name the extension asks connectNative for",
  },
  {
    file: "apps/desktop/scripts/appx-manifest-created.js",
    count: 6,
    why: "registry keys the Store package registers; appx is in win.target",
  },
];
for (const { file, count, why } of NM_HOST_FILES) {
  const full = path.join(ROOT, file);
  if (!fs.existsSync(full)) {
    throw new Error(`rebrand: ${file} is gone (${why}) — update NM_HOST_FILES`);
  }
  const raw = fs.readFileSync(full, "utf8");
  const found = (raw.match(new RegExp(NM_HOST_UPSTREAM.replace(/\./g, "\\."), "g")) || []).length;
  if (found === 0) {
    if (raw.includes(NM_HOST)) continue; // already applied; the script is idempotent
    throw new Error(
      `rebrand: no native messaging host references left in ${file} (${why}). Upstream changed it — update NM_HOST_FILES.`,
    );
  }
  if (found !== count) {
    throw new Error(
      `rebrand: expected ${count} native messaging host references in ${file} (${why}) but found ${found}. Upstream changed it — update NM_HOST_FILES.`,
    );
  }
  write(full, raw, raw.split(NM_HOST_UPSTREAM).join(NM_HOST));
}

// 4. Icons and logos: every file in watchdesk/assets/<target> replaces the same relative path.
const ASSET_MAP = {
  "watchdesk/assets/browser": "apps/browser/src/images",
  "watchdesk/assets/desktop": "apps/desktop/resources",
  "watchdesk/assets/svg": "libs/assets/src/svg/svgs",
};
for (const [from, to] of Object.entries(ASSET_MAP)) {
  const src = path.join(ROOT, from);
  if (!fs.existsSync(src)) continue;
  const copy = (rel) => {
    const s = path.join(src, rel);
    if (fs.statSync(s).isDirectory())
      return fs.readdirSync(s).forEach((n) => copy(path.join(rel, n)));
    if (rel.endsWith(".md")) return;
    const d = path.join(ROOT, to, rel);
    const a = fs.readFileSync(s);
    const b = fs.existsSync(d) ? fs.readFileSync(d) : null;
    if (b && a.equals(b)) return;
    changed.push(path.relative(ROOT, d));
    if (!checkOnly) {
      fs.mkdirSync(path.dirname(d), { recursive: true });
      fs.writeFileSync(d, a);
    }
  };
  fs.readdirSync(src).forEach((n) => copy(n));
}

// 5. Desktop packaging identity; the updater feed is removed (Intune ships updates).
{
  const file = path.join(ROOT, "apps/desktop/electron-builder.json");
  if (fs.existsSync(file)) {
    const raw = fs.readFileSync(file, "utf8");
    const j = JSON.parse(raw);
    j.productName = NAME;
    j.appId = BRAND.desktop.appId;
    j.copyright = BRAND.desktop.copyright;
    // author, not just name: electron-builder derives appInfo.companyName from the packaged
    // package.json "author", and companyName becomes the exe's CompanyName field and the Publisher
    // shown in Add/Remove Programs. Upstream's author is "Bitwarden Inc. <hello@bitwarden.com>", so
    // without this the installed app tells users Bitwarden published our build. Verified on a real
    // per-machine install: CompanyName and Publisher both read "Bitwarden Inc." before this line.
    // win.signtoolOptions.publisherName does NOT cover it -- that is used for signing only.
    j.extraMetadata = {
      ...(j.extraMetadata || {}),
      name: BRAND.desktop.packageName,
      // An OBJECT, not a bare string. app-builder-lib 26.18.0 appInfo.js reads it as:
      //   const author = metadata.author || devMetadata.author; return author?.name
      // Upstream's package.json author is the string "Bitwarden Inc. <hello@bitwarden.com>", which
      // npm normalises into {name, email, url} on read, so .name resolves. extraMetadata is merged
      // in raw, so a bare string here has no .name: companyName then resolves to null, Publisher is
      // written empty and the exe keeps Electron's own CompanyName, "GitHub, Inc.". Both of those
      // were observed on a real install before this was changed to an object.
      author: { name: BRAND.author },
    };
    // An empty list, not `delete`. With no publish configuration electron-builder falls back to
    // inferring one from package.json "repository", which here is bitwarden/clients: that would
    // write an app-update.yml pointing at Bitwarden's GitHub releases, and the updater would then
    // offer their build as an update to ours. An explicit empty list emits no app-update.yml.
    j.publish = [];
    j.generateUpdatesFilesForAllChannels = false;

    if (j.win) {
      // Windows ships through Intune as one offline installer.
      //
      // - nsis-web downloads the payload from the publish feed at install time, and that feed
      //   was just deleted, so it cannot be built here.
      // - appx carries Bitwarden's Microsoft Store identity (identityName 8bitSolutionsLLC.*,
      //   publisher CN=14D52771-...). Shipping that would assert their publisher identity, and
      //   Intune does not need it.
      // - portable leaves no uninstall entry, which Intune needs to detect the app.
      j.win.target = ["nsis"];
      // Our own signing script instead of upstream's sign.js. It signs only when
      // WATCHDESK_SIGN_THUMBPRINT is set, so ordinary builds stay unsigned. SHA-256 only: the
      // default also asks for a SHA-1 signature, which Windows no longer trusts.
      j.win.signtoolOptions = {
        sign: "../../watchdesk/scripts/sign-windows.cjs",
        publisherName: BRAND.desktop.certificateName,
        signingHashAlgorithms: ["sha256"],
      };
    }
    // The nsisWeb options carry over to nsis; installer.nsh is brand-neutral.
    if (j.nsisWeb && !j.nsis) {
      j.nsis = j.nsisWeb;
      delete j.nsisWeb;
    }
    if (j.nsis) {
      // Intune deploys Win32 apps in SYSTEM context, so the install must be machine-wide.
      // Upstream's perMachine: false installs under %LOCALAPPDATA% of whoever runs it and writes
      // its uninstall entry to HKCU. Run as SYSTEM that means the files land in SYSTEM's own
      // profile, nobody else can launch the app, and the HKCU detection key is invisible to Intune
      // -- so Intune reports the install as failed and retries it forever.
      j.nsis.perMachine = true;
      // oneClick stays false, which keeps a usable interactive installer for manual installs. The
      // assisted installer accepts /S, so Intune still installs silently.
      j.nsis.oneClick = false;
      // installer.nsh elevates when installMode is "all", which perMachine forces. Under SYSTEM the
      // UAC_IsAdmin check short-circuits, so there is no prompt to hang a silent install.
      j.nsis.allowElevation = true;
    }
    delete j.appx;

    write(file, raw, JSON.stringify(j, null, 2) + "\n");
  }
}

// 6. Brand-chrome assets must actually be branded.
//
// This gate exists because the sidebar shipped with Bitwarden's wordmark in the first installed
// build. check-build.mjs scans the output for the TEXT "Bitwarden", but a logo is SVG path data,
// so no text scan can ever catch it. Overriding bitwarden-logo.icon.ts branded the login screen
// and made the gap look fixed, while nav-logo.component.html renders a DIFFERENT asset
// (sideNavLogo) hardcoded for the v2 side nav, ignoring the openIcon the apps pass in.
//
// Rather than hardcode a list that upstream can outgrow, read the logos nav-logo.component.ts
// actually imports and require every one to carry our brand. If upstream adds another logo to
// that component, this fails loudly instead of shipping someone else's trademark.
{
  const navLogo = path.join(ROOT, "libs/components/src/navigation/nav-logo.component.ts");
  if (!fs.existsSync(navLogo)) {
    throw new Error(
      "rebrand: nav-logo.component.ts is gone — the brand-chrome check needs updating",
    );
  }
  // Collect logos from nav-logo.component.ts AND from every app component that binds one as
  // [openIcon] on <bit-nav-logo>.
  //
  // Checking only nav-logo.component.ts was not enough, and shipped a second build with
  // Bitwarden's wordmark still in the desktop sidebar: that component renders its hardcoded
  // sideNavLogo only in the "vfo1" branch, while the desktop takes the other branch and renders
  // openIcon() -- which desktop-layout.component.ts supplies as PasswordManagerLogo, an asset the
  // narrower check never looked at.
  const sources = [navLogo];
  for (const appRoot of ["apps/desktop/src", "apps/web/src", "apps/browser/src"]) {
    const root = path.join(ROOT, appRoot);
    if (!fs.existsSync(root)) continue;
    const stack = [root];
    while (stack.length) {
      const dir = stack.pop();
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) {
          if (e.name !== "node_modules") stack.push(full);
        } else if (
          e.name.endsWith(".html") &&
          fs.readFileSync(full, "utf8").includes("[openIcon]")
        ) {
          const ts = full.replace(/\.html$/, ".ts");
          if (fs.existsSync(ts)) sources.push(ts);
        }
      }
    }
  }

  const logos = new Set();
  for (const src of sources) {
    const m = fs
      .readFileSync(src, "utf8")
      .match(/import\s*\{([^}]+)\}\s*from\s*"@bitwarden\/assets\/svg"/);
    if (!m) continue;
    for (const name of m[1].split(",").map((x) => x.trim())) {
      // BitSvg is the element type, not a logo.
      if (name && name !== "BitSvg") logos.add(name);
    }
  }
  if (!logos.size) {
    throw new Error("rebrand: found no nav logos to check — the brand-chrome check needs updating");
  }

  const svgDir = path.join(ROOT, "libs/assets/src/svg/svgs");
  const files = fs.readdirSync(svgDir).filter((f) => f.endsWith(".ts"));
  const unbranded = [];
  for (const logo of logos) {
    const defRe = new RegExp(`(?:const|let|var)\\s+${logo}\\s*=\\s*svg\``);
    const file = files.find((f) => defRe.test(fs.readFileSync(path.join(svgDir, f), "utf8")));
    if (!file) {
      unbranded.push(`${logo} (no file in libs/assets/src/svg/svgs defines it)`);
      continue;
    }
    // Byte identity against our own override, not a text search for the brand name: shield.ts is
    // a bare icon with no wordmark, so it legitimately never contains the product name, and a
    // text heuristic flags it as unbranded while it is in fact correct.
    const override = path.join(ROOT, "watchdesk/assets/svg", file);
    if (!fs.existsSync(override)) {
      unbranded.push(`${logo} -> ${file} (no override; add watchdesk/assets/svg/${file})`);
      continue;
    }
    if (!fs.readFileSync(override).equals(fs.readFileSync(path.join(svgDir, file)))) {
      unbranded.push(`${logo} -> ${file} (does not match watchdesk/assets/svg/${file})`);
    }
  }
  if (unbranded.length) {
    throw new Error(
      `rebrand: nav chrome still shows unbranded logos:\n  ${unbranded.join("\n  ")}`,
    );
  }
}

console.log(`${checkOnly ? "Would change" : "Changed"} ${changed.length} files.`);
if (process.env.REBRAND_VERBOSE) changed.forEach((f) => console.log("  " + f));
if (checkOnly && changed.length) process.exitCode = 1;
