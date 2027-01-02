import type { PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, queryAll } from "lit/decorators";
import { ifDefined } from "lit/directives/if-defined";
import type { HomeAssistant } from "../../types";
import "../ha-input-helper-text";
import { getHiddenSchemaFields } from "./conditions";
import "./ha-form";
import type { HaForm } from "./ha-form";
import type {
  HaFormDataContainer,
  HaFormElement,
  HaFormGridSchema,
  HaFormSchema,
} from "./types";

@customElement("ha-form-grid")
export class HaFormGrid extends LitElement implements HaFormElement {
  private _hass?: HomeAssistant;

  @property({ attribute: false, noAccessor: true })
  public get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  public set hass(hass: HomeAssistant | undefined) {
    this._hass = hass;
    this._forms?.forEach((form) => {
      form.hass = hass;
    });
  }

  @property({ attribute: false }) public data!: HaFormDataContainer;

  @property({ attribute: false }) public schema!: HaFormGridSchema;

  @property({ type: Boolean }) public disabled = false;

  @property() public label?: string;

  @property() public helper?: string;

  @property({ attribute: false }) public computeLabel?: (
    schema: HaFormSchema,
    data?: HaFormDataContainer
  ) => string;

  @property({ attribute: false }) public computeHelper?: (
    schema: HaFormSchema
  ) => string;

  @property({ attribute: false }) public localizeValue?: (
    key: string
  ) => string;

  @property({ attribute: false }) public context?: Record<string, any>;

  @queryAll("ha-form", true) private _forms?: HaForm[];

  static shadowRootOptions = {
    ...LitElement.shadowRootOptions,
    delegatesFocus: true,
  };

  public reportValidity(): boolean {
    const forms = this._forms ?? [];
    let valid = true;
    for (const form of forms) {
      if (!form.reportValidity()) {
        valid = false;
      }
    }
    return valid;
  }

  protected updated(changedProps: PropertyValues<this>): void {
    super.updated(changedProps);
    if (changedProps.has("schema")) {
      if (this.schema.column_min_width) {
        this.style.setProperty(
          "--form-grid-min-width",
          this.schema.column_min_width
        );
      } else {
        this.style.setProperty("--form-grid-min-width", "");
      }
    }
  }

  protected render(): TemplateResult {
    const hiddenFields = getHiddenSchemaFields(this.schema.schema, this.data);

    // With a helper, the cells form a group that the helper describes, so a
    // screen reader reads it when focus enters the fields.
    return html`
      <div
        class="grid"
        role=${ifDefined(this.helper ? "group" : undefined)}
        aria-label=${ifDefined((this.helper && this.label) || undefined)}
        aria-describedby=${ifDefined(this.helper ? "helper" : undefined)}
      >
        ${this.schema.schema
          .filter((item) => !hiddenFields.has(item.name))
          .map(
            (item) => html`
              <ha-form
                .hass=${this._hass}
                .data=${this.data}
                .schema=${[item]}
                .disabled=${this.disabled}
                .computeLabel=${this.computeLabel}
                .computeHelper=${this.computeHelper}
                .localizeValue=${this.localizeValue}
                .context=${this.context}
              ></ha-form>
            `
          )}
      </div>
      ${
        this.helper
          ? html`<ha-input-helper-text id="helper"
              >${this.helper}</ha-input-helper-text
            >`
          : nothing
      }
    `;
  }

  static styles = css`
    :host {
      display: block;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(
        var(--form-grid-column-count, auto-fit),
        minmax(var(--form-grid-min-width, 200px), 1fr)
      );
      grid-column-gap: var(--ha-space-2);
      grid-row-gap: var(--ha-space-6);
    }
    .grid > ha-form {
      display: block;
    }
    ha-input-helper-text {
      margin-top: var(--ha-space-2);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-form-grid": HaFormGrid;
  }
}
