import { mdiContentCopy } from "@mdi/js";
import type { CSSResultGroup, TemplateResult } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import { copyToClipboard } from "../../../../../common/util/copy-clipboard";
import "../../../../../components/ha-adaptive-dialog";
import "../../../../../components/ha-icon-button";
import "../../../../../components/item/ha-list-item-value";
import "../../../../../components/list/ha-grouped-list";
import { showToast } from "../../../../../util/toast";
import type { SerialPortInfoDialogParams } from "./show-dialog-serial-port-info";

@customElement("dialog-serial-port-info")
class DialogSerialPortInfo extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state() private _params?: SerialPortInfoDialogParams;

  @state() private _open = false;

  public showDialog(params: SerialPortInfoDialogParams): void {
    this._params = params;
    this._open = true;
  }

  public closeDialog(): void {
    this._open = false;
  }

  private _dialogClosed(): void {
    this._params = undefined;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  private async _copyToClipboard(): Promise<void> {
    await copyToClipboard(JSON.stringify(this._params!.port, null, 2));
    showToast(this, {
      message: this._localize("ui.common.copied_clipboard"),
    });
  }

  private _fields(): [string, string][] {
    const port = this._params!.port;
    const localize = this._localize;

    const fields: [string, string | null | undefined][] = [
      [localize("ui.panel.config.serial.fields.device"), port.device],
      [
        localize("ui.panel.config.serial.fields.resolved_device"),
        port.resolved_device === port.device ? undefined : port.resolved_device,
      ],
      [localize("ui.panel.config.serial.fields.description"), port.description],
      [
        localize("ui.panel.config.serial.fields.manufacturer"),
        port.manufacturer,
      ],
      [
        localize("ui.panel.config.serial.fields.interface_description"),
        port.interface_description,
      ],
      [
        localize("ui.panel.config.serial.fields.interface_number"),
        port.interface_num?.toString(),
      ],
      [
        localize("ui.panel.config.serial.fields.serial_number"),
        port.serial_number,
      ],
      [localize("ui.panel.config.serial.fields.vid"), port.vid],
      [localize("ui.panel.config.serial.fields.pid"), port.pid],
      [
        localize("ui.panel.config.serial.fields.bcd_device"),
        port.bcd_device == null
          ? undefined
          : port.bcd_device.toString(16).padStart(4, "0").toUpperCase(),
      ],
    ];

    return fields.filter(([, value]) => value) as [string, string][];
  }

  protected render(): TemplateResult | typeof nothing {
    if (!this._params) {
      return nothing;
    }

    return html`
      <ha-adaptive-dialog
        .open=${this._open}
        header-title=${this._localize(
          "ui.panel.config.serial.port_information"
        )}
        @closed=${this._dialogClosed}
      >
        <ha-icon-button
          slot="headerActionItems"
          .label=${this._localize("ui.common.copy")}
          .path=${mdiContentCopy}
          @click=${this._copyToClipboard}
        ></ha-icon-button>
        <ha-grouped-list>
          ${this._fields().map(
            ([label, value]) =>
              html`<ha-list-item-value .label=${label}
                >${value}</ha-list-item-value
              >`
          )}
        </ha-grouped-list>
      </ha-adaptive-dialog>
    `;
  }

  static readonly styles: CSSResultGroup = css`
    ha-grouped-list {
      --ha-list-item-value-max-width: 80%;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-serial-port-info": DialogSerialPortInfo;
  }
}
