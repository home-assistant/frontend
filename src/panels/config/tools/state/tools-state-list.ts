import { ResizeController } from "@lit-labs/observers/resize-controller";
import type { ContextType } from "@lit/context";
import {
  mdiChevronDown,
  mdiChevronRight,
  mdiCodeBraces,
  mdiContentCopy,
  mdiFormatListBulleted,
  mdiHistory,
  mdiInformationOutline,
  mdiPencil,
} from "@mdi/js";
import type { HassEntityState } from "home-assistant-js-websocket";
import { dump } from "js-yaml";
import { css, html, LitElement, nothing, type TemplateResult } from "lit";
import { customElement, property, query } from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import {
  fireEvent,
  type HASSDomCurrentTargetEvent,
} from "../../../../common/dom/fire_event";
import { isInteractiveElement } from "../../../../common/dom/is-interactive-element";
import { copyToClipboard } from "../../../../common/util/copy-clipboard";
import "../../../../components/entity/ha-entity-details";
import type { EntityDetailsDisplay } from "../../../../components/entity/ha-entity-details";
import "../../../../components/ha-button";
import "../../../../components/ha-button-toggle-group";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-relative-time";
import "../../../../components/ha-svg-icon";
import "../../../../components/item/ha-list-item-base";
import "../../../../components/list/ha-list-virtualized";
import type {
  HaListVirtualized,
  HaListVirtualizedItem,
} from "../../../../components/list/ha-list-virtualized";
import {
  formattersContext,
  internationalizationContext,
} from "../../../../data/context";
import { entityHistoryUrl } from "../../../../data/entity/entity_details";
import { showToast } from "../../../../util/toast";
import "./tools-state-column-filters";
import type {
  StateColumnFilterField,
  StateColumnFilterOptions,
} from "./tools-state-column-filters";
import type { StateColumnFilters } from "./tools-state-filter";

/** One row of the States tool's list. */
export interface StateRow extends HaListVirtualizedItem {
  /** The entity ID, which keys the row. */
  id: string;
  interactive: true;
  stateObj: HassEntityState;
  /** The name shown in the Entity column. */
  name: string;
  device?: string;
  area?: string;
}

/** Which optional columns show. */
export interface StateListColumns {
  device: boolean;
  area: boolean;
  lastChanged: boolean;
}

// The list needs this much width before it shows each optional column
const COLUMN_MIN_WIDTH: Record<keyof StateListColumns, number> = {
  area: 600,
  device: 900,
  lastChanged: 1100,
};

/**
 * The States tool's list: one virtualised row per entity, which opens to show
 * its details.
 *
 * @fires tools-state-toggle - A row was opened or closed.
 * @fires tools-state-set-state - Set state was pressed on a row.
 * @fires tools-state-yaml-mode - The Visual or YAML switch changed.
 */
@customElement("tools-state-list")
export class ToolsStateList extends LitElement {
  @property({ attribute: false }) public rows: StateRow[] = [];

  @property({ attribute: false }) public expanded: ReadonlySet<string> =
    new Set();

  @property() public display: EntityDetailsDisplay = "both";

  @property({ type: Boolean, attribute: "yaml-mode" }) public yamlMode = false;

  /** The columns turned on in the View menu. */
  @property({ attribute: false }) public columns: StateListColumns = {
    device: true,
    area: true,
    lastChanged: false,
  };

  @property({ type: Boolean, reflect: true }) public narrow = false;

  /** The Columns mode filters, shown in the header on wide screens. */
  @property({ attribute: false }) public columnFilters?: StateColumnFilters;

  @property({ attribute: false })
  public columnFilterOptions: StateColumnFilterOptions = {
    state: [],
    device: [],
    area: [],
  };

  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: ContextType<typeof formattersContext>;

  @query("ha-list-virtualized") private _virtualList?: HaListVirtualized;

  private _width = new ResizeController(this, {
    callback: (entries) => entries[0]?.contentRect.width ?? 0,
  });

  /** The optional columns that show, given the View menu and the width. */
  public get shownColumns(): StateListColumns {
    return this._shownColumns(
      this.columns,
      this._width.value ?? 0,
      this.narrow
    );
  }

