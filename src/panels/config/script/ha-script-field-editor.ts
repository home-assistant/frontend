import { LitElement, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../common/translations/localize";
import { fireEvent } from "../../../common/dom/fire_event";
import { slugify } from "../../../common/string/slugify";
import "../../../components/ha-alert";
import "../../../components/ha-form/ha-form";
import type { SchemaUnion } from "../../../components/ha-form/types";
import "../../../components/ha-yaml-editor";
import type { HaYamlEditor } from "../../../components/ha-yaml-editor";
import type { Field } from "../../../data/script";
import { haStyle } from "../../../resources/styles";

@customElement("ha-script-field-editor")
export default class HaScriptFieldEditor extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @property() public key!: string;

  @property({ attribute: false }) public excludeKeys: string[] = [];

  @property({ attribute: false }) public field!: Field;

  @property({ type: Boolean }) public disabled = false;

  @property({ type: Boolean, attribute: "yaml-mode" }) public yamlMode = false;

  @state() private _uiError?: Record<string, string>;

  @query("ha-yaml-editor") public yamlEditor?: HaYamlEditor;

  @state() private _yamlError?: undefined | "yaml_error" | "key_not_unique";

  private _errorKey?: string;

  private _schema = memoizeOne(
    () =>
      [
        {
          name: "name",
          selector: { text: {} },
        },
        {
          name: "key",
          selector: { text: {} },
        },
        {
          name: "required",
          selector: { boolean: {} },
        },
      ] as const
  );

  protected render() {
    const schema = this._schema();
    const data = { ...this.field, key: this._errorKey ?? this.key };

    const yamlValue = { [this.key]: this.field };

    return html`
      ${
        this.yamlMode
          ? html`${
                this._yamlError
                  ? html`<ha-alert alert-type="error">
                      ${this._localize(
                        `ui.panel.config.script.editor.field.${this._yamlError}`
                      )}
                    </ha-alert>`
                  : nothing
              }
              <ha-yaml-editor
                .defaultValue=${yamlValue}
                @value-changed=${this._onYamlChange}
              ></ha-yaml-editor>`
          : html`<ha-form
              .schema=${schema}
              .data=${data}
              .error=${this._uiError}
              .disabled=${this.disabled}
              .computeLabel=${this._computeLabelCallback}
              .computeError=${this._computeError}
              @value-changed=${this._valueChanged}
            ></ha-form>`
      }
    `;
  }

  private _maybeSetKey(value): void {
    const nameChanged = value.name !== this.field.name;
    const keyChanged = value.key !== this.key;
    if (!nameChanged || keyChanged) {
      return;
    }
    const slugifyName = this.field.name
      ? slugify(this.field.name)
      : this._localize("ui.panel.config.script.editor.field.field") || "field";
    const regex = new RegExp(`^${slugifyName}(_\\d)?$`);
    if (regex.test(this.key)) {
      let key = !value.name
        ? this._localize("ui.panel.config.script.editor.field.field") || "field"
        : slugify(value.name);
      if (this.excludeKeys.includes(key)) {
        let uniqueKey: string;
        let i = 2;
        do {
          uniqueKey = `${key}_${i}`;
          i++;
        } while (this.excludeKeys.includes(uniqueKey));
        key = uniqueKey;
      }
      value.key = key;
    }
  }

  private _valueChanged(ev: CustomEvent) {
    ev.stopPropagation();
    const value = { ...ev.detail.value };

    this._maybeSetKey(value);

    // Don't allow to set an empty key, or duplicate an existing key.
    if (!value.key || this.excludeKeys.includes(value.key)) {
      this._uiError = value.key
        ? {
            key: "key_not_unique",
          }
        : {
            key: "key_not_null",
          };
      this._errorKey = value.key ?? "";
      return;
    }
    this._errorKey = undefined;
    this._uiError = undefined;

    // If we render the default with an incompatible selector, it risks throwing an exception and not rendering.
    // Clear the default when changing the selector type.
    if (
      Object.keys(this.field.selector)[0] !== Object.keys(value.selector)[0]
    ) {
      delete value.default;
    }

    fireEvent(this, "value-changed", { value });
  }

  private _onYamlChange(ev: CustomEvent) {
    ev.stopPropagation();
    const value = { ...ev.detail.value };

    if (
      typeof value !== "object" ||
      Object.keys(value).length !== 1 ||
      !value[Object.keys(value)[0]] ||
      !value[Object.keys(value)[0]].selector
    ) {
      this._yamlError = "yaml_error";
      return;
    }
    const key = Object.keys(value)[0];
    if (this.excludeKeys.includes(key)) {
      this._yamlError = "key_not_unique";
      return;
    }
    this._yamlError = undefined;

    const newValue = { ...value[key], key };

    fireEvent(this, "yaml-changed", { value: newValue });
  }

  private _computeLabelCallback = (
    schema: SchemaUnion<ReturnType<typeof this._schema>>
  ): string =>
    this._localize(`ui.panel.config.script.editor.field.${schema.name}`);

  private _computeError = (error: string) =>
    this._localize(`ui.panel.config.script.editor.field.${error}` as any) ||
    error;

  static styles = haStyle;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-script-field-editor": HaScriptFieldEditor;
  }
}
