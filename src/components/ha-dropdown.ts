import Dropdown from "@home-assistant/webawesome/dist/components/dropdown/dropdown";
import { css, type CSSResultGroup } from "lit";
import { customElement, property } from "lit/decorators";
import type { HaDropdownItem } from "./ha-dropdown-item";
import type { HaIconButton } from "./ha-icon-button";

/**
 * Event type for the ha-dropdown component when an item is selected.
 * @param TValue - The type of the selected item's `value`.
 * @param TData - The type of the selected item's `data` when set on `ha-dropdown-item`.
 */
export type HaDropdownSelectEvent<TValue = string, TData = undefined> = [
  TData,
] extends [undefined]
  ? CustomEvent<{
      item: Omit<HaDropdownItem, "value"> & { value: TValue };
    }>
  : CustomEvent<{
      item: Omit<HaDropdownItem, "value"> & { value: TValue; data: TData };
    }>;

/**
 * Home Assistant dropdown component
 *
 * @element ha-dropdown
 * @extends {Dropdown}
 *
 * @summary
 * A dropdown based on the webawesome dropdown, with Home Assistant theming.
 *
 */
@customElement("ha-dropdown")
// @ts-ignore Allow to set an alternative anchor element
export class HaDropdown extends Dropdown {
  @property({ attribute: false }) dropdownTag = "ha-dropdown";

  @property({ attribute: false }) dropdownItemTag = "ha-dropdown-item";

  public get anchorElement(): HTMLElement | undefined {
    // @ts-ignore Allow to set an anchor element on popup
    const anchor: unknown = this.popup?.anchor;

    return anchor instanceof HTMLElement ? anchor : undefined;
  }

  public set anchorElement(element: HTMLElement | undefined) {
    // @ts-ignore Allow to get the current anchor element from popup
    if (!this.popup) {
      return;
    }

    // @ts-ignore
    if (this.popup.anchor && this.popup.anchor.localName === "ha-icon-button") {
      // @ts-ignore
      (this.popup.anchor as HaIconButton).selected = false;
    }

    // @ts-ignore Allow to get the current anchor element from popup
    this.popup.anchor = element;
  }

  /** Recalculate popup position when the anchor moved without resizing. */
  public reposition(): void {
    // @ts-ignore popup is protected on Dropdown
    this.popup?.reposition();
  }

  /** Get the slotted trigger button, a <wa-button> or <button> element */
  // @ts-ignore Override parent method to be able to use alternative anchor
  // eslint-disable-next-line @typescript-eslint/naming-convention
  private override getTrigger(): HTMLElement | null {
    if (this.anchorElement) {
      return this.anchorElement;
    }
    // @ts-ignore fallback to default trigger slot if no anchorElement is set
    return super.getTrigger();
  }

  // @ts-ignore
  // eslint-disable-next-line @typescript-eslint/naming-convention
  private override async showMenu() {
    // Flip away from the safe areas instead of opening into them, where the
    // max-height below would squeeze the menu.
    const styles = getComputedStyle(this);
    // @ts-ignore flipPadding is typed as a number, floating-ui accepts sides
    this.popup.flipPadding = {
      top: parseFloat(styles.getPropertyValue("--safe-area-inset-top")) || 0,
      bottom:
        parseFloat(styles.getPropertyValue("--safe-area-inset-bottom")) || 0,
    };
    // @ts-ignore
    await super.showMenu();
    const triggerElement = this.getTrigger();
    if (triggerElement && triggerElement.localName === "ha-icon-button") {
      (triggerElement as HaIconButton).selected = true;
    }
  }

  // @ts-ignore
  // eslint-disable-next-line @typescript-eslint/naming-convention
  private override async hideMenu() {
    const triggerElement = this.getTrigger();
    if (triggerElement && triggerElement.localName === "ha-icon-button") {
      (triggerElement as HaIconButton).selected = false;
    }
    // @ts-ignore
    await super.hideMenu();
  }

  static get styles(): CSSResultGroup {
    return [
      Dropdown.styles,
      css`
        :host {
          font-size: var(--ha-dropdown-font-size, var(--ha-font-size-m));
          --wa-color-surface-raised: var(
            --card-background-color,
            var(--ha-dialog-surface-background, var(--mdc-theme-surface, #fff))
          );
        }

        #menu {
          padding: var(--ha-space-1);
          --auto-size-available-width: calc(
            var(--safe-width, 100vw) - var(--ha-space-5)
          );
        }
        wa-popup::part(popup) {
          z-index: 200;
        }

        /* The auto size ignores safe areas, so a long menu could end up
           behind the Android navigation bar or the notch. */
        wa-popup[data-current-placement^="bottom"] #menu {
          max-height: calc(
            var(--auto-size-available-height) - var(
                --safe-area-inset-bottom,
                0px
              )
          ) !important;
        }
        wa-popup[data-current-placement^="top"] #menu {
          max-height: calc(
            var(--auto-size-available-height) - var(--safe-area-inset-top, 0px)
          ) !important;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-dropdown": HaDropdown;
  }
}
