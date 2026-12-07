import "@home-assistant/webawesome/dist/components/divider/divider";
import {
  mdiAlphaABoxOutline,
  mdiDelete,
  mdiDotsVertical,
  mdiFolderEdit,
  mdiGrid,
  mdiListBoxOutline,
  mdiPlus,
} from "@mdi/js";
import type { UnsubscribeFunc } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { storage } from "../../common/decorators/storage";
import type { HASSDomEvent } from "../../common/dom/fire_event";
import { fireEvent } from "../../common/dom/fire_event";
import { navigate } from "../../common/navigate";
import { afterNextRender } from "../../common/util/render-status";
import "../../components/ha-button";
import "../../components/ha-dropdown";
import "../../components/ha-dropdown-item";
import "../../components/ha-icon-button";
import "../../components/ha-icon-button-arrow-prev";
import "../../components/ha-svg-icon";
import "../../components/ha-top-app-bar-fixed";
import "../../components/media-player/ha-media-manage-button";
import "../../components/media-player/ha-media-player-browse";
import type {
  HaMediaPlayerBrowse,
  MediaPlayerItemId,
} from "../../components/media-player/ha-media-player-browse";
import {
  getEntityIdFromCameraMediaSource,
  isCameraMediaSource,
} from "../../data/camera";
import {
  deleteConfigEntry,
  getConfigEntry,
  subscribeConfigEntries,
} from "../../data/config_entries";
import { getConfigFlowHandlers } from "../../data/config_flow";
import type {
  MediaPickedEvent,
  MediaPlayerItem,
  MediaPlayerLayoutType,
} from "../../data/media-player";
import { BROWSER_PLAYER, mediaPlayerPlayMedia } from "../../data/media-player";
import type { ResolvedMediaSource } from "../../data/media_source";
import { resolveMediaSource } from "../../data/media_source";
import { showConfigFlowDialog } from "../../dialogs/config-flow/show-dialog-config-flow";
import { showOptionsFlowDialog } from "../../dialogs/config-flow/show-dialog-options-flow";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../dialogs/generic/show-dialog-box";
import { haStyle } from "../../resources/styles";
import type { HomeAssistant, Route } from "../../types";
import "./ha-bar-media-player";
import type { BarMediaPlayer } from "./ha-bar-media-player";
import { showWebBrowserPlayMediaDialog } from "./show-media-player-dialog";
import type { HaDropdownSelectEvent } from "../../components/ha-dropdown";

const COLLECTION_IMAGE_DOMAIN = "collection_image";
const COLLECTIONS_MEDIA_SOURCE = `media-source://${COLLECTION_IMAGE_DOMAIN}`;

const createMediaPanelUrl = (entityId: string, items: MediaPlayerItemId[]) => {
  let path = `/media-browser/${entityId}`;
  for (const item of items.slice(1)) {
    path +=
      "/" +
      encodeURIComponent(`${item.media_content_type},${item.media_content_id}`);
  }
  return path;
};

