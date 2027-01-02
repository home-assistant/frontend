import {
  css,
  type CSSResultGroup,
  html,
  nothing,
  type PropertyValues,
  type TemplateResult,
} from "lit";
import { property, query } from "lit/decorators.js";
import { ifDefined } from "lit/directives/if-defined.js";
import { live } from "lit/directives/live.js";
import { repeat } from "lit/directives/repeat.js";
import { styleMap } from "lit/directives/style-map.js";
import { closePath } from "../../icons/close";
import { renderIcon } from "../../icons/render-icon";
import { isPlainEnter, submitOnEnter } from "../element/form";
import {
  type FieldValidityKey,
  FormFieldBase,
  type FormFieldTranslations,
} from "./form-field-base";
import {
  latinDigits,
  type NumberSegment,
  readDigits,
  type Segment,
  type SegmentValues,
  stepNumber,
  type ToggleSegment,
} from "./segments";

/** When a part of the value shows. `auto` shows it when the value needs it. */
export type SegmentDisplay = "auto" | "always" | "never";

export interface SegmentedFieldTranslations extends FormFieldTranslations {
  /** Name of the clear button. */
  clear: string;
  /** What screen readers say for a segment without a value. */
  empty: string;
  /** Error of a required field without a value. */
  valueMissing: string;
}

/** A segment, or text between segments like a colon. */
export type SegmentPart = Segment | string;

const EMPTY = "--";
const SEPARATORS = /[:.,;\s]/;

/**
 * Base of the fields made of segments, like hours and minutes: typing with
 * moving on to the next segment, the arrow keys, pasting, and the value they
 * make together. Subclasses say which segments there are with `parts()`, and
 * turn the text of the value into segment values and back.
 */
export abstract class SegmentedFieldBase<
  T extends SegmentedFieldTranslations = SegmentedFieldTranslations,
