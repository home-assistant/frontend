import type { ContextType } from "@lit/context";
import {
  mdiDelete,
  mdiDotsVertical,
  mdiHelpCircleOutline,
  mdiMemoryArrowDown,
  mdiPlus,
  mdiRobot,
} from "@mdi/js";
import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { html, LitElement } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { DataTableSettingsController } from "../../../common/controllers/data-table-settings-controller";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import type {
  HASSDomCurrentTargetEvent,
  HASSDomEvent,
} from "../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../common/translations/localize";
import { hasRejectedItems } from "../../../common/util/promise-all-settled-results";
import "../../../components/chips/ha-assist-chip";
import type {
  DataTableColumnContainer,
  RowClickedEvent,
  SelectionChangedEvent,
} from "../../../components/data-table/ha-data-table";
import "../../../components/ha-button";
import "../../../components/ha-dropdown";
import type {
  HaDropdown,
  HaDropdownSelectEvent,
} from "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-icon-button";
import type { HaIconButton } from "../../../components/ha-icon-button";
import "../../../components/ha-relative-time";
import "../../../components/ha-svg-icon";
import type { TagTrigger } from "../../../data/automation";
import { showAutomationEditor } from "../../../data/automation";
import {
  apiContext,
  configContext,
  connectionContext,
} from "../../../data/context";
import type { Tag, TagScannedEvent, UpdateTagParams } from "../../../data/tag";
import {
  createTag,
  deleteTag,
  EVENT_TAG_SCANNED,
  fetchTags,
  updateTag,
} from "../../../data/tag";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../dialogs/generic/show-dialog-box";
import "../../../layouts/hass-tabs-subpage-data-table";
import type { HaTabsSubpageDataTable } from "../../../layouts/hass-tabs-subpage-data-table";
import type {
  HomeAssistantConfig,
  HomeAssistantConnection,
  Route,
} from "../../../types";
import { documentationUrlForVersion } from "../../../util/documentation-url";
import { configSections } from "../config-sections";
import { showTagDetailDialog } from "./show-dialog-tag-detail";
import "./tag-image";

export interface TagRowData extends Tag {
  display_name: string;
  last_scanned_datetime: Date | null;
}

@customElement("ha-config-tags")
export class HaConfigTags extends LitElement {
  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @state() private _tags: Tag[] = [];

  @state() private _loading = true;

  @state() private _loadFailed = false;

  @state() private _selected: string[] = [];

  @query("hass-tabs-subpage-data-table", true)
  private _dataTable!: HaTabsSubpageDataTable;

  @query("#overflow-menu") private _overflowMenu?: HaDropdown;

  private _overflowTagId?: string;

  private _pendingOverflow?: { anchor: HaIconButton; tagId: string };

  private _overflowMenuShown = false;

  private _hidingOverflow = false;

  private _activeOverflowHides = 0;

  private _overflowAnchorObserver?: MutationObserver;

  private _listeningPendingDismiss = false;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: HomeAssistantConfig;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, Connection>({
    transformer: ({ connection }) => connection,
  })
  private _connection?: Connection;

  private _unsubTagScanned?: Promise<UnsubscribeFunc>;

  private get _canWriteTags() {
    return this._hassConfig.auth.external?.config.canWriteTag;
  }

  private _tableSettings = new DataTableSettingsController(this, {
    search: "tags-table-search",
  });

