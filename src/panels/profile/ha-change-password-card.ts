import type { ContextType } from "@lit/context";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../common/translations/localize";
import "../../components/ha-alert";
import "../../components/ha-button";
import "../../components/ha-card";
import "../../components/ha-spinner";
import "../../components/input/ha-input";
import { changePassword, deleteAllRefreshTokens } from "../../data/auth";
import { apiContext } from "../../data/context";
import type { RefreshToken } from "../../data/refresh_token";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../dialogs/generic/show-dialog-box";
import { haStyle } from "../../resources/styles";

@customElement("ha-change-password-card")
class HaChangePasswordCard extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _loading = false;

  @state() private _statusMsg?: string;

  @state() private _errorMsg?: string;

  @state() private _currentPassword = "";

  @state() private _password = "";

  @state() private _passwordConfirm = "";

  @property({ attribute: false }) public refreshTokens?: RefreshToken[];

  protected render(): TemplateResult {
    return html`
      <ha-card
        .header=${this._localize("ui.panel.profile.change_password.header")}
      >
        <div class="card-content">
          ${
            this._errorMsg
              ? html`<ha-alert alert-type="error">${this._errorMsg}</ha-alert>`
              : ""
          }
          ${
            this._statusMsg
              ? html`<ha-alert alert-type="success"
                  >${this._statusMsg}</ha-alert
                >`
              : ""
          }

          <ha-input
            id="currentPassword"
            type="password"
            password-toggle
            name="currentPassword"
            .label=${this._localize(
              "ui.panel.profile.change_password.current_password"
            )}
            autocomplete="current-password"
            .value=${this._currentPassword}
            @input=${this._currentPasswordChanged}
            @change=${this._currentPasswordChanged}
            required
          ></ha-input>

          ${
            this._currentPassword
              ? html`<ha-input
                    type="password"
                    password-toggle
                    .label=${this._localize(
                      "ui.panel.profile.change_password.new_password"
                    )}
                    name="password"
                    autocomplete="new-password"
                    .value=${this._password}
                    @input=${this._newPasswordChanged}
                    @change=${this._newPasswordChanged}
                    required
                    auto-validate
                  ></ha-input>
                  <ha-input
                    type="password"
                    password-toggle
                    .label=${this._localize(
                      "ui.panel.profile.change_password.confirm_new_password"
                    )}
                    name="passwordConfirm"
                    autocomplete="new-password"
                    .value=${this._passwordConfirm}
                    @input=${this._newPasswordConfirmChanged}
                    @change=${this._newPasswordConfirmChanged}
                    required
                    auto-validate
                  ></ha-input>`
              : ""
          }
        </div>

        <div class="card-actions">
          <ha-button
            .loading=${this._loading}
            @click=${this._changePassword}
            .disabled=${!this._passwordConfirm}
            >${this._localize(
              "ui.panel.profile.change_password.submit"
            )}</ha-button
          >
        </div>
      </ha-card>
    `;
  }

  private _currentPasswordChanged(ev) {
    this._currentPassword = ev.target.value;
  }

  private _newPasswordChanged(ev) {
    this._password = ev.target.value;
  }

  private _newPasswordConfirmChanged(ev) {
    this._passwordConfirm = ev.target.value;
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    this.addEventListener("keypress", (ev) => {
      this._statusMsg = undefined;
      if (ev.key === "Enter") {
        this._changePassword();
      }
    });
  }

  private async _changePassword() {
    this._statusMsg = undefined;
    if (!this._currentPassword || !this._password || !this._passwordConfirm) {
      return;
    }

    if (this._password !== this._passwordConfirm) {
      this._errorMsg = this._localize(
        "ui.panel.profile.change_password.error_new_mismatch"
      );
      return;
    }

    if (this._currentPassword === this._password) {
      this._errorMsg = this._localize(
        "ui.panel.profile.change_password.error_new_is_old"
      );
      return;
    }

    this._loading = true;
    this._errorMsg = undefined;

    try {
      await changePassword(
        this._api.callWS,
        this._currentPassword,
        this._password
      );
    } catch (err: any) {
      this._errorMsg = err.message;
      return;
    } finally {
      this._loading = false;
    }

    this._statusMsg = this._localize(
      "ui.panel.profile.change_password.success"
    );

    if (
      this.refreshTokens &&
      (await showConfirmationDialog(this, {
        title: this._localize(
          "ui.panel.profile.change_password.logout_all_sessions"
        ),
        text: this._localize(
          "ui.panel.profile.change_password.logout_all_sessions_text"
        ),
        dismissText: this._localize("ui.common.no"),
        confirmText: this._localize("ui.common.yes"),
        destructive: true,
      }))
    ) {
      try {
        await deleteAllRefreshTokens(this._api.callWS);
      } catch (err: any) {
        await showAlertDialog(this, {
          title: this._localize(
            "ui.panel.profile.change_password.delete_failed"
          ),
          text: err.message,
        });
      }
    }

    this._currentPassword = "";
    this._password = "";
    this._passwordConfirm = "";
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        #currentPassword {
          margin-top: 0;
        }
        .card-actions {
          display: flex;
          justify-content: flex-end;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-change-password-card": HaChangePasswordCard;
  }
}
