import type { TemplateResult } from "lit";
import { html, LitElement } from "lit";
import { customElement, state } from "lit/decorators";
import type { HASSDomTargetEvent } from "../../../../common/dom/fire_event";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { storage } from "../../../../common/decorators/storage";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import { setViewTransitionDisabled } from "../../../../common/util/view-transition";
import "../../../../components/item/ha-list-item-switch";
import type { HaListItemSwitch } from "../../../../components/item/ha-list-item-switch";

@customElement("ha-debug-disable-view-transition-row")
class HaDebugDisableViewTransitionRow extends LitElement {
  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @storage({ key: "disableViewTransition", state: true, subscribe: false })
  private _disabled = false;

  protected render(): TemplateResult {
    return html`
      <ha-list-item-switch
        wrap-headline
        wrap-supporting-text
        .checked=${this._disabled}
        @change=${this._checkedChanged}
      >
        <span slot="headline"
          >${this._localize(
            "ui.panel.config.tools.tabs.debug.disable_view_transition.title"
          )}</span
        >
        <span slot="supporting-text"
          >${this._localize(
            "ui.panel.config.tools.tabs.debug.disable_view_transition.description"
          )}</span
        >
      </ha-list-item-switch>
    `;
  }

  private _checkedChanged(ev: HASSDomTargetEvent<HaListItemSwitch>) {
    this._disabled = ev.target.checked;
    setViewTransitionDisabled(this._disabled);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-debug-disable-view-transition-row": HaDebugDisableViewTransitionRow;
  }
}