  private _columns = memoizeOne(
    (localize: LocalizeFunc, canWriteTags: boolean | undefined) => {
      const columns: DataTableColumnContainer<TagRowData> = {
        icon: {
          title: "",
          moveable: false,
          showNarrow: true,
          label: localize("ui.panel.config.tag.headers.icon"),
          type: "icon",
          template: (tag) => html`<tag-image .tag=${tag}></tag-image>`,
        },
        display_name: {
          title: localize("ui.panel.config.tag.headers.name"),
          main: true,
          sortable: true,
          urlName: "name",
          filterable: true,
          flex: 2,
        },
        id: {
          title: localize("ui.panel.config.tag.headers.tag_id"),
          sortable: true,
          filterable: true,
          defaultHidden: true,
        },
        last_scanned_datetime: {
          title: localize("ui.panel.config.tag.headers.last_scanned"),
          sortable: true,
          urlName: "last_scanned",
          direction: "desc",
          template: (tag) => html`
            ${
              tag.last_scanned_datetime
                ? html`<ha-relative-time
                    .datetime=${tag.last_scanned_datetime}
                    capitalize
                  ></ha-relative-time>`
                : localize("ui.panel.config.tag.never_scanned")
            }
          `,
        },
      };
      if (canWriteTags) {
        columns.write = {
          title: "",
          label: localize("ui.panel.config.tag.headers.write"),
          type: "icon-button",
          showNarrow: true,
          template: (tag) =>
            html`<ha-icon-button
              .tag=${tag}
              @click=${this._handleWriteClick}
              .label=${localize("ui.panel.config.tag.write")}
              .path=${mdiMemoryArrowDown}
            ></ha-icon-button>`,
        };
      }
      columns.actions = {
        title: "",
        label: localize("ui.panel.config.generic.headers.actions"),
        showNarrow: true,
        moveable: false,
        hideable: false,
        type: "overflow-menu",
        template: (tag) => html`
          <ha-icon-button
            data-tag-id=${tag.id}
            .ariaHasPopup=${"menu"}
            .label=${localize("ui.common.overflow_menu")}
            .path=${mdiDotsVertical}
            @pointerdown=${this._handleOverflowPointerDown}
            @keydown=${this._handleOverflowKeyDown}
            @click=${this._toggleOverflowMenu}
          ></ha-icon-button>
        `,
      };
      return columns;
    }
  );

  private _handleOverflowPointerDown = (ev: PointerEvent) => {
    if (this._overflowMenu?.open || this._hidingOverflow) {
      ev.stopPropagation();
    }
  };

  private _handleOverflowKeyDown = (ev: KeyboardEvent) => {
    if (
      ev.key === "Escape" &&
      (this._overflowMenu?.open || this._hidingOverflow)
    ) {
      ev.preventDefault();
      ev.stopPropagation();
      this._closeOverflowMenu(true);
    }
  };

  private _handleDocumentPendingPointerDown = (ev: PointerEvent) => {
    if (this._overflowMenu && ev.composedPath().includes(this._overflowMenu)) {
      return;
    }
    this._clearPendingOverflow();
  };

