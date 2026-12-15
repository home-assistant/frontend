import type { ContextType } from "@lit/context";
import { mdiPower } from "@mdi/js";
import type { SeriesOption } from "echarts/types/dist/shared";
import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { consume } from "../../../common/decorators/consume";
import { transform } from "../../../common/decorators/transform";
import { round } from "../../../common/number/round";
import { blankBeforePercent } from "../../../common/translations/blank_before_percent";
import { sanitizeHttpUrl } from "../../../common/url/sanitize-http-url";
import "../../../components/animation/ha-fade-in";
import "../../../components/chart/ha-chart-base";
import "../../../components/ha-alert";
import "../../../components/ha-button";
import "../../../components/ha-card";
import "../../../components/ha-icon-button";
import "../../../components/ha-icon-next";
import "../../../components/ha-spinner";
import "../../../components/item/ha-list-item-button";
import "../../../components/list/ha-list-nav";
import type { ConfigEntry } from "../../../data/config_entries";
import { subscribeConfigEntries } from "../../../data/config_entries";
import {
  apiContext,
  brandsAccessTokenContext,
  configContext,
  connectionContext,
  internationalizationContext,
  uiContext,
} from "../../../data/context";
import type {
  HardwareInfo,
  SystemStatusStreamMessage,
} from "../../../data/hardware";
import { BOARD_NAMES } from "../../../data/hardware";
import { extractApiErrorMessage } from "../../../data/hassio/common";
import type { HassioHassOSInfo } from "../../../data/hassio/host";
import { fetchHassioHassOsInfo } from "../../../data/hassio/host";
import { scanUSBDevices } from "../../../data/usb";
import { showOptionsFlowDialog } from "../../../dialogs/config-flow/show-dialog-options-flow";
import { showRestartDialog } from "../../../dialogs/restart/show-dialog-restart";
import "../../../layouts/hass-tabs-subpage";
import type { ECOption } from "../../../resources/echarts/echarts";
import { haStyle } from "../../../resources/styles";
import { DefaultPrimaryColor } from "../../../resources/theme/color/color.globals";
import type {
  HomeAssistant,
  HomeAssistantConfig,
  HomeAssistantUI,
  Route,
} from "../../../types";
import { hardwareBrandsUrl } from "../../../util/brands-url";
import { hardwareTabs } from "./ha-config-hardware";

const DATASAMPLES = 60;

const DATA_SET_CONFIG: SeriesOption = {
  type: "line",
  color: DefaultPrimaryColor,
  areaStyle: {
    color: DefaultPrimaryColor + "2B",
  },
  symbolSize: 0,
  lineStyle: {
    width: 1,
  },
  smooth: 0.25,
};

@customElement("ha-config-hardware-overview")
class HaConfigHardwareOverview extends LitElement {
  @property({ attribute: false }) public route!: Route;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HomeAssistant["config"]>({
    transformer: (value) => value?.config,
  })
  private _hassConfig!: HomeAssistant["config"];

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, boolean | undefined>({
    transformer: (value) => value?.themes?.darkMode,
  })
  private _darkMode?: boolean;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @state()
  @consume({ context: brandsAccessTokenContext, subscribe: true })
  // @ts-ignore re-render trigger only, its value is never read
  private _brandsAccessToken?: string;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  private _unsubs?: Promise<UnsubscribeFunc>[];

  private _subscribedConnection?: Connection;

  @state() private _error?: string;

  @state() private _OSData?: HassioHassOSInfo;

  @state() private _hardwareInfo?: HardwareInfo;

  @state() private _chartOptions?: ECOption;

  @state() private _systemStatusData?: SystemStatusStreamMessage;

  @state() private _configEntries?: Record<string, ConfigEntry>;

  private _memoryEntries: [number, number | null][] = [];

  private _cpuEntries: [number, number | null][] = [];

  public connectedCallback() {
    super.connectedCallback();
    this._subscribe();
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._unsubscribe();
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    if (changedProps.has("_connection")) {
      this._subscribe();
    }
  }

