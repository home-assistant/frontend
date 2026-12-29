import type { ContextType } from "@lit/context";
import {
  mdiBrightness6,
  mdiCreation,
  mdiFileWordBox,
  mdiLightbulbOff,
  mdiLightbulbOn,
  mdiPower,
} from "@mdi/js";
import type { CSSResultGroup, PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { hs2basicColorName } from "../../../common/color/basic-color-name";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { fireEvent, type HASSDomEvent } from "../../../common/dom/fire_event";
import { supportsFeature } from "../../../common/entity/supports-feature";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-attribute-icon";
import "../../../components/ha-control-select-menu";
import "../../../components/ha-icon-button-group";
import "../../../components/ha-icon-button-toggle";
import { UNAVAILABLE } from "../../../data/entity/entity";
import {
  shouldShowFavoriteOptions,
  type ExtEntityRegistryEntry,
} from "../../../data/entity/entity_registry";
import { forwardHaptic } from "../../../data/haptics";
import type {
  LightControl,
  LightControlValue,
  LightEntity,
  LightRequestStatus,
} from "../../../data/light";
import {
  lightControlValue,
  LightColorMode,
  LightEntityFeature,
  lightSupportsBrightness,
  lightSupportsColor,
  lightSupportsColorMode,
  lightSupportsFavoriteColors,
  lightValueReached,
} from "../../../data/light";
import "../../../state-control/ha-state-control-toggle";
import "../../../state-control/light/ha-state-control-light-brightness";
import { apiContext, formattersContext } from "../../../data/context";
import "../components/ha-more-info-control-select-container";
import "../components/ha-more-info-state-header";
import "../components/lights/ha-more-info-light-favorite-colors";
import "../components/lights/light-color-rgb-picker";
import "../components/lights/light-color-temp-picker";
import { moreInfoControlStyle } from "../components/more-info-control-style";
import type { HaDropdownSelectEvent } from "../../../components/ha-dropdown";

@customElement("more-info-light")
class MoreInfoLight extends LitElement {
  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: ContextType<typeof formattersContext>;

  @state()
  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @property({ attribute: false }) public stateObj?: LightEntity;

  @property({ attribute: false }) public entry?: ExtEntityRegistryEntry | null;

  @property({ attribute: false }) public editMode?: boolean;

  @state() private _effect?: string;

  @state() private _mainControl: LightControl = "brightness";

  @state() private _drag?: LightControlValue;

  @state() private _request?: LightControlValue;

  @state() private _requestStatus?: LightRequestStatus;

  private _renderEffectIcon = (value: string) =>
    html`<ha-attribute-icon
      .stateObj=${this.stateObj}
      attribute="effect"
      .attributeValue=${value}
    ></ha-attribute-icon>`;

  protected willUpdate(changedProps: PropertyValues<this>): void {
    super.willUpdate(changedProps);
    if (
      changedProps.has("stateObj") &&
      changedProps.get("stateObj")?.entity_id !== this.stateObj?.entity_id
    ) {
      this._drag = undefined;
      this._request = undefined;
      this._requestStatus = undefined;
    }
  }

  protected updated(changedProps: PropertyValues<this>): void {
    if (changedProps.has("stateObj")) {
      this._effect = this.stateObj?.attributes.effect;
    }
  }

  private _setMainControl(ev: any) {
    ev.stopPropagation();
    this._changeMainControl(ev.currentTarget.control);
  }

  private _resetMainControl(ev: any) {
    ev.stopPropagation();
    this._changeMainControl("brightness");
  }

  public connectedCallback(): void {
    super.connectedCallback();
    // A container that outlives this control (e.g. more-info-content when the
    // dialog moves between entities) resyncs with the default control.
    fireEvent(this, "light-main-control-changed", {
      control: this._mainControl,
    });
  }

  private _changeMainControl(control: LightControl) {
    if (control === this._mainControl) {
      return;
    }
    this._mainControl = control;
    this._drag = undefined;
    this._request = undefined;
    this._requestStatus = undefined;
    fireEvent(this, "light-main-control-changed", { control });
  }

  private _handleControlChanged(
    ev: HASSDomEvent<HASSDomEvents["light-control-changed"]>
  ) {
    ev.stopPropagation();
    this._drag = ev.detail.drag;
    this._request = ev.detail.request;
    this._requestStatus = ev.detail.status;
  }

  private _formatValue(value: LightControlValue): string {
    if ("hs_color" in value) {
      const [hue, saturation] = value.hs_color;
      return this._localize(
        `ui.dialogs.more_info_control.light.color_names.${hs2basicColorName([hue, saturation / 100])}`
      );
    }
    const [attribute, attributeValue] = Object.entries(value)[0];
    return this._formatters.formatEntityAttributeValue(
      this.stateObj!,
      attribute,
      attributeValue
    );
  }

  // The state when the light is not using the selected control, like the color
  // temperature of a light that is showing a color
  private _currentText(value: LightControlValue | undefined): string {
    return value
      ? this._formatValue(value)
      : this._formatters.formatEntityState(this.stateObj!);
  }

  // The big value stays on the picked value until the light reports it, so it
  // doesn't jump back while the light responds. Only a light that is late shows
  // its current value, with the requested one below.
  private _header(stateObj: LightEntity): {
    text: string;
    hint?: string;
    accent?: boolean;
  } {
    const current = lightControlValue(stateObj, this._mainControl);
    const currentText = this._currentText(current);
    const reached =
      current && this._request && lightValueReached(current, this._request);
    const picked = this._drag ?? (reached ? undefined : this._request);
    if (!picked) {
      return { text: currentText };
    }
    const pickedText = this._formatValue(picked);
    if (this._drag || this._requestStatus === "sent") {
      return {
        text: pickedText,
        // "On" says nothing about the value that is being picked
        hint:
          current || stateObj.state !== "on"
            ? this._localize("ui.dialogs.more_info_control.light.currently", {
                value: currentText,
              })
            : undefined,
        accent: true,
      };
    }
    if (this._requestStatus === "settling" || pickedText === currentText) {
      return { text: pickedText };
    }
    return {
      text: currentText,
      hint: this._localize("ui.dialogs.more_info_control.light.requested", {
        value: pickedText,
      }),
    };
  }

  protected render() {
    if (!this.stateObj) {
      return nothing;
    }

    const supportsColorTemp = lightSupportsColorMode(
      this.stateObj,
      LightColorMode.COLOR_TEMP
    );

    const supportsColor = lightSupportsColor(this.stateObj);

    const supportsBrightness = lightSupportsBrightness(this.stateObj);

    const supportsWhite = lightSupportsColorMode(
      this.stateObj,
      LightColorMode.WHITE
    );

    const supportsEffects = supportsFeature(
      this.stateObj,
      LightEntityFeature.EFFECT
    );

    const showFavoriteColors = Boolean(
      this.entry &&
      (this.editMode ||
        (lightSupportsFavoriteColors(this.stateObj) &&
          shouldShowFavoriteOptions(
            this.entry.options?.light?.favorite_colors
          )))
    );

    const header = this._header(this.stateObj);

    return html`
      <ha-more-info-state-header
        .stateObj=${this.stateObj}
        .stateOverride=${header.text}
        .changedTextOverride=${header.hint}
        .stateAccent=${header.accent ?? false}
      ></ha-more-info-state-header>
      <div
        class="controls"
        @light-control-changed=${this._handleControlChanged}
      >
        ${
          !supportsBrightness
            ? html`
                <ha-state-control-toggle
                  .stateObj=${this.stateObj}
                  .iconPathOn=${mdiLightbulbOn}
                  .iconPathOff=${mdiLightbulbOff}
                ></ha-state-control-toggle>
              `
            : nothing
        }
        ${
          supportsColorTemp || supportsColor || supportsBrightness
            ? html`
                ${
                  supportsBrightness && this._mainControl === "brightness"
                    ? html`
                        <ha-state-control-light-brightness
                          .stateObj=${this.stateObj}
                        >
                        </ha-state-control-light-brightness>
                      `
                    : nothing
                }
                ${
                  supportsColor && this._mainControl === "color"
                    ? html`
                        <light-color-rgb-picker .stateObj=${this.stateObj}>
                        </light-color-rgb-picker>
                      `
                    : nothing
                }
                ${
                  supportsColorTemp && this._mainControl === "color_temp"
                    ? html`
                        <light-color-temp-picker .stateObj=${this.stateObj}>
                        </light-color-temp-picker>
                      `
                    : nothing
                }
                <ha-icon-button-group>
                  ${
                    supportsBrightness
                      ? html`
                          <ha-icon-button
                            .disabled=${this.stateObj!.state === UNAVAILABLE}
                            .label=${this._localize(
                              "ui.dialogs.more_info_control.light.toggle"
                            )}
                            @click=${this._toggle}
                          >
                            <ha-svg-icon .path=${mdiPower}></ha-svg-icon>
                          </ha-icon-button>
                        `
                      : nothing
                  }
                  ${
                    supportsColor || supportsColorTemp
                      ? html`
                          <div class="separator"></div>
                          <ha-icon-button-toggle
                            .selected=${this._mainControl === "brightness"}
                            .disabled=${this.stateObj!.state === UNAVAILABLE}
                            .label=${this._formatters.formatEntityAttributeName(
                              this.stateObj,
                              "brightness"
                            )}
                            .control=${"brightness"}
                            @click=${this._setMainControl}
                          >
                            <ha-svg-icon .path=${mdiBrightness6}></ha-svg-icon>
                          </ha-icon-button-toggle>
                        `
                      : nothing
                  }
                  ${
                    supportsColor
                      ? html`
                          <ha-icon-button-toggle
                            border-only
                            .selected=${this._mainControl === "color"}
                            .disabled=${this.stateObj!.state === UNAVAILABLE}
                            .label=${this._localize(
                              "ui.dialogs.more_info_control.light.color"
                            )}
                            .control=${"color"}
                            @click=${this._setMainControl}
                          >
                            <span class="wheel color"></span>
                          </ha-icon-button-toggle>
                        `
                      : nothing
                  }
                  ${
                    supportsColorTemp
                      ? html`
                          <ha-icon-button-toggle
                            border-only
                            .selected=${this._mainControl === "color_temp"}
                            .disabled=${this.stateObj!.state === UNAVAILABLE}
                            .label=${this._localize(
                              "ui.dialogs.more_info_control.light.color_temp"
                            )}
                            .control=${"color_temp"}
                            @click=${this._setMainControl}
                          >
                            <span class="wheel color-temp"></span>
                          </ha-icon-button-toggle>
                        `
                      : nothing
                  }
                  ${
                    supportsWhite
                      ? html`
                          <div class="separator"></div>
                          <ha-icon-button
                            .disabled=${this.stateObj!.state === UNAVAILABLE}
                            .label=${this._localize(
                              "ui.dialogs.more_info_control.light.set_white"
                            )}
                            @click=${this._setWhite}
                          >
                            <ha-svg-icon .path=${mdiFileWordBox}></ha-svg-icon>
                          </ha-icon-button>
                        `
                      : nothing
                  }
                </ha-icon-button-group>
                ${
                  showFavoriteColors
                    ? html`
                        <ha-more-info-light-favorite-colors
                          .stateObj=${this.stateObj}
                          .entry=${this.entry}
                          .editMode=${this.editMode}
                          @favorite-color-edit-started=${this._resetMainControl}
                        >
                        </ha-more-info-light-favorite-colors>
                      `
                    : nothing
                }
              `
            : nothing
        }
      </div>
      <div>
        <ha-more-info-control-select-container>
          ${
            supportsEffects && this.stateObj.attributes.effect_list
              ? html`
                  <ha-control-select-menu
                    .label=${this._formatters.formatEntityAttributeName(
                      this.stateObj,
                      "effect"
                    )}
                    .value=${this.stateObj.attributes.effect}
                    .disabled=${this.stateObj.state === UNAVAILABLE}
                    @wa-select=${this._handleEffect}
                    .options=${this.stateObj.attributes.effect_list.map(
                      (effect) => ({
                        value: effect,
                        label: this.stateObj
                          ? this._formatters.formatEntityAttributeValue(
                              this.stateObj,
                              "effect",
                              effect
                            )
                          : effect,
                      })
                    )}
                    .renderIcon=${this._renderEffectIcon}
                  >
                    <ha-svg-icon slot="icon" .path=${mdiCreation}></ha-svg-icon>
                  </ha-control-select-menu>
                `
              : nothing
          }
        </ha-more-info-control-select-container>
      </div>
    `;
  }

  private _toggle = () => {
    const service = this.stateObj?.state === "on" ? "turn_off" : "turn_on";
    forwardHaptic(this, "light");
    this._api.callService("light", service, {
      entity_id: this.stateObj!.entity_id,
    });
  };

  private _setWhite = () => {
    this._api.callService("light", "turn_on", {
      entity_id: this.stateObj!.entity_id,
      white: true,
    });
  };

  private _handleEffect(ev: HaDropdownSelectEvent) {
    const newVal = ev.detail.item.value;
    const oldVal = this._effect;

    if (!newVal || oldVal === newVal) return;

    this._api.callService("light", "turn_on", {
      entity_id: this.stateObj!.entity_id,
      effect: newVal,
    });
  }

  static get styles(): CSSResultGroup {
    return [
      moreInfoControlStyle,
      css`
        .button-bar {
          display: flex;
          flex-direction: row;
          align-items: center;
          height: 48px;
          border-radius: var(--ha-border-radius-3xl);
          background-color: rgba(139, 145, 151, 0.1);
          box-sizing: border-box;
          width: auto;
        }
        .wheel {
          width: 28px;
          height: 28px;
          flex: none;
          border-radius: var(--ha-border-radius-circle);
        }
        .wheel.color {
          background-image: url("/static/images/color_wheel.png");
          background-size: cover;
        }
        .wheel.color-temp {
          background: linear-gradient(
            0,
            rgb(166, 209, 255) 0%,
            white 50%,
            rgb(255, 160, 0) 100%
          );
        }
        *[disabled] .wheel {
          filter: grayscale(1) opacity(0.5);
        }
        .buttons {
          flex-wrap: wrap;
          max-width: 250px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "more-info-light": MoreInfoLight;
  }

  interface HASSDomEvents {
    "light-main-control-changed": { control: LightControl };
  }

  interface HTMLElementEventMap {
    "light-main-control-changed": HASSDomEvent<
      HASSDomEvents["light-main-control-changed"]
    >;
  }
}
