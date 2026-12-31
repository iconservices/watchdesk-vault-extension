// WatchDesk: links to Bitwarden's sites (help, pricing, downloads, cloud vault) are not shown in
// WatchDesk Vault. Anything the app tries to open on those hosts goes to WatchDesk instead.
// Build-time rewriting (watchdesk/scripts/rebrand.mjs) catches literals; this catches the rest,
// e.g. URLs assembled at runtime.

export const WATCHDESK_HELP_URL = "https://vault.watchdesk.biz";

const BITWARDEN_HOST = /^(?:[a-z0-9-]+\.)*bitwarden\.(?:com|eu|net|pw)$/i;

export function watchdeskRewriteUri(uri: string): string {
  try {
    const url = new URL(uri);
    if ((url.protocol === "https:" || url.protocol === "http:") && BITWARDEN_HOST.test(url.hostname)) {
      return WATCHDESK_HELP_URL;
    }
  } catch {
    // Not an absolute URL (extension pages, relative paths): leave it alone.
  }
  return uri;
}
