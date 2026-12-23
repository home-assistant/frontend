import { css, type CSSResultGroup, type PropertyValues } from "lit";
import { property, query, state } from "lit/decorators.js";
import {
  FormFieldBase,
  type FormFieldTranslations,
  VALIDITY_KEYS,
} from "./form-field-base";

/**
 * Base of the fields around a native `input` or `textarea`, which holds the
 * value and checks it. Subclasses render the native control with the
 * `control` class and bind `handleInput`, `handleChange`, `handleBlur` and
 * `handleAnimationStart` to it.
 */
export class TextFieldBase<
  T extends FormFieldTranslations = FormFieldTranslations,
> extends FormFieldBase<T> {
  @property() public placeholder?: string;

  @property({ type: Number }) public minlength?: number;

  @property({ type: Number }) public maxlength?: number;

  @property() public autocomplete?: string;

  // eslint-disable-next-line lit/no-native-attributes
  @property() public autocapitalize = "";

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

  // The browser's text for the failed constraint, which can change with the
  // same key, like rangeUnderflow when `min` changes
  @state() private _nativeMessage = "";

  // Set since the last render, also to the same value, which Lit doesn't count
  // as a change
  private _valueSet = false;

  // Autofill taken over right before a render, announced after it
  private _adoptedBeforeRender = false;

  // The value the control got on the last render, to tell autofill apart
  private _renderedValue?: string;

  constructor() {
    super();
    this.addEventListener("focusin", this.syncFromNativeControl);
  }

  public get form(): HTMLFormElement | null {
    return super.form ?? this.control?.form ?? null;
  }

  public get validity(): ValidityState | undefined {
    return super.validity ?? this.control?.validity;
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

  public checkValidity(): boolean {
    this.syncFromNativeControl();
    return super.checkValidity();
  }

  public formResetCallback(): void {
    super.formResetCallback();
    // Also when the value stays the same, to drop a half typed entry like `-`
    // in a number field, which reads as an empty value
    if (this.control) {
      this.control.value = this.defaultValue;
    }
  }

  protected handleValueSet(): void {
    this._valueSet = true;
  }

  protected formValue(): string {
    return this.control?.value ?? this.value;
  }

  protected validityAnchor(): HTMLElement | undefined {
    return this.control ?? undefined;
  }

  // Also false in a disabled fieldset, for a field that isn't form-associated
  protected willValidate(): boolean {
    return this.control?.willValidate ?? true;
  }

  protected readConstraints(customError: string): ValidityState | undefined {
    const control = this.control;
    if (!control) {
      return undefined;
    }
    const native = !super.validity;
    if (native) {
      // So `validity` shows it too
      control.setCustomValidity(customError);
    }
    const failed = VALIDITY_KEYS.some((key) => control.validity[key]);
    // Without internals, the control has the custom text then, which wins anyway
    if (!failed || !native || !customError) {
      this._nativeMessage = failed ? control.validationMessage : "";
    }
    return control.validity;
  }

  protected constraintMessage(): string {
    return (
      super.constraintMessage() ||
      (this.failedConstraint ? this._nativeMessage : "")
    );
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
    this._valueSet = false;
    const control = this.control;
    // The browser sanitizes some values, like text in a number field
    if (control && control.value !== this.value) {
      this.currentValue = control.value;
      this.requestUpdate("value");
    }
    this._renderedValue = control?.value ?? this.value;
    super.updated(changedProps);
    // Once the control and validity are up to date, for listeners that read
    // the form or check validity
    if (this._adoptedBeforeRender) {
      this._adoptedBeforeRender = false;
      this.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    }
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
    this.currentValue = (
      ev.target as HTMLInputElement | HTMLTextAreaElement
    ).value;
    this._renderedValue = this.currentValue;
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

  protected handleAnimationStart(ev: AnimationEvent): void {
    if (ev.animationName === "hac-autofill") {
      this.syncFromNativeControl();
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
    this.currentValue = control.value;
    this._renderedValue = control.value;
    this.requestUpdate("value");
    return true;
  }

  static styles: CSSResultGroup = [
    FormFieldBase.styles,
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
