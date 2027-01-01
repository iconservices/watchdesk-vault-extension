import {
  AllowedFeatureFlagTypes,
  FeatureFlag,
  FeatureFlagValueType,
} from "@bitwarden/common/enums/feature-flag.enum";
import { ServerConfig } from "@bitwarden/common/platform/abstractions/config/server-config";
import { DefaultConfigService } from "@bitwarden/common/platform/services/config/default-config.service";

/**
 * WatchDesk: the Windows app uses the newer vault layout unless the server says otherwise.
 * Upstream's default is off, and Vaultwarden doesn't send the flag by itself.
 */
export class WatchDeskConfigService extends DefaultConfigService {
  protected override resolveFlag<Flag extends FeatureFlag>(
    serverConfig: ServerConfig | null,
    overrides: Partial<Record<FeatureFlag, AllowedFeatureFlagTypes>> | null,
    key: Flag,
  ): FeatureFlagValueType<Flag> {
    const undecided = overrides?.[key] == null && serverConfig?.featureStates?.[key] == null;
    if (key === FeatureFlag.VFO1Foundation && undecided) {
      return true as FeatureFlagValueType<Flag>;
    }
    return super.resolveFlag(serverConfig, overrides, key);
  }
}
