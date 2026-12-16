import {
  mdiAlertCircle,
  mdiCheckCircle,
  mdiInformation,
  mdiAlert,
} from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { HassEntityStates } from "home-assistant-js-websocket";
import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { formatDateTime } from "../../../common/datetime/format_date_time";
import { consume } from "../../../common/decorators/consume";
import { consumeEntityStates } from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import { sanitizeHttpUrl } from "../../../common/url/sanitize-http-url";
import "../../../components/ha-alert";
import "../../../components/ha-button";
import "../../../components/ha-dialog";
import "../../../components/ha-dialog-footer";
import "../../../components/ha-spinner";
import "../../../components/ha-svg-icon";
import "../../../components/item/ha-list-item-base";
import "../../../components/list/ha-list-base";
import type { ConfigEntry } from "../../../data/config_entries";
import { fetchConfigFlowInProgress } from "../../../data/config_flow";
import {
  apiContext,
  configContext,
  configEntriesContext,
  connectionContext,
  internationalizationContext,
} from "../../../data/context";
import type {
  ConfigEntryHealth,
  HealthStatus,
} from "../../../data/config_entry_health";
import { computeConfigEntryHealth } from "../../../data/config_entry_health";
import {
  domainToName,
  fetchIntegrationSetups,
} from "../../../data/integration";
import type { DataEntryFlowProgress } from "../../../data/data_entry_flow";
import type { IntegrationSetup } from "../../../data/integration";
import type { RepairsIssue } from "../../../data/repairs";
import { fetchRepairsIssues } from "../../../data/repairs";
import type { LoggedError } from "../../../data/system_log";
import { fetchSystemLog } from "../../../data/system_log";
import type {
  SystemCheckValue,
  SystemHealthInfo,
} from "../../../data/system_health";
import { subscribeSystemHealthInfo } from "../../../data/system_health";
import { DialogMixin } from "../../../dialogs/dialog-mixin";
import { haStyleDialog } from "../../../resources/styles";
import { renderConfigEntryError } from "./render-config-entry-error";
import type { ConfigEntryHealthDialogParams } from "./show-dialog-config-entry-health";

const STATUS_ICONS: Record<HealthStatus, string> = {
  ok: mdiCheckCircle,
  warning: mdiAlert,
  error: mdiAlertCircle,
  info: mdiInformation,
};

const MAX_LISTED = 5;

interface HealthData {
  issues: RepairsIssue[];
  log: LoggedError[];
  flows: DataEntryFlowProgress[];
  setups: IntegrationSetup[];
}

