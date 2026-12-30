import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query } from "lit/decorators";
import type { HomeAssistant } from "../../types";
import "./ha-form";
import type { HaForm } from "./ha-form";
import type {
  HaFormDataContainer,
  HaFormElement,
  HaFormSchema,
  HaFormSectionSchema,
} from "./types";

@customElement("ha-form-section")
export class HaFormSection extends LitElement implements HaFormElement {
  private _hass?: HomeAssistant;

  @property({ attribute: false, noAccessor: true })
  public get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  public set hass(hass: HomeAssistant | undefined) {
    this._hass = hass;
    if (this._form) {
      this._form.hass = hass;
    }
  }

  @property({ attribute: false }) public data!: HaFormDataContainer;

  @property({ attribute: false }) public schema!: HaFormSectionSchema;

  @property({ type: Boolean }) public disabled = false;

  @property({ attribute: false }) public computeLabel?: (
    schema: HaFormSchema,
    data?: HaFormDataContainer,
    options?: { path?: string[] }
  ) => string;

  @property({ attribute: false }) public computeHelper?: (
    schema: HaFormSchema,
    options?: { path?: string[] }
  ) => string;

  @property({ attribute: false }) public localizeValue?: (
    key: string
  ) => string;

  @property({ attribute: false }) public context?: Record<string, any>;

  @query("ha-form", true) private _form?: HaForm;

  static shadowRootOptions = {
    ...LitElement.shadowRootOptions,
    delegatesFocus: true,
  };

  public reportValidity(): boolean {
    return this._form?.reportValidity() ?? true;
  }

  private _renderDescription() {
    const description = this.computeHelper?.(this.schema);
    return description ? html`<p>${description}</p>` : nothing;
  }

  private _computeLabel = (
    schema: HaFormSchema,
    data?: HaFormDataContainer,
    options?: { path?: string[] }
  ) => {
    if (!this.computeLabel) return this.computeLabel;

    return this.computeLabel(schema, data, {
      ...options,
      path: [...(options?.path || []), this.schema.name],
    });
  };

  private _computeHelper = (
    schema: HaFormSchema,
    options?: { path?: string[] }
  ) => {
    if (!this.computeHelper) return this.computeHelper;

    return this.computeHelper(schema, {
      ...options,
      path: [...(options?.path || []), this.schema.name],
    });
  };

  protected render() {
    return html`
      <div
        class="title"
        role="heading"
        aria-level=${this.schema.headingLevel ?? 3}
      >
        ${this.schema.title || this.computeLabel?.(this.schema)}
      </div>
      ${this._renderDescription()}
      <ha-form
        .hass=${this._hass}
        .data=${this.data}
        .schema=${this.schema.schema}
        .disabled=${this.disabled}
        .computeLabel=${this._computeLabel}
        .computeHelper=${this._computeHelper}
        .localizeValue=${this.localizeValue}
        .context=${this.context}
      ></ha-form>
    `;
  }

  static styles = css`
    /* Added to the margin ha-form puts between its items, so that a section
       stands further from what follows than its own fields do. */
    :host(:not(:last-child)) {
      padding-bottom: var(--ha-space-2);
    }
    .title {
      margin-bottom: var(--ha-space-3);
      color: var(--primary-text-color);
      font-size: var(--ha-font-size-l);
      font-weight: var(--ha-font-weight-medium);
      line-height: var(--ha-line-height-condensed);
    }
    p {
      margin: 0 0 var(--ha-space-6);
    }
    ha-form {
      display: block;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-form-section": HaFormSection;
  }
}