  private _subscribe() {
    const connection = this._connection?.connection;
    if (connection === this._subscribedConnection) {
      return;
    }
    this._unsubscribe();
    if (!connection || !this.isConnected) {
      return;
    }
    this._subscribedConnection = connection;
    const subs = [
      subscribeConfigEntries(
        connection,
        (messages) => {
          let fullUpdate = false;
          const newEntries: ConfigEntry[] = [];
          messages.forEach((message) => {
            if (message.type === null || message.type === "added") {
              newEntries.push(message.entry);
              if (message.type === null) {
                fullUpdate = true;
              }
            } else if (message.type === "removed") {
              if (this._configEntries) {
                delete this._configEntries[message.entry.entry_id];
              }
            } else if (message.type === "updated") {
              if (this._configEntries) {
                const newEntry = message.entry;
                this._configEntries[message.entry.entry_id] = newEntry;
              }
            }
          });
          if (!newEntries.length && !fullUpdate) {
            return;
          }
          const entries = [
            ...(fullUpdate ? [] : Object.values(this._configEntries || {})),
            ...newEntries,
          ];
          const configEntries: Record<string, ConfigEntry> = {};
          for (const entry of entries) {
            configEntries[entry.entry_id] = entry;
          }
          this._configEntries = configEntries;
        },
        { type: ["hardware"] }
      ),
    ];

    if (isComponentLoaded(this._hassConfig, "hardware")) {
      subs.push(
        connection.subscribeMessage<SystemStatusStreamMessage>(
          (message) => {
            // Only store the last 60 entries
            this._memoryEntries.shift();
            this._cpuEntries.shift();

            this._memoryEntries.push([
              new Date(message.timestamp).getTime(),
              message.memory_used_percent,
            ]);
            this._cpuEntries.push([
              new Date(message.timestamp).getTime(),
              message.cpu_percent,
            ]);

            this._systemStatusData = message;
          },
          {
            type: "hardware/subscribe_system_status",
          }
        )
      );
    }

    this._unsubs = subs;
  }

  private _unsubscribe() {
    this._unsubs?.forEach((unsub) => unsub.then((unsubFunc) => unsubFunc()));
    this._unsubs = undefined;
    this._subscribedConnection = undefined;
  }

  protected willUpdate(): void {
    if (!this.hasUpdated && !this._chartOptions) {
      this._chartOptions = {
        xAxis: {
          type: "time",
        },
        yAxis: {
          type: "value",
          min: 0,
          max: 100,
          splitLine: {
            show: true,
          },
          axisLabel: {
            formatter: (value: number) =>
              value + blankBeforePercent(this._i18n.locale) + "%",
          },
          axisLine: {
            show: false,
          },
          scale: true,
        },
        grid: {
          top: 10,
          bottom: 10,
          left: 10,
          right: 10,
          containLabel: true,
        },
        tooltip: {
          trigger: "axis",
          valueFormatter: (value) =>
            value + blankBeforePercent(this._i18n.locale) + "%",
        },
      };
    }
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    this._load();

    const date = new Date();
    // Force graph to start drawing from the right
    for (let i = 0; i < DATASAMPLES; i++) {
      const t = new Date(date);
      t.setSeconds(t.getSeconds() - 5 * (DATASAMPLES - i));
      this._memoryEntries.push([t.getTime(), null]);
      this._cpuEntries.push([t.getTime(), null]);
    }
  }

