import { mdiLightbulbOnOutline } from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { UnsubscribeFunc } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { repeat } from "lit/directives/repeat";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { HASSDomCurrentTargetEvent } from "../../../../common/dom/fire_event";
import { consumeEntityStates } from "../../../../common/decorators/consume-context-entry";
import { computeAreaName } from "../../../../common/entity/compute_area_name";
import { getEntityAreaId } from "../../../../common/entity/context/get_entity_context";
import { createEnergyEditorQueryString } from "../../../../common/url/energy-editor-query-params";
import "../../../../components/ha-alert";
import "../../../../components/ha-button";
import "../../../../components/ha-card";
import "../../../../components/ha-select";
import type { HaSelectSelectEvent } from "../../../../components/ha-select";
import "../../../../components/ha-svg-icon";
import {
  apiContext,
  areasContext,
  connectionContext,
  devicesContext,
  entitiesContext,
  formattersContext,
  internationalizationContext,
} from "../../../../data/context";
import type { LocalizeKeys } from "../../../../common/translations/localize";
import type { EnergyPreferences } from "../../../../data/energy";
import { ENERGY_RESOURCE_MAP } from "../../../../data/energy-resources";
import type {
  EnergyMeterSuggestion,
  EnergySuggestionSlot,
  EnergySuggestionTab,
} from "../../../../data/energy_suggestions";
import {
  computeEnergySuggestions,
  getSuggestionEditor,
  restoreDismissedSuggestion,
  updateDismissedSuggestions,
} from "../../../../data/energy_suggestions";
import {
  saveFrontendUserData,
  subscribeFrontendUserData,
} from "../../../../data/frontend";
import type { StatisticsMetaData } from "../../../../data/recorder";
import { getStatisticLabel } from "../../../../data/recorder";
import { getStatisticIds } from "../../../../data/recorder_statistic_ids";
import { showAlertDialog } from "../../../../dialogs/generic/show-dialog-box";
import { haStyle } from "../../../../resources/styles";
import type { HomeAssistant } from "../../../../types";
import { energyCardStyles } from "./styles";

const DISMISS_ALL_THRESHOLD = 3;

@customElement("ha-energy-suggestions")
export class EnergySuggestions extends LitElement {
  @property({ attribute: false })
  public preferences!: EnergyPreferences;

  /** Path of the tab, the editor pages are under it */
  @property({ attribute: false }) public listPath!: string;

  @property() public tab: EnergySuggestionTab = "electricity";

  @property({ type: Boolean, attribute: false }) public showDismissed = false;

  @state() private _statistics?: StatisticsMetaData[];

  @state() private _dismissed?: string[];

  // Dismissals not yet echoed by the subscription, so an older echo can't drop them
  @state() private _pendingDismissed: string[] = [];

  // Restores not yet echoed by the subscription
  @state() private _pendingRestored: string[] = [];

  private _reportedDismissedCount?: number;

  @state() private _slots: Record<string, EnergySuggestionSlot> = {};

  @state() private _loadFailed = false;

  @state() private _expanded = false;

  @query(".items-container .suggestion:nth-child(4) button.link")
  private _firstRevealedSuggestion?: HTMLButtonElement;

  // Read by the @consumeEntityStates decorator below.
  @state() protected _statisticIds: string[] = [];

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  // Only the loaded statistics matter, so other state changes don't recompute.
  @state()
  @consumeEntityStates({ entityIdPath: ["_statisticIds"] })
  private _states: HomeAssistant["states"] | null = {};

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities!: ContextType<typeof entitiesContext>;

  @state()
  @consume({ context: devicesContext, subscribe: true })
  private _devices!: ContextType<typeof devicesContext>;

  @state()
  @consume({ context: areasContext, subscribe: true })
  private _areas!: ContextType<typeof areasContext>;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: ContextType<typeof formattersContext>;

  private _computeSuggestions = memoizeOne(
    (
      statistics: StatisticsMetaData[],
      preferences: EnergyPreferences,
      states: HomeAssistant["states"] | null,
      tab: EnergySuggestionTab
    ) =>
      computeEnergySuggestions({
        statistics,
        preferences,
        states: states ?? {},
      }).filter((suggestion) => suggestion.tab === tab)
  );

  private _splitSuggestions = memoizeOne(
    (all: EnergyMeterSuggestion[], dismissed: string[]) => ({
      suggestions: all.filter(
        (suggestion) => !dismissed.includes(suggestion.statisticId)
      ),
      dismissedSuggestions: all.filter((suggestion) =>
        dismissed.includes(suggestion.statisticId)
      ),
    })
  );

