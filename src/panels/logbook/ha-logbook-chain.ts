import type { ContextType } from "@lit/context";
import type { HassConfig, HassEntityState } from "home-assistant-js-websocket";
import { mdiStateMachine } from "@mdi/js";
import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import { formatTimeWithMilliseconds } from "../../common/datetime/format_time";
import { consume } from "../../common/decorators/consume";
import { fireEvent } from "../../common/dom/fire_event";
import { isNavigationClick } from "../../common/dom/is-navigation-click";
import { computeRTL } from "../../common/util/compute_rtl";
import { navigate } from "../../common/navigate";
import "../../components/ha-icon-next";
import "../../components/ha-state-icon";
import "../../components/ha-svg-icon";
import { computeServiceLabel } from "../../data/compute-service-info";
import {
  brandsAccessTokenContext,
  configContext,
  connectionContext,
  entityStatesHubContext,
  formattersContext,
  internationalizationContext,
  registriesContext,
  servicesContext,
  uiContext,
} from "../../data/context";
import type { LogbookEntry } from "../../data/logbook";
import { createHistoricState, localizeTriggerSource } from "../../data/logbook";
import type { TraceContexts } from "../../data/trace";
import { haStyle } from "../../resources/styles";
import type { EntityStatesHub } from "../../state/entity-states-hub";
import type { HomeAssistant } from "../../types";
import type { LogbookChain } from "./logbook-chain-resolver";
import type { LogbookCause, LogbookGlyph } from "./logbook-entry-model";
import {
  computeLogbookItem,
  computeRunTraceLink,
  computeTraceLink,
  entityDisplay,
  isRunRow,
  isSameLogbookEntry,
  nodeColor,
} from "./logbook-entry-model";
import {
  renderLogbookCauseIcon,
  renderLogbookGlyph,
} from "./logbook-entry-templates";

@customElement("ha-logbook-chain")
class HaLogbookChain extends LitElement {
  @property({ attribute: false }) public chain!: LogbookChain;

  @property({ attribute: false }) public subject!: LogbookEntry;

  @property({ attribute: false }) public traceContexts: TraceContexts = {};

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: ContextType<typeof formattersContext>;

  // Not reactive: the chain describes a past event.
  @consume({ context: entityStatesHubContext, subscribe: true })
  private _hub!: EntityStatesHub;

  @state()
  @consume({ context: registriesContext, subscribe: true })
  private _registries!: ContextType<typeof registriesContext>;

