import { css, type CSSResultGroup, type PropertyValues } from "lit";
import { property, query, state } from "lit/decorators.js";
import { supportsFormInternals } from "../element/internals";
import { FieldBase, type FieldTranslations } from "./field-base";

export const VALIDITY_KEYS = [
  "valueMissing",
  "typeMismatch",
  "patternMismatch",
  "tooLong",
  "tooShort",
  "rangeUnderflow",
  "rangeOverflow",
  "stepMismatch",
  "badInput",
] as const;

/** A constraint of the native control that the value can fail. */
export type TextFieldValidityKey = (typeof VALIDITY_KEYS)[number];

/** Built-in texts of a text field, with a message per failed constraint. */
export interface TextFieldTranslations
  extends FieldTranslations, Partial<Record<TextFieldValidityKey, string>> {}

/**
 * Base of the fields around a native `input` or `textarea`: the value, form
 * association and validation. Subclasses render the native control with the
 * `control` class and bind `handleInput`, `handleChange`, `handleBlur` and
 * `handleAnimationStart` to it.
 *
 * An error shows once someone changed the value and left the field, or tried
 * to submit the form, never while they just tab through.
 */
export class TextFieldBase<
  T extends TextFieldTranslations = TextFieldTranslations,
> extends FieldBase<T> {
  static formAssociated = true;

  /** The current value. */
  @property({ attribute: false })
  public get value(): string {
    return this._value ?? this.defaultValue;
  }

  public set value(value: string | null | undefined) {
    this._value = value ?? "";
    this._valueSet = true;
    // Also for the same value, so the render clears the mark again
    this.requestUpdate();
  }

  /** The initial value, which a form reset goes back to. */
  @property({ attribute: "value" }) public defaultValue = "";

  @property() public placeholder?: string;

  /** Name of the value in the form data. */
  @property({ reflect: true }) public name?: string;

  @property({ type: Number }) public minlength?: number;

  @property({ type: Number }) public maxlength?: number;

  @property() public autocomplete?: string;

  // eslint-disable-next-line lit/no-native-attributes
  @property() public autocapitalize = "";

  /** Focuses the field once it is rendered. */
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

  @query(".control") protected control?: HTMLInputElement | HTMLTextAreaElement;

  /** Whether the value was changed since the last reset. */
  protected dirty = false;

  @state() private _userInvalid = false;

  @state() private _failedConstraint?: TextFieldValidityKey;

  // The browser's text for it, which can change with the same key, like
  // rangeUnderflow when `min` changes
  @state() private _nativeMessage = "";

  @state() private _customValidity = "";

  @state() private _formDisabled = false;

  private _value?: string;

  // Set since the last render, also to the same value, which Lit doesn't count
  // as a change
  private _valueSet = false;

  // Autofill taken over right before a render, announced after it
  private _adoptedBeforeRender = false;

  private _checking = false;

  // The value the control got on the last render, to tell autofill apart
  private _renderedValue?: string;

  private readonly _internals?: ElementInternals;

  constructor() {
    super();
    // A field in the light DOM leaves the form to its native control
    if (
      (this.constructor as typeof TextFieldBase).formAssociated &&
      supportsFormInternals()
    ) {
      this._internals = this.attachInternals();
    }
    // Captured, since it doesn't bubble from a native control in the light DOM
    this.addEventListener("invalid", this._handleInvalid, true);
    this.addEventListener("focusin", this.syncFromNativeControl);
  }

  /** The form the field belongs to. */
  public get form(): HTMLFormElement | null {
    return this._internals?.form ?? this.control?.form ?? null;
  }

  public get validity(): ValidityState | undefined {
    return this._internals?.validity ?? this.control?.validity;
  }

  /** The error the field would show, even before it shows it. */
  public get validationMessage(): string {
    return this.error || this._customValidity || this._constraintMessage();
  }

  public focus(options?: FocusOptions): void {
    this.control?.focus(options);
  }

  public blur(): void {
    this.control?.blur();
  }

  public select(): void {
    this.renderPending();
    this.control?.select();
  }

  public setSelectionRange(
    start: number,
    end: number,
    direction?: "forward" | "backward" | "none"
  ): void {
    this.renderPending();
    this.control?.setSelectionRange(start, end, direction);
  }

  public setRangeText(
    replacement: string,
    start?: number,
    end?: number,
    selectMode?: SelectionMode
  ): void {
    this.renderPending();
    const control = this.control;
    if (!control) {
      return;
    }
    if (start === undefined || end === undefined) {
      control.setRangeText(replacement);
    } else {
      control.setRangeText(replacement, start, end, selectMode);
    }
    this.value = control.value;
  }

  /**
   * Marks the field invalid with `message`, shown like a failed constraint.
   * An empty string makes it valid again.
   */
  public setCustomValidity(message: string): void {
    this._customValidity = message;
    this.syncValidity();
  }

  /** Whether the value is valid. Doesn't show an error. */
  public checkValidity(): boolean {
    this.syncFromNativeControl();
    this.renderPending();
    const control = this.control;
    this.syncValidity();
    if (!this._internals) {
      // Disabled and readonly fields aren't validated, like with internals
      if (control && !control.willValidate) {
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
    this.dirty = false;
    this._userInvalid = false;
    // Also when the value stays the same, to drop a half typed entry like `-`
    // in a number field, which reads as an empty value
    if (this.control) {
      this.control.value = this.defaultValue;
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

  protected isDisabled(): boolean {
    return this.disabled || this._formDisabled;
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
    this.control?.focus();
  }

  /** The value to restore on back navigation, or `null` for none. */
  protected formState(value: string): string | null {
    return value;
  }

  protected firstUpdated(changedProps: PropertyValues<this>): void {
    super.firstUpdated(changedProps);
    if (this.autofocus) {
      this.control?.focus();
    }
  }

  protected willUpdate(changedProps: PropertyValues<this>): void {
    super.willUpdate(changedProps);
    // Rendering writes the value into the control, which would drop what
    // autofill wrote without an event. A value set since the last render wins.
    if (
      this.hasUpdated &&
      !changedProps.has("value") &&
      this._adoptNativeValue()
    ) {
      this._adoptedBeforeRender = true;
    }
  }

  protected updated(changedProps: PropertyValues<this>): void {
    super.updated(changedProps);
    this._valueSet = false;
    const control = this.control;
    // The browser sanitizes some values, like text in a number field
    if (control && control.value !== this.value) {
      this._value = control.value;
      this.requestUpdate("value");
    }
    this._renderedValue = control?.value ?? this.value;
    this.syncValidity();
    // Once the control and validity are up to date, for listeners that read
    // the form or check validity
    if (this._adoptedBeforeRender) {
      this._adoptedBeforeRender = false;
      this.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    }
  }

  protected syncValidity(): void {
    const control = this.control;
    if (!control) {
      return;
    }
    const custom = this.error || this._customValidity;
    const internals = this._internals;
    if (!internals) {
      // So `validity` shows it too
      control.setCustomValidity(custom);
    }
    const failed = VALIDITY_KEYS.find((key) => control.validity[key]);
    if (failed !== this._failedConstraint) {
      this._failedConstraint = failed;
    }
    // Without internals, the control has the custom text then, which wins anyway
    if (!failed || internals || !custom) {
      const nativeMessage = failed ? control.validationMessage : "";
      if (nativeMessage !== this._nativeMessage) {
        this._nativeMessage = nativeMessage;
      }
    }
    if (!internals) {
      return;
    }
    internals.setFormValue(control.value, this.formState(control.value));
    const flags: ValidityStateFlags = {};
    for (const key of VALIDITY_KEYS) {
      if (control.validity[key]) {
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
        control
      );
    } else {
      internals.setValidity({});
    }
    this._setState("user-invalid", Boolean(this.errorText()));
    this._setState("blank", !control.value);
  }

  // Autofill and password managers can fill in the control without an input
  // event, so this takes over the value and sends one. Only once our value is
  // rendered: before, the control can still have an older or sanitized value,
  // which isn't autofill.
  protected syncFromNativeControl = (): void => {
    if (!this._adoptNativeValue()) {
      return;
    }
    // Rendered right away, with anything else pending, and announced after
    // it, so listeners see the form and validity of the filled value
    this._adoptedBeforeRender = true;
    this.renderPending();
  };

  protected handleInput(ev: Event): void {
    this._value = (ev.target as HTMLInputElement | HTMLTextAreaElement).value;
    this._renderedValue = this._value;
    this.dirty = true;
    this.requestUpdate("value");
    // Before the event reaches listeners outside, which may read the form
    this.syncValidity();
  }

  // The native change event doesn't leave the shadow root. Composed like
  // wa-input's, so listeners outside the parent's shadow root get it too.
  protected handleChange(): void {
    this.syncFromNativeControl();
    this.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
  }

  protected handleBlur(): void {
    if (this.dirty) {
      this._userInvalid = true;
    }
  }

  protected handleAnimationStart(ev: AnimationEvent): void {
    if (ev.animationName === "hac-autofill") {
      this.syncFromNativeControl();
    }
  }

  /**
   * Renders what was set right before, like a value or `required`, so the
   * native control works with it.
   */
  protected renderPending(): void {
    if (this.hasUpdated && this.isUpdatePending) {
      this.performUpdate();
    }
  }

  /** Takes over a value the control got without an event, if any. */
  private _adoptNativeValue(): boolean {
    const control = this.control;
    if (
      !control ||
      this._valueSet ||
      this.value !== this._renderedValue ||
      control.value === this._renderedValue
    ) {
      return false;
    }
    this._value = control.value;
    this._renderedValue = control.value;
    this.requestUpdate("value");
    return true;
  }

  /** The text for the failed constraint, if any. */
  private _constraintMessage(): string {
    const key = this._failedConstraint;
    if (!key) {
      return "";
    }
    return this.texts[key] || this._nativeMessage;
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

  // Fired by form submission and checkValidity(); only submission shows it
  private _handleInvalid = (ev: Event): void => {
    if (!this._checking && (ev.target === this || ev.target === this.control)) {
      this._showError();
    }
  };

  // Renders right away: the browser or reportValidity() focuses the field next,
  // and screen readers read the error with it only if it's already there
  private _showError(): void {
    this._userInvalid = true;
    if (this.hasUpdated) {
      this.performUpdate();
    }
  }

  static styles: CSSResultGroup = [
    FieldBase.styles,
    css`
      .control::placeholder {
        color: var(--_secondary-color);
        opacity: 1;
      }

      /* Autofill can fill in the value without an input event. The browser marks
         the field with :-webkit-autofill then, and the animation on it fires
         animationstart, which handleAnimationStart takes as the signal. The
         keyframes change nothing visible, but need a property to run. */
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
