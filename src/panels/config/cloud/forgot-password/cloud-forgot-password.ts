import type { TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../layouts/hass-subpage";
import { haStyle } from "../../../../resources/styles";
import "./cloud-forgot-password-card";

@customElement("cloud-forgot-password")
export class CloudForgotPassword extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @property({ type: Boolean }) public narrow = false;

  @property() public email?: string;

  @state() public _requestInProgress = false;

  protected render(): TemplateResult {
    return html`
      <hass-subpage
        .narrow=${this.narrow}
        back-path="/config/cloud/login"
        .header=${this._localize("ui.panel.config.cloud.forgot_password.title")}
      >
        <div class="content">
          <cloud-forgot-password-card
            .email=${this.email}
          ></cloud-forgot-password-card>
        </div>
      </hass-subpage>
    `;
  }

  static get styles() {
    return [
      haStyle,
      css`
        .content {
          padding-bottom: 24px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "cloud-forgot-password": CloudForgotPassword;
  }
}
