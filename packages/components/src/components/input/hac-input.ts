import { css, html, nothing, type PropertyValues } from "lit";
import { property, query, state } from "lit/decorators.js";
import { ifDefined } from "lit/directives/if-defined.js";
import { live } from "lit/directives/live.js";
import { closePath } from "../../icons/close";
import { eyePath } from "../../icons/eye";
import { eyeOffPath } from "../../icons/eye-off";
import { renderIcon } from "../../icons/render-icon";
import { submitImplicitly } from "../../utils/element/form";
import { supportsFormInternals } from "../../utils/element/internals";
import { FieldBase } from "../../utils/field/field-base";
import {
  type HacInputTranslations,
  type HacInputType,
  type HacInputValidityKey,
  VALIDITY_KEYS,
} from "./types";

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
export class HacInput extends FieldBase<HacInputTranslations> {
  static formAssociated = true;

  /** Read case-insensitively, like the native attribute. */
  @property({
    reflect: true,
    converter: {
      fromAttribute: (value: string | null) => (value || "text").toLowerCase(),
    },
  })
  public type: HacInputType = "text";

  /** The current value. */
  @property({ attribute: false })
  public get value(): string {
    return this._value ?? this.defaultValue;
  }

  public set value(value: string | null | undefined) {
    this._value = value ?? "";
  }

  /** The initial value, which a form reset goes back to. */
  @property({ attribute: "value" }) public defaultValue = "";

  @property() public placeholder?: string;

  /** Name of the value in the form data. */
  @property({ reflect: true }) public name?: string;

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

  @property({ type: Number }) public minlength?: number;

  @property({ type: Number }) public maxlength?: number;

  @property() public min?: number | string;

  @property() public max?: number | string;

  @property() public step?: number | "any";

  @property() public autocomplete?: string;

  // eslint-disable-next-line lit/no-native-attributes
  @property() public autocapitalize = "";

  @property({
    converter: {
      fromAttribute: (value: string | null) =>
        value !== null && value !== "off",
    },
  })
  public autocorrect = false;

  /** Focuses the input once it is rendered. */
  // eslint-disable-next-line lit/no-native-attributes
  @property({ type: Boolean }) public autofocus = false;

  // eslint-disable-next-line lit/no-native-attributes
  @property() public enterkeyhint?: string;

  // eslint-disable-next-line lit/no-native-attributes
  @property() public inputmode?: string;

  @property({
    converter: {
      fromAttribute: (value: string | null) =>
        value !== null && value !== "false",
    },
  })
  // eslint-disable-next-line lit/no-native-attributes
  public spellcheck = true;

  @query("input") private _input?: HTMLInputElement;

  @state() private _userInvalid = false;

  @state() private _failedConstraint?: HacInputValidityKey;

  // The browser's text for it, which can change with the same key, like
  // rangeUnderflow when `min` changes
  @state() private _nativeMessage = "";

  @state() private _customValidity = "";

  @state() private _formDisabled = false;

  private _value?: string;

  private _dirty = false;

  private _checking = false;

  // The value the input got on the last render, to tell autofill apart
  private _renderedValue?: string;

  private readonly _internals?: ElementInternals;

  constructor() {
    super();
    if (supportsFormInternals()) {
      this._internals = this.attachInternals();
    }
    this.addEventListener("invalid", this._handleInvalid);
    this.addEventListener("focusin", this._syncFromNativeInput);
  }

  /** The form the field belongs to. */
  public get form(): HTMLFormElement | null {
    return this._internals?.form ?? null;
  }

  public get validity(): ValidityState | undefined {
    return this._internals?.validity ?? this._input?.validity;
  }

  /** The error the field would show, even before it shows it. */
  public get validationMessage(): string {
    return this.error || this._customValidity || this._constraintMessage();
  }

  public focus(options?: FocusOptions): void {
    this._input?.focus(options);
  }

  public blur(): void {
    this._input?.blur();
  }

  public select(): void {
    this._renderPending();
    this._input?.select();
  }

  public setSelectionRange(
    start: number,
    end: number,
    direction?: "forward" | "backward" | "none"
  ): void {
    this._renderPending();
    this._input?.setSelectionRange(start, end, direction);
  }

  public setRangeText(
    replacement: string,
    start?: number,
    end?: number,
    selectMode?: SelectionMode
  ): void {
    this._renderPending();
    const input = this._input;
    if (!input) {
      return;
    }
    if (start === undefined || end === undefined) {
      input.setRangeText(replacement);
    } else {
      input.setRangeText(replacement, start, end, selectMode);
    }
    this.value = input.value;
  }

