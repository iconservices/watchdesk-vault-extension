import * as path from "path";

import {
  BrowserWindow,
  clipboard,
  dialog,
  MenuItemConstructorOptions,
  nativeImage,
} from "electron";

import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";

import { flagEnabled } from "../../platform/flags";
import { VersionMain } from "../../platform/main/version.main";
import { isMacAppStore, isSnapStore, isWindowsStore } from "../platform-utils.main";
import { UpdaterMain } from "../updater.main";

import { IMenubarMenu } from "./menubar";

export class AboutMenu implements IMenubarMenu {
  readonly id: string = "about";

  get label(): string {
    return "";
  }

  get items(): MenuItemConstructorOptions[] {
    return [this.separator, this.checkForUpdates, this.aboutBitwarden];
  }

  private readonly _i18nService: I18nService;
  private readonly _updater: UpdaterMain;
  private readonly _window: BrowserWindow;
  private readonly _version: string;
  private readonly _versionMain: VersionMain;

  constructor(
    i18nService: I18nService,
    version: string,
    window: BrowserWindow,
    updater: UpdaterMain,
    versionMain: VersionMain,
  ) {
    this._i18nService = i18nService;
    this._updater = updater;
    this._version = version;
    this._window = window;
    this._versionMain = versionMain;
  }

  private get separator(): MenuItemConstructorOptions {
    return { type: "separator" };
  }

  private get checkForUpdates(): MenuItemConstructorOptions {
    return {
      id: "checkForUpdates",
      label: this.localize("checkForUpdates"),
      visible: !isWindowsStore() && !isSnapStore() && !isMacAppStore(),
      click: () => this.checkForUpdate(),
    };
  }

  private get aboutBitwarden(): MenuItemConstructorOptions {
    return {
      id: "aboutBitwarden",
      label: this.localize("aboutBitwarden"),
      click: async () => {
        const sdkVersion = await this._versionMain.sdkVersion();
        const aboutInformation =
          this.localize("version", this._version) +
          "\nSDK " +
          sdkVersion +
          "\nShell " +
          process.versions.electron +
          "\nRenderer " +
          process.versions.chrome +
          "\nNode " +
          process.versions.node +
          "\nArchitecture " +
          process.arch;
        const productName = this.localize(
          flagEnabled("prereleaseBuild") ? "bitwardenBeta" : "bitwarden",
        );
        // WatchDesk: GPL-3.0 appropriate legal notices, mirroring the extension's about dialog
        // (apps/browser/src/tools/popup/settings/about-dialog/about-dialog.component.html).
        // The Bitwarden Inc. copyright stays: it is the upstream copyright holder (GPL-3.0 s5),
        // and "Bitwarden(R) open source software" is the form the trademark guidelines allow.
        //
        // watchdeskAttribution is injected by rebrand.mjs into the en locale only, per
        // .claude/rules/i18n.md. That is enough: translation.service.ts translate() falls back to
        // the en messages when a key is missing from the active locale, so this renders in every
        // language. rebrand.mjs does not rewrite .ts source (only the three entries in
        // CODE_STRINGS), so the copyright below is not at risk of being renamed.
        const year = new Date().getFullYear();
        const legalNotices =
          `\u00A9 ICON Services ${year}. \u00A9 Bitwarden Inc. 2015-${year}\n` +
          `${this.localize("watchdeskAttribution")}. ` +
          "Free software under the GNU GPL v3.0, with NO WARRANTY.";
        const result = await dialog.showMessageBox(this._window, {
          title: productName,
          message: productName,
          // Only aboutInformation goes to the clipboard below: support wants the version block,
          // not the licence notice pasted into every ticket.
          detail: `${aboutInformation}\n\n${legalNotices}`,
          type: "info",
          // WatchDesk: our logo instead of Windows' blue "i", at the size of a dialog icon.
          icon: nativeImage
            .createFromPath(path.join(__dirname, "images/icon.png"))
            .resize({ width: 48, height: 48, quality: "best" }),
          noLink: true,
          buttons: [this.localize("ok"), this.localize("copy")],
        });
        if (result.response === 1) {
          await clipboard.writeText(aboutInformation);
        }
      },
    };
  }

  private localize(s: string, p?: string) {
    return this._i18nService.t(s, p);
  }

  private async checkForUpdate() {
    // FIXME: Verify that this floating promise is intentional. If it is, add an explanatory comment and ensure there is proper error handling.
    // eslint-disable-next-line @typescript-eslint/no-floating-promises
    this._updater.checkForUpdate(true);
  }
}