@customElement("ha-panel-media-browser")
class PanelMediaBrowser extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @state() _currentItem?: MediaPlayerItem;

  @state() private _loadingCollection = false;

  private _collectionRequestPending = false;

  private _collectionUpdates?: Promise<UnsubscribeFunc>;

  @state() private _collectionCreationAvailable?: boolean;

  @state()
  @storage({
    key: "mediaBrowserPreferredLayout",
    state: true,
    subscribe: false,
  })
  private _preferredLayout: MediaPlayerLayoutType = "auto";

  private _navigateIds: MediaPlayerItemId[] = [
    {
      media_content_id: undefined,
      media_content_type: undefined,
    },
  ];

  @state()
  @storage({
    key: "mediaBrowseEntityId",
    state: true,
    subscribe: false,
  })
  private _entityId = BROWSER_PLAYER;

  @query("ha-media-player-browse") private _browser!: HaMediaPlayerBrowse;

  @query("ha-bar-media-player") private _player!: BarMediaPlayer;

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._collectionUpdates?.then(
      (unsubscribe) => unsubscribe(),
      () => undefined
    );
    this._collectionUpdates = undefined;
  }

  private get _collectionEntryId(): string | undefined {
    const id = this._currentItem?.media_content_id;
    if (id?.startsWith(`${COLLECTIONS_MEDIA_SOURCE}/`)) {
      return id.slice(COLLECTIONS_MEDIA_SOURCE.length + 1) || undefined;
    }
    return undefined;
  }

  private get _isBrowserRootWithoutCollections(): boolean {
    return (
      this._entityId === BROWSER_PLAYER &&
      this._navigateIds.length === 1 &&
      !!this._currentItem &&
      !this._currentItem.children?.some(
        (item) => item.media_content_id === COLLECTIONS_MEDIA_SOURCE
      )
    );
  }

  protected render(): TemplateResult {
    const isAdmin = this.hass.user?.is_admin;
    const isCollection = isAdmin && this._collectionEntryId;
    const canCreateCollection =
      isAdmin &&
      (this._currentItem?.media_content_id === COLLECTIONS_MEDIA_SOURCE ||
        (this._isBrowserRootWithoutCollections &&
          this._collectionCreationAvailable));
    return html`
      <ha-top-app-bar-fixed .narrow=${this.narrow}>
        ${
          this._navigateIds.length > 1
            ? html`
                <ha-icon-button-arrow-prev
                  slot="navigationIcon"
                  @click=${this._goBack}
                ></ha-icon-button-arrow-prev>
              `
            : nothing
        }
        <h1 class="page-title" slot="title">
          ${
            !this._currentItem
              ? this.hass.localize(
                  "ui.components.media-browser.media-player-browser"
                )
              : this._currentItem.title
          }
        </h1>
        <ha-media-manage-button
          slot="actionItems"
          .currentItem=${this._currentItem}
          @media-refresh=${this._refreshMedia}
        ></ha-media-manage-button>
        ${
          canCreateCollection
            ? html`
                <ha-button
                  slot="actionItems"
                  appearance="filled"
                  size="s"
                  @click=${this._createCollection}
                >
                  <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
                  ${this.hass.localize("ui.panel.media-browser.collection.create")}
                </ha-button>
              `
            : nothing
        }
        ${
          isCollection
            ? html`
                <ha-button
                  slot="actionItems"
                  appearance="filled"
                  size="s"
                  .loading=${this._loadingCollection}
                  @click=${this._manageCollection}
                >
                  <ha-svg-icon
                    slot="start"
                    .path=${mdiFolderEdit}
                  ></ha-svg-icon>
                  ${this.hass.localize("ui.components.media-browser.file_management.manage")}
                </ha-button>
              `
            : nothing
        }
        <ha-dropdown slot="actionItems" @wa-select=${this._handleMenuAction}>
          <ha-icon-button
            slot="trigger"
            .label=${this.hass.localize("ui.common.menu")}
            .path=${mdiDotsVertical}
          ></ha-icon-button>
          <ha-dropdown-item
            value="auto"
            class=${
              this._preferredLayout === "auto" ? "selected_menu_item" : ""
            }
          >
            ${this.hass.localize("ui.components.media-browser.auto")}
            <ha-svg-icon slot="icon" .path=${mdiAlphaABoxOutline}></ha-svg-icon>
          </ha-dropdown-item>
          <ha-dropdown-item
            value="grid"
            class=${
              this._preferredLayout === "grid" ? "selected_menu_item" : ""
            }
          >
            ${this.hass.localize("ui.components.media-browser.grid")}
            <ha-svg-icon slot="icon" .path=${mdiGrid}></ha-svg-icon>
          </ha-dropdown-item>
          <ha-dropdown-item
            value="list"
            class=${
              this._preferredLayout === "list" ? "selected_menu_item" : ""
            }
          >
            ${this.hass.localize("ui.components.media-browser.list")}
            <ha-svg-icon slot="icon" .path=${mdiListBoxOutline}></ha-svg-icon>
          </ha-dropdown-item>
          ${
            isCollection
              ? html`
                  <wa-divider></wa-divider>
                  <ha-dropdown-item value="delete-collection" variant="danger">
                    ${this.hass.localize("ui.panel.media-browser.collection.delete")}
                    <ha-svg-icon slot="icon" .path=${mdiDelete}></ha-svg-icon>
                  </ha-dropdown-item>
                `
              : nothing
          }
        </ha-dropdown>
        <ha-media-player-browse
          .entityId=${this._entityId}
          .navigateIds=${this._navigateIds}
          .preferredLayout=${this._preferredLayout}
          @media-picked=${this._mediaPicked}
          @media-browsed=${this._mediaBrowsed}
        ></ha-media-player-browse>
      </ha-top-app-bar-fixed>
      <ha-bar-media-player
        .hass=${this.hass}
        .entityId=${this._entityId}
        .narrow=${this.narrow}
        @player-picked=${this._playerPicked}
      ></ha-bar-media-player>
    `;
  }

  private _handleMenuAction(ev: HaDropdownSelectEvent) {
    const value = ev.detail.item.value;

    if (value === "delete-collection") {
      this._deleteCollection();
    } else if (["auto", "grid", "list"].includes(value)) {
      this._preferredLayout = value as MediaPlayerLayoutType;
    }
  }

  private _createCollection() {
    showConfigFlowDialog(this, {
      startFlowHandler: COLLECTION_IMAGE_DOMAIN,
      dialogClosedCallback: ({ flowFinished }) => {
        if (flowFinished) {
          this._refreshMedia();
        }
      },
    });
  }

  private _subscribeCollectionReloads(): Promise<UnsubscribeFunc> {
    const reloadingEntries = new Set<string>();
    return subscribeConfigEntries(
      this.hass,
      (updates) => {
        for (const { type, entry } of updates) {
          if (entry.domain !== COLLECTION_IMAGE_DOMAIN) {
            continue;
          }
          if (type === "removed" || entry.state === "failed_unload") {
            reloadingEntries.delete(entry.entry_id);
          } else if (entry.state === "unload_in_progress") {
            reloadingEntries.add(entry.entry_id);
          } else if (
            entry.state === "loaded" &&
            reloadingEntries.delete(entry.entry_id) &&
            this.isConnected &&
            this._navigateIds[this._navigateIds.length - 1]
              ?.media_content_id ===
              `${COLLECTIONS_MEDIA_SOURCE}/${entry.entry_id}`
          ) {
            this._refreshMedia();
          }
        }
      },
      { type: ["helper"] }
    );
  }

  private async _manageCollection() {
    const entryId = this._collectionEntryId;
    if (!entryId || this._collectionRequestPending) {
      return;
    }
    this._collectionRequestPending = true;
    const loadingTimeout = window.setTimeout(() => {
      this._loadingCollection = true;
    }, 500);
    try {
      // A successful options flow can return before the entry reloads.
      this._collectionUpdates ??= this._subscribeCollectionReloads().catch(
        (err) => {
          this._collectionUpdates = undefined;
          throw err;
        }
      );
      const [{ config_entry }] = await Promise.all([
        getConfigEntry(this.hass.callWS, entryId),
        this._collectionUpdates,
      ]);
      if (this.isConnected && this._collectionEntryId === entryId) {
        showOptionsFlowDialog(this, config_entry);
      }
    } catch {
      if (this.isConnected && this._collectionEntryId === entryId) {
        showAlertDialog(this, {
          text: this.hass.localize(
            "ui.panel.media-browser.collection.open_failed"
          ),
        });
      }
    } finally {
      window.clearTimeout(loadingTimeout);
      this._collectionRequestPending = false;
      this._loadingCollection = false;
    }
  }

  private async _deleteCollection() {
    const entryId = this._collectionEntryId;
    const item = this._currentItem;
    if (
      !entryId ||
      !item ||
      !(await showConfirmationDialog(this, {
        title: this.hass.localize(
          "ui.panel.media-browser.collection.delete_confirm_title"
        ),
        text: this.hass.localize(
          "ui.panel.media-browser.collection.delete_confirm_text",
          { name: item.title }
        ),
        confirmText: this.hass.localize("ui.common.delete"),
        destructive: true,
      }))
    ) {
      return;
    }
    try {
      await deleteConfigEntry(this.hass, entryId);
      if (!this.isConnected) {
        return;
      }
      if (this._collectionEntryId === entryId) {
        const collectionsUrl = createMediaPanelUrl(
          this._entityId,
          this._navigateIds.slice(0, -1)
        );
        if (await navigate(collectionsUrl, { replace: true })) {
          // The browser can reuse the cached parent when navigating up.
          afterNextRender(() => {
            if (
              this.isConnected &&
              this._navigateIds[this._navigateIds.length - 1]
                ?.media_content_id === COLLECTIONS_MEDIA_SOURCE
            ) {
              this._refreshMedia();
            }
          });
        }
      } else if (
        this._currentItem?.media_content_id === COLLECTIONS_MEDIA_SOURCE
      ) {
        this._refreshMedia();
      }
    } catch {
      if (this.isConnected) {
        showAlertDialog(this, {
          text: this.hass.localize(
            "ui.panel.media-browser.collection.delete_failed"
          ),
        });
      }
    }
  }

  public willUpdate(changedProps: PropertyValues<this>): void {
    super.willUpdate(changedProps);

    if (
      !this.hasUpdated &&
      this._entityId !== BROWSER_PLAYER &&
      !(this._entityId in this.hass.states)
    ) {
      this._entityId = BROWSER_PLAYER;
    }

    if (!changedProps.has("route")) {
      return;
    }

    if (this.route.path === "") {
      navigate(`/media-browser/${this._entityId}${location.search}`, {
        replace: true,
        keepDialogs: true,
      });
      return;
    }

    const [routePlayer, ...navigateIdsEncoded] = this.route.path
      .substring(1)
      .split("/");

    if (routePlayer !== this._entityId) {
      // Detect if picked player doesn't exist (anymore)
      // Can happen if URL bookmarked or stored in local storage
      if (
        routePlayer !== BROWSER_PLAYER &&
        this.hass.states[routePlayer] === undefined
      ) {
        navigate(`/media-browser/${BROWSER_PLAYER}`, { replace: true });
        showAlertDialog(this, {
          text: this.hass.localize(
            "ui.panel.media-browser.error.player_not_exist",
            {
              name: routePlayer,
            }
          ),
        });
        return;
      }
      this._entityId = routePlayer;
    }

    this._navigateIds = [
      {
        media_content_type: undefined,
        media_content_id: undefined,
      },
      ...navigateIdsEncoded.map((navigateId) => {
        const decoded = decodeURIComponent(navigateId);
        // Don't use split because media_content_id could contain commas
        const delimiter = decoded.indexOf(",");
        return {
          media_content_type: decoded.substring(0, delimiter),
          media_content_id: decoded.substring(delimiter + 1),
        };
      }),
    ];
    this._currentItem = undefined;
  }

  private _goBack() {
    navigate(
      createMediaPanelUrl(this._entityId, this._navigateIds.slice(0, -1))
    );
  }

  private _mediaBrowsed(ev: { detail: HASSDomEvents["media-browsed"] }) {
    if (ev.detail.ids === this._navigateIds) {
      this._currentItem = ev.detail.current;
      if (
        this.hass.user?.is_admin &&
        this._isBrowserRootWithoutCollections &&
        this._collectionCreationAvailable === undefined
      ) {
        this._collectionCreationAvailable = false;
        getConfigFlowHandlers(this.hass.callApi, "helper").then(
          (handlers) => {
            this._collectionCreationAvailable = handlers.includes(
              COLLECTION_IMAGE_DOMAIN
            );
          },
          () => {
            this._collectionCreationAvailable = undefined;
          }
        );
      }
      return;
    }

    navigate(createMediaPanelUrl(this._entityId, ev.detail.ids), {
      replace: ev.detail.replace,
    });
  }

  private async _mediaPicked(
    ev: HASSDomEvent<MediaPickedEvent>
  ): Promise<void> {
    const item = ev.detail.item;

    if (this._entityId !== BROWSER_PLAYER) {
      this._player.showResolvingNewMediaPicked();
      try {
        await mediaPlayerPlayMedia(
          this.hass,
          this._entityId,
          item.media_content_id,
          item.media_content_type
        );
      } catch (_err) {
        this._player.hideResolvingNewMediaPicked();
      }
      return;
    }

    // We won't cancel current media being played if we're going to
    // open a camera.
    if (isCameraMediaSource(item.media_content_id)) {
      fireEvent(this, "hass-more-info", {
        entityId: getEntityIdFromCameraMediaSource(item.media_content_id),
      });
      return;
    }

    this._player.showResolvingNewMediaPicked();
    let resolvedUrl: ResolvedMediaSource;
    try {
      resolvedUrl = await resolveMediaSource(this.hass, item.media_content_id);
    } catch (err: any) {
      showAlertDialog(this, {
        title: this.hass.localize(
          "ui.components.media-browser.media_browsing_error"
        ),
        text: err.message,
      });
      this._player.hideResolvingNewMediaPicked();
      return;
    }

    if (resolvedUrl.mime_type.startsWith("audio/")) {
      this._player.playItem(item, resolvedUrl);
      return;
    }

    showWebBrowserPlayMediaDialog(this, {
      sourceUrl: resolvedUrl.url,
      sourceType: resolvedUrl.mime_type,
      title: item.title,
      can_play: item.can_play,
    });
    this._player.hideResolvingNewMediaPicked();
  }

  private _playerPicked(ev) {
    const entityId: string = ev.detail.entityId;
    if (entityId === this._entityId) {
      return;
    }
    navigate(createMediaPanelUrl(entityId, this._navigateIds));
  }

  private _refreshMedia() {
    this._browser.refresh();
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        ha-media-manage-button {
          --mdc-theme-primary: var(--app-header-text-color);
        }

        ha-media-player-browse {
          height: calc(
            100vh -
              (
                100px + var(--header-height, 0px) +
                  var(--safe-area-inset-top, 0px) +
                  var(--safe-area-inset-bottom, 0px)
              )
          );
        }

        .page-title {
          font-size: inherit;
          margin: inherit;
          line-height: inherit;
        }

        :host([narrow]) ha-media-player-browse {
          height: calc(
            100vh -
              (
                68px + var(--header-height, 0px) +
                  var(--safe-area-inset-top, 0px) +
                  var(--safe-area-inset-bottom, 0px)
              )
          );
        }

        .selected_menu_item {
          color: var(--primary-color);
        }

        .selected_menu_item ha-svg-icon {
          color: currentColor;
        }

        ha-bar-media-player {
          position: fixed;
          bottom: var(--safe-area-inset-bottom, 0px);
          width: calc(
            var(--ha-top-app-bar-width, 100%) - var(
                --safe-area-inset-right,
                0px
              )
          );
        }
        :host([narrow]) ha-bar-media-player {
          width: calc(
            var(--ha-top-app-bar-width, 100%) - var(
                --safe-area-inset-left,
                0px
              ) - var(--safe-area-inset-right, 0px)
          );
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-panel-media-browser": PanelMediaBrowser;
  }
}
