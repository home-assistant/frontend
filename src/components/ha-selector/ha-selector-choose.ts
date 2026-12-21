import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import { fireEvent } from "../../common/dom/fire_event";
import { isTemplate } from "../../common/string/has-template";
import type { ChooseSelector, Selector } from "../../data/selector";
import type { HomeAssistant } from "../../types";
import type { LocalizeFunc } from "../../common/translations/localize";
import "../ha-button-toggle-group";
import "./ha-selector";
import type { HaSelector } from "./ha-selector";

/**
 * A copy of the value with each choice's value under its key. A plain value,
 * like a duration without active_choice, belongs to the active choice.
 */
export const computeChooseValues = (
  value: any,
  activeChoice: string
): Record<string, any> => {
  if (value === null || value === undefined) {
    return {};
  }
  return typeof value === "object" && "active_choice" in value
    ? { ...value }
    : { [activeChoice]: value };
};

@customElement("ha-selector-choose")
export class HaChooseSelector extends LitElement {
  private _hass?: HomeAssistant;

  @property({ attribute: false, noAccessor: true })
  public get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  public set hass(hass: HomeAssistant | undefined) {
    this._hass = hass;
    if (this._selectorElement) {
      this._selectorElement.hass = hass;
    }
  }

  @property({ attribute: false }) public selector!: ChooseSelector;

  @property() public value?: any;

  @property() public label?: string;

  @property() public helper?: string;

  @property({ attribute: false }) public context?: Record<string, any>;

  @property({ attribute: false })
  public localizeValue?: (key: string) => string;

  @property({ type: Boolean }) public disabled = false;

  @property({ type: Boolean }) public required = true;

  @consumeLocalize()
  protected _localize?: LocalizeFunc;

  @state() public _activeChoice?: string;

  @query("ha-selector") private _selectorElement?: HaSelector;

  protected willUpdate(changedProperties: PropertyValues<this>): void {
    if (
      changedProperties.has("selector") &&
      (!this._activeChoice ||
        !(this._activeChoice in this.selector.choose.choices))
    ) {
      this._setActiveChoice();
    }
    if (
      changedProperties.has("value") &&
      typeof this.value === "object" &&
      this.value !== null &&
      "active_choice" in this.value &&
      this.value.active_choice in this.selector.choose.choices &&
      this.value.active_choice !== this._activeChoice
    ) {
      this._setActiveChoice();
    }
  }

  protected render() {
    if (!this._activeChoice) {
      return nothing;
    }

    const selector = this._selector(this._activeChoice);
    const value = this._value(this._activeChoice);

    return html`<div class="multi-header">
        <span>${this.label}${this.required ? "*" : ""}</span>
        <ha-button-toggle-group
          size="s"
          .buttons=${this._toggleButtons(
            this.selector.choose.choices,
            this.selector.choose.translation_key,
            this._localize
          )}
          .active=${this._activeChoice}
          .disabled=${this.disabled}
          @value-changed=${this._choiceChanged}
        ></ha-button-toggle-group>
      </div>
      <ha-selector
        .hass=${this._hass}
        .selector=${selector}
        .value=${value}
        .disabled=${this.disabled}
        .required=${this.required}
        .context=${this.context}
        @value-changed=${this._handleValueChanged}
        .helper=${this.helper}
        .localizeValue=${this.localizeValue}
      ></ha-selector>`;
  }

  private _toggleButtons = memoizeOne(
    (
      choices: ChooseSelector["choose"]["choices"],
      translationKey?: string,
      _localize?: LocalizeFunc
    ) =>
      Object.keys(choices).map((choice) => ({
        label:
          this.localizeValue && translationKey
            ? this.localizeValue(`${translationKey}.choices.${choice}`)
            : choice,
        value: choice,
      }))
  );

  private _choiceChanged(ev) {
    ev.stopPropagation();
    const value = computeChooseValues(this.value, this._activeChoice!);
    const choice = ev.detail?.value || ev.target.value;
    this._activeChoice = choice;
    if (choice && "constant" in this.selector.choose.choices[choice].selector) {
      value[choice] =
        this.selector.choose.choices[choice].selector.constant?.value;
    }
    fireEvent(this, "value-changed", {
      value: {
        ...value,
        active_choice: this._activeChoice,
      },
    });
  }

  private _handleValueChanged(ev: CustomEvent) {
    ev.stopPropagation();
    const value = computeChooseValues(this.value, this._activeChoice!);
    fireEvent(this, "value-changed", {
      value: {
        ...value,
        [this._activeChoice!]: ev.detail.value,
        active_choice: this._activeChoice,
      },
    });
  }

  private _selector(choice?: string): Selector {
    const choices = this.selector.choose.choices;

    choice = choice || this.value?.active_choice;

    if (choice && choice in choices) {
      return choices[choice].selector;
    }

    return choices[Object.keys(choices)[0]].selector;
  }

  private _value(choice?: string): any {
    if (this.value === null || this.value === undefined) {
      return undefined;
    }
    return typeof this.value === "object" && "active_choice" in this.value
      ? this.value[choice || this.value.active_choice]
      : this.value;
  }

  private _setActiveChoice() {
    if (this.value) {
      if (typeof this.value === "object" && "active_choice" in this.value) {
        if (this.value.active_choice in this.selector.choose.choices) {
          this._activeChoice = this.value.active_choice;
          return;
        }
      } else {
        const typeofValue = typeof this.value;
        const selectorTypes = Object.values(this.selector.choose.choices).map(
          (choice) => Object.keys(choice.selector)[0]
        );
        if (typeofValue === "number" && selectorTypes.includes("number")) {
          this._activeChoice = Object.keys(this.selector.choose.choices)[
            selectorTypes.indexOf("number")
          ];
          return;
        }
        if (
          typeofValue === "string" &&
          isTemplate(this.value) &&
          selectorTypes.includes("template")
        ) {
          this._activeChoice = Object.keys(this.selector.choose.choices)[
            selectorTypes.indexOf("template")
          ];
          return;
        }
        if (
          typeofValue === "string" &&
          this.value.includes(".") &&
          selectorTypes.includes("entity")
        ) {
          this._activeChoice = Object.keys(this.selector.choose.choices)[
            selectorTypes.indexOf("entity")
          ];
          return;
        }
        if (typeofValue === "string" && selectorTypes.includes("text")) {
          this._activeChoice = Object.keys(this.selector.choose.choices)[
            selectorTypes.indexOf("text")
          ];
          return;
        }
        if (
          typeofValue === "object" &&
          !Array.isArray(this.value) &&
          Object.keys(this.value).length > 0 &&
          Object.keys(this.value).every((key) =>
            ["days", "hours", "minutes", "seconds", "milliseconds"].includes(
              key
            )
          ) &&
          selectorTypes.includes("duration")
        ) {
          this._activeChoice = Object.keys(this.selector.choose.choices)[
            selectorTypes.indexOf("duration")
          ];
          return;
        }
      }
    }
    this._activeChoice = Object.keys(this.selector.choose.choices)[0];
  }

  static styles = css`
    .multi-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: var(--ha-space-2);
    }
    ha-button-toggle-group {
      display: block;
      justify-self: end;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-selector-choose": HaChooseSelector;
  }
}
