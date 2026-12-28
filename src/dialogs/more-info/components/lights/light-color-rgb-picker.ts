import type { ContextType } from "@lit/context";
import { mdiEyedropper } from "@mdi/js";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, noChange, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { live } from "lit/directives/live";
import { consume } from "../../../../common/decorators/consume";
import {
  hex2rgb,
  hs2rgb,
  hsv2rgb,
  rgb2hex,
  rgb2hs,
  rgb2hsv,
} from "../../../../common/color/convert-color";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import {
  fireEvent,
  type HASSDomCurrentTargetEvent,
  type HASSDomEvent,
} from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import { PendingValueSync } from "../../../../common/util/pending-value-sync";
import "../../../../components/ha-hs-color-picker";
import "../../../../components/ha-icon";
import "../../../../components/ha-labeled-slider";
import { apiContext } from "../../../../data/context";
import type {
  LightColor,
  LightControlValue,
  LightEntity,
} from "../../../../data/light";
import {
  getLightCurrentModeRgbColor,
  LightColorMode,
  lightSupportsColorMode,
} from "../../../../data/light";
import { LightRequestController } from "../../../../state-control/light/light-request-controller";

declare global {
  interface HASSDomEvents {
    "color-changed": LightColor;
  }
}

@customElement("light-color-rgb-picker")
class LightRgbColorPicker extends LitElement {
  @state()
  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @property({ attribute: false }) public stateObj!: LightEntity;

  @state() private _cwSliderValue?: number;

  @state() private _wwSliderValue?: number;

  @state() private _wvSliderValue?: number;

  @state() private _colorBrightnessSliderValue?: number;

  @state() private _brightnessAdjusted?: number;

  @state() private _hsPickerValue?: [number, number];

  // The color of the native color picker while it is open
  @state() private _nativeRgb?: [number, number, number];

  // The color brightness of the last color of the native color picker, until
  // the light settled on the requested color
  @state() private _nativeBrightness?: number;

  private _requests = new LightRequestController(this, "color");

  // Only for the white and color brightness sliders
  private _pendingSync = new PendingValueSync();

  private get _shownHs(): [number, number] | undefined {
    const picked = this._requests.drag ?? this._requests.request;
    return picked && "hs_color" in picked
      ? [picked.hs_color[0], picked.hs_color[1] / 100]
      : this._hsPickerValue;
  }

  private get _shownColorBrightness(): number | undefined {
    return this._nativeBrightness ?? this._colorBrightnessSliderValue;
  }

  protected render() {
    if (!this.stateObj) {
      return nothing;
    }

    const supportsRgbww = lightSupportsColorMode(
      this.stateObj,
      LightColorMode.RGBWW
    );

    const supportsRgbw =
      !supportsRgbww &&
      lightSupportsColorMode(this.stateObj, LightColorMode.RGBW);

    const shownHs = this._shownHs;

    const hexValue = shownHs
      ? rgb2hex(
          hsv2rgb([
            shownHs[0],
            shownHs[1],
            ((this._shownColorBrightness ?? 100) / 100) * 255,
          ])
        )
      : "";

    return html`
      <div class="color-container">
        <label class="native-color-picker">
          <input
            type="color"
            .value=${this._nativeRgb ? noChange : live(hexValue)}
            @input=${this._nativeColorMoved}
            @change=${this._nativeColorChanged}
            @blur=${this._nativeColorChanged}
          />
          <ha-svg-icon .path=${mdiEyedropper}></ha-svg-icon>
        </label>

        <ha-hs-color-picker
          @value-changed=${this._hsColorChanged}
          @cursor-moved=${this._hsColorCursorMoved}
          .value=${shownHs}
          .colorBrightness=${
            this._shownColorBrightness != null
              ? (this._shownColorBrightness * 255) / 100
              : undefined
          }
          .wv=${
            this._wvSliderValue != null
              ? (this._wvSliderValue * 255) / 100
              : undefined
          }
          .ww=${
            this._wwSliderValue != null
              ? (this._wwSliderValue * 255) / 100
              : undefined
          }
          .cw=${
            this._cwSliderValue != null
              ? (this._cwSliderValue * 255) / 100
              : undefined
          }
          .minKelvin=${this.stateObj.attributes.min_color_temp_kelvin}
          .maxKelvin=${this.stateObj.attributes.max_color_temp_kelvin}
        >
        </ha-hs-color-picker>
      </div>
      ${
        supportsRgbw || supportsRgbww
          ? html`<ha-labeled-slider
              .caption=${this._localize("ui.card.light.color_brightness")}
              icon="mdi:brightness-7"
              min="0"
              max="100"
              .value=${this._shownColorBrightness}
              @value-changed=${this._colorBrightnessSliderChanged}
            ></ha-labeled-slider>`
          : nothing
      }
      ${
        supportsRgbw
          ? html`
              <ha-labeled-slider
                .caption=${this._localize("ui.card.light.white_value")}
                icon="mdi:file-word-box"
                min="0"
                max="100"
                .name=${"wv"}
                .value=${this._wvSliderValue}
                @value-changed=${this._wvSliderChanged}
              ></ha-labeled-slider>
            `
          : nothing
      }
      ${
        supportsRgbww
          ? html`
              <ha-labeled-slider
                .caption=${this._localize("ui.card.light.cold_white_value")}
                icon="mdi:file-word-box-outline"
                min="0"
                max="100"
                .name=${"cw"}
                .value=${this._cwSliderValue}
                @value-changed=${this._wvSliderChanged}
              ></ha-labeled-slider>
              <ha-labeled-slider
                .caption=${this._localize("ui.card.light.warm_white_value")}
                icon="mdi:file-word-box"
                min="0"
                max="100"
                .name=${"ww"}
                .value=${this._wwSliderValue}
                @value-changed=${this._wvSliderChanged}
              ></ha-labeled-slider>
            `
          : nothing
      }
    `;
  }