  /** Opens the browser's picker, like the calendar of a date field. */
  public showPicker(): void {
    // From Chrome 99 and Safari 16
    this._input?.showPicker?.();
  }

  public stepUp(): void {
    this._renderPending();
    this._input?.stepUp();
    this.value = this._input?.value;
  }

  public stepDown(): void {
    this._renderPending();
    this._input?.stepDown();
    this.value = this._input?.value;
  }

  /**
   * Marks the field invalid with `message`, shown like a failed constraint.
   * An empty string makes it valid again.
   */
  public setCustomValidity(message: string): void {
    this._customValidity = message;
    this._syncValidity();
  }

  /** Whether the value is valid. Doesn't show an error. */
  public checkValidity(): boolean {
    this._syncFromNativeInput();
    this._renderPending();
    const input = this._input;
    this._syncValidity();
    if (!this._internals) {
      // Disabled and readonly fields aren't validated, like with internals
      if (input && !input.willValidate) {
        return true;
      }
      return !(this.error || this._customValidity || this._failedConstraint);
    }
    this._checking = true;
    try {
      return this._internals.checkValidity();
    } finally {
      this._checking = false;
    }
  }

  /** Whether the value is valid. Shows the error and focuses the field if not. */
  public reportValidity(): boolean {
    const valid = this.checkValidity();
    if (!valid) {
      this._showError();
      this.focus();
    }
    return valid;
  }

  public formResetCallback(): void {
    this._value = undefined;
    this._dirty = false;
    this._userInvalid = false;
    // Also when the value stays the same, to drop a half typed entry like `-`
    // in a number field, which reads as an empty value
    if (this._input) {
      this._input.value = this.defaultValue;
    }
    this.requestUpdate("value");
  }

  public formStateRestoreCallback(restored: string | null): void {
    this.value = restored;
  }

  public formDisabledCallback(disabled: boolean): void {
    this._formDisabled = disabled;
    // For our own `disabled`, the browser calls this while Lit reflects the
    // attribute, after rendering. Lit drops changes made then, so render again.
    if (this.isUpdatePending) {
      this.updateComplete.then(() => this.requestUpdate());
    }
  }

  protected defaultTranslations(): HacInputTranslations {
    return {
      ...super.defaultTranslations(),
      clear: "Clear",
      showPassword: "Show password",
    };
  }

  protected isDisabled(): boolean {
    return this.disabled || this._formDisabled;
  }

  protected controlId(): string {
    return this.inputId || "input";
  }

  protected errorText(): string | undefined {
    if (this.error) {
      return this.error;
    }
    // Disabled and readonly fields aren't validated
    if (!this._userInvalid || this.isDisabled() || this.readonly) {
      return undefined;
    }
    return this._customValidity || this._constraintMessage() || undefined;
  }