  private _shownColumns = memoizeOne(
    (
      columns: StateListColumns,
      width: number,
      narrow: boolean
    ): StateListColumns => ({
      device: !narrow && columns.device && width >= COLUMN_MIN_WIDTH.device,
      area: !narrow && columns.area && width >= COLUMN_MIN_WIDTH.area,
      lastChanged:
        !narrow && columns.lastChanged && width >= COLUMN_MIN_WIDTH.lastChanged,
    })
  );

  private _gridColumns = memoizeOne(
    (shown: StateListColumns, narrow: boolean): string =>
      narrow
        ? "32px minmax(0, 1fr) minmax(0, 0.7fr)"
        : [
            "40px",
            "minmax(0, 2.2fr)",
            "minmax(0, 1fr)",
            shown.device ? "minmax(0, 1.4fr)" : undefined,
            shown.area ? "minmax(0, 1fr)" : undefined,
            shown.lastChanged ? "minmax(0, 1fr)" : undefined,
            "auto",
          ]
            .filter(Boolean)
            .join(" ")
  );

  protected render() {
    const shown = this.shownColumns;

    const style = styleMap({
      "--tools-state-columns": this._gridColumns(shown, this.narrow),
    });

    const localize = this._i18n.localize;

    return html`
      <div class="header" style=${style}>
        <div class="row-grid">
          <div></div>
          <div>${localize("ui.panel.config.tools.tabs.states.entity")}</div>
          <div>${localize("ui.panel.config.tools.tabs.states.state")}</div>
          ${
            shown.device
              ? html`<div>
                  ${localize("ui.components.entity_details.device")}
                </div>`
              : nothing
          }
          ${
            shown.area
              ? html`<div>
                  ${localize("ui.components.entity_details.area")}
                </div>`
              : nothing
          }
          ${
            shown.lastChanged
              ? html`<div>
                  ${localize("ui.panel.config.tools.tabs.states.last_changed")}
                </div>`
              : nothing
          }
          ${this.narrow ? nothing : html`<div class="actions-spacer"></div>`}
        </div>
        ${
          this.columnFilters && !this.narrow
            ? this._renderColumnFilters(shown, this.columnFilters)
            : nothing
        }
      </div>
      ${
        this.rows.length
          ? html`<ha-list-virtualized
              style=${style}
              .rows=${this.rows}
              .rowRenderer=${this._renderRow}
              @ha-list-activated=${this._rowActivated}
            ></ha-list-virtualized>`
          : html`<div class="empty">
              ${localize("ui.panel.config.tools.tabs.states.no_matches")}
            </div>`
      }
    `;
  }

  // Filters for shown columns sit under their headings; Attributes and the
  // filters of hidden columns go on a line below
  private _renderColumnFilters(
    shown: StateListColumns,
    filters: StateColumnFilters
  ) {
    const gridFields: StateColumnFilterField[] = [
      "spacer",
      "entity",
      "state",
      ...(shown.device ? (["device"] as const) : []),
      ...(shown.area ? (["area"] as const) : []),
      ...(shown.lastChanged ? (["spacer"] as const) : []),
      "spacer",
    ];

    const lineFields: StateColumnFilterField[] = [
      "attribute",
      ...(shown.device ? [] : (["device"] as const)),
      ...(shown.area ? [] : (["area"] as const)),
    ];

    return html`<div class="row-grid filters">
        <tools-state-column-filters
          layout="grid"
          .fields=${gridFields}
          .filters=${filters}
          .options=${this.columnFilterOptions}
        ></tools-state-column-filters>
      </div>
      <tools-state-column-filters
        class="filter-line"
        layout="line"
        .fields=${lineFields}
        .filters=${filters}
        .options=${this.columnFilterOptions}
      ></tools-state-column-filters>`;
  }

  protected updated() {
    // Rows read `expanded`, `display` and the columns, which are not part of
    // `rows`
    this._virtualList?.requestRowsUpdate();
  }

