import { NgComponentOutlet } from "@angular/common";
import { Component } from "@angular/core";

import { AnonLayoutWrapperComponent } from "@bitwarden/components";

/** WatchDesk: sign-in and unlock pages, with a brand panel beside them when the window is wide. */
// Not OnPush: the pages inside, such as the unlock page, rely on change detection from above and
// otherwise stay on their loading spinner.
// eslint-disable-next-line @angular-eslint/prefer-on-push-component-change-detection
@Component({
  selector: "app-watchdesk-anon-layout",
  templateUrl: "./watchdesk-anon-layout.component.html",
  imports: [NgComponentOutlet],
  host: { class: "watchdesk-anon tw-flex tw-size-full" },
})
export class WatchDeskAnonLayoutComponent {
  protected readonly wrapper = AnonLayoutWrapperComponent;

  // Not translated: rebrand.mjs replaces "Bitwarden" in translations, and this credit must keep it.
  protected readonly attribution = "Developed using Bitwarden\u00ae open source software";
}
