import { mdiPlayOutline } from "@mdi/js";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import {
  fireEvent,
  type HASSDomCurrentTargetEvent,
} from "../../../../common/dom/fire_event";
import { formatNumber } from "../../../../common/number/format_number";
import "../../../../components/ha-button";
import "../../../../components/ha-slider";
import type { HaSlider } from "../../../../components/ha-slider";
import "../../../../components/ha-svg-icon";
import "../../../../components/ha-switch";
import type { HaSwitch } from "../../../../components/ha-switch";
import "../../../../components/radio/ha-radio-group";
import type { HaRadioGroup } from "../../../../components/radio/ha-radio-group";
import "../../../../components/radio/ha-radio-option";
import { internationalizationContext } from "../../../../data/context";
import {
  confirmationOpacityRange,
  navigationSizes,
  type NavigationSettings,
} from "../../../../data/lovelace/config/navigation-settings";
import type { HomeAssistantInternationalization } from "../../../../types";
import "../../../lovelace/hui-navigation-preview";
import type { NavigationSource } from "../../../lovelace/hui-navigation-preview";

const NAV = "ui.panel.config.lovelace.dashboards.detail.navigation";
const modes = ["off", "icons", "all"] as const;
const [minimum, maximum] = confirmationOpacityRange.map((value) => value * 100);

