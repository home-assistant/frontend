import type { TemplateResult } from "lit";
import { html, LitElement } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import { transform } from "../../common/decorators/transform";
import type {
  HASSDomEvent,
  HASSDomTargetEvent,
} from "../../common/dom/fire_event";
import { fireEvent } from "../../common/dom/fire_event";
import type { LocalizeFunc } from "../../common/translations/localize";
import "../../components/item/ha-list-item-switch";
import type { HaListItemSwitch } from "../../components/item/ha-list-item-switch";
import { uiContext } from "../../data/context";
import type { HomeAssistantUI } from "../../types";

declare global {
  // for fire event
  interface HASSDomEvents {
    "hass-suspend-when-hidden": {
      suspend: HomeAssistantUI["suspendWhenHidden"];
    };
  }
  // for add event listener
  interface HTMLElementEventMap {
    "hass-suspend-when-hidden": HASSDomEvent<
      HASSDomEvents["hass-suspend-when-hidden"]
    >;
  }
}

@customElement("ha-set-suspend-row")
class HaSetSuspendRow extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, boolean>({
    transformer: ({ suspendWhenHidden }) => suspendWhenHidden,
  })
  private _suspendWhenHidden!: boolean;

  protected render(): TemplateResult {
    return html`
      <ha-list-item-switch
        .checked=${this._suspendWhenHidden}
        @change=${this._checkedChanged}
      >
        <span slot="headline"
          >${this._localize("ui.panel.profile.suspend.header")}</span
        >
        <span slot="supporting-text"
          >${this._localize("ui.panel.profile.suspend.description")}</span
        >
      </ha-list-item-switch>
    `;
  }

  private async _checkedChanged(ev: HASSDomTargetEvent<HaListItemSwitch>) {
    const suspend = ev.target.checked;
    if (suspend === this._suspendWhenHidden) {
      return;
    }
    fireEvent(this, "hass-suspend-when-hidden", {
      suspend,
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-set-suspend-row": HaSetSuspendRow;
  }
}