@customElement("dialog-config-entry-health")
class DialogConfigEntryHealth extends DialogMixin<ConfigEntryHealthDialogParams>(
  LitElement
) {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  // State, so dates follow a change of the time zone.
  @state()
  @consume({ context: configContext, subscribe: true })
  private _config!: ContextType<typeof configContext>;

  // Read by the @consumeEntityStates decorator below.
  @state() protected _entityIds: string[] = [];

  // Only this entry's entities, so availability stays live while open.
  @state()
  @consumeEntityStates({ entityIdPath: ["_entityIds"] })
  private _states: HassEntityStates = {};

  // params.entry is a snapshot; updates replace the entry object.
  @state()
  @consume({ context: configEntriesContext, subscribe: true })
  @transform<ConfigEntry[], ConfigEntry | undefined>({
    transformer: function (this: DialogConfigEntryHealth, entries) {
      return entries?.find(
        (entry) => entry.entry_id === this.params?.entry.entry_id
      );
    },
  })
  private _entry?: ConfigEntry;

  @state() private _data?: HealthData;

  @state() private _error?: string;

  // The checks the integration reports to system health, if it has any.
  @state() private _systemHealth?: Record<string, SystemCheckValue>;

  private _systemHealthUnsub?: Promise<() => Promise<void>>;

  private _computeHealth = memoizeOne(
    (
      entry: ConfigEntry,
      entities: ConfigEntryHealthDialogParams["entities"],
      loggers: string[] | undefined,
      states: HassEntityStates,
      data: HealthData
    ) =>
      computeConfigEntryHealth(
        entry,
        entities,
        states,
        data.issues,
        data.log,
        data.flows,
        data.setups,
        loggers
      )
  );

  connectedCallback() {
    super.connectedCallback();
    this._entityIds = this.params!.entities.map((entity) => entity.entity_id);
    this._load();
    this._subscribeSystemHealth();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._systemHealthUnsub?.then((unsub) => unsub());
    this._systemHealthUnsub = undefined;
  }

  private _subscribeSystemHealth(): void {
    if (!isComponentLoaded(this._config.config, "system_health")) {
      return;
    }
    const domain = this.params!.entry.domain;
    // The whole category, like the System information dialog, so the labels
    // are loaded again when the language changes.
    this._i18n.loadBackendTranslation("system_health");
    this._systemHealthUnsub = subscribeSystemHealthInfo(
      this._connection.connection,
      (info: SystemHealthInfo | undefined) => {
        // Undefined marks the end of the updates, keep what was received.
        if (info) {
          this._systemHealth = info[domain]?.info;
        }
      }
    );
  }

  private async _load(): Promise<void> {
    try {
      const [{ issues }, log, flows, setups] = await Promise.all([
        fetchRepairsIssues(this._connection.connection),
        fetchSystemLog(this._api.callWS),
        fetchConfigFlowInProgress(this._connection.connection),
        fetchIntegrationSetups(this._api.callWS),
      ]);
      this._data = { issues, log, flows, setups };
    } catch (err: any) {
      // WebSocket errors nest their message.
      this._error =
        err?.error?.message ||
        err?.message ||
        this._i18n.localize(
          "ui.panel.config.integrations.config_entry.health.load_failed"
        );
    }
  }

  protected render() {
    if (!this.params) {
      return nothing;
    }
    return html`
      <ha-dialog
        open
        header-title=${this._i18n.localize(
          "ui.panel.config.integrations.config_entry.health.title",
          { title: this._currentEntry.title }
        )}
      >
        ${
          this._error
            ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
            : this._data
              ? this._renderHealth(
                  this._computeHealth(
                    this._currentEntry,
                    this.params.entities,
                    this.params.manifest?.loggers,
                    this._states,
                    this._data
                  )
                )
              : html`<ha-spinner></ha-spinner>`
        }
        <ha-dialog-footer slot="footer">
          <ha-button slot="primaryAction" @click=${this.closeDialog}>
            ${this._i18n.localize("ui.common.close")}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private get _currentEntry(): ConfigEntry {
    return this._entry ?? this.params!.entry;
  }

  private _renderHealth(health: ConfigEntryHealth) {
    const entry = this._currentEntry;
    const key = "ui.panel.config.integrations.config_entry.health";
    // Repairs and log lines are only known per integration, not per entry.
    const integration = domainToName(this._i18n.localize, entry.domain);
    const entityName = (entityId: string) =>
      this._states[entityId]?.attributes.friendly_name ?? entityId;
    const more = (count: number) =>
      count > MAX_LISTED
        ? html`<li>
            ${this._i18n.localize(`${key}.and_more`, {
              count: count - MAX_LISTED,
            })}
          </li>`
        : nothing;

    return html`
      <ha-alert
        .alertType=${
          health.status === "ok"
            ? "success"
            : health.status === "error"
              ? "error"
              : "warning"
        }
      >
        ${this._i18n.localize(`${key}.summary.${health.status}`)}
      </ha-alert>
      <ha-list-base>
        ${this._row(
          health.state,
          this._i18n.localize(
            entry.disabled_by && entry.state !== "failed_unload"
              ? `${key}.disabled`
              : `ui.panel.config.integrations.config_entry.state.${entry.state}`
          ),
          entry.state === "failed_unload"
            ? html`<p>
                ${this._i18n.localize(
                  "ui.panel.config.integrations.config_entry.disable_restart_confirm"
                )}
              </p>`
            : health.state === "warning" || health.state === "error"
              ? html`<p>${renderConfigEntryError(this._i18n, entry)}</p>`
              : nothing
        )}
        ${
          health.flows.flows.length
            ? this._row(
                health.flows.status,
                this._i18n.localize(`${key}.flows`),
                html`<a href="/config/integrations/dashboard">
                  ${this._i18n.localize(`${key}.flows_link`)}
                </a>`
              )
            : nothing
        }
        ${
          health.entities.total
            ? this._row(
                health.entities.status,
                this._i18n.localize(`${key}.entities`, {
                  available:
                    health.entities.total - health.entities.unavailable.length,
                  total: health.entities.total,
                }),
                health.entities.unavailable.length
                  ? html`<ul>
                        ${health.entities.unavailable
                          .slice(0, MAX_LISTED)
                          .map(
                            (item) =>
                              html`<li>${entityName(item.entity_id)}</li>`
                          )}
                        ${more(health.entities.unavailable.length)}
                      </ul>
                      <a
                        href=${`/config/entities?historyBack=1&config_entry=${entry.entry_id}`}
                      >
                        ${this._i18n.localize(`${key}.entities_link`)}
                      </a>`
                  : nothing
              )
            : nothing
        }
        ${this._row(
          health.repairs.status,
          this._i18n.localize(`${key}.repairs`, {
            count: health.repairs.issues.length,
            integration,
          }),
          health.repairs.issues.length
            ? html`<a href="/config/repairs">
                ${this._i18n.localize(`${key}.repairs_link`)}
              </a>`
            : nothing
        )}
        ${this._row(
          health.logs.status,
          this._i18n.localize(`${key}.logs`, {
            errors: health.logs.errors,
            warnings: health.logs.warnings,
            integration,
          }),
          health.logs.errors || health.logs.warnings
            ? html`<a
                href=${`/config/logs?integration=${encodeURIComponent(entry.domain)}`}
              >
                ${this._i18n.localize(`${key}.logs_link`)}
              </a>`
            : nothing
        )}
        ${this._renderSystemHealth(integration)}
        ${
          health.setupSeconds !== undefined
            ? this._row(
                "info",
                health.setupSeconds < 0.1
                  ? this._i18n.localize(`${key}.setup_time_fast`, {
                      integration,
                    })
                  : this._i18n.localize(`${key}.setup_time`, {
                      integration,
                      seconds: health.setupSeconds.toFixed(1),
                    })
              )
            : nothing
        }
      </ha-list-base>
    `;
  }

  private _renderSystemHealth(integration: string) {
    const checks = this._systemHealth;
    if (!checks || !Object.keys(checks).length) {
      return nothing;
    }
    const domain = this._currentEntry.domain;
    const failed = Object.values(checks).some(
      (value) =>
        value !== null && typeof value === "object" && value.type === "failed"
    );
    return this._row(
      failed ? "warning" : "info",
      this._i18n.localize(
        "ui.panel.config.integrations.config_entry.health.system_health",
        { integration }
      ),
      html`<dl class="system-health">
        ${Object.entries(checks).map(
          ([key, value]) => html`
            <dt>
              ${
                this._i18n.localize(
                  `component.${domain}.system_health.info.${key}`
                ) || key
              }
            </dt>
            <dd>${this._renderSystemHealthValue(value)}</dd>
          `
        )}
      </dl>`
    );
  }

  private _renderSystemHealthValue(value: SystemCheckValue) {
    if (value === null || typeof value !== "object") {
      return String(value);
    }
    if (value.type === "pending") {
      return html`<ha-spinner size="tiny"></ha-spinner>`;
    }
    if (value.type === "date") {
      return formatDateTime(
        new Date(value.value),
        this._i18n.locale,
        this._config.config
      );
    }
    const moreInfoUrl = sanitizeHttpUrl(value.more_info);
    return html`<span class="error">${value.error}</span>${
        moreInfoUrl
          ? html` –
              <a href=${moreInfoUrl} target="_blank" rel="noreferrer noopener">
                ${this._i18n.localize(
                  "ui.panel.config.info.system_health.more_info"
                )}
              </a>`
          : nothing
      }`;
  }

  private _row(
    status: HealthStatus,
    text: string,
    details: TemplateResult | typeof nothing = nothing
  ) {
    return html`<ha-list-item-base>
      <ha-svg-icon
        slot="start"
        class=${status}
        .path=${STATUS_ICONS[status]}
      ></ha-svg-icon>
      <span slot="headline">${text}</span>
      ${
        details === nothing
          ? nothing
          : html`<div slot="supporting-text">${details}</div>`
      }
    </ha-list-item-base>`;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleDialog,
      css`
        /* Only the spinner shown while the dialog loads. */
        ha-dialog > ha-spinner {
          display: block;
          margin: var(--ha-space-6) auto;
        }
        ha-list-base {
          margin-top: var(--ha-space-2);
        }
        /* Row items keep text on one line; errors and counts need to wrap. */
        [slot="headline"],
        [slot="supporting-text"] {
          white-space: normal;
        }
        [slot="supporting-text"] p,
        [slot="supporting-text"] ul {
          margin: 0;
        }
        [slot="supporting-text"] ul {
          padding-inline-start: var(--ha-space-5);
        }
        a {
          color: var(--primary-color);
        }
        ha-svg-icon {
          flex-shrink: 0;
        }
        ha-svg-icon.ok {
          color: var(--success-color);
        }
        ha-svg-icon.warning {
          color: var(--warning-color);
        }
        ha-svg-icon.error {
          color: var(--error-color);
        }
        ha-svg-icon.info {
          color: var(--secondary-text-color);
        }
        .system-health {
          display: grid;
          /* Labels take at most half the row, so long ones wrap on phones. */
          grid-template-columns: fit-content(50%) minmax(0, 1fr);
          gap: var(--ha-space-1) var(--ha-space-4);
          margin: 0;
        }
        .system-health dt,
        .system-health dd {
          margin: 0;
          overflow-wrap: anywhere;
        }
        .system-health .error {
          color: var(--error-color);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-config-entry-health": DialogConfigEntryHealth;
  }
}
