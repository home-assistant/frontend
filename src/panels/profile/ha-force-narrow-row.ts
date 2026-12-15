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

@customElement("ha-force-narrow-row")
class HaForcedNarrowRow extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, HomeAssistantUI["dockedSidebar"]>({
    transformer: ({ dockedSidebar }) => dockedSidebar,
  })
  private _dockedSidebar!: HomeAssistantUI["dockedSidebar"];

  protected render(): TemplateResult {
    return html`
      <ha-list-item-switch
        .checked=${this._dockedSidebar === "always_hidden"}
        @change=${this._checkedChanged}
      >
        <span slot="headline"
          >${this._localize("ui.panel.profile.force_narrow.header")}</span
        >
        <span slot="supporting-text"
          >${this._localize("ui.panel.profile.force_narrow.description")}</span
        >
      </ha-list-item-switch>
    `;
  }

  private async _checkedChanged(ev: HASSDomTargetEvent<HaListItemSwitch>) {
    const newValue = ev.target.checked;
    if (newValue === (this._dockedSidebar === "always_hidden")) {
      return;
    }
    fireEvent(this, "hass-dock-sidebar", {
      dock: newValue ? "always_hidden" : "auto",
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-force-narrow-row": HaForcedNarrowRow;
  }
}
