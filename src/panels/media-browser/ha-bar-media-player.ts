import {
  mdiChevronDown,
  mdiPause,
  mdiPlay,
  mdiPlayPause,
  mdiStop,
  mdiSpeaker,
  mdiVolumeHigh,
} from "@mdi/js";
import type { PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { until } from "lit/directives/until";
import { MediaProgressController } from "../../common/controllers/media-progress-controller";
import { consume } from "../../common/decorators/consume";
import { consumeEntityState } from "../../common/decorators/consume-context-entry";
import type {
  HASSDomCurrentTargetEvent,
  HASSDomEvent,
  HASSDomTargetEvent,
} from "../../common/dom/fire_event";
import { fireEvent } from "../../common/dom/fire_event";
import { computeDomain } from "../../common/entity/compute_domain";
import { computeEntityPickerDisplay } from "../../common/entity/compute_entity_name_display";
import { supportsFeature } from "../../common/entity/supports-feature";
import { debounce } from "../../common/util/debounce";
import { VolumeSliderController } from "../../common/util/volume-slider";
import "../../components/ha-button";
import "../../components/ha-domain-icon";
import "../../components/ha-dropdown";
import "../../components/ha-icon-button";
import "../../components/ha-slider";
import type { HaSlider } from "../../components/ha-slider";
import "../../components/ha-spinner";
import "../../components/ha-state-icon";
import "../../components/ha-svg-icon";
import "../../components/media-player/ha-media-player-picker";
import {
  apiContext,
  connectionContext,
  internationalizationContext,
  registriesContext,
} from "../../data/context";
import type {
  ControlButton,
  MediaPlayerEntity,
  MediaPlayerItem,
} from "../../data/media-player";
import {
  BROWSER_PLAYER,
  NATIVE_PLAYER,
  isLocalMediaPlayer,
  MediaPlayerEntityFeature,
  cleanupMediaTitle,
  computeMediaControls,
  computeMediaDescription,
  formatMediaTime,
  handleMediaControlClick,
  removeSecondaryStopControl,
  setMediaPlayerVolume,
} from "../../data/media-player";
import type { ResolvedMediaSource } from "../../data/media_source";
import { showAlertDialog } from "../../dialogs/generic/show-dialog-box";
import type {
  HomeAssistantApi,
  HomeAssistantConnection,
  HomeAssistantInternationalization,
  HomeAssistantRegistries,
} from "../../types";
import "../lovelace/components/hui-marquee";
import { BrowserMediaPlayer } from "./browser-media-player";
import {
  NativeMediaPlayer,
  nativeAudioStateToEntity,
} from "./native-media-player";

declare global {
  interface HASSDomEvents {
    "player-picked": { entityId: string };
  }
}

@customElement("ha-bar-media-player")
export class BarMediaPlayer extends LitElement {
  @property({ attribute: false }) public entityId!: string;

  @property({ attribute: false })
  public localPlayer: typeof BROWSER_PLAYER | typeof NATIVE_PLAYER =
    BROWSER_PLAYER;

  @property({ type: Boolean, attribute: false })
  public allowRemoteControl = false;

  @property({ attribute: false }) public nativeAudioSessionId?: string;

  @property({ type: Boolean, attribute: false })
  public nativeAudioAvailable = false;

  @property({ type: Boolean, reflect: true }) public narrow = false;

  @query(".progress-slider") private _progressBar?: HaSlider;

  @query(".volume-slider") private _volumeSlider?: HaSlider;

  @state() private _marqueeActive = false;

  @state() private _newMediaExpected = false;

  @state() private _browserPlayer?: BrowserMediaPlayer | NativeMediaPlayer;

  @state()
  @consumeEntityState({ entityIdPath: ["entityId"] })
  private _entityStateObj?: MediaPlayerEntity | null;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: HomeAssistantRegistries;

  @state()
  @consume({
    context: connectionContext,
    subscribe: true,
    transform: ({ hassUrl }) => hassUrl,
  })
  private _hassUrl!: HomeAssistantConnection["hassUrl"];

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  private _volumeValue = 0;

  private _progressController = new MediaProgressController(this, {
    getStateObj: () => this._stateObj,
    getSlider: () => this._progressBar,
  });

  private _browserPlayerVolume = 0.8;

  private _volumeStep = 2;

  private _debouncedVolumeSet = debounce((value: number) => {
    this._setVolume(value);
  }, 100);

  private _volumeController = new VolumeSliderController({
    getSlider: () => this._volumeSlider,
    step: this._volumeStep,
    onSetVolume: (value) => {
      // The final value is set right away, so drop the pending update from
      // the input events before it, or the same value is sent twice
      this._debouncedVolumeSet.cancel();
      this._setVolume(value);
    },
    onSetVolumeDebounced: (value) => this._debouncedVolumeSet(value),
    onValueUpdated: (value) => {
      this._volumeValue = value;
    },
  });

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._tearDownBrowserPlayer();
  }

  public connectedCallback(): void {
    super.connectedCallback();
    this.requestUpdate();
  }

  public showResolvingNewMediaPicked() {
    if (this.entityId !== NATIVE_PLAYER) {
      this._tearDownBrowserPlayer();
    }
    this._newMediaExpected = true;
    // Sometimes the state does not update when playing media, like with TTS, so we wait max 2 secs and then stop waiting
    this._debouncedResetMediaExpected();
  }

  private _debouncedResetMediaExpected = debounce(() => {
    this._newMediaExpected = false;
  }, 2000);

  public hideResolvingNewMediaPicked() {
    this._newMediaExpected = false;
  }

  public async stopNativePlayback() {
    const bridge = window.companionAudio;
    if (!this.nativeAudioAvailable || !bridge) return;

    let timeout: number | undefined;
    try {
      await Promise.race([
        (async () => {
          const snapshot = await bridge.request("state", {});
          if (snapshot.session_id) {
            await bridge.request("stop", {
              session_id: snapshot.session_id,
            });
          }
        })(),
        new Promise<never>((_, reject) => {
          timeout = window.setTimeout(
            () => reject(new Error("Native audio stop timed out")),
            2000
          );
        }),
      ]);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn("Unable to stop native audio before other playback", error);
    } finally {
      if (timeout !== undefined) {
        window.clearTimeout(timeout);
      }
    }
  }

  public async playItem(item: MediaPlayerItem, resolved: ResolvedMediaSource) {
    if (this.entityId === NATIVE_PLAYER) {
      this._ensureNativePlayer();
      if (!(this._browserPlayer instanceof NativeMediaPlayer)) {
        throw new Error("Native audio is unavailable");
      }
      await this._browserPlayer.playItem(item, resolved);
      this._newMediaExpected = false;
      return;
    }
    if (this.entityId !== BROWSER_PLAYER) {
      throw Error("Only browser supported");
    }
    await this.stopNativePlayback();
    if (this.entityId !== BROWSER_PLAYER) {
      throw new Error("Playback target changed");
    }
    this._tearDownBrowserPlayer();
    this._browserPlayer = new BrowserMediaPlayer(
      item,
      resolved,
      this._browserPlayerVolume,
      () => this.requestUpdate("_browserPlayer"),
      () => {
        this._tearDownBrowserPlayer();
        showAlertDialog(this, {
          text: this._i18n.localize(
            "ui.components.media-browser.media_not_supported"
          ),
        });
      }
    );
    this._newMediaExpected = false;
  }

  private _showNativeError = () => {
    showAlertDialog(this, {
      text: this._i18n.localize(
        "ui.components.media-browser.native_audio_error"
      ),
    });
  };

  private _ensureNativePlayer() {
    if (
      this._browserPlayer instanceof NativeMediaPlayer ||
      !window.companionAudio
    ) {
      return;
    }
    this._tearDownBrowserPlayer();
    this._browserPlayer = new NativeMediaPlayer(
      window.companionAudio,
      () => this.requestUpdate("_browserPlayer"),
      this._showNativeError,
      this.allowRemoteControl,
      this._showRemoteControlError
    );
  }

  private _showRemoteControlError = () => {
    showAlertDialog(this, {
      text: this._i18n.localize(
        "ui.components.media-browser.native_audio_remote_control_error"
      ),
    });
  };

  protected render() {
    if (this._newMediaExpected) {
      return html`
        <div class="controls-progress buffering">
          ${until(
            // Only show spinner after 500ms
            new Promise((resolve) => {
              setTimeout(resolve, 500);
            }).then(() => html`<ha-spinner></ha-spinner>`)
          )}
        </div>
      `;
    }

    const isBrowser = isLocalMediaPlayer(this.entityId);
    const stateObj = this._stateObj;

    if (!stateObj) {
      return this._renderChoosePlayer(stateObj, this._volumeValue);
    }

    const controls: ControlButton[] | undefined = !this.narrow
      ? removeSecondaryStopControl(
          stateObj,
          computeMediaControls(stateObj, true)
        )
      : (stateObj.state === "playing" &&
            (supportsFeature(stateObj, MediaPlayerEntityFeature.PAUSE) ||
              supportsFeature(stateObj, MediaPlayerEntityFeature.STOP))) ||
          ((stateObj.state === "paused" || stateObj.state === "idle") &&
            supportsFeature(stateObj, MediaPlayerEntityFeature.PLAY)) ||
          (stateObj.state === "on" &&
            (supportsFeature(stateObj, MediaPlayerEntityFeature.PLAY) ||
              supportsFeature(stateObj, MediaPlayerEntityFeature.PAUSE)))
        ? [
            {
              icon:
                stateObj.state === "on"
                  ? mdiPlayPause
                  : stateObj.state !== "playing"
                    ? mdiPlay
                    : supportsFeature(stateObj, MediaPlayerEntityFeature.PAUSE)
                      ? mdiPause
                      : mdiStop,
              action:
                stateObj.state !== "playing"
                  ? "media_play"
                  : supportsFeature(stateObj, MediaPlayerEntityFeature.PAUSE)
                    ? "media_pause"
                    : "media_stop",
            },
          ]
        : undefined;
    const mediaDescription = computeMediaDescription(stateObj);
    const mediaDuration = formatMediaTime(stateObj.attributes.media_duration);
    const mediaTitleClean = cleanupMediaTitle(
      stateObj.attributes.media_title || stateObj.attributes.media_content_id
    );
    const mediaArt =
      stateObj.attributes.entity_picture_local ||
      stateObj.attributes.entity_picture;
    return html`
      <div
        class=${classMap({
          info: true,
          pointer: !isBrowser,
          app: this._browserPlayer?.item?.media_class === "app",
        })}
        @click=${this._openMoreInfo}
      >
        ${mediaArt ? html`<img alt="" src=${this._hassUrl(mediaArt)} />` : ""}
        <div class="media-info">
          <hui-marquee
            .text=${
              mediaTitleClean ||
              mediaDescription ||
              (stateObj.state !== "playing" && stateObj.state !== "on"
                ? this._i18n.localize(`ui.card.media_player.nothing_playing`)
                : "")
            }
            .active=${this._marqueeActive}
            @mouseover=${this._marqueeMouseOver}
            @mouseleave=${this._marqueeMouseLeave}
          ></hui-marquee>
          <span class="secondary">
            ${mediaTitleClean ? mediaDescription : ""}
          </span>
        </div>
      </div>
      <div
        class="controls-progress ${
          stateObj.state === "buffering" ? "buffering" : ""
        }"
      >
        ${
          stateObj.state === "buffering"
            ? html`<ha-spinner></ha-spinner> `
            : html`
                <div class="controls">
                  ${
                    controls === undefined
                      ? ""
                      : controls.map(
                          (control) => html`
                            <ha-icon-button
                              .label=${this._i18n.localize(
                                `ui.card.media_player.${control.action}`
                              )}
                              .path=${control.icon}
                              action=${control.action}
                              @click=${this._handleControlClick}
                            >
                            </ha-icon-button>
                          `
                        )
                  }
                </div>
                ${
                  stateObj.attributes.media_duration === Infinity
                    ? nothing
                    : this.narrow
                      ? html`<ha-slider
                          class="progress-slider"
                          min="0"
                          max=${stateObj.attributes.media_duration || 0}
                          step="1"
                          .withTooltip=${false}
                          size="s"
                          .accessibleLabel=${this._i18n.localize(
                            "ui.card.media_player.track_position"
                          )}
                          ?disabled=${!supportsFeature(
                            stateObj,
                            MediaPlayerEntityFeature.SEEK
                          )}
                          @change=${this._handleMediaSeekChanged}
                        ></ha-slider>`
                      : html`
                          <div class="progress">
                            <div id="CurrentProgress">
                              ${formatMediaTime(
                                this._progressController.progress
                              )}
                            </div>
                            <ha-slider
                              class="progress-slider"
                              min="0"
                              max=${stateObj.attributes.media_duration || 0}
                              step="1"
                              .withTooltip=${false}
                              size="s"
                              .accessibleLabel=${this._i18n.localize(
                                "ui.card.media_player.track_position"
                              )}
                              ?disabled=${!supportsFeature(
                                stateObj,
                                MediaPlayerEntityFeature.SEEK
                              )}
                              @change=${this._handleMediaSeekChanged}
                            ></ha-slider>
                            <div>${mediaDuration}</div>
                          </div>
                        `
                }
              `
        }
      </div>
      ${this._renderChoosePlayer(stateObj, this._volumeValue)}
    `;
  }

  private _renderChoosePlayer(
    stateObj: MediaPlayerEntity | undefined,
    volumeValue: number
  ) {
    const isBrowser = isLocalMediaPlayer(this.entityId);
    return html`
    <div class="choose-player ${isBrowser ? "browser" : ""}">
      ${
        !this.narrow &&
        stateObj &&
        supportsFeature(stateObj, MediaPlayerEntityFeature.VOLUME_SET)
          ? html`
              <ha-dropdown class="volume-menu" placement="top" .distance=${8}>
                <ha-icon-button
                  slot="trigger"
                  .path=${mdiVolumeHigh}
                  .label=${this._i18n.localize("ui.card.media_player.volume")}
                ></ha-icon-button>
                <div
                  class="volume-slider-container"
                  @touchstart=${this._volumeController.handleTouchStart}
                  @touchmove=${this._volumeController.handleTouchMove}
                  @touchend=${this._volumeController.handleTouchEnd}
                  @touchcancel=${this._volumeController.handleTouchCancel}
                  @wheel=${this._volumeController.handleWheel}
                >
                  <ha-slider
                    class="volume-slider"
                    labeled
                    min="0"
                    max="100"
                    .step=${this._volumeStep}
                    .value=${volumeValue}
                    @input=${this._volumeController.handleInput}
                    @change=${this._volumeController.handleChange}
                  >
                  </ha-slider>
                </div>
              </ha-dropdown>
            `
          : ""
      }

          <ha-media-player-picker
            class="player-menu"
            .localPlayer=${this.localPlayer}
            .nativeAudioSessionId=${this.nativeAudioSessionId}
            .value=${
              isLocalMediaPlayer(this.entityId)
                ? this.localPlayer
                : this.entityId
            }
            @value-changed=${this._handlePlayerSelect}
          >
            <ha-button slot="field">
              <span slot="start">${this._renderIcon(isBrowser, stateObj)}</span>
              ${
                isBrowser
                  ? this._i18n.localize(
                      "ui.components.media-browser.this_device"
                    )
                  : stateObj
                    ? (() => {
                        const { primary, secondary } =
                          computeEntityPickerDisplay(
                            {
                              ...this._registries,
                              language: this._i18n.language,
                              translationMetadata:
                                this._i18n.translationMetadata,
                            },
                            stateObj
                          );
                        return html`<div class="player-label">
                          <div>${primary}</div>
                          ${
                            secondary
                              ? html`<div class="player-secondary">
                                  ${secondary}
                                </div>`
                              : nothing
                          }
                        </div>`;
                      })()
                    : this.entityId
              }
              <ha-svg-icon slot="end" .path=${mdiChevronDown}></ha-svg-icon>
            </ha-button>
          </ha-media-player-picker>
        </div>
      </div>

    `;
  }

  private _renderIcon(isBrowser: boolean, stateObj?: MediaPlayerEntity) {
    if (isBrowser) {
      return html`<ha-svg-icon .path=${mdiSpeaker}></ha-svg-icon>`;
    }
    if (stateObj) {
      return html` <ha-state-icon .stateObj=${stateObj}></ha-state-icon> `;
    }
    return html`
      <ha-domain-icon .domain=${computeDomain(this.entityId)}></ha-domain-icon>
    `;
  }

  public willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    if (changedProps.has("entityId")) {
      this._tearDownBrowserPlayer();
      this._newMediaExpected = false;
    }
    if (this.entityId === NATIVE_PLAYER && this.isConnected) {
      this._ensureNativePlayer();
    }
    if (
      changedProps.has("allowRemoteControl") &&
      this._browserPlayer instanceof NativeMediaPlayer
    ) {
      this._browserPlayer.setRemoteControlAllowed(this.allowRemoteControl);
    }
    if (
      !changedProps.has("_entityStateObj") ||
      isLocalMediaPlayer(this.entityId)
    ) {
      return;
    }
    // Reset new media expected if media player state changes
    this._newMediaExpected = false;
    this._updateVolumeValueFromState(this._stateObj);
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);

    if (isLocalMediaPlayer(this.entityId)) {
      if (!changedProps.has("_browserPlayer")) {
        return;
      }
      this._updateVolumeValueFromState(this._stateObj);
    } else if (changedProps.has("_entityStateObj")) {
      // A new entityId only resolves its state after willUpdate
      this._updateVolumeValueFromState(this._stateObj);
    }

    this._syncVolumeSlider();
  }

  private get _stateObj(): MediaPlayerEntity | undefined {
    if (isLocalMediaPlayer(this.entityId)) {
      return this._browserPlayer
        ? this._browserPlayer.toStateObj()
        : this.entityId === NATIVE_PLAYER
          ? nativeAudioStateToEntity()
          : BrowserMediaPlayer.idleStateObj();
    }
    return this._entityStateObj ?? undefined;
  }

  private _tearDownBrowserPlayer() {
    if (this._browserPlayer) {
      this._browserPlayer.remove();
      this._browserPlayer = undefined;
    }
  }

  private _openMoreInfo() {
    if (isLocalMediaPlayer(this.entityId)) {
      return;
    }
    fireEvent(this, "hass-more-info", { entityId: this.entityId });
  }

  private _updateVolumeValueFromState(stateObj?: MediaPlayerEntity): void {
    if (!stateObj) {
      return;
    }
    const volumeLevel = stateObj.attributes.volume_level;
    if (typeof volumeLevel !== "number" || !Number.isFinite(volumeLevel)) {
      return;
    }
    this._volumeValue = Math.round(volumeLevel * 100);
  }

  private _syncVolumeSlider(): void {
    if (!this._volumeSlider || this._volumeController.isInteracting) {
      return;
    }
    this._volumeSlider.value = this._volumeValue;
  }

  private _handleControlClick(
    e: MouseEvent & HASSDomCurrentTargetEvent<HTMLElement>
  ): void {
    const action = e.currentTarget.getAttribute("action")!;
    if (this._browserPlayer instanceof NativeMediaPlayer) {
      this._browserPlayer.control(action);
      return;
    }
    if (!this._browserPlayer) {
      handleMediaControlClick(
        this._api.callService,
        this._stateObj!,
        e.currentTarget.getAttribute("action")!
      );
      return;
    }
    if (action === "media_pause") {
      this._browserPlayer.pause();
    } else if (action === "media_play") {
      this._browserPlayer.play();
    }
  }

  private _handleMediaSeekChanged(e: HASSDomTargetEvent<HaSlider>): void {
    if (!this._stateObj) {
      return;
    }

    const newValue = e.target.value;
    this._progressController.seek(newValue);

    if (isLocalMediaPlayer(this.entityId)) {
      this._browserPlayer?.seek(newValue);
      return;
    }

    this._api.callService("media_player", "media_seek", {
      entity_id: this._stateObj.entity_id,
      seek_position: newValue,
    });
  }

  private _marqueeMouseOver(): void {
    if (!this._marqueeActive) {
      this._marqueeActive = true;
    }
  }

  private _marqueeMouseLeave(): void {
    if (this._marqueeActive) {
      this._marqueeActive = false;
    }
  }

  private _handlePlayerSelect(ev: HASSDomEvent<{ value: string }>): void {
    ev.stopPropagation();
    const { value: entityId } = ev.detail;
    if (!entityId) {
      return;
    }
    fireEvent(this, "player-picked", { entityId });
  }

  private _setVolume(value: number) {
    const volume = value / 100;
    if (this._browserPlayer) {
      this._browserPlayerVolume = volume;
      this._browserPlayer.setVolume(volume);
      return;
    }
    setMediaPlayerVolume(this._api.callService, this.entityId, volume);
  }

  static styles = css`
    :host {
      display: flex;
      height: 100px;
      box-sizing: border-box;
      background: var(
        --ha-card-background,
        var(--card-background-color, white)
      );
      border-top: 1px solid var(--divider-color);
      margin-right: var(--safe-area-inset-right);
      transition:
        width var(--ha-animation-duration-normal) ease,
        margin-left var(--ha-animation-duration-normal) ease,
        margin-right var(--ha-animation-duration-normal) ease;
    }
    :host([narrow]) {
      margin-left: var(--safe-area-inset-left);
    }
    @media (prefers-reduced-motion: reduce) {
      :host {
        transition: 1ms;
      }
    }

    ha-slider {
      width: 100%;
      min-width: 100%;
      --ha-slider-thumb-color: var(--primary-color);
      --ha-slider-indicator-color: var(--primary-color);
    }

    .info {
      flex: 1;
      display: flex;
      align-items: center;
      width: 100%;
      margin-right: 16px;
      margin-inline-end: 16px;
      margin-inline-start: initial;

      text-overflow: ellipsis;
      white-space: nowrap;
      overflow: hidden;
    }

    .pointer {
      cursor: pointer;
    }

    .secondary,
    .progress {
      color: var(--secondary-text-color);
    }

    .player-label {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: var(--ha-space-1);
      max-width: 120px;
    }

    .player-label > div {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .player-secondary {
      font-size: var(--ha-font-size-s);
      color: color-mix(in srgb, currentColor 70%, transparent);
    }

    .choose-player {
      flex: 1;
      display: flex;
      justify-content: flex-end;
      align-items: center;
      padding: 16px;
      gap: var(--ha-space-2);
    }

    .controls {
      height: 48px;
      padding-bottom: 4px;
    }

    .controls-progress {
      flex: 2;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-direction: column;
      direction: ltr;
    }

    .progress {
      display: flex;
      width: 100%;
      align-items: center;
    }

    .progress > div:first-child {
      margin-right: var(--ha-space-2);
    }

    .progress > div:last-child {
      margin-left: var(--ha-space-2);
    }

    .progress ha-slider {
      margin: 0 4px;
    }

    ha-dropdown.volume-menu::part(menu) {
      width: 220px;
      max-width: 220px;
      overflow: visible;
      padding: 15px 15px;
    }

    .volume-slider-container {
      width: 100%;
    }

    @media (pointer: coarse) {
      .volume-slider {
        pointer-events: none;
      }
    }

    .media-info {
      text-overflow: ellipsis;
      white-space: nowrap;
      overflow: hidden;
      padding-left: 16px;
      padding-inline-start: 16px;
      padding-inline-end: initial;
      width: 100%;
    }

    hui-marquee {
      font-size: 1.2em;
      margin: 0px 0 4px;
    }

    img {
      height: 100%;
    }

    .app img {
      height: 68px;
      margin: 16px 0 16px 16px;
    }

    :host([narrow]) {
      height: 57px;
    }

    :host([narrow]) .controls-progress {
      flex: unset;
      min-width: 48px;
    }

    :host([narrow]) .controls-progress.buffering {
      flex: 1;
    }

    :host([narrow]) .media-info {
      padding-left: 8px;
      padding-inline-start: 8px;
      padding-inline-end: initial;
    }

    :host([narrow]) .controls {
      display: flex;
      padding-bottom: 0;
      --mdc-icon-size: 30px;
    }

    :host([narrow]) .choose-player {
      padding-left: 0;
      padding-right: 8px;
      padding-inline-start: 0;
      padding-inline-end: 8px;
      min-width: 48px;
      flex: unset;
      justify-content: center;
    }

    :host([narrow]) .choose-player.browser {
      justify-content: flex-end;
    }

    :host([narrow]) ha-slider {
      position: absolute;
      top: -6px;
      left: 0;
      right: 0;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-bar-media-player": BarMediaPlayer;
  }
}
