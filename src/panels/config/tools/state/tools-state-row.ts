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
import { customElement, property } from "lit/decorators";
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
import type { HaListVirtualizedItem } from "../../../../components/list/ha-list-virtualized";
import {
  formattersContext,
  internationalizationContext,
} from "../../../../data/context";
import { entityHistoryUrl } from "../../../../data/entity/entity_details";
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
 * One entity in the States tool's list: its columns, its buttons and, when
 * open, its details. Laid out on the list's `--tools-state-columns` grid.
 *
 * @fires tools-state-toggle - The row was opened or closed.
 * @fires tools-state-set-state - Set state was pressed.
 * @fires tools-state-yaml-mode - The Visual or YAML switch changed.
 */
@customElement("tools-state-row")
export class ToolsStateRow extends LitElement {
  @property({ attribute: false }) public row!: StateRow;

  @property({ type: Boolean, reflect: true }) public open = false;

  @property() public display: EntityDetailsDisplay = "both";

  @property({ type: Boolean, attribute: "yaml-mode" }) public yamlMode = false;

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

    const localize = this._i18n.localize;

    return html`
      <div class="grid summary" @click=${this._summaryClicked}>
        <ha-icon-button
          class="chevron"
          .path=${this.open ? mdiChevronDown : mdiChevronRight}
          .label=${localize(
            this.open
              ? "ui.panel.config.tools.tabs.states.collapse_row"
              : "ui.panel.config.tools.tabs.states.expand_row"
          )}
          aria-expanded=${this.open ? "true" : "false"}
          @click=${this._toggleClicked}
        ></ha-icon-button>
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
      ${this.open ? this._renderDetails(stateObj) : nothing}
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

  private _renderDetails(stateObj: HassEntityState) {
    const localize = this._i18n.localize;

    return html`<div class="details">
      <div class="details-bar">
        <ha-button-toggle-group
          size="s"
          ?show-labels=${!this.narrow}
          no-wrap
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
                  @click=${this._setStateClicked}
                >
                  <ha-svg-icon slot="start" .path=${mdiPencil}></ha-svg-icon>
                  ${localize("ui.panel.config.tools.tabs.states.set_state")}
                </ha-button>
                <ha-button
                  appearance="outlined"
                  size="s"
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
          href=${entityHistoryUrl(stateObj.entity_id, stateObj.last_changed)}
        >
          <ha-svg-icon slot="start" .path=${mdiHistory}></ha-svg-icon>
          ${localize("ui.panel.config.tools.tabs.states.history")}
        </ha-button>
        ${
          this.yamlMode
            ? html`<ha-button
                appearance="outlined"
                size="s"
                @click=${this._copyYamlClicked}
              >
                <ha-svg-icon slot="start" .path=${mdiContentCopy}></ha-svg-icon>
                ${localize("ui.panel.config.tools.tabs.states.copy_yaml")}
              </ha-button>`
            : nothing
        }
      </div>
      <ha-entity-details
        .entityId=${stateObj.entity_id}
        .yamlMode=${this.yamlMode}
        .display=${this.display}
        copy-values
        show-registry
        show-links
        layout="split"
      ></ha-entity-details>
    </div>`;
  }

  private _toggle() {
    fireEvent(this, "tools-state-toggle", { entityId: this.row.id });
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

    this._toggle();
  }

  private _toggleClicked(ev: MouseEvent) {
    ev.stopPropagation();
    this._toggle();
  }

  private _setStateClicked(ev: HASSDomCurrentTargetEvent<HTMLElement>) {
    ev.stopPropagation();

    fireEvent(this, "tools-state-set-state", {
      entityId: this.row.id,
      anchor: ev.currentTarget,
    });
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

  private async _copyYamlClicked() {
    const { stateObj } = this.row;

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
    ev.stopPropagation();

    fireEvent(this, "tools-state-yaml-mode", {
      yamlMode: ev.detail.value === "yaml",
    });
  }

  static styles = css`
    :host {
      display: block;
      width: 100%;
      min-width: 0;
      border-bottom: 1px solid var(--divider-color);
    }

    :host([open]) {
      background-color: var(--ha-color-fill-neutral-quiet-resting);
    }

    .grid {
      display: grid;
      grid-template-columns: var(--tools-state-columns);
      align-items: center;
      column-gap: var(--ha-space-2);
      padding-inline: var(--ha-space-2);
    }

    :host([narrow]) .grid {
      padding-inline: var(--ha-space-1) var(--ha-space-2);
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
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "tools-state-row": ToolsStateRow;
  }

  interface HASSDomEvents {
    "tools-state-toggle": { entityId: string };
    "tools-state-set-state": { entityId: string; anchor: Element };
    "tools-state-yaml-mode": { yamlMode: boolean };
  }
}
