import type { ContextType } from "@lit/context";
import { mdiDelete, mdiLock, mdiPlus } from "@mdi/js";
import type { CSSResultGroup, PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import type { HASSDomCurrentTargetEvent } from "../../../../../common/dom/fire_event";
import { fireEvent } from "../../../../../common/dom/fire_event";
import { stopKeydownEnterSpacePropagation } from "../../../../../common/dom/stop_propagation";
import "../../../../../components/ha-alert";
import "../../../../../components/ha-button";
import "../../../../../components/ha-dialog";
import "../../../../../components/ha-dialog-footer";
import "../../../../../components/ha-icon-button";
import "../../../../../components/ha-spinner";
import "../../../../../components/ha-svg-icon";
import "../../../../../components/item/ha-list-item-button";
import "../../../../../components/list/ha-list-base";
import { apiContext } from "../../../../../data/context";
import type {
  MatterLockInfo,
  MatterLockUser,
} from "../../../../../data/matter-lock";
import {
  clearMatterLockUser,
  getMatterLockInfo,
  getMatterLockUsers,
} from "../../../../../data/matter-lock";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../../../dialogs/generic/show-dialog-box";
import { haStyleDialog } from "../../../../../resources/styles";
import type { MatterLockManageDialogParams } from "./show-dialog-matter-lock-manage";
import { showMatterLockUserEditDialog } from "./show-dialog-matter-lock-user-edit";

@customElement("dialog-matter-lock-manage")
class DialogMatterLockManage extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _entityId?: string;

  @state() private _lockInfo?: MatterLockInfo;

  @state() private _users: MatterLockUser[] = [];

  @state() private _loading = true;

  @state() private _open = false;

  public async showDialog(params: MatterLockManageDialogParams): Promise<void> {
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
      this._lockInfo = await getMatterLockInfo(
        this._api.callService,
        this._entityId
      );

      if (this._lockInfo.supports_user_management) {
        const usersResponse = await getMatterLockUsers(
          this._api.callService,
          this._entityId
        );
        this._users = usersResponse.users;
      }
    } catch (err: unknown) {
      showAlertDialog(this, {
        title: this._localize("ui.panel.config.matter.lock.errors.load_failed"),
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

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${this._localize(
          "ui.panel.config.matter.lock.dialog_title"
        )}
        @closed=${this._dialogClosed}
      >
        ${
          this._loading
            ? html`<div class="center">
                <ha-spinner></ha-spinner>
              </div>`
            : this._lockInfo && !this._lockInfo.supports_user_management
              ? html`<div class="content">
                  <ha-alert alert-type="warning">
                    ${this._localize(
                      "ui.panel.config.matter.lock.errors.no_user_management"
                    )}
                  </ha-alert>
                  ${this._renderDocsLink()}
                </div>`
              : html`<div class="content">${this._renderUsers()}</div>`
        }
      </ha-dialog>
    `;
  }

  private _renderDocsLink() {
    return html`<a
      class="docs-link"
      href="https://www.home-assistant.io/integrations/matter/#lock-user-and-credential-management"
      target="_blank"
      rel="noopener noreferrer"
    >
      ${this._localize("ui.panel.config.matter.lock.errors.learn_more")}
    </a>`;
  }

  private get _supportsPinCredential(): boolean {
    return this._lockInfo?.supported_credential_types?.includes("pin") ?? false;
  }

  private _renderUsers() {
    const occupiedUsers = this._users.filter(
      (u) => u.user_status !== "available"
    );

    const hasNoManageableCredentials =
      !this._lockInfo?.supported_credential_types?.length;

    return html`
      <div class="users-content">
        ${
          hasNoManageableCredentials
            ? html`<ha-alert alert-type="warning">
                  ${this._localize(
                    "ui.panel.config.matter.lock.errors.no_credential_types_supported"
                  )}
                </ha-alert>
                ${this._renderDocsLink()}`
            : !this._supportsPinCredential
              ? html`<ha-alert alert-type="info">
                    ${this._localize(
                      "ui.panel.config.matter.lock.errors.pin_not_supported"
                    )}
                  </ha-alert>
                  ${this._renderDocsLink()}`
              : nothing
        }
        ${
          occupiedUsers.length === 0
            ? html`<p class="empty">
                ${this._localize("ui.panel.config.matter.lock.users.no_users")}
              </p>`
            : html`
                <ha-list-base>
                  ${occupiedUsers.map(
                    (user) => html`
                      <ha-list-item-button
                        .user=${user}
                        @click=${this._handleUserClick}
                      >
                        <ha-svg-icon
                          slot="start"
                          class="icon-background"
                          .path=${mdiLock}
                        ></ha-svg-icon>
                        <div slot="headline">
                          ${user.user_name || `User ${user.user_index}`}
                        </div>
                        <div slot="supporting-text">
                          ${this._localize(
                            `ui.panel.config.matter.lock.users.user_type.${user.user_type}`
                          )}
                          ${
                            user.credentials.length > 0
                              ? ` - ${user.credentials.length} ${this._localize("ui.panel.config.matter.lock.users.credentials").toLowerCase()}`
                              : ""
                          }
                        </div>
                        <ha-icon-button
                          slot="end"
                          .path=${mdiDelete}
                          .label=${this._localize("ui.common.delete")}
                          .user=${user}
                          @click=${this._handleDeleteUserClick}
                          @keydown=${stopKeydownEnterSpacePropagation}
                        ></ha-icon-button>
                      </ha-list-item-button>
                    `
                  )}
                </ha-list-base>
              `
        }
        ${
          this._supportsPinCredential
            ? html`<div class="actions">
                <ha-button @click=${this._addUser}>
                  <ha-svg-icon slot="icon" .path=${mdiPlus}></ha-svg-icon>
                  ${this._localize("ui.panel.config.matter.lock.users.add")}
                </ha-button>
              </div>`
            : nothing
        }
      </div>
    `;
  }

  private _handleUserClick(
    ev: HASSDomCurrentTargetEvent<HTMLElement & { user: MatterLockUser }>
  ): void {
    // Ignore clicks that originated from the delete button
    const path = ev.composedPath();
    if (path.some((el) => (el as HTMLElement).tagName === "HA-ICON-BUTTON")) {
      return;
    }
    const user = (ev.currentTarget as any).user as MatterLockUser;
    this._editUser(user);
  }

  private _handleDeleteUserClick(
    ev: HASSDomCurrentTargetEvent<HTMLElement & { user: MatterLockUser }>
  ): void {
    ev.preventDefault();
    ev.stopPropagation();
    const user = (ev.currentTarget as any).user as MatterLockUser;
    this._deleteUser(user);
  }

  private _addUser(): void {
    showMatterLockUserEditDialog(this, {
      entity_id: this._entityId!,
      lockInfo: this._lockInfo!,
      onSaved: () => this._fetchData(),
    });
  }

  private _editUser(user: MatterLockUser): void {
    showMatterLockUserEditDialog(this, {
      entity_id: this._entityId!,
      lockInfo: this._lockInfo!,
      user,
      onSaved: () => this._fetchData(),
    });
  }

  private async _deleteUser(user: MatterLockUser): Promise<void> {
    const confirmed = await showConfirmationDialog(this, {
      title: this._localize("ui.panel.config.matter.lock.users.delete"),
      text: this._localize("ui.panel.config.matter.lock.confirm_delete_user", {
        name: user.user_name || `User ${user.user_index}`,
      }),
      destructive: true,
    });

    if (!confirmed) {
      return;
    }

    try {
      await clearMatterLockUser(
        this._api.callService,
        this._entityId!,
        user.user_index as number
      );
    } catch (err: unknown) {
      // Some locks auto-remove the user when the last credential is cleared,
      // which may cause the subsequent clear_user call to fail.
      // eslint-disable-next-line no-console
      console.debug("Failed to clear lock user:", err);
    }
    await this._fetchData();
  }

  public closeDialog(): void {
    this._open = false;
  }

  private _dialogClosed(): void {
    this._entityId = undefined;
    this._lockInfo = undefined;
    this._users = [];
    this._loading = true;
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
        .content {
          min-height: 300px;
        }
        .content > ha-alert {
          margin: var(--ha-space-4);
        }
        .docs-link {
          display: block;
          padding: 0 var(--ha-space-4);
          color: var(--primary-color);
          font-size: 14px;
        }
        .users-content {
          padding: var(--ha-space-4) 0;
        }
        .empty {
          text-align: center;
          color: var(--secondary-text-color);
          padding: var(--ha-space-6);
        }
        .actions {
          padding: var(--ha-space-2) var(--ha-space-6);
          display: flex;
          justify-content: flex-end;
        }
        .icon-background {
          border-radius: var(--ha-border-radius-circle);
          background-color: var(--primary-color);
          color: #fff;
          /* 24px icon + padding = 40px circle */
          padding: var(--ha-space-2);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-matter-lock-manage": DialogMatterLockManage;
  }
}
