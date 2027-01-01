import { css, html, nothing } from "lit";
import { property } from "lit/decorators.js";
import { ifDefined } from "lit/directives/if-defined.js";
import { live } from "lit/directives/live.js";
import { TextFieldBase } from "../../utils/field/text-field-base";
import type { HacTextareaTranslations } from "./types";

/** Tag name of the element. */
export const TAG_NAME = "hac-textarea";

/**
 * The attributes, methods and events follow the native `textarea`. It takes
 * part in forms like a native textarea, with its `name`, `value` and
 * validation. Enter starts a new line and never submits the form.
 *
 * - Always set `label`: with `hide-label` it stays the name for screen
 *   readers.
 * - An error shows once someone changed the value and left the field, or
 *   tried to submit the form, never while they just tab through. It replaces
 *   the hint. The text is `error`, else the one from `setCustomValidity()`,
 *   else a translation of the failed constraint like
 *   `translations.valueMissing`, else the browser's message.
 * - `error` is for messages from the server or the parent. It shows right
 *   away and blocks the form until it is cleared.
 * - People can change the height with the handle in the corner. Turn it off
 *   with `hac-textarea::part(textarea) { resize: none; }`. With `auto-grow`,
 *   the field grows with the text instead.
 *
 * @element hac-textarea
 *
 * @summary
 * Text field for text over several lines, with its label above the box, help
 * text behind an (i), and a hint or error below.
 *
 * @slot label - The label, when it needs more than text. Overrides `label`.
 * @slot description - Help text with links for the (i). Overrides `description`.
 * @slot hint - The hint, when it needs more than text. Overrides `hint`.
 *
 * @csspart form-control - The whole field.
 * @csspart label-row - The row with the label, "Optional" and the (i).
 * @csspart form-control-label - The `label` element.
 * @csspart optional - The "Optional" marker.
 * @csspart description-button - The `hac-info-button` that opens the description.
 * @csspart input-wrapper - The box around the textarea.
 * @csspart textarea - The native `textarea` element.
 * @csspart hint - The hint.
 * @csspart error - The error.
 *
 * @cssprop {<length>} [--hac-textarea-max-height=200px] - Height up to which `auto-grow` grows the text area, without the border of the box. Then it scrolls. A larger `rows` wins.
 * @cssprop {<length>} [--hac-field-min-height=44px] - Height of the box with one row. Sets the space above and below the text.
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
 */
export class HacTextarea extends TextFieldBase<HacTextareaTranslations> {
  /**
   * Height in rows of text. With `auto-grow`, the smallest height, also when
   * it is above `--hac-textarea-max-height`.
   */
  @property({ type: Number, useDefault: true }) public rows = 4;

  /**
   * Corrects typos while typing. On by default, like on a native textarea:
   * only `autocorrect="off"` turns it off.
   */
  @property({
    converter: {
      fromAttribute: (value: string | null) => value?.toLowerCase() !== "off",
    },
  })
  public autocorrect = true;

  /**
   * Grows with the text up to `--hac-textarea-max-height`, then scrolls.
   * Removes the handle that changes the height.
   */
  @property({ type: Boolean, reflect: true, attribute: "auto-grow" })
  public autoGrow = false;

  declare protected control?: HTMLTextAreaElement;

  protected controlId(): string {
    return "textarea";
  }

  protected hasEndButtons(): boolean {
    return false;
  }

  protected renderStart(): typeof nothing {
    return nothing;
  }

  protected renderEnd(): typeof nothing {
    return nothing;
  }

  protected renderControl() {
    const describedBy = this.describedByIds().join(" ");
    const placeholder =
      this.placeholder || (this.hideLabel ? this.label : undefined);
    // The copy of the text sets the height with auto-grow, the placeholder
    // while it is empty. The zero width space gives a line break at the end
    // its own line.
    const replica = `${this.value || placeholder || ""}\u200b`;
    return html`<div class="grow">
      ${
        this.autoGrow
          ? html`<div class="text replica" aria-hidden="true">${replica}</div>`
          : nothing
      }
      <textarea
        part="textarea"
        id=${this.controlId()}
        class="control text"
        name=${ifDefined(this.name)}
        rows=${this.rows}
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
        autocorrect=${this.autocorrect ? "on" : "off"}
        enterkeyhint=${ifDefined(this.enterkeyhint)}
        inputmode=${ifDefined(this.inputmode)}
        spellcheck=${this.spellcheck ? "true" : "false"}
        aria-label=${ifDefined(this.accessibleLabel || undefined)}
        aria-describedby=${ifDefined(describedBy || undefined)}
        aria-invalid=${this.errorText() ? "true" : "false"}
        @input=${this.handleInput}
        @change=${this.handleChange}
        @blur=${this.handleBlur}
        @animationstart=${this.handleAnimationStart}
      ></textarea>
    </div>`;
  }

  static styles = [
    TextFieldBase.styles,
    css`
      .box {
        align-items: stretch;
        /* The text area reaches close to the edge, so its scroll bar and
           handle sit in the box, not next to the text */
        padding: var(--_button-inset);
      }

      .grow {
        flex: 1;
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        min-width: 0;
      }

      .text {
        grid-area: 1 / 1;
        box-sizing: border-box;
        /* Together with the box's padding and border, like the input */
        padding-block: calc(
          (var(--_min-height) - 20px) / 2 - var(--_button-inset) - 1px
        );
        padding-inline: calc(var(--ha-space-4, 16px) - var(--_button-inset));
        font: inherit;
        font-size: var(--ha-font-size-l, 16px);
        line-height: 20px;
        letter-spacing: inherit;
        white-space: pre-wrap;
        overflow-wrap: break-word;
      }

      .control {
        resize: vertical;
      }

      :host([auto-grow]) .control {
        resize: none;
      }

      /* Keeps the copy as wide as the text area once that shows a scroll
         bar, or the text wraps differently and the scroll bar stays */
      :host([auto-grow]) .text {
        scrollbar-gutter: stable;
      }

      .replica {
        max-height: var(--hac-textarea-max-height, 200px);
        overflow: hidden;
        visibility: hidden;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "hac-textarea": HacTextarea;
  }
}
