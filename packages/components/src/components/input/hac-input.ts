import { css, html, nothing } from "lit";
import { property } from "lit/decorators.js";
import { ifDefined } from "lit/directives/if-defined.js";
import { live } from "lit/directives/live.js";
import { closePath } from "../../icons/close";
import { eyePath } from "../../icons/eye";
import { eyeOffPath } from "../../icons/eye-off";
import { renderIcon } from "../../icons/render-icon";
import { submitImplicitly } from "../../utils/element/form";
import { TextFieldBase } from "../../utils/field/text-field-base";
import type { HacInputTranslations, HacInputType } from "./types";

/** Tag name of the element. */
export const TAG_NAME = "hac-input";

/**
 * The attributes, methods and events follow the native `input` and
 * `wa-input`. It takes part in forms like a native input, with its `name`,
 * `value` and validation.
 *
 * - Always set `label`, also on a field without a visible label, like a
 *   search field: with `hide-label` it stays the name for screen readers.
 * - An error shows once someone changed the value and left the field, or
 *   tried to submit the form, never while they just tab through. It replaces
 *   the hint. The text is `error`, else the one from `setCustomValidity()`,
 *   else a translation of the failed constraint like
 *   `translations.valueMissing`, else the browser's message.
 * - `form.checkValidity()` shows the errors too, because the field can't
 *   tell it apart from a submit.
 * - `error` is for messages from the server or the parent. It shows right
 *   away and blocks the form until it is cleared.
 * - Fields that aren't `required` show "Optional" after the label. Turn it
 *   off with `hide-optional` in forms where most fields are optional.
 * - Buttons in the `end` slot get their own name, like "Copy entity ID".
 *   They are read after the input, never as part of its name.
 *
 * @element hac-input
 *
 * @summary
 * Text field with its label above the box, help text behind an (i), and a
 * hint or error below.
 *
 * @slot label - The label, when it needs more than text. Overrides `label`.
 * @slot description - Help text with links for the (i). Overrides `description`.
 * @slot hint - The hint, when it needs more than text. Overrides `hint`.
 * @slot start - Content before the input, like an icon.
 * @slot end - Content after the input, like a button.
 *
 * @csspart form-control - The whole field.
 * @csspart label-row - The row with the label, "Optional" and the (i).
 * @csspart form-control-label - The `label` element.
 * @csspart optional - The "Optional" marker.
 * @csspart description-button - The `hac-info-button` that opens the description.
 * @csspart input-wrapper - The box around the input.
 * @csspart input - The native `input` element.
 * @csspart prefix - The text before the value.
 * @csspart suffix - The text after the value.
 * @csspart clear-button - The clear button.
 * @csspart password-toggle-button - The button that shows the password.
 * @csspart hint - The hint.
 * @csspart error - The error.
 *
 * @cssprop {<length>} [--hac-field-min-height=44px] - Minimum height of the box. The buttons in it are 8px smaller.
 * @cssprop {<length>} [--hac-field-border-radius=16px] - Corner radius of the box.
 * @cssprop {<color>} --hac-field-background - Background of the box.
 * @cssprop {<color>} --hac-field-border-color - Border of the box.
 * @cssprop {<color>} --hac-field-focus-color - Border of the box while focused.
 * @cssprop {<color>} --hac-field-error-color - Border of the box and text of an error.
 *
 * @cssstate user-invalid - The field shows an error.
 * @cssstate blank - The field is empty.
 *
 * @fires input - The value changed while typing.
 * @fires change - The value was committed, like when leaving the field.
 * @fires hac-input-clear - The clear button emptied the field.
 */
export class HacInput extends TextFieldBase<HacInputTranslations> {
  /** Read case-insensitively, like the native attribute. */
  @property({
    reflect: true,
    converter: {
      fromAttribute: (value: string | null) => (value || "text").toLowerCase(),
    },
  })
  public type: HacInputType = "text";

  /** Adds a button that empties the field, while it has a value. */
  @property({ type: Boolean, attribute: "with-clear" }) public withClear =
    false;

