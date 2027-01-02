import {
  mdiPause,
  mdiPlay,
  mdiPlayPause,
  mdiPowerStandby,
  mdiPowerOff,
  mdiPowerOn,
  mdiSkipNext,
  mdiSkipPrevious,
  mdiStop,
  mdiVolumeHigh,
  mdiVolumeMinus,
  mdiVolumeOff,
  mdiVolumePlus,
} from "@mdi/js";
import type { HassConfig, HassEntityState } from "home-assistant-js-websocket";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../common/decorators/consume-context-entry";
import { stateActive } from "../../../common/entity/state_active";
import { supportsFeature } from "../../../common/entity/supports-feature";
import type { LocalizeFunc } from "../../../common/translations/localize";
import { debounce } from "../../../common/util/debounce";
import "../../../components/ha-icon-button";
import "../../../components/ha-slider";
import {
  apiContext,
  configContext,
  formattersContext,
} from "../../../data/context";
import { UNAVAILABLE } from "../../../data/entity/entity";
import type {
  ControlButton,
  MediaPlayerEntity,
} from "../../../data/media-player";
import {
  MediaPlayerEntityFeature,
  computeMediaDescription,
} from "../../../data/media-player";
import type { HomeAssistantApi, HomeAssistantFormatters } from "../../../types";
import "../components/hui-generic-entity-row";
import { createEntityNotFoundWarning } from "../components/hui-warning";
import type { EntityConfig, LovelaceRow } from "./types";

// With an assumed state, each of these gets its own button
const ASSUMED_STATE_BUTTONS = [
  MediaPlayerEntityFeature.TURN_ON,
  MediaPlayerEntityFeature.PREVIOUS_TRACK,
  MediaPlayerEntityFeature.PLAY,
  MediaPlayerEntityFeature.PAUSE,
  MediaPlayerEntityFeature.STOP,
  MediaPlayerEntityFeature.NEXT_TRACK,
  MediaPlayerEntityFeature.TURN_OFF,
];

@customElement("hui-media-player-entity-row")
class HuiMediaPlayerEntityRow extends LitElement implements LovelaceRow {
  @state() private _config?: EntityConfig;

  @state()
  @consumeEntityState({ entityIdPath: ["_config", "entity"] })
  private _stateObj?: MediaPlayerEntity | null;

