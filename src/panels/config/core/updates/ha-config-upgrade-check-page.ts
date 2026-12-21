import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../layouts/hass-subpage";
import "./ha-config-upgrade-check";

@customElement("ha-config-upgrade-check-page")
class HaConfigUpgradeCheckPage extends LitElement {
  @property({ type: Boolean }) public narrow = false;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  protected render() {
    return html`
      <hass-subpage
        back-path="/config/updates"
        .narrow=${this.narrow}
        .header=${this._localize("ui.panel.config.updates.upgrade_check.core")}
      >
        <div class="content">
          <ha-config-upgrade-check></ha-config-upgrade-check>
        </div>
      </hass-subpage>
    `;
  }

  static styles = css`
    .content {
      padding: 28px var(--ha-content-gutter) 0;
      max-width: var(--ha-content-width-narrow);
      margin: 0 auto;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-upgrade-check-page": HaConfigUpgradeCheckPage;
  }
}