  private _updateBrightnessAdjusted() {
    const stateObj = this.stateObj;

    this._brightnessAdjusted = undefined;
    if (
      stateObj.attributes.color_mode === LightColorMode.RGB &&
      stateObj.attributes.rgb_color &&
      !lightSupportsColorMode(stateObj, LightColorMode.RGBWW) &&
      !lightSupportsColorMode(stateObj, LightColorMode.RGBW)
    ) {
      const maxVal = Math.max(...stateObj.attributes.rgb_color);

      if (maxVal < 255) {
        this._brightnessAdjusted = maxVal;
      }
    }
  }

  private _updateSliderValues() {
    const stateObj = this.stateObj;

    if (stateObj.state === "on") {
      this._updateBrightnessAdjusted();

      this._wvSliderValue =
        stateObj.attributes.color_mode === LightColorMode.RGBW &&
        stateObj.attributes.rgbw_color
          ? Math.round((stateObj.attributes.rgbw_color[3] * 100) / 255)
          : undefined;
      this._cwSliderValue =
        stateObj.attributes.color_mode === LightColorMode.RGBWW &&
        stateObj.attributes.rgbww_color
          ? Math.round((stateObj.attributes.rgbww_color[3] * 100) / 255)
          : undefined;
      this._wwSliderValue =
        stateObj.attributes.color_mode === LightColorMode.RGBWW &&
        stateObj.attributes.rgbww_color
          ? Math.round((stateObj.attributes.rgbww_color[4] * 100) / 255)
          : undefined;

      const currentRgbColor = getLightCurrentModeRgbColor(stateObj);

      this._colorBrightnessSliderValue = currentRgbColor
        ? Math.round((Math.max(...currentRgbColor.slice(0, 3)) * 100) / 255)
        : undefined;

      // Lights also report the color that matches their color temperature, but
      // that is not a color picked on the wheel
      this._hsPickerValue =
        currentRgbColor &&
        stateObj.attributes.color_mode !== LightColorMode.COLOR_TEMP
          ? rgb2hs(currentRgbColor.slice(0, 3) as [number, number, number])
          : undefined;
    } else {
      this._hsPickerValue = undefined;
      this._wvSliderValue = undefined;
      this._cwSliderValue = undefined;
      this._wwSliderValue = undefined;
    }
  }