  @state() @consumeLocalize() private _localize?: LocalizeFunc;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters?: HomeAssistantFormatters;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: ({ config }) => config,
  })
  private _hassConfig?: HassConfig;

  @consume({ context: apiContext, subscribe: true })
  private _api?: HomeAssistantApi;

  @state() private _narrow?: boolean = false;

  @state() private _veryNarrow?: boolean = false;

  // How many buttons fit beside the name
  @state() private _maxButtons = Infinity;

  private _resizeObserver?: ResizeObserver;

  public setConfig(config: EntityConfig): void {
    if (!config || !config.entity) {
      throw new Error("Entity must be specified");
    }

    this._config = config;
  }

  public connectedCallback(): void {
    super.connectedCallback();
    this._attachObserver();
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._resizeObserver?.unobserve(this);
  }

  public willUpdate(): void {
    if (!this.hasUpdated) {
      this._measureCard();
    }
  }

  protected firstUpdated(): void {
    this._attachObserver();
  }

  protected render() {
    if (
      !this._config ||
      !this._localize ||
      !this._hassConfig ||
      !this._formatters
    ) {
      return nothing;
    }

    const stateObj = this._stateObj;

    if (!stateObj) {
      return html`
        <hui-warning>
          ${createEntityNotFoundWarning(this._localize, this._hassConfig)}
        </hui-warning>
      `;
    }

    const entityState = stateObj.state;
    const controlButton = this._computeControlButton(stateObj);
    const assumedState = stateObj.attributes.assumed_state === true;
    const playbackBelow =
      assumedState &&
      !supportsFeature(stateObj, MediaPlayerEntityFeature.VOLUME_SET) &&
      !supportsFeature(stateObj, MediaPlayerEntityFeature.VOLUME_STEP) &&
      this._countButtons(stateObj) > this._maxButtons;

    const buttons = html`
      ${
        !this._narrow &&
        (entityState === "playing" || assumedState) &&
        supportsFeature(stateObj, MediaPlayerEntityFeature.PREVIOUS_TRACK)
          ? html`
              <ha-icon-button
                .path=${mdiSkipPrevious}
                .label=${this._localize(
                  "ui.card.media_player.media_previous_track"
                )}
                @click=${this._previousTrack}
              ></ha-icon-button>
            `
          : ""
      }
      ${
        !assumedState &&
        ((entityState === "playing" &&
          (supportsFeature(stateObj, MediaPlayerEntityFeature.PAUSE) ||
            supportsFeature(stateObj, MediaPlayerEntityFeature.STOP))) ||
          ((entityState === "paused" || entityState === "idle") &&
            supportsFeature(stateObj, MediaPlayerEntityFeature.PLAY)) ||
          (entityState === "on" &&
            (supportsFeature(stateObj, MediaPlayerEntityFeature.PLAY) ||
              supportsFeature(stateObj, MediaPlayerEntityFeature.PAUSE))))
          ? html`
              <ha-icon-button
                .path=${controlButton.icon}
                .label=${this._localize(
                  `ui.card.media_player.${controlButton.action}`
                )}
                @click=${this._playPauseStop}
              ></ha-icon-button>
            `
          : ""
      }
      ${
        assumedState && supportsFeature(stateObj, MediaPlayerEntityFeature.PLAY)
          ? html`
              <ha-icon-button
                .path=${mdiPlay}
                .label=${this._localize(`ui.card.media_player.media_play`)}
                @click=${this._play}
              ></ha-icon-button>
            `
          : ""
      }
      ${
        assumedState &&
        supportsFeature(stateObj, MediaPlayerEntityFeature.PAUSE)
          ? html`
              <ha-icon-button
                .path=${mdiPause}
                .label=${this._localize(`ui.card.media_player.media_pause`)}
                @click=${this._pause}
              ></ha-icon-button>
            `
          : ""
      }
      ${
        assumedState &&
        supportsFeature(stateObj, MediaPlayerEntityFeature.STOP) &&
        !supportsFeature(stateObj, MediaPlayerEntityFeature.VOLUME_SET)
          ? html`
              <ha-icon-button
                .path=${mdiStop}
                .label=${this._localize(`ui.card.media_player.media_stop`)}
                @click=${this._stop}
              ></ha-icon-button>
            `
          : ""
      }
      ${
        (entityState === "playing" ||
          (assumedState &&
            !supportsFeature(stateObj, MediaPlayerEntityFeature.VOLUME_SET))) &&
        supportsFeature(stateObj, MediaPlayerEntityFeature.NEXT_TRACK)
          ? html`
              <ha-icon-button
                .path=${mdiSkipNext}
                .label=${this._localize(
                  "ui.card.media_player.media_next_track"
                )}
                @click=${this._nextTrack}
              ></ha-icon-button>
            `
          : ""
      }
    `;

    const mediaDescription = computeMediaDescription(stateObj);

    return html`
      <hui-generic-entity-row
        .stateObj=${stateObj}
        .config=${this._config}
        .secondaryText=${
          mediaDescription || this._formatters.formatEntityState(stateObj)
        }
      >
        <div class="controls">
          ${
            supportsFeature(stateObj, MediaPlayerEntityFeature.TURN_ON) &&
            (!stateActive(stateObj) || assumedState) &&
            entityState !== UNAVAILABLE
              ? html`
                  <ha-icon-button
                    .path=${assumedState ? mdiPowerOn : mdiPowerStandby}
                    .label=${this._localize("ui.card.media_player.turn_on")}
                    @click=${this._turnOn}
                  ></ha-icon-button>
                `
              : ""
          }
          ${
            !playbackBelow &&
            !supportsFeature(stateObj, MediaPlayerEntityFeature.VOLUME_SET) &&
            !supportsFeature(stateObj, MediaPlayerEntityFeature.VOLUME_STEP) &&
            (stateActive(stateObj) ||
              assumedState ||
              !supportsFeature(stateObj, MediaPlayerEntityFeature.TURN_ON) ||
              entityState === UNAVAILABLE)
              ? buttons
              : ""
          }
          ${
            supportsFeature(stateObj, MediaPlayerEntityFeature.TURN_OFF) &&
            (stateActive(stateObj) || assumedState)
              ? html`
                  <ha-icon-button
                    .path=${assumedState ? mdiPowerOff : mdiPowerStandby}
                    .label=${this._localize("ui.card.media_player.turn_off")}
                    @click=${this._turnOff}
                  ></ha-icon-button>
                `
              : ""
          }
        </div>
      </hui-generic-entity-row>
      ${
        playbackBelow
          ? html`
              <div class="flex">
                <div class="controls">${buttons}</div>
              </div>
            `
          : ""
      }
      ${
        (supportsFeature(stateObj, MediaPlayerEntityFeature.VOLUME_STEP) ||
          supportsFeature(stateObj, MediaPlayerEntityFeature.VOLUME_SET)) &&
        stateActive(stateObj)
          ? html`
              <div class="flex">
                <div class="volume">
                  ${
                    supportsFeature(
                      stateObj,
                      MediaPlayerEntityFeature.VOLUME_MUTE
                    )
                      ? html`
                          <ha-icon-button
                            .path=${
                              stateObj.attributes.is_volume_muted
                                ? mdiVolumeOff
                                : mdiVolumeHigh
                            }
                            .label=${this._localize(
                              `ui.card.media_player.${
                                stateObj.attributes.is_volume_muted
                                  ? "media_volume_mute"
                                  : "media_volume_unmute"
                              }`
                            )}
                            @click=${this._toggleMute}
                          ></ha-icon-button>
                        `
                      : ""
                  }
                  ${
                    !this._veryNarrow &&
                    supportsFeature(
                      stateObj,
                      MediaPlayerEntityFeature.VOLUME_SET
                    )
                      ? html`
                          <ha-slider
                            labeled
                            .value=${Number(stateObj.attributes.volume_level) * 100}
                            @change=${this._selectedValueChanged}
                            id="input"
                          ></ha-slider>
                        `
                      : !this._veryNarrow &&
                          supportsFeature(
                            stateObj,
                            MediaPlayerEntityFeature.VOLUME_STEP
                          )
                        ? html`
                            <ha-icon-button
                              .path=${mdiVolumeMinus}
                              .label=${this._localize(
                                "ui.card.media_player.media_volume_down"
                              )}
                              @click=${this._volumeDown}
                            ></ha-icon-button>
                            <ha-icon-button
                              .path=${mdiVolumePlus}
                              .label=${this._localize(
                                "ui.card.media_player.media_volume_up"
                              )}
                              @click=${this._volumeUp}
                            ></ha-icon-button>
                          `
                        : ""
                  }
                </div>

                <div class="controls">${buttons}</div>
              </div>
            `
          : ""
      }
    `;
  }

  private async _attachObserver(): Promise<void> {
    if (!this._resizeObserver) {
      this._resizeObserver = new ResizeObserver(
        debounce(() => this._measureCard(), 250, false)
      );
    }
    this._resizeObserver.observe(this);
  }

  private _measureCard() {
    if (!this.isConnected) {
      return;
    }
    this._narrow = (this.clientWidth || 0) < 300;
    this._veryNarrow = (this.clientWidth || 0) < 225;
    if (this.clientWidth) {
      // Buttons take 52px, the icon and paddings 64px, and the name needs 60px
      this._maxButtons = Math.floor((this.clientWidth - 124) / 52);
    }
  }

  private _countButtons(stateObj: HassEntityState): number {
    return ASSUMED_STATE_BUTTONS.filter(
      (feature) =>
        supportsFeature(stateObj, feature) &&
        !(
          this._narrow && feature === MediaPlayerEntityFeature.PREVIOUS_TRACK
        ) &&
        !(
          stateObj.state === UNAVAILABLE &&
          feature === MediaPlayerEntityFeature.TURN_ON
        )
    ).length;
  }

  private _computeControlButton(stateObj: HassEntityState): ControlButton {
    return stateObj.state === "on"
      ? { icon: mdiPlayPause, action: "media_play_pause" }
      : stateObj.state !== "playing"
        ? { icon: mdiPlay, action: "media_play" }
        : supportsFeature(stateObj, MediaPlayerEntityFeature.PAUSE)
          ? { icon: mdiPause, action: "media_pause" }
          : { icon: mdiStop, action: "media_stop" };
  }

  private _turnOn(): void {
    this._api?.callService("media_player", "turn_on", {
      entity_id: this._config!.entity,
    });
  }

  private _turnOff(): void {
    this._api?.callService("media_player", "turn_off", {
      entity_id: this._config!.entity,
    });
  }

  private _playPauseStop(): void {
    const stateObj = this._stateObj;
    if (!stateObj) {
      return;
    }

    const service =
      stateObj.state !== "playing"
        ? "media_play"
        : supportsFeature(stateObj, MediaPlayerEntityFeature.PAUSE)
          ? "media_pause"
          : "media_stop";

    this._api?.callService("media_player", service, {
      entity_id: this._config!.entity,
    });
  }

  private _play(): void {
    this._api?.callService("media_player", "media_play", {
      entity_id: this._config!.entity,
    });
  }

  private _pause(): void {
    this._api?.callService("media_player", "media_pause", {
      entity_id: this._config!.entity,
    });
  }

  private _stop(): void {
    this._api?.callService("media_player", "media_stop", {
      entity_id: this._config!.entity,
    });
  }

  private _previousTrack(): void {
    this._api?.callService("media_player", "media_previous_track", {
      entity_id: this._config!.entity,
    });
  }

  private _nextTrack(): void {
    this._api?.callService("media_player", "media_next_track", {
      entity_id: this._config!.entity,
    });
  }

  private _toggleMute() {
    this._api?.callService("media_player", "volume_mute", {
      entity_id: this._config!.entity,
      is_volume_muted: !this._stateObj?.attributes.is_volume_muted,
    });
  }

  private _volumeDown() {
    this._api?.callService("media_player", "volume_down", {
      entity_id: this._config!.entity,
    });
  }

  private _volumeUp() {
    this._api?.callService("media_player", "volume_up", {
      entity_id: this._config!.entity,
    });
  }

  private _selectedValueChanged(ev): void {
    this._api?.callService("media_player", "volume_set", {
      entity_id: this._config!.entity,
      volume_level: ev.target.value / 100,
    });
  }

  static styles = css`
    :host {
      display: block;
    }
    /* When the volume and playback buttons don't fit next to each other, the
       playback buttons wrap to their own line at the end of the row instead
       of overflowing it (and getting clipped by the card). */
    .flex {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
    }
    .volume {
      display: flex;
      align-items: center;
      flex-grow: 2;
      flex-shrink: 2;
      /* Only what can't shrink (the buttons and the slider's minimum width)
         counts towards wrapping, the slider takes the remaining space. */
      flex-basis: 0;
    }
    .controls {
      white-space: nowrap;
      direction: ltr;
    }
    ha-slider {
      flex-grow: 2;
      flex-shrink: 2;
      width: 100%;
      /* Narrower than ha-slider's default 100px, so on phones the slider
         gives up some width before the playback buttons have to wrap. */
      min-width: 80px;
      /* Horizontal margin leaves room for the thumb at 0% and 100% so it
         isn't clipped by the card's overflow-x: hidden. */
      margin: 1px var(--ha-space-2);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-media-player-entity-row": HuiMediaPlayerEntityRow;
  }
}
