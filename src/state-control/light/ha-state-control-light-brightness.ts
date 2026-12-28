import type { ContextType } from "@lit/context";
import type { TemplateResult, PropertyValues } from "lit";
import { css, html, LitElement, noChange } from "lit";
import { customElement, property, state } from "lit/decorators";
import { live } from "lit/directives/live";
import { styleMap } from "lit/directives/style-map";
import { consume } from "../../common/decorators/consume";
import { hsv2rgb, rgb2hex, rgb2hsv } from "../../common/color/convert-color";
import type { HASSDomEvent } from "../../common/dom/fire_event";
import { stateActive } from "../../common/entity/state_active";
import { stateColorCss } from "../../common/entity/state_color";
import "../../components/ha-control-slider";
import {
  apiContext,
  formattersContext,
  internationalizationContext,
} from "../../data/context";
import { UNAVAILABLE } from "../../data/entity/entity";
import type { LightEntity } from "../../data/light";
import { lightControlValue } from "../../data/light";
import { LightRequestController } from "./light-request-controller";

@customElement("ha-state-control-light-brightness")
export class HaStateControlLightBrightness extends LitElement {
  @state()
  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: ContextType<typeof formattersContext>;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @property({ attribute: false }) public stateObj!: LightEntity;

  private _requests = new LightRequestController(this, "brightness");

  protected willUpdate(changedProps: PropertyValues<this>): void {
    super.willUpdate(changedProps);
    if (changedProps.has("stateObj")) {
      this._requests.stateChanged(this.stateObj, changedProps.get("stateObj"));
    }
  }

  private _sliderMoved(ev: HASSDomEvent<HASSDomEvents["slider-moved"]>) {
    const { value } = ev.detail;
    this._requests.setDrag(
      value === undefined ? undefined : { brightness: (value * 255) / 100 }
    );
  }

  private _valueChanged(ev: HASSDomEvent<HASSDomEvents["value-changed"]>) {
    const { value } = ev.detail;
    if (typeof value !== "number" || isNaN(value)) return;

    const stateObj = this.stateObj;
    this._requests.send({ brightness: (value * 255) / 100 }, stateObj, () =>
      this._api.callService("light", "turn_on", {
        entity_id: stateObj.entity_id,
        brightness_pct: value,
      })
    );
  }

  private get _percentage(): number | undefined {
    const value =
      this._requests.request ?? lightControlValue(this.stateObj, "brightness");
    return value && "brightness" in value
      ? Math.max(Math.round((value.brightness * 100) / 255), 1)
      : undefined;
  }

  protected render(): TemplateResult {
    let color = stateColorCss(this.stateObj);

    if (this.stateObj.attributes.rgb_color) {
      const hsvColor = rgb2hsv(this.stateObj.attributes.rgb_color);

      // Modify the real rgb color for better contrast
      if (hsvColor[1] < 0.4) {
        // Special case for very light color (e.g: white)
        if (hsvColor[1] < 0.1) {
          hsvColor[2] = 225;
        } else {
          hsvColor[1] = 0.4;
        }
      }
      color = rgb2hex(hsv2rgb(hsvColor));
    }

    return html`
      <ha-control-slider
        touch-action="none"
        vertical
        .value=${this._requests.drag ? noChange : live(this._percentage)}
        min="1"
        max="100"
        .showHandle=${stateActive(this.stateObj)}
        @slider-moved=${this._sliderMoved}
        @value-changed=${this._valueChanged}
        .label=${this._formatters.formatEntityAttributeName(
          this.stateObj,
          "brightness"
        )}
        style=${styleMap({
          "--control-slider-color": color,
          "--control-slider-background": color,
        })}
        .disabled=${this.stateObj.state === UNAVAILABLE}
        unit="%"
        .locale=${this._i18n.locale}
      >
      </ha-control-slider>
    `;
  }

  static styles = css`
    ha-control-slider {
      position: relative;
      height: 45vh;
      max-height: 320px;
      min-height: 200px;
      --control-slider-thickness: 130px;
      --control-slider-border-radius: var(--ha-border-radius-6xl);
      --control-slider-color: var(--primary-color);
      --control-slider-background: var(--disabled-color);
      --control-slider-background-opacity: 0.2;
      --control-slider-tooltip-font-size: var(--ha-font-size-xl);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-state-control-light-brightness": HaStateControlLightBrightness;
  }
}
