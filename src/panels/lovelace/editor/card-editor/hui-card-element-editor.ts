import type { PropertyValues, TemplateResult } from "lit";
import { css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { assert } from "superstruct";
import { handleStructError } from "../../../../common/structs/handle-errors";
import "../../../../components/ha-tab-group";
import "../../../../components/ha-tab-group-tab";
import type { LovelaceCardConfig } from "../../../../data/lovelace/config/card";
import type { LovelaceSectionConfig } from "../../../../data/lovelace/config/section";
import { getConfigEntityId } from "../../common/get-config-entity-id";
import { getCardElementClass } from "../../create-element/create-card-element";
import type { LovelaceCardEditor, LovelaceConfigForm } from "../../types";
import { editorSectionStyle } from "../editor-section-style";
import { GUISupportError } from "../gui-support-error";
import { HuiTypedElementEditor } from "../hui-typed-element-editor";
import {
  EXTRAS_TAB,
  HuiCardConfigEditor,
  getConfigEditorContent,
  getConfigEditorData,
  schemaDependenciesChanged,
} from "./hui-card-config-editor";
import "./hui-card-layout-editor";
import "./hui-card-visibility-editor";

@customElement("hui-card-element-editor")
export class HuiCardElementEditor extends HuiTypedElementEditor<LovelaceCardConfig> {
  @property({ type: Boolean, attribute: "show-visibility-tab" })
  public showVisibilityTab = false;

  @property({ attribute: false }) public sectionConfig?: LovelaceSectionConfig;

  @state() private _currTab = "config";

  protected async getConfigElement(): Promise<LovelaceCardEditor | undefined> {
    const elClass = await getCardElementClass(this.configElementType!);

    if (elClass && elClass.getConfigEditor) {
      return document.createElement("hui-card-config-editor");
    }

    // Check if a GUI editor exists
    if (elClass && elClass.getConfigElement) {
      return elClass.getConfigElement();
    }

    return undefined;
  }

  protected async getConfigForm(): Promise<LovelaceConfigForm | undefined> {
    const elClass = await getCardElementClass(this.configElementType!);

    // Check if a schema exists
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
      const elClass = await getCardElementClass(this.configElementType!);
      configEditor.editor = await elClass.getConfigEditor!();
    }

    const editor = configEditor.editor;
    const value = this.value;
    if (!value) {
      return;
    }

    try {
      if (editor.configStruct) {
        assert(value, editor.configStruct);
      }
      if (editor.editorStruct) {
        assert(value, editor.editorStruct);
      }
    } catch (err: any) {
      const msgs = handleStructError(this._localize, err);
      throw new GUISupportError(
        "Config is not supported",
        msgs.warnings,
        msgs.errors
      );
    }

    const data = getConfigEditorData(editor, value);
    const content = configEditor.content;
    if (
      content &&
      !schemaDependenciesChanged(editor.schemaDependencies, content.data, data)
    ) {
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

  private _configChanged(ev: CustomEvent): void {
    ev.stopPropagation();
    this.value = ev.detail.value;
  }

  get _showLayoutTab(): boolean {
    return (
      !!this.sectionConfig &&
      (this.sectionConfig.type === undefined ||
        this.sectionConfig.type === "grid")
    );
  }

  private get _configEditor(): HuiCardConfigEditor | undefined {
    if (this._configElement instanceof HuiCardConfigEditor) {
      return this._configElement;
    }
    return undefined;
  }

  private get _tabs(): string[] {
    const content = this._configEditor?.content;

    if (!content) {
      const tabs = ["config"];
      if (this.showVisibilityTab) tabs.push("visibility");
      if (this._showLayoutTab) tabs.push("layout");
      return tabs;
    }

    const tabs = content.tabs.map((tab) => tab.name);
    if (this._showLayoutTab) tabs.push("layout");
    if (content.actions) {
      tabs.push(EXTRAS_TAB);
    } else if (this.showVisibilityTab) {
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

  private _renderVisibility() {
    return html`
      <hui-card-visibility-editor
        .hass=${this.hass}
        .config=${this.value}
        .entityId=${this.value ? getConfigEntityId(this.value) : undefined}
        @value-changed=${this._configChanged}
      ></hui-card-visibility-editor>
    `;
  }

  private _renderLayout() {
    return html`
      <hui-card-layout-editor
        .hass=${this.hass}
        .config=${this.value}
        .sectionConfig=${this.sectionConfig!}
        @value-changed=${this._configChanged}
      >
      </hui-card-layout-editor>
    `;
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
          this.showVisibilityTab
            ? html`
                <div>
                  <h3 class="section-title">
                    ${this._localize(
                      "ui.panel.lovelace.editor.edit_card.tab_visibility"
                    )}
                  </h3>
                  ${this._renderVisibility()}
                </div>
              `
            : nothing
        }
      </div>
    `;
  }

  private _renderTab(tab: string) {
    if (tab === "visibility") {
      return this._renderVisibility();
    }
    if (tab === "layout") {
      return this._renderLayout();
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
              ${this._localize(`ui.panel.lovelace.editor.edit_card.tab_${tab}`)}
            </ha-tab-group-tab>
          `
        )}
      </ha-tab-group>
      ${this._renderTab(activeTab)}
    `;
  }

  private _handleTabChanged(ev: CustomEvent): void {
    const newTab = ev.detail.name;
    if (newTab === this._currTab) {
      return;
    }
    this._currTab = newTab;
  }

  static override styles = [
    HuiTypedElementEditor.styles,
    editorSectionStyle,
    css`
      .gui-editor,
      .yaml-editor {
        padding: 0;
      }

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

declare global {
  interface HTMLElementTagNameMap {
    "hui-card-element-editor": HuiCardElementEditor;
  }
}
