import { format } from "date-fns";
import type { HassEntityState } from "home-assistant-js-websocket";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { resolveTimeZone } from "../../../common/datetime/resolve-time-zone";
import { toZonedDate } from "../../../common/datetime/to-zoned-date";
import { consume } from "../../../common/decorators/consume";
import "../../../components/ha-date-input";
import type { HaDateInput } from "../../../components/ha-date-input";
import "../../../components/ha-time-input";
import type { HaTimeInput } from "../../../components/ha-time-input";
import {
  apiContext,
  configContext,
  internationalizationContext,
} from "../../../data/context";
import {
  setDateTimeValue,
  setInitialDateTimeValue,
} from "../../../data/datetime";
import { UNAVAILABLE, UNKNOWN } from "../../../data/entity/entity";
import type { FrontendLocaleData } from "../../../data/translation";
import type { HomeAssistantApi, ValueChangedEvent } from "../../../types";

@customElement("more-info-datetime")
class MoreInfoDatetime extends LitElement {
  @property({ attribute: false }) public stateObj?: HassEntityState;

  @state()
  @consume({
    context: internationalizationContext,
    subscribe: true,
    transform: ({ locale }) => locale,
  })
  private _locale!: FrontendLocaleData;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: ({ config }) => config.time_zone,
  })
  private _serverTimeZone!: string;

  @state()
  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @query("ha-date-input") private _dateInput?: HaDateInput;

  @query("ha-time-input") private _timeInput?: HaTimeInput;

  private get _timeZone(): string {
    return resolveTimeZone(this._locale.time_zone, this._serverTimeZone);
  }

  protected render() {
    if (!this.stateObj || this.stateObj.state === UNAVAILABLE) {
      return nothing;
    }

    const dateObj =
      this.stateObj.state === UNKNOWN
        ? undefined
        : toZonedDate(this.stateObj.state, this._timeZone);
    const time = dateObj ? format(dateObj, "HH:mm:ss") : undefined;
    const date = dateObj ? format(dateObj, "yyyy-MM-dd") : undefined;

    return html`<ha-date-input
        .locale=${this._locale}
        .value=${date}
        @value-changed=${this._dateChanged}
      >
      </ha-date-input>
      <ha-time-input
        .value=${time}
        .locale=${this._locale}
        @value-changed=${this._timeChanged}
        @click=${this._stopEventPropagation}
      ></ha-time-input>`;
  }

  private _stopEventPropagation(ev: Event): void {
    ev.stopPropagation();
  }

  private _timeChanged(ev: ValueChangedEvent<string>): void {
    if (ev.detail.value) {
      if (this.stateObj!.state === UNKNOWN) {
        this._setInitialValue();
        return;
      }
      const dateObj = toZonedDate(this.stateObj!.state, this._timeZone);
      const newTime = ev.detail.value.split(":").map(Number);
      dateObj.setHours(newTime[0], newTime[1], newTime[2]);

      setDateTimeValue(
        this._api.callService,
        this.stateObj!.entity_id,
        dateObj
      );
    }
  }

  private _dateChanged(ev: ValueChangedEvent<string>): void {
    if (ev.detail.value) {
      if (this.stateObj!.state === UNKNOWN) {
        this._setInitialValue();
        return;
      }
      const dateObj = toZonedDate(this.stateObj!.state, this._timeZone);
      const newDate = ev.detail.value.split("-").map(Number);
      dateObj.setFullYear(newDate[0], newDate[1] - 1, newDate[2]);

      setDateTimeValue(
        this._api.callService,
        this.stateObj!.entity_id,
        dateObj
      );
    }
  }

  private _setInitialValue(): void {
    setInitialDateTimeValue(
      this._api.callService,
      this.stateObj!.entity_id,
      this._dateInput?.value,
      this._timeInput?.value,
      this._timeZone
    );
  }

  static styles = css`
    :host {
      display: flex;
      align-items: center;
      justify-content: flex-end;
    }
    ha-date-input + ha-time-input {
      margin-left: var(--ha-space-1);
      margin-inline-start: var(--ha-space-1);
      margin-inline-end: initial;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "more-info-datetime": MoreInfoDatetime;
  }
}