  private _allDismissed = memoizeOne(
    (stored: string[], pending: string[], restored: string[]) =>
      [...stored, ...pending.filter((id) => !stored.includes(id))].filter(
        (id) => !restored.includes(id)
      )
  );

  private get _currentDismissed(): string[] {
    return this._allDismissed(
      this._dismissed!,
      this._pendingDismissed,
      this._pendingRestored
    );
  }

  // Kept live so a dismiss in another tab isn't overwritten by this one.
  private _unsubDismissed?: Promise<UnsubscribeFunc>;

  // Each save builds on the list the previous one stored
  private _saveQueue: Promise<unknown> = Promise.resolve();

  connectedCallback() {
    super.connectedCallback();
    this._load();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._unsubscribe();
  }

  private _unsubscribe() {
    this._unsubDismissed?.then((unsub) => unsub()).catch(() => undefined);
    this._unsubDismissed = undefined;
  }

  private async _load() {
    this._loadFailed = false;
    this._unsubDismissed ??= subscribeFrontendUserData(
      this._connection.connection,
      "energy",
      ({ value }) => {
        const dismissed = value?.dismissed_suggestions ?? [];
        this._dismissed = dismissed;
        this._pendingDismissed = this._pendingDismissed.filter(
          (id) => !dismissed.includes(id)
        );
        this._pendingRestored = this._pendingRestored.filter((id) =>
          dismissed.includes(id)
        );
      }
    );
    try {
      const [statistics] = await Promise.all([
        this._statistics ?? getStatisticIds(this._api, "sum"),
        this._unsubDismissed,
      ]);
      if (!this._statistics) {
        this._statistics = statistics;
        this._statisticIds = statistics
          .filter(
            (meta) =>
              meta.unit_class === "energy" || meta.unit_class === "volume"
          )
          .map((meta) => meta.statistic_id);
      }
    } catch (_err) {
      this._unsubscribe();
      this._loadFailed = true;
    }
  }

  protected willUpdate(changedProps: PropertyValues): void {
    super.willUpdate(changedProps);
    if (changedProps.has("tab")) {
      this._expanded = false;
    }
  }

  protected render(): TemplateResult | typeof nothing {
    if (this._loadFailed) {
      return html`
        <ha-card>
          <div class="card-content">
            <ha-alert alert-type="error">
              ${this._i18n.localize(
                "ui.panel.config.energy.suggestions.load_failed"
              )}
              <ha-button slot="action" size="s" @click=${this._load}>
                ${this._i18n.localize("ui.common.retry")}
              </ha-button>
            </ha-alert>
          </div>
        </ha-card>
      `;
    }
    if (!this._statistics || !this._dismissed) {
      return nothing;
    }
    const { suggestions, dismissedSuggestions, showDismissed } = this._view()!;
    if (!suggestions.length && !showDismissed) {
      return nothing;
    }

    const visibleSuggestions =
      !this._expanded && suggestions.length >= 6
        ? suggestions.slice(0, 3)
        : suggestions;

    return html`
      <ha-card>
        <h1 class="card-header">
          <ha-svg-icon .path=${mdiLightbulbOnOutline}></ha-svg-icon>
          ${
            suggestions.length
              ? this._i18n.localize(
                  "ui.panel.config.energy.suggestions.title",
                  {
                    count: suggestions.length,
                  }
                )
              : this._i18n.localize(
                  "ui.panel.config.energy.suggestions.dismissed_title"
                )
          }
        </h1>
        <div class="card-content">
          <div class="intro">
            <p>
              ${this._i18n.localize(
                suggestions.length
                  ? "ui.panel.config.energy.suggestions.sub"
                  : "ui.panel.config.energy.suggestions.dismissed_sub"
              )}
            </p>
            ${
              suggestions.length > DISMISS_ALL_THRESHOLD
                ? html`<ha-button
                    size="s"
                    appearance="plain"
                    variant="neutral"
                    @click=${this._dismissAll}
                    >${this._i18n.localize(
                      "ui.panel.config.energy.suggestions.dismiss_all"
                    )}</ha-button
                  >`
                : nothing
            }
          </div>
          ${
            suggestions.length
              ? html`<div class="items-container">
                  ${repeat(
                    visibleSuggestions,
                    (suggestion) => suggestion.statisticId,
                    (suggestion) => this._renderSuggestion(suggestion, false)
                  )}
                  ${
                    visibleSuggestions.length < suggestions.length
                      ? html`<ha-button
                          appearance="plain"
                          @click=${this._showMore}
                        >
                          ${this._i18n.localize(
                            "ui.panel.config.energy.suggestions.show_more",
                            {
                              count:
                                suggestions.length - visibleSuggestions.length,
                            }
                          )}
                        </ha-button>`
                      : nothing
                  }
                </div>`
              : nothing
          }
          ${
            showDismissed
              ? html`${
                    suggestions.length
                      ? html`<h3>
                          ${this._i18n.localize(
                            "ui.panel.config.energy.suggestions.dismissed"
                          )}
                        </h3>`
                      : nothing
                  }
                  <div class="items-container">
                    ${repeat(
                      dismissedSuggestions,
                      (suggestion) => suggestion.statisticId,
                      (suggestion) => this._renderSuggestion(suggestion, true)
                    )}
                  </div>`
              : nothing
          }
        </div>
      </ha-card>
    `;
  }

