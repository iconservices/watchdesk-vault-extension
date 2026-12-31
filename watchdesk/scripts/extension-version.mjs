#!/usr/bin/env node
// Stamp the build number onto the extension version, in the built manifest.
//
// Chrome requires one to four integers, each 0-65535, and refuses to "update" to a version it
// already has. Appending the CI run number means a rebuild of the same upstream version is still
// a new version that managed browsers will take, and the published file name is unique, so a
// versioned blob is never overwritten.
//
// This lives in a file rather than inline in the workflow because JavaScript inside a shell
// string is fragile: an apostrophe in a comment ended the quoted string and broke the build.
//
// Usage: node extension-version.mjs <manifest.json> <run-number>
// Prints the new version on stdout.

import fs from "node:fs";

const [manifestPath, run] = process.argv.slice(2);
if (!manifestPath || !run) {
  throw new Error("usage: extension-version.mjs <manifest.json> <run-number>");
}

const runNumber = Number(run);
if (!Number.isInteger(runNumber) || runNumber < 0 || runNumber > 65535) {
  throw new Error(`run number "${run}" must be an integer from 0 to 65535 for Chrome`);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const base = manifest.version;
if (typeof base !== "string" || base === "") {
  throw new Error(`no version in ${manifestPath}`);
}

// At most three parts kept, so adding the build number cannot exceed the four Chrome allows.
const parts = base.split(".").slice(0, 3).map(Number);
if (parts.some((n) => !Number.isInteger(n) || n < 0 || n > 65535)) {
  throw new Error(`upstream version "${base}" is not a Chrome-compatible version`);
}

const version = [...parts, runNumber].join(".");
manifest.version = version;
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
console.log(version);
