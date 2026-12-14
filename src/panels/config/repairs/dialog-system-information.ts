import type { ContextType } from "@lit/context";
import type {
  Connection,
  HassConfig,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { formatDateTime } from "../../../common/datetime/format_date_time";
import { consume } from "../../../common/decorators/consume";
import { transform } from "../../../common/decorators/transform";
import { fireEvent } from "../../../common/dom/fire_event";
import { sanitizeHttpUrl } from "../../../common/url/sanitize-http-url";
import { sanitizeNavigationPath } from "../../../common/url/sanitize-navigation-path";
import { copyToClipboard } from "../../../common/util/copy-clipboard";
import { subscribePollingCollection } from "../../../common/util/subscribe-polling";
import "../../../components/ha-alert";
import "../../../components/ha-button";
import "../../../components/ha-dialog";
import "../../../components/ha-dialog-footer";
import "../../../components/ha-metric";
import "../../../components/ha-spinner";
import {
  apiContext,
  configContext,
  connectionContext,
  internationalizationContext,
} from "../../../data/context";
import type { HassioStats } from "../../../data/hassio/common";
import { fetchHassioStats } from "../../../data/hassio/common";
import type { HassioResolution } from "../../../data/hassio/resolution";
import { fetchHassioResolution } from "../../../data/hassio/resolution";
import { domainToName } from "../../../data/integration";
import type {
  SystemCheckValueObject,
  SystemHealthInfo,
} from "../../../data/system_health";
import { subscribeSystemHealthInfo } from "../../../data/system_health";
import { showAlertDialog } from "../../../dialogs/generic/show-dialog-box";
import { haStyleDialog } from "../../../resources/styles";
import type { HomeAssistantConfig } from "../../../types";
import { documentationUrlForVersion } from "../../../util/documentation-url";
import { showToast } from "../../../util/toast";

const sortKeys = (a: string, b: string) => {
  if (a === "homeassistant") {
    return -1;
  }
  if (b === "homeassistant") {
    return 1;
  }
  if (a < b) {
    return -1;
  }
  if (b < a) {
    return 1;
  }
  return 0;
};

export const UNSUPPORTED_REASON_URL = {};
export const UNHEALTHY_REASON_URL = {
  privileged: "/more-info/unsupported/privileged",
};

@customElement("dialog-system-information")
class DialogSystemInformation extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig | undefined>({
    transformer: (value) => value?.config ?? undefined,
  })
  private _hassConfig?: HassConfig;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  private _connection?: ContextType<typeof connectionContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _systemInfo?: SystemHealthInfo;

  @state() private _resolutionInfo?: HassioResolution;

  @state() private _supervisorStats?: HassioStats;

  @state() private _coreStats?: HassioStats;

  @state() private _open = false;

  private _systemHealthSubscription?: Promise<UnsubscribeFunc>;

  private _hassIOSubscription?: UnsubscribeFunc;

  private _subscribed = false;

  public showDialog(): void {
    this._open = true;
  }

  public closeDialog() {
    this._open = false;
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._unsubscribe();
  }

  private _dialogClosed(): void {
    this._open = false;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (!this._open) {
      if (changedProps.has("_open")) {
        this._unsubscribe();
        this._clearData();
      }
      return;
    }
    if (changedProps.has("_open")) {
      this._i18n.loadBackendTranslation("system_health");
    }
    const ready = !!this._connection?.connected && !!this._hassConfig;
    if (ready && !this._subscribed) {
      this._subscribe(this._connection!.connection, this._hassConfig!);
    } else if (!ready && this._subscribed) {
      this._unsubscribe();
    }
  }

  private _subscribe(connection: Connection, config: HassConfig): void {
    this._subscribed = true;
    if (isComponentLoaded(config, "system_health")) {
      this._systemHealthSubscription = subscribeSystemHealthInfo(
        connection,
        (info) => {
          if (!info) {
            this._systemHealthSubscription = undefined;
          } else {
            this._systemInfo = info;
          }
        }
      );
    }

    if (isComponentLoaded(config, "hassio")) {
      const callWS = this._api.callWS;
      this._hassIOSubscription = subscribePollingCollection(async () => {
        this._supervisorStats = await fetchHassioStats(callWS, "supervisor");
        this._coreStats = await fetchHassioStats(callWS, "core");
      }, 10000);

      fetchHassioResolution(callWS).then((data) => {
        this._resolutionInfo = data;
      });
    }
  }

  private _unsubscribe() {
    this._subscribed = false;
    this._systemHealthSubscription?.then((unsubFunc) => unsubFunc());
    this._systemHealthSubscription = undefined;
    this._hassIOSubscription?.();
    this._hassIOSubscription = undefined;
  }

  private _clearData() {
    this._systemInfo = undefined;
    this._resolutionInfo = undefined;
    this._coreStats = undefined;
    this._supervisorStats = undefined;
  }

  protected render() {
    if (!this._open) {
      return nothing;
    }

    const sections = this._getSections();

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${this._i18n.localize(
          "ui.panel.config.repairs.system_information"
        )}
        @closed=${this._dialogClosed}
      >
        <div>
          ${
            this._resolutionInfo
              ? html`${
                  this._resolutionInfo.unhealthy.length
                    ? html`<ha-alert alert-type="error">
                        ${this._i18n.localize("ui.dialogs.unhealthy.title")}
                        <ha-button
                          appearance="plain"
                          size="s"
                          variant="danger"
                          slot="action"
                          @click=${this._unhealthyDialog}
                        >
                          ${this._i18n.localize("ui.panel.config.common.learn_more")}
                        </ha-button></ha-alert
                      >`
                    : ""
                }
                ${
                  this._resolutionInfo.unsupported.length
                    ? html`<ha-alert alert-type="warning">
                        ${this._i18n.localize("ui.dialogs.unsupported.title")}
                        <ha-button
                          appearance="plain"
                          size="s"
                          variant="warning"
                          slot="action"
                          @click=${this._unsupportedDialog}
                        >
                          ${this._i18n.localize("ui.panel.config.common.learn_more")}
                        </ha-button>
                      </ha-alert>`
                    : ""
                } `
              : ""
          }

          <div>${sections}</div>

          ${
            !this._coreStats && !this._supervisorStats
              ? ""
              : html`
                  <div>
                    ${
                      this._coreStats
                        ? html`
                            <h3>
                              ${this._i18n.localize(
                                "ui.panel.config.system_health.core_stats"
                              )}
                            </h3>
                            <ha-metric
                              .heading=${this._i18n.localize(
                                "ui.panel.config.system_health.cpu_usage"
                              )}
                              .value=${this._coreStats.cpu_percent ?? 0}
                            ></ha-metric>
                            <ha-metric
                              .heading=${this._i18n.localize(
                                "ui.panel.config.system_health.ram_usage"
                              )}
                              .value=${this._coreStats.memory_percent}
                            ></ha-metric>
                          `
                        : ""
                    }
                    ${
                      this._supervisorStats
                        ? html`
                            <h3>
                              ${this._i18n.localize(
                                "ui.panel.config.system_health.supervisor_stats"
                              )}
                            </h3>
                            <ha-metric
                              .heading=${this._i18n.localize(
                                "ui.panel.config.system_health.cpu_usage"
                              )}
                              .value=${this._supervisorStats.cpu_percent ?? 0}
                            ></ha-metric>
                            <ha-metric
                              .heading=${this._i18n.localize(
                                "ui.panel.config.system_health.ram_usage"
                              )}
                              .value=${this._supervisorStats.memory_percent}
                            ></ha-metric>
                          `
                        : ""
                    }
                  </div>
                `
          }
        </div>
        <ha-dialog-footer slot="footer">
          <ha-button slot="primaryAction" @click=${this._copyInfo}>
            ${this._i18n.localize("ui.panel.config.repairs.copy")}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private async _unsupportedDialog(): Promise<void> {
    await showAlertDialog(this, {
      title: this._i18n.localize("ui.dialogs.unsupported.title"),
      text: html`${this._i18n.localize("ui.dialogs.unsupported.description")}
        <br /><br />
        <ul>
          ${this._resolutionInfo!.unsupported.map(
            (reason) => html`
              <li>
                <a
                  href=${documentationUrlForVersion(
                    this._hassConfig!.version,
                    UNSUPPORTED_REASON_URL[reason] ||
                      `/more-info/unsupported/${reason}`
                  )}
                  target="_blank"
                  rel="noreferrer"
                >
                  ${
                    this._i18n.localize(
                      `ui.dialogs.unsupported.reasons.${reason}`
                    ) || reason
                  }
                </a>
              </li>
            `
          )}
        </ul>`,
    });
  }

  private async _unhealthyDialog(): Promise<void> {
    await showAlertDialog(this, {
      title: this._i18n.localize("ui.dialogs.unhealthy.title"),
      text: html`${this._i18n.localize("ui.dialogs.unhealthy.description")}
        <br /><br />
        <ul>
          ${this._resolutionInfo!.unhealthy.map(
            (reason) => html`
              <li>
                <a
                  href=${documentationUrlForVersion(
                    this._hassConfig!.version,
                    UNHEALTHY_REASON_URL[reason] ||
                      `/more-info/unhealthy/${reason}`
                  )}
                  target="_blank"
                  rel="noreferrer"
                >
                  ${
                    this._i18n.localize(
                      `ui.dialogs.unhealthy.reasons.${reason}`
                    ) || reason
                  }
                </a>
              </li>
            `
          )}
        </ul>`,
    });
  }

  private _getSections(): TemplateResult[] {
    const sections: TemplateResult[] = [];

    if (!this._systemInfo) {
      sections.push(html`
        <div class="loading-container">
          <ha-spinner></ha-spinner>
        </div>
      `);
    } else {
      const domains = Object.keys(this._systemInfo).sort(sortKeys);
      for (const domain of domains) {
        const domainInfo = this._systemInfo[domain]!;
        const keys: TemplateResult[] = [];

        for (const key of Object.keys(domainInfo.info)) {
          const infoValue = domainInfo.info[key];
          let value: unknown;

          if (infoValue && typeof infoValue === "object") {
            const info = infoValue as SystemCheckValueObject;

            if (info.type === "pending") {
              value = html` <ha-spinner size="small"></ha-spinner> `;
            } else if (info.type === "failed") {
              const moreInfoUrl = sanitizeHttpUrl(info.more_info);
              value = html`
                <span class="error">${info.error}</span>${
                  !moreInfoUrl
                    ? ""
                    : html`
                        –
                        <a
                          href=${moreInfoUrl}
                          target="_blank"
                          rel="noreferrer noopener"
                        >
                          ${this._i18n.localize(
                            "ui.panel.config.info.system_health.more_info"
                          )}
                        </a>
                      `
                }
              `;
            } else if (info.type === "date") {
              value = formatDateTime(
                new Date(info.value),
                this._i18n.locale,
                this._hassConfig!
              );
            }
          } else {
            value = infoValue;
          }

          keys.push(html`
            <tr>
              <td>
                ${
                  this._i18n.localize(
                    `component.${domain}.system_health.info.${key}`
                  ) || key
                }
              </td>
              <td>${value}</td>
            </tr>
          `);
        }
        if (domain !== "homeassistant") {
          // No target, so an in-app path is also a valid destination here
          const manageUrl =
            sanitizeHttpUrl(domainInfo.manage_url) ??
            sanitizeNavigationPath(domainInfo.manage_url);
          sections.push(html`
            <div class="card-header">
              <h3>${domainToName(this._i18n.localize, domain)}</h3>
              ${
                !manageUrl
                  ? ""
                  : html`
                      <ha-button
                        appearance="plain"
                        size="s"
                        class="manage"
                        href=${manageUrl}
                      >
                        ${this._i18n.localize(
                          "ui.panel.config.info.system_health.manage"
                        )}
                      </ha-button>
                    `
              }
            </div>
          `);
        }
        sections.push(html`
          <table>
            ${keys}
          </table>
        `);
      }
    }
    return sections;
  }

  private async _copyInfo(): Promise<void> {
    let haContent: string | undefined;
    const domainParts: string[] = [];

    for (const domain of Object.keys(this._systemInfo!).sort(sortKeys)) {
      const domainInfo = this._systemInfo![domain]!;
      let first = true;
      const parts = [
        `${
          domain !== "homeassistant"
            ? `<details><summary>${domainToName(
                this._i18n.localize,
                domain
              )}</summary>\n`
            : ""
        }`,
      ];

      for (const key of Object.keys(domainInfo.info)) {
        const infoValue = domainInfo.info[key];
        let value: unknown;

        if (infoValue && typeof infoValue === "object") {
          const info = infoValue as SystemCheckValueObject;

          if (info.type === "pending") {
            value = "pending";
          } else if (info.type === "failed") {
            value = `failed to load: ${info.error}`;
          } else if (info.type === "date") {
            value = formatDateTime(
              new Date(info.value),
              this._i18n.locale,
              this._hassConfig!
            );
          }
        } else {
          value = infoValue;
        }
        if (first) {
          parts.push(`${key} | ${value}\n-- | --`);
          first = false;
        } else {
          parts.push(`${key} | ${value}`);
        }
      }

      if (domain === "homeassistant") {
        haContent = parts.join("\n");
      } else {
        domainParts.push(parts.join("\n"));
        if (domain !== "homeassistant") {
          domainParts.push("</details>");
        }
      }
    }

    await copyToClipboard(
      `${"## "}System Information\n${haContent}\n\n${domainParts.join("\n\n")}`
    );

    showToast(this, {
      message: this._i18n.localize("ui.common.copied_clipboard"),
    });
  }

  static styles: CSSResultGroup = [
    haStyleDialog,
    css`
      ha-alert {
        margin-bottom: 16px;
        display: block;
      }
      table {
        width: 100%;
      }

      td:first-child {
        width: 45%;
      }

      td:last-child {
        direction: ltr;
      }

      .loading-container {
        display: flex;
        align-items: center;
        justify-content: center;
      }

      .card-header {
        justify-content: space-between;
        display: flex;
        align-items: center;
      }

      .error {
        color: var(--error-color);
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-system-information": DialogSystemInformation;
  }
}
