import { css, html, nothing, unsafeCSS } from "lit";
import { property } from "lit/decorators.js";
import { ifDefined } from "lit/directives/if-defined.js";
import { live } from "lit/directives/live.js";
import { eyePath } from "../../../icons/eye";
import { eyeOffPath } from "../../../icons/eye-off";
import { renderIcon } from "../../../icons/render-icon";
import { createFieldStyles } from "../../../utils/field/field-styles";
import { TextFieldBase } from "../../../utils/field/text-field-base";
import { rootCreationScope } from "../../../utils/registration/scoped-registry";
import type {
  HacInputCredentialTranslations,
  HacInputCredentialType,
} from "./types";

/** Tag name of the element. */
export const TAG_NAME = "hac-input-credential";

const host = unsafeCSS(TAG_NAME);

const styles = css`
  ${createFieldStyles(TAG_NAME)}

  ${host} .control::placeholder {
    color: var(--_secondary-color);
    opacity: 1;
  }

  /* Autofill can fill in the value without an input event. The browser marks
     the field with :-webkit-autofill then, and the animation on it fires
     animationstart, which handleAnimationStart takes as the signal. The
     keyframes change nothing visible, but need a property to run. */
  ${host} .control:-webkit-autofill {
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

  /* Edge's own password button, next to ours */
  ${host}[password-toggle] .control::-ms-reveal {
    display: none;
  }
`;

let lastId = 0;

/**
 * For login forms only: the username, password or one-time code. Everything
 * else uses `hac-input`.
 *
 * It renders into its light DOM, so password managers find the native input.
 * Firefox's doesn't look into shadow roots (home-assistant/frontend#51620).
 * That only works when the form around it is in the light DOM too, like on
 * the Home Assistant login page.
 *
 * - The native input belongs to the form itself: the form data, validation,
 *   reset and Enter to submit are the browser's. The field isn't
 *   form-associated, so the value is sent once.
 * - Set `autocomplete`, like `username`, `current-password`, `new-password`
 *   or `one-time-code`, and a `name`.
 * - Errors show like in `hac-input`: once someone changed the value and left
 *   the field, or tried to submit the form.
 * - Reading `value` takes over what a password manager filled in without an
 *   event, and fires `input` for it.
 * - Spell check and autocorrect are off: they can send the text to a server.
 * - Without a shadow root, it can't have slots or CSS parts. Label, hint and
 *   description (the (i)) are text only; style it with the custom properties
 *   below.
 * - Unlike `hac-input`, no clear button, prefix or suffix, and `type` is only
 *   `text`, `email` or `password`.
 * - A disabled `fieldset` around it disables the input, but doesn't dim the
 *   field.
 *
 * @element hac-input-credential
 *
 * @summary
 * Text field for login forms that password managers can fill in, also
 * Firefox's.
 *
 * @cssprop {<length>} [--hac-field-min-height=44px] - Minimum height of the box. The buttons in it are 8px smaller.
 * @cssprop {<length>} [--hac-field-border-radius=16px] - Corner radius of the box.
 * @cssprop {<color>} --hac-field-background - Background of the box.
 * @cssprop {<color>} --hac-field-border-color - Border of the box.
 * @cssprop {<color>} --hac-field-focus-color - Border of the box while focused.
 * @cssprop {<color>} --hac-field-error-color - Border of the box and text of an error.
 *
 * @fires input - The value changed while typing, or a password manager filled it in.
 * @fires change - The value was committed, like when leaving the field. The
 *   native input's event, so it doesn't leave a shadow root the field is in.
 */
export class HacInputCredential extends TextFieldBase<HacInputCredentialTranslations> {
  static formAssociated = false;

  protected static slotted = false;

  /** Read case-insensitively, like the native attribute. */
  @property({
    reflect: true,
    converter: {
      fromAttribute: (value: string | null) => (value || "text").toLowerCase(),
    },
  })
  public type: HacInputCredentialType = "text";

  /** Adds a button that shows the password, for `type="password"`. */
  @property({ type: Boolean, reflect: true, attribute: "password-toggle" })
  public passwordToggle = false;

  /** Whether the password is shown as text. */
  @property({ type: Boolean, attribute: "password-visible" })
  public passwordVisible = false;

  /** Id of the native input. Without it, the field makes up a unique one. */
  @property({ attribute: "input-id" }) public inputId?: string;

  /** Usernames and codes are case-sensitive, so off unless set. */
  // eslint-disable-next-line lit/no-native-attributes
  @property() public autocapitalize = "none";

  declare protected control?: HTMLInputElement;

  private readonly _id = `${TAG_NAME}-${++lastId}`;

  // Only for browsers without adoptedStyleSheets
  private _style?: HTMLStyleElement;

  private _root?: Node;

  private _readingValue = false;

  private _updating = false;

  public get value(): string {
    // The sync reads the value itself, and the update takes over a fill on
    // its own, announcing it once rendered
    if (this.hasUpdated && !this._readingValue && !this._updating) {
      this._readingValue = true;
      try {
        this.syncFromNativeControl();
      } finally {
        this._readingValue = false;
      }
    }
    return super.value;
  }