  private _renderText(main: string, raw: string): TemplateResult {
    if (this.display === "raw") {
      return html`<code class="single">${raw}</code>`;
    }

    return html`<div class="two">
      <span class="main">${main}</span>
      ${
        this.display === "both" && main !== raw
          ? html`<code class="raw">${raw}</code>`
          : nothing
      }
    </div>`;
  }

  private _rowsById = memoizeOne(
    (rows: StateRow[]) => new Map(rows.map((row) => [row.id, row]))
  );

  private _renderRow = (
    item: HaListVirtualizedItem
  ): TemplateResult | typeof nothing => {
    const row = this._rowsById(this.rows).get(item.id);

    if (!row) {
      return nothing;
    }

    const shown = this.shownColumns;
    const open = this.expanded.has(row.id);
    const localize = this._i18n.localize;
    const stateObj = row.stateObj;

    return html`<ha-list-item-base
      interactive
      class=${open ? "open" : ""}
      data-entity-id=${row.id}
    >
      <div class="row-content" slot="content">
        <div class="row-grid summary" @click=${this._summaryClicked}>
          <ha-icon-button
            class="chevron"
            .path=${open ? mdiChevronDown : mdiChevronRight}
            .label=${localize(
              open
                ? "ui.panel.config.tools.tabs.states.collapse_row"
                : "ui.panel.config.tools.tabs.states.expand_row"
            )}
            aria-expanded=${open ? "true" : "false"}
            @click=${this._toggleClicked}
          ></ha-icon-button>
          <div class="cell">${this._renderText(row.name, row.id)}</div>
          <div class="cell">
            ${this._renderText(
              this._formatters.formatEntityState(stateObj),
              stateObj.state
            )}
          </div>
          ${
            shown.device
              ? html`<div class="cell">
                  ${row.device || html`<span class="muted">-</span>`}
                </div>`
              : nothing
          }
          ${
            shown.area
              ? html`<div class="cell">
                  ${row.area || html`<span class="muted">-</span>`}
                </div>`
              : nothing
          }
          ${
            shown.lastChanged
              ? html`<div class="cell secondary">
                  <ha-relative-time
                    .datetime=${stateObj.last_changed}
                    capitalize
                  ></ha-relative-time>
                </div>`
              : nothing
          }
          ${this.narrow ? nothing : this._renderActions(row.id)}
        </div>
        ${open ? this._renderDetails(stateObj) : nothing}
      </div>
    </ha-list-item-base>`;
  };

  private _renderActions(entityId: string) {
    const localize = this._i18n.localize;

    return html`<div class="actions">
      <ha-icon-button
        .path=${mdiPencil}
        .label=${localize("ui.panel.config.tools.tabs.states.set_state")}
        data-entity-id=${entityId}
        @click=${this._setStateClicked}
      ></ha-icon-button>
      <ha-icon-button
        .path=${mdiContentCopy}
        .label=${localize("ui.panel.config.tools.tabs.states.copy_id")}
        data-entity-id=${entityId}
        @click=${this._copyIdClicked}
      ></ha-icon-button>
      <ha-icon-button
        .path=${mdiInformationOutline}
        .label=${localize("ui.panel.config.tools.tabs.states.more_info")}
        data-entity-id=${entityId}
        @click=${this._moreInfoClicked}
      ></ha-icon-button>
    </div>`;
  }

