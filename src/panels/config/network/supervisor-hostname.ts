import type { ContextType } from "@lit/context";
import type { CSSResultGroup } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-alert";
import "../../../components/ha-card";
import "../../../components/ha-button";
import "../../../components/ha-expansion-panel";
import "../../../components/ha-icon-button";
import "../../../components/ha-settings-row";
import "../../../components/input/ha-input";
import { apiContext } from "../../../data/context";
import { extractApiErrorMessage } from "../../../data/hassio/common";
import {
  changeHostOptions,
  fetchHassioHostInfo,
} from "../../../data/hassio/host";
import { showAlertDialog } from "../../../dialogs/generic/show-dialog-box";

@customElement("supervisor-hostname")
export class HassioHostname extends LitElement {
  @property({ type: Boolean }) public narrow = false;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _processing = false;

  @state() private _hostname?: string;

  protected firstUpdated() {
    this._fetchHostInfo();
  }

  private async _fetchHostInfo() {
    const hostInfo = await fetchHassioHostInfo(this._api.callWS);
    this._hostname = hostInfo.hostname ?? undefined;
  }

  protected render() {
    if (!this._hostname) {
      return nothing;
    }

    return html`
      <ha-card
        class="no-padding"
        outlined
        .header=${this._localize(
          "ui.panel.config.network.supervisor.hostname.title"
        )}
      >
        <div class="card-content">
          <p>
            ${this._localize(
              "ui.panel.config.network.supervisor.hostname.description"
            )}
          </p>
          <ha-input
            .disabled=${this._processing}
            .value=${this._hostname}
            @change=${this._handleChange}
            placeholder="homeassistant"
          >
          </ha-input>
        </div>
        <div class="card-actions">
          <ha-button
            .loading=${this._processing}
            @click=${this._save}
            .disabled=${this._processing}
          >
            ${this._localize("ui.common.save")}
          </ha-button>
        </div>
      </ha-card>
    `;
  }

  private _handleChange(ev: InputEvent) {
    this._hostname = (ev.target as HTMLInputElement).value;
  }

  private async _save() {
    this._processing = true;
    try {
      await changeHostOptions(this._api.callWS, { hostname: this._hostname });
    } catch (err: any) {
      showAlertDialog(this, {
        title: this._localize(
          "ui.panel.config.network.supervisor.hostname.failed_to_set_hostname"
        ),
        text: extractApiErrorMessage(err, this._localize),
      });
    } finally {
      this._processing = false;
    }
  }

  static styles: CSSResultGroup = css`
    ha-input {
      width: 100%;
    }
    .card-actions {
      display: flex;
      flex-direction: row-reverse;
      justify-content: space-between;
      align-items: center;
    }
    .card-content > p {
      padding-bottom: 1em;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "supervisor-hostname": HassioHostname;
  }
}
