import type { CSSResultGroup } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-alert";
import "../../../../components/ha-button";
import "../../../../components/ha-dialog-footer";
import "../../../../components/ha-dialog";
import "../../../../components/ha-form/ha-form";
import type {
  HaFormSchema,
  SchemaUnion,
} from "../../../../components/ha-form/types";
import { apiContext } from "../../../../data/context";
import { extractApiErrorMessage } from "../../../../data/hassio/common";
import { changeMountOptions } from "../../../../data/supervisor/mounts";
import { DirtyStateProviderMixin } from "../../../../mixins/dirty-state-provider-mixin";
import { haStyle, haStyleDialog } from "../../../../resources/styles";
import type { HomeAssistantApi } from "../../../../types";
import type { LocalBackupLocationDialogParams } from "./show-dialog-local-backup-location";

const SCHEMA = [
  {
    name: "default_backup_mount",
    required: true,
    selector: { backup_location: {} },
  },
] as const satisfies HaFormSchema[];

interface LocalBackupLocationFormState {
  default_backup_mount: string | null | undefined;
}

@customElement("dialog-local-backup-location")
class LocalBackupLocationDialog extends DirtyStateProviderMixin<LocalBackupLocationFormState>()(
  LitElement
) {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state() private _dialogParams?: LocalBackupLocationDialogParams;

  @state() private _data?: { default_backup_mount: string | null };

  @state() private _waiting?: boolean;

  @state() private _error?: string;

  @state() private _open = false;

  public async showDialog(
    dialogParams: LocalBackupLocationDialogParams
  ): Promise<void> {
    this._dialogParams = dialogParams;
    this._open = true;
    this._initDirtyTracking(
      { type: "shallow" },
      { default_backup_mount: undefined }
    );
  }

  public closeDialog(): void {
    this._open = false;
  }

  private _dialogClosed(): void {
    this._data = undefined;
    this._error = undefined;
    this._waiting = undefined;
    this._dialogParams = undefined;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  protected render() {
    if (!this._dialogParams) {
      return nothing;
    }
    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${this._localize(
          `ui.panel.config.backup.dialogs.local_backup_location.title`
        )}
        .preventScrimClose=${this.isDirtyState}
        @closed=${this._dialogClosed}
      >
        ${
          this._error
            ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
            : nothing
        }

        <p>
          ${this._localize(
            `ui.panel.config.backup.dialogs.local_backup_location.description`
          )}
        </p>
        <ha-form
          autofocus
          .data=${this._data}
          .schema=${SCHEMA}
          .computeLabel=${this._computeLabelCallback}
          @value-changed=${this._valueChanged}
        ></ha-form>
        <ha-alert alert-type="info">
          ${this._localize(
            `ui.panel.config.backup.dialogs.local_backup_location.note`
          )}
        </ha-alert>
        <ha-dialog-footer slot="footer">
          <ha-button
            slot="secondaryAction"
            appearance="plain"
            @click=${this.closeDialog}
          >
            ${this._localize("ui.common.cancel")}
          </ha-button>
          <ha-button
            .disabled=${this._waiting || !this.isDirtyState}
            slot="primaryAction"
            @click=${this._changeMount}
          >
            ${this._localize("ui.common.save")}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _computeLabelCallback = (
    schema: SchemaUnion<typeof SCHEMA>
  ): string =>
    this._localize(
      `ui.panel.config.backup.dialogs.local_backup_location.options.${schema.name}.name`
    ) || schema.name;

  private _valueChanged(ev: CustomEvent) {
    const newLocation = ev.detail.value.default_backup_mount;
    this._data = {
      default_backup_mount: newLocation === "/backup" ? null : newLocation,
    };
    this._updateDirtyState({
      default_backup_mount: this._data.default_backup_mount,
    });
  }

  private async _changeMount() {
    if (!this._data) {
      return;
    }
    this._error = undefined;
    this._waiting = true;
    try {
      await changeMountOptions(this._api.callWS, this._data);
    } catch (err: any) {
      this._error = extractApiErrorMessage(err, this._localize);
      this._waiting = false;
      return;
    }
    this._markDirtyStateClean();
    this.closeDialog();
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      haStyleDialog,
      css`
        ha-form {
          display: block;
          margin-bottom: 16px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-local-backup-location": LocalBackupLocationDialog;
  }
}
