import type { PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, queryAll } from "lit/decorators";
import type { HomeAssistant } from "../../types";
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

    return html`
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
    `;
  }

  static styles = css`
    :host {
      display: grid !important;
      grid-template-columns: repeat(
        var(--form-grid-column-count, auto-fit),
        minmax(var(--form-grid-min-width, 200px), 1fr)
      );
      grid-column-gap: var(--ha-space-2);
      grid-row-gap: var(--ha-space-6);
    }
    :host > ha-form {
      display: block;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-form-grid": HaFormGrid;
  }
}
