import type { ContextType } from "@lit/context";
import { mdiCloseCircle } from "@mdi/js";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../../common/dom/fire_event";
import type { HASSDomCurrentTargetEvent } from "../../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import "../../../../../components/ha-button";
import "../../../../../components/ha-select";
import type { HaSelectSelectEvent } from "../../../../../components/ha-select";
import "../../../../../components/ha-spinner";
import "../../../../../components/input/ha-input";
import type { HaInput } from "../../../../../components/input/ha-input";
import { apiContext } from "../../../../../data/context";
import {
  getZwaveNodeRawConfigParameter,
  setZwaveNodeRawConfigParameter,
} from "../../../../../data/zwave_js";

@customElement("zwave_js-custom-param")
class ZWaveJSCustomParam extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @property({ attribute: false }) public deviceId!: string;

  @state() private _customParamNumber?: number;

  @state() private _valueSize = 1;

  @state() private _value?: number;

  @state() private _valueFormat = 0;

  @state() private _isLoading = false;

  @state() private _error = "";

  protected render() {
    return html`
      <div class="custom-config-form">
        <ha-input
          .label=${this._localize(
            "ui.panel.config.zwave_js.node_config.parameter"
          )}
          .value=${this._customParamNumber ?? ""}
          @input=${this._customParamNumberChanged}
          type="number"
        ></ha-input>
        <ha-select
          .label=${this._localize("ui.panel.config.zwave_js.node_config.size")}
          .value=${String(this._valueSize)}
          @selected=${this._customValueSizeChanged}
          .options=${["1", "2", "4"]}
        >
        </ha-select>
        <ha-input
          .label=${this._localize("ui.panel.config.zwave_js.node_config.value")}
          .value=${this._value ?? ""}
          @input=${this._customValueChanged}
          type="number"
        ></ha-input>
        <ha-select
          .label=${this._localize(
            "ui.panel.config.zwave_js.node_config.format"
          )}
          .value=${String(this._valueFormat)}
          @selected=${this._customValueFormatChanged}
          .options=${[
            {
              value: "0",
              label: this._localize(
                "ui.panel.config.zwave_js.node_config.signed"
              ),
            },
            {
              value: "1",
              label: this._localize(
                "ui.panel.config.zwave_js.node_config.unsigned"
              ),
            },
            {
              value: "2",
              label: this._localize(
                "ui.panel.config.zwave_js.node_config.enumerated"
              ),
            },
            {
              value: "3",
              label: this._localize(
                "ui.panel.config.zwave_js.node_config.bitfield"
              ),
            },
          ]}
        >
        </ha-select>
      </div>
      <div class="custom-config-buttons">
        ${this._isLoading ? html`<ha-spinner></ha-spinner>` : nothing}
        <ha-button appearance="plain" @click=${this._getCustomConfigValue}>
          ${this._localize("ui.panel.config.zwave_js.node_config.get_value")}
        </ha-button>
        <ha-button appearance="plain" @click=${this._setCustomConfigValue}>
          ${this._localize("ui.panel.config.zwave_js.node_config.set_value")}
        </ha-button>
      </div>
      <div class="error">
        ${
          this._error
            ? html`<ha-svg-icon
                  .path=${mdiCloseCircle}
                  class="error-icon"
                  slot="item-icon"
                ></ha-svg-icon
                ><em>${this._error}</em>`
            : nothing
        }
      </div>
    `;
  }

  private _tryParseNumber(value: string): number | undefined {
    if (!value) return undefined;
    const parsed = Number(value);
    if (Number.isNaN(parsed)) return undefined;
    return parsed;
  }

  private _customParamNumberChanged(ev: HASSDomCurrentTargetEvent<HaInput>) {
    this._customParamNumber = this._tryParseNumber(
      ev.currentTarget.value ?? ""
    );
  }

  private _customValueSizeChanged(ev: HaSelectSelectEvent) {
    this._valueSize = this._tryParseNumber(ev.detail.value) ?? 1;
  }

  private _customValueChanged(ev: HASSDomCurrentTargetEvent<HaInput>) {
    this._value = this._tryParseNumber(ev.currentTarget.value ?? "");
  }

  private _customValueFormatChanged(ev: HaSelectSelectEvent) {
    this._valueFormat = this._tryParseNumber(ev.detail.value) ?? 0;
  }

  private async _getCustomConfigValue() {
    if (this._customParamNumber === undefined) {
      this._error = this._localize(
        "ui.panel.config.zwave_js.node_config.error_required",
        {
          entity: this._localize(
            "ui.panel.config.zwave_js.node_config.parameter"
          ),
        }
      );
      return;
    }
    this._error = "";
    this._isLoading = true;
    try {
      const value = await getZwaveNodeRawConfigParameter(
        this._api.callWS,
        this.deviceId,
        this._customParamNumber
      );
      this._value = value;
      fireEvent(this, "new-value", {
        property: this._customParamNumber,
        value: this._value,
      });
    } catch (err: any) {
      this._error = err?.message || "Unknown error";
    } finally {
      this._isLoading = false;
    }
  }

  private async _setCustomConfigValue() {
    if (this._customParamNumber === undefined) {
      this._error = this._localize(
        "ui.panel.config.zwave_js.node_config.error_required",
        {
          entity: this._localize(
            "ui.panel.config.zwave_js.node_config.parameter"
          ),
        }
      );
      return;
    }
    if (this._value === undefined) {
      this._error = this._localize(
        "ui.panel.config.zwave_js.node_config.error_required",
        {
          entity: this._localize("ui.panel.config.zwave_js.node_config.value"),
        }
      );
      return;
    }
    this._error = "";
    this._isLoading = true;
    try {
      await setZwaveNodeRawConfigParameter(
        this._api.callWS,
        this.deviceId,
        this._customParamNumber,
        this._value,
        this._valueSize,
        this._valueFormat
      );
      fireEvent(this, "new-value", {
        property: this._customParamNumber,
        value: this._value,
      });
    } catch (err: any) {
      this._error = err?.message || "Unknown error";
    } finally {
      this._isLoading = false;
    }
  }

  static styles = css`
    .custom-config-form {
      display: flex;
      flex-wrap: wrap;
      gap: var(--ha-space-4);
      margin-bottom: 8px;
    }

    ha-input,
    ha-select {
      flex-grow: 1;
      flex-basis: calc(50% - 8px);
      min-width: 120px;
    }

    @media (min-width: 681px) {
      .custom-config-form {
        flex-wrap: nowrap;
      }

      ha-input,
      ha-select {
        flex-basis: 0;
      }
    }

    .custom-config-buttons {
      display: flex;
      justify-content: flex-end;
      align-items: center;
    }

    .error {
      color: var(--error-color);
    }

    .error-icon {
      margin-right: 8px;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "zwave_js-custom-param": ZWaveJSCustomParam;
  }
  interface HASSDomEvents {
    "new-value": {
      property: number;
      value: number;
    };
  }
}