  protected render() {
    let boardId: string | undefined;
    let boardName: string | undefined;
    let imageURL: string | undefined;
    let documentationURL: string | undefined;
    let boardConfigEntries: ConfigEntry[] = [];

    const boardData = this._hardwareInfo?.hardware.find(
      (hw) => hw.board !== null
    );

    const dongles = this._hardwareInfo?.hardware.filter(
      (hw) =>
        hw.dongle !== null &&
        (!hw.config_entries?.length ||
          hw.config_entries.some(
            (entryId) =>
              this._configEntries?.[entryId] &&
              !this._configEntries[entryId].disabled_by
          ))
    );

    if (boardData) {
      boardConfigEntries = (boardData.config_entries ?? [])
        .map((id) => this._configEntries?.[id])
        .filter(
          (entry) => entry?.supports_options && !entry.disabled_by
        ) as ConfigEntry[];
      boardId = boardData.board!.hassio_board_id ?? undefined;
      boardName = boardData.name ?? undefined;
      documentationURL = sanitizeHttpUrl(boardData.url);
      imageURL = hardwareBrandsUrl(
        {
          category: "boards",
          manufacturer: boardData.board!.manufacturer,
          model: boardData.board!.model ?? undefined,
          darkOptimized: this._darkMode,
        },
        this._connection.hassUrl()
      );
    } else if (this._OSData?.board) {
      boardId = this._OSData.board;
      boardName = BOARD_NAMES[this._OSData.board];
    }

    return html`
      <hass-tabs-subpage
        back-path="/config/system"
        .route=${this.route}
        .tabs=${hardwareTabs(this._hassConfig)}
      >
        ${
          isComponentLoaded(this._hassConfig, "hassio")
            ? html`
                <ha-icon-button
                  slot="toolbar-icon"
                  .path=${mdiPower}
                  .label=${this._i18n.localize(
                    "ui.panel.config.hardware.restart_homeassistant"
                  )}
                  @click=${this._showRestartDialog}
                ></ha-icon-button>
              `
            : nothing
        }
        ${
          this._error
            ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
            : nothing
        }
        <div class="content">
          ${
            boardName || isComponentLoaded(this._hassConfig, "hassio")
              ? html`
                  <ha-card outlined>
                    <div class="card-content">
                      ${
                        imageURL
                          ? html`<img
                              alt=""
                              src=${imageURL}
                              crossorigin="anonymous"
                              referrerpolicy="no-referrer"
                            />`
                          : nothing
                      }
                      <div class="board-info">
                        <p class="primary-text">
                          ${
                            boardName ||
                            this._i18n.localize(
                              "ui.panel.config.hardware.generic_hardware"
                            )
                          }
                        </p>
                        ${
                          boardId
                            ? html`<p class="secondary-text">${boardId}</p>`
                            : nothing
                        }
                      </div>
                    </div>
                    ${
                      documentationURL
                        ? html`
                            <ha-list-nav
                              .ariaLabel=${this._i18n.localize(
                                "ui.panel.config.hardware.documentation"
                              )}
                            >
                              <ha-list-item-button
                                .href=${documentationURL}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <span slot="headline"
                                  >${this._i18n.localize(
                                    "ui.panel.config.hardware.documentation"
                                  )}</span
                                >
                                <span slot="supporting-text"
                                  >${this._i18n.localize(
                                    "ui.panel.config.hardware.documentation_description"
                                  )}</span
                                >
                                <ha-icon-next slot="end"></ha-icon-next>
                              </ha-list-item-button>
                            </ha-list-nav>
                          `
                        : nothing
                    }
                    ${
                      boardConfigEntries.length
                        ? html`<div class="card-actions">
                            <ha-button
                              .entry=${boardConfigEntries[0]}
                              @click=${this._openOptionsFlow}
                              appearance="plain"
                            >
                              ${this._i18n.localize(
                                "ui.panel.config.hardware.configure"
                              )}
                            </ha-button>
                          </div>`
                        : nothing
                    }
                  </ha-card>
                `
              : nothing
          }
          ${
            dongles?.length
              ? html`<ha-card outlined>
                  ${dongles.map((dongle) => {
                    const configEntry = (dongle.config_entries ?? [])
                      .map((id) => this._configEntries?.[id])
                      .filter(
                        (entry) => entry?.supports_options && !entry.disabled_by
                      )[0];
                    return html`<div class="row">
                      ${dongle.name}${
                        configEntry
                          ? html`<ha-button
                              .entry=${configEntry}
                              @click=${this._openOptionsFlow}
                              appearance="filled"
                            >
                              ${this._i18n.localize(
                                "ui.panel.config.hardware.configure"
                              )}
                            </ha-button>`
                          : nothing
                      }
                    </div>`;
                  })}
                </ha-card>`
              : nothing
          }
          ${
            isComponentLoaded(this._hassConfig, "hardware")
              ? html`<ha-card outlined>
                    <div class="header">
                      <div class="title">
                        ${this._i18n.localize(
                          "ui.panel.config.hardware.processor"
                        )}
                      </div>
                      <div class="value">
                        ${
                          this._systemStatusData
                            ? html`${
                                this._systemStatusData.cpu_percent
                              }${blankBeforePercent(this._i18n.locale)}%`
                            : "-"
                        }
                      </div>
                    </div>
                    <div class="card-content loading-container">
                      <ha-chart-base
                        .data=${this._getChartData(this._cpuEntries)}
                        .options=${this._chartOptions}
                      ></ha-chart-base>
                      ${
                        !this._systemStatusData
                          ? html` <ha-fade-in
                              delay="1000"
                              class="loading-overlay"
                            >
                              <ha-spinner size="large"></ha-spinner>
                            </ha-fade-in>`
                          : nothing
                      }
                    </div>
                  </ha-card>
                  <ha-card outlined>
                    <div class="header">
                      <div class="title">
                        ${this._i18n.localize("ui.panel.config.hardware.memory")}
                      </div>
                      <div class="value">
                        ${
                          this._systemStatusData
                            ? html`${round(
                                this._systemStatusData.memory_used_mb / 1024,
                                1
                              )}
                              GB /
                              ${round(
                                (this._systemStatusData.memory_used_mb +
                                  this._systemStatusData.memory_free_mb) /
                                  1024,
                                0
                              )}
                              GB`
                            : "-"
                        }
                      </div>
                    </div>
                    <div class="card-content loading-container">
                      <ha-chart-base
                        .data=${this._getChartData(this._memoryEntries)}
                        .options=${this._chartOptions}
                      ></ha-chart-base>
                      ${
                        !this._systemStatusData
                          ? html`
                              <ha-fade-in delay="1000" class="loading-overlay">
                                <ha-spinner size="large"></ha-spinner>
                              </ha-fade-in>
                            `
                          : nothing
                      }
                    </div>
                  </ha-card>`
              : nothing
          }
        </div>
      </hass-tabs-subpage>
    `;
  }

