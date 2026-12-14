import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../common/translations/localize";
import "../../components/ha-card";
import "../../layouts/hass-subpage";
import { haStyle } from "../../resources/styles";
import type { Route } from "../../types";
import "./ha-pick-date-format-row";
import "./ha-pick-first-weekday-row";
import "./ha-pick-language-row";
import "./ha-pick-number-format-row";
import "./ha-pick-time-format-row";
import "./ha-pick-time-zone-row";

@customElement("ha-profile-section-localization")
class HaProfileSectionLocalization extends LitElement {
  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  protected render(): TemplateResult {
    return html`
      <hass-subpage
        .narrow=${this.narrow}
        back-path="/profile"
        .header=${this._localize("ui.panel.profile.localization_header")}
      >
        <div class="container">
          <ha-card
            .header=${this._localize("ui.panel.profile.localization_header")}
          >
            <div class="card-content">
              ${this._localize("ui.panel.profile.localization_detail")}
            </div>
            <ha-pick-language-row .narrow=${this.narrow}></ha-pick-language-row>
            <ha-pick-time-zone-row
              .narrow=${this.narrow}
            ></ha-pick-time-zone-row>
            <ha-pick-number-format-row
              .narrow=${this.narrow}
            ></ha-pick-number-format-row>
            <ha-pick-time-format-row
              .narrow=${this.narrow}
            ></ha-pick-time-format-row>
            <ha-pick-date-format-row
              .narrow=${this.narrow}
            ></ha-pick-date-format-row>
            <ha-pick-first-weekday-row
              .narrow=${this.narrow}
            ></ha-pick-first-weekday-row>
          </ha-card>
        </div>
      </hass-subpage>
    `;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        :host {
          user-select: initial;
        }

        .container {
          padding: var(--ha-space-2) var(--ha-content-gutter)
            calc(var(--ha-space-4) + var(--safe-area-inset-bottom));
        }

        ha-card {
          margin: 0 auto var(--ha-space-4);
          max-width: var(--ha-content-width-narrow);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-profile-section-localization": HaProfileSectionLocalization;
  }
}
