import { mdiDragHorizontalVariant } from "@mdi/js";
import { css, html, LitElement, nothing, type TemplateResult } from "lit";
import { customElement, property, queryAll, state } from "lit/decorators";
import { ensureArray } from "../../common/array/ensure-array";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import { fireEvent, type HASSDomEvent } from "../../common/dom/fire_event";
import { renderMoveShortcutHint } from "../../common/keyboard/render-move-shortcut-hint";
import type { LocalizeFunc } from "../../common/translations/localize";
import { afterNextRender } from "../../common/util/render-status";
import type { MediaSelector, MediaSelectorValue } from "../../data/selector";
import "../ha-media-item-picker";
import "../ha-sortable";
import "../ha-svg-icon";
import "../ha-tooltip";

@customElement("ha-selector-media")
export class HaMediaSelector extends LitElement {
  @property({ attribute: false }) public selector!: MediaSelector;

  @property({ attribute: false }) public value?:
    MediaSelectorValue | MediaSelectorValue[];

  @property() public label?: string;

  @property() public helper?: string;

  @property({ type: Boolean, reflect: true }) public disabled = false;

  @property({ type: Boolean, reflect: true }) public required = true;

  @property({ attribute: false }) public context?: {
    filter_entity?: string | string[];
  };

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @queryAll(".handle") private _handles!: NodeListOf<HTMLElement>;

  private _renderPicker(
    helper?: string,
    value?: MediaSelectorValue,
    index?: number,
    changeCallback?
  ): TemplateResult {
    return html`<ha-media-item-picker
      .context=${this.context}
      .selector=${this.selector}
      .value=${value}
      .label=${index == null ? this.label : undefined}
      .helper=${helper}
      .disabled=${this.disabled}
      .required=${this.required}
      .multiple=${index != null}
      @value-changed=${changeCallback}
      .idx=${index}
    ></ha-media-item-picker>`;
  }

  private _multiValueChanged = (event: CustomEvent) => {
    event.stopPropagation();
    const target = event.currentTarget as any;
    if (!target) return;
    const idx = target.idx;
    let newValue: MediaSelectorValue[] | undefined;
    if (idx === undefined) return;
    if (!this.value || !Array.isArray(this.value)) {
      newValue = event.detail.value ? [event.detail.value] : undefined;
    } else {
      newValue = [...this.value];
      if (event.detail.value) {
        if (idx > this.value.length) {
          newValue.push(event.detail.value);
        } else {
          newValue[idx] = event.detail.value;
        }
      } else {
        newValue.splice(idx, 1);
        if (newValue.length === 0) {
          newValue = undefined;
        }
      }
    }
    fireEvent(this, "value-changed", { value: newValue });
  };

  private _moveItem(oldIndex: number, newIndex: number) {
    if (
      this.disabled ||
      !Array.isArray(this.value) ||
      newIndex < 0 ||
      newIndex >= this.value.length ||
      oldIndex === newIndex
    ) {
      return;
    }
    const value = [...this.value];
    const [item] = value.splice(oldIndex, 1);
    value.splice(newIndex, 0, item);
    fireEvent(this, "value-changed", { value });
  }

  private _itemMoved(event: HASSDomEvent<HASSDomEvents["item-moved"]>) {
    event.stopPropagation();
    this._moveItem(event.detail.oldIndex, event.detail.newIndex);
  }

  private _handleKeyDown(event: KeyboardEvent) {
    if (
      !event.altKey ||
      (event.key !== "ArrowUp" && event.key !== "ArrowDown")
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const index = Number((event.currentTarget as HTMLElement).dataset.index);
    const newIndex = index + (event.key === "ArrowUp" ? -1 : 1);
    this._moveItem(index, newIndex);
    afterNextRender(() => this._handles[newIndex]?.focus());
  }

  protected render() {
    if (this.selector.media?.multiple) {
      const values = ensureArray(this.value) ?? [];
      const canReorder = !this.disabled && values.length > 1;
      return html`
        ${this.label ? html`<label>${this.label}</label>` : nothing}
        <ha-sortable
          .disabled=${!canReorder}
          handle-selector=".handle"
          @item-moved=${this._itemMoved}
        >
          <div>
            ${values.map(
              (value, index) => html`
                <div class="media-row">
                  ${
                    canReorder
                      ? html`
                          <span
                            id="move-media-${index}"
                            class="handle"
                            data-index=${index}
                            tabindex="0"
                            role="group"
                            aria-label=${this._localize(
                              "ui.components.selectors.media.reorder",
                              {
                                name:
                                  value.metadata?.title ||
                                  value.media_content_id ||
                                  value.entity_id ||
                                  "",
                              }
                            )}
                            aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                            @keydown=${this._handleKeyDown}
                          >
                            <ha-svg-icon
                              .path=${mdiDragHorizontalVariant}
                            ></ha-svg-icon>
                          </span>
                          <ha-tooltip
                            for="move-media-${index}"
                            trigger="focus"
                            association="description"
                          >
                            ${renderMoveShortcutHint(
                              this._localize("ui.common.move_up"),
                              this._localize("ui.common.move_down")
                            )}
                          </ha-tooltip>
                        `
                      : nothing
                  }
                  ${this._renderPicker(undefined, value, index, this._multiValueChanged)}
                </div>
              `
            )}
          </div>
        </ha-sortable>
        ${this._renderPicker(this.helper, undefined, values.length, this._multiValueChanged)}
      `;
    }

    return this._renderPicker(
      this.helper,
      Array.isArray(this.value) ? this.value[0] : this.value
    );
  }

  static styles = css`
    .media-row {
      display: flex;
      align-items: center;
      gap: var(--ha-space-2);
    }

    .media-row > ha-media-item-picker {
      flex: 1;
      min-width: 0;
    }

    .handle {
      display: grid;
      place-items: center;
      flex: none;
      width: var(--ha-space-10);
      min-height: var(--ha-space-10);
      border-radius: var(--ha-border-radius-sm);
      color: var(--secondary-text-color);
      cursor: grab;
    }

    .handle:focus-visible {
      outline: 2px solid var(--primary-color);
    }

    .handle:active {
      cursor: grabbing;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-selector-media": HaMediaSelector;
  }
}
