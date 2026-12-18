import type { CSSResultGroup, PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import type { HASSDomTargetEvent } from "../../../common/dom/fire_event";
import { fireEvent } from "../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-alert";
import "../../../components/ha-button";
import "../../../components/ha-dialog";
import "../../../components/ha-dialog-footer";
import "../../../components/ha-icon-button";
import "../../../components/input/ha-input";
import type { HaInput } from "../../../components/input/ha-input";
import "../../../components/item/ha-list-item-switch";
import type { HaListItemSwitch } from "../../../components/item/ha-list-item-switch";
import { createAuthForUser } from "../../../data/auth";
import { apiContext } from "../../../data/context";
import type { User } from "../../../data/user";
import {
  SYSTEM_GROUP_ID_ADMIN,
  SYSTEM_GROUP_ID_USER,
  createUser,
  deleteUser,
} from "../../../data/user";
import { DirtyStateProviderMixin } from "../../../mixins/dirty-state-provider-mixin";
import { haStyleDialog } from "../../../resources/styles";
import type { HomeAssistantApi, ValueChangedEvent } from "../../../types";
import type { AddUserDialogParams } from "./show-dialog-add-user";

interface AddUserFormState {
  name?: string;
  username?: string;
  password?: string;
  passwordConfirm?: string;
  isAdmin?: boolean;
  localOnly?: boolean;
}

@customElement("dialog-add-user")
export class DialogAddUser extends DirtyStateProviderMixin<AddUserFormState>()(
  LitElement
) {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state() private _loading = false;

  // Error message when can't talk to server etc
  @state() private _error?: string;

  @state() private _params?: AddUserDialogParams;

  @state() private _open = false;

  @state() private _name?: string;

  @state() private _username?: string;

  @state() private _password?: string;

  @state() private _passwordConfirm?: string;

  @state() private _isAdmin?: boolean;

  @state() private _localOnly?: boolean;

  @state() private _allowChangeName = true;

  public showDialog(params: AddUserDialogParams) {
    this._params = params;
    this._name = this._params.name || "";
    this._username = "";
    this._password = "";
    this._passwordConfirm = "";
    this._isAdmin = false;
    this._localOnly = false;
    this._error = undefined;
    this._loading = false;

    if (this._params.name) {
      this._allowChangeName = false;
      this._maybePopulateUsername();
    } else {
      this._allowChangeName = true;
    }

    this._open = true;

    this._initDirtyTracking(
      { type: "shallow" },
      {
        name: this._name,
        username: this._username,
        password: "",
        passwordConfirm: "",
        isAdmin: false,
        localOnly: false,
      }
    );
  }

  protected firstUpdated(changedProperties: PropertyValues<this>) {
    super.firstUpdated(changedProperties);
    this.addEventListener("keypress", (ev) => {
      if (ev.key === "Enter") {
        this._createUser(ev);
      }
    });
  }

  protected render() {
    if (!this._params) {
      return nothing;
    }

    return html`
      <ha-dialog
        .open=${this._open}
        .preventScrimClose=${this.isDirtyState}
        header-title=${this._localize("ui.panel.config.users.add_user.caption")}
        @closed=${this._dialogClosed}
      >
        <div>
          ${this._error ? html` <div class="error">${this._error}</div> ` : ""}
          ${
            this._allowChangeName
              ? html`<ha-input
                  class="name"
                  name="name"
                  .label=${this._localize("ui.panel.config.users.editor.name")}
                  .value=${this._name}
                  required
                  .validationMessage=${this._localize(
                    "ui.common.error_required"
                  )}
                  @input=${this._handleValueChanged}
                  @blur=${this._maybePopulateUsername}
                  autofocus
                ></ha-input>`
              : ""
          }
          <ha-input
            class="username"
            name="username"
            autocomplete="username"
            .label=${this._localize("ui.panel.config.users.editor.username")}
            .value=${this._username}
            required
            @input=${this._handleValueChanged}
            .validationMessage=${this._localize("ui.common.error_required")}
            ?autofocus=${!this._allowChangeName}
          ></ha-input>

          <ha-input
            type="password"
            password-toggle
            .label=${this._localize("ui.panel.config.users.add_user.password")}
            name="password"
            autocomplete="new-password"
            .value=${this._password}
            required
            @input=${this._handleValueChanged}
            .validationMessage=${this._localize("ui.common.error_required")}
          ></ha-input>

          <ha-input
            type="password"
            password-toggle
            .label=${this._localize(
              "ui.panel.config.users.add_user.password_confirm"
            )}
            name="passwordConfirm"
            autocomplete="new-password"
            .value=${this._passwordConfirm}
            @input=${this._handleValueChanged}
            required
            .invalid=${
              this._password !== "" &&
              this._passwordConfirm !== "" &&
              this._passwordConfirm !== this._password
            }
            .errorMessage=${this._localize(
              "ui.panel.config.users.add_user.password_not_match"
            )}
          ></ha-input>
          <ha-list-item-switch
            .checked=${this._localOnly}
            @change=${this._localOnlyChanged}
          >
            <span slot="headline"
              >${this._localize(
                "ui.panel.config.users.editor.local_access_only"
              )}</span
            >
            <span slot="supporting-text"
              >${this._localize(
                "ui.panel.config.users.editor.local_access_only_description"
              )}</span
            >
          </ha-list-item-switch>
          <ha-list-item-switch
            .checked=${this._isAdmin}
            @change=${this._adminChanged}
          >
            <span slot="headline"
              >${this._localize("ui.panel.config.users.editor.admin")}</span
            >
            <span slot="supporting-text"
              >${this._localize(
                "ui.panel.config.users.editor.admin_description"
              )}</span
            >
          </ha-list-item-switch>
          ${
            !this._isAdmin
              ? html`
                  <ha-alert alert-type="info">
                    ${this._localize(
                      "ui.panel.config.users.users_privileges_note"
                    )}
                  </ha-alert>
                `
              : nothing
          }
        </div>

        <ha-dialog-footer slot="footer">
          <ha-button
            slot="secondaryAction"
            appearance="plain"
            @click=${this._close}
          >
            ${this._localize("ui.common.cancel")}
          </ha-button>
          <ha-button
            slot="primaryAction"
            .disabled=${
              !this._name ||
              !this._username ||
              !this._password ||
              this._password !== this._passwordConfirm
            }
            @click=${this._createUser}
            .loading=${this._loading}
          >
            ${this._localize("ui.panel.config.users.add_user.create")}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _close() {
    this._open = false;
  }

  private _dialogClosed(): void {
    this._params = undefined;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  private _maybePopulateUsername() {
    if (this._username || !this._name) {
      return;
    }

    const parts = this._name.split(" ");

    if (parts.length) {
      this._username = parts[0].toLowerCase();
      this._publishDirtyState();
    }
  }

  private _handleValueChanged(ev: ValueChangedEvent<string>): void {
    this._error = undefined;
    const target = ev.target as HaInput;
    this[`_${target.name}`] = target.value;
    this._publishDirtyState();
  }

  private async _adminChanged(
    ev: HASSDomTargetEvent<HaListItemSwitch>
  ): Promise<void> {
    const target = ev.target;
    this._isAdmin = target.checked;
    this._publishDirtyState();
  }

  private _localOnlyChanged(ev: HASSDomTargetEvent<HaListItemSwitch>): void {
    const target = ev.target;
    this._localOnly = target.checked;
    this._publishDirtyState();
  }

  private _publishDirtyState(): void {
    this._updateDirtyState({
      name: this._name,
      username: this._username,
      password: this._password,
      passwordConfirm: this._passwordConfirm,
      isAdmin: this._isAdmin,
      localOnly: this._localOnly,
    });
  }

  private async _createUser(ev: Event) {
    ev.preventDefault();
    if (!this._name || !this._username || !this._password) {
      return;
    }

    this._loading = true;
    this._error = "";

    let user: User;
    try {
      const userResponse = await createUser(
        this._api.callWS,
        this._name,
        [this._isAdmin ? SYSTEM_GROUP_ID_ADMIN : SYSTEM_GROUP_ID_USER],
        this._localOnly
      );
      user = userResponse.user;
    } catch (err: any) {
      this._loading = false;
      this._error = err.message;
      return;
    }

    try {
      await createAuthForUser(
        this._api.callWS,
        user.id,
        this._username,
        this._password
      );
    } catch (err: any) {
      await deleteUser(this._api.callWS, user.id);
      this._loading = false;
      this._error = err.message;
      return;
    }

    user.username = this._username;
    user.credentials = [
      {
        type: "homeassistant",
      },
    ];
    this._params!.userAddedCallback(user);
    this._markDirtyStateClean();
    this._close();
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleDialog,
      css`
        ha-dialog {
          --dialog-z-index: 10;
        }
        .row {
          display: flex;
          padding: 8px 0;
        }
        ha-list-item-switch {
          --ha-row-item-padding-inline: 0;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-add-user": DialogAddUser;
  }
}
