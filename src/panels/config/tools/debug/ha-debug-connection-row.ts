import type { TemplateResult } from "lit";
import { html, LitElement } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../common/decorators/transform";
import type { HASSDomTargetEvent } from "../../../../common/dom/fire_event";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/item/ha-list-item-switch";
import type { HaListItemSwitch } from "../../../../components/item/ha-list-item-switch";
import { connectionContext } from "../../../../data/context";
import type { HomeAssistantConnection } from "../../../../types";

@customElement("ha-debug-connection-row")
class HaDebugConnectionRow extends LitElement {
  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, boolean>({
    transformer: (connection) => connection?.debugConnection ?? false,
  })
  private _debugConnection = false;

  protected render(): TemplateResult {
    return html`
      <ha-list-item-switch
        wrap-headline
        wrap-supporting-text
        .checked=${this._debugConnection}
        @change=${this._checkedChanged}
      >
        <span slot="headline"
          >${this._localize(
            "ui.panel.config.tools.tabs.debug.debug_connection.title"
          )}</span
        >
        <span slot="supporting-text"
          >${this._localize(
            "ui.panel.config.tools.tabs.debug.debug_connection.description"
          )}</span
        >
      </ha-list-item-switch>
    `;
  }

  private _checkedChanged(ev: HASSDomTargetEvent<HaListItemSwitch>) {
    const debugConnection = ev.target.checked;
    if (debugConnection === this._debugConnection) {
      return;
    }
    fireEvent(this, "hass-debug-connection", { debugConnection });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-debug-connection-row": HaDebugConnectionRow;
  }
}
