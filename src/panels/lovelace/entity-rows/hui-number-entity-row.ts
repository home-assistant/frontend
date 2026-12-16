import type { HassConfig, HassEntityState } from "home-assistant-js-websocket";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { live } from "lit/directives/live";
import { consume } from "../../../common/decorators/consume";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import type { LocalizeFunc } from "../../../common/translations/localize";
import {
  apiContext,
  configContext,
  formattersContext,
} from "../../../data/context";
import { debounce } from "../../../common/util/debounce";
import "../../../components/ha-slider";
import "../../../components/input/ha-input";
import type { HaInput } from "../../../components/input/ha-input";
import { UNAVAILABLE, UNKNOWN } from "../../../data/entity/entity";
import { setValue } from "../../../data/input_text";
import { showNumberSlider } from "../../../data/number";
import type {
  HomeAssistantApi,
  HomeAssistantConfig,
  HomeAssistantFormatters,
} from "../../../types";
import "../components/hui-generic-entity-row";
import { createEntityNotFoundWarning } from "../components/hui-warning";
import type { EntityConfig, LovelaceRow } from "./types";

@customElement("hui-number-entity-row")
class HuiNumberEntityRow extends LitElement implements LovelaceRow {
  @state() private _config?: EntityConfig;

  @state()
  @consumeEntityState({ entityIdPath: ["_config", "entity"] })
  private _stateObj?: HassEntityState;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: HomeAssistantFormatters;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: ({ config }) => config,
  })
  private _hassConfig!: HassConfig;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  private _loaded?: boolean;

  private _updated?: boolean;

  private _resizeObserver?: ResizeObserver;

  public setConfig(config: EntityConfig): void {
    if (!config) {
      throw new Error("Invalid configuration");
    }
    this._config = config;
  }

  public connectedCallback(): void {
    super.connectedCallback();
    if (this._updated && !this._loaded) {
      this._initialLoad();
    }
    this._attachObserver();
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._resizeObserver?.disconnect();
  }

  protected firstUpdated(): void {
    this._updated = true;
    if (this.isConnected && !this._loaded) {
      this._initialLoad();
    }
    this._attachObserver();
  }

  protected render() {
    if (!this._config) {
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

    const name = this._formatters.formatEntityName(stateObj, this._config.name);

    return html`
      <hui-generic-entity-row .stateObj=${stateObj} .config=${this._config}>
        ${
          showNumberSlider(stateObj)
            ? html`
                <div class="flex">
                  <ha-slider
                    labeled
                    .accessibleLabel=${name}
                    .disabled=${stateObj.state === UNAVAILABLE}
                    .step=${Number(stateObj.attributes.step)}
                    .min=${Number(stateObj.attributes.min)}
                    .max=${Number(stateObj.attributes.max)}
                    .value=${live(Number(stateObj.state))}
                    @change=${this._selectedValueChanged}
                  ></ha-slider>
                  <span class="state">
                    ${
                      stateObj.state === UNAVAILABLE ||
                      stateObj.state === UNKNOWN
                        ? "—"
                        : this._formatters.formatEntityState(stateObj)
                    }
                  </span>
                </div>
              `
            : html`
                <div class="flex box">
                  <ha-input
                    .accessibleLabel=${name}
                    auto-validate
                    .disabled=${stateObj.state === UNAVAILABLE}
                    pattern="[0-9]+([\\.][0-9]+)?"
                    .step=${Number(stateObj.attributes.step)}
                    .min=${Number(stateObj.attributes.min)}
                    .max=${Number(stateObj.attributes.max)}
                    .value=${live(Number(stateObj.state).toString())}
                    type="number"
                    @change=${this._selectedValueChanged}
                  >
                    <span slot="end"
                      >${stateObj.attributes.unit_of_measurement}</span
                    >
                  </ha-input>
                </div>
              `
        }
      </hui-generic-entity-row>
    `;
  }

  static styles = css`
    :host {
      display: block;
    }
    .flex {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      flex-grow: 2;
    }
    .state {
      min-width: 45px;
      text-align: end;
    }
    .box {
      flex-grow: 0;
      min-width: 45px;
    }
    ha-input::part(wa-input) {
      text-align: end;
      direction: ltr !important;
    }
    ha-slider {
      width: 100%;
      max-width: 200px;
      /* Horizontal margin leaves room for the thumb at min and max so it
         isn't clipped by the card's overflow-x: hidden. */
      margin: 1px var(--ha-space-2);
    }
  `;

  private async _initialLoad(): Promise<void> {
    this._loaded = true;
    await this.updateComplete;
    this._measureCard();
  }

  private _measureCard() {
    if (!this.isConnected) {
      return;
    }
    const element = this.shadowRoot!.querySelector(".state") as HTMLElement;
    if (!element) {
      return;
    }
    element.hidden = this.clientWidth <= 300;
  }

  private async _attachObserver(): Promise<void> {
    if (!this._resizeObserver) {
      this._resizeObserver = new ResizeObserver(
        debounce(() => this._measureCard(), 250, false)
      );
    }
    if (this.isConnected) {
      this._resizeObserver.observe(this);
    }
  }

  private _selectedValueChanged(ev: InputEvent): void {
    const stateObj = this._stateObj!;

    if ((ev.target as HaInput).value !== stateObj.state) {
      setValue(
        this._api.callService,
        stateObj.entity_id,
        (ev.target as HaInput).value!
      );
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-number-entity-row": HuiNumberEntityRow;
  }
}
