import { mdiMenuDown } from "@mdi/js";
import type { TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import memoizeOne from "memoize-one";
import "./ha-dropdown";
import "./ha-dropdown-item";
import "./ha-icon";
import "./ha-svg-icon";

export interface SelectOption {
  label: string;
  value: string;
  iconPath?: string;
  icon?: string;
}

@customElement("ha-control-select-menu")
export class HaControlSelectMenu extends LitElement {
  @property({ type: Boolean, attribute: "show-arrow" })
  public showArrow = false;

  @property({ type: Boolean, attribute: "hide-label" })
  public hideLabel = false;

  @property({ type: Boolean })
  public disabled = false;

  @property({ type: Boolean })
  public required = false;

  @property()
  public label?: string;

  @property()
  public value?: string;

  @property({ attribute: false }) public options: SelectOption[] = [];

  @property({ attribute: false })
  public renderIcon?: (value: string) => TemplateResult<1> | typeof nothing;

  @query("button") private _triggerButton!: HTMLButtonElement;

  public override render() {
    if (this.disabled) {
      return this._renderTrigger();
    }

    return html`
      <ha-dropdown placement="bottom" @wa-show=${this._showDropdown}>
        ${this._renderTrigger()} ${this.options.map(this._renderOption)}
      </ha-dropdown>
    `;
  }

  private _renderTrigger() {
    const selectedText = this.getValueObject(this.options, this.value)?.label;

    const classes = {
      "select-disabled": this.disabled,
      "select-required": this.required,
      "select-no-value": !selectedText,
    };

    return html`<button
      ?disabled=${this.disabled}
      slot="trigger"
      class="select-anchor ${classMap(classes)}"
    >
      ${this._renderIcon()}
      <div class="content">
        <p
          id="label"
          class="label ${classMap({ "visually-hidden": this.hideLabel })}"
        >
          ${this.label}
        </p>
        ${selectedText ? html`<p class="value">${selectedText}</p>` : nothing}
      </div>
      ${this._renderArrow()}
    </button>`;
  }

  private _renderOption = (option: SelectOption) =>
    html`<ha-dropdown-item
      .value=${option.value}
      .selected=${this.value === option.value}
      >${
        option.iconPath
          ? html`<ha-svg-icon
              slot="icon"
              .path=${option.iconPath}
            ></ha-svg-icon>`
          : option.icon
            ? html`<ha-icon slot="icon" .icon=${option.icon}></ha-icon>`
            : this.renderIcon
              ? html`<span slot="icon">${this.renderIcon(option.value)}</span>`
              : nothing
      }
      ${option.label}</ha-dropdown-item
    >`;

  private _renderArrow() {
    if (!this.showArrow) {
      return nothing;
    }

    return html`
      <div class="icon">
        <ha-svg-icon .path=${mdiMenuDown}></ha-svg-icon>
      </div>
    `;
  }

  private _renderIcon() {
    const value = this.getValueObject(this.options, this.value);
    const defaultIcon = this.querySelector("[slot='icon']");

    return html`
      <div class="icon">
        ${
          value?.iconPath
            ? html`<ha-svg-icon
                slot="icon"
                .path=${value.iconPath}
              ></ha-svg-icon>`
            : value?.icon
              ? html`<ha-icon slot="icon" .icon=${value.icon}></ha-icon>`
              : this.renderIcon && this.value
                ? this.renderIcon(this.value)
                : defaultIcon
                  ? html`<slot name="icon"></slot>`
                  : nothing
        }
      </div>
    `;
  }

  private _showDropdown() {
    this.style.setProperty(
      "--control-select-menu-width",
      `${this._triggerButton.offsetWidth}px`
    );
  }

  private getValueObject = memoizeOne(
    (options: SelectOption[], value?: string) =>
      options.find((option) => option.value === value)
  );

  static override styles = [
    css`
      :host {
        display: inline-block;
        --control-select-menu-focus-color: var(--secondary-text-color);
        --control-select-menu-text-color: var(--primary-text-color);
        --control-select-menu-background-color: var(--disabled-color);
        --control-select-menu-background-opacity: 0.2;
        --control-select-menu-border-radius: var(--ha-border-radius-lg);
        --control-select-menu-height: 48px;
        --control-select-menu-padding: 6px 10px;
        --mdc-icon-size: 20px;
        --ha-ripple-color: var(--secondary-text-color);
        font-size: var(--ha-font-size-m);
        line-height: 1.4;
        width: auto;
        -webkit-tap-highlight-color: transparent;
      }
      .select-anchor {
        border: none;
        text-align: left;
        color: var(--primary-text-color);
        height: var(--control-select-menu-height);
        padding: var(--control-select-menu-padding);
        overflow: hidden;
        position: relative;
        cursor: pointer;
        display: flex;
        flex-direction: row;
        align-items: center;
        border-radius: var(--control-select-menu-border-radius);
        box-sizing: border-box;
        outline: none;
        overflow: hidden;
        background: none;
        /* Stacking context so Safari before 16.4 clips composited children
           to the border radius (WebKit 68196). Remove when the [legacy]
           Safari floor is 16.4. */
        z-index: 0;
        transition:
          box-shadow 180ms ease-in-out,
          color 180ms ease-in-out;
        gap: 10px;
        width: 100%;
        user-select: none;
        font-family: var(--ha-font-family-body, inherit);
        font-style: normal;
        font-weight: var(--ha-font-weight-normal);
        letter-spacing: 0.25px;
      }
      .select-anchor:hover {
        --control-select-menu-background-color: var(
          --ha-color-on-neutral-quiet
        );
      }

      .content {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        justify-content: center;
        flex: 1;
        overflow: hidden;
      }

      .content p {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        min-width: 0;
        width: 100%;
        margin: auto;
      }

      .label {
        font-size: var(--ha-font-size-s);
        letter-spacing: 0.4px;
      }
      .select-no-value .label {
        font-size: inherit;
        line-height: inherit;
        letter-spacing: inherit;
      }

      .content .value {
        font-size: var(--ha-font-size-m);
      }

      .content .visually-hidden {
        position: absolute;
        overflow: hidden;
        clip: rect(0 0 0 0);
        height: 1px;
        width: 1px;
        margin: -1px;
        padding: 0;
        border: 0;
      }

      .select-anchor:focus-visible {
        box-shadow: 0 0 0 2px var(--control-select-menu-focus-color);
      }

      .select-anchor::before {
        content: "";
        position: absolute;
        top: 0;
        left: 0;
        height: 100%;
        width: 100%;
        background-color: var(--control-select-menu-background-color);
        transition:
          background-color 180ms ease-in-out,
          opacity 180ms ease-in-out;
        opacity: var(--control-select-menu-background-opacity);
      }

      .select-disabled.select-anchor {
        cursor: not-allowed;
        color: var(--disabled-color);
      }

      ha-dropdown::part(menu) {
        min-width: var(--control-select-menu-width);
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-control-select-menu": HaControlSelectMenu;
  }
}
