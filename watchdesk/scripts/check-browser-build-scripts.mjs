/**
 * Assert that apps/browser's chrome build scripts are still what the extension workflow
 * replicates.
 *
 * The workflow cannot simply run `npm run build:prod:chrome`, because cross-env sets
 * NODE_OPTIONS *inside* the script and so overrides anything the workflow puts in `env:`.
 * That script asks for an 8 GiB V8 heap on a runner with 7.7 GiB of RAM. To cap it, the
 * workflow runs webpack directly with the same environment the script would have set.
 *
 * apps/browser/package.json is upstream's file and we deliberately do not patch it -- every
 * patched upstream file is a merge conflict on the next sync. The cost of not patching it is
 * that the workflow now duplicates its contents, so this check exists to make that duplication
 * safe: if an upstream merge changes either script, the build fails here with an explanation
 * rather than silently building something different from what upstream intended.
 *
 * Usage: node watchdesk/scripts/check-browser-build-scripts.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PKG = path.join(ROOT, "apps/browser/package.json");

// What the workflow's build step reproduces. Keep these two in step with the `env:` block and
// the command in .github/workflows/watchdesk-extension.yml.
const EXPECTED = {
  "build:prod:chrome": "cross-env NODE_ENV=production npm run build:chrome",
  "build:chrome":
    'cross-env BROWSER=chrome MANIFEST_VERSION=3 NODE_OPTIONS="--max-old-space-size=8192" webpack',
};

const scripts = JSON.parse(fs.readFileSync(PKG, "utf8")).scripts ?? {};
const problems = [];

for (const [name, expected] of Object.entries(EXPECTED)) {
  const actual = scripts[name];
  if (actual === undefined) {
    problems.push(`apps/browser/package.json has no "${name}" script any more`);
  } else if (actual !== expected) {
    problems.push(
      `apps/browser/package.json "${name}" has changed\n` +
        `      expected: ${expected}\n` +
        `      actual:   ${actual}`,
    );
  }
}

// A pre/post hook would run as part of `npm run` but not as part of the direct webpack call,
// so the workflow would silently skip it.
for (const name of Object.keys(EXPECTED)) {
  for (const hook of [`pre${name}`, `post${name}`]) {
    if (scripts[hook] !== undefined) {
      problems.push(
        `apps/browser/package.json gained a "${hook}" hook, which the workflow does not run`,
      );
    }
  }
}

if (problems.length) {
  console.error("check-browser-build-scripts: the extension workflow is out of step with");
  console.error("apps/browser/package.json. Update the build step in");
  console.error(".github/workflows/watchdesk-extension.yml, then update EXPECTED in this file.\n");
  for (const p of problems) {
    console.error(`::error::${p}`);
  }
  process.exit(1);
}

console.log(
  `check-browser-build-scripts: ${Object.keys(EXPECTED).length} script(s) unchanged, no hooks added`,
);