  protected focusControl(): void {
    this._input?.focus();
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

  protected firstUpdated(changedProps: PropertyValues<this>): void {
    super.firstUpdated(changedProps);
    if (this.autofocus) {
      this._input?.focus();
    }
  }

  protected updated(changedProps: PropertyValues<this>): void {
    super.updated(changedProps);
    const input = this._input;
    // The browser sanitizes some values, like text in a number field
    if (input && input.value !== this.value) {
      this._value = input.value;
      this.requestUpdate("value");
    }
    this._renderedValue = input?.value ?? this.value;
    this._syncValidity();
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
        @input=${this._handleInput}
        @change=${this._handleChange}
        @blur=${this._handleBlur}
        @keydown=${this._handleKeyDown}
        @animationstart=${this._handleAnimationStart}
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

  /** The text for the failed constraint, if any. */
  private _constraintMessage(): string {
    const key = this._failedConstraint;
    if (!key) {
      return "";
    }
    return this.texts[key] || this._nativeMessage;
  }

  private _syncValidity(): void {
    const input = this._input;
    if (!input) {
      return;
    }
    const custom = this.error || this._customValidity;
    const internals = this._internals;
    if (!internals) {
      // So `validity` shows it too
      input.setCustomValidity(custom);
    }
    const failed = VALIDITY_KEYS.find((key) => input.validity[key]);
    if (failed !== this._failedConstraint) {
      this._failedConstraint = failed;
    }
    // Without internals, the input has the custom text then, which wins anyway
    if (!failed || internals || !custom) {
      const nativeMessage = failed ? input.validationMessage : "";
      if (nativeMessage !== this._nativeMessage) {
        this._nativeMessage = nativeMessage;
      }
    }
    if (!internals) {
      return;
    }
    // Like native fields, passwords aren't restored on back navigation
    internals.setFormValue(
      input.value,
      this.type === "password" ? null : input.value
    );
    const flags: ValidityStateFlags = {};
    for (const key of VALIDITY_KEYS) {
      if (input.validity[key]) {
        flags[key] = true;
      }
    }
    if (custom) {
      flags.customError = true;
    }
    if (custom || failed) {
      // An empty message would count as valid
      internals.setValidity(
        flags,
        custom || this._constraintMessage() || " ",
        input
      );
    } else {
      internals.setValidity({});
    }
    this._setState("user-invalid", Boolean(this.errorText()));
    this._setState("blank", !input.value);
  }

  private _setState(name: string, on: boolean): void {
    try {
      if (on) {
        this._internals?.states.add(name);
      } else {
        this._internals?.states.delete(name);
      }
    } catch (_err) {
      // Before Chrome 125, custom state names had to start with --
    }
  }

  // Autofill and password managers can fill in the input without an input
  // event, so this takes over the value and sends one. Only once our value is
  // rendered: before, the input can still have an older or sanitized value,
  // which isn't autofill.
  private _syncFromNativeInput = (): void => {
    const input = this._input;
    if (
      !input ||
      this.value !== this._renderedValue ||
      input.value === this._renderedValue
    ) {
      return;
    }
    this._value = input.value;
    this._renderedValue = input.value;
    this.requestUpdate("value");
    // Before the event reaches listeners outside, like in _handleInput
    this._syncValidity();
    this.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
  };

  private _handleInput(ev: Event): void {
    this._value = (ev.target as HTMLInputElement).value;
    this._renderedValue = this._value;
    this._dirty = true;
    this.requestUpdate("value");
    // Before the event reaches listeners outside, which may read the form
    this._syncValidity();
  }

  // The native change event doesn't leave the shadow root. Composed like
  // wa-input's, so listeners outside the parent's shadow root get it too.
  private _handleChange(): void {
    this._syncFromNativeInput();
    this.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
  }

  private _handleBlur(): void {
    if (this._dirty) {
      this._userInvalid = true;
    }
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
    this._syncFromNativeInput();
    // Submits like a native input, unless a listener further out handled it
    setTimeout(() => {
      const form = this.form;
      if (ev.defaultPrevented || !form) {
        return;
      }
      submitImplicitly(form);
    });
  }

  private _handleAnimationStart(ev: AnimationEvent): void {
    if (ev.animationName === "hac-autofill") {
      this._syncFromNativeInput();
    }
  }

  // Fired by form submission and checkValidity(); only submission shows it
  private _handleInvalid = (): void => {
    if (!this._checking) {
      this._showError();
    }
  };

  /**
   * Renders what was set right before, like a value or `required`, so the
   * native input works with it.
   */
  private _renderPending(): void {
    if (this.hasUpdated && this.isUpdatePending) {
      this.performUpdate();
    }
  }

  // Renders right away: the browser or reportValidity() focuses the field next,
  // and screen readers read the error with it only if it's already there
  private _showError(): void {
    this._userInvalid = true;
    if (this.hasUpdated) {
      this.performUpdate();
    }
  }

  private _handleClear(): void {
    this.value = "";
    this._dirty = true;
    if (this._input) {
      this._input.value = "";
    }
    this._syncValidity();
    this.dispatchEvent(
      new CustomEvent("hac-input-clear", { bubbles: true, composed: true })
    );
    this.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    this.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    // The button goes away with the value
    this._input?.focus();
  }

  private _handlePasswordToggle(): void {
    this.passwordVisible = !this.passwordVisible;
  }

  static styles = [
    FieldBase.styles,
    css`
      .control::placeholder {
        color: var(--_secondary-color);
        opacity: 1;
      }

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

      /* Starts with autofill, which can fill in the value without an event */
      .control:-webkit-autofill {
        animation: hac-autofill 1ms;
      }

      @keyframes hac-autofill {
        from {
          opacity: 1;
        }
        to {
          opacity: 1;
        }
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "hac-input": HacInput;
  }
}