  private async _showMore() {
    this._expanded = true;
    await this.updateComplete;
    this._firstRevealedSuggestion?.focus();
  }

  private _renderSuggestion(
    suggestion: EnergyMeterSuggestion,
    dismissed: boolean
  ) {
    const slot = this._slotFor(suggestion);
    const label = getStatisticLabel(
      this._states ?? {},
      this._formatters.formatEntityName,
      suggestion.statisticId,
      this._statistics!.find(
        (meta) => meta.statistic_id === suggestion.statisticId
      )
    );
    const areaId = getEntityAreaId(
      suggestion.statisticId,
      this._entities,
      this._devices
    );
    const area = areaId ? this._areas[areaId] : undefined;

    return html`
      <div class="suggestion" role="group" aria-label=${label}>
        <ha-svg-icon
          .path=${ENERGY_RESOURCE_MAP[suggestion.tab].icon}
        ></ha-svg-icon>
        <div class="content">
          <button
            class="link label"
            .suggestion=${suggestion}
            @click=${this._showMoreInfo}
          >
            ${label}
          </button>
          ${
            area
              ? html`<span class="label secondary"
                  >${computeAreaName(area)}</span
                >`
              : nothing
          }
        </div>
        <div class="actions">
          ${
            suggestion.slots.length > 1
              ? html`<ha-select
                  .label=${this._i18n.localize(
                    "ui.panel.config.energy.suggestions.slot"
                  )}
                  .value=${slot}
                  .options=${suggestion.slots.map((value) => ({
                    value,
                    label: this._i18n.localize(
                      `ui.panel.config.energy.suggestions.slots.${value}` as LocalizeKeys
                    ),
                  }))}
                  .suggestion=${suggestion}
                  @selected=${this._slotSelected}
                ></ha-select>`
              : nothing
          }
          <ha-button
            size="s"
            .disabled=${!slot}
            .href=${slot ? this._editorHref(suggestion, slot) : undefined}
            >${this._i18n.localize(
              "ui.panel.config.energy.suggestions.add"
            )}</ha-button
          >
          <ha-button
            size="s"
            appearance="plain"
            variant="neutral"
            .suggestion=${suggestion}
            @click=${dismissed ? this._restore : this._dismiss}
            >${this._i18n.localize(
              dismissed
                ? "ui.panel.config.energy.suggestions.restore"
                : "ui.panel.config.energy.suggestions.dismiss"
            )}</ha-button
          >
        </div>
      </div>
    `;
  }

  // Nothing is preselected when the meter fits more than one slot.
  private _slotFor(
    suggestion: EnergyMeterSuggestion
  ): EnergySuggestionSlot | undefined {
    if (suggestion.slots.length === 1) {
      return suggestion.slots[0];
    }
    return this._slots[suggestion.statisticId];
  }

  private _slotSelected(ev: HaSelectSelectEvent<EnergySuggestionSlot>) {
    const suggestion: EnergyMeterSuggestion = (ev.currentTarget as any)
      .suggestion;
    this._slots = { ...this._slots, [suggestion.statisticId]: ev.detail.value };
  }

  private _editorHref(
    suggestion: EnergyMeterSuggestion,
    slot: EnergySuggestionSlot
  ) {
    const { kind, stat } = getSuggestionEditor(slot);
    return `${this.listPath}/${kind}/new?${createEnergyEditorQueryString({
      [stat]: suggestion.statisticId,
    })}`;
  }

