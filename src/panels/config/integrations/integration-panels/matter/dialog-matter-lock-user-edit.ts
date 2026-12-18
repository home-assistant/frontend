import type { ContextType } from "@lit/context";
import type { CSSResultGroup } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import { fireEvent } from "../../../../../common/dom/fire_event";
import "../../../../../components/ha-alert";
import "../../../../../components/ha-button";
import "../../../../../components/ha-dialog-footer";
import "../../../../../components/ha-spinner";
import "../../../../../components/ha-select-box";
import type { SelectBoxOption } from "../../../../../components/ha-select-box";
import "../../../../../components/input/ha-input";
import "../../../../../components/ha-dialog";
import { apiContext } from "../../../../../data/context";
import type { MatterLockUserType } from "../../../../../data/matter-lock";
import {
  setMatterLockCredential,
  setMatterLockUser,
} from "../../../../../data/matter-lock";
import { DirtyStateProviderMixin } from "../../../../../mixins/dirty-state-provider-mixin";
import { haStyleDialog } from "../../../../../resources/styles";
import type { MatterLockUserEditDialogParams } from "./show-dialog-matter-lock-user-edit";

const SIMPLE_USER_TYPES: MatterLockUserType[] = [
  "unrestricted_user",
  "disposable_user",
];

interface MatterLockFormState {
  userName: string;
  userType: MatterLockUserType;
  pinCode: string;
}

