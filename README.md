# WATCHDESK Vault browser extension: source code

This is the source code of the WATCHDESK Vault browser extension, the password manager ICON Solutions Ltd
provides for its staff. It is published for the people who install the extension, as the GPL-3.0 licence requires.

WATCHDESK Vault is developed using [Bitwarden® open source software](https://github.com/bitwarden/clients). It is
a modified version of Bitwarden's clients, version 2026.11.2, changed by ICON in December 2026 and January 2027. It is not made,
endorsed or supported by Bitwarden, Inc. Bitwarden is a trademark of Bitwarden, Inc.

Privacy policy: [PRIVACY.md](PRIVACY.md)

## What ICON changed

- The name, logo, colours and links are WATCHDESK's.
- The extension only connects to `https://vault.watchdesk.biz`.
- Links and settings for Bitwarden's own services are removed.
- Bitwarden's commercially licensed code (`bitwarden_license`) isn't used and isn't in this copy.

Most changes are in the source. The text and logo changes are made at build time by
`watchdesk/scripts/rebrand.mjs`, using `watchdesk/brand.json` and `watchdesk/assets`.

## Build the extension

You need Node.js 24.17 or later, npm 11 and about 10 GB of free memory.

```sh
npm ci
rm -rf node_modules/@bitwarden/commercial-sdk-internal
node watchdesk/scripts/rebrand.mjs
cd apps/browser
BROWSER=chrome MANIFEST_VERSION=3 NODE_ENV=production \
  NODE_OPTIONS=--max-old-space-size=9000 npx webpack
cd ../..
node watchdesk/scripts/check-build.mjs apps/browser/build
```

The extension is then in `apps/browser/build`. To try it, open `chrome://extensions`, turn on Developer mode,
choose **Load unpacked** and select that folder. For a store release, `extension-version.mjs` adds the build number to the version.

The other apps are here because they share the same code. This copy is only checked for building the extension.

## Licence

GPL-3.0, see [LICENSE_GPL.txt](LICENSE_GPL.txt) and [LICENSE.txt](LICENSE.txt). The licence covers the code. It
doesn't give the right to use the WATCHDESK or Bitwarden names and logos.
