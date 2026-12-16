import { html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type {
  HaFormSchema,
  SchemaUnion,
} from "../../../../components/ha-form/types";
import {
  DEFAULT_FOOTER_MAX_WIDTH_PX,
  type LovelaceViewFooterConfig,
} from "../../../../data/lovelace/config/view";

const SCHEMA = [
  {
    name: "max_width",
    selector: {
      number: {
        min: 100,
        max: 1600,
        step: 10,
        unit_of_measurement: "px",
      },
    },
  },
] as const satisfies HaFormSchema[];

@customElement("hui-view-footer-settings-editor")
export class HuiViewFooterSettingsEditor extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @property({ attribute: false }) public config?: LovelaceViewFooterConfig;

  protected render() {
    const data = {
      max_width: this.config?.max_width || DEFAULT_FOOTER_MAX_WIDTH_PX,
    };

    return html`
      <ha-form
        .data=${data}
        .schema=${SCHEMA}
        .computeLabel=${this._computeLabel}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private _valueChanged(ev: CustomEvent): void {
    ev.stopPropagation();
    const newData = ev.detail.value;

    const config: LovelaceViewFooterConfig = {
      ...this.config,
      ...newData,
    };

    fireEvent(this, "config-changed", { config });
  }

  private _computeLabel = (schema: SchemaUnion<typeof SCHEMA>) =>
    this._localize(
      `ui.panel.lovelace.editor.edit_view_footer.settings.${schema.name}`
    );
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-view-footer-settings-editor": HuiViewFooterSettingsEditor;
  }
}
