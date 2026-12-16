import { LitElement, css, html } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import { fireEvent } from "../../../common/dom/fire_event";
import { navigate } from "../../../common/navigate";
import type { LocalizeFunc } from "../../../common/translations/localize";
import { uiContext } from "../../../data/context";
import "../../../panels/config/cloud/login/cloud-login";
import type { HomeAssistantUI } from "../../../types";
import { AssistantSetupStyles } from "../styles";

@customElement("cloud-step-signin")
export class CloudStepSignin extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, boolean | undefined>({
    transformer: ({ themes }) => themes?.darkMode,
  })
  private _darkMode?: boolean;

  @property() public email?: string;

  render() {
    return html`<div class="content">
      <img
        class="nabu-casa-logo"
        src=${`/static/images/logo_nabu_casa${this._darkMode ? "_dark" : ""}.png`}
        alt="Nabu Casa logo"
      />
      <h1>${this._localize("ui.panel.config.cloud.login.sign_in")}</h1>
      <cloud-login
        card-less
        check-connection
        .email=${this.email}
        @cloud-forgot-password=${this._forgotPassword}
        @cloud-logged-in=${this._loggedIn}
      ></cloud-login>
    </div>`;
  }

  private _loggedIn() {
    fireEvent(this, "cloud-step", { step: "DONE" });
  }

  private _forgotPassword() {
    navigate("/config/cloud/forgot-password");
    fireEvent(this, "closed");
  }

  static styles = [
    AssistantSetupStyles,
    css`
      :host {
        display: block;
      }
      .content {
        width: 100%;
      }
      cloud-login {
        display: block;
        text-align: start;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "cloud-step-signin": CloudStepSignin;
  }
}
