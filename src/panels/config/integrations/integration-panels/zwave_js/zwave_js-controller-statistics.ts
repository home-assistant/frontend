import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../../common/decorators/transform";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import "../../../../../components/ha-card";
import "../../../../../components/item/ha-list-item-base";
import "../../../../../components/list/ha-list-base";
import { connectionContext } from "../../../../../data/context";
import type { ZWaveJSControllerStatisticsUpdatedMessage } from "../../../../../data/zwave_js";
import { subscribeZwaveControllerStatistics } from "../../../../../data/zwave_js";
import "../../../../../layouts/hass-subpage";
import { haStyle } from "../../../../../resources/styles";
import type { HomeAssistantConnection, Route } from "../../../../../types";

@customElement("zwave_js-controller-statistics")
class ZWaveJSControllerStatistics extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, Connection>({
    transformer: (value) => value?.connection,
  })
  private _connection?: Connection;

  @property({ attribute: false }) public route!: Route;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ attribute: false }) public configEntryId!: string;

  @state()
  private _statistics?: ZWaveJSControllerStatisticsUpdatedMessage;

  private _unsubStatistics?: Promise<UnsubscribeFunc>;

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
    this._unsubStatistics = subscribeZwaveControllerStatistics(
      connection,
      entryId,
      (message) => {
        this._statistics = message;
      }
    );
  }

  private _unsubscribe(): void {
    this._unsubStatistics?.then((unsub) => unsub());
    this._unsubStatistics = undefined;
    this._subscribedTo = undefined;
  }

  protected render() {
    if (!this._statistics) {
      return nothing;
    }

    return html`
      <hass-subpage
        .narrow=${this.narrow}
        .header=${this._localize(
          "ui.panel.config.zwave_js.navigation.statistics"
        )}
        back-path="/config/zwave_js/dashboard?config_entry=${
          this.configEntryId
        }"
      >
        <div class="container">
          <ha-card>
            <ha-list-base>
              ${this._renderStat("messages_tx")}
              ${this._renderStat("messages_rx")}
              ${this._renderStat("messages_dropped_tx")}
              ${this._renderStat("messages_dropped_rx")}
              ${this._renderStat("nak")} ${this._renderStat("can")}
              ${this._renderStat("timeout_ack")}
              ${this._renderStat("timeout_response")}
              ${this._renderStat("timeout_callback")}
            </ha-list-base>
          </ha-card>
        </div>
      </hass-subpage>
    `;
  }

  private _renderStat(key: string) {
    return html`
      <ha-list-item-base wrap-headline wrap-supporting-text>
        <span slot="headline">
          ${this._localize(
            `ui.panel.config.zwave_js.dashboard.statistics.${key}.label`
          )}
        </span>
        <span slot="supporting-text">
          ${this._localize(
            `ui.panel.config.zwave_js.dashboard.statistics.${key}.tooltip`
          )}
        </span>
        <span slot="end">${this._statistics?.[key] ?? 0}</span>
      </ha-list-item-base>
    `;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        ha-card {
          margin: auto;
          margin-top: var(--ha-space-4);
          max-width: var(--ha-content-width-narrow);
        }

        span[slot="end"] {
          font-size: 0.95em;
          color: var(--primary-text-color);
        }

        .container {
          padding: var(--ha-space-2) var(--ha-content-gutter) var(--ha-space-4);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "zwave_js-controller-statistics": ZWaveJSControllerStatistics;
  }
}