  private async _load() {
    if (isComponentLoaded(this._hassConfig, "usb")) {
      await scanUSBDevices(this._api.callWS);
    }

    const isHassioLoaded = isComponentLoaded(this._hassConfig, "hassio");
    try {
      if (isComponentLoaded(this._hassConfig, "hardware")) {
        this._hardwareInfo = await this._api.callWS({ type: "hardware/info" });
      }

      if (isHassioLoaded && !this._hardwareInfo?.hardware.length) {
        this._OSData = await fetchHassioHassOsInfo(this._api.callWS);
      }
    } catch (err: any) {
      this._error = extractApiErrorMessage(err);
    }
  }

  private async _openOptionsFlow(ev) {
    const entry = ev.currentTarget.entry;
    if (!entry) {
      return;
    }
    showOptionsFlowDialog(this, entry);
  }

  private async _showRestartDialog() {
    showRestartDialog(this);
  }

  private _getChartData = memoizeOne(
    (entries: [number, number | null][]): SeriesOption[] => [
      {
        ...DATA_SET_CONFIG,
        id: entries === this._cpuEntries ? "cpu" : "memory",
        name:
          entries === this._cpuEntries
            ? this._i18n.localize("ui.panel.config.hardware.processor")
            : this._i18n.localize("ui.panel.config.hardware.memory"),
        data: entries,
      } as SeriesOption,
    ]
  );

  static styles = [
    haStyle,
    css`
      .content {
        padding: 28px var(--ha-content-gutter) 0;
        max-width: var(--ha-content-width-narrow);
        margin: 0 auto;
      }
      ha-card {
        height: 100%;
        justify-content: space-between;
        flex-direction: column;
        display: flex;
        margin-bottom: 16px;
      }
      .card-content {
        display: flex;
        justify-content: space-between;
        flex-direction: column;
        padding: 16px;
      }

      .loading-container {
        position: relative;
      }

      .loading-overlay {
        position: absolute;
        top: 0;
        right: 0;
        bottom: 0;
        left: 0;
        background-color: rgba(var(--rgb-card-background-color), 0.75);
        display: flex;
        justify-content: center;
        align-items: center;
      }
      .card-content img {
        max-width: 300px;
        margin: auto;
      }
      .board-info {
        text-align: center;
      }
      .primary-text {
        font-size: var(--ha-font-size-l);
        margin: 0;
      }
      .secondary-text {
        font-size: var(--ha-font-size-m);
        margin-bottom: 0;
        color: var(--secondary-text-color);
      }

      .header {
        padding: 16px;
        display: flex;
        justify-content: space-between;
      }

      .header .title {
        color: var(--secondary-text-color);
        font-size: var(--ha-font-size-l);
      }

      .header .value {
        font-size: var(--ha-font-size-l);
      }
      .row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        height: 48px;
        padding: 8px 16px;
      }
      .card-actions {
        display: flex;
        justify-content: space-between;
      }

      ha-alert {
        --ha-alert-icon-size: 24px;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-hardware-overview": HaConfigHardwareOverview;
  }
}
