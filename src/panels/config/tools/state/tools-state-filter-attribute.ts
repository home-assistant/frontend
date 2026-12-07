import type { ContextType } from "@lit/context";
import { mdiFilterVariantRemove } from "@mdi/js";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import {
  fireEvent,
  type HASSDomCurrentTargetEvent,
} from "../../../../common/dom/fire_event";
import "../../../../components/ha-expansion-panel";
import "../../../../components/ha-icon-button";
import "../../../../components/input/ha-input-search";
import type { HaInputSearch } from "../../../../components/input/ha-input-search";
import { internationalizationContext } from "../../../../data/context";
import { attributeFilterText } from "./tools-state-filter";

/**
 * Sends its text as a one item list.
 *
 * @fires data-table-filter-changed - The text changed.
 * @fires expanded-changed - The section opened or closed.
 */
@customElement("tools-state-filter-attribute")
export class ToolsStateFilterAttribute extends LitElement {
  @property({ attribute: false }) public value?: string[];

  @property({ type: Boolean, reflect: true }) public expanded = false;

  @property({ type: Boolean }) public narrow = false;

  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  protected render() {
    const localize = this._i18n.localize;
    const text = attributeFilterText(this.value);

    return html`<ha-expansion-panel
      left-chevron
      .expanded=${this.expanded}
      @expanded-changed=${this._expandedChanged}
    >
      <div slot="header" class="header">
        ${localize("ui.panel.config.tools.tabs.states.attribute")}
        ${
          text
            ? html`<div class="badge">1</div>
                <ha-icon-button
                  .path=${mdiFilterVariantRemove}
                  .label=${localize(
                    "ui.components.subpage-data-table.clear_filter"
                  )}
                  @click=${this._clearFilter}
                ></ha-icon-button>`
            : nothing
        }
      </div>
      <div class="content">
        <ha-input-search
          .label=${localize("ui.panel.config.tools.tabs.states.attribute")}
          .hint=${localize(
            "ui.panel.config.tools.tabs.states.attribute_filter_hint"
          )}
          .value=${text ?? ""}
          @input=${this._inputChanged}
        ></ha-input-search>
      </div>
    </ha-expansion-panel>`;
  }

  private _expandedChanged(ev: CustomEvent<{ expanded: boolean }>) {
    this.expanded = ev.detail.expanded;
  }

  private _inputChanged(ev: HASSDomCurrentTargetEvent<HaInputSearch>) {
    const text = ev.currentTarget.value ?? "";

    this._setValue(text ? [text] : undefined);
  }

  private _clearFilter(ev: Event) {
    ev.preventDefault();
    this._setValue(undefined);
  }

  private _setValue(value: string[] | undefined) {
    this.value = value;
    fireEvent(this, "data-table-filter-changed", { value, items: undefined });
  }

  static styles = css`
    :host {
      display: block;
      border-bottom: 1px solid var(--divider-color);
    }

    ha-expansion-panel {
      --ha-card-border-radius: var(--ha-border-radius-square);
    }

    ha-expansion-panel::part(summary) {
      user-select: none;
    }

    .header {
      display: flex;
      align-items: center;
    }

    .header ha-icon-button {
      margin-inline-start: auto;
      margin-inline-end: var(--ha-space-2);
    }

    .badge {
      display: inline-block;
      margin-inline-start: var(--ha-space-2);
      min-width: 16px;
      box-sizing: border-box;
      border-radius: var(--ha-border-radius-circle);
      font-size: var(--ha-font-size-xs);
      font-weight: var(--ha-font-weight-normal);
      background-color: var(--primary-color);
      line-height: var(--ha-line-height-normal);
      text-align: center;
      padding: 0 2px;
      color: var(--text-primary-color);
    }

    .content {
      padding: 0 var(--ha-space-4) var(--ha-space-4);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "tools-state-filter-attribute": ToolsStateFilterAttribute;
  }
}
