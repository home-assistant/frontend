import type { ContextType } from "@lit/context";
import { formatISO9075 } from "date-fns";
import type { HassConfig, HassEntityState } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { formatDateTime } from "../../../../common/datetime/format_date_time";
import { consume } from "../../../../common/decorators/consume";
import {
  consumeEntityRegistryEntry,
  consumeEntityStates,
} from "../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../common/decorators/transform";
import { fireEvent } from "../../../../common/dom/fire_event";
import { formatNumberWithUnit } from "../../../../common/number/format_number";
import "../../../../components/ha-spinner";
import "../../../../components/ha-dialog-footer";
import "../../../../components/ha-dialog";
import "../../../../components/ha-button";
import "../../../../components/ha-icon-next";
import "../../../../components/ha-selector/ha-selector-datetime";
import "../../../../components/ha-selector/ha-selector-number";
import "../../../../components/item/ha-list-item-button";
import "../../../../components/list/ha-list-base";
import {
  apiContext,
  configContext,
  internationalizationContext,
} from "../../../../data/context";
import type { EntityRegistryDisplayEntry } from "../../../../data/entity/entity_registry";
import type { StatisticValue } from "../../../../data/recorder";
import {
  adjustStatisticsSum,
  fetchStatistics,
  getDisplayUnit,
} from "../../../../data/recorder";
import type {
  DateTimeSelector,
  NumberSelector,
} from "../../../../data/selector";
import { showAlertDialog } from "../../../../dialogs/generic/show-dialog-box";
import { DirtyStateProviderMixin } from "../../../../mixins/dirty-state-provider-mixin";
import { haStyle, haStyleDialog } from "../../../../resources/styles";
import type { HomeAssistantConfig } from "../../../../types";
import { showToast } from "../../../../util/toast";
import type { DialogStatisticsAdjustSumParams } from "./show-dialog-statistics-adjust-sum";

interface CombinedStat {
  hour: StatisticValue | null;
  fiveMin: StatisticValue[];
}

interface FetchedStats {
  hour: StatisticValue[];
  fiveMin: StatisticValue[];
}

interface AdjustState {
  amount: number | undefined;
}

