import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import { fireEvent } from "../../common/dom/fire_event";
import "../../components/ha-language-picker";
import "../../components/ha-settings-row";
import { internationalizationContext } from "../../data/context";
import type { HomeAssistantInternationalization } from "../../types";

@customElement("ha-pick-language-row")
export class HaPickLanguageRow extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @property({ type: Boolean }) public narrow = false;

  protected render() {
    return html`
      <ha-settings-row .narrow=${this.narrow}>
        <span slot="heading"
          >${this._i18n.localize("ui.panel.profile.language.header")}</span
        >
        <span slot="description">
          <a
            href="https://contributors.home-assistant.io/translate/"
            target="_blank"
            rel="noreferrer"
            >${this._i18n.localize("ui.panel.profile.language.link_promo")}</a
          >
        </span>
        <ha-language-picker
          native-name
          .label=${this._i18n.localize(
            "ui.panel.profile.language.dropdown_label"
          )}
          .value=${this._i18n.locale.language}
          @value-changed=${this._languageSelectionChanged}
          naturalMenuWidth
        >
        </ha-language-picker>
      </ha-settings-row>
    `;
  }

  private _languageSelectionChanged(ev) {
    // Only fire event if language was changed. This prevents select updates when
    // responding to hass changes.
    if (ev.detail.value !== this._i18n.language) {
      fireEvent(this, "hass-language-select", ev.detail.value);
    }
  }

  static styles = css`
    a {
      color: var(--primary-color);
    }
    ha-language-picker {
      width: 100%;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-pick-language-row": HaPickLanguageRow;
  }
}
