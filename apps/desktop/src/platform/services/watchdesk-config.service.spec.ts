import { FeatureFlag } from "@bitwarden/common/enums/feature-flag.enum";
import { ServerConfig } from "@bitwarden/common/platform/abstractions/config/server-config";

import { WatchDeskConfigService } from "./watchdesk-config.service";

class TestService extends WatchDeskConfigService {
  resolve(featureStates: object | null, overrides: object | null, key: FeatureFlag) {
    const config = featureStates == null ? null : ({ featureStates } as ServerConfig);
    return this.resolveFlag(config, overrides, key);
  }
}

describe("WatchDeskConfigService", () => {
  const service = Object.create(TestService.prototype) as TestService;
  const flag = FeatureFlag.VFO1Foundation;

  it("turns the newer layout on when nothing decides it", () => {
    expect(service.resolve(null, null, flag)).toBe(true);
    expect(service.resolve({}, {}, flag)).toBe(true);
  });

  it("lets the server or an override turn it off", () => {
    expect(service.resolve({ [flag]: false }, null, flag)).toBe(false);
    expect(service.resolve({}, { [flag]: false }, flag)).toBe(false);
  });

  it("leaves other flags at their defaults", () => {
    expect(service.resolve(null, null, FeatureFlag.P384Passkeys)).toBe(false);
  });
});