@customElement("dialog-matter-lock-user-edit")
class DialogMatterLockUserEdit extends DirtyStateProviderMixin<MatterLockFormState>()(
  LitElement
) {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _params?: MatterLockUserEditDialogParams;

  @state() private _userName = "";

  @state() private _userType: MatterLockUserType = "unrestricted_user";

  @state() private _pinCode = "";

  @state() private _saving = false;

  @state() private _error = "";

  @state() private _open = false;

  public async showDialog(
    params: MatterLockUserEditDialogParams
  ): Promise<void> {
    this._params = params;
    this._error = "";
    this._pinCode = "";
    this._open = true;

    if (params.user) {
      this._userName = params.user.user_name || "";
      this._userType = params.user.user_type;
    } else {
      this._userName = "";
      this._userType = "unrestricted_user";
    }
    this._initDirtyTracking({ type: "deep" }, this._currentState());
  }

  private _currentState(): MatterLockFormState {
    return {
      userName: this._userName,
      userType: this._userType,
      pinCode: this._pinCode,
    };
  }

  protected render() {
    if (!this._params) {
      return nothing;
    }

    const isNew = !this._params.user;
    const supportsPinCredential =
      this._params.lockInfo?.supported_credential_types?.includes("pin") ??
      false;
    const title = isNew
      ? this._localize("ui.panel.config.matter.lock.users.add")
      : this._localize("ui.panel.config.matter.lock.users.edit");
    const minPin = this._params.lockInfo?.min_pin_length || 4;
    const maxPin = this._params.lockInfo?.max_pin_length || 8;

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${title}
        .preventScrimClose=${this.isDirtyState}
        @closed=${this._dialogClosed}
      >
        <div class="form">
          ${
            this._error
              ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
              : nothing
          }

          <ha-input
            .label=${this._localize("ui.panel.config.matter.lock.users.name")}
            .value=${this._userName}
            @input=${this._handleNameChange}
            maxlength="10"
          ></ha-input>

          ${
            isNew && supportsPinCredential
              ? html`
                  <ha-input
                    .label=${this._localize(
                      "ui.panel.config.matter.lock.credentials.data"
                    )}
                    .value=${this._pinCode}
                    @input=${this._handlePinChange}
                    type="password"
                    inputmode="numeric"
                    pattern="[0-9]*"
                    placeholder=${this._localize(
                      "ui.panel.config.matter.lock.errors.pin_placeholder",
                      { min: minPin, max: maxPin }
                    )}
                    minlength=${minPin}
                    maxlength=${maxPin}
                    required
                  ></ha-input>
                `
              : nothing
          }
          ${
            isNew && !supportsPinCredential
              ? html`<ha-alert alert-type="warning">
                  ${this._localize(
                    "ui.panel.config.matter.lock.errors.no_credential_types_supported"
                  )}
                </ha-alert>`
              : nothing
          }

          <div class="user-type-section">
            <label
              >${this._localize(
                "ui.panel.config.matter.lock.users.type"
              )}</label
            >
            <ha-select-box
              .options=${this._userTypeOptions}
              .value=${this._userType}
              .maxColumns=${1}
              @value-changed=${this._handleUserTypeChanged}
            ></ha-select-box>
          </div>
        </div>

        <ha-dialog-footer slot="footer">
          <ha-button
            slot="secondaryAction"
            appearance="plain"
            @click=${this.closeDialog}
          >
            ${this._localize("ui.common.cancel")}
          </ha-button>
          <ha-button
            slot="primaryAction"
            @click=${this._save}
            .disabled=${
              this._saving ||
              (isNew && !supportsPinCredential) ||
              (!isNew && !this.isDirtyState)
            }
          >
            ${
              this._saving
                ? html`<ha-spinner size="small"></ha-spinner>`
                : isNew
                  ? this._localize("ui.panel.config.matter.lock.users.add")
                  : this._localize("ui.common.save")
            }
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _handleNameChange(ev: InputEvent): void {
    this._userName = (ev.target as HTMLInputElement).value;
    this._updateDirtyState(this._currentState());
  }

  private _handlePinChange(ev: InputEvent): void {
    const value = (ev.target as HTMLInputElement).value.replace(/\D/g, "");
    this._pinCode = value;
    (ev.target as HTMLInputElement).value = value;
    this._updateDirtyState(this._currentState());
  }

  private get _userTypeOptions(): SelectBoxOption[] {
    return SIMPLE_USER_TYPES.map((type) => ({
      value: type,
      label: this._localize(
        `ui.panel.config.matter.lock.users.user_types.${type}.label` as any
      ),
      description: this._localize(
        `ui.panel.config.matter.lock.users.user_types.${type}.description` as any
      ),
    }));
  }

  private _handleUserTypeChanged(ev: CustomEvent): void {
    this._userType = ev.detail.value as MatterLockUserType;
    this._updateDirtyState(this._currentState());
  }

  private async _save(): Promise<void> {
    if (!this._params) {
      return;
    }

    this._error = "";
    const isNew = !this._params.user;
    const minPin = this._params.lockInfo?.min_pin_length || 4;
    const maxPin = this._params.lockInfo?.max_pin_length || 8;

    if (!this._userName.trim()) {
      this._error = this._localize(
        "ui.panel.config.matter.lock.errors.name_required"
      );
      return;
    }

    if (isNew) {
      if (!this._pinCode) {
        this._error = this._localize(
          "ui.panel.config.matter.lock.errors.pin_required"
        );
        return;
      }

      if (this._pinCode.length < minPin || this._pinCode.length > maxPin) {
        this._error = this._localize(
          "ui.panel.config.matter.lock.errors.pin_length",
          { min: minPin, max: maxPin }
        );
        return;
      }

      if (!/^\d+$/.test(this._pinCode)) {
        this._error = this._localize(
          "ui.panel.config.matter.lock.errors.pin_digits_only"
        );
        return;
      }
    }

    this._saving = true;

    try {
      if (isNew) {
        // Create credential (auto-creates a user), then set the user name
        const result = await setMatterLockCredential(
          this._api.callService,
          this._params.entity_id,
          {
            credential_type: "pin",
            credential_data: this._pinCode,
            user_type: this._userType,
          }
        );
        if (result.user_index !== null && this._userName.trim()) {
          await setMatterLockUser(
            this._api.callService,
            this._params.entity_id,
            {
              user_index: result.user_index,
              user_name: this._userName.trim(),
            }
          );
        }
      } else {
        await setMatterLockUser(this._api.callService, this._params.entity_id, {
          user_index: this._params.user!.user_index as number,
          user_name: this._userName.trim(),
          user_type: this._userType,
        });
      }

      this._params.onSaved();
      this._markDirtyStateClean();
      this.closeDialog();
    } catch (err: unknown) {
      this._error =
        (err as Error).message ||
        this._localize("ui.panel.config.matter.lock.errors.save_failed");
    } finally {
      this._saving = false;
    }
  }

  public closeDialog(): void {
    this._open = false;
  }

  private _dialogClosed(): void {
    this._params = undefined;
    this._userName = "";
    this._userType = "unrestricted_user";
    this._pinCode = "";
    this._saving = false;
    this._error = "";
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleDialog,
      css`
        .form {
          display: flex;
          flex-direction: column;
          gap: var(--ha-space-4);
        }

        .user-type-section {
          display: flex;
          flex-direction: column;
          gap: var(--ha-space-2);
        }

        .user-type-section > label {
          font-weight: 500;
          color: var(--primary-text-color);
        }

        ha-alert {
          display: block;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-matter-lock-user-edit": DialogMatterLockUserEdit;
  }
}
