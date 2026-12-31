import { html } from "lit";

import { IconProps } from "../common-types";

// WatchDesk: the WatchDesk mark in place of the Bitwarden shield (trademark). It heads the
// "save this login?" bar on websites. Its colours are fixed, so theme and color do not apply.
export function Shield({ ariaHidden = true }: IconProps) {
  return html`
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      fill="none"
      aria-hidden="${ariaHidden}"
    >
      <rect width="512" height="512" rx="110" fill="#021D49" />
      <path
        fill="#fff"
        d="M248 244 156 413h56l63-117zM452 137 302 413h56l94-173zM455 96l-74 34-88 166 27 50z"
      />
      <path
        fill="#93D500"
        d="M271 166h-56l-77 143-26-45H56l82 149zM283 311l-26 52 28 50 26-51zM283 178l-27 49 28 51 27-50z"
      />
    </svg>
  `;
}
