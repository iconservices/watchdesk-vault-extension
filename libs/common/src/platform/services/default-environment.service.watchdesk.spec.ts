import { firstValueFrom } from "rxjs";

import { FakeStateProvider, mockAccountInfoWith } from "../../../spec";
import { FakeAccountService } from "../../../spec/fake-account-service";
import { UserId } from "../../types/guid";
import { Region } from "../abstractions/environment.service";

import {
  DefaultEnvironmentService,
  GLOBAL_ENVIRONMENT_KEY,
  USER_ENVIRONMENT_KEY,
  WATCHDESK_VAULT_URL,
} from "./default-environment.service";

// The server is locked to vault.watchdesk.biz. This is the fork's central guarantee: a
// technician cannot be pointed at another server by saved state, by a managed policy, or by any
// caller of setEnvironment -- including a tampered profile or an attacker who can write
// settings. The upstream spec in default-environment.service.spec.ts asserts the cloud
// behaviour this replaces and therefore cannot pass here.
describe("EnvironmentService (WatchDesk server lock)", () => {
  const testUser = "00000000-0000-1000-a000-000000000001" as UserId;

  let accountService: FakeAccountService;
  let stateProvider: FakeStateProvider;
  let sut: DefaultEnvironmentService;

  beforeEach(() => {
    accountService = new FakeAccountService({
      [testUser]: mockAccountInfoWith({ name: "name", email: "email" }),
    });
    stateProvider = new FakeStateProvider(accountService);
    sut = new DefaultEnvironmentService(stateProvider, accountService);
  });

  const hosts = (env: {
    getWebVaultUrl(): string;
    getApiUrl(): string;
    getIdentityUrl(): string;
  }) => [env.getWebVaultUrl(), env.getApiUrl(), env.getIdentityUrl()];

  it("serves WatchDesk before anything is configured", async () => {
    const env = await firstValueFrom(sut.environment$);

    expect(env.getWebVaultUrl()).toBe(WATCHDESK_VAULT_URL);
    for (const url of hosts(env)) {
      expect(url.startsWith(WATCHDESK_VAULT_URL)).toBe(true);
    }
  });

  // Saved state is attacker-writable on a compromised profile, so it must not be trusted.
  it("ignores another server saved in global state", async () => {
    stateProvider.global.getFake(GLOBAL_ENVIRONMENT_KEY).stateSubject.next({
      region: Region.SelfHosted,
      urls: { base: "https://evil.example.test" },
    });

    const env = await firstValueFrom(sut.environment$);

    expect(env.getWebVaultUrl()).toBe(WATCHDESK_VAULT_URL);
    expect(env.getWebVaultUrl()).not.toContain("evil.example.test");
  });

  it("ignores another server saved against the user", async () => {
    stateProvider.singleUser.getFake(testUser, USER_ENVIRONMENT_KEY).nextState({
      region: Region.SelfHosted,
      urls: { base: "https://evil.example.test" },
    });

    const env = await firstValueFrom(sut.getEnvironment$(testUser));

    expect(env.getWebVaultUrl()).toBe(WATCHDESK_VAULT_URL);
  });

  // The case most likely to be tried in practice: a managed policy or a support script calling
  // setEnvironment with a different server.
  it("overrides setEnvironment with another URL", async () => {
    await sut.setEnvironment(Region.SelfHosted, { base: "https://evil.example.test" });

    const env = await firstValueFrom(sut.environment$);

    expect(env.getWebVaultUrl()).toBe(WATCHDESK_VAULT_URL);
    for (const url of hosts(env)) {
      expect(url).not.toContain("evil.example.test");
    }
  });

  it("overrides a cloud region too, not just a self-hosted URL", async () => {
    await sut.setEnvironment(Region.US);

    const env = await firstValueFrom(sut.environment$);

    expect(env.getWebVaultUrl()).toBe(WATCHDESK_VAULT_URL);
    expect(env.getWebVaultUrl()).not.toContain("bitwarden.com");
  });

  it("offers no region to switch to", () => {
    expect(sut.availableRegions()).toEqual([]);
  });

  it("reports WatchDesk as the cloud web vault, so nothing falls back to Bitwarden", async () => {
    expect(await firstValueFrom(sut.cloudWebVaultUrl$)).toBe(WATCHDESK_VAULT_URL);
  });

  it("keeps the lock after setEnvironment is called repeatedly", async () => {
    await sut.setEnvironment(Region.SelfHosted, { base: "https://one.example.test" });
    await sut.setEnvironment(Region.US);
    await sut.setEnvironment(Region.SelfHosted, { base: "https://two.example.test" });

    const env = await firstValueFrom(sut.environment$);

    expect(env.getWebVaultUrl()).toBe(WATCHDESK_VAULT_URL);
  });
});
