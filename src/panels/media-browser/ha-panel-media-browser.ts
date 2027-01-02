import "@home-assistant/webawesome/dist/components/divider/divider";
import {
  mdiAlphaABoxOutline,
  mdiDelete,
  mdiDotsVertical,
  mdiFolderEdit,
  mdiGrid,
  mdiListBoxOutline,
  mdiPlus,
  mdiUpload,
} from "@mdi/js";
import type {
  HassEntityStates,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import { storage } from "../../common/decorators/storage";
import type { HASSDomEvent } from "../../common/dom/fire_event";
import { fireEvent } from "../../common/dom/fire_event";
import { navigate } from "../../common/navigate";
import type { LocalizeFunc } from "../../common/translations/localize";
import { afterNextRender } from "../../common/util/render-status";
import "../../components/ha-button";
import "../../components/ha-dropdown";
import "../../components/ha-dropdown-item";
import "../../components/ha-icon-button";
import "../../components/ha-icon-button-arrow-prev";
import "../../components/ha-spinner";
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
import {
  apiContext,
  configContext,
  connectionContext,
  statesContext,
} from "../../data/context";
import type {
  MediaPickedEvent,
  MediaPlayerItem,
  MediaPlayerLayoutType,
} from "../../data/media-player";
import {
  BROWSER_PLAYER,
  NATIVE_PLAYER,
  isLocalMediaPlayer,
  mediaPlayerPlayMedia,
} from "../../data/media-player";
import {
  allowsHomeAssistantPlaybackControl,
  localMediaPlayerForPreference,
  prefersNativeAudio,
  supportsNativeAudio,
  type NativeAudioState,
} from "../../external_app/native_audio";
import type { NativeAudioPreferenceChangeDetail } from "../../external_app/external_messaging";
import type { ResolvedMediaSource } from "../../data/media_source";
import {
  isLocalMediaSourceContentId,
  isLocalMediaUploadSupported,
  resolveMediaSource,
  uploadLocalMediaFiles,
} from "../../data/media_source";
import { showConfigFlowDialog } from "../../dialogs/config-flow/show-dialog-config-flow";
import { showOptionsFlowDialog } from "../../dialogs/config-flow/show-dialog-options-flow";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../dialogs/generic/show-dialog-box";
import { haStyle } from "../../resources/styles";
import type {
  HomeAssistantApi,
  HomeAssistantConnection,
  HomeAssistantConfig,
  Route,
} from "../../types";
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
  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @state() _currentItem?: MediaPlayerItem;

  @state() private _dragging = false;

  @state() private _uploading = 0;

  @state() private _loadingCollection = false;

  private _collectionUpdates?: Promise<UnsubscribeFunc>;

  @state() private _collectionCreationAvailable?: boolean;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: HomeAssistantConfig;

  @consume({ context: statesContext, subscribe: true })
  private _states?: HassEntityStates;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;
  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: (config) => !!config?.user?.is_admin,
  })
  private _isAdmin = false;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: (config) => !!config && supportsNativeAudio(config.auth),
  })
  private _nativeAudioAvailable = false;

  @state() private _preferNativePlayer = false;

  @state() private _allowRemoteControl = false;

  @state() private _nativeAudioSessionId?: string;

  private _nativeAudioPreferenceApplied = false;

  private _nativeAudioStateUnsubscribe?: () => void;

  private _nativeAudioStateRequested = false;

  private _nativeAudioSequence = -1;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: HomeAssistantConnection;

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

  constructor() {
    super();
    this.addEventListener("dragenter", this._handleDragEnter);
    // Without a dragover handler the browser would open a dropped file
    this.addEventListener("dragover", this._handleDragEnter);
  }

  public disconnectedCallback() {
    window.removeEventListener(
      "companion-native-audio-preference-change",
      this._handleNativeAudioPreferenceChanged
    );
    this._nativeAudioPreferenceApplied = false;
    this._nativeAudioStateUnsubscribe?.();
    this._nativeAudioStateUnsubscribe = undefined;
    super.disconnectedCallback();
    this._collectionUpdates?.then(
      (unsubscribe) => unsubscribe(),
      () => undefined
    );
    this._collectionUpdates = undefined;
  }

  public connectedCallback() {
    super.connectedCallback();
    window.addEventListener(
      "companion-native-audio-preference-change",
      this._handleNativeAudioPreferenceChanged
    );
  }

  private _handleNativeAudioPreferenceChanged = (event: Event) => {
    const detail = (event as CustomEvent<NativeAudioPreferenceChangeDetail>)
      .detail;
    if (typeof detail?.preferNativePlayer === "boolean") {
      this._preferNativePlayer =
        this._nativeAudioAvailable && detail.preferNativePlayer;
      this._applyPreferredLocalPlayer();
      this._refreshNativeAudioSession();
    }
    if (typeof detail?.allowRemoteControl === "boolean") {
      this._allowRemoteControl =
        this._nativeAudioAvailable && detail.allowRemoteControl;
      this._refreshNativeAudioSession();
    }
  };

  private _acceptNativeAudioState = (audioState: NativeAudioState) => {
    if (audioState.sequence < this._nativeAudioSequence) {
      return;
    }
    this._nativeAudioSequence = audioState.sequence;
    this._nativeAudioSessionId =
      this._preferNativePlayer && this._allowRemoteControl
        ? (audioState.session_id ?? undefined)
        : undefined;
  };

  private _refreshNativeAudioSession() {
    const bridge = window.companionAudio;
    if (
      !this._nativeAudioAvailable ||
      !this._preferNativePlayer ||
      !this._allowRemoteControl ||
      !bridge ||
      this._nativeAudioStateRequested
    ) {
      if (!this._preferNativePlayer || !this._allowRemoteControl) {
        this._nativeAudioSessionId = undefined;
      }
      return;
    }
    this._nativeAudioStateRequested = true;
    void bridge
      .request("state", {})
      .then(this._acceptNativeAudioState)
      .catch((error: unknown) => {
        // eslint-disable-next-line no-console
        console.warn(
          "Unable to identify this device's native audio player",
          error
        );
      })
      .finally(() => {
        this._nativeAudioStateRequested = false;
      });
  }

  private _subscribeToNativeAudioState() {
    if (!this._nativeAudioAvailable || this._nativeAudioStateUnsubscribe) {
      return;
    }
    const bridge = window.companionAudio;
    if (!bridge) {
      return;
    }
    this._nativeAudioStateUnsubscribe = bridge.subscribe(
      this._acceptNativeAudioState
    );
    this._refreshNativeAudioSession();
  }

  private _applyPreferredLocalPlayer(): boolean {
    const segments = this.route.path
      ? this.route.path.substring(1).split("/")
      : [];
    const currentPlayer = segments[0] || this._entityId;
    if (!isLocalMediaPlayer(currentPlayer)) {
      return false;
    }

    const preferredPlayer = localMediaPlayerForPreference(
      this._nativeAudioAvailable,
      this._preferNativePlayer
    );
    this._entityId = preferredPlayer;
    if (segments.length > 0 && segments[0] !== preferredPlayer) {
      segments[0] = preferredPlayer;
      navigate(`/media-browser/${segments.join("/")}${location.search}`, {
        replace: true,
        keepDialogs: true,
      });
      return true;
    }
    return false;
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
      isLocalMediaPlayer(this._entityId) &&
      this._navigateIds.length === 1 &&
      !!this._currentItem &&
      !this._currentItem.children?.some(
        (item) => item.media_content_id === COLLECTIONS_MEDIA_SOURCE
      )
    );
  }

  protected render(): TemplateResult {
    const isCollection = this._isAdmin && this._collectionEntryId;
    const canCreateCollection =
      this._isAdmin &&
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
              ? this._localize(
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
                  ${this._localize("ui.panel.media-browser.collection.create")}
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
                  ${this._localize("ui.panel.media-browser.collection.edit")}
                </ha-button>
              `
            : nothing
        }
        <ha-dropdown slot="actionItems" @wa-select=${this._handleMenuAction}>
          <ha-icon-button
            slot="trigger"
            .label=${this._localize("ui.common.menu")}
            .path=${mdiDotsVertical}
          ></ha-icon-button>
          <ha-dropdown-item
            value="auto"
            class=${
              this._preferredLayout === "auto" ? "selected_menu_item" : ""
            }
          >
            ${this._localize("ui.components.media-browser.auto")}
            <ha-svg-icon slot="icon" .path=${mdiAlphaABoxOutline}></ha-svg-icon>
          </ha-dropdown-item>
          <ha-dropdown-item
            value="grid"
            class=${
              this._preferredLayout === "grid" ? "selected_menu_item" : ""
            }
          >
            ${this._localize("ui.components.media-browser.grid")}
            <ha-svg-icon slot="icon" .path=${mdiGrid}></ha-svg-icon>
          </ha-dropdown-item>
          <ha-dropdown-item
            value="list"
            class=${
              this._preferredLayout === "list" ? "selected_menu_item" : ""
            }
          >
            ${this._localize("ui.components.media-browser.list")}
            <ha-svg-icon slot="icon" .path=${mdiListBoxOutline}></ha-svg-icon>
          </ha-dropdown-item>
          ${
            isCollection
              ? html`
                  <wa-divider></wa-divider>
                  <ha-dropdown-item value="delete-collection" variant="danger">
                    ${this._localize("ui.panel.media-browser.collection.delete")}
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
        .entityId=${this._entityId}
        .localPlayer=${localMediaPlayerForPreference(
          this._nativeAudioAvailable,
          this._preferNativePlayer
        )}
        .allowRemoteControl=${this._allowRemoteControl}
        .nativeAudioAvailable=${this._nativeAudioAvailable}
        .nativeAudioSessionId=${this._nativeAudioSessionId}
        .narrow=${this.narrow}
        @player-picked=${this._playerPicked}
      ></ha-bar-media-player>
      ${
        this._dragging || this._uploading > 0
          ? html`
              <div
                class="drop-target"
                @dragover=${this._handleDragOver}
                @dragleave=${this._handleDragLeave}
                @drop=${this._handleDrop}
              >
                <div class="drop-message" role="status">
                  ${
                    this._uploading > 0
                      ? html`
                          <ha-spinner size="small"></ha-spinner>
                          ${this._localize(
                            "ui.components.media-browser.file_management.uploading",
                            { count: this._uploading }
                          )}
                        `
                      : html`
                          <ha-svg-icon .path=${mdiUpload}></ha-svg-icon>
                          ${this._localize(
                            "ui.components.media-browser.file_management.drop_to_upload",
                            { folder: this._currentItem!.title }
                          )}
                        `
                  }
                </div>
              </div>
            `
          : nothing
      }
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
      this._connection.connection,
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
    if (!entryId || this._loadingCollection) {
      return;
    }
    this._loadingCollection = true;
    try {
      // A successful options flow can return before the entry reloads.
      this._collectionUpdates ??= this._subscribeCollectionReloads().catch(
        (err) => {
          this._collectionUpdates = undefined;
          throw err;
        }
      );
      const [{ config_entry }] = await Promise.all([
        getConfigEntry(this._api.callWS, entryId),
        this._collectionUpdates,
      ]);
      if (this.isConnected && this._collectionEntryId === entryId) {
        showOptionsFlowDialog(this, config_entry);
      }
    } catch {
      if (this.isConnected && this._collectionEntryId === entryId) {
        showAlertDialog(this, {
          text: this._localize("ui.panel.media-browser.collection.open_failed"),
        });
      }
    } finally {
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
        title: this._localize(
          "ui.panel.media-browser.collection.delete_confirm_title"
        ),
        text: this._localize(
          "ui.panel.media-browser.collection.delete_confirm_text",
          { name: item.title }
        ),
        confirmText: this._localize("ui.common.delete"),
        destructive: true,
      }))
    ) {
      return;
    }
    try {
      if (this._collectionEntryId === entryId) {
        await navigate(
          createMediaPanelUrl(this._entityId, this._navigateIds.slice(0, -1)),
          { replace: true }
        );
      }
      await deleteConfigEntry(this._api, entryId);
      // The browser can reuse the cached parent when navigating up.
      afterNextRender(() => {
        if (
          this.isConnected &&
          this._navigateIds[this._navigateIds.length - 1]?.media_content_id ===
            COLLECTIONS_MEDIA_SOURCE
        ) {
          this._refreshMedia();
        }
      });
    } catch {
      if (this.isConnected) {
        showAlertDialog(this, {
          text: this._localize(
            "ui.panel.media-browser.collection.delete_failed"
          ),
        });
      }
    }
  }

  public willUpdate(changedProps: PropertyValues<this>): void {
    super.willUpdate(changedProps);

    if (!this._nativeAudioPreferenceApplied && this._nativeAudioAvailable) {
      this._nativeAudioPreferenceApplied = true;
      this._preferNativePlayer = prefersNativeAudio(this._hassConfig.auth);
      this._allowRemoteControl = allowsHomeAssistantPlaybackControl(
        this._hassConfig.auth
      );
      this._subscribeToNativeAudioState();
      if (this._applyPreferredLocalPlayer()) {
        return;
      }
    }

    if (
      !this.hasUpdated &&
      !(
        this._entityId === BROWSER_PLAYER ||
        (this._entityId === NATIVE_PLAYER && this._nativeAudioAvailable)
      ) &&
      this._states &&
      !(this._entityId in this._states)
    ) {
      this._entityId = BROWSER_PLAYER;
    }

    if (!changedProps.has("route")) {
      return;
    }

    if (this._nativeAudioAvailable && this._applyPreferredLocalPlayer()) {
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
        !(
          routePlayer === BROWSER_PLAYER ||
          (routePlayer === NATIVE_PLAYER && this._nativeAudioAvailable)
        ) &&
        this._states &&
        this._states[routePlayer] === undefined
      ) {
        navigate(`/media-browser/${BROWSER_PLAYER}`, { replace: true });
        showAlertDialog(this, {
          text: this._localize(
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

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    if (
      (changedProps.has("_currentItem") || changedProps.has("_isAdmin")) &&
      this._isAdmin &&
      this._isBrowserRootWithoutCollections &&
      this._collectionCreationAvailable === undefined
    ) {
      this._collectionCreationAvailable = false;
      getConfigFlowHandlers(this._api.callApi, "helper").then(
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
  }

  private _mediaBrowsed(ev: { detail: HASSDomEvents["media-browsed"] }) {
    if (ev.detail.ids === this._navigateIds) {
      this._currentItem = ev.detail.current;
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
    const playerId = this._entityId;

    if (!isLocalMediaPlayer(playerId)) {
      this._player.showResolvingNewMediaPicked();
      await this._player.stopNativePlayback();
      if (playerId !== this._entityId) return;
      try {
        await mediaPlayerPlayMedia(
          this._api.callService,
          playerId,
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
      resolvedUrl = await resolveMediaSource(
        this._api.callWS,
        item.media_content_id
      );
    } catch (err: any) {
      showAlertDialog(this, {
        title: this._localize(
          "ui.components.media-browser.media_browsing_error"
        ),
        text: err.message,
      });
      this._player.hideResolvingNewMediaPicked();
      return;
    }

    if (playerId !== this._entityId) return;
    if (resolvedUrl.mime_type.startsWith("audio/")) {
      try {
        await this._player.playItem(item, resolvedUrl);
      } catch {
        showAlertDialog(this, {
          text: this._localize(
            playerId === NATIVE_PLAYER
              ? "ui.components.media-browser.native_audio_error"
              : "ui.components.media-browser.media_not_supported"
          ),
        });
        this._player.hideResolvingNewMediaPicked();
      }
      return;
    }

    if (playerId === NATIVE_PLAYER) {
      showAlertDialog(this, {
        text: this._localize("ui.components.media-browser.native_audio_only"),
      });
      this._player.hideResolvingNewMediaPicked();
      return;
    }

    await this._player.stopNativePlayback();
    if (playerId !== this._entityId) return;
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

  private _canDropFiles(ev: DragEvent): boolean {
    return (
      this._uploading === 0 &&
      !!ev.dataTransfer?.types.includes("Files") &&
      isLocalMediaSourceContentId(this._currentItem?.media_content_id || "")
    );
  }

  private _handleDragEnter = (ev: DragEvent) => {
    if (!this._canDropFiles(ev)) {
      return;
    }
    ev.preventDefault();
    this._dragging = true;
  };

  private _handleDragOver(ev: DragEvent) {
    ev.preventDefault();
    ev.stopPropagation();
    if (ev.dataTransfer) {
      ev.dataTransfer.dropEffect = this._uploading > 0 ? "none" : "copy";
    }
  }

  private _handleDragLeave() {
    this._dragging = false;
  }

  private async _handleDrop(ev: DragEvent) {
    ev.preventDefault();
    ev.stopPropagation();
    this._dragging = false;

    const target = this._currentItem?.media_content_id;
    if (this._uploading > 0 || !target || !ev.dataTransfer?.files.length) {
      return;
    }

    const files = Array.from(ev.dataTransfer.files).filter(
      isLocalMediaUploadSupported
    );
    if (!files.length) {
      showAlertDialog(this, {
        text: this._localize(
          "ui.components.media-browser.file_management.unsupported_file_type"
        ),
      });
      return;
    }

    try {
      await uploadLocalMediaFiles(
        this._api.fetchWithAuth,
        this._localize,
        target,
        files,
        (remaining) => {
          this._uploading = remaining;
        }
      );
    } catch (err: any) {
      showAlertDialog(this, {
        text: this._localize(
          "ui.components.media-browser.file_management.upload_failed",
          { reason: err.message || err }
        ),
      });
    }
    this._uploading = 0;
    // Skip the refresh when the user browsed elsewhere during the upload
    if (this._currentItem?.media_content_id === target) {
      this._refreshMedia();
    }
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
        .drop-target {
          position: fixed;
          top: 0;
          bottom: 0;
          inset-inline-end: 0;
          width: var(--ha-top-app-bar-width, 100%);
          z-index: 10;
          display: flex;
          align-items: center;
          justify-content: center;
          box-sizing: border-box;
          padding: var(--ha-space-4);
          border: 2px dashed var(--primary-color);
          background-color: rgba(var(--rgb-primary-color), 0.2);
        }

        .drop-message {
          display: flex;
          align-items: center;
          gap: var(--ha-space-2);
          max-width: 100%;
          padding: var(--ha-space-3) var(--ha-space-4);
          border-radius: var(--ha-border-radius-lg);
          background-color: var(--card-background-color);
          color: var(--primary-text-color);
          box-shadow: var(--ha-box-shadow-m);
          /* Keeps dragleave from firing while moving over the message */
          pointer-events: none;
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
