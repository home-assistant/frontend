import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-card";
import "../../../layouts/hass-subpage";
import { ChildPanelReady } from "../../../layouts/panel-ready";
import { haStyle } from "../../../resources/styles";
import { configSections } from "../config-sections";
import "../dashboard/ha-config-navigation";
import "../ha-config-section";

@customElement("ha-config-connectivity")
class HaConfigConnectivity extends LitElement {
  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  public constructor() {
    super();
    new ChildPanelReady(this);
  }

  protected render(): TemplateResult {
    const title = this._localize("ui.panel.config.dashboard.connectivity.main");

    return html`
      <hass-subpage back-path="/config" .header=${title} .narrow=${this.narrow}>
        <ha-config-section .isWide=${this.isWide} full-width>
          <ha-card outlined>
            <ha-config-navigation
              .narrow=${this.narrow}
              .pages=${configSections.connectivity}
              .label=${title}
            ></ha-config-navigation>
          </ha-card>
        </ha-config-section>
      </hass-subpage>
    `;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        ha-config-section {
          margin: auto;
          margin-top: -32px;
          max-width: var(--ha-content-width-narrow);
          padding-inline: var(--ha-content-gutter);
        }

        ha-card {
          overflow: hidden;
          margin-bottom: max(24px, var(--safe-area-inset-bottom));
        }

        @media all and (max-width: 600px) {
          ha-card {
            border-width: 1px 0;
            border-radius: var(--ha-border-radius-square);
            box-shadow: unset;
          }
          ha-config-section {
            margin-top: -42px;
            padding-inline: 0;
          }
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-connectivity": HaConfigConnectivity;
  }
}
