import type { TemplateResult } from "lit";
import { html } from "lit";
import { customElement } from "lit/decorators";
import type { LovelaceBadgeConfig } from "../../../../data/lovelace/config/badge";
import { getConfigEntityId } from "../../common/get-config-entity-id";
import { getBadgeElementClass } from "../../create-element/create-badge-element";
import type { LovelaceBadgeConstructor } from "../../types";
import { HuiTabbedElementEditor } from "../hui-tabbed-element-editor";
import "./hui-badge-visibility-editor";

@customElement("hui-badge-element-editor")
export class HuiBadgeElementEditor extends HuiTabbedElementEditor<LovelaceBadgeConfig> {
  protected readonly elementType = "badge";

  protected readonly hasVisibilityTab = true;

  protected getElementClass(type: string): Promise<LovelaceBadgeConstructor> {
    return getBadgeElementClass(type);
  }

  protected renderVisibility(): TemplateResult {
    return html`
      <hui-badge-visibility-editor
        .config=${this.value}
        .entityId=${this.value ? getConfigEntityId(this.value) : undefined}
        @value-changed=${this.handleValueChanged}
      ></hui-badge-visibility-editor>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-badge-element-editor": HuiBadgeElementEditor;
  }
}
