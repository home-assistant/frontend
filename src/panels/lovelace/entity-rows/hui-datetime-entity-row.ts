import type { HassConfig, HassEntityState } from "home-assistant-js-websocket";
import { format } from "date-fns";
import type { TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, query, state } from "lit/decorators";
import { resolveTimeZone } from "../../../common/datetime/resolve-time-zone";
import { toZonedDate } from "../../../common/datetime/to-zoned-date";
import { consume } from "../../../common/decorators/consume";
import { consumeEntityState } from "../../../common/decorators/consume-context-entry";
import {
  apiContext,
  configContext,
  formattersContext,
  internationalizationContext,
} from "../../../data/context";
import "../../../components/ha-date-input";
import type { HaDateInput } from "../../../components/ha-date-input";
import "../../../components/ha-time-input";
import type { HaTimeInput } from "../../../components/ha-time-input";
import {
  setDateTimeValue,
  setInitialDateTimeValue,
} from "../../../data/datetime";
import { UNAVAILABLE, UNKNOWN } from "../../../data/entity/entity";
import type {
  HomeAssistantApi,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
  ValueChangedEvent,
} from "../../../types";
import "../components/hui-generic-entity-row";
import { createEntityNotFoundWarning } from "../components/hui-warning";
import type { EntityConfig, LovelaceRow } from "./types";

@customElement("hui-datetime-entity-row")
class HuiInputDatetimeEntityRow extends LitElement implements LovelaceRow {
  @state() private _config?: EntityConfig;

  @state()
  @consumeEntityState({ entityIdPath: ["_config", "entity"] })
  private _stateObj?: HassEntityState | null;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({
    context: formattersContext,
    subscribe: true,
    transform: ({ formatEntityName }) => formatEntityName,
  })
  private _formatEntityName!: HomeAssistantFormatters["formatEntityName"];

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: ({ config }) => config,
  })
  private _hassConfig!: HassConfig;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @query("ha-date-input") private _dateInput?: HaDateInput;

  @query("ha-time-input") private _timeInput?: HaTimeInput;

  private get _timeZone(): string {
    return resolveTimeZone(
      this._i18n.locale.time_zone,
      this._hassConfig.time_zone
    );
  }

  public setConfig(config: EntityConfig): void {
    if (!config) {
      throw new Error("Invalid configuration");
    }
    this._config = config;
  }

  protected render(): TemplateResult | typeof nothing {
    if (!this._config) {
      return nothing;
    }

    const stateObj = this._stateObj;

    if (!stateObj) {
      return html`
        <hui-warning>
          ${createEntityNotFoundWarning(this._i18n.localize, this._hassConfig)}
        </hui-warning>
      `;
    }

    const unavailable = stateObj.state === UNAVAILABLE;

    const dateObj =
      stateObj.state === UNAVAILABLE || stateObj.state === UNKNOWN
        ? undefined
        : toZonedDate(stateObj.state, this._timeZone);
    const time = dateObj ? format(dateObj, "HH:mm:ss") : undefined;
    const date = dateObj ? format(dateObj, "yyyy-MM-dd") : undefined;

    const name = this._formatEntityName(stateObj, this._config.name);

    return html`
      <hui-generic-entity-row
        .stateObj=${stateObj}
        .config=${this._config}
        hide-name
      >
        <div>
          <ha-date-input
            .label=${name}
            .locale=${this._i18n.locale}
            .value=${date}
            .disabled=${unavailable}
            @value-changed=${this._dateChanged}
          >
          </ha-date-input>
          <ha-time-input
            .value=${time}
            .accessibleLabel=${name}
            .disabled=${unavailable}
            .locale=${this._i18n.locale}
            @value-changed=${this._timeChanged}
            @click=${this._stopEventPropagation}
          ></ha-time-input>
        </div>
      </hui-generic-entity-row>
    `;
  }

  private _stopEventPropagation(ev: Event): void {
    ev.stopPropagation();
  }

  private _timeChanged(ev: ValueChangedEvent<string>): void {
    if (ev.detail.value) {
      const stateObj = this._stateObj!;
      if (stateObj.state === UNKNOWN) {
        this._setInitialValue();
        return;
      }
      const dateObj = toZonedDate(stateObj.state, this._timeZone);
      const newTime = ev.detail.value.split(":").map(Number);
      dateObj.setHours(newTime[0], newTime[1], newTime[2]);

      setDateTimeValue(this._api.callService, stateObj.entity_id, dateObj);
    }
  }

  private _dateChanged(ev: ValueChangedEvent<string>): void {
    if (ev.detail.value) {
      const stateObj = this._stateObj!;
      if (stateObj.state === UNKNOWN) {
        this._setInitialValue();
        return;
      }
      const dateObj = toZonedDate(stateObj.state, this._timeZone);
      const newDate = ev.detail.value.split("-").map(Number);
      dateObj.setFullYear(newDate[0], newDate[1] - 1, newDate[2]);

      setDateTimeValue(this._api.callService, stateObj.entity_id, dateObj);
    }
  }

  private _setInitialValue(): void {
    setInitialDateTimeValue(
      this._api.callService,
      this._stateObj!.entity_id,
      this._dateInput?.value,
      this._timeInput?.value,
      this._timeZone
    );
  }

  static styles = css`
    ha-time-input {
      margin-left: 4px;
      margin-inline-start: 4px;
      margin-inline-end: initial;
      direction: var(--direction);
    }
    div {
      display: flex;
      justify-content: flex-end;
      width: 100%;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-datetime-entity-row": HuiInputDatetimeEntityRow;
  }
}
