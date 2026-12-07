import type { ContextType } from "@lit/context";
import { mdiContentCopy, mdiInformationOutline, mdiPencil } from "@mdi/js";
import type { HassEntityState } from "home-assistant-js-websocket";
import { css, html, LitElement, nothing, type TemplateResult } from "lit";
import { customElement, property } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import { fireEvent } from "../../../../common/dom/fire_event";
import { isInteractiveElement } from "../../../../common/dom/is-interactive-element";
import { copyToClipboard } from "../../../../common/util/copy-clipboard";
import type { EntityDetailsDisplay } from "../../../../components/entity/ha-entity-details";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-relative-time";
import type { HaListVirtualizedItem } from "../../../../components/list/ha-list-virtualized";
import {
  formattersContext,
  internationalizationContext,
} from "../../../../data/context";
import { showToast } from "../../../../util/toast";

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

/**
 * One entity in the States tool's list: its columns and its buttons. Pressing
 * the row opens its details. Laid out on the list's `--tools-state-columns`
 * grid.
 *
 * @fires tools-state-open - The row was pressed, to show its details.
 * @fires tools-state-set-state - Set state was pressed.
 */
@customElement("tools-state-row")
export class ToolsStateRow extends LitElement {
  @property({ attribute: false }) public row!: StateRow;

  @property() public display: EntityDetailsDisplay = "both";

  @property({ attribute: false }) public columns: StateListColumns = {
    device: true,
    area: true,
    lastChanged: false,
  };

  @property({ type: Boolean, reflect: true }) public narrow = false;

  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: ContextType<typeof formattersContext>;

  protected render() {
    if (!this.row) {
      return nothing;
    }

    const { stateObj } = this.row;

    return html`
      <div class="grid" @click=${this._rowClicked}>
        <div class="cell">${this._renderText(this.row.name, this.row.id)}</div>
        <div class="cell">
          ${this._renderText(
            this._formatters.formatEntityState(stateObj),
            stateObj.state
          )}
        </div>
        ${
          this.columns.device
            ? html`<div class="cell">
                ${this.row.device || html`<span class="muted">-</span>`}
              </div>`
            : nothing
        }
        ${
          this.columns.area
            ? html`<div class="cell">
                ${this.row.area || html`<span class="muted">-</span>`}
              </div>`
            : nothing
        }
        ${
          this.columns.lastChanged
            ? html`<div class="cell secondary">
                <ha-relative-time
                  .datetime=${stateObj.last_changed}
                  capitalize
                ></ha-relative-time>
              </div>`
            : nothing
        }
        ${this.narrow ? nothing : this._renderActions()}
      </div>
    `;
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

  private _renderActions() {
    const localize = this._i18n.localize;

    return html`<div class="actions">
      <ha-icon-button
        .path=${mdiPencil}
        .label=${localize("ui.panel.config.tools.tabs.states.set_state")}
        @click=${this._setStateClicked}
      ></ha-icon-button>
      <ha-icon-button
        .path=${mdiContentCopy}
        .label=${localize("ui.panel.config.tools.tabs.states.copy_id")}
        @click=${this._copyIdClicked}
      ></ha-icon-button>
      <ha-icon-button
        .path=${mdiInformationOutline}
        .label=${localize("ui.panel.config.tools.tabs.states.more_info")}
        @click=${this._moreInfoClicked}
      ></ha-icon-button>
    </div>`;
  }

  // Pressing the row opens its details, unless a button in it was pressed
  private _rowClicked(ev: MouseEvent) {
    const grid = ev.currentTarget;

    for (const node of ev.composedPath()) {
      if (node === grid) {
        break;
      }

      if (isInteractiveElement(node)) {
        return;
      }
    }

    fireEvent(this, "tools-state-open", { entityId: this.row.id });
  }

  private _setStateClicked(ev: MouseEvent) {
    ev.stopPropagation();

    fireEvent(this, "tools-state-set-state", { entityId: this.row.id });
  }

  private async _copyIdClicked(ev: MouseEvent) {
    ev.stopPropagation();

    await copyToClipboard(this.row.id);

    showToast(this, {
      message: this._i18n.localize("ui.common.copied_clipboard"),
    });
  }

  private _moreInfoClicked(ev: MouseEvent) {
    ev.stopPropagation();

    fireEvent(this, "hass-more-info", { entityId: this.row.id });
  }

  static styles = css`
    :host {
      display: block;
      width: 100%;
      min-width: 0;
      border-bottom: 1px solid var(--divider-color);
    }

    .grid {
      display: grid;
      grid-template-columns: var(--tools-state-columns);
      align-items: center;
      column-gap: var(--ha-space-2);
      padding-inline: var(--ha-space-4) var(--ha-space-2);
      min-height: 56px;
      cursor: pointer;
    }

    :host([narrow]) .grid {
      padding-inline: var(--ha-space-3);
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

    .two .main,
    code {
      overflow: hidden;
      text-overflow: ellipsis;
    }

    code {
      font-family: var(--ha-font-family-code);
    }

    code.raw {
      font-size: var(--ha-font-size-s);
      color: var(--secondary-text-color);
    }

    .secondary {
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
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "tools-state-row": ToolsStateRow;
  }

  interface HASSDomEvents {
    "tools-state-open": { entityId: string };
    "tools-state-set-state": { entityId: string };
  }
}
