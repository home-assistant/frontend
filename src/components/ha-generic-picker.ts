import "@home-assistant/webawesome/dist/components/popover/popover";
import type WaPopover from "@home-assistant/webawesome/dist/components/popover/popover";
import type { RenderItemFunction } from "@lit-labs/virtualizer/virtualize";
import type { ContextType } from "@lit/context";
import { mdiPlaylistPlus, mdiRefresh } from "@mdi/js";
import {
  css,
  html,
  LitElement,
  nothing,
  type CSSResultGroup,
  type PropertyValues,
} from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { ifDefined } from "lit/directives/if-defined";
import { styleMap } from "lit/directives/style-map";
import { tinykeys } from "tinykeys";
import { consume } from "../common/decorators/consume";
import { fireEvent } from "../common/dom/fire_event";
import { configContext, internationalizationContext } from "../data/context";
import { PickerMixin } from "../mixins/picker-mixin";
import type { FuseWeightedKey } from "../resources/fuseMultiTerm";
import { isIosApp } from "../util/is_ios";
import "./ha-alert";
import "./ha-bottom-sheet";
import "./ha-button";
import "./ha-combo-box-item";
import "./ha-icon-button";
import "./ha-input-helper-text";
import "./ha-picker-combo-box";
import type {
  HaPickerComboBox,
  PickerComboBoxItem,
  PickerComboBoxSearchFn,
} from "./ha-picker-combo-box";
import "./ha-picker-field";
import type { HaPickerField } from "./ha-picker-field";
import "./ha-svg-icon";
import "./skeleton/ha-skeleton";

@customElement("ha-generic-picker")
export class HaGenericPicker extends PickerMixin(LitElement) {
  @property({ attribute: "aria-label" })
  public ariaLabel: string | null = null;

  @property({ type: Boolean, attribute: "allow-custom-value" })
  public allowCustomValue;

  @property({ type: String, attribute: "search-label" })
  public searchLabel?: string;

  /** To prevent lags, getItems needs to be memoized */
  @property({ attribute: false })
  public getItems!: (
    searchString?: string,
    section?: string
  ) => (PickerComboBoxItem | string)[] | undefined;

  @property({ attribute: false })
  public getAdditionalItems?: (searchString?: string) => PickerComboBoxItem[];

  @property({ attribute: false })
  public rowRenderer?: RenderItemFunction<PickerComboBoxItem>;

  @property({ attribute: false })
  public getOptionAnnouncementDetail?: (
    item: PickerComboBoxItem
  ) => string | undefined;

  @property({ attribute: false })
  public searchFn?: PickerComboBoxSearchFn<PickerComboBoxItem>;

  @property({ attribute: false })
  public searchKeys?: FuseWeightedKey[];

  @property({ attribute: false })
  public notFoundLabel?: string | ((search: string) => string);

  @property({ attribute: "empty-label" })
  public emptyLabel?: string;

  @property({ attribute: "popover-placement" })
  public popoverPlacement:
    | "bottom"
    | "top"
    | "left"
    | "right"
    | "top-start"
    | "top-end"
    | "right-start"
    | "right-end"
    | "bottom-start"
    | "bottom-end"
    | "left-start"
    | "left-end" = "bottom";

  /** If set picker shows an add button instead of textbox when value isn't set */
  @property({ attribute: "add-button-label" }) public addButtonLabel?: string;

  /** Section filter buttons for the list, section headers needs to be defined in getItems as strings */
  @property({ attribute: false }) public sections?: (
    | {
        id: string;
        label: string;
      }
    | "separator"
  )[];

  @property({ attribute: "selected-section" }) public selectedSection?: string;

  @property({ attribute: false }) public popoverAnchor?: Element | null;

  @property({ type: Boolean, attribute: "use-top-label" })
  public useTopLabel = false;

  @property({ attribute: "custom-value-label" })
  public customValueLabel?: string;

  @property({ type: Boolean, attribute: "no-sort" }) public noSort = false;

  @property({ attribute: "pin-block" })
  public pinBlock?: "start" | "center" | "end" | "nearest";

  // Skip the "unknown value" highlight and note for a value that is not in the
  // list but that the value renderer presents on its own.
  @property({ type: Boolean, attribute: "no-unknown-state" })
  public noUnknownState = false;