  private _handleDocumentPendingKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === "Tab") {
      this._clearPendingOverflow();
    }
  };

  private _setPendingOverflow(pending?: {
    anchor: HaIconButton;
    tagId: string;
  }) {
    this._pendingOverflow = pending;
    if (pending && !this._listeningPendingDismiss) {
      document.addEventListener(
        "pointerdown",
        this._handleDocumentPendingPointerDown
      );
      document.addEventListener("keydown", this._handleDocumentPendingKeyDown);
      this._listeningPendingDismiss = true;
    } else if (!pending && this._listeningPendingDismiss) {
      document.removeEventListener(
        "pointerdown",
        this._handleDocumentPendingPointerDown
      );
      document.removeEventListener(
        "keydown",
        this._handleDocumentPendingKeyDown
      );
      this._listeningPendingDismiss = false;
    }
  }

  private _clearPendingOverflow() {
    this._setPendingOverflow(undefined);
  }

  private _toggleOverflowMenu = (
    ev: HASSDomCurrentTargetEvent<HaIconButton>
  ) => {
    const menu = this._overflowMenu;
    const tagId = ev.currentTarget.dataset.tagId;
    if (!menu || !tagId) {
      return;
    }

    const anchor = ev.currentTarget;

    if (this._hidingOverflow) {
      if (this._pendingOverflow?.anchor === anchor) {
        this._clearPendingOverflow();
      } else {
        this._setPendingOverflow({ anchor, tagId });
      }
      return;
    }

    if (menu.open) {
      if (menu.anchorElement === anchor) {
        this._closeOverflowMenu(true);
      } else {
        this._setPendingOverflow({ anchor, tagId });
        this._closeOverflowMenu(false);
      }
      return;
    }

    this._openOverflowMenu(anchor, tagId);
  };

  private _openOverflowMenu(anchor: HaIconButton, tagId: string) {
    if (!this._overflowMenu || !anchor.isConnected) {
      return;
    }

    this._clearPendingOverflow();
    this._disconnectOverflowAnchorObserver();
    this._hidingOverflow = false;
    this._overflowMenu.anchorElement = anchor;
    this._overflowTagId = tagId;
    this._overflowMenu.open = true;
    this._observeOverflowAnchor(anchor);
  }

  private _closeOverflowMenu(clearPending = true) {
    if (clearPending) {
      this._clearPendingOverflow();
    }
    this._disconnectOverflowAnchorObserver();

    if (!this._overflowMenu) {
      this._overflowMenuShown = false;
      this._hidingOverflow = false;
      this._activeOverflowHides = 0;
      this._overflowTagId = undefined;
      return;
    }

    if (this._overflowMenu.open) {
      if (this._overflowMenuShown) {
        this._hidingOverflow = true;
        this._overflowMenu.open = false;
        return;
      }
      this._overflowMenu.open = false;
    }

    if (!this._hidingOverflow) {
      const pending = this._pendingOverflow;
      this._clearPendingOverflow();
      if (
        pending &&
        pending.anchor.isConnected &&
        this._tags.some((tag) => tag.id === pending.tagId)
      ) {
        this._openOverflowMenu(pending.anchor, pending.tagId);
        return;
      }
      this._overflowMenu.anchorElement = undefined;
      this._overflowTagId = undefined;
    }
  }

  private _observeOverflowAnchor(anchor: HaIconButton) {
    const root = anchor.getRootNode();
    const target =
      root instanceof ShadowRoot
        ? root
        : (anchor.closest(".mdc-data-table__content")?.parentElement ??
          anchor.parentElement);
    if (!target) {
      return;
    }

    this._overflowAnchorObserver = new MutationObserver(() => {
      if (!anchor.isConnected) {
        this._closeOverflowMenu(true);
      }
    });
    this._overflowAnchorObserver.observe(target, {
      childList: true,
      subtree: true,
    });
  }

  private _disconnectOverflowAnchorObserver() {
    this._overflowAnchorObserver?.disconnect();
    this._overflowAnchorObserver = undefined;
  }

  private _overflowMenuShowing = (ev: Event) => {
    if (!ev.defaultPrevented) {
      this._overflowMenuShown = true;
    }
  };

  private _overflowMenuHiding = (ev: Event) => {
    if (!this.isConnected || ev.defaultPrevented) {
      return;
    }
    this._activeOverflowHides += 1;
    this._hidingOverflow = true;
    queueMicrotask(() => {
      if (ev.defaultPrevented) {
        this._activeOverflowHides = Math.max(0, this._activeOverflowHides - 1);
        if (this._activeOverflowHides === 0) {
          this._hidingOverflow = false;
        }
      }
    });
  };

  private _overflowMenuClosed = () => {
    if (!this.isConnected) {
      return;
    }
    this._activeOverflowHides = Math.max(0, this._activeOverflowHides - 1);
    if (this._activeOverflowHides > 0) {
      return;
    }

    if (this._overflowMenu?.open) {
      this._hidingOverflow = false;
      return;
    }

    this._overflowMenuShown = false;
    this._hidingOverflow = false;
    this._disconnectOverflowAnchorObserver();

    if (!this._overflowMenu) {
      this._clearPendingOverflow();
      this._overflowTagId = undefined;
      return;
    }

    const pending = this._pendingOverflow;
    this._clearPendingOverflow();

    if (
      pending &&
      pending.anchor.isConnected &&
      this._tags.some((tag) => tag.id === pending.tagId)
    ) {
      this._openOverflowMenu(pending.anchor, pending.tagId);
      return;
    }

    this._overflowMenu.anchorElement = undefined;
    this._overflowTagId = undefined;
  };

  private _data = memoizeOne((tags: Tag[]): TagRowData[] =>
    tags.map((tag) => ({
      ...tag,
      display_name: tag.name || tag.id,
      last_scanned_datetime: tag.last_scanned
        ? new Date(tag.last_scanned)
        : null,
    }))
  );

  public connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated && !this._unsubTagScanned) {
      this._subscribe();
    }
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._unsubscribe();
    this._clearPendingOverflow();
    this._disconnectOverflowAnchorObserver();
    const menu = this._overflowMenu;
    const wasOpen = Boolean(menu?.open);
    if (menu) {
      menu.open = false;
      menu.anchorElement = undefined;
    }
    this._overflowMenuShown = false;
    this._activeOverflowHides = 0;
    this._overflowTagId = undefined;
    this._hidingOverflow = wasOpen;
    if (wasOpen && menu) {
      menu.updateComplete.then(() => {
        if (this._activeOverflowHides === 0 && !this._overflowMenu?.open) {
          this._hidingOverflow = false;
          if (this.isConnected) {
            this._overflowMenuClosed();
          }
        }
      });
    }
  }

  protected firstUpdated(changedProperties: PropertyValues<this>) {
    super.firstUpdated(changedProperties);
    this._fetchTags();
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (changedProps.has("_connection")) {
      this._unsubscribe();
    }
    if (!this._unsubTagScanned) {
      this._subscribe();
    }
    if (changedProps.has("_tags")) {
      if (
        this._pendingOverflow &&
        !this._tags.some((tag) => tag.id === this._pendingOverflow!.tagId)
      ) {
        this._clearPendingOverflow();
      }
      if (
        this._overflowTagId &&
        !this._tags.some((tag) => tag.id === this._overflowTagId)
      ) {
        this._closeOverflowMenu(true);
      }
    }
  }

  private _subscribe(): void {
    if (!this._connection || !this.isConnected) {
      return;
    }
    this._unsubTagScanned = this._connection.subscribeEvents<TagScannedEvent>(
      (ev) => {
        const foundTag = this._tags.find((tag) => tag.id === ev.data.tag_id);
        if (!foundTag) {
          this._fetchTags();
          return;
        }
        foundTag.last_scanned = ev.time_fired;
        this._tags = [...this._tags];
      },
      EVENT_TAG_SCANNED
    );
  }

  private _unsubscribe(): void {
    this._unsubTagScanned?.then((unsub) => unsub());
    this._unsubTagScanned = undefined;
  }

  protected render() {
    return html`
      <hass-tabs-subpage-data-table
        .narrow=${this.narrow}
        back-path="/config/connectivity"
        .route=${this.route}
        .tabs=${configSections.tags}
        .columns=${this._columns(this._localize, this._canWriteTags)}
        .loading=${this._loading}
        .data=${this._data(this._tags)}
        .noDataText=${this._localize("ui.panel.config.tag.no_tags")}
        .loadError=${
          this._loadFailed
            ? this._localize("ui.panel.config.tag.load_failed")
            : undefined
        }
        @retry-load=${this._retryFetchTags}
        .filter=${this._tableSettings.search}
        @search-changed=${this._tableSettings.searchChanged}
        sync-url
        selectable
        .selected=${this._selected.length}
        @selection-changed=${this._handleSelectionChanged}
        has-fab
        clickable
        @row-click=${this._editTag}
        id="id"
      >
        <ha-icon-button
          slot="toolbar-icon"
          @click=${this._showHelp}
          .label=${this._localize("ui.common.help")}
          .path=${mdiHelpCircleOutline}
        ></ha-icon-button>
        <ha-assist-chip
          slot="selection-bar"
          .label=${this._localize("ui.common.delete")}
          .disabled=${!this._selected.length}
          @click=${this._removeSelected}
        ></ha-assist-chip>
        <ha-button slot="fab" size="l" @click=${this._addTag}>
          <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
          ${this._localize("ui.panel.config.tag.add_tag")}
        </ha-button>
      </hass-tabs-subpage-data-table>
      <ha-dropdown
        id="overflow-menu"
        @wa-select=${this._handleOverflowAction}
        @wa-show=${this._overflowMenuShowing}
        @wa-hide=${this._overflowMenuHiding}
        @wa-after-hide=${this._overflowMenuClosed}
      >
        <ha-dropdown-item value="create_automation">
          <ha-svg-icon slot="icon" .path=${mdiRobot}></ha-svg-icon>
          ${this._localize("ui.panel.config.tag.create_automation")}
        </ha-dropdown-item>
        <ha-dropdown-item variant="danger" value="delete">
          <ha-svg-icon slot="icon" .path=${mdiDelete}></ha-svg-icon>
          ${this._localize("ui.common.delete")}
        </ha-dropdown-item>
      </ha-dropdown>
    `;
  }

  private _handleOverflowAction = (ev: HaDropdownSelectEvent) => {
    const action = ev.detail.item.value;

    if (
      !action ||
      !this._overflowTagId ||
      this._hidingOverflow ||
      !this._overflowMenu?.open ||
      !this._overflowMenu.anchorElement?.isConnected
    ) {
      return;
    }

    const tag = this._tags.find((t) => t.id === this._overflowTagId);
    if (!tag) {
      return;
    }

    switch (action) {
      case "create_automation":
        this._createAutomation(tag);
        break;
      case "delete":
        this._removeTag(tag);
        break;
    }
  };

  private _handleWriteClick = (ev: Event) =>
    this._openWrite((ev.currentTarget as any).tag);

  private _createAutomation = (tag: Tag) => {
    const data = {
      alias: this._localize("ui.panel.config.tag.automation_title", {
        name: tag.name || tag.id,
      }),
      trigger: [{ trigger: "tag", tag_id: tag.id } as TagTrigger],
    };
    showAutomationEditor(data);
  };

  private _editTag = (ev: CustomEvent<RowClickedEvent>) => {
    const tag = this._tags.find((t) => t.id === ev.detail.id);
    this._openDialog(tag);
  };

  private _showHelp() {
    showAlertDialog(this, {
      title: this._localize("ui.panel.config.tag.caption"),
      text: html`
        <p>
          ${this._localize("ui.panel.config.tag.detail.usage", {
            companion_link: html`<a
              href="https://companion.home-assistant.io/"
              target="_blank"
              rel="noreferrer"
              >${this._localize("ui.panel.config.tag.detail.companion_apps")}</a
            >`,
          })}
        </p>
        <p>
          <a
            href=${documentationUrlForVersion(
              this._hassConfig.config.version,
              "/integrations/tag/"
            )}
            target="_blank"
            rel="noreferrer"
          >
            ${this._localize("ui.panel.config.tag.learn_more")}
          </a>
        </p>
      `,
    });
  }

  private async _fetchTags() {
    try {
      this._tags = await fetchTags(this._api.callWS);
      this._loadFailed = false;
    } catch {
      this._loadFailed = true;
    } finally {
      this._loading = false;
    }
  }

  private _retryFetchTags() {
    this._loading = true;
    this._fetchTags();
  }

  private _openWrite(tag: Tag) {
    this._hassConfig.auth.external!.fireMessage({
      type: "tag/write",
      payload: { name: tag.name || null, tag: tag.id },
    });
  }

  private _addTag() {
    this._openDialog();
  }

  private _openDialog(entry?: Tag) {
    showTagDetailDialog(this, {
      entry,
      openWrite: this._canWriteTags ? (tag) => this._openWrite(tag) : undefined,
      createEntry: (values, tagId) => this._createTag(values, tagId),
      updateEntry: entry
        ? (values) => this._updateTag(entry, values)
        : undefined,
      removeEntry: entry ? () => this._removeTag(entry) : undefined,
    });
  }

  private async _createTag(
    values: Partial<UpdateTagParams>,
    tagId?: string
  ): Promise<Tag> {
    const newTag = await createTag(this._api.callWS, values, tagId);
    this._tags = [...this._tags, newTag];
    return newTag;
  }

  private async _updateTag(
    selectedTag: Tag,
    values: Partial<UpdateTagParams>
  ): Promise<Tag> {
    const updated = await updateTag(this._api.callWS, selectedTag.id, values);
    this._tags = this._tags.map((tag) =>
      tag.id === selectedTag.id ? updated : tag
    );
    return updated;
  }

  private async _removeTag(selectedTag: Tag) {
    if (
      !(await showConfirmationDialog(this, {
        title: this._localize("ui.panel.config.tag.confirm_delete_title"),
        text: this._localize("ui.panel.config.tag.confirm_delete", {
          tag: selectedTag.name || selectedTag.id,
        }),
        dismissText: this._localize("ui.common.cancel"),
        confirmText: this._localize("ui.common.delete"),
        destructive: true,
      }))
    ) {
      return false;
    }
    try {
      await deleteTag(this._api.callWS, selectedTag.id);
      this._tags = this._tags.filter((tag) => tag.id !== selectedTag.id);
      return true;
    } catch (_err: any) {
      return false;
    }
  }

  private _handleSelectionChanged = (
    ev: HASSDomEvent<SelectionChangedEvent>
  ): void => {
    this._selected = ev.detail.value;
  };

  private _removeSelected = () => {
    let deleteFailed = false;
    showConfirmationDialog(this, {
      title: this._localize(
        "ui.panel.config.tag.confirm_delete_selected_title"
      ),
      text: this._localize("ui.panel.config.tag.confirm_delete_selected", {
        count: this._selected.length,
      }),
      confirmText: this._localize("ui.common.delete"),
      dismissText: this._localize("ui.common.cancel"),
      destructive: true,
      action: async () => {
        const results = await Promise.allSettled(
          this._selected.map((id) => deleteTag(this._api.callWS, id))
        );
        const deletedIds = new Set(
          this._selected.filter(
            (_id, index) => results[index].status === "fulfilled"
          )
        );
        this._tags = this._tags.filter((tag) => !deletedIds.has(tag.id));
        deleteFailed = hasRejectedItems(results);
        this._dataTable.clearSelection();
      },
    }).then((confirmed) => {
      if (confirmed && deleteFailed) {
        showAlertDialog(this, {
          title: this._localize("ui.panel.config.tag.delete_failed_title"),
          text: this._localize("ui.panel.config.tag.delete_failed"),
        });
      }
    });
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-tags": HaConfigTags;
  }
}