  /** Adds a button that shows the password, for `type="password"`. */
  @property({ type: Boolean, reflect: true, attribute: "password-toggle" })
  public passwordToggle = false;

  /** Whether the password is shown as text. */
  @property({ type: Boolean, attribute: "password-visible" })
  public passwordVisible = false;

  /** Hides the browser's buttons that step a number up and down. */
  @property({ type: Boolean, reflect: true, attribute: "without-spin-buttons" })
  public withoutSpinButtons = false;

  /** Fixed text before the value, like `light.`. Read after the hint. */
  @property({ attribute: "input-prefix" }) public inputPrefix?: string;

  /** Fixed text after the value, like `°C`. Read after the hint. */
  @property({ attribute: "input-suffix" }) public inputSuffix?: string;

  /** Id of the native input, for browsers that fill in forms by id. */
  @property({ attribute: "input-id" }) public inputId?: string;

  @property() public pattern?: string;

  @property() public min?: number | string;

  @property() public max?: number | string;

  @property() public step?: number | "any";

  @property({
    converter: {
      fromAttribute: (value: string | null) =>
        value !== null && value !== "off",
    },
  })
  public autocorrect = false;

  declare protected control?: HTMLInputElement;

  /** Opens the browser's picker, like the calendar of a date field. */
  public showPicker(): void {
    // From Chrome 99 and Safari 16
    this.control?.showPicker?.();
  }

  public stepUp(): void {
    this.renderPending();
    this.control?.stepUp();
    this.value = this.control?.value;
  }

  public stepDown(): void {
    this.renderPending();
    this.control?.stepDown();
    this.value = this.control?.value;
  }

  protected defaultTranslations(): HacInputTranslations {
    return {
      ...super.defaultTranslations(),
      clear: "Clear",
      showPassword: "Show password",
    };
  }

  protected controlId(): string {
    return this.inputId || "input";
  }

  // Like native fields, passwords aren't restored on back navigation
  protected formState(value: string): string | null {
    return this.type === "password" ? null : value;
  }

  protected extraDescribedByIds(): string[] {
    const ids: string[] = [];
    if (this.inputPrefix) {
      ids.push("prefix");
    }
    if (this.inputSuffix) {
      ids.push("suffix");
    }
    return ids;
  }

  protected hasEndButtons(): boolean {
    return this._showClear || this._showPasswordToggle || super.hasEndButtons();
  }

  protected renderStart() {
    return html`${super.renderStart()}${
      this.inputPrefix
        ? html`<span part="prefix" id="prefix" class="affix"
            >${this.inputPrefix}</span
          >`
        : nothing
    }`;
  }

  protected renderControl() {
    const describedBy = this.describedByIds().join(" ");
    const placeholder =
      this.placeholder || (this.hideLabel ? this.label : undefined);
    // Spell check can send the text to Google, even a visible password
    const isPassword = this.type === "password";
    // defaultValue is the value attribute, also the step base without `min`
    return html`<input
        part="input"
        id=${this.controlId()}
        class="control"
        type=${isPassword && this.passwordVisible ? "text" : this.type}
        name=${ifDefined(this.name)}
        placeholder=${ifDefined(placeholder || undefined)}
        ?disabled=${this.isDisabled()}
        ?readonly=${this.readonly}
        ?required=${this.required}
        pattern=${ifDefined(this.pattern)}
        minlength=${ifDefined(this.minlength)}
        maxlength=${ifDefined(this.maxlength)}
        min=${ifDefined(this.min)}
        max=${ifDefined(this.max)}
        step=${ifDefined(this.step)}
        .defaultValue=${this.defaultValue}
        .value=${live(this.value)}
        autocomplete=${ifDefined(this.autocomplete)}
        autocapitalize=${ifDefined(this.autocapitalize || undefined)}
        autocorrect=${this.autocorrect && !isPassword ? "on" : "off"}
        enterkeyhint=${ifDefined(this.enterkeyhint)}
        inputmode=${ifDefined(this.inputmode)}
        spellcheck=${this.spellcheck && !isPassword ? "true" : "false"}
        aria-label=${ifDefined(this.accessibleLabel || undefined)}
        aria-describedby=${ifDefined(describedBy || undefined)}
        aria-invalid=${this.errorText() ? "true" : "false"}
        @input=${this.handleInput}
        @change=${this.handleChange}
        @blur=${this.handleBlur}
        @keydown=${this._handleKeyDown}
        @animationstart=${this.handleAnimationStart}
      />${
        this.inputSuffix
          ? html`<span part="suffix" id="suffix" class="affix"
              >${this.inputSuffix}</span
            >`
          : nothing
      }`;
  }