  /** Shows a skeleton in place of the field while its items load. */
  @property({ type: Boolean, reflect: true }) public loading = false;

  /**
   * Shows this error with a retry button in place of the field when its items
   * failed to load. The retry button fires `picker-retry`.
   */
  @property({ attribute: false }) public loadError?: string;

  @query(".container") private _containerElement?: HTMLDivElement;

  @query("ha-picker-combo-box") private _comboBox?: HaPickerComboBox;

  @query("ha-picker-field") private _pickerField?: HaPickerField;

  @query('slot[name="field"]') private _fieldSlot?: HTMLSlotElement;

  @query("wa-popover") private _popover?: WaPopover;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig?: ContextType<typeof configContext>;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n?: ContextType<typeof internationalizationContext>;

  // Set once loading starts, then hidden with CSS once it ends, so the
  // skeleton fades out over the field
  @state() private _skeletonShown = false;

  @state() private _opened = false;

  @state() private _pickerWrapperOpen = false;

  @state() private _popoverWidth = 0;

  @state() private _popoverMinHeight = 0;

  @state() private _openedNarrow = false;

  @state() private _unknownValue = false;

  @state() private _selectedValue?: string;

  static shadowRootOptions = {
    ...LitElement.shadowRootOptions,
    delegatesFocus: true,
  };

  private _narrow = false;

  // helper to set new value after closing picker, to avoid flicker
  private _newValue?: string;

  @property({ attribute: "error-message" }) public errorMessage?: string;

  @property({ type: Boolean, reflect: true }) public invalid = false;

  private _unsubscribeTinyKeys?: () => void;

  protected willUpdate(changedProperties: PropertyValues<this>) {
    if (changedProperties.has("loading") && this.loading) {
      this._skeletonShown = true;
    }
    if (
      changedProperties.has("value") ||
      changedProperties.has("noUnknownState") ||
      changedProperties.has("loading") ||
      changedProperties.has("loadError")
    ) {
      this._setUnknownValue();
    }
  }

  public setFieldValue(value: string) {
    if (this._comboBox) {
      this._comboBox.setFieldValue(value);
      return;
    }
    // Store initial value to set when opened
    this._initialFieldValue = value;
  }

  public override async focus(options?: FocusOptions) {
    await this.updateComplete;
    const fieldSlot = this._fieldSlot;
    if (fieldSlot?.assignedElements().length) {
      // Focus the first control in the assigned field, which may be wrapped.
      for (const field of fieldSlot.assignedElements({ flatten: true })) {
        for (const element of [field, ...field.querySelectorAll("*")]) {
          if (
            !(element instanceof HTMLElement) ||
            (element.tabIndex < 0 &&
              !(
                element.localName.includes("-") &&
                (element.shadowRoot?.delegatesFocus ||
                  element.focus !== HTMLElement.prototype.focus)
              ))
          ) {
            continue;
          }
          if (element instanceof LitElement) {
            // eslint-disable-next-line no-await-in-loop
            await element.updateComplete;
          }
          // Wait for a custom control to focus before trying the next one.
          // eslint-disable-next-line no-await-in-loop
          await element.focus(options);
          if (element.matches(":focus-within")) {
            return;
          }
        }
      }
      return;
    }
    // Let the browser delegate focus to the add button.
    if (this.addButtonLabel && !this.value) {
      super.focus(options);
      return;
    }
    await this._pickerField?.focus();
  }

