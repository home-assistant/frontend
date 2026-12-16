import { mdiAccountKey, mdiDelete, mdiDotsVertical, mdiPlus } from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { CSSResultGroup, PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../../common/dom/fire_event";
import {
  stopKeydownEnterSpacePropagation,
  stopPropagation,
} from "../../../../../common/dom/stop_propagation";
import type {
  LocalizeFunc,
  LocalizeKeys,
} from "../../../../../common/translations/localize";
import "../../../../../components/ha-alert";
import "../../../../../components/ha-button";
import "../../../../../components/ha-dialog";
import "../../../../../components/ha-dialog-footer";
import "../../../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../../../components/ha-dropdown";
import "../../../../../components/ha-dropdown-item";
import "../../../../../components/ha-icon-button";
import "../../../../../components/ha-spinner";
import "../../../../../components/ha-svg-icon";
import "../../../../../components/item/ha-list-item-button";
import "../../../../../components/list/ha-list-base";
import { apiContext } from "../../../../../data/context";
import type {
  ZwaveCredentialCapabilities,
  ZwaveUser,
} from "../../../../../data/zwave_js-credentials";
import {
  canAddZwaveUser,
  compatibleUserTypes,
  deleteZwaveAllUsers,
  deleteZwaveUser,
  getZwaveCredentialCapabilities,
  getZwaveUsers,
} from "../../../../../data/zwave_js-credentials";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../../../dialogs/generic/show-dialog-box";
import { haStyleDialog } from "../../../../../resources/styles";
import type { ZwaveCredentialManageDialogParams } from "./show-dialog-zwave_js-credential-manage";
import { showZwaveCredentialUserEditDialog } from "./show-dialog-zwave_js-credential-user-edit";

@customElement("dialog-zwave_js-credential-manage")
class DialogZwaveCredentialManage extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _entityId?: string;

  @state() private _capabilities?: ZwaveCredentialCapabilities;

  @state() private _users: ZwaveUser[] = [];

  @state() private _loading = true;

  @state() private _busy = false;

  @state() private _open = false;

  public showDialog(params: ZwaveCredentialManageDialogParams): void {
    this._entityId = params.entity_id;
    this._loading = true;
    this._open = true;
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (changedProps.has("_entityId") && this._entityId) {
      this._fetchData();
    }
  }

  private async _fetchData(): Promise<void> {
    if (!this._entityId) {
      return;
    }

    try {
      this._capabilities = await getZwaveCredentialCapabilities(
        this._api.callService,
        this._localize,
        this._entityId
      );

      if (this._capabilities.supports_user_management) {
        const usersResponse = await getZwaveUsers(
          this._api.callService,
          this._localize,
          this._entityId
        );
        this._users = usersResponse.users;
      }
    } catch (err: unknown) {
      this.closeDialog();
      showAlertDialog(this, {
        title: this._localize(
          "ui.panel.config.zwave_js.credentials.errors.load_failed"
        ),
        text: (err as Error).message,
      });
    } finally {
      this._loading = false;
    }
  }

  protected render() {
    if (!this._entityId) {
      return nothing;
    }

    const activeUsers = this._users.filter((u) => u.active);
    // Show the "Add user" button in the footer only when the lock supports
    // at least one of the user types and one of the credential types that
    // are exposed in HA.
    const showFooter =
      !this._loading &&
      this._capabilities !== undefined &&
      this._capabilities.supports_user_management &&
      canAddZwaveUser(this._capabilities);
    // Overflow menu currently only contains "Delete all" — hide when there
    // is nothing to delete (no active users) or when user management is
    // unsupported (then there are no users to begin with).
    const showOverflowMenu =
      !this._loading &&
      this._capabilities?.supports_user_management &&
      activeUsers.length > 0;

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${this._localize(
          "ui.panel.config.zwave_js.credentials.dialog_title"
        )}
        @closed=${this._dialogClosed}
      >
        ${
          showOverflowMenu
            ? html`<ha-dropdown
                slot="headerActionItems"
                @closed=${stopPropagation}
                @wa-select=${this._handleMenuAction}
                placement="bottom-end"
              >
                <ha-icon-button
                  slot="trigger"
                  .label=${this._localize("ui.common.menu")}
                  .path=${mdiDotsVertical}
                  ?disabled=${this._busy}
                ></ha-icon-button>
                <ha-dropdown-item value="delete_all" variant="danger">
                  ${this._localize(
                    "ui.panel.config.zwave_js.credentials.users.delete_all"
                  )}
                </ha-dropdown-item>
              </ha-dropdown>`
            : nothing
        }
        ${
          this._loading
            ? html`<div class="center">
                <ha-spinner></ha-spinner>
              </div>`
            : this._capabilities && !this._capabilities.supports_user_management
              ? html`<div class="content">
                  <ha-alert alert-type="warning">
                    ${this._localize(
                      "ui.panel.config.zwave_js.credentials.errors.no_user_management"
                    )}
                  </ha-alert>
                </div>`
              : html`<div class="content">
                  ${this._renderUsers(activeUsers)}
                </div>`
        }
        ${
          showFooter
            ? html`<ha-dialog-footer slot="footer">
                <ha-button
                  slot="primaryAction"
                  @click=${this._addUser}
                  ?disabled=${this._busy}
                >
                  <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
                  ${this._localize(
                    "ui.panel.config.zwave_js.credentials.users.add"
                  )}
                </ha-button>
              </ha-dialog-footer>`
            : nothing
        }
      </ha-dialog>
    `;
  }

  private _handleMenuAction(ev: HaDropdownSelectEvent): void {
    if (ev.detail.item.value === "delete_all") {
      this._deleteAllUsers();
    }
  }

  private _renderUsers(activeUsers: ZwaveUser[]) {
    const hasNoCredentialTypes =
      !this._capabilities?.supported_credential_types ||
      Object.keys(this._capabilities.supported_credential_types).length === 0;
    const hasNoSelectableUserType = this._capabilities
      ? compatibleUserTypes(this._capabilities).length === 0
      : true;

    return html`
      <div class="users-content">
        ${
          hasNoCredentialTypes
            ? html`<ha-alert alert-type="warning">
                ${this._localize(
                  "ui.panel.config.zwave_js.credentials.errors.no_compatible_credential_types"
                )}
              </ha-alert>`
            : hasNoSelectableUserType
              ? html`<ha-alert alert-type="warning">
                  ${this._localize(
                    "ui.panel.config.zwave_js.credentials.errors.no_compatible_user_types"
                  )}
                </ha-alert>`
              : nothing
        }
        ${
          activeUsers.length === 0
            ? html`<p class="empty">
                ${this._localize(
                  "ui.panel.config.zwave_js.credentials.users.no_users"
                )}
              </p>`
            : html`
                <ha-list-base>
                  ${activeUsers.map(
                    (user) => html`
                      <ha-list-item-button
                        data-user-id=${user.user_id}
                        @click=${this._handleUserClick}
                      >
                        <ha-svg-icon
                          slot="start"
                          class="icon-background"
                          .path=${mdiAccountKey}
                        ></ha-svg-icon>
                        <div slot="headline">
                          ${
                            user.user_name ||
                            this._localize(
                              "ui.panel.config.zwave_js.credentials.users.unnamed_user",
                              { index: user.user_id }
                            )
                          }
                        </div>
                        <div slot="supporting-text">
                          <span>
                            ${
                              this._localize(
                                `ui.panel.config.zwave_js.credentials.users.user_types.${user.user_type}.label` as LocalizeKeys
                              ) || user.user_type
                            }
                          </span>
                          <span class="credential-count">
                            ${this._localize(
                              "ui.panel.config.zwave_js.credentials.users.credential_count",
                              { count: user.credentials.length }
                            )}
                          </span>
                        </div>
                        <ha-icon-button
                          slot="end"
                          .path=${mdiDelete}
                          .label=${this._localize(
                            "ui.panel.config.zwave_js.credentials.users.delete"
                          )}
                          data-user-id=${user.user_id}
                          ?disabled=${this._busy}
                          @click=${this._handleDeleteUserClick}
                          @keydown=${stopKeydownEnterSpacePropagation}
                        ></ha-icon-button>
                      </ha-list-item-button>
                    `
                  )}
                </ha-list-base>
              `
        }
      </div>
    `;
  }

  private _userFromEvent(ev: Event): ZwaveUser | undefined {
    const idx = Number((ev.currentTarget as HTMLElement).dataset.userId ?? "");
    return this._users.find((u) => u.user_id === idx);
  }

  private _handleUserClick(ev: Event): void {
    if (this._busy) {
      return;
    }
    const user = this._userFromEvent(ev);
    if (user) {
      this._editUser(user);
    }
  }

  private _handleDeleteUserClick(ev: Event): void {
    ev.preventDefault();
    ev.stopPropagation();
    const user = this._userFromEvent(ev);
    if (user) {
      this._deleteUser(user);
    }
  }

  private _addUser(): void {
    showZwaveCredentialUserEditDialog(this, {
      entity_id: this._entityId!,
      capabilities: this._capabilities!,
      onSaved: () => this._fetchData(),
    });
  }

  private _editUser(user: ZwaveUser): void {
    showZwaveCredentialUserEditDialog(this, {
      entity_id: this._entityId!,
      capabilities: this._capabilities!,
      user,
      onSaved: () => this._fetchData(),
    });
  }

  private async _deleteUser(user: ZwaveUser): Promise<void> {
    const confirmed = await showConfirmationDialog(this, {
      title: this._localize(
        "ui.panel.config.zwave_js.credentials.users.delete"
      ),
      text: this._localize(
        "ui.panel.config.zwave_js.credentials.confirm_delete_user",
        {
          name:
            user.user_name ||
            this._localize(
              "ui.panel.config.zwave_js.credentials.users.unnamed_user",
              { index: user.user_id }
            ),
        }
      ),
      confirmText: this._localize("ui.common.delete"),
      destructive: true,
    });

    if (!confirmed) {
      return;
    }

    this._busy = true;
    try {
      await deleteZwaveUser(
        this._api.callService,
        this._entityId!,
        user.user_id
      );
    } catch (err: unknown) {
      showAlertDialog(this, {
        title: this._localize(
          "ui.panel.config.zwave_js.credentials.errors.save_failed"
        ),
        text: (err as Error).message,
      });
    }
    try {
      await this._fetchData();
    } finally {
      this._busy = false;
    }
  }

  private async _deleteAllUsers(): Promise<void> {
    const confirmed = await showConfirmationDialog(this, {
      title: this._localize(
        "ui.panel.config.zwave_js.credentials.users.delete_all"
      ),
      text: this._localize(
        "ui.panel.config.zwave_js.credentials.confirm_delete_all_users"
      ),
      confirmText: this._localize("ui.common.delete"),
      destructive: true,
    });
    if (!confirmed) {
      return;
    }
    this._busy = true;
    try {
      await deleteZwaveAllUsers(this._api.callService, this._entityId!);
    } catch (err: unknown) {
      showAlertDialog(this, {
        title: this._localize(
          "ui.panel.config.zwave_js.credentials.errors.save_failed"
        ),
        text: (err as Error).message,
      });
    }
    try {
      await this._fetchData();
    } finally {
      this._busy = false;
    }
  }

  public closeDialog(): void {
    this._open = false;
  }

  private _dialogClosed(): void {
    this._entityId = undefined;
    this._capabilities = undefined;
    this._users = [];
    this._loading = true;
    this._busy = false;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleDialog,
      css`
        ha-dialog {
          --dialog-content-padding: 0;
        }
        .center {
          display: flex;
          align-items: center;
          justify-content: center;
          padding: var(--ha-space-6);
        }
        .content > ha-alert {
          margin: var(--ha-space-4);
        }
        .empty {
          text-align: center;
          color: var(--secondary-text-color);
          padding: var(--ha-space-6);
        }
        .icon-background {
          border-radius: var(--ha-border-radius-circle);
          background-color: var(--primary-color);
          color: #fff;
          /* 24px icon + padding = 40px circle */
          padding: var(--ha-space-2);
        }
        .credential-count {
          margin-inline-start: var(--ha-space-2);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-zwave_js-credential-manage": DialogZwaveCredentialManage;
  }
}
