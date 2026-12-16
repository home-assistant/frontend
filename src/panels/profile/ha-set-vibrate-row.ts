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
import { forwardHaptic } from "../../data/haptics";
import type { HomeAssistantUI } from "../../types";

@customElement("ha-set-vibrate-row")
class HaSetVibrateRow extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, boolean>({
    transformer: ({ vibrate }) => vibrate,
  })
  private _vibrate!: boolean;

  protected render(): TemplateResult {
    return html`
      <ha-list-item-switch
        .checked=${this._vibrate}
        @change=${this._checkedChanged}
      >
        <span slot="headline"
          >${this._localize("ui.panel.profile.vibrate.header")}</span
        >
        <span slot="supporting-text"
          >${this._localize("ui.panel.profile.vibrate.description")}</span
        >
      </ha-list-item-switch>
    `;
  }

  private async _checkedChanged(ev: HASSDomTargetEvent<HaListItemSwitch>) {
    const vibrate = ev.target.checked;
    if (vibrate === this._vibrate) {
      return;
    }
    fireEvent(this, "hass-vibrate", {
      vibrate,
    });
    forwardHaptic(this, "light");
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-set-vibrate-row": HaSetVibrateRow;
  }
}
