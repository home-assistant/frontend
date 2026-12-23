import type { PropertyValues } from "lit";
import { property, state } from "lit/decorators.js";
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

/** A constraint that the value can fail. */
export type FieldValidityKey = (typeof VALIDITY_KEYS)[number];

/** Built-in texts of a form field, with a message per failed constraint. */
export interface FormFieldTranslations
  extends FieldTranslations, Partial<Record<FieldValidityKey, string>> {}

/**
 * Base of the fields with a value: form association, validation and when an
 * error shows. Subclasses say which constraints the value fails with
 * `readConstraints()`, and call `handleBlur()` when someone leaves the field.
 *
 * An error shows once someone changed the value and left the field, or tried
 * to submit the form, never while they just tab through.
 */
export abstract class FormFieldBase<
  T extends FormFieldTranslations = FormFieldTranslations,
> extends FieldBase<T> {
  static formAssociated = true;

  /** The current value. */
  @property({ attribute: false })
  public get value(): string {
    return this.currentValue ?? this.defaultValue;
  }

  public set value(value: string | null | undefined) {
    this.currentValue = value ?? "";
    this.handleValueSet();
    // Also for the same value, so the render brings the control in line
    this.requestUpdate();
  }

  /** The initial value, which a form reset goes back to. */
  @property({ attribute: "value" }) public defaultValue = "";

  /** Name of the value in the form data. */
  @property({ reflect: true }) public name?: string;

  /** Focuses the field once it is rendered. */
  // eslint-disable-next-line lit/no-native-attributes
  @property({ type: Boolean }) public autofocus = false;

  /** The value since the last reset, `undefined` for the initial one. */
  protected currentValue?: string;

  /** Whether the value was changed since the last reset. */
  protected dirty = false;

  @state() protected failedConstraint?: FieldValidityKey;

  @state() private _userInvalid = false;

  @state() private _customValidity = "";

  @state() private _formDisabled = false;

  private _checking = false;

  private readonly _internals?: ElementInternals;

  constructor() {
    super();
    // A field in the light DOM leaves the form to its native control
    if (
      (this.constructor as typeof FormFieldBase).formAssociated &&
      supportsFormInternals()
    ) {
      this._internals = this.attachInternals();
    }
    // Captured, since it doesn't bubble from a native control in the light DOM
    this.addEventListener("invalid", this._handleInvalid, true);
  }

  /** The form the field belongs to. */
  public get form(): HTMLFormElement | null {
    return this._internals?.form ?? null;
  }

  public get validity(): ValidityState | undefined {
    return this._internals?.validity;
  }

  /** The error the field would show, even before it shows it. */
  public get validationMessage(): string {
    return this.error || this._customValidity || this.constraintMessage();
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
    this.renderPending();
    this.syncValidity();
    if (!this._internals) {
      return (
        !this.willValidate() ||
        !(this.error || this._customValidity || this.failedConstraint)
      );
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
    this.currentValue = undefined;
    this.dirty = false;
    this._userInvalid = false;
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

  /**
   * The constraints the value fails, or `undefined` before there is something
   * to check. `customError` is the message set from outside, if any.
   */
  protected abstract readConstraints(
    customError: string
  ): Partial<Record<FieldValidityKey, boolean>> | undefined;

  /** The element the browser points to when the field stops a submit. */
  protected abstract validityAnchor(): HTMLElement | undefined;

  /** The text for the failed constraint, if any. */
  protected constraintMessage(): string {
    return (this.failedConstraint && this.texts[this.failedConstraint]) || "";
  }

  /** Whether an invalid value counts, which it doesn't in a readonly field. */
  protected willValidate(): boolean {
    return !this.isDisabled() && !this.readonly;
  }

  /** Called when `value` is set from outside, also to the same value. */
  protected handleValueSet(): void {
    // Subclasses bring their control in line
  }

  /** The value for the form data. */
  protected formValue(): string {
    return this.value;
  }

  /** The value to restore on back navigation, or `null` for none. */
  protected formState(value: string): string | null {
    return value;
  }

  /** Whether nothing is filled in, also nothing that isn't a value yet. */
  protected isBlank(): boolean {
    return !this.formValue();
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
    return this._customValidity || this.constraintMessage() || undefined;
  }

  protected focusControl(): void {
    this.focus();
  }

  protected firstUpdated(changedProps: PropertyValues<this>): void {
    super.firstUpdated(changedProps);
    if (this.autofocus) {
      this.focus();
    }
  }

  protected updated(changedProps: PropertyValues<this>): void {
    super.updated(changedProps);
    this.syncValidity();
  }

  /** Tells the form the value and whether it is valid. */
  protected syncValidity(): void {
    const custom = this.error || this._customValidity;
    const constraints = this.readConstraints(custom);
    if (!constraints) {
      return;
    }
    const failed = VALIDITY_KEYS.find((key) => constraints[key]);
    this.failedConstraint = failed;
    const internals = this._internals;
    if (!internals) {
      return;
    }
    const value = this.formValue();
    internals.setFormValue(value, this.formState(value));
    if (custom || failed) {
      const flags: ValidityStateFlags = {};
      for (const key of VALIDITY_KEYS) {
        if (constraints[key]) {
          flags[key] = true;
        }
      }
      if (custom) {
        flags.customError = true;
      }
      // An empty message would count as valid
      internals.setValidity(
        flags,
        custom || this.constraintMessage() || " ",
        this.validityAnchor()
      );
    } else {
      internals.setValidity({});
    }
    this._setState("user-invalid", Boolean(this.errorText()));
    this._setState("blank", this.isBlank());
  }

  protected handleBlur(): void {
    if (this.dirty) {
      this._userInvalid = true;
    }
  }

  /**
   * Renders what was set right before, like a value or `required`, so the
   * control works with it.
   */
  protected renderPending(): void {
    if (this.hasUpdated && this.isUpdatePending) {
      this.performUpdate();
    }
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
    if (
      !this._checking &&
      (ev.target === this || ev.target === this.validityAnchor())
    ) {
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
}
