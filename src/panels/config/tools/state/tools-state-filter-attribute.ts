import type { ContextType } from "@lit/context";
import { mdiFilterVariantRemove } from "@mdi/js";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { createRef, ref } from "lit/directives/ref";
import {
  FilterPanelController,
  filterPanelStyles,
} from "../../../../common/controllers/filter-panel-controller";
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

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  private _content = createRef<HTMLElement>();

  private _panel = new FilterPanelController(this, this._content);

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
                    @keydown=${this._handleClearFilterKeydown}
                  ></ha-icon-button>`
              : nothing
          }
        </div>
      </ha-expansion-panel>
      ${
        this._panel.showContent
          ? html`<div class="content" ${ref(this._content)}>
              <ha-input-search
                appearance="outlined"
                .placeholder=${localize(
                  "ui.panel.config.tools.tabs.states.attribute"
                )}
                .value=${text ?? ""}
                @input=${this._inputChanged}
              ></ha-input-search>
              <p class="hint">
                ${localize(
                  "ui.panel.config.tools.tabs.states.attribute_filter_hint"
                )}
              </p>
            </div>`
          : nothing
      }`;
  }

  private _expandedChanged(ev: CustomEvent<{ expanded: boolean }>) {
    this.expanded = ev.detail.expanded;
  }

  private _inputChanged(ev: HASSDomCurrentTargetEvent<HaInputSearch>) {
    const text = ev.currentTarget.value ?? "";

    this._setValue(text ? [text] : undefined);
  }

  // The expansion panel would otherwise take these keys as a toggle
  private _handleClearFilterKeydown(ev: KeyboardEvent) {
    if (ev.key === "Enter" || ev.key === " ") {
      ev.stopPropagation();
      this._clearFilter(ev);
    }
  }

  private _clearFilter(ev: Event) {
    ev.preventDefault();
    this._setValue(undefined);
  }

  private _setValue(value: string[] | undefined) {
    this.value = value;
    fireEvent(this, "data-table-filter-changed", { value, items: undefined });
  }

  static styles = [
    filterPanelStyles,
    css`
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

      ha-input-search {
        display: block;
        padding: var(--ha-space-1) var(--ha-space-2) 0;
      }

      .hint {
        margin: var(--ha-space-2) var(--ha-space-4);
        color: var(--secondary-text-color);
        font-size: var(--ha-font-size-s);
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "tools-state-filter-attribute": ToolsStateFilterAttribute;
  }
}