  private _renderDetails(stateObj: HassEntityState) {
    const localize = this._i18n.localize;
    const entityId = stateObj.entity_id;

    return html`<div class="details">
      <div class="details-bar">
        <ha-button-toggle-group
          size="s"
          ?show-labels=${!this.narrow}
          .buttons=${[
            {
              label: localize("ui.panel.config.tools.tabs.states.visual"),
              iconPath: mdiFormatListBulleted,
              value: "visual",
            },
            {
              label: localize("ui.panel.config.tools.tabs.states.yaml"),
              iconPath: mdiCodeBraces,
              value: "yaml",
            },
          ]}
          .active=${this.yamlMode ? "yaml" : "visual"}
          @value-changed=${this._yamlModeChanged}
        ></ha-button-toggle-group>
        <span class="spacer"></span>
        ${
          this.narrow
            ? html`<ha-button
                  appearance="outlined"
                  size="s"
                  data-entity-id=${entityId}
                  @click=${this._setStateClicked}
                >
                  <ha-svg-icon slot="start" .path=${mdiPencil}></ha-svg-icon>
                  ${localize("ui.panel.config.tools.tabs.states.set_state")}
                </ha-button>
                <ha-button
                  appearance="outlined"
                  size="s"
                  data-entity-id=${entityId}
                  @click=${this._moreInfoClicked}
                >
                  <ha-svg-icon
                    slot="start"
                    .path=${mdiInformationOutline}
                  ></ha-svg-icon>
                  ${localize("ui.panel.config.tools.tabs.states.more_info")}
                </ha-button>`
            : nothing
        }
        <ha-button
          appearance="outlined"
          size="s"
          href=${entityHistoryUrl(entityId, stateObj.last_changed)}
        >
          <ha-svg-icon slot="start" .path=${mdiHistory}></ha-svg-icon>
          ${localize("ui.panel.config.tools.tabs.states.history")}
        </ha-button>
        ${
          this.yamlMode
            ? html`<ha-button
                appearance="outlined"
                size="s"
                data-entity-id=${entityId}
                @click=${this._copyYamlClicked}
              >
                <ha-svg-icon slot="start" .path=${mdiContentCopy}></ha-svg-icon>
                ${localize("ui.panel.config.tools.tabs.states.copy_yaml")}
              </ha-button>`
            : nothing
        }
      </div>
      <ha-entity-details
        .entityId=${entityId}
        .yamlMode=${this.yamlMode}
        .display=${this.display}
        copy-values
        show-registry
        show-links
        layout="split"
      ></ha-entity-details>
    </div>`;
  }

  private _rowEntityId(ev: Event): string | undefined {
    const row =
      ev.currentTarget instanceof HTMLElement
        ? ev.currentTarget.closest("ha-list-item-base")
        : null;

    return row?.dataset.entityId || undefined;
  }

  private _rowActivated(ev: CustomEvent<{ item: HTMLElement }>) {
    const entityId = ev.detail.item.dataset.entityId;

    if (entityId) {
      fireEvent(this, "tools-state-toggle", { entityId });
    }
  }

  // Pressing the summary opens the row, unless a button in it was pressed
  private _summaryClicked(ev: MouseEvent) {
    const summary = ev.currentTarget;

    for (const node of ev.composedPath()) {
      if (node === summary) {
        break;
      }

      if (isInteractiveElement(node)) {
        return;
      }
    }

    const entityId = this._rowEntityId(ev);

    if (entityId) {
      fireEvent(this, "tools-state-toggle", { entityId });
    }
  }

  private _toggleClicked(ev: MouseEvent) {
    ev.stopPropagation();

    const entityId = this._rowEntityId(ev);

    if (entityId) {
      fireEvent(this, "tools-state-toggle", { entityId });
    }
  }

  private _setStateClicked(ev: HASSDomCurrentTargetEvent<HTMLElement>) {
    ev.stopPropagation();

    const entityId = ev.currentTarget.dataset.entityId;

    if (entityId) {
      fireEvent(this, "tools-state-set-state", {
        entityId,
        anchor: ev.currentTarget,
      });
    }
  }

  private async _copyIdClicked(ev: HASSDomCurrentTargetEvent<HTMLElement>) {
    ev.stopPropagation();

    const entityId = ev.currentTarget.dataset.entityId;

    if (!entityId) {
      return;
    }

    await copyToClipboard(entityId);

    showToast(this, {
      message: this._i18n.localize("ui.common.copied_clipboard"),
    });
  }

  private _moreInfoClicked(ev: HASSDomCurrentTargetEvent<HTMLElement>) {
    ev.stopPropagation();

    const entityId = ev.currentTarget.dataset.entityId;

    if (entityId) {
      fireEvent(this, "hass-more-info", { entityId });
    }
  }