  protected renderEnd() {
    return html`${
      this._showClear
        ? html`<button
            part="clear-button"
            class="icon-button"
            type="button"
            aria-label=${this.texts.clear}
            @click=${this._handleClear}
          >
            ${renderIcon(closePath)}
          </button>`
        : nothing
    }${
      this._showPasswordToggle
        ? html`<button
            part="password-toggle-button"
            class="icon-button"
            type="button"
            aria-label=${this.texts.showPassword}
            aria-pressed=${this.passwordVisible ? "true" : "false"}
            @click=${this._handlePasswordToggle}
          >
            ${renderIcon(this.passwordVisible ? eyeOffPath : eyePath)}
          </button>`
        : nothing
    }${super.renderEnd()}`;
  }

  private get _showClear(): boolean {
    return (
      this.withClear &&
      Boolean(this.value) &&
      !this.isDisabled() &&
      !this.readonly
    );
  }

  private get _showPasswordToggle(): boolean {
    return (
      this.passwordToggle && this.type === "password" && !this.isDisabled()
    );
  }

  private _handleKeyDown(ev: KeyboardEvent): void {
    if (
      ev.key !== "Enter" ||
      ev.isComposing ||
      // Safari sends the Enter that confirms an IME entry after composing ends
      ev.keyCode === 229 ||
      ev.shiftKey ||
      ev.ctrlKey ||
      ev.metaKey ||
      ev.altKey
    ) {
      return;
    }
    this.syncFromNativeControl();
    // Submits like a native input, unless a listener further out handled it
    setTimeout(() => {
      const form = this.form;
      if (ev.defaultPrevented || !form) {
        return;
      }
      submitImplicitly(form);
    });
  }

  private _handleClear(): void {
    this.value = "";
    this.dirty = true;
    if (this.control) {
      this.control.value = "";
    }
    this.syncValidity();
    this.dispatchEvent(
      new CustomEvent("hac-input-clear", { bubbles: true, composed: true })
    );
    this.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    this.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    // The button goes away with the value
    this.control?.focus();
  }

  private _handlePasswordToggle(): void {
    this.passwordVisible = !this.passwordVisible;
  }

  static styles = [
    TextFieldBase.styles,
    css`
      .control::-webkit-search-cancel-button,
      .control::-webkit-search-decoration {
        -webkit-appearance: none;
      }

      /* Edge's own password button, next to ours */
      :host([password-toggle]) .control::-ms-reveal {
        display: none;
      }

      :host([without-spin-buttons]) .control::-webkit-inner-spin-button,
      :host([without-spin-buttons]) .control::-webkit-outer-spin-button {
        -webkit-appearance: none;
        margin: 0;
      }

      :host([without-spin-buttons]) .control {
        -moz-appearance: textfield;
      }

      .affix {
        flex: none;
        color: var(--_secondary-color);
        font-size: var(--ha-font-size-l, 16px);
        line-height: 20px;
        white-space: nowrap;
      }

      /* The prefix reads as part of the value, like light.kitchen */
      #prefix {
        margin-inline-end: calc(var(--ha-space-2, 8px) * -1);
      }

      #suffix {
        margin-inline-start: calc(var(--ha-space-1, 4px) * -1);
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "hac-input": HacInput;
  }
}
