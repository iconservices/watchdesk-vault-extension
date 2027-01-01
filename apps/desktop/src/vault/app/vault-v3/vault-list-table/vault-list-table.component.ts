import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { switchMap, take } from "rxjs";

import { CollectionView } from "@bitwarden/common/admin-console/models/collections";
import { Organization } from "@bitwarden/common/admin-console/models/domain/organization";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { getOptionalUserId } from "@bitwarden/common/auth/services/account.service";
import { OrganizationId } from "@bitwarden/common/types/guid";
import { CipherArchiveService } from "@bitwarden/common/vault/abstractions/cipher-archive.service";
import { PremiumUpgradePromptService } from "@bitwarden/common/vault/abstractions/premium-upgrade-prompt.service";
import { CipherType } from "@bitwarden/common/vault/enums";
import { FolderView } from "@bitwarden/common/vault/models/view/folder.view";
import { CipherViewLike } from "@bitwarden/common/vault/utils/cipher-view-like-utils";
import { filterOutNullish } from "@bitwarden/common/vault/utils/observable-utilities";
import { ButtonModule, CalloutComponent, LinkModule } from "@bitwarden/components";
import { I18nPipe } from "@bitwarden/ui-common";
import {
  CipherRowMenuHandlers,
  CipherRowMenuService,
  copyPresentation$,
  DEFAULT_COPY_PRESENTATION,
  NewCipherMenuComponent,
  VaultItemsTableColumn,
  VaultItemsTableComponent,
  VaultItemsTableRowAction,
  VaultScope,
  VaultScopeType,
} from "@bitwarden/vault";

import { VaultItemEvent } from "../vault-items/vault-item-event";

/**
 * WatchDesk: the list width, in pixels, below which each column gives way so that names and the
 * copy buttons stay in view. Opening an item beside the list narrows it a lot.
 */
const COLUMN_MIN_WIDTHS: ReadonlyMap<VaultItemsTableColumn, number> = new Map([
  ["myFolders", 1040],
  ["vault", 840],
  ["sharedFolders", 640],
  ["actions", 360],
]);
const NARROW_WIDTH = 640;

@Component({
  selector: "app-vault-list-table",
  templateUrl: "./vault-list-table.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ButtonModule,
    CalloutComponent,
    I18nPipe,
    LinkModule,
    NewCipherMenuComponent,
    VaultItemsTableComponent,
  ],
  host: {
    class: "tw-flex tw-flex-col",
  },
})
export class VaultListTableComponent<C extends CipherViewLike> {
  private readonly accountService = inject(AccountService);
  private readonly cipherArchiveService = inject(CipherArchiveService);
  private readonly premiumUpgradePromptService = inject(PremiumUpgradePromptService);
  private readonly cipherRowMenuService = inject(CipherRowMenuService);
  private readonly userId$ = this.accountService.activeAccount$.pipe(getOptionalUserId);

  private readonly subscriptionEndedMessaging = toSignal(
    this.userId$.pipe(
      filterOutNullish(),
      switchMap((userId) => this.cipherArchiveService.showSubscriptionEndedMessaging$(userId)),
      take(1),
    ),
    { initialValue: false },
  );

  private readonly width = signal(Number.POSITIVE_INFINITY);

  protected readonly narrow = computed(() => this.width() < NARROW_WIDTH);

  protected readonly hiddenColumns = computed(
    () =>
      [...COLUMN_MIN_WIDTHS]
        .filter(([, minWidth]) => this.width() < minWidth)
        .map(([column]) => column),
    { equal: (a, b) => a.length === b.length },
  );

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const observer = new ResizeObserver(([entry]) => this.width.set(entry.contentRect.width));
    observer.observe(element);
    inject(DestroyRef).onDestroy(() => observer.disconnect());
  }

  readonly ciphers = input.required<C[]>();
  readonly folders = input<FolderView[]>([]);
  readonly collections = input<CollectionView[]>([]);
  readonly allCollections = input<CollectionView[]>([]);
  readonly scopedOrganizationId = input<OrganizationId | undefined>();
  readonly defaultCollectionId = input<string | undefined>();
  readonly organizations = input<Organization[]>([]);
  readonly orgRequiresDataOwnership = input<boolean>(false);
  readonly loading = input<boolean>(false);
  readonly canCreateCipher = input<boolean>(true);
  readonly showAddCipherBtn = input<boolean>(true);

  /** The vault scope — relayed to `vault-items-table` untouched. */
  readonly scope = input<VaultScope>();

  /** The organization the current vault scope names — relayed to `vault-items-table` untouched. */
  readonly organizationName = input<string>();

  /**
   * The shared folder the current vault scope has drilled into — relayed to `vault-items-table`
   * untouched.
   */
  readonly sharedFolderName = input<string>();

  /** The user's own folder the current vault scope names. */
  readonly folderName = input<string>();

  /** Whether the account has more than one vault — relayed to `vault-items-table` untouched. */
  readonly hasMultipleVaults = input(false);

  /** The account's active My vault items — relayed to `vault-items-table` untouched. */
  readonly myVaultItemCount = input(0);

  readonly onEvent = output<VaultItemEvent<C>>();
  readonly onAddCipher = output<CipherType>();
  readonly onAddFolder = output<void>();
  readonly onAddItemDialog = output<void>();
  readonly onImport = output<void>();

  protected readonly showPremiumCallout = computed(
    () => this.scope()?.type === VaultScopeType.Archive && this.subscriptionEndedMessaging(),
  );

  private readonly cipherRowMenuHandlers = computed<CipherRowMenuHandlers<C>>(() => ({
    edit: (item) => this.onEvent.emit({ type: "editCipher", item }),
    clone: (item) => this.onEvent.emit({ type: "clone", item }),
    assignToCollections: (item) =>
      this.onEvent.emit({ type: "assignToCollections", items: [item] }),
  }));

  protected readonly copyPresentation = toSignal(copyPresentation$(), {
    initialValue: DEFAULT_COPY_PRESENTATION,
  });

  protected readonly rowActions = computed<VaultItemsTableRowAction<C>[]>(() =>
    this.cipherRowMenuService.getRowActions<C>(this.allCollections(), this.cipherRowMenuHandlers()),
  );

  protected readonly itemAction = (item: C): void =>
    this.onEvent.emit({ type: "viewCipher", item });

  async navigateToGetPremium(): Promise<void> {
    await this.premiumUpgradePromptService.promptForPremium();
  }
}