  protected render() {
    // Only show label if it's not a top label and there is a value.
    const label = this.useTopLabel && this.value ? undefined : this.label;

    return html`<div class="container">
        ${
          this.useTopLabel && this.label
            ? html`<label ?disabled=${this.disabled}>${this.label}</label>`
            : nothing
        }
        <div id="picker">
          <div class="field" ?inert=${this.loading || !!this.loadError}>
            <slot name="field">
              ${
                this.addButtonLabel && !this.value
                  ? html`<ha-button
                      size="s"
                      appearance="filled"
                      @click=${this.open}
                      .disabled=${this.disabled}
                    >
                      <ha-svg-icon
                        .path=${mdiPlaylistPlus}
                        slot="start"
                      ></ha-svg-icon>
                      ${this.addButtonLabel}
                    </ha-button>`
                  : html`<ha-picker-field
                      type="button"
                      class=${this._opened ? "opened" : ""}
                      compact
                      .unknown=${this._unknownValue}
                      .unknownItemText=${this.unknownItemText}
                      aria-label=${ifDefined(this.ariaLabel || this.label)}
                      @click=${this.open}
                      @clear=${this._clear}
                      .icon=${this.icon}
                      .image=${this.image}
                      .label=${label}
                      .placeholder=${this.placeholder}
                      .value=${this.value}
                      .valueRenderer=${this.valueRenderer}
                      .required=${this.required}
                      .disabled=${this.disabled}
                      .invalid=${this.invalid}
                      .hideClearIcon=${this.hideClearIcon}
                    >
                      <slot name="start"></slot>
                    </ha-picker-field>`
              }
            </slot>
          </div>
          ${
            this._skeletonShown
              ? html`<ha-skeleton
                  class="loading-skeleton"
                  role=${ifDefined(this.loading ? "progressbar" : undefined)}
                  aria-label=${ifDefined(
                    this.loading ? this._loadingLabel() : undefined
                  )}
                ></ha-skeleton>`
              : nothing
          }
          ${
            this.loadError
              ? html`<div class="load-error">
                  <ha-alert alert-type="error">
                    ${this.loadError}
                    <ha-icon-button
                      slot="action"
                      .path=${mdiRefresh}
                      .label=${this._i18n?.localize("ui.common.retry")}
                      @click=${this._retry}
                    ></ha-icon-button>
                  </ha-alert>
                </div>`
              : nothing
          }
        </div>
        ${
          this._pickerWrapperOpen || this._opened
            ? this._openedNarrow
              ? html`
                  <ha-bottom-sheet
                    flexcontent
                    .open=${this._pickerWrapperOpen}
                    @wa-after-show=${this._dialogOpened}
                    @closed=${this._hidePicker}
                    role="dialog"
                    aria-modal="true"
                    aria-label=${this.ariaLabel || this.label || "Select option"}
                  >
                    ${this._renderComboBox(true)}
                  </ha-bottom-sheet>
                `
              : html`
                  <wa-popover
                    .open=${this._pickerWrapperOpen}
                    style=${styleMap({
                      "--body-width": `${this._popoverWidth}px`,
                      "--body-min-height": `${this._popoverMinHeight}px`,
                    })}
                    without-arrow
                    distance="0"
                    .placement=${this.popoverPlacement}
                    .for=${this.popoverAnchor ? null : "picker"}
                    .anchor=${this.popoverAnchor ?? null}
                    auto-size="vertical"
                    auto-size-padding="16"
                    @wa-after-show=${this._dialogOpened}
                    @wa-after-hide=${this._hidePicker}
                    trap-focus
                    role="dialog"
                    aria-modal="true"
                    aria-label=${this.ariaLabel || this.label || "Select option"}
                  >
                    ${this._renderComboBox()}
                  </wa-popover>
                `
            : nothing
        }
      </div>
      ${this._renderHelper()}`;
  }

  private _renderComboBox(dialogMode = false) {
    // The list sizes the popover, so it is rendered as it opens, not once shown.
    if (!this._pickerWrapperOpen && !this._opened) {
      return nothing;
    }
    return html`
      <ha-picker-combo-box
        id="combo-box"
        .shown=${this._opened}
        .allowCustomValue=${this.allowCustomValue}
        .label=${this.searchLabel}
        .ariaLabel=${this.ariaLabel || this.label || this.placeholder || null}
        .value=${this._selectedValue ?? this.value}
        @value-changed=${this._valueChanged}
        .rowRenderer=${this.rowRenderer}
        .getOptionAnnouncementDetail=${this.getOptionAnnouncementDetail}
        .notFoundLabel=${this.notFoundLabel}
        .emptyLabel=${this.emptyLabel}
        .getItems=${this.getItems}
        .getAdditionalItems=${this.getAdditionalItems}
        .searchFn=${this.searchFn}
        .mode=${dialogMode ? "dialog" : "popover"}
        .sections=${this.sections}
        .selectedSection=${this.selectedSection}
        .searchKeys=${this.searchKeys}
        .customValueLabel=${this.customValueLabel}
        .noSort=${this.noSort}
        .pinBlock=${this.pinBlock}
      ></ha-picker-combo-box>
    `;
  }

