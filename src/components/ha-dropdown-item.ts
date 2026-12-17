import DropdownItem from "@home-assistant/webawesome/dist/components/dropdown-item/dropdown-item";
import "@home-assistant/webawesome/dist/components/icon/icon";
import {
  mdiCheckboxBlankOutline,
  mdiCheckboxMarked,
  mdiMinusBox,
} from "@mdi/js";
import { css, type CSSResultGroup, html, type PropertyValues } from "lit";
import { customElement, property } from "lit/decorators";
import "./ha-svg-icon";

/**
 * Home Assistant dropdown item component
 *
 * @element ha-dropdown-item
 * @extends {DropdownItem}
 *
 * @summary
 * A dropdown item based on the webawesome dropdown item, with Home Assistant theming.
 * The `danger` variant also colours the icon.
 *
 */
@customElement("ha-dropdown-item")
export class HaDropdownItem extends DropdownItem {
  @property({ type: Boolean, reflect: true }) selected = false;

  @property({ type: Boolean }) indeterminate = false;

  public updated(changedProperties: PropertyValues<this>) {
    super.updated(changedProperties);
    if (
      this.type === "checkbox" &&
      (changedProperties.has("checked") ||
        changedProperties.has("indeterminate") ||
        changedProperties.has("type"))
    ) {
      this.setAttribute(
        "aria-checked",
        this.indeterminate ? "mixed" : this.checked ? "true" : "false"
      );
    }
  }

  protected renderCheckboxIcon() {
    return html`
      <ha-svg-icon
        id="check"
        part="checkmark"
        class=${this.checked || this.indeterminate ? "checked" : ""}
        .path=${
          this.indeterminate
            ? mdiMinusBox
            : this.checked
              ? mdiCheckboxMarked
              : mdiCheckboxBlankOutline
        }
      ></ha-svg-icon>
    `;
  }

  static get styles(): CSSResultGroup {
    return [
      DropdownItem.styles,
      css`
        :host {
          min-height: var(--ha-space-10);
          overflow-wrap: break-word;
        }

        #check {
          visibility: visible;
          flex-shrink: 0;
          color: var(--ha-color-border-neutral-normal);
        }

        #check.checked {
          color: var(--ha-color-fill-primary-loud-resting);
        }

        #icon ::slotted(*) {
          color: var(--ha-color-on-neutral-normal);
        }

        :host([variant="danger"]) #icon ::slotted(*) {
          color: var(--ha-color-on-danger-quiet);
        }

        :host([selected]) {
          font-weight: var(--ha-font-weight-medium);
          color: var(--primary-color);
          background-color: var(--ha-color-fill-primary-quiet-resting);
          --icon-primary-color: var(--primary-color);
        }
        :host([selected]:hover) {
          background-color: var(--ha-color-fill-primary-quiet-hover);
        }

        /* Long submenus, like the label list on a phone, scroll instead of
           running off the screen. */
        #submenu[popover] {
          max-height: calc(100vh - var(--ha-space-4));
          overflow-y: auto;
        }

        /* A declaration with var() can't fall back to the one before it */
        @supports (height: 1dvh) {
          #submenu[popover] {
            max-height: calc(100dvh - var(--ha-space-4));
          }
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-dropdown-item": HaDropdownItem;
  }
}
