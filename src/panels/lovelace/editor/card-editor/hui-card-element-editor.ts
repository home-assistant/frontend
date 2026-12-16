import type { TemplateResult } from "lit";
import { css, html } from "lit";
import { customElement, property } from "lit/decorators";
import type { LovelaceCardConfig } from "../../../../data/lovelace/config/card";
import type { LovelaceSectionConfig } from "../../../../data/lovelace/config/section";
import { getConfigEntityId } from "../../common/get-config-entity-id";
import { getCardElementClass } from "../../create-element/create-card-element";
import type { LovelaceCardConstructor } from "../../types";
import { HuiTabbedElementEditor } from "../hui-tabbed-element-editor";
import "./hui-card-layout-editor";
import "./hui-card-visibility-editor";

@customElement("hui-card-element-editor")
export class HuiCardElementEditor extends HuiTabbedElementEditor<LovelaceCardConfig> {
  @property({ type: Boolean, attribute: "show-visibility-tab" })
  public showVisibilityTab = false;

  @property({ attribute: false }) public sectionConfig?: LovelaceSectionConfig;

  protected readonly elementType = "card";

  protected getElementClass(type: string): Promise<LovelaceCardConstructor> {
    return getCardElementClass(type);
  }

  protected get hasVisibilityTab(): boolean {
    return this.showVisibilityTab;
  }

  protected get additionalTabs(): string[] {
    if (this._showLayoutTab) {
      return ["layout"];
    }
    return [];
  }

  get _showLayoutTab(): boolean {
    return (
      !!this.sectionConfig &&
      (this.sectionConfig.type === undefined ||
        this.sectionConfig.type === "grid")
    );
  }

  protected renderVisibility(): TemplateResult {
    return html`
      <hui-card-visibility-editor
        .config=${this.value}
        .entityId=${this.value ? getConfigEntityId(this.value) : undefined}
        @value-changed=${this.handleValueChanged}
      ></hui-card-visibility-editor>
    `;
  }

  private _renderLayout() {
    return html`
      <hui-card-layout-editor
        .hass=${this.hass}
        .config=${this.value}
        .sectionConfig=${this.sectionConfig!}
        @value-changed=${this.handleValueChanged}
      >
      </hui-card-layout-editor>
    `;
  }

  protected renderTab(tab: string): TemplateResult {
    if (tab === "layout") {
      return this._renderLayout();
    }
    return super.renderTab(tab);
  }

  static override styles = [
    HuiTabbedElementEditor.styles,
    css`
      .gui-editor,
      .yaml-editor {
        padding: 0;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-card-element-editor": HuiCardElementEditor;
  }
}
