import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import { transform } from "../../common/decorators/transform";
import type { LocalizeFunc } from "../../common/translations/localize";
import { apiContext, configContext } from "../../data/context";
import "../../layouts/hass-subpage";
import type { RefreshToken } from "../../data/refresh_token";
import { haStyle } from "../../resources/styles";
import type {
  CurrentUser,
  HomeAssistantApi,
  HomeAssistantConfig,
  Route,
} from "../../types";
import "./ha-change-password-card";
import "./ha-long-lived-access-tokens-card";
import "./ha-mfa-modules-card";
import "./ha-refresh-tokens-card";

@customElement("ha-profile-section-security")
class HaProfileSectionSecurity extends LitElement {
  @property({ attribute: false }) public route!: Route;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, CurrentUser | undefined>({
    transformer: ({ user }) => user,
  })
  private _user?: CurrentUser;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state() private _refreshTokens?: RefreshToken[];

  public connectedCallback() {
    super.connectedCallback();
    this._refreshRefreshTokens();
  }

  public firstUpdated() {
    if (!this._refreshTokens) {
      this._refreshRefreshTokens();
    }
  }

  protected render(): TemplateResult {
    return html`
      <hass-subpage
        back-path="/profile"
        .header=${this._localize("ui.panel.profile.tabs.security")}
      >
        <div class="container">
          ${
            this._user!.credentials.some(
              (cred) => cred.auth_provider_type === "homeassistant"
            )
              ? html`
                  <ha-change-password-card
                    .refreshTokens=${this._refreshTokens}
                    @hass-refresh-tokens=${this._refreshRefreshTokens}
                  ></ha-change-password-card>
                `
              : ""
          }
          <ha-mfa-modules-card
            .mfaModules=${this._user!.mfa_modules}
          ></ha-mfa-modules-card>

          <ha-refresh-tokens-card
            .refreshTokens=${this._refreshTokens}
            @hass-refresh-tokens=${this._refreshRefreshTokens}
          ></ha-refresh-tokens-card>

          <ha-long-lived-access-tokens-card
            .refreshTokens=${this._refreshTokens}
            @hass-refresh-tokens=${this._refreshRefreshTokens}
          ></ha-long-lived-access-tokens-card>
        </div>
      </hass-subpage>
    `;
  }

  private async _refreshRefreshTokens() {
    if (!this._api) {
      return;
    }
    this._refreshTokens = await this._api.callWS({
      type: "auth/refresh_tokens",
    });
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

        .container > * {
          display: block;
          margin: 0 auto var(--ha-space-4);
          max-width: var(--ha-content-width-narrow);
        }
      `,
    ];
  }
}
declare global {
  interface HTMLElementTagNameMap {
    "ha-profile-section-security": HaProfileSectionSecurity;
  }
}
