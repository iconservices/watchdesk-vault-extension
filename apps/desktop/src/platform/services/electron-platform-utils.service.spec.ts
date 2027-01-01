import { mock } from "jest-mock-extended";

import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { MessagingService } from "@bitwarden/common/platform/abstractions/messaging.service";

import { version as desktopVersion } from "../../package.json";

import { ElectronPlatformUtilsService } from "./electron-platform-utils.service";

describe("ElectronPlatformUtilsService", () => {
  const originalIpc = (global as any).ipc;
  let service: ElectronPlatformUtilsService;

  beforeEach(() => {
    (global as any).ipc = {
      platform: { versions: { app: () => Promise.resolve(desktopVersion) } },
    };
    service = new ElectronPlatformUtilsService(mock<I18nService>(), mock<MessagingService>());
  });

  afterEach(() => {
    (global as any).ipc = originalIpc;
  });

  it("shows WATCHDESK's own version", async () => {
    expect(await service.getApplicationVersion()).toBe(desktopVersion);
  });

  it("reports a version the server accepts for accounts with V2 encryption", async () => {
    const [year, month, patch] = (await service.getApplicationVersionNumber())
      .split(".")
      .map(Number);

    // Vaultwarden and Bitwarden refuse desktop apps below 2026.10.2 for these accounts.
    expect(year * 10000 + month * 100 + patch).toBeGreaterThanOrEqual(20261002);
  });
});
