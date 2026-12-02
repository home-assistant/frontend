import { html, LitElement, nothing } from "lit";
import memoizeOne from "memoize-one";
import { customElement, state } from "lit/decorators";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type {
  HaFormSchema,
  SchemaUnion,
} from "../../../../components/ha-form/types";
import type { IframeDashboardStrategyConfig } from "../../strategies/iframe/iframe-dashboard-strategy";
import type { LovelaceStrategyEditor } from "../../strategies/types";

const SCHEMA = [
  {
    name: "url",
    selector: {
      text: {
        type: "url",
      },
    },
  },
] as const satisfies readonly HaFormSchema[];

@customElement("hui-iframe-dashboard-strategy-editor")
export class HuiIframeDashboarStrategyEditor
  extends LitElement
  implements LovelaceStrategyEditor
{
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  private _config?: IframeDashboardStrategyConfig;

  public setConfig(config: IframeDashboardStrategyConfig): void {
    this._config = config;
  }

  protected render() {
    if (!this._config) {
      return nothing;
    }

    return html`
      <ha-form
        .data=${this._config}
        .schema=${SCHEMA}
        .computeLabel=${this._computeLabelCallback(this._localize)}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private _valueChanged(ev: CustomEvent): void {
    const data = ev.detail.value;
    fireEvent(this, "config-changed", { config: data });
  }

  private _computeLabelCallback = memoizeOne(
    (localize: LocalizeFunc) => (schema: SchemaUnion<typeof SCHEMA>) =>
      schema.name === "url"
        ? localize(`ui.panel.lovelace.editor.strategy.iframe.${schema.name}`)
        : ""
  );
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-iframe-dashboard-strategy-editor": HuiIframeDashboarStrategyEditor;
  }
}