  private _showMoreInfo(
    ev: HASSDomCurrentTargetEvent<
      HTMLButtonElement & { suggestion: EnergyMeterSuggestion }
    >
  ) {
    fireEvent(this, "hass-more-info", {
      entityId: ev.currentTarget.suggestion.statisticId,
    });
  }

  private _dismiss(ev: Event) {
    const suggestion: EnergyMeterSuggestion = (ev.currentTarget as any)
      .suggestion;
    this._dismissStatistics([suggestion.statisticId], "dismiss_failed");
  }

  private _dismissAll() {
    this._dismissStatistics(
      this._view()!.suggestions.map((suggestion) => suggestion.statisticId),
      "dismiss_all_failed"
    );
  }

  private async _dismissStatistics(
    statisticIds: string[],
    failedKey: "dismiss_failed" | "dismiss_all_failed"
  ) {
    this._pendingDismissed = [...this._pendingDismissed, ...statisticIds];
    this._pendingRestored = this._pendingRestored.filter(
      (id) => !statisticIds.includes(id)
    );
    try {
      await this._saveDismissed((dismissed) =>
        updateDismissedSuggestions(dismissed, statisticIds, this._statistics!)
      );
    } catch (err: any) {
      this._pendingDismissed = this._pendingDismissed.filter(
        (id) => !statisticIds.includes(id)
      );
      showAlertDialog(this, {
        title: this._i18n.localize(
          `ui.panel.config.energy.suggestions.${failedKey}`
        ),
        text: err.message,
      });
    }
  }

  private _view() {
    if (this._loadFailed || !this._statistics || !this._dismissed) {
      return undefined;
    }
    const { suggestions, dismissedSuggestions } = this._splitSuggestions(
      this._computeSuggestions(
        this._statistics,
        this.preferences,
        this._states,
        this.tab
      ),
      this._currentDismissed
    );
    return {
      suggestions,
      dismissedSuggestions,
      showDismissed: this.showDismissed && dismissedSuggestions.length > 0,
    };
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    const count = this._view()?.dismissedSuggestions.length ?? 0;
    if (count !== this._reportedDismissedCount) {
      this._reportedDismissedCount = count;
      fireEvent(this, "energy-suggestions-dismissed-count", { count });
    }
  }

  private async _restore(ev: Event) {
    const suggestion: EnergyMeterSuggestion = (ev.currentTarget as any)
      .suggestion;
    const statisticId = suggestion.statisticId;
    this._pendingRestored = [...this._pendingRestored, statisticId];
    this._pendingDismissed = this._pendingDismissed.filter(
      (id) => id !== statisticId
    );
    try {
      await this._saveDismissed((dismissed) =>
        restoreDismissedSuggestion(dismissed, statisticId)
      );
    } catch (err: any) {
      this._pendingRestored = this._pendingRestored.filter(
        (id) => id !== statisticId
      );
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.energy.suggestions.restore_failed"
        ),
        text: err.message,
      });
    }
  }

  private _saveDismissed(update: (dismissed: string[]) => string[]) {
    const save = this._saveQueue.then(() =>
      saveFrontendUserData(this._connection.connection, "energy", {
        dismissed_suggestions: update(this._dismissed!),
      })
    );
    this._saveQueue = save.catch(() => undefined);
    return save;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      energyCardStyles,
      css`
        .intro {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 0 var(--ha-space-4);
        }
        .intro ha-button {
          margin-inline-start: auto;
        }
        .suggestion {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: var(--ha-space-2) var(--ha-space-4);
          padding: var(--ha-space-1) var(--ha-space-2);
        }
        .suggestion > ha-svg-icon {
          color: var(--secondary-text-color);
          flex-shrink: 0;
        }
        .content {
          flex: 1 1 200px;
          display: flex;
          flex-direction: column;
          min-width: 0;
        }
        button.link {
          align-self: flex-start;
          max-width: 100%;
          text-align: start;
          text-decoration: none;
          overflow-wrap: anywhere;
        }
        button.link:hover {
          text-decoration: underline;
        }
        button.link:focus-visible {
          outline: 2px solid var(--primary-color);
          outline-offset: 2px;
          border-radius: var(--ha-border-radius-sm);
        }
        .secondary {
          color: var(--secondary-text-color);
          font-size: var(--ha-font-size-s);
        }
        .actions {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: var(--ha-space-2);
          margin-inline-start: auto;
        }
        ha-select {
          width: 200px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-energy-suggestions": EnergySuggestions;
  }

  interface HASSDomEvents {
    "energy-suggestions-dismissed-count": { count: number };
  }
}
