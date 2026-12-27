import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, nothing } from "lit";
import { state } from "lit/decorators";
import { handleStructError } from "../../../common/structs/handle-errors";
import "../../../components/ha-tab-group";
import "../../../components/ha-tab-group-tab";
import type { LovelaceBadgeConfig } from "../../../data/lovelace/config/badge";
import type { LovelaceCardConfig } from "../../../data/lovelace/config/card";
import type {
  LovelaceBadgeConstructor,
  LovelaceCardConstructor,
  LovelaceConfigEditorElementType,
  LovelaceConfigForm,
  LovelaceGenericElementEditor,
} from "../types";
import {
  EXTRAS_TAB,
  HuiConfigEditor,
  getConfigEditorContent,
  getConfigEditorData,
  normalizeConfigEditorConfig,
  schemaDependenciesChanged,
} from "./hui-config-editor";
import { editorSectionStyle } from "./editor-section-style";
import { GUISupportError } from "./gui-support-error";
import { HuiTypedElementEditor } from "./hui-typed-element-editor";

type TabbedElementConfig = LovelaceCardConfig | LovelaceBadgeConfig;

type TabbedElementConstructor =
  LovelaceCardConstructor | LovelaceBadgeConstructor;

export abstract class HuiTabbedElementEditor<
  T extends TabbedElementConfig,
> extends HuiTypedElementEditor<T> {
  @state() private _currTab = "config";

  protected abstract readonly elementType: LovelaceConfigEditorElementType;

  protected abstract getElementClass(
    type: string
  ): Promise<TabbedElementConstructor>;

  protected abstract renderVisibility(): TemplateResult;

  protected abstract readonly hasVisibilityTab: boolean;

  protected get additionalTabs(): string[] {
    return [];
  }

  protected async getConfigElement(): Promise<
    LovelaceGenericElementEditor | undefined
  > {
    const elClass = await this.getElementClass(this.configElementType!);

    if (elClass && elClass.getConfigEditor) {
      const configEditor = document.createElement("hui-config-editor");
      configEditor.elementType = this.elementType;
      return configEditor;
    }

    if (elClass && elClass.getConfigElement) {
      return elClass.getConfigElement();
    }

    return undefined;
  }

  protected async getConfigForm(): Promise<LovelaceConfigForm | undefined> {
    const elClass = await this.getElementClass(this.configElementType!);

    if (elClass && elClass.getConfigForm) {
      return elClass.getConfigForm();
    }

    return undefined;
  }

  protected async loadConfigElement(): Promise<void> {
    await super.loadConfigElement();

    const configEditor = this._configEditor;
    if (!configEditor) {
      return;
    }

    if (!configEditor.editor) {
      const elClass = await this.getElementClass(this.configElementType!);
      configEditor.editor = await elClass.getConfigEditor!();
    }

    const editor = configEditor.editor;
    const value = this.value;
    if (!value) {
      return;
    }

    try {
      editor.assertConfig?.(value);
    } catch (err: any) {
      const msgs = handleStructError(this._localize, err);
      throw new GUISupportError(
        "Config is not supported",
        msgs.warnings,
        msgs.errors
      );
    }

    const config = normalizeConfigEditorConfig(editor, value, this.hass);
    const data = getConfigEditorData(editor, config);
    const content = configEditor.content;
    if (
      content &&
      !schemaDependenciesChanged(editor.schemaDependencies, content.data, data)
    ) {
      configEditor.content = { ...content, data };
      return;
    }

    const schema = await editor.getSchema(data, this.hass);
    if (value !== this.value) {
      return;
    }
    const actions = editor.getActions?.(data, this.hass);

    configEditor.content = getConfigEditorContent(data, schema, actions);
    this.requestUpdate();
  }

  protected handleValueChanged(ev: CustomEvent): void {
    ev.stopPropagation();
    this.value = ev.detail.value;
  }

  private get _configEditor(): HuiConfigEditor | undefined {
    if (this._configElement instanceof HuiConfigEditor) {
      return this._configElement;
    }
    return undefined;
  }

  private get _tabs(): string[] {
    const content = this._configEditor?.content;

    if (!content) {
      const tabs = ["config"];
      if (this.hasVisibilityTab) tabs.push("visibility");
      tabs.push(...this.additionalTabs);
      return tabs;
    }

    const tabs = content.tabs.map((tab) => tab.name);
    tabs.push(...this.additionalTabs);
    if (content.actions) {
      tabs.push(EXTRAS_TAB);
    } else if (this.hasVisibilityTab) {
      tabs.push("visibility");
    }
    return tabs;
  }

  private get _activeTab(): string {
    const tabs = this._tabs;
    if (tabs.includes(this._currTab)) {
      return this._currTab;
    }
    return tabs[0];
  }

  protected willUpdate(changedProperties: PropertyValues): void {
    super.willUpdate(changedProperties);
    const configEditor = this._configEditor;
    if (configEditor) {
      configEditor.tab = this._activeTab;
    }
  }

  private _renderExtras() {
    return html`
      <div class="sections">
        <div>
          <h3 class="section-title">
            ${this._localize("ui.panel.lovelace.editor.card.generic.interactions")}
          </h3>
          ${super.renderConfigElement()}
        </div>
        ${
          this.hasVisibilityTab
            ? html`
                <div>
                  <h3 class="section-title">
                    ${this._localize(
                      `ui.panel.lovelace.editor.edit_${this.elementType}.tab_visibility`
                    )}
                  </h3>
                  ${this.renderVisibility()}
                </div>
              `
            : nothing
        }
      </div>
    `;
  }

  protected renderTab(tab: string): TemplateResult {
    if (tab === "visibility") {
      return this.renderVisibility();
    }
    if (tab === EXTRAS_TAB) {
      return this._renderExtras();
    }
    return super.renderConfigElement();
  }

  protected renderConfigElement(): TemplateResult {
    const tabs = this._tabs;

    if (tabs.length === 1) return super.renderConfigElement();

    const activeTab = this._activeTab;

    return html`
      <ha-tab-group @wa-tab-show=${this._handleTabChanged}>
        ${tabs.map(
          (tab) => html`
            <ha-tab-group-tab
              slot="nav"
              .active=${activeTab === tab}
              panel=${tab}
            >
              ${this._localize(
                `ui.panel.lovelace.editor.edit_${this.elementType}.tab_${tab}`
              )}
            </ha-tab-group-tab>
          `
        )}
      </ha-tab-group>
      ${this.renderTab(activeTab)}
    `;
  }

  private _handleTabChanged(ev: CustomEvent): void {
    const newTab = ev.detail.name;
    if (newTab === this._currTab) {
      return;
    }
    this._currTab = newTab;
  }

  static styles: CSSResultGroup = [
    HuiTypedElementEditor.styles,
    editorSectionStyle,
    css`
      ha-tab-group {
        margin-bottom: 16px;
      }

      ha-tab-group-tab {
        flex: 1;
      }

      ha-tab-group-tab::part(base) {
        width: 100%;
        justify-content: center;
      }
    `,
  ];
}
