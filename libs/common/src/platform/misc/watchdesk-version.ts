/**
 * The Bitwarden release this WATCHDESK build is based on.
 *
 * WATCHDESK Vault shows its own short version number (1.0.0 and up), but the server and the SDK
 * judge what an app can do by Bitwarden's numbering: a server can refuse sign-in to an app that
 * reports a lower number than an account's encryption needs, and can leave items out of a sync.
 * So what is sent is this number, never the one shown.
 *
 * Change it only when a Bitwarden release is merged in.
 */
export const UPSTREAM_CLIENT_VERSION = "2026.11.2";
