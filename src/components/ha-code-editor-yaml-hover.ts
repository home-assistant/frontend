import { css, html, LitElement, nothing } from "lit";
import { customElement, property } from "lit/decorators";
import type { LocalizeFunc } from "../common/translations/localize";
import type { YamlFieldSchema } from "../resources/yaml_field_schema";
import {
  describeYamlField,
  selectorType,
} from "../resources/yaml_field_schema";

const formatValue = (value: unknown): string =>
  typeof value === "object" ? JSON.stringify(value) : String(value);

/**
 * Hover tooltip for a key in a YAML document described by a field schema:
 * its name, whether it is required, its type, description, example and
 * default.
 */
@customElement("ha-code-editor-yaml-hover")
export class HaCodeEditorYamlHover extends LitElement {
  @property({ attribute: false }) public fieldName = "";

  @property({ attribute: false }) public fieldSchema?: YamlFieldSchema;

  /** Translates the description and labels. Without it, labels are English. */
  @property({ attribute: false }) public localize?: LocalizeFunc;

  render() {
    const schema = this.fieldSchema;
    if (!schema) return nothing;

    const description = describeYamlField(schema, this.localize);
    const type = selectorType(schema.selector);

    return html`
      <div class="header">
        <code class="key">${this.fieldName}</code>
        ${
          schema.required
            ? html`<span class="badge required"
                >${
                  this.localize?.(
                    "ui.components.yaml-editor.schema.required"
                  ) || "Required"
                }</span
              >`
            : nothing
        }
        ${type ? html`<span class="badge">${type}</span>` : nothing}
      </div>
      ${description ? html`<div class="desc">${description}</div>` : nothing}
      ${
        schema.example != null
          ? html`<div class="meta">
              ${
                this.localize?.("ui.components.yaml-editor.schema.example", {
                  value: html`<code>${formatValue(schema.example)}</code>`,
                }) || html`Example: <code>${formatValue(schema.example)}</code>`
              }
            </div>`
          : nothing
      }
      ${
        schema.default != null
          ? html`<div class="meta">
              ${
                this.localize?.("ui.components.yaml-editor.schema.default", {
                  value: html`<code>${formatValue(schema.default)}</code>`,
                }) || html`Default: <code>${formatValue(schema.default)}</code>`
              }
            </div>`
          : nothing
      }
    `;
  }

  static styles = css`
    :host {
      display: block;
      padding: 6px 10px;
      max-width: 360px;
      line-height: 1.5;
    }

    .header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      margin-bottom: var(--ha-space-1);
    }

    .key {
      font-family: var(--ha-font-family-code);
      font-size: 0.9em;
      font-weight: var(--ha-font-weight-bold);
    }

    .badge {
      border-radius: var(--ha-border-radius-sm);
      padding: 0 var(--ha-space-1);
      font-size: 0.8em;
      background-color: color-mix(
        in srgb,
        var(--primary-color) 12%,
        transparent
      );
    }

    .badge.required {
      color: var(--error-color);
      background-color: color-mix(in srgb, var(--error-color) 12%, transparent);
    }

    .desc,
    .meta {
      font-size: 0.9em;
      color: var(--secondary-text-color);
    }

    .meta code {
      font-family: var(--ha-font-family-code);
      overflow-wrap: anywhere;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-code-editor-yaml-hover": HaCodeEditorYamlHover;
  }
}