  @state()
  @consume({ context: servicesContext, subscribe: true })
  private _services!: HomeAssistant["services"];

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: ({ config }) => config,
  })
  private _config!: HassConfig;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @state()
  @consume({ context: brandsAccessTokenContext, subscribe: true })
  // @ts-ignore re-render trigger only, its value is never read
  private _brandsAccessToken?: string;

  @state()
  @consume({
    context: uiContext,
    subscribe: true,
    transform: ({ themes }) => themes?.darkMode,
  })
  private _darkMode?: boolean;

  protected render() {
    const { rows, runRow, origins, syntheticRun, triggerRow } = this.chain;

    if (!origins.length && !runRow && !syntheticRun && rows.length <= 1) {
      return html`
        <p class="no-cause">
          ${this._i18n.localize("ui.dialogs.logbook_detail.no_known_cause")}
        </p>
      `;
    }

    // The chain is the subject's cause path: the runs recorded before its
    // rows (user → automation → script → entity). Sibling effects and runs
    // recorded after the subject are not causes and stay out.
    const isSubjectRow = (row: LogbookEntry) =>
      this.subject.entity_id
        ? row.entity_id === this.subject.entity_id
        : isSameLogbookEntry(row, this.subject);
    const firstSubjectIndex = rows.findIndex(isSubjectRow);
    const visibleRows = rows.filter(
      (row, index) =>
        isSubjectRow(row) ||
        (isRunRow(row) &&
          (firstSubjectIndex === -1 || index < firstSubjectIndex))
    );

    return html`
      <div class="chain">
        ${origins.map((origin) =>
          this._renderOriginNode(
            origin,
            runRow ?? this.subject,
            origin.type === "state" ? triggerRow : undefined
          )
        )}
        ${syntheticRun ? this._renderSyntheticRunNode(syntheticRun) : nothing}
        ${visibleRows.map((row) =>
          isRunRow(row) ? this._renderRunNode(row) : this._renderEffectNode(row)
        )}
      </div>
    `;
  }

  // A div rather than a button: a run row nests the trace link inside it.
  private _renderRow(entityId: string | undefined, content: TemplateResult) {
    if (!entityId || !this._hub.states.has(entityId)) {
      return html`<div class="chain-row">${content}</div>`;
    }
    return html`
      <div
        class="chain-row clickable"
        role="button"
        tabindex="0"
        .entityId=${entityId}
        @click=${this._entityClicked}
        @keydown=${this._rowKeydown}
      >
        ${content}
        <ha-icon-next class="chevron"></ha-icon-next>
      </div>
    `;
  }

  private _renderTraceLink(traceLink?: string) {
    if (!traceLink) {
      return nothing;
    }
    return html`<a
      class="trace-link"
      href=${traceLink}
      @click=${this._traceClicked}
      >${this._i18n.localize("ui.components.logbook.view_trace")}</a
    >`;
  }

  private _renderSyntheticRunNode(cause: LogbookCause) {
    const mechanism = this.subject.context_source
      ? localizeTriggerSource(this._i18n.localize, this.subject.context_source)
      : this._i18n.localize(
          cause.type === "script"
            ? "ui.components.logbook.script_ran"
            : "ui.components.logbook.automation_triggered"
        );
    const traceLink = computeTraceLink(
      this.traceContexts,
      this.subject.context_id
    );
    return this._renderRow(
      cause.entityId,
      html`
        <span class="chain-node run">${renderLogbookCauseIcon(cause)}</span>
        <span class="chain-content">
          <span class="name">${cause.name}</span>
          ${
            mechanism
              ? html`<span class="chain-secondary">${mechanism}</span>`
              : nothing
          }
          ${this._renderTraceLink(traceLink)}
        </span>
      `
    );
  }

  private _renderOriginNode(
    origin: LogbookCause,
    originRow: LogbookEntry,
    triggerRow?: LogbookEntry
  ) {
    const name =
      origin.name ||
      this._i18n.localize("ui.components.logbook.cause.scheduled");
    const isState = origin.type === "state";
    const triggerState = isState
      ? (triggerRow?.state ?? originRow.context_state)
      : undefined;
    const stateObj = origin.entityId
      ? this._hub.get(origin.entityId)
      : undefined;
    const triggerValue = triggerState
      ? stateObj
        ? this._formatters.formatEntityState(stateObj, triggerState)
        : triggerState
      : undefined;
    const secondary = isState
      ? origin.entityId
        ? entityDisplay(
            this._hub.get(origin.entityId),
            this._registries,
            this._isRTL()
          ).secondary
        : undefined
      : this._actionUsedText(originRow);
    const isAvatar = origin.type === "user" && !origin.systemUser;
    const historicStateObj =
      stateObj && triggerState
        ? createHistoricState(stateObj, triggerState)
        : stateObj;
    const color =
      isState && historicStateObj
        ? nodeColor("entity", historicStateObj)
        : undefined;
    return this._renderRow(
      origin.entityId,
      html`
        <span
          class="chain-node ${isAvatar ? "avatar" : ""}"
          style=${color ? styleMap({ "--node-color": color }) : nothing}
        >
          ${this._renderOriginIcon(origin, historicStateObj)}
        </span>
        <span class="chain-content">
          <span class="name">${name}</span>
          ${
            secondary
              ? html`<span class="chain-secondary">${secondary}</span>`
              : nothing
          }
        </span>
        ${
          triggerValue
            ? html`<span class="chain-trailing">
                <span class="trailing-state">${triggerValue}</span>
                ${
                  triggerRow
                    ? html`<span class="trailing-time"
                        >${this._formatTimeWithMs(triggerRow.when * 1000)}</span
                      >`
                    : nothing
                }
              </span>`
            : nothing
        }
      `
    );
  }

  private _actionUsedText(originRow: LogbookEntry) {
    if (
      originRow.context_event_type === "call_service" &&
      originRow.context_domain &&
      originRow.context_service
    ) {
      return this._i18n.localize("ui.dialogs.logbook_detail.action_used", {
        name: computeServiceLabel(
          this._i18n.localize,
          this._services,
          `${originRow.context_domain}.${originRow.context_service}`
        ),
      });
    }
    return "";
  }

  private _renderOriginIcon(origin: LogbookCause, stateObj?: HassEntityState) {
    if (origin.type === "state") {
      return stateObj
        ? html`<ha-state-icon .stateObj=${stateObj}></ha-state-icon>`
        : html`<ha-svg-icon .path=${mdiStateMachine}></ha-svg-icon>`;
    }
    return renderLogbookCauseIcon(origin);
  }

  private _isRTL() {
    return computeRTL(
      this._i18n.language,
      this._i18n.translationMetadata.translations
    );
  }

  private _computeItem(row: LogbookEntry) {
    return computeLogbookItem(
      this._hub.states,
      this._registries,
      this._i18n.localize,
      this._formatters,
      row,
      { isRTL: this._isRTL() }
    );
  }

  private _renderGlyph(row: LogbookEntry, glyph: LogbookGlyph) {
    return renderLogbookGlyph(
      this._config,
      this._connection.hassUrl(),
      this._darkMode,
      row,
      glyph
    );
  }

  private _formatTimeWithMs(when: number) {
    return formatTimeWithMilliseconds(
      new Date(when),
      this._i18n.locale,
      this._config
    );
  }

  private _renderRunNode(row: LogbookEntry) {
    const item = this._computeItem(row);
    const time = this._formatTimeWithMs(item.when);
    const traceLink = computeRunTraceLink(this.traceContexts, row);
    return this._renderRow(
      row.entity_id,
      html`
        <span class="chain-node run">
          ${this._renderGlyph(row, item.glyph)}
        </span>
        <span class="chain-content">
          <span class="name">${item.name}</span>
          ${this._renderTraceLink(traceLink)}
        </span>
        <span class="chain-trailing">
          ${
            item.value
              ? html`<span class="trailing-state">${item.value.text}</span>`
              : nothing
          }
          <span class="trailing-time">${time}</span>
        </span>
      `
    );
  }

  private _renderEffectNode(row: LogbookEntry) {
    const item = this._computeItem(row);
    const stateObj = row.entity_id ? this._hub.get(row.entity_id) : undefined;
    const historicStateObj = stateObj
      ? createHistoricState(stateObj, row.state)
      : undefined;
    const color = nodeColor(item.category, historicStateObj);
    const time = this._formatTimeWithMs(item.when);
    return this._renderRow(
      row.entity_id,
      html`
        <span
          class="chain-node"
          style=${color ? styleMap({ "--node-color": color }) : nothing}
        >
          ${this._renderGlyph(row, item.glyph)}
        </span>
        <span class="chain-content">
          <span class="name">${item.name}</span>
          ${
            item.context
              ? html`<span class="chain-secondary">${item.context}</span>`
              : nothing
          }
        </span>
        <span class="chain-trailing">
          ${
            item.value
              ? html`<span class="trailing-state">${item.value.text}</span>`
              : nothing
          }
          <span class="trailing-time">${time}</span>
        </span>
      `
    );
  }

  private _entityClicked(ev: Event) {
    const target = ev.currentTarget as HTMLElement & { entityId: string };
    fireEvent(target, "hass-more-info", { entityId: target.entityId });
  }

  private _rowKeydown(ev: KeyboardEvent) {
    if (ev.key !== "Enter" && ev.key !== " ") {
      return;
    }
    if (ev.target !== ev.currentTarget) {
      return;
    }
    ev.preventDefault();
    this._entityClicked(ev);
  }

  private _traceClicked(ev: MouseEvent) {
    // The row underneath opens the more info; the link owns its own click.
    ev.stopPropagation();
    const href = isNavigationClick(ev);
    if (!href) {
      return;
    }
    // navigate() closes the dialogs above this chain.
    navigate(href);
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        :host {
          display: block;
        }

        /* The enclosing ha-grouped-list owns the frame; the rows only have to
           line up with its own items. */
        .chain-row {
          position: relative;
          display: flex;
          align-items: center;
          gap: var(--ha-space-3);
          width: 100%;
          min-height: 56px;
          padding: var(--ha-space-2)
            var(--ha-row-item-padding-inline, var(--ha-space-3));
          box-sizing: border-box;
        }

        .chain-row.clickable {
          cursor: pointer;
        }

        .chain-row.clickable:hover {
          background-color: rgba(var(--rgb-primary-text-color), 0.04);
        }

        .chain-row.clickable:focus-visible {
          outline: 2px solid var(--primary-color);
          outline-offset: -2px;
        }

        /* Caret between rows: the chain reads top-down, cause to effects.
           Centered on the node: row padding + half the 32px node - half the
           caret. */
        .chain-row + .chain-row::before {
          content: "";
          position: absolute;
          top: -3px;
          inset-inline-start: calc(
            var(--ha-row-item-padding-inline, var(--ha-space-3)) + 11px
          );
          border-inline-start: 5px solid transparent;
          border-inline-end: 5px solid transparent;
          border-top: 6px solid var(--divider-color);
        }

        .chain-node {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          width: 32px;
          height: 32px;
          border-radius: var(--ha-border-radius-circle);
          background-color: var(--card-background-color);
          color: var(--node-color, var(--secondary-text-color));
          --mdc-icon-size: 18px;
        }

        .chain-node state-badge {
          margin: 0;
          color: inherit;
        }

        .chain-node::before {
          content: "";
          position: absolute;
          inset: 0;
          border-radius: inherit;
          background-color: currentColor;
          opacity: 0.15;
        }

        .chain-node > * {
          position: relative;
        }

        .chain-node.run {
          color: var(
            --logbook-category-automation-color,
            var(--light-blue-color)
          );
          border-radius: var(--ha-border-radius-md);
        }

        .chain-node.avatar::before {
          display: none;
        }

        .chain-node.avatar ha-user-badge {
          width: 32px;
          height: 32px;
          font-size: 14px;
        }

        .chain-content {
          display: flex;
          flex-direction: column;
          flex: 1;
          min-width: 0;
        }

        .chain-content .name {
          font-weight: var(--ha-font-weight-medium);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .chain-secondary {
          color: var(--secondary-text-color);
          font-size: var(--ha-font-size-s);
        }

        .trace-link {
          align-self: flex-start;
          color: var(--primary-color);
          font-size: var(--ha-font-size-s);
          text-decoration: none;
        }

        .trace-link:hover {
          text-decoration: underline;
        }

        .chain-trailing {
          text-align: end;
          flex-shrink: 0;
          /* A long value wraps instead of pushing out the name. */
          max-width: 60%;
          overflow-wrap: anywhere;
        }

        .trailing-state {
          display: block;
        }

        .trailing-time {
          display: block;
          color: var(--secondary-text-color);
          font-size: var(--ha-font-size-s);
          font-variant-numeric: tabular-nums;
        }

        .chevron {
          flex-shrink: 0;
          color: var(--secondary-text-color);
        }

        .no-cause {
          margin: 0;
          padding: var(--ha-space-3)
            var(--ha-row-item-padding-inline, var(--ha-space-3));
          color: var(--secondary-text-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-logbook-chain": HaLogbookChain;
  }
}
