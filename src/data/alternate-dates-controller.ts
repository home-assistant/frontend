import type { UnsubscribeFunc } from "home-assistant-js-websocket";
import type { ReactiveController, ReactiveControllerHost } from "lit";
import type { HomeAssistant } from "../types";
import type {
  AlternateCalendar,
  AlternateDate,
  AlternateDates,
} from "./calendar";
import {
  alternateDateRange,
  fetchAlternateDates,
  subscribeAlternateCalendars,
} from "./calendar";

/**
 * Reactive controller that follows the alternate calendars registered in core
 * and loads their dates for the visible range of the calendar panel.
 */
export class AlternateDatesController implements ReactiveController {
  /** Alternate calendars registered in core. */
  public calendars: AlternateCalendar[] = [];

  /** Dates of the enabled calendars for the current range. */
  public dates: AlternateDates = {};

  private _host: ReactiveControllerHost;

  private _hass?: HomeAssistant;

  private _deselected: string[] = [];

  private _range?: { start: string; end: string };

  private _loadedKey?: string;

  private _request = 0;

  private _disconnected = false;

  /** Bumped on disconnect, so callbacks of an older subscription do nothing. */
  private _generation = 0;

  constructor(host: ReactiveControllerHost) {
    this._host = host;
    host.addController(this);
  }

  hostConnected(): void {
    this._disconnected = false;
  }

  hostDisconnected(): void {
    this._disconnected = true;
    this._generation++;
    this._request++;
    this._loadedKey = undefined;
  }

  /** Calendars whose dates are shown: all but the ones the user turned off. */
  public get enabledIds(): string[] {
    return this.calendars
      .map((calendar) => calendar.calendar_id)
      .filter((id) => !this._deselected.includes(id));
  }

  /**
   * Follow the registered calendars. Never rejects: without core support the
   * list stays empty.
   */
  public async subscribe(hass: HomeAssistant): Promise<UnsubscribeFunc> {
    this._hass = hass;
    const generation = this._generation;
    try {
      return await subscribeAlternateCalendars(hass.connection, (calendars) => {
        if (generation !== this._generation) {
          return;
        }
        this.calendars = calendars;
        this._host.requestUpdate();
        // A push also follows a provider reload, e.g. a changed day offset.
        this._load(true);
      });
    } catch (_err) {
      if (generation === this._generation) {
        this.calendars = [];
        this._host.requestUpdate();
      }
      return () => undefined;
    }
  }

  /** Set the calendar ids the user turned off. */
  public setDeselected(ids: string[]): void {
    this._deselected = ids;
    this._load(false);
  }

  /** Set the visible range: its start and exclusive end. */
  public setRange(start: Date, end: Date, timeZone: string): void {
    this._range = alternateDateRange(start, end, timeZone);
    this._load(false);
  }

  /**
   * Dates of one day, also outside the loaded range, such as the start of an
   * event that began before the visible days. Never rejects.
   */
  public datesForDay = async (day: string): Promise<AlternateDate[]> => {
    if (day in this.dates) {
      return this.dates[day];
    }
    const ids = this.enabledIds;
    if (!this._hass || !ids.length) {
      return [];
    }
    try {
      return (await fetchAlternateDates(this._hass, day, day, ids))[day] ?? [];
    } catch (_err) {
      return [];
    }
  };

  /** Load the dates again, e.g. from the panel's refresh button. */
  public refresh(): void {
    this._load(true);
  }

  private async _load(force: boolean): Promise<void> {
    if (this._disconnected) {
      return;
    }
    const ids = this.enabledIds;
    if (!this._hass || !this._range || !ids.length) {
      this._request++;
      this._loadedKey = undefined;
      if (Object.keys(this.dates).length) {
        this.dates = {};
        this._host.requestUpdate();
      }
      return;
    }
    const { start, end } = this._range;
    const key = `${start}/${end}/${ids.join(",")}`;
    if (!force && key === this._loadedKey) {
      return;
    }
    this._loadedKey = key;
    const request = ++this._request;
    let dates: AlternateDates;
    try {
      dates = await fetchAlternateDates(this._hass, start, end, ids);
    } catch (_err) {
      dates = {};
    }
    if (request !== this._request) {
      return;
    }
    this.dates = dates;
    this._host.requestUpdate();
  }
}