> extends FormFieldBase<T> {
  protected static group = true;

  /** Adds a button that empties the field, while something is filled in. */
  @property({ type: Boolean, attribute: "with-clear" }) public withClear =
    false;

  @query(".segments") private _container?: HTMLElement;

  @query(".whole") private _wholeElement?: HTMLElement;

  @query(".clear") private _clearButton?: HTMLElement;

  /** What the segments show, also while it isn't a complete value. */
  protected values: SegmentValues = {};

  // The segment someone types in, with its digits so far. It keeps them as
  // typed until they are done.
  private _typing?: { key: string; digits: string };

  // The focus moved on by itself, so a colon typed out of habit is ignored
  private _movedOn = false;

  // The value was set from outside since the segments last read it
  private _outdated = true;

  // The value at the last change event
  private _committed = "";

  // The value of the last input event, until a parent sets it back
  private _announced?: string;

  private _selectAfterRender = false;

  private _focusAfterRender = false;

  public get value(): string {
    return this.normalizeValue(super.value);
  }

  public set value(value: string | null | undefined) {
    // A parent that sets back what it got from the input event must not reset
    // what someone is typing
    const normal = this.normalizeValue(value ?? "");
    if (normal !== this._announced || normal !== this.value) {
      this._outdated = true;
    }
    this._announced = undefined;
    super.value = value;
  }

  /** Counts like a native text field when Enter submits the form. */
  public readonly type: string = "text";

  /** Focuses the first empty segment, or else the first one. */
  public focus(options?: FocusOptions): void {
    this.validityAnchor()?.focus(options);
  }

  public blur(): void {
    // Can be called before the first render, like on a native input
    const active = this.hasUpdated ? this._activeElement : null;
    if (this._isInside(active)) {
      (active as HTMLElement).blur();
    }
  }

  public formResetCallback(): void {
    super.formResetCallback();
    this._outdated = true;
  }

  /** The segments in reading order, with the texts between them. */
  protected abstract parts(): SegmentPart[];

  /** `value` in its normal form, or empty if it isn't valid. */
  protected abstract normalizeValue(value: string): string;

  /** The segment values of a normal value, which can be empty. */
  protected abstract segmentsFrom(value: string): SegmentValues;

  /** The normal value the segments make, or empty if they aren't complete. */
  protected abstract valueFrom(values: SegmentValues): string;

  /** The segment values of a pasted text, if it can be read. */
  protected abstract segmentsFromText(text: string): SegmentValues | undefined;

  /** Shows the value again after what can show changed, like the seconds. */
  protected refreshSegments(): void {
    const { value } = this;
    this._typing = undefined;
    // Without a value, someone may have filled in a part
    if (value || this.isBlank()) {
      this.values = this.segmentsFrom(value);
    }
    this.valuesLoaded(this.values);
    if (!value && !this.isBlank()) {
      // The part that was missing can be gone, like the seconds
      this.currentValue = this.valueFrom(this.values);
    }
  }

  /** Called with values from outside or pasted, to show what they need. */
  protected valuesLoaded(_values: SegmentValues): void {
    // Subclasses can show more segments
  }

  /** What a number typed into a segment changes. `done` with all digits. */
  protected valuesFromNumber(
    segment: NumberSegment,
    value: number,
    _done: boolean
  ): SegmentValues {
    return { [segment.key]: value };
  }

  /** What an arrow key changes. */
  protected valuesFromStep(
    segment: NumberSegment,
    direction: 1 | -1
  ): SegmentValues {
    return {
      [segment.key]: stepNumber(segment, this.values[segment.key], direction),
    };
  }

  /** Whether the segments are only partly filled in. */
  protected isIncomplete(): boolean {
    const segments = this.segments();
    return !this.isBlank() && segments.some((item) => this._isEmpty(item));
  }

  /** Called when the focus leaves the field, to tidy up the segments. */
  protected settle(): void {
    // Subclasses can fill in or carry over
  }

  protected segments(): Segment[] {
    return this.parts().filter(
      (part): part is Segment => typeof part !== "string"
    );
  }

  private _loadSegments(): void {
    this._outdated = false;
    this._typing = undefined;
    const { value } = this;
    // As it was set, so showing other parts later doesn't count as a change
    this._committed = this.currentValue ?? this.defaultValue;
    this.values = this.segmentsFrom(value);
    this.valuesLoaded(this.values);
  }

  protected isBlank(): boolean {
    return this.segments().every(
      (segment) => this.values[segment.key] === undefined
    );
  }

  protected readConstraints(): Partial<Record<FieldValidityKey, boolean>> {
    return {
      valueMissing: this.required && this.isBlank(),
      badInput: this.isIncomplete(),
    };
  }

  protected validityAnchor(): HTMLElement | undefined {
    const elements = this._segmentElements();
    const empty = this.segments().findIndex((item) => this._isEmpty(item));
    return elements[empty] ?? elements[0] ?? this._wholeElement;
  }

  protected hasEndButtons(): boolean {
    return this._showClear || super.hasEndButtons();
  }

  protected defaultTranslations(): T {
    return { ...super.defaultTranslations(), clear: "Clear", empty: "Empty" };
  }

  protected willUpdate(changedProps: PropertyValues<this>): void {
    super.willUpdate(changedProps);
    if (
      this._outdated ||
      (changedProps.has("defaultValue") && this.currentValue === undefined)
    ) {
      this._loadSegments();
    }
    this._focusAfterRender = this._isInside(this._activeElement);
  }

  protected updated(changedProps: PropertyValues<this>): void {
    super.updated(changedProps);
    // The focused segment can go away, like the days when someone pastes a
    // shorter duration, or all of them in a readonly field. Without a focusout,
    // the change would get lost.
    if (this._focusAfterRender && !this._isInside(this._activeElement)) {
      (this._segmentElements()[0] ?? this._wholeElement)?.focus();
    }
    if (this._selectAfterRender) {
      this._selectAfterRender = false;
      const active = this._segmentElements().find((element) =>
        element.matches(":focus")
      );
      if (active instanceof HTMLInputElement) {
        active.select();
      }
    }
  }

  protected renderControl(): TemplateResult {
    return html`<div class="area">
      <div
        part="segments"
        class="segments"
        @focusin=${this._handleFocusIn}
        @focusout=${this._handleFocusOut}
        @paste=${this._handlePaste}
      >
        ${
          this.renderWhole() ??
          repeat(this.parts(), this._partKey, this._renderPart)
        }
      </div>
    </div>`;
  }

  protected renderEnd(): unknown {
    return html`${
      this._showClear
        ? html`<button
            part="clear-button"
            class="icon-button clear"
            type="button"
            aria-label=${this.texts.clear}
            @mousedown=${this._keepFocus}
            @focusout=${this._handleFocusOut}
            @click=${this._handleClear}
          >
            ${renderIcon(closePath)}
          </button>`
        : nothing
    }${super.renderEnd()}`;
  }

  /**
   * A single control instead of the segments, with the class `whole`. A
   * readonly field shows one text to select and copy.
   */
  protected renderWhole(): TemplateResult | undefined {
    if (!this.readonly) {
      return undefined;
    }
    const disabled = this.isDisabled();
    return html`<div
      part="text"
      class="whole text"
      role="textbox"
      tabindex=${ifDefined(disabled ? undefined : "0")}
      aria-readonly="true"
      aria-disabled=${disabled ? "true" : "false"}
      aria-label=${ifDefined(this.accessibleLabel || undefined)}
      aria-labelledby=${ifDefined(
        this.accessibleLabel ? undefined : this.idFor("label")
      )}
      @keydown=${this._handleTextKeyDown}
    >
      ${this.renderText()}
    </div>`;
  }

  // Selects only the text, like in a readonly input, instead of the page
  private _handleTextKeyDown(ev: KeyboardEvent): void {
    if (
      (ev.ctrlKey || ev.metaKey) &&
      !ev.shiftKey &&
      !ev.altKey &&
      ev.key.toLowerCase() === "a"
    ) {
      ev.preventDefault();
      getSelection()?.selectAllChildren(ev.currentTarget as HTMLElement);
    }
  }

  /** What the segments show, as one text. */
  protected renderText(): unknown {
    const content: unknown[] = [];
    let previous: SegmentPart | undefined;
    for (const part of this.parts()) {
      if (typeof part === "string") {
        content.push(part);
      } else {
        // Not after a colon or a sign
        if (
          previous &&
          typeof previous !== "string" &&
          !(previous.type === "toggle" && previous.default !== undefined)
        ) {
          content.push(" ");
        }
        content.push(this._segmentText(part));
      }
      previous = part;
    }
    return this.isBlank()
      ? html`<span class="literal">${content}</span>`
      : content;
  }

  private _segmentText(segment: Segment): unknown {
    const value = this.values[segment.key];
    if (segment.type === "toggle") {
      return segment.texts[value ?? segment.default ?? -1] ?? EMPTY;
    }
    const text = this._padded(segment) || EMPTY;
    const { unit } = segment;
    if (!unit) {
      return text;
    }
    const label = html`<span class="literal">${unit.text}</span>`;
    return unit.before ? [label, " ", text] : [text, " ", label];
  }

  private _padded({ key, pad }: NumberSegment): string {
    const value = this.values[key];
    return value === undefined ? "" : String(value).padStart(pad, "0");
  }

  // Keeps the focused segment when others come or go
  private _partKey = (part: SegmentPart, index: number): string =>
    typeof part === "string" ? `text-${index}` : part.key;

  private _renderPart = (part: SegmentPart): TemplateResult => {
    if (typeof part === "string") {
      return html`<span class="literal" aria-hidden="true">${part}</span>`;
    }
    return part.type === "number"
      ? this._renderNumber(part)
      : this._renderToggle(part);
  };

  private _renderNumber(segment: NumberSegment): TemplateResult {
    const { unit } = segment;
    const input = this._renderNumberInput(segment);
    if (!unit) {
      return input;
    }
    const text = html`<span class="literal" aria-hidden="true"
      >${unit.text}</span
    >`;
    return html`<span
      class="with-unit"
      @pointerdown=${this._handleUnitPointerDown}
      >${unit.before ? [text, input] : [input, text]}</span
    >`;
  }

  private _renderNumberInput(segment: NumberSegment): TemplateResult {
    const { key, label, min, max, pad } = segment;
    const value = this.values[key];
    const padded = this._padded(segment);
    const text = this._typing?.key === key ? this._typing.digits : padded;
    // A text input, so phones show their number pad
    return html`<input
      part="segment"
      class="segment number"
      type="text"
      role="spinbutton"
      inputmode="numeric"
      autocomplete="off"
      autocorrect="off"
      spellcheck="false"
      placeholder=${EMPTY}
      style=${styleMap({ "--_digits": text ? Math.max(pad, text.length) : 2 })}
      .value=${live(text)}
      ?disabled=${this.isDisabled()}
      aria-label=${label}
      aria-valuemin=${min}
      aria-valuemax=${ifDefined(max)}
      aria-valuenow=${ifDefined(value)}
      aria-valuetext=${padded || this.texts.empty}
      aria-required=${this.required ? "true" : "false"}
      aria-invalid=${this.errorText() ? "true" : "false"}
      @input=${this._handleInput}
      @keydown=${this._handleKeyDown}
      @click=${this._handleNumberClick}
      @blur=${this._handleNumberBlur}
    />`;
  }

  private _renderToggle(segment: ToggleSegment): TemplateResult {
    const { key, label, texts, names = texts } = segment;
    const value = this.values[key] ?? segment.default;
    const disabled = this.isDisabled();
    return html`<div
      part="segment"
      class=${value === undefined ? "segment toggle empty" : "segment toggle"}
      role="spinbutton"
      tabindex=${ifDefined(disabled ? undefined : "0")}
      aria-label=${label}
      aria-valuemin="0"
      aria-valuemax="1"
      aria-valuenow=${ifDefined(value)}
      aria-valuetext=${value === undefined ? this.texts.empty : names[value]}
      aria-required=${this.required ? "true" : "false"}
      aria-invalid=${this.errorText() ? "true" : "false"}
      aria-disabled=${disabled ? "true" : "false"}
      @keydown=${this._handleKeyDown}
      @click=${this._handleToggleClick}
    >
      ${value === undefined ? EMPTY : texts[value]}
    </div>`;
  }

  private get _editable(): boolean {
    return !this.isDisabled() && !this.readonly;
  }

  private get _activeElement(): Element | null {
    return (this.renderRoot as ShadowRoot).activeElement;
  }

  /** Whether focus there still counts as in the field. */
  private _isInside(node: Node | null): boolean {
    return (
      node !== null &&
      (node === this._clearButton || Boolean(this._container?.contains(node)))
    );
  }

  private get _showClear(): boolean {
    return this.withClear && this._editable && !this.isBlank();
  }

  private _isEmpty(segment: Segment): boolean {
    return (
      this.values[segment.key] === undefined &&
      (segment.type === "number" || segment.default === undefined)
    );
  }

  private _segmentElements(): HTMLElement[] {
    return Array.from(
      this._container?.querySelectorAll<HTMLElement>(".segment") ?? []
    );
  }

  private _segmentOf(ev: Event): Segment {
    return this.segments()[
      this._segmentElements().indexOf(ev.target as HTMLElement)
    ];
  }

  /** Focuses the segment next to `segment`, if there is one. */
  private _move(segment: Segment, direction: 1 | -1): boolean {
    const index = this.segments().findIndex(({ key }) => key === segment.key);
    const element = this._segmentElements()[index + direction];
    element?.focus();
    return Boolean(element);
  }

  /** Takes over what someone changed, and announces a new value. */
  private _change(changes: SegmentValues): void {
    const before = this.value;
    this.values = { ...this.values, ...changes };
    this.currentValue = this.valueFrom(this.values);
    this.dirty = true;
    this.requestUpdate("value");
    // Before the event reaches listeners outside, which may read the form
    this.syncValidity();
    if (this.value !== before) {
      this._announced = this.value;
      this.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    }
  }

  /** Fires `change` when the value isn't the one from the last time. */
  protected commit(): void {
    const { value } = this;
    if (value !== this.normalizeValue(this._committed)) {
      this._committed = value;
      this.dispatchEvent(
        new Event("change", { bubbles: true, composed: true })
      );
    }
  }

  private _toggle(segment: ToggleSegment, value?: 0 | 1): void {
    if (!this._editable) {
      return;
    }
    const current = this.values[segment.key] ?? segment.default;
    this._change({ [segment.key]: value ?? (current === 0 ? 1 : 0) });
  }

  /** Sets the toggle a character belongs to, like PM for "p". */
  private _toggleByKey(char: string): boolean {
    const typed = char.toLocaleLowerCase();
    for (const segment of this.segments()) {
      if (segment.type === "toggle") {
        const value = segment.keys.findIndex((keys) => keys.includes(typed));
        if (value !== -1) {
          this._toggle(segment, value as 0 | 1);
          return true;
        }
      }
    }
    return false;
  }

  // Reads the input instead of the keys, because the keyboards of Android
  // don't say which key it was
  private _handleInput(ev: Event): void {
    ev.stopPropagation();
    const segment = this._segmentOf(ev) as NumberSegment;
    const text = latinDigits((ev.target as HTMLInputElement).value);
    const digits = text.replace(/\D/g, "");
    const other = text.replace(/\d/g, "");
    // Dictation can fill in the whole value at once
    if (other && digits.length > 2 && this._fillIn(text)) {
      return;
    }
    // Rendering brings back what a character that isn't a digit replaced
    this.requestUpdate();
    this._selectAfterRender = !this._typing;
    if (!other) {
      this._typeDigits(segment, digits);
      return;
    }
    const movedOn = this._movedOn;
    this._movedOn = false;
    if (!this._toggleByKey(other) && SEPARATORS.test(other) && !movedOn) {
      this._move(segment, 1);
    }
  }

  private _typeDigits(segment: NumberSegment, typed: string): void {
    this._movedOn = false;
    if (!typed) {
      this._typing = undefined;
      this._change({ [segment.key]: undefined });
      return;
    }
    const { digits, value, done } = readDigits(typed, segment);
    this._typing = done ? undefined : { key: segment.key, digits };
    this._selectAfterRender = done;
    this._change(this.valuesFromNumber(segment, value, done));
    if (done) {
      this._movedOn = this._move(segment, 1);
    }
  }

  private _handleNumberBlur(ev: Event): void {
    this.finishTyping(this._segmentOf(ev).key);
  }

  private _handleToggleClick(ev: Event): void {
    this._toggle(this._segmentOf(ev) as ToggleSegment);
  }

  /** Shows the value of a segment instead of the digits typed so far. */
  protected finishTyping(key: string): void {
    if (this._typing?.key !== key) {
      return;
    }
    // The value already has the digits
    this._typing = undefined;
    this.requestUpdate();
  }

  private _handleKeyDown(ev: KeyboardEvent): void {
    if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.isComposing) {
      return;
    }
    const segment = this._segmentOf(ev);
    if (this._handleKey(ev, segment)) {
      ev.preventDefault();
    } else if (segment.type === "number" && isPlainEnter(ev)) {
      this.finishTyping(segment.key);
      this.commit();
      submitOnEnter(ev, () => this.form);
    }
  }

  private _handleKey(ev: KeyboardEvent, segment: Segment): boolean {
    const isNumber = segment.type === "number";
    switch (ev.key) {
      case "ArrowLeft":
      case "ArrowRight": {
        const rtl = getComputedStyle(this._container!).direction === "rtl";
        this._movedOn = false;
        this._move(segment, (ev.key === "ArrowRight") === rtl ? -1 : 1);
        return true;
      }
      case "ArrowUp":
      case "ArrowDown":
        if (!isNumber) {
          this._toggle(segment);
        } else {
          this._setNumber(() =>
            this.valuesFromStep(segment, ev.key === "ArrowUp" ? 1 : -1)
          );
        }
        return true;
      case "Home":
      case "End": {
        const value = isNumber
          ? ev.key === "Home"
            ? segment.min
            : (segment.end ?? segment.max)
          : undefined;
        if (value !== undefined) {
          this._setNumber(() => ({ [segment.key]: value }));
        }
        return isNumber;
      }
      case "Backspace":
      case "Delete":
        this._erase(segment, ev.key === "Backspace");
        return true;
      case "Enter":
      case " ":
        if (!isNumber) {
          this._toggle(segment);
        }
        return !isNumber;
      default:
        if (!isNumber && ev.key.length === 1 && this._toggleByKey(ev.key)) {
          // Not an input, so the app could take the key for a shortcut
          ev.stopPropagation();
          return true;
        }
        return false;
    }
  }

  private _setNumber(changes: () => SegmentValues): void {
    if (this._editable) {
      this._movedOn = false;
      this._typing = undefined;
      this._selectAfterRender = true;
      this._change(changes());
    }
  }

  private _erase(segment: Segment, moveBack: boolean): void {
    if (this._editable && this.values[segment.key] !== undefined) {
      this._setNumber(() => ({ [segment.key]: undefined }));
    } else if (this._typing) {
      // A zero that isn't a value yet
      this._typing = undefined;
      this.requestUpdate();
    } else if (moveBack) {
      this._move(segment, -1);
    }
  }

  /** Fills in all segments from a text, if it can be read. */
  private _fillIn(text: string): boolean {
    const values = this.segmentsFromText(text);
    if (!values) {
      return false;
    }
    this.valuesLoaded(values);
    this._setNumber(() => values);
    return true;
  }

  private _handlePaste(ev: ClipboardEvent): void {
    ev.preventDefault();
    if (!this._editable) {
      return;
    }
    const text = latinDigits(ev.clipboardData?.getData("text") ?? "").trim();
    if (this._fillIn(text)) {
      return;
    }
    const segment: Segment | undefined = this._segmentOf(ev);
    if (segment?.type !== "number" || !/^\d{1,6}$/.test(text)) {
      return;
    }
    const { max, typeMax = max } = segment;
    if (typeMax === undefined || Number(text) <= typeMax) {
      this._typeDigits(segment, text);
    }
  }

  private _handleFocusIn(ev: FocusEvent): void {
    this._movedOn = false;
    const target = ev.target as Element;
    if (target.matches("input.number")) {
      (target as HTMLInputElement).select();
    }
  }

  // Focuses the number next to the unit, instead of the first segment
  private _handleUnitPointerDown(ev: Event): void {
    const input = (ev.currentTarget as HTMLElement).querySelector("input")!;
    if (ev.target !== input && !this.isDisabled()) {
      ev.preventDefault();
      ev.stopPropagation();
      input.focus();
    }
  }

  // The click after the focus puts the caret where it was
  private _handleNumberClick(ev: Event): void {
    if (!this._typing) {
      (ev.target as HTMLInputElement).select();
    }
  }

  private _handleFocusOut(ev: FocusEvent): void {
    const next = ev.relatedTarget as Node | null;
    if (!this._container?.contains(next)) {
      this._announced = undefined;
    }
    if (this._isInside(next)) {
      return;
    }
    this.settle();
    this.requestUpdate();
    this.handleBlur();
    this.syncValidity();
    this.commit();
  }

  // Safari doesn't focus buttons, so the press would leave the field first and
  // send the change before the clear
  private _keepFocus(ev: Event): void {
    ev.preventDefault();
  }

  private _handleClear(): void {
    this.replaceValues({});
    this.commit();
    if (this._segmentElements().length) {
      // The button goes away with the value
      this.focus();
    } else if (!this._isInside(this._activeElement)) {
      // Focusing a native picker would open it on iOS, so nobody leaves the
      // field later
      this.handleBlur();
      this.syncValidity();
    }
  }

  /** Takes over all values from someone, like from a native picker. */
  protected replaceValues(values: SegmentValues): void {
    this._typing = undefined;
    const empty: SegmentValues = {};
    for (const key of Object.keys(this.values)) {
      empty[key] = undefined;
    }
    this._change({ ...empty, ...values });
  }

  static styles: CSSResultGroup = [
    FormFieldBase.styles,
    css`
      .field {
        /* Next to the text of a segment, on each side */
        --_segment-space: 4px;
        --_segment-size: 28px;
        --_segment-height: 36px;
        /* Above and below the highlight, still part of the segment */
        --_segment-inset: 4px;
        --_segment-radius: var(--ha-border-radius-sm, 4px);
      }

      /* Room for a finger */
      @media (pointer: coarse) {
        .field {
          --_segment-space: 13px;
          --_segment-size: 44px;
          --_segment-height: calc(var(--_min-height) - 2px);
          --_segment-radius: var(--ha-border-radius-md, 8px);
        }
      }

      /* Apart from the segments, which can have another direction */
      .area {
        position: relative;
        flex: 1;
        align-self: stretch;
        display: flex;
        min-width: 0;
        /* Lines up the text with the other fields */
        margin-inline-start: calc(-1 * var(--_segment-space));
      }

      .segments {
        display: flex;
        align-items: center;
        min-width: 0;
        /* 16px keeps iOS from zooming in on focus */
        font-size: var(--ha-font-size-l, 16px);
        font-variant-numeric: tabular-nums;
        line-height: 20px;
      }

      .segment {
        box-sizing: border-box;
        flex: 0 1 auto;
        height: var(--_segment-height);
        margin: 0;
        padding: 0;
        border: 0 solid transparent;
        border-block-width: var(--_segment-inset);
        /* The border takes its height off the inner corners */
        border-radius: var(--_segment-radius) /
          calc(var(--_segment-radius) + var(--_segment-inset));
        outline: none;
        background: none;
        background-clip: padding-box;
        color: inherit;
        font: inherit;
        font-variant-numeric: inherit;
        line-height: inherit;
        text-align: center;
        white-space: nowrap;
        /* No zoom when tapping twice */
        touch-action: manipulation;
      }

      .text {
        padding-inline: var(--_segment-space);
        outline: none;
        overflow-wrap: anywhere;
      }

      .number {
        width: calc(var(--_digits) * 1ch + 2 * var(--_segment-space));
        /* Gives way when all segments don't fit */
        min-width: calc(var(--_digits) * 1ch + 4px);
      }

      .number::placeholder {
        color: var(--_secondary-color);
        opacity: 1;
      }

      .toggle.empty {
        color: var(--_secondary-color);
      }

      /* The whole segment is highlighted instead */
      .number::selection {
        background: transparent;
      }

      .toggle {
        display: flex;
        align-items: center;
        justify-content: center;
        width: var(--_segment-size);
        min-width: max-content;
        padding-inline: 4px;
        cursor: pointer;
        user-select: none;
        -webkit-user-select: none;
      }

      .field.disabled .toggle {
        cursor: default;
      }

      @media (hover: hover) {
        .field:not(.disabled) .segment:hover:not(:focus),
        .field:not(.disabled) .with-unit:hover .segment:not(:focus) {
          background-color: color-mix(in srgb, currentColor 10%, transparent);
        }
      }

      /* Without hover, nothing else tells that a tap switches it. Some phones
         claim to have hover. */
      @media (hover: none), (pointer: coarse) {
        .field:not(.disabled) .toggle:not(:focus) {
          background-color: rgba(128, 128, 128, 0.15);
          background-color: color-mix(in srgb, currentColor 10%, transparent);
        }
      }

      .segment:focus {
        background-color: rgba(0, 154, 199, 0.2);
        box-shadow: inset 0 -2px var(--_focus-color);
      }

      @supports (background: color-mix(in srgb, red, blue)) {
        .segment:focus {
          background-color: color-mix(
            in srgb,
            var(--_focus-color) 20%,
            transparent
          );
        }
      }

      @media (forced-colors: active) {
        /* Transparent would show there */
        .segment {
          border-color: Canvas;
        }

        .segment:focus {
          outline: 2px solid Highlight;
        }
      }

      .with-unit {
        flex: none;
        display: flex;
        align-items: center;
        margin-inline-end: var(--ha-space-1, 4px);
      }

      /* The unit is part of what a finger can hit */
      @media (pointer: coarse) {
        .with-unit {
          --_segment-space: 8px;
          min-height: var(--_segment-height);
          padding-inline: 5px;
          margin-inline-end: 0;
        }
      }

      .literal {
        flex: none;
        color: var(--_secondary-color);
        white-space: pre;
      }
    `,
  ];
}