  private async _copyYamlClicked(ev: HASSDomCurrentTargetEvent<HTMLElement>) {
    const entityId = ev.currentTarget.dataset.entityId;

    const stateObj = entityId
      ? this._rowsById(this.rows).get(entityId)?.stateObj
      : undefined;

    if (!stateObj) {
      return;
    }

    await copyToClipboard(
      dump({
        entity_id: stateObj.entity_id,
        state: stateObj.state,
        last_changed: stateObj.last_changed,
        last_updated: stateObj.last_updated,
        attributes: stateObj.attributes,
      })
    );

    showToast(this, {
      message: this._i18n.localize("ui.common.copied_clipboard"),
    });
  }

  private _yamlModeChanged(ev: CustomEvent<{ value?: string }>) {
    fireEvent(this, "tools-state-yaml-mode", {
      yamlMode: ev.detail.value === "yaml",
    });
  }

  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      min-height: 0;
      background-color: var(--card-background-color);
      border: 1px solid var(--divider-color);
      border-radius: var(--ha-border-radius-lg);
      overflow: hidden;
    }

    .header {
      flex: none;
      border-bottom: 1px solid var(--divider-color);
      font-size: var(--ha-font-size-s);
      font-weight: var(--ha-font-weight-medium);
      color: var(--secondary-text-color);
    }

    .header .row-grid {
      min-height: 40px;
    }

    .header .filters {
      align-items: end;
      padding-block-end: var(--ha-space-2);
    }

    .filter-line {
      padding: 0 var(--ha-space-2) var(--ha-space-2) 48px;
    }

    .row-grid {
      display: grid;
      grid-template-columns: var(--tools-state-columns);
      align-items: center;
      column-gap: var(--ha-space-2);
      padding-inline: var(--ha-space-2);
    }

    .actions-spacer {
      width: 120px;
    }

    :host([narrow]) .row-grid {
      padding-inline: var(--ha-space-1) var(--ha-space-2);
    }

    ha-list-virtualized {
      flex: 1;
      min-height: 0;
    }

    ha-list-item-base {
      --ha-row-item-padding-block: 0;
      --ha-row-item-padding-inline: 0;
      --ha-row-item-gap: 0;
      border-bottom: 1px solid var(--divider-color);
    }

    ha-list-item-base.open {
      background-color: var(--ha-color-fill-neutral-quiet-resting);
    }

    .row-content {
      display: flex;
      flex-direction: column;
      min-width: 0;
      width: 100%;
    }

    .summary {
      min-height: 56px;
      cursor: pointer;
    }

    .cell {
      min-width: 0;
      padding-block: var(--ha-space-2);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .two {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    .two .main {
      overflow: hidden;
      text-overflow: ellipsis;
    }

    code {
      font-family: var(--ha-font-family-code);
      overflow: hidden;
      text-overflow: ellipsis;
    }

    code.raw {
      font-size: var(--ha-font-size-s);
      color: var(--secondary-text-color);
    }

    code.single {
      font-size: var(--ha-font-size-m);
    }

    .secondary,
    .muted {
      color: var(--secondary-text-color);
    }

    .muted {
      color: var(--disabled-text-color);
    }

    .actions {
      display: flex;
      justify-content: flex-end;
      --ha-icon-button-size: 40px;
      --mdc-icon-size: 20px;
      color: var(--secondary-text-color);
    }

    .chevron {
      --ha-icon-button-size: 32px;
      --mdc-icon-size: 20px;
      color: var(--secondary-text-color);
    }

    .details {
      display: flex;
      flex-direction: column;
      gap: var(--ha-space-3);
      padding: 0 var(--ha-space-4) var(--ha-space-4) 52px;
      cursor: auto;
    }

    :host([narrow]) .details {
      padding: 0 var(--ha-space-3) var(--ha-space-3);
    }

    .details-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--ha-space-2);
    }

    .spacer {
      flex: 1;
    }

    .empty {
      padding: var(--ha-space-6) var(--ha-space-4);
      text-align: center;
      color: var(--secondary-text-color);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "tools-state-list": ToolsStateList;
  }

  interface HASSDomEvents {
    "tools-state-toggle": { entityId: string };
    "tools-state-set-state": { entityId: string; anchor: Element };
    "tools-state-yaml-mode": { yamlMode: boolean };
  }
}