  private _loadingLabel() {
    const label = this.ariaLabel || this.label || this.placeholder;
    return label
      ? this._i18n?.localize("ui.components.generic-picker.loading", {
          label,
        })
      : this._i18n?.localize("ui.common.loading");
  }

  private _retry(ev: Event) {
    ev.stopPropagation();
    fireEvent(this, "picker-retry");
  }

  private _setUnknownValue = () => {
    const items = this.getItems();
    if (
      this.loading ||
      this.loadError ||
      this.noUnknownState ||
      this.allowCustomValue ||
      this.value === undefined ||
      this.value === null ||
      this.value === "" ||
      !items
    ) {
      this._unknownValue = false;
      return;
    }

    this._unknownValue = !items.some(
      (item) => typeof item !== "string" && item.id === this.value
    );
  };

  private _renderHelper() {
    const showError = this.invalid && this.errorMessage;

    if (!showError && !this.helper) {
      return nothing;
    }

    return html`<ha-input-helper-text>
      ${
        showError
          ? html`<span class="error">${this.errorMessage}</span> ${
                this.helper
                  ? html`<span class="helper">${this.helper}</span>`
                  : nothing
              }`
          : this.helper
      }
    </ha-input-helper-text>`;
  }

  private _initialFieldValue?: string;

  public refreshItems() {
    this._comboBox?.refreshItems();
  }

  private _dialogOpened = () => {
    this._opened = true;
    // Filtering must not shrink the popover under the size it opened with.
    this._popoverMinHeight = this._popover?.body.offsetHeight ?? 0;
    fireEvent(this, "picker-opened");
    requestAnimationFrame(() => {
      // Set initial field value if needed
      if (this._initialFieldValue) {
        this._comboBox?.setFieldValue(this._initialFieldValue);
        this._initialFieldValue = undefined;
      }
      if (
        this._hassConfig?.auth?.external &&
        isIosApp(this._hassConfig.auth.external)
      ) {
        this._hassConfig.auth.external.fireMessage({
          type: "focus_element",
          payload: {
            element_id: "combo-box",
          },
        });
        return;
      }

      this._comboBox?.focus();
    });
  };

  private _hidePicker(ev: Event) {
    ev.stopPropagation();
    if (this._newValue) {
      fireEvent(this, "value-changed", { value: this._newValue });
      this._newValue = undefined;
    }

    this._opened = false;
    this._pickerWrapperOpen = false;
    this._popoverMinHeight = 0;
    this._selectedValue = undefined;
    this._unsubscribeTinyKeys?.();
    fireEvent(this, "picker-closed");
  }

  private _valueChanged(ev: CustomEvent) {
    ev.stopPropagation();
    const value = ev.detail.value;
    if (!value) {
      return;
    }
    this._pickerWrapperOpen = false;
    this._newValue = value;
  }

  private _clear(e: CustomEvent) {
    e.stopPropagation();
    this._setValue(undefined);
  }

  private _setValue(value: string | undefined) {
    this.value = value;
    fireEvent(this, "value-changed", { value });
  }

  public async open(
    ev?: Event,
    options?: {
      selectedValue?: string;
    }
  ) {
    ev?.stopPropagation();

    if (this.disabled || this.loading || this.loadError) {
      return;
    }
    this._selectedValue = options?.selectedValue;
    this._openedNarrow = this._narrow;
    this._popoverWidth = this._containerElement?.offsetWidth || 250;
    this._pickerWrapperOpen = true;
    this._unsubscribeTinyKeys = tinykeys(this, {
      Escape: this._handleEscClose,
    });
  }

  connectedCallback() {
    super.connectedCallback();
    this._handleResize();
    window.addEventListener("resize", this._handleResize);
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener("resize", this._handleResize);
    this._unsubscribeTinyKeys?.();
  }

  private _handleResize = () => {
    this._narrow =
      window.matchMedia("(max-width: 870px)").matches ||
      window.matchMedia("(max-height: 500px)").matches;

    if (!this._openedNarrow && this._pickerWrapperOpen) {
      this._popoverWidth = this._containerElement?.offsetWidth || 250;
    }
  };