  public willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);

    if (!this._requests.drag && !this._requests.request) {
      this._nativeBrightness = undefined;
    }

    if (!changedProps.has("stateObj")) {
      return;
    }

    const oldStateObj = changedProps.get("stateObj") as LightEntity | undefined;
    this._requests.stateChanged(this.stateObj, oldStateObj);
    if (oldStateObj?.entity_id !== this.stateObj.entity_id) {
      this._nativeRgb = undefined;
      this._nativeBrightness = undefined;
      this._pendingSync.reset();
      this._updateSliderValues();
    } else if (this._pendingSync.shouldSync()) {
      this._updateSliderValues();
    } else if (this.stateObj.state === "on") {
      // Keep the slider values, but the brightness normalization has to
      // follow the reported state, as it is applied to the next color sent.
      this._updateBrightnessAdjusted();
    }
  }

  private _dragHs(hs: [number, number] | undefined) {
    this._requests.setDrag(hs && { hs_color: [hs[0], hs[1] * 100] });
  }

  private _hsColorCursorMoved(ev: HASSDomEvent<HASSDomEvents["cursor-moved"]>) {
    this._dragHs(ev.detail.value);
  }

  private _updateColor(
    hs: [number, number],
    pickedRgb?: [number, number, number]
  ) {
    const hs_color: [number, number] = [hs[0], hs[1] * 100];
    const request = { hs_color };

    // The color input picks a brightness too, which hue and saturation lose
    if (pickedRgb) {
      if (
        lightSupportsColorMode(this.stateObj!, LightColorMode.RGBWW) ||
        lightSupportsColorMode(this.stateObj!, LightColorMode.RGBW)
      ) {
        this._setRgbWColor(pickedRgb, request);
        return;
      }
      if (lightSupportsColorMode(this.stateObj!, LightColorMode.RGB)) {
        this._applyColor({ rgb_color: pickedRgb }, undefined, request);
        return;
      }
    }

    const rgb_color = hs2rgb(hs);

    if (
      lightSupportsColorMode(this.stateObj!, LightColorMode.RGBWW) ||
      lightSupportsColorMode(this.stateObj!, LightColorMode.RGBW)
    ) {
      this._setRgbWColor(
        this._shownColorBrightness
          ? this._adjustColorBrightness(
              rgb_color,
              (this._shownColorBrightness * 255) / 100
            )
          : rgb_color,
        request
      );
    } else if (lightSupportsColorMode(this.stateObj!, LightColorMode.RGB)) {
      if (this._brightnessAdjusted) {
        const brightnessAdjust = (this._brightnessAdjusted / 255) * 100;
        const brightnessPercentage = Math.round(
          ((this.stateObj!.attributes.brightness || 0) * brightnessAdjust) / 255
        );
        if (brightnessPercentage === 0) {
          // Keep the original channel peak when the intensity is too low to
          // represent as a percentage. Sending zero would turn the light off.
          this._applyColor(
            {
              rgb_color: this._adjustColorBrightness(
                rgb_color,
                this._brightnessAdjusted
              ),
            },
            undefined,
            request
          );
          return;
        }
        // rgb_color is already at full intensity, brightness_pct dims it
        this._applyColor(
          { rgb_color },
          { brightness_pct: brightnessPercentage },
          request
        );
      } else {
        this._applyColor({ rgb_color }, undefined, request);
      }
    } else {
      this._applyColor({ hs_color }, undefined, request);
    }
  }

  private _nativeColorMoved(ev: HASSDomCurrentTargetEvent<HTMLInputElement>) {
    this._nativeRgb = hex2rgb(ev.currentTarget.value);
    const [hue, saturation, value] = rgb2hsv(this._nativeRgb);
    if (
      lightSupportsColorMode(this.stateObj, LightColorMode.RGB) ||
      lightSupportsColorMode(this.stateObj, LightColorMode.RGBW) ||
      lightSupportsColorMode(this.stateObj, LightColorMode.RGBWW)
    ) {
      this._nativeBrightness = value / 2.55;
    }
    this._dragHs([hue, saturation]);
  }

  private _nativeColorChanged() {
    const rgb = this._nativeRgb;
    if (!rgb) {
      return;
    }
    this._nativeRgb = undefined;
    this._updateColor(rgb2hs(rgb), rgb);
  }

  private _hsColorChanged(ev: CustomEvent) {
    if (ev.detail.value) {
      this._updateColor(ev.detail.value);
    }
  }

  private _wvSliderChanged(ev: CustomEvent) {
    const target = ev.detail as any;
    let wv = Number(target.value);
    const name = (ev.target as any).name;

    if (isNaN(wv)) {
      return;
    }

    if (name === "wv") {
      this._wvSliderValue = wv;
    } else if (name === "cw") {
      this._cwSliderValue = wv;
    } else if (name === "ww") {
      this._wwSliderValue = wv;
    }

    wv = Math.min(255, Math.round((wv * 255) / 100));

    const rgb = getLightCurrentModeRgbColor(this.stateObj!);

    if (name === "wv") {
      const rgbw_color = rgb || [0, 0, 0, 0];
      rgbw_color[3] = wv;
      this._applyColor({
        rgbw_color: rgbw_color as [number, number, number, number],
      });
      return;
    }

    const rgbww_color = rgb || [0, 0, 0, 0, 0];
    while (rgbww_color.length < 5) {
      rgbww_color.push(0);
    }
    rgbww_color[name === "cw" ? 3 : 4] = wv;
    this._applyColor({
      rgbww_color: rgbww_color as [number, number, number, number, number],
    });
  }

  private _applyColor(
    color: LightColor,
    params?: Record<string, any>,
    request?: LightControlValue
  ) {
    const stateObj = this.stateObj!;
    fireEvent(this, "color-changed", color);
    const call = () =>
      this._api.callService("light", "turn_on", {
        entity_id: stateObj.entity_id,
        ...color,
        ...params,
      });
    if (request) {
      this._requests.send(request, stateObj, call);
      return;
    }
    this._pendingSync.run(call, () => this._updateSliderValues());
  }

  private _colorBrightnessSliderChanged(ev: CustomEvent) {
    const target = ev.detail as any;
    let value = Number(target.value);

    if (isNaN(value)) {
      return;
    }

    const oldValue = this._colorBrightnessSliderValue;
    this._colorBrightnessSliderValue = value;
    this._nativeBrightness = undefined;

    value = (value * 255) / 100;

    const rgb = (getLightCurrentModeRgbColor(this.stateObj!)?.slice(0, 3) || [
      255, 255, 255,
    ]) as [number, number, number];

    this._setRgbWColor(
      this._adjustColorBrightness(
        // first normalize the value
        oldValue
          ? this._adjustColorBrightness(rgb, (oldValue * 255) / 100, true)
          : rgb,
        value
      )
    );
  }

  private _adjustColorBrightness(
    rgbColor: [number, number, number],
    value?: number,
    invert = false
  ) {
    const isBlack = rgbColor.every((c) => c === 0);
    if (isBlack) {
      rgbColor[0] = 255;
      rgbColor[1] = 255;
      rgbColor[2] = 255;
    }
    if (value !== undefined && value !== 255) {
      let ratio = value / 255;
      if (invert) {
        ratio = 1 / ratio;
      }
      rgbColor[0] = Math.min(255, Math.round(rgbColor[0] * ratio));
      rgbColor[1] = Math.min(255, Math.round(rgbColor[1] * ratio));
      rgbColor[2] = Math.min(255, Math.round(rgbColor[2] * ratio));
    }
    return rgbColor;
  }

  private _setRgbWColor(
    rgbColor: [number, number, number],
    request?: LightControlValue
  ) {
    if (lightSupportsColorMode(this.stateObj!, LightColorMode.RGBWW)) {
      const rgbwwColor: [number, number, number, number, number] = this
        .stateObj!.attributes.rgbww_color
        ? [...this.stateObj!.attributes.rgbww_color]
        : [0, 0, 0, 0, 0];
      const rgbww_color = rgbColor.concat(rgbwwColor.slice(3)) as [
        number,
        number,
        number,
        number,
        number,
      ];
      this._applyColor({ rgbww_color }, undefined, request);
    } else if (lightSupportsColorMode(this.stateObj!, LightColorMode.RGBW)) {
      const rgbwColor: [number, number, number, number] = this.stateObj!
        .attributes.rgbw_color
        ? [...this.stateObj!.attributes.rgbw_color]
        : [0, 0, 0, 0];
      const rgbw_color = rgbColor.concat(rgbwColor.slice(3)) as [
        number,
        number,
        number,
        number,
      ];
      this._applyColor({ rgbw_color }, undefined, request);
    }
  }

  static get styles(): CSSResultGroup {
    return [
      css`
        :host {
          display: flex;
          flex-direction: column;
        }

        .native-color-picker {
          position: absolute;
          top: 0;
          right: 0;
          inset-inline-end: 0;
          inset-inline-start: initial;
          z-index: 1;
        }

        .native-color-picker ha-svg-icon {
          pointer-events: none;
          position: absolute;
          top: 0;
          left: 0;
          bottom: 0;
          right: 0;
          margin: auto;
          padding: 0;
        }

        input[type="color"] {
          appearance: none;
          border: none;
          outline: none;
          display: block;
          width: var(--ha-icon-button-size, 48px);
          height: var(--ha-icon-button-size, 48px);
          padding: calc(
            (var(--ha-icon-button-size, 48px) - var(--mdc-icon-size, 24px)) / 2
          );
          background-color: transparent;
          border-radius: calc(var(--ha-icon-button-size, 48px) / 2);
          overflow: hidden;
          cursor: pointer;
          transition: background-color 180ms ease-in-out;
        }

        input[type="color"]:focus-visible,
        input[type="color"]:hover {
          background-color: rgb(127, 127, 127, 0.15);
        }

        input[type="color"]::-webkit-color-swatch-wrapper {
          display: none;
          background: none;
        }

        input[type="color"]::-moz-color-swatch {
          display: none;
        }

        input[type="color"]::-webkit-color-swatch {
          border: none;
        }

        .color-container {
          position: relative;
        }

        ha-hs-color-picker {
          height: 45vh;
          max-height: 320px;
          min-height: 200px;
        }

        ha-labeled-slider {
          width: 100%;
        }

        hr {
          border-color: var(--divider-color);
          border-bottom: none;
          margin: var(--ha-space-4) 0;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "light-color-rgb-picker": LightRgbColorPicker;
  }
}
