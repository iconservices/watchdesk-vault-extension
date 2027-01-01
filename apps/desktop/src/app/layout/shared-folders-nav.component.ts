import { ChangeDetectionStrategy, Component, computed, inject } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { combineLatest, map, switchMap } from "rxjs";

import { CollectionService } from "@bitwarden/admin-console/common";
import { OrganizationService } from "@bitwarden/common/admin-console/abstractions/organization/organization.service.abstraction";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { getUserId } from "@bitwarden/common/auth/services/account.service";
import { CollectionId, OrganizationId } from "@bitwarden/common/types/guid";
import { NavigationModule } from "@bitwarden/components";
import { I18nPipe } from "@bitwarden/ui-common";
import {
  PinnedFolderNode,
  sharedFolderNodes,
  VaultPinnedNavNodeComponent,
  vaultScopeCommands,
  VaultScopeType,
} from "@bitwarden/vault";

/**
 * WatchDesk: every shared folder in the side nav, so a client's logins are one click away.
 * Upstream lists only the folders a user has pinned.
 */
@Component({
  selector: "app-shared-folders-nav",
  templateUrl: "./shared-folders-nav.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NavigationModule, I18nPipe, VaultPinnedNavNodeComponent],
})
export class SharedFoldersNavComponent {
  private readonly accountService = inject(AccountService);
  private readonly collectionService = inject(CollectionService);
  private readonly organizationService = inject(OrganizationService);

  protected readonly organizations = toSignal(
    this.accountService.activeAccount$.pipe(
      getUserId,
      switchMap((userId) =>
        combineLatest([
          this.organizationService.organizations$(userId),
          this.collectionService.decryptedCollections$(userId),
        ]),
      ),
      map(([organizations, collections]) =>
        organizations
          .map((organization) => ({
            organization,
            nodes: sharedFolderNodes(organization.id as OrganizationId, collections),
          }))
          .filter(({ nodes }) => nodes.length > 0),
      ),
    ),
    { initialValue: [] },
  );

  /** Route commands by folder id, kept stable for `routerLink` between change detection passes. */
  protected readonly routes = computed(() => {
    const routes = new Map<CollectionId, string[]>();
    const add = (organizationId: OrganizationId, nodes: PinnedFolderNode[]) => {
      for (const node of nodes) {
        routes.set(
          node.id,
          vaultScopeCommands({
            type: VaultScopeType.Organization,
            organizationId,
            collectionId: node.id,
          }),
        );
        add(organizationId, node.children);
      }
    };
    for (const { organization, nodes } of this.organizations()) {
      add(organization.id as OrganizationId, nodes);
    }
    return routes;
  });
}
