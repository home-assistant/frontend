import type { TemplateResult } from "lit";
import { html, LitElement } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import { transform } from "../../common/decorators/transform";
import { fireEvent } from "../../common/dom/fire_event";
import type { HASSDomTargetEvent } from "../../common/dom/fire_event";
import type { LocalizeFunc } from "../../common/translations/localize";
import "../../components/item/ha-list-item-switch";
import type { HaListItemSwitch } from "../../components/item/ha-list-item-switch";
import { uiContext } from "../../data/context";
import type { HomeAssistantUI } from "../../types";

@customElement("ha-enable-shortcuts-row")
class HaEnableShortcutsRow extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, boolean>({
    transformer: ({ enableShortcuts }) => enableShortcuts,
  })
  private _enableShortcuts!: boolean;

  protected render(): TemplateResult {
    return html`
      <ha-list-item-switch
        .checked=${this._enableShortcuts}
        @change=${this._checkedChanged}
      >
        <span slot="headline"
          >${this._localize("ui.panel.profile.enable_shortcuts.header")}</span
        >
        <span slot="supporting-text"
          >${this._localize(
            "ui.panel.profile.enable_shortcuts.description"
          )}</span
        >
      </ha-list-item-switch>
    `;
  }

  private async _checkedChanged(ev: HASSDomTargetEvent<HaListItemSwitch>) {
    const enabled = ev.target.checked;
    if (enabled === this._enableShortcuts) {
      return;
    }

    fireEvent(this, "hass-enable-shortcuts", enabled);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-enable-shortcuts-row": HaEnableShortcutsRow;
  }
}
