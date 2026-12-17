import { LitElement, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../common/translations/localize";
import { deepEqual } from "../../../common/util/deep-equal";
import { orderProperties } from "../../../common/util/order-properties";
import "../../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../../components/ha-form/types";
import type { LovelaceCardConfig } from "../../../data/lovelace/config/card";
import type { HomeAssistant, ValueChangedEvent } from "../../../types";
import type {
  LovelaceCardEditor,
  LovelaceConfigEditor,
  LovelaceConfigEditorActions,
  LovelaceConfigEditorElementType,
  LovelaceConfigEditorSchema,
  LovelaceConfigEditorTab,
} from "../types";
import { editorTranslations } from "./editor-translations";
import { actionsSchema } from "./config-editor-actions";

export const EXTRAS_TAB = "extras";

export interface ConfigEditorContent {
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

export const normalizeConfigEditorConfig = (
  editor: LovelaceConfigEditor,
  config: LovelaceCardConfig,
  hass: HomeAssistant
): LovelaceCardConfig => {
  if (!editor.normalizeConfig) {
    return config;
  }
  return editor.normalizeConfig(config, hass);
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
): ConfigEditorContent => {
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
  return dependencies.some((key) => !deepEqual(previousData[key], data[key]));
};

@customElement("hui-config-editor")
export class HuiConfigEditor extends LitElement implements LovelaceCardEditor {
  @property({ attribute: false }) public hass?: HomeAssistant;

  @property({ attribute: false }) public editor?: LovelaceConfigEditor;

  @property({ attribute: false }) public content?: ConfigEditorContent;

  @property() public tab?: string;

  @property({ attribute: false })
  public elementType: LovelaceConfigEditorElementType = "card";

  @state() private _config?: LovelaceCardConfig;

  @state() @consumeLocalize() private _localize?: LocalizeFunc;

  public setConfig(config: LovelaceCardConfig): void {
    this._config = config;
  }

  private _translations = memoizeOne(
    (
      localize: LocalizeFunc,
      elementType: LovelaceConfigEditorElementType,
      type: string
    ) =>
      editorTranslations(
        localize,
        `ui.panel.lovelace.editor.${elementType}.${type}`
      )
  );

  private _actionsSchema = memoizeOne(actionsSchema);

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
    if (!this.hass || !this.content || !this._localize) {
      return nothing;
    }

    const data = this.content.data;
    const translations = this._translations(
      this._localize,
      this.elementType,
      data.type
    );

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

  private _dataToConfig(data: LovelaceCardConfig): LovelaceCardConfig {
    const editor = this.editor;
    if (!editor) {
      return data;
    }
    const config = editor.dataToConfig ? editor.dataToConfig(data) : data;
    if (!this.hass) {
      return config;
    }
    return normalizeConfigEditorConfig(editor, config, this.hass);
  }

  private _valueChanged(ev: ValueChangedEvent<LovelaceCardConfig>): void {
    ev.stopPropagation();
    const config = this._dataToConfig(ev.detail.value);
    const keyOrder = this.editor?.configKeyOrder;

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
    "hui-config-editor": HuiConfigEditor;
  }
}