@customElement("ha-dashboard-navigation-editor")
class HaDashboardNavigationEditor extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @property({ attribute: false }) public source?: NavigationSource;

  @property({ attribute: false }) public settings!: NavigationSettings;

  @query(".mini")
  private _mini!: HTMLElementTagNameMap["hui-navigation-preview"];

  @query(".sample")
  private _sample?: HTMLElementTagNameMap["hui-navigation-preview"];

  protected render() {
    const { localize } = this._i18n;
    const { size, expand_on_tap, show_tab_confirmation, confirmation_opacity } =
      this.settings;
    return html`
      <div class="layout">
        <div class="column">
          <ha-radio-group
            name="size"
            orientation="horizontal"
            .value=${size}
            @change=${this._sizeChanged}
          >
            <div slot="label">
              <div class="heading">${localize(`${NAV}.size`)}</div>
              <div class="description">${localize(`${NAV}.size_helper`)}</div>
            </div>
            ${navigationSizes.map(
              (value) => html`
                <ha-radio-option value=${value}>
                  <span>${localize(`${NAV}.${value}`)}</span>
                </ha-radio-option>
              `
            )}
          </ha-radio-group>

          <hui-navigation-preview
            class="mini"
            .source=${this.source}
            .settings=${this.settings}
            ><slot name="action" slot="action"></slot
          ></hui-navigation-preview>

          <ha-switch
            name="expand_on_tap"
            .accessibleLabel=${localize(`${NAV}.expand_on_tap`)}
            .checked=${expand_on_tap}
            .disabled=${size === "large"}
            @mousedown=${this._focusSwitch}
            @change=${this._expandChanged}
          >
            <span class="heading">${localize(`${NAV}.expand_on_tap`)}</span>
            <span class="description">
              ${localize(size === "large" ? `${NAV}.already_large` : `${NAV}.expand_on_tap_helper`)}
            </span>
          </ha-switch>
        </div>
        <div class="column">
          <ha-radio-group
            name="show_tab_confirmation"
            .value=${show_tab_confirmation === "all" ? "all" : show_tab_confirmation ? "icons" : "off"}
            @change=${this._confirmationChanged}
          >
            <div slot="label">
              <div class="heading">
                ${localize(`${NAV}.show_tab_confirmation`)}
              </div>
              <div class="description">
                ${localize(`${NAV}.confirmation_helper`)}
              </div>
            </div>
            ${modes.map(
              (value) => html`
                <ha-radio-option value=${value}>
                  <span>${localize(`${NAV}.${value}`)}</span>
                </ha-radio-option>
              `
            )}
          </ha-radio-group>
          ${
            show_tab_confirmation
              ? html` <div class="opacity">
                  <hui-navigation-preview
                    class="sample"
                    .overlayOnly=${true}
                    .source=${this.source}
                    .settings=${this.settings}
                  ></hui-navigation-preview>
                  <ha-slider
                    size="m"
                    .accessibleLabel=${localize(`${NAV}.opacity`)}
                    .min=${minimum}
                    .max=${maximum}
                    .step=${5}
                    .value=${Math.round(confirmation_opacity * 100)}
                    .valueFormatter=${this._percentage}
                    .withTooltip=${false}
                    @pointerdown=${this._holdOverlay}
                    @input=${this._opacityChanged}
                    @change=${this._releaseOverlay}
                    @pointerup=${this._releaseOverlay}
                    @pointercancel=${this._releaseOverlay}
                    @blur=${this._releaseOverlay}
                  >
                    <div slot="label" class="heading">
                      <span>${localize(`${NAV}.opacity`)}</span>
                      <span class="value"
                        >${this._percentage(confirmation_opacity * 100)}</span
                      >
                    </div>
                    <span slot="reference">${this._percentage(minimum)}</span>
                    <span slot="reference">${this._percentage(maximum)}</span>
                  </ha-slider>
                  <ha-button
                    appearance="filled"
                    size="l"
                    @click=${this._repeatOverlay}
                  >
                    <ha-svg-icon
                      slot="start"
                      .path=${mdiPlayOutline}
                    ></ha-svg-icon>
                    ${localize(`${NAV}.preview`)}
                  </ha-button>
                </div>`
              : nothing
          }
        </div>
      </div>
    `;
  }

  private _percentage = (value: number) =>
    formatNumber(value / 100, this._i18n.locale, {
      style: "percent",
      maximumFractionDigits: 0,
    });

  private _change(patch: Partial<NavigationSettings>) {
    fireEvent(this, "value-changed", { value: { ...this.settings, ...patch } });
  }

  private _sizeChanged(ev: HASSDomCurrentTargetEvent<HaRadioGroup>) {
    const size = navigationSizes.find(
      (item) => item === ev.currentTarget.value
    );
    if (size) this._change({ size });
  }

  private _focusSwitch(ev: MouseEvent & HASSDomCurrentTargetEvent<HaSwitch>) {
    // The label can be visible while the switch is below the scroll edge.
    // Chromium's delegated focus otherwise scrolls it out from under the tap.
    if (ev.button !== 0 || ev.currentTarget.disabled) return;
    ev.preventDefault();
    ev.currentTarget.focus({ preventScroll: true });
  }

  private _expandChanged(ev: HASSDomCurrentTargetEvent<HaSwitch>) {
    this._change({ expand_on_tap: ev.currentTarget.checked });
  }

  private _confirmationChanged(ev: HASSDomCurrentTargetEvent<HaRadioGroup>) {
    const { value } = ev.currentTarget;
    this._change({
      show_tab_confirmation: value === "all" ? "all" : value === "icons",
    });
  }

  private _opacityChanged(ev: HASSDomCurrentTargetEvent<HaSlider>) {
    this._change({ confirmation_opacity: ev.currentTarget.value / 100 });
    this._holdOverlay();
  }

  private get _feedback() {
    // In a stacked layout the strip may have scrolled above the dialog.
    return this._sample?.offsetWidth ? this._sample : this._mini;
  }

  private _holdOverlay() {
    this._feedback.preview(true);
  }

  private _releaseOverlay() {
    this._feedback.release();
  }

  private _repeatOverlay() {
    this._feedback.preview();
  }

  static styles = css`
    :host {
      display: block;
      container-type: inline-size;
    }
    .layout,
    .column {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      align-content: start;
      gap: var(--ha-space-5);
    }
    .heading,
    .description {
      display: block;
      overflow-wrap: anywhere;
      text-align: start;
      line-height: var(--ha-line-height-normal);
    }
    .heading {
      color: var(--primary-text-color);
      font-weight: var(--ha-font-weight-medium);
      font-size: var(--ha-font-size-l);
    }
    .description {
      margin-top: var(--ha-space-1);
      color: var(--secondary-text-color);
      font-size: var(--ha-font-size-m);
      font-weight: var(--ha-font-weight-normal);
    }
    ha-radio-group::part(radios) {
      gap: var(--ha-space-1);
    }
    ha-radio-option {
      --ha-radio-option-toggle-size: 22px;
      --ha-radio-option-control-margin: var(--ha-space-3) var(--ha-space-2);
    }
    ha-radio-option::part(label) {
      white-space: normal;
      overflow-wrap: anywhere;
      padding-block: var(--ha-space-2);
    }
    ha-radio-group[name="size"] ha-radio-option {
      flex: auto;
    }
    ha-switch {
      --ha-switch-disabled-opacity: 0.8;
    }
    ha-switch::part(switch) {
      flex-direction: row-reverse;
      gap: var(--ha-space-3);
      justify-content: space-between;
    }
    ha-switch::part(label) {
      position: relative;
      margin: 0;
      min-width: 0;
    }
    .opacity {
      position: relative;
    }
    .sample {
      pointer-events: none;
      position: absolute;
      inset-inline: 0;
      bottom: calc(100% + var(--ha-space-2));
      height: 80px;
      z-index: 1;
    }
    ha-slider {
      display: block;
      width: 100%;
      box-sizing: border-box;
      padding-inline: var(--ha-space-2);
      --ha-slider-track-size: 8px;
      margin-bottom: var(--ha-space-5);
    }
    ha-slider::part(label) {
      display: block;
    }
    ha-slider::part(slider) {
      padding-block: 18px;
      margin-block: calc(-1 * var(--ha-space-3));
    }
    ha-slider .heading {
      display: flex;
      justify-content: space-between;
      gap: var(--ha-space-2);
    }
    .value {
      font-variant-numeric: tabular-nums;
    }
    [slot="reference"] {
      color: var(--secondary-text-color);
    }
    @container (min-width: 720px) {
      .layout {
        grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
        gap: var(--ha-space-8);
      }
      .column + .column {
        border-inline-start: 1px solid var(--divider-color);
        padding-inline-start: var(--ha-space-8);
      }
      @media (min-height: 590px) {
        .sample {
          display: none;
        }
        .column:first-child {
          position: sticky;
          top: 0;
          align-self: start;
        }
      }
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-dashboard-navigation-editor": HaDashboardNavigationEditor;
  }
}