  public set value(value: string | null | undefined) {
    super.value = value;
  }

  protected performUpdate(): void {
    // A listener can flush a nested update
    const updating = this._updating;
    this._updating = true;
    try {
      super.performUpdate();
    } finally {
      this._updating = updating;
    }
  }

  public connectedCallback(): void {
    super.connectedCallback();
    this._root = this.getRootNode();
    this._addStyles(this._root as Document | ShadowRoot);
    // The content belongs to the tree around the field, so in a scoped shadow
    // root its elements, like the (i), come from that root's registry
    this.renderOptions.creationScope =
      rootCreationScope(this._root) ?? document;
    // The reset event fires at the form, outside the field. Capture, so a
    // form that stops it still resets the field.
    this._root.addEventListener("reset", this._handleReset, true);
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._root?.removeEventListener("reset", this._handleReset, true);
    this._root = undefined;
  }

  protected createRenderRoot(): HTMLElement {
    return this;
  }

  protected defaultTranslations(): HacInputCredentialTranslations {
    return { ...super.defaultTranslations(), showPassword: "Show password" };
  }

  protected idFor(name: string): string {
    return `${this._id}-${name}`;
  }

  protected controlId(): string {
    return this.inputId || this.idFor("input");
  }

  protected hasEndButtons(): boolean {
    return this._showPasswordToggle;
  }

  protected render() {
    return html`${this._style ?? nothing}${super.render()}`;
  }

  protected renderStart() {
    return nothing;
  }

  protected renderControl() {
    const describedBy = this.describedByIds().join(" ");
    const placeholder =
      this.placeholder || (this.hideLabel ? this.label : undefined);
    return html`<input
      id=${this.controlId()}
      class="control"
      type=${
        this.type === "password" && this.passwordVisible ? "text" : this.type
      }
      name=${ifDefined(this.name)}
      placeholder=${ifDefined(placeholder || undefined)}
      ?disabled=${this.isDisabled()}
      ?readonly=${this.readonly}
      ?required=${this.required}
      minlength=${ifDefined(this.minlength)}
      maxlength=${ifDefined(this.maxlength)}
      .defaultValue=${this.defaultValue}
      .value=${live(this.value)}
      autocomplete=${ifDefined(this.autocomplete)}
      autocapitalize=${ifDefined(this.autocapitalize || undefined)}
      autocorrect="off"
      enterkeyhint=${ifDefined(this.enterkeyhint)}
      inputmode=${ifDefined(this.inputmode)}
      spellcheck="false"
      aria-label=${ifDefined(this.accessibleLabel || undefined)}
      aria-describedby=${ifDefined(describedBy || undefined)}
      aria-invalid=${this.errorText() ? "true" : "false"}
      @input=${this.handleInput}
      @change=${this.handleChange}
      @blur=${this.handleBlur}
      @animationstart=${this.handleAnimationStart}
    />`;
  }

  protected renderEnd() {
    return this._showPasswordToggle
      ? html`<button
          class="icon-button"
          type="button"
          aria-label=${this.texts.showPassword}
          aria-pressed=${this.passwordVisible ? "true" : "false"}
          @click=${this._handlePasswordToggle}
        >
          ${renderIcon(this.passwordVisible ? eyeOffPath : eyePath)}
        </button>`
      : nothing;
  }

  // The native change event already bubbles out of the light DOM
  protected handleChange(): void {
    this.syncFromNativeControl();
  }

  private get _showPasswordToggle(): boolean {
    return (
      this.passwordToggle && this.type === "password" && !this.isDisabled()
    );
  }

  private _handlePasswordToggle(): void {
    this.passwordVisible = !this.passwordVisible;
  }

  // Without a shadow root of its own, the styles go to the tree around the
  // field, once. Every rule starts with the tag name, so they only reach it.
  private _addStyles(root: Document | ShadowRoot): void {
    const sheet = styles.styleSheet;
    if (sheet && root.adoptedStyleSheets) {
      try {
        if (!root.adoptedStyleSheets.includes(sheet)) {
          root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
        }
        if (this._style) {
          this._style = undefined;
          this.requestUpdate();
        }
        return;
      } catch (_err) {
        // A sheet can't go to another document, like in an iframe, so the
        // style element below takes over
      }
    }
    if (!this._style) {
      this._style = document.createElement("style");
      this._style.textContent = styles.cssText;
      this.requestUpdate();
    }
  }

  private _handleReset = (ev: Event): void => {
    const form = this.form;
    if (ev.target !== form) {
      return;
    }
    // After the reset, which a listener further out can still cancel. A value
    // set since then is already rendered and keeps the field as it is.
    setTimeout(() => {
      if (
        !ev.defaultPrevented &&
        this.form === form &&
        this.control?.value === this.defaultValue
      ) {
        this.formResetCallback();
      }
    });
  };
}

declare global {
  interface HTMLElementTagNameMap {
    "hac-input-credential": HacInputCredential;
  }
}
