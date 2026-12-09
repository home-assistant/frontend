import { LitElement, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import type { Struct } from "superstruct";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import { orderProperties } from "../../../../common/util/order-properties";
import "../../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../../components/ha-form/types";
import type { LovelaceCardConfig } from "../../../../data/lovelace/config/card";
import type { HomeAssistant, ValueChangedEvent } from "../../../../types";
import type {
  LovelaceCardEditor,
  LovelaceConfigEditor,
  LovelaceConfigEditorActions,
  LovelaceConfigEditorSchema,
  LovelaceConfigEditorTab,
} from "../../types";
import { editorTranslations } from "../editor-translations";
import { actionsSchema } from "./config-editor-actions";

export const EXTRAS_TAB = "extras";

export interface CardConfigEditorContent {
  data: LovelaceCardConfig;
  tabs: readonly LovelaceConfigEditorTab[];
  actions?: LovelaceConfigEditorActions;
}

const getSchemaTabs = (
  schema: LovelaceConfigEditorSchema
): readonly LovelaceConfigEditorTab[] => {
  if ("tabs" in schema) {
    return schema.tabs;
  }
  return [{ name: "config", schema: schema.schema }];
};

export const getConfigEditorData = (
  editor: LovelaceConfigEditor,
  config: LovelaceCardConfig
): LovelaceCardConfig => {
  if (!editor.configToData) {
    return config;
  }
  return editor.configToData(config);
};

export const getConfigEditorContent = (
  data: LovelaceCardConfig,
  schema: LovelaceConfigEditorSchema,
  actions: LovelaceConfigEditorActions | undefined
): CardConfigEditorContent => {
  const hasActions = !!actions && Object.keys(actions).length > 0;

  return {
    data,
    tabs: getSchemaTabs(schema),
    actions: hasActions ? actions : undefined,
  };
};

export const schemaDependenciesChanged = (
  dependencies: readonly string[] | undefined,
  previousData: LovelaceCardConfig,
  data: LovelaceCardConfig
): boolean => {
  if (!dependencies) {
    return false;
  }
  return dependencies.some((key) => previousData[key] !== data[key]);
};

const getKeyOrder = (struct?: Struct<any, any>): string[] | undefined => {
  if (struct?.type !== "object") {
    return undefined;
  }
  return Object.keys(struct.schema as Record<string, unknown>);
};

@customElement("hui-card-config-editor")
export class HuiCardConfigEditor
  extends LitElement
  implements LovelaceCardEditor
{
  @property({ attribute: false }) public hass?: HomeAssistant;

  @property({ attribute: false }) public editor?: LovelaceConfigEditor;

  @property({ attribute: false }) public content?: CardConfigEditorContent;

  @property() public tab?: string;

  @state() private _config?: LovelaceCardConfig;

  @state() @consumeLocalize() private _localize?: LocalizeFunc;

  public setConfig(config: LovelaceCardConfig): void {
    this._config = config;
  }

  private _translations = memoizeOne((localize: LocalizeFunc, type: string) =>
    editorTranslations(localize, `ui.panel.lovelace.editor.card.${type}`)
  );

  private _actionsSchema = memoizeOne(actionsSchema);

  private _keyOrder = memoizeOne(getKeyOrder);

  protected render() {
    if (!this.content || !this._config) {
      return nothing;
    }

    if (this.tab === EXTRAS_TAB && this.content.actions) {
      return this._renderForm(this._actionsSchema(this.content.actions));
    }

    const tab = this.content.tabs.find((item) => item.name === this.tab);

    if (!tab) {
      return nothing;
    }

    return this._renderForm(tab.schema);
  }

  private _renderForm(schema: readonly HaFormSchema[]) {
    if (!this.hass || !this._config || !this._localize) {
      return nothing;
    }

    const translations = this._translations(this._localize, this._config.type);
    const editor = this.editor;
    const data = editor
      ? getConfigEditorData(editor, this._config)
      : this._config;

    return html`
      <ha-form
        .hass=${this.hass}
        .data=${data}
        .schema=${schema}
        .computeLabel=${translations.computeLabel}
        .computeHelper=${translations.computeHelper}
        .localizeValue=${translations.localizeValue}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private _valueChanged(ev: ValueChangedEvent<LovelaceCardConfig>): void {
    ev.stopPropagation();
    const editor = this.editor;
    const config = editor?.dataToConfig
      ? editor.dataToConfig(ev.detail.value)
      : ev.detail.value;
    const keyOrder = this._keyOrder(editor?.configStruct);

    if (!keyOrder) {
      fireEvent(this, "config-changed", { config });
      return;
    }

    fireEvent(this, "config-changed", {
      config: orderProperties(config, keyOrder),
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-card-config-editor": HuiCardConfigEditor;
  }
}
