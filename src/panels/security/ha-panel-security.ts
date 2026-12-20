import { customElement } from "lit/decorators";
import type { SecurityFrontendSystemData } from "../../data/frontend";
import type { ActionConfig } from "../../data/lovelace/config/action";
import { HaHomeSummaryPanelBase } from "../home/ha-home-summary-panel-base";
import { showEditSecurityDialog } from "./dialogs/show-dialog-edit-security";
import type { SecurityPanelActionConfig } from "./strategies/security-view-strategy";

@customElement("ha-panel-security")
class PanelSecurity extends HaHomeSummaryPanelBase<"security"> {
  protected readonly _systemDataKey = "security";

  protected _strategyOptions(config?: SecurityFrontendSystemData) {
    return {
      alert_entities: config?.alert_entities,
      favorite_entities: config?.favorite_entities,
    };
  }

  protected _handleCustomAction(action: ActionConfig) {
    if (!("security_panel" in action) || !this._config) {
      return;
    }
    const { type } = (action as SecurityPanelActionConfig).security_panel;
    showEditSecurityDialog(this, {
      section: type === "edit_favorites" ? "favorites" : "alerts",
      config: this._config,
      saveConfig: async (changes) => {
        if (!this._config) {
          throw new Error("Security configuration is not loaded");
        }
        const saved = this._saveConfig({ ...this._config, ...changes });
        this._setLovelace();
        if (!(await saved)) {
          throw new Error("Failed to save security configuration");
        }
      },
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-panel-security": PanelSecurity;
  }
}
