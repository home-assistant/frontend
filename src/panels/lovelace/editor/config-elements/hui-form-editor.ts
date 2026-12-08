import type { CSSResultGroup } from "lit";
import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import { capitalizeFirstLetter } from "../../../../common/string/capitalize-first-letter";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import type { LovelaceCardConfig } from "../../../../data/lovelace/config/card";
import type { HomeAssistant } from "../../../../types";
import type { LovelaceGenericElementEditor } from "../../types";
import { configElementStyle } from "./config-elements-style";

@customElement("hui-form-editor")
export class HuiFormEditor
  extends LitElement
  implements LovelaceGenericElementEditor
{
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ attribute: false }) public schema!: HaFormSchema[];

  @state() private _config?: LovelaceCardConfig;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  public assertConfig(_config: LovelaceCardConfig): void {
    return undefined;
  }

  public setConfig(config: LovelaceCardConfig): void {
    this.assertConfig(config);
    this._config = config;
  }

  protected render() {
    if (!this._config) {
      return nothing;
    }

    return html`
      <ha-form
        .hass=${this.hass}
        .data=${this._config}
        .schema=${this.schema}
        .computeLabel=${this._computeLabelCallback(this._localize)}
        .computeHelper=${this._computeHelperCallback(this._localize)}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  public computeLabel = (
    _schema: HaFormSchema,
    _localize: LocalizeFunc
  ): string | undefined => undefined;

  public computeHelper = (
    _schema: HaFormSchema,
    _localize: LocalizeFunc
  ): string | undefined => undefined;

  private _computeLabelCallback = memoizeOne(
    (localize: LocalizeFunc) => (schema: HaFormSchema) =>
      this.computeLabel(schema, localize) ||
      localize(`ui.panel.lovelace.editor.card.generic.${schema.name}`) ||
      capitalizeFirstLetter(schema.name.split("_").join(" "))
  );

  private _computeHelperCallback = memoizeOne(
    (localize: LocalizeFunc) => (schema: HaFormSchema) =>
      this.computeHelper(schema, localize)
  );

  private _valueChanged(ev: CustomEvent): void {
    const config = ev.detail.value;
    fireEvent(this, "config-changed", { config });
  }

  static styles: CSSResultGroup = configElementStyle;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-form-editor": HuiFormEditor;
  }
}