@customElement("dialog-statistics-adjust-sum")
export class DialogStatisticsFixUnsupportedUnitMetadata extends DirtyStateProviderMixin<AdjustState>()(
  LitElement
) {
  @state() private _params?: DialogStatisticsAdjustSumParams;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: (value) => value?.config,
  })
  private _hassConfig!: HassConfig;

  @state()
  @consumeEntityStates({
    entityIdPath: ["_params", "statistic", "statistic_id"],
  })
  private _stateObjs?: Record<string, HassEntityState>;

  @state()
  @consumeEntityRegistryEntry({
    entityIdPath: ["_params", "statistic", "statistic_id"],
  })
  private _entry?: EntityRegistryDisplayEntry;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _open = false;

  @state() private _busy = false;

  @state() private _moment?: string;

  @state() private _stats5min?: StatisticValue[];

  @state() private _statsHour?: StatisticValue[];

  @state() private _chosenStat?: StatisticValue;

  @state() private _amount?: number;

  private _showingOutliers = false;

  // Adjustments made while the dialog is open, keyed by period. The recorder
  // processes adjustments asynchronously, so a fetch right after adjusting can
  // still return the old values.
  private _adjustedChanges = new Map<string, number>();

  // Incremented for every fetch, so results of outdated fetches are ignored
  private _fetchId = 0;

  private _dateTimeSelector: DateTimeSelector = {
    datetime: {},
  };

  private _amountSelector = memoizeOne(
    (
      unit_of_measurement: string | undefined,
      precision: number
    ): NumberSelector => ({
      number: {
        step: 10 ** -precision,
        unit_of_measurement,
        mode: "box",
      },
    })
  );

  public showDialog(params: DialogStatisticsAdjustSumParams): void {
    this._params = params;
    this._open = true;
    // moment is in format YYYY-MM-DD HH:mm:ss because of selector
    // Here we create a date with minutes set to %5
    const now = new Date();
    now.setMinutes(now.getMinutes() - (now.getMinutes() % 5), 0);
    this._moment = formatISO9075(now);
    this._showingOutliers = false;
    this._adjustedChanges.clear();
  }

  protected willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    // Contexts are not there yet in showDialog() when the dialog first opens.
    if (changedProps.has("_params") && this._params) {
      this._refreshStats();
    }
  }

  private get _precision(): number {
    return Math.max(this._entry?.display_precision ?? 0, 2);
  }

  public closeDialog(): void {
    this._open = false;
  }

  private _dialogClosed(): void {
    this._open = false;
    this._params = undefined;
    this._moment = undefined;
    this._stats5min = undefined;
    this._statsHour = undefined;
    this._amount = undefined;
    this._chosenStat = undefined;
    this._initDirtyTracking({ type: "deep" }, { amount: undefined });
    this._busy = false;
    this._showingOutliers = false;
    this._adjustedChanges.clear();
    this._fetchId++;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  protected render() {
    if (!this._params) {
      return nothing;
    }

    let content: TemplateResult;
    let footer: TemplateResult;

    if (!this._chosenStat) {
      content = this._renderPickStatistic();
      footer = html`
        <ha-button
          slot="secondaryAction"
          appearance="plain"
          @click=${this._showOutliers}
        >
          ${this._i18n.localize(
            "ui.panel.config.tools.tabs.statistics.fix_issue.adjust_sum.outliers"
          )}
        </ha-button>
        <ha-button slot="primaryAction" data-dialog="close">
          ${this._i18n.localize("ui.common.close")}
        </ha-button>
      `;
    } else {
      content = this._renderAdjustStat();
      footer = html`
        <ha-button
          slot="secondaryAction"
          .disabled=${this._busy}
          @click=${this._clearChosenStatistic}
          appearance="plain"
        >
          ${this._i18n.localize("ui.common.back")}</ha-button
        >
        <ha-button
          slot="primaryAction"
          .disabled=${this._busy || !this.isDirtyState}
          @click=${this._fixIssue}
        >
          ${this._i18n.localize(
            "ui.panel.config.tools.tabs.statistics.fix_issue.adjust_sum.adjust"
          )}</ha-button
        >
      `;
    }

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${this._i18n.localize(
          "ui.panel.config.tools.tabs.statistics.fix_issue.adjust_sum.title"
        )}
        .preventScrimClose=${this.isDirtyState}
        @closed=${this._dialogClosed}
      >
        ${content}
        <ha-dialog-footer slot="footer">${footer}</ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _renderPickStatistic() {
    let stats: TemplateResult;

    if (!this._stats5min || !this._statsHour) {
      stats = html`<ha-spinner></ha-spinner>`;
    } else if (this._statsHour.length < 1 && this._stats5min.length < 1) {
      stats = html`<p>
        ${this._i18n.localize(
          "ui.panel.config.tools.tabs.statistics.fix_issue.adjust_sum.no_statistics_found"
        )}
      </p>`;
    } else {
      const data =
        this._stats5min.length >= 1 ? this._stats5min : this._statsHour;
      const unit = getDisplayUnit(
        this._stateObjs ?? {},
        this._params!.statistic.statistic_id,
        this._params!.statistic
      );
      const rows: TemplateResult[] = [];
      for (const stat of data) {
        const digits = this._fractionDigits(stat.change);
        const change = formatNumberWithUnit(
          stat.change!,
          unit,
          this._i18n.locale,
          {
            minimumFractionDigits: digits,
            maximumFractionDigits: digits,
          }
        );
        rows.push(html`
          <ha-list-item-button
            .headline=${change}
            .supportingText=${formatDateTime(
              new Date(stat.start),
              this._i18n.locale,
              this._hassConfig
            )}
            .stat=${stat}
            @click=${this._setChosenStatistic}
          >
            <ha-icon-next slot="end"></ha-icon-next>
          </ha-list-item-button>
        `);
      }
      stats = html`<ha-list-base
        aria-label=${this._i18n.localize(
          "ui.panel.config.tools.tabs.statistics.fix_issue.adjust_sum.statistic_values"
        )}
        >${rows}</ha-list-base
      >`;
    }

    return html`
      <div class="text-content">
        ${this._i18n.localize(
          "ui.panel.config.tools.tabs.statistics.fix_issue.adjust_sum.info_text_1"
        )}
      </div>
      <div class="text-content">
        <b
          >${this._i18n.localize(
            "ui.panel.config.tools.tabs.statistics.fix_issue.adjust_sum.statistic"
          )}</b
        >
        ${this._params!.statistic.statistic_id}
      </div>
      <ha-selector-datetime
        .label=${this._i18n.localize(
          "ui.panel.config.tools.tabs.statistics.fix_issue.adjust_sum.pick_a_time"
        )}
        .selector=${this._dateTimeSelector}
        .value=${this._moment}
        @value-changed=${this._dateTimeSelectorChanged}
      ></ha-selector-datetime>
      <div class="stat-list">${stats}</div>
    `;
  }

  private _clearChosenStatistic() {
    this._chosenStat = undefined;
    this._initDirtyTracking({ type: "deep" }, { amount: undefined });
  }

  // Small changes get more digits, so they do not round to zero.
  private _fractionDigits(value: number | null | undefined): number {
    if (!value || Math.abs(value) >= 10 ** -this._precision) {
      return this._precision;
    }
    return Math.min(Math.ceil(-Math.log10(Math.abs(value))) + 1, 20);
  }

  private _setChosenStatistic(ev) {
    const stat = ev.currentTarget.stat;
    const multiple = 10 ** this._fractionDigits(stat.change);
    const growth = Math.round(stat.change! * multiple) / multiple;

    this._chosenStat = stat;
    this._amount = growth;
    this._initDirtyTracking({ type: "deep" }, { amount: growth });
  }

  private _dateTimeSelectorChanged(ev) {
    this._moment = ev.detail.value;
    this._showingOutliers = false;
    this._refreshStats();
  }

  private _showOutliers() {
    this._showingOutliers = true;
    this._refreshStats();
  }

  private async _refreshStats(): Promise<void> {
    const fetchId = ++this._fetchId;
    this._stats5min = undefined;
    this._statsHour = undefined;
    try {
      const stats = this._showingOutliers
        ? await this._fetchOutliers()
        : await this._fetchStats();
      if (fetchId !== this._fetchId) {
        return;
      }
      this._statsHour = stats.hour;
      this._stats5min = stats.fiveMin;
    } catch (err: any) {
      if (fetchId !== this._fetchId) {
        return;
      }
      this._stats5min = [];
      this._statsHour = [];
      showAlertDialog(this, {
        text: this._i18n.localize(
          "ui.panel.config.tools.tabs.statistics.fix_issue.adjust_sum.error_loading_statistics",
          { message: err.message || err }
        ),
      });
    }
  }

  private _applyAdjustedChanges(stats: StatisticValue[]): StatisticValue[] {
    if (!this._adjustedChanges.size) {
      return stats;
    }
    return stats.map((stat) => {
      const change = this._adjustedChanges.get(`${stat.start}-${stat.end}`);
      return change === undefined ? stat : { ...stat, change };
    });
  }

  private _renderAdjustStat() {
    const unit = getDisplayUnit(
      this._stateObjs ?? {},
      this._params!.statistic.statistic_id,
      this._params!.statistic
    );
    return html`
      <div class="text-content">
        <b
          >${this._i18n.localize(
            "ui.panel.config.tools.tabs.statistics.fix_issue.adjust_sum.statistic"
          )}</b
        >
        ${this._params!.statistic.statistic_id}
      </div>

      <div class="table-row">
        <span
          >${this._i18n.localize(
            "ui.panel.config.tools.tabs.statistics.fix_issue.adjust_sum.start"
          )}</span
        >
        <span
          >${formatDateTime(
            new Date(this._chosenStat!.start),
            this._i18n.locale,
            this._hassConfig
          )}</span
        >
      </div>

      <div class="table-row">
        <span
          >${this._i18n.localize(
            "ui.panel.config.tools.tabs.statistics.fix_issue.adjust_sum.end"
          )}</span
        >
        <span
          >${formatDateTime(
            new Date(this._chosenStat!.end),
            this._i18n.locale,
            this._hassConfig
          )}</span
        >
      </div>

      <ha-selector-number
        .label=${this._i18n.localize(
          "ui.panel.config.tools.tabs.statistics.fix_issue.adjust_sum.new_value"
        )}
        .selector=${this._amountSelector(
          unit || undefined,
          this._fractionDigits(this._chosenStat!.change)
        )}
        .value=${this._amount}
        .disabled=${this._busy}
        @value-changed=${this._amountChanged}
      ></ha-selector-number>
    `;
  }

  private _amountChanged(ev) {
    this._amount = ev.detail.value;
    this._updateDirtyState({ amount: this._amount });
  }

  private async _fetchStats(): Promise<FetchedStats> {
    const statId = this._params!.statistic.statistic_id;

    // moment is in format YYYY-MM-DD HH:mm:ss because of selector
    // Here we convert it to an ISO string.
    const moment = new Date(this._moment!.replace(" ", "T"));

    // Search 2 hours before and 3 hours after chosen time
    const hourStatStart = new Date(moment.getTime());
    hourStatStart.setTime(hourStatStart.getTime() - 2 * 3600 * 1000);
    const hourStatEnd = new Date(moment.getTime());
    hourStatEnd.setTime(hourStatEnd.getTime() + 3 * 3600 * 1000);

    const statsHourData = await fetchStatistics(
      this._api.callWS,
      hourStatStart,
      hourStatEnd,
      [statId],
      "hour"
    );
    const statsHour =
      statId in statsHourData
        ? this._applyAdjustedChanges(statsHourData[statId].slice(0, 5))
        : [];

    // Can't have 5 min data if no hourly data
    if (statsHour.length === 0) {
      return { hour: [], fiveMin: [] };
    }

    // Search 10 minutes before and 15 minutes after chosen time
    const minStatStart = new Date(moment.getTime());
    minStatStart.setTime(minStatStart.getTime() - 10 * 60 * 1000);
    const minStatEnd = new Date(moment.getTime());
    minStatEnd.setTime(minStatEnd.getTime() + 15 * 60 * 1000);

    const stats5MinData = await fetchStatistics(
      this._api.callWS,
      minStatStart,
      minStatEnd,
      [statId],
      "5minute"
    );

    return {
      hour: statsHour,
      fiveMin:
        statId in stats5MinData
          ? this._applyAdjustedChanges(stats5MinData[statId].slice(0, 5))
          : [],
    };
  }

  private async _fetchOutliers(): Promise<FetchedStats> {
    const statId = this._params!.statistic.statistic_id;

    // Get all the data
    const start = new Date(0);
    const end = new Date();

    const statsHourData = await fetchStatistics(
      this._api.callWS,
      start,
      end,
      [statId],
      "hour"
    );

    const statsHour =
      statId in statsHourData
        ? this._applyAdjustedChanges(statsHourData[statId])
        : [];
    if (statsHour.length === 0) {
      return { hour: [], fiveMin: [] };
    }

    const stats5MinData = await fetchStatistics(
      this._api.callWS,
      start,
      end,
      [statId],
      "5minute"
    );

    const stats5Min =
      statId in stats5MinData
        ? this._applyAdjustedChanges(stats5MinData[statId])
        : [];
    // First datapoint of 5 minute data in the history is always junk since it counts the entire sum
    // as the change, which we don't want here.
    stats5Min.shift();

    const combinedStatsData: CombinedStat[] = [];
    statsHour.forEach((s) => {
      combinedStatsData.push({ hour: s, fiveMin: [] });
    });

    const lasthour: CombinedStat = { hour: null, fiveMin: [] };

    let i = 0;
    stats5Min.forEach((s) => {
      let matched = false;
      for (i; i < combinedStatsData.length; i++) {
        const hour = combinedStatsData[i].hour;
        if (hour && s.start >= hour.start && s.end <= hour.end) {
          combinedStatsData[i].fiveMin.push(s);
          matched = true;
          break;
        }
      }
      if (!matched) {
        lasthour.fiveMin.push(s);
      }
    });

    combinedStatsData.push(lasthour);

    let statsOutliers: StatisticValue[] = [];
    let min = 0;
    const numOutliers = 10;

    // Track the top 10 values.
    const addOutlier = (s) => {
      const val = Math.abs(s.change ?? 0);
      if (statsOutliers.length < numOutliers || val > min) {
        statsOutliers.push(s);
        statsOutliers = statsOutliers.sort(
          (a, b) => Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0)
        );
        statsOutliers = statsOutliers.slice(0, numOutliers);
        min = statsOutliers[statsOutliers.length - 1].change ?? 0;
      }
    };

    // If an hour has incomplete five minute data, add the hour value
    // Otherwise, add the 5 minute values and ignore the hour value
    combinedStatsData.forEach((c) => {
      if (c.fiveMin.length !== 12 && c.hour) {
        addOutlier(c.hour);
      } else {
        c.fiveMin.forEach((s) => {
          addOutlier(s);
        });
      }
    });

    // Outliers are a possible mix of hour/5minute data, but the distinction
    // is not relevant here, as long as only one array is populated.
    return { hour: statsOutliers, fiveMin: [] };
  }

  private async _fixIssue(): Promise<void> {
    const params = this._params!;
    const chosenStat = this._chosenStat!;
    const amount = this._amount!;
    const unit = getDisplayUnit(
      this._stateObjs ?? {},
      params.statistic.statistic_id,
      params.statistic
    );
    this._busy = true;
    try {
      await adjustStatisticsSum(
        this._api.callWS,
        params.statistic.statistic_id,
        chosenStat.start,
        // The shown value is rounded, so compare with the stored value.
        amount - chosenStat.change!,
        unit || null
      );
    } catch (err: any) {
      // Report the error even if the dialog was closed or reopened while
      // adjusting, but leave the state of a newer invocation alone
      if (this._params === params) {
        this._busy = false;
      }
      showAlertDialog(this, {
        text: this._i18n.localize(
          "ui.panel.config.tools.tabs.statistics.fix_issue.adjust_sum.error_sum_adjusted",
          { message: err.message || err }
        ),
      });
      return;
    }
    showToast(this, {
      message: this._i18n.localize(
        "ui.panel.config.tools.tabs.statistics.fix_issue.adjust_sum.sum_adjusted"
      ),
    });
    // The dialog was closed or reopened while adjusting
    if (this._params !== params) {
      return;
    }
    this._adjustedChanges.set(`${chosenStat.start}-${chosenStat.end}`, amount);
    this._busy = false;
    this._clearChosenStatistic();
    this._refreshStats();
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      haStyleDialog,
      css`
        .text-content,
        ha-selector-datetime,
        ha-selector-number {
          margin-bottom: var(--ha-space-5);
        }
        ha-list-base {
          margin: 0 -24px;
        }
        ha-list-item-button {
          --ha-row-item-padding-inline: var(--ha-space-6);
        }
        ha-list-item-button ha-icon-next {
          color: var(--secondary-text-color);
        }
        .table-row {
          display: flex;
          justify-content: space-between;
          margin-bottom: var(--ha-space-5);
        }
        .stat-list {
          margin-top: var(--ha-space-2);
          min-height: 360px;
          display: flex;
          flex-direction: column;
        }
        .stat-list ha-spinner {
          margin: 0 auto;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-statistics-adjust-sum": DialogStatisticsFixUnsupportedUnitMetadata;
  }
}
