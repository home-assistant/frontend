import type { HassConfig } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import type { LocalizeFunc } from "../../../common/translations/localize";
import type { HaSelectSelectEvent } from "../../../components/ha-select";
import "../../../components/ha-select";
import {
  apiContext,
  configContext,
  formattersContext,
} from "../../../data/context";
import { UNAVAILABLE } from "../../../data/entity/entity";
import { forwardHaptic } from "../../../data/haptics";
import type { SelectEntity } from "../../../data/select";
import { setSelectOption } from "../../../data/select";
import type {
  HomeAssistantApi,
  HomeAssistantConfig,
  HomeAssistantFormatters,
} from "../../../types";
import type { EntitiesCardEntityConfig } from "../cards/types";
import "../components/hui-generic-entity-row";
import { createEntityNotFoundWarning } from "../components/hui-warning";
import type { LovelaceRow } from "./types";

@customElement("hui-select-entity-row")
class HuiSelectEntityRow extends LitElement implements LovelaceRow {
  @state() private _config?: EntitiesCardEntityConfig;

  @state()
  @consumeEntityState({ entityIdPath: ["_config", "entity"] })
  private _stateObj?: SelectEntity;

  @state() @consumeLocalize() private _localize?: LocalizeFunc;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters?: HomeAssistantFormatters;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: ({ config }) => config,
  })
  private _hassConfig?: HassConfig;

  @consume({ context: apiContext, subscribe: true })
  private _api?: HomeAssistantApi;

  @state() private _selectedEntityRow?: string;

  public setConfig(config: EntitiesCardEntityConfig): void {
    if (!config || !config.entity) {
      throw new Error("Entity must be specified");
    }

    this._config = config;
  }

  protected willUpdate(changedProps: PropertyValues): void {
    super.willUpdate(changedProps);
    if (changedProps.has("_stateObj")) {
      this._selectedEntityRow = undefined;
    }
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

    const formatters = this._formatters;
    const name = formatters.formatEntityName(stateObj, this._config.name);

    return html`
      <hui-generic-entity-row
        .stateObj=${stateObj}
        .config=${this._config}
        hide-name
      >
        <ha-select
          .label=${name}
          .value=${this._selectedEntityRow || stateObj.state}
          .options=${stateObj.attributes.options?.map((option) => ({
            value: option,
            label: formatters.formatEntityState(stateObj, option),
          }))}
          .disabled=${stateObj.state === UNAVAILABLE}
          @selected=${this._handleAction}
        >
        </ha-select>
      </hui-generic-entity-row>
    `;
  }

  static styles = css`
    hui-generic-entity-row {
      display: flex;
      align-items: center;
    }
    ha-select {
      width: 100%;
      --ha-select-min-width: 0;
    }
  `;

  private _handleAction(ev: HaSelectSelectEvent): void {
    const stateObj = this._stateObj;

    const option = ev.detail.value;

    if (
      !stateObj ||
      !this._api ||
      option === stateObj.state ||
      !stateObj.attributes.options.includes(option)
    ) {
      return;
    }

    forwardHaptic(this, "light");

    this._selectedEntityRow = option;

    setSelectOption(this._api.callService, stateObj.entity_id, option)
      .catch((_err) => {
        // silently swallow exception
      })
      .finally(() =>
        setTimeout(() => {
          if (this._stateObj === stateObj) {
            this._selectedEntityRow = undefined;
          }
        }, 2000)
      );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-select-entity-row": HuiSelectEntityRow;
  }
}