  private _handleEscClose = (ev: KeyboardEvent) => {
    ev.stopPropagation();
  };

  static get styles(): CSSResultGroup {
    return [
      css`
        .container {
          position: relative;
          display: block;
          max-width: 100%;
        }
        /* The error shares the field's cell, so a wrapping error grows the
           picker instead of covering what follows */
        #picker {
          position: relative;
          display: grid;
        }
        #picker > .field,
        #picker > .load-error {
          grid-area: 1 / 1;
          min-width: 0;
        }
        /* The field keeps its place under the skeleton, so nothing moves and
           the two cross fade once loading ends */
        .field {
          transition: opacity var(--ha-animation-duration-fast, 150ms) ease-out;
        }
        :host([loading]) .field,
        .field[inert] {
          opacity: 0;
        }
        .loading-skeleton {
          position: absolute;
          inset: 0;
          --ha-skeleton-border-radius: var(--ha-border-radius-sm);
          transition: opacity var(--ha-animation-duration-fast, 150ms) ease-out;
        }
        @starting-style {
          .loading-skeleton {
            opacity: 0;
          }
        }
        /* Hidden once faded out, and at once when no fade runs */
        :host(:not([loading])) .loading-skeleton {
          opacity: 0;
          visibility: hidden;
          pointer-events: none;
          transition:
            opacity var(--ha-animation-duration-fast, 150ms) ease-out,
            visibility 0s linear var(--ha-animation-duration-fast, 150ms);
        }
        .load-error {
          display: flex;
          align-items: center;
        }
        .load-error ha-alert {
          flex: 1;
        }
        label[disabled] {
          color: var(--mdc-text-field-disabled-ink-color, rgba(0, 0, 0, 0.6));
        }
        label {
          display: block;
          margin: 0 0 8px;
        }
        ha-input-helper-text {
          display: block;
          margin: var(--ha-space-2) 0 0;
        }
        :host([invalid]) ha-input-helper-text {
          color: var(--mdc-theme-error, var(--error-color, #b00020));
        }
        ha-input-helper-text .error,
        ha-input-helper-text .helper {
          display: block;
        }
        ha-input-helper-text .helper {
          color: var(--secondary-text-color);
        }

        wa-popover {
          --wa-space-l: 0;
          /* The surface of a dropdown menu, not of a dialog. */
          --wa-panel-border-radius: var(--ha-border-radius-md);
        }

        wa-popover::part(dialog)::backdrop {
          background: none;
        }

        wa-popover::part(body) {
          width: var(--ha-generic-picker-width, max(var(--body-width), 250px));
          max-width: var(
            --ha-generic-picker-max-width,
            var(--ha-generic-picker-width, max(var(--body-width), 250px))
          );
          display: flex;
          flex-direction: column;
          box-shadow: var(--ha-box-shadow-m);
          height: fit-content;
          min-height: var(--body-min-height, 0);
          max-height: min(70vh, 500px);
          overflow: hidden;
        }

        @media (max-height: 1000px) {
          wa-popover::part(body) {
            max-height: min(70vh, 400px);
          }
        }

        ha-bottom-sheet {
          --ha-bottom-sheet-height: calc(
            var(--ha-dynamic-viewport-height) - var(--ha-space-12)
          );
          --ha-bottom-sheet-max-height: var(--ha-bottom-sheet-height);
          --ha-bottom-sheet-max-width: 600px;
          --ha-bottom-sheet-padding: 0;
          --ha-bottom-sheet-surface-background: var(--card-background-color);
          --ha-bottom-sheet-border-radius: var(--ha-border-radius-2xl);
          --ha-bottom-sheet-content-padding: 0 var(--safe-area-inset-right)
            var(--safe-area-inset-bottom) var(--safe-area-inset-left);
        }

        ha-picker-field.opened {
          --mdc-text-field-idle-line-color: var(--primary-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-generic-picker": HaGenericPicker;
  }

  interface HASSDomEvents {
    "picker-closed": undefined;
    "picker-opened": undefined;
    "picker-retry": undefined;
  }
}
