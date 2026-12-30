import type { CSSResultGroup, TemplateResult } from "lit";
import { html, LitElement } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import "../../../../../components/ha-button";
import "../../../../../components/ha-dialog";
import "../../../../../components/ha-dialog-footer";
import "../../../../../components/ha-form/ha-form";
import type { SchemaUnion } from "../../../../../components/ha-form/types";
import { apiContext } from "../../../../../data/context";
import { extractApiErrorMessage } from "../../../../../data/hassio/common";
import { addHassioDockerRegistry } from "../../../../../data/hassio/docker";
import { showAlertDialog } from "../../../../../dialogs/generic/show-dialog-box";
import { DirtyStateProviderMixin } from "../../../../../mixins/dirty-state-provider-mixin";
import { haStyle, haStyleDialog } from "../../../../../resources/styles";
import type { HomeAssistantApi } from "../../../../../types";
import type { RegistryDialogParams } from "./show-dialog-registries";

interface RegistryInput {
  registry?: string;
  username?: string;
  password?: string;
}

const SCHEMA = [
  {
    name: "registry",
    required: true,
    selector: { text: {} },
  },
  {
    name: "username",
    required: true,
    selector: { text: {} },
  },
  {
    name: "password",
    required: true,
    selector: { text: { type: "password" } },
  },
] as const;

@customElement("dialog-apps-registries")
class AppsRegistriesDialog extends DirtyStateProviderMixin<RegistryInput>()(
  LitElement
) {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @state() private _dialogParams?: RegistryDialogParams;

  @state() private _input: RegistryInput = {};

  @state() private _open = false;

  @state() private _submitting = false;

  public async showDialog(dialogParams: RegistryDialogParams): Promise<void> {
    this._dialogParams = dialogParams;
    this._open = true;
    this._input = {};
    this._initDirtyTracking({ type: "deep" }, this._input);
    await this.updateComplete;
  }

  public closeDialog(): void {
    this._open = false;
  }

  private _dialogClosed(): void {
    this._dialogParams = undefined;
    this._open = false;
    this._input = {};
    this._submitting = false;
    fireEvent(this, "dialog-closed");
  }

  protected render(): TemplateResult {
    return html`
      <ha-dialog
        .open=${this._open}
        @closed=${this._dialogClosed}
        header-title=${this._localize(
          "ui.panel.config.apps.registries.add_title"
        )}
        .preventScrimClose=${this.isDirtyState}
      >
        <ha-form
          autofocus
          .data=${this._input}
          .schema=${SCHEMA}
          .disabled=${this._submitting}
          @value-changed=${this._valueChanged}
          .computeLabel=${this._computeLabel}
        ></ha-form>
        <ha-dialog-footer slot="footer">
          <ha-button
            slot="secondaryAction"
            @click=${this.closeDialog}
            appearance="plain"
          >
            ${this._localize("ui.common.cancel")}
          </ha-button>
          <ha-button
            slot="primaryAction"
            ?disabled=${
              !this._input.registry ||
              !this._input.username ||
              !this._input.password
            }
            .loading=${this._submitting}
            @click=${this._addRegistry}
          >
            ${this._localize("ui.panel.config.apps.registries.add")}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _computeLabel = (schema: SchemaUnion<typeof SCHEMA>) =>
    this._localize(`ui.panel.config.apps.registries.${schema.name}` as any);

  private _valueChanged(ev: CustomEvent) {
    this._input = ev.detail.value;
    this._updateDirtyState(this._input);
  }

  private async _addRegistry(): Promise<void> {
    const data = {};
    data[this._input.registry!] = {
      username: this._input.username,
      password: this._input.password,
    };

    this._submitting = true;
    try {
      await addHassioDockerRegistry(this._api.callWS, data);
      this._dialogParams?.registryAdded?.();
      this._markDirtyStateClean();
      this.closeDialog();
    } catch (err: any) {
      showAlertDialog(this, {
        title: this._localize("ui.panel.config.apps.registries.failed_to_add"),
        text: extractApiErrorMessage(err, this._localize),
      });
    } finally {
      this._submitting = false;
    }
  }

  static get styles(): CSSResultGroup {
    return [haStyle, haStyleDialog];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-apps-registries": AppsRegistriesDialog;
  }
}
