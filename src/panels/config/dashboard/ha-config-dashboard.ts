import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property } from "lit/decorators";
import "../../../components/ha-top-app-bar-fixed";
import { ChildPanelReady } from "../../../layouts/panel-ready";
import type { HomeAssistant } from "../../../types";
import "../ha-config-settings-menu";

/**
 * Settings on narrow screens: the Settings menu as a list to drill into. Wide
 * screens show the menu beside the pages and open on Integrations instead.
 */
@customElement("ha-config-dashboard")
class HaConfigDashboard extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ type: Boolean, reflect: true }) public narrow = false;

  public constructor() {
    super();
    new ChildPanelReady(this);
  }

  protected render(): TemplateResult {
    return html`
      <ha-top-app-bar-fixed .narrow=${this.narrow}>
        <div slot="title">${this.hass.localize("panel.config")}</div>
        <ha-config-settings-menu list></ha-config-settings-menu>
      </ha-top-app-bar-fixed>
    `;
  }

  static styles: CSSResultGroup = css`
    ha-config-settings-menu {
      padding-bottom: calc(
        var(--ha-space-4) + var(--safe-area-inset-bottom, 0px)
      );
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-dashboard": HaConfigDashboard;
  }
}
