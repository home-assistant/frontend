import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-form/ha-form";
import type {
  CounterActionsCardFeatureConfig,
  LovelaceCardFeatureContext,
} from "../../card-features/types";
import { COUNTER_ACTIONS } from "../../card-features/types";
import type { LovelaceCardFeatureEditor } from "../../types";
import { editorTranslations } from "../editor-translations";
import {
  customizableListData,
  customizableListSchema,
  processCustomizableListValue,
} from "./customizable-list-feature";

const SCHEMA = customizableListSchema({
  field: "actions",
  translationKey: "actions",
  options: COUNTER_ACTIONS,
});

@customElement("hui-counter-actions-card-feature-editor")
export class HuiCounterActionsCardFeatureEditor
  extends LitElement
  implements LovelaceCardFeatureEditor
{
  @property({ attribute: false }) public context?: LovelaceCardFeatureContext;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state() private _config?: CounterActionsCardFeatureConfig;

  public setConfig(config: CounterActionsCardFeatureConfig): void {
    this._config = config;
  }

  private _translations = memoizeOne((localize: LocalizeFunc) =>
    editorTranslations(
      localize,
      "ui.panel.lovelace.editor.features.types.counter-actions"
    )
  );

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const data = customizableListData(this._config, "actions");

    const translations = this._translations(this._localize);

    return html`
      <ha-form
        .data=${data}
        .schema=${SCHEMA}
        .computeLabel=${translations.computeLabel}
        .computeHelper=${translations.computeHelper}
        .localizeValue=${translations.localizeValue}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private _valueChanged(ev: CustomEvent): void {
    const config =
      processCustomizableListValue<CounterActionsCardFeatureConfig>(
        ev.detail.value,
        "actions",
        COUNTER_ACTIONS
      );
    fireEvent(this, "config-changed", { config });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-counter-actions-card-feature-editor": HuiCounterActionsCardFeatureEditor;
  }
}
