import { css, html, LitElement, nothing } from "lit";
import { customElement } from "lit/decorators";
import "../../components/ha-adaptive-dialog";
import "../../components/ha-icon";
import "../../components/ha-icon-next";
import "../../components/ha-svg-icon";
import "../../components/item/ha-list-item-button";
import "../../components/list/ha-list-base";
import { DialogMixin } from "../dialog-mixin";
import type { ListItem, ListItemsDialogParams } from "./show-list-items-dialog";
import type { HaListBase } from "../../components/list/ha-list-base";

@customElement("dialog-list-items")
export class ListItemsDialog extends DialogMixin<ListItemsDialogParams>(
  LitElement
) {
  private async _itemClicked(ev: CustomEvent): Promise<void> {
    const item = (ev.currentTarget as HTMLElement & { item?: ListItem }).item;
    if (!item) {
      return;
    }
    await this.closeDialog();
    item.action();
  }

  private _handleTab(ev: KeyboardEvent) {
    if (ev.key !== "Tab" || !this.params?.tabNavigation) {
      return;
    }
    const list = ev.currentTarget as HaListBase;
    const last = list.items.length - 1;
    const index = list.getActiveItemIndex();
    if (ev.shiftKey ? index <= 0 : index >= last) {
      list.setActiveItemIndex(ev.shiftKey ? last : 0);
      return;
    }
    ev.preventDefault();
    list.moveActiveItem(ev.shiftKey ? "previous" : "next");
  }

  protected render() {
    if (!this.params) {
      return nothing;
    }

    return html`
      <ha-adaptive-dialog open header-title=${this.params.title ?? " "}>
        <ha-list-base @keydown=${this._handleTab}>
          ${this.params.items.map(
            (item) => html`
              <ha-list-item-button
                .item=${item}
                .headline=${item.label}
                .supportingText=${item.description}
                @click=${this._itemClicked}
              >
                ${
                  item.iconPath
                    ? html`
                        <ha-svg-icon
                          .path=${item.iconPath}
                          slot="start"
                        ></ha-svg-icon>
                      `
                    : item.icon
                      ? html`
                          <ha-icon icon=${item.icon} slot="start"></ha-icon>
                        `
                      : nothing
                }
                ${
                  item.next
                    ? html`<ha-icon-next slot="end"></ha-icon-next>`
                    : nothing
                }
              </ha-list-item-button>
            `
          )}
        </ha-list-base>
      </ha-adaptive-dialog>
    `;
  }

  static styles = css`
    ha-adaptive-dialog {
      --dialog-content-padding: 0 0 var(--ha-space-4);
      --ha-row-item-padding-inline: var(--ha-space-6);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-list-items": ListItemsDialog;
  }
}
