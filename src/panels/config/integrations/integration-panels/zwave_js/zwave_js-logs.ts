import { mdiDownload } from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import type { CSSResultArray, PropertyValues } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../../common/decorators/transform";
import { capitalizeFirstLetter } from "../../../../../common/string/capitalize-first-letter";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import "../../../../../components/ha-card";
import "../../../../../components/ha-icon-button";
import "../../../../../components/ha-log-viewer";
import type { HaLogViewer } from "../../../../../components/ha-log-viewer";
import "../../../../../components/ha-select";
import type { HaSelectSelectEvent } from "../../../../../components/ha-select";
import { apiContext, connectionContext } from "../../../../../data/context";
import type { ZWaveJSLogConfig } from "../../../../../data/zwave_js";
import {
  fetchZWaveJSLogConfig,
  setZWaveJSLogLevel,
  subscribeZWaveJSLogs,
} from "../../../../../data/zwave_js";
import "../../../../../layouts/hass-subpage";
import { haStyle } from "../../../../../resources/styles";
import type { HomeAssistantConnection, Route } from "../../../../../types";
import { fileDownload } from "../../../../../util/file_download";

@customElement("zwave_js-logs")
class ZWaveJSLogs extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, Connection>({
    transformer: (value) => value?.connection,
  })
  private _connection?: Connection;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @property({ attribute: false }) public route!: Route;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public configEntryId!: string;

  @state() private _logConfig?: ZWaveJSLogConfig;

  @query("ha-log-viewer") private _logViewer?: HaLogViewer;

  private _unsubLogs?: Promise<UnsubscribeFunc>;

  private _subscribedTo?: [Connection, string];

  public connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) {
      this._subscribe();
    }
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._unsubscribe();
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (changedProps.has("_connection") || changedProps.has("configEntryId")) {
      this._subscribe();
    }
  }

  private _subscribe(): void {
    const connection = this._connection;
    const entryId = this.configEntryId;
    if (
      this._subscribedTo?.[0] === connection &&
      this._subscribedTo?.[1] === entryId
    ) {
      return;
    }
    this._unsubscribe();
    if (!connection || !entryId || !this.isConnected) {
      return;
    }
    this._subscribedTo = [connection, entryId];
    this._unsubLogs = subscribeZWaveJSLogs(connection, entryId, (update) => {
      if (update.type === "log_message") {
        this._logViewer?.addLines(
          Array.isArray(update.log_message.message)
            ? update.log_message.message
            : [update.log_message.message]
        );
      } else {
        this._logConfig = update.log_config;
      }
    }).then((unsub) => {
      this._logViewer?.addLines([
        this._localize("ui.panel.config.zwave_js.logs.subscribed_to_logs"),
      ]);
      return unsub;
    });
  }

  private _unsubscribe(): void {
    this._unsubLogs?.then((unsub) => unsub());
    this._unsubLogs = undefined;
    this._subscribedTo = undefined;
  }

  protected render() {
    return html`
      <hass-subpage
        .narrow=${this.narrow}
        .header=${this._localize("ui.panel.config.zwave_js.logs.caption")}
        back-path="/config/zwave_js/dashboard?config_entry=${
          this.configEntryId
        }"
      >
        <div class="container">
          <ha-card>
            <div class="card-header">
              <h1>${this._localize("ui.panel.config.zwave_js.logs.title")}</h1>
            </div>
            <div class="card-content">
              ${
                this._logConfig
                  ? html`
                      <ha-select
                        .label=${this._localize(
                          "ui.panel.config.zwave_js.logs.log_level"
                        )}
                        .value=${this._logConfig.level}
                        @selected=${this._dropdownSelected}
                        .options=${[
                          "error",
                          "warn",
                          "info",
                          "verbose",
                          "debug",
                          "silly",
                        ].map((level) => ({
                          value: level,
                          label: capitalizeFirstLetter(level),
                        }))}
                      >
                      </ha-select>
                    `
                  : ""
              }
            </div>
            <ha-icon-button
              .label=${this._localize(
                "ui.panel.config.zwave_js.logs.download_logs"
              )}
              @click=${this._downloadLogs}
              .path=${mdiDownload}
            ></ha-icon-button>
          </ha-card>
          <ha-log-viewer></ha-log-viewer>
        </div>
      </hass-subpage>
    `;
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    this._fetchData();
  }

  private async _fetchData() {
    if (!this.configEntryId) {
      return;
    }
    this._logConfig = await fetchZWaveJSLogConfig(
      this._api.callWS,
      this.configEntryId
    );
  }

  private _downloadLogs() {
    fileDownload(
      `data:text/plain;charset=utf-8,${encodeURIComponent(
        this._logViewer!.lines.join("\n")
      )}`,
      `zwave_js.log`
    );
  }

  private _dropdownSelected(ev: HaSelectSelectEvent) {
    if (ev.target === undefined || this._logConfig === undefined) {
      return;
    }
    const selected = ev.detail.value;
    if (this._logConfig.level === selected) {
      return;
    }
    setZWaveJSLogLevel(this._api.callWS, this.configEntryId, selected);
    this._logViewer?.addLines([
      this._localize("ui.panel.config.zwave_js.logs.log_level_changed", {
        level: capitalizeFirstLetter(selected),
      }),
    ]);
  }

  static get styles(): CSSResultArray {
    return [
      haStyle,
      css`
        .container {
          display: flex;
          flex-direction: column;
          height: 100%;
          box-sizing: border-box;
          padding: 16px;
        }
        ha-card {
          margin: 16px 0;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "zwave_js-logs": ZWaveJSLogs;
  }
}
