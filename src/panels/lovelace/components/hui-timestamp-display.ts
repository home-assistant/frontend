import type { HassConfig } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import {
  formatDate,
  formatDateNumeric,
} from "../../../common/datetime/format_date";
import {
  formatDateTime,
  formatDateTimeNumeric,
  formatDateTimeWithSeconds,
} from "../../../common/datetime/format_date_time";
import {
  formatTime,
  formatTimeWithSeconds,
} from "../../../common/datetime/format_time";
import {
  nextRelativeDateChange,
  relativeDate,
  relativeTime,
} from "../../../common/datetime/relative_time";
import { capitalizeFirstLetter } from "../../../common/string/capitalize-first-letter";
import { transform } from "../../../common/decorators/transform";
import {
  configContext,
  internationalizationContext,
} from "../../../data/context";
import type { FrontendLocaleData } from "../../../data/translation";
import { TimeZone } from "../../../data/translation";
import type {
  HomeAssistantConfig,
  HomeAssistantInternationalization,
} from "../../../types";
import type { LocalizeFunc } from "../../../common/translations/localize";
import type { TimestampRenderingFormat } from "./types";
import { uid } from "../../../common/util/uid";
import "../../../components/ha-tooltip";

const FORMATS: Record<
  string,
  Record<
    string,
    (ts: Date, lang: FrontendLocaleData, config: HassConfig) => string
  >
> = {
  date: {
    default: formatDate,
    short: formatDateNumeric,
  },
  datetime: {
    default: formatDateTime,
    short: formatDateTimeNumeric,
  },
  time: {
    default: formatTime,
    long: formatTimeWithSeconds,
  },
};
const INTERVAL_FORMAT = ["relative", "total"];
// Longest wait before a relative date is checked again, so a change of the
// system clock is noticed
const MAX_DATE_TIMEOUT = 60 * 60 * 1000;

@customElement("hui-timestamp-display")
class HuiTimestampDisplay extends LitElement {
  @property({ attribute: false }) public ts?: Date;

  @property() public format?: TimestampRenderingFormat;

  @property({ type: Boolean, attribute: "date-only" }) public dateOnly = false;

  @property({ type: Boolean }) public capitalize = false;

  @property({ type: Boolean }) public tooltip = false;

  @state() private _relative?: string;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  @transform<HomeAssistantInternationalization, FrontendLocaleData>({
    transformer: ({ locale }) => locale,
  })
  private _locale!: FrontendLocaleData;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  @transform<HomeAssistantInternationalization, LocalizeFunc>({
    transformer: ({ localize }) => localize,
  })
  private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: ({ config }) => config,
  })
  private _config!: HassConfig;

  private _connected?: boolean;

  private _interval?: number;

  private _timeout?: number;

  private _uid = "timestamp-display-" + uid();

  public connectedCallback(): void {
    super.connectedCallback();
    this._connected = true;
    this._startInterval();
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._connected = false;
    this._clearInterval();
  }

  protected render() {
    if (!this.ts || !this._localize) {
      return nothing;
    }

    if (isNaN(this.ts.getTime())) {
      return html`${this._localize(
        "ui.panel.lovelace.components.timestamp-display.invalid"
      )}`;
    }

    const format = this._format;
    const formatType = this._formatType;
    const locale = this.dateOnly
      ? { ...this._locale, time_zone: TimeZone.server }
      : this._locale;
    const config = this.dateOnly
      ? { ...this._config, time_zone: "UTC" }
      : this._config;

    if (INTERVAL_FORMAT.includes(formatType)) {
      const relative = this._isRelativeDate
        ? this._computeRelative()
        : this._relative;
      if (this.tooltip) {
        return html`
          <ha-tooltip for=${this._uid} placement="right">
            ${formatDateTimeWithSeconds(this.ts, this._locale, this._config)}
          </ha-tooltip>
          <span id=${this._uid}> ${relative} </span>
        `;
      }
      return html` ${relative} `;
    }
    if (formatType in FORMATS) {
      const style =
        typeof format === "string"
          ? "default"
          : format.style && format.style in FORMATS[formatType]
            ? format.style
            : "default";
      const formatted = FORMATS[formatType][style](this.ts, locale, config);
      if (this.tooltip) {
        return html`
          <ha-tooltip for=${this._uid} placement="right">
            ${formatDateTimeWithSeconds(this.ts, this._locale, this._config)}
          </ha-tooltip>
          <span id=${this._uid}> ${formatted} </span>
        `;
      }
      return html` ${formatted} `;
    }
    return html`${this._localize(
      "ui.panel.lovelace.components.timestamp-display.invalid_format"
    )}`;
  }

  protected updated(changedProperties: PropertyValues<this>): void {
    super.updated(changedProperties);
    if (!this._connected) {
      return;
    }
    // A relative date is computed while rendering, so only its timeout has to
    // follow: the next midnight moves with the time zone of the profile.
    if (
      this._isRelativeDate ||
      changedProperties.has("format") ||
      changedProperties.has("dateOnly")
    ) {
      this._startInterval();
    }
  }

  private get _format(): TimestampRenderingFormat {
    if (this.dateOnly) {
      const type =
        typeof this.format === "string" ? this.format : this.format?.type;
      return type === "date" || type === "relative"
        ? this.format!
        : { type: "date", style: "short" };
    }
    return this.format || "relative";
  }

  private get _formatType(): string {
    const format = this._format;
    return typeof format === "string" ? format : format.type;
  }

  private get _isRelativeDate(): boolean {
    return this.dateOnly && this._formatType === "relative";
  }

  private _startInterval(): void {
    this._clearInterval();
    if (!this._connected || !INTERVAL_FORMAT.includes(this._formatType)) {
      return;
    }
    if (this._isRelativeDate) {
      // A relative date only changes at midnight. Rendering computes it, and
      // the update that follows sets the next timeout.
      if (this._locale && this._config) {
        const delay =
          nextRelativeDateChange(this._locale, this._config).getTime() -
          Date.now();
        this._timeout = window.setTimeout(
          () => this.requestUpdate(),
          Math.min(delay, MAX_DATE_TIMEOUT)
        );
      }
      return;
    }
    this._updateRelative();
    this._interval = window.setInterval(() => this._updateRelative(), 1000);
  }

  private _clearInterval(): void {
    if (this._interval) {
      clearInterval(this._interval);
      this._interval = undefined;
    }
    if (this._timeout) {
      clearTimeout(this._timeout);
      this._timeout = undefined;
    }
  }

  private _updateRelative(): void {
    this._relative = this._computeRelative() ?? this._relative;
  }

  private _computeRelative(): string | undefined {
    if (!this.ts || !this._locale) {
      return undefined;
    }
    const style =
      typeof this._format === "object" ? this._format.style : undefined;
    const relative =
      this._formatType === "relative"
        ? this.dateOnly
          ? relativeDate(this.ts, this._locale, this._config, undefined, style)
          : relativeTime(this.ts, this._locale, undefined, undefined, style)
        : relativeTime(new Date(), this._locale, this.ts, false, style);

    return this.capitalize ? capitalizeFirstLetter(relative) : relative;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-timestamp-display": HuiTimestampDisplay;
  }
}
