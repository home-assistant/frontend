import { mdiCog, mdiDelete, mdiHarddisk, mdiNas } from "@mdi/js";
import { css, html, LitElement, nothing, type TemplateResult } from "lit";
import { customElement, property, state } from "lit/decorators";
import { join } from "lit/directives/join";
import memoizeOne from "memoize-one";
import { consume } from "../../../../../common/decorators/consume";
import { consumeLocalize } from "../../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../../common/decorators/transform";
import { fireEvent } from "../../../../../common/dom/fire_event";
import { computeDomain } from "../../../../../common/entity/compute_domain";
import { navigate } from "../../../../../common/navigate";
import type { LocalizeFunc } from "../../../../../common/translations/localize";
import "../../../../../components/ha-icon-button";
import "../../../../../components/ha-svg-icon";
import "../../../../../components/ha-switch";
import "../../../../../components/item/ha-list-item-base";
import "../../../../../components/list/ha-list-base";
import type {
  BackupAgent,
  BackupAgentsConfig,
} from "../../../../../data/backup";
import {
  CLOUD_AGENT,
  computeBackupAgentName,
  isLocalAgent,
  isNetworkMountAgent,
} from "../../../../../data/backup";
import type { CloudStatus } from "../../../../../data/cloud";
import {
  brandsAccessTokenContext,
  configContext,
  uiContext,
} from "../../../../../data/context";
import type {
  HomeAssistantConfig,
  HomeAssistantUI,
} from "../../../../../types";
import { brandsUrl } from "../../../../../util/brands-url";

const DEFAULT_AGENTS = [];

@customElement("ha-backup-config-agents")
class HaBackupConfigAgents extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, boolean | undefined>({
    transformer: ({ themes }) => themes?.darkMode,
  })
  private _darkMode?: boolean;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, string>({
    transformer: ({ auth }) => auth.data.hassUrl,
  })
  private _hassUrl!: string;

  @state()
  @consume({ context: brandsAccessTokenContext, subscribe: true })
  // @ts-ignore re-render trigger only, its value is never read
  private _brandsAccessToken?: string;

  @property({ attribute: false }) public cloudStatus?: CloudStatus;

  @property({ attribute: false }) public agents: BackupAgent[] = [];

  @property({ attribute: false }) public agentsConfig?: BackupAgentsConfig;

  @property({ type: Boolean, attribute: "show-settings" }) public showSettings =
    false;

  @state() private value?: string[];

  private get _value() {
    return this.value ?? DEFAULT_AGENTS;
  }

  private _description(agentId: string) {
    if (agentId === CLOUD_AGENT) {
      if (
        this.cloudStatus?.logged_in &&
        !this.cloudStatus.active_subscription
      ) {
        return this._localize(
          "ui.panel.config.backup.agents.cloud_agent_no_subcription"
        );
      }

      return this._localize(
        "ui.panel.config.backup.agents.cloud_agent_description"
      );
    }

    const texts: (TemplateResult | string)[] = [];

    if (isNetworkMountAgent(agentId)) {
      texts.push(
        this._localize(
          "ui.panel.config.backup.agents.network_mount_agent_description"
        )
      );
    }

    const encryptionTurnedOff =
      this.agentsConfig?.[agentId]?.protected === false;

    if (encryptionTurnedOff) {
      texts.push(
        html`<div class="unencrypted-warning">
          <span class="dot warning"></span>
          <span>
            ${this._localize(
              "ui.panel.config.backup.agents.encryption_turned_off"
            )}
          </span>
        </div>`
      );
    }

    const retention = this.agentsConfig?.[agentId]?.retention;

    if (retention && !this._value.includes(agentId)) {
      texts.push(
        this._localize("ui.panel.config.backup.agents.retention_inactive")
      );
    } else if (retention) {
      if (retention.copies === null && retention.days === null) {
        texts.push(
          this._localize("ui.panel.config.backup.agents.retention_all")
        );
      } else {
        texts.push(
          this._localize(
            `ui.panel.config.backup.agents.retention_${retention.copies ? "backups" : "days"}`,
            {
              count: retention.copies || retention.days,
            }
          )
        );
      }
    }
    return join(texts, html`<span class="separator"> · </span>`);
  }

  private _availableAgents = memoizeOne(
    (agents: BackupAgent[], cloudStatus?: CloudStatus) =>
      agents.filter(
        (agent) => agent.agent_id !== CLOUD_AGENT || cloudStatus?.logged_in
      )
  );

  private _unavailableAgents = memoizeOne(
    (
      agents: BackupAgent[],
      selectedAgentIds: string[],
      cloudStatus?: CloudStatus
    ) => {
      const availableAgentIds = this._availableAgents(agents, cloudStatus).map(
        (agent) => agent.agent_id
      );

      return selectedAgentIds
        .filter((agent) => !availableAgentIds.includes(agent))
        .map<BackupAgent>((id) => ({
          agent_id: id,
          name: id.split(".")[1] || id, // Use the id as name as it is not available in the list
        }));
    }
  );

  private _renderAgentIcon(agentId: string) {
    if (isLocalAgent(agentId)) {
      return html`
        <ha-svg-icon .path=${mdiHarddisk} slot="start"></ha-svg-icon>
      `;
    }

    if (isNetworkMountAgent(agentId)) {
      return html`<ha-svg-icon .path=${mdiNas} slot="start"></ha-svg-icon>`;
    }

    const domain = computeDomain(agentId);

    return html`
      <img
        .src=${brandsUrl(
          {
            domain,
            type: "icon",
            darkOptimized: this._darkMode,
          },
          this._hassUrl
        )}
        crossorigin="anonymous"
        referrerpolicy="no-referrer"
        alt=""
        slot="start"
      />
    `;
  }

  protected render() {
    const availableAgents = this._availableAgents(
      this.agents,
      this.cloudStatus
    );
    const unavailableAgents = this._unavailableAgents(
      this.agents,
      this._value,
      this.cloudStatus
    );

    const allAgents = [...availableAgents, ...unavailableAgents];

    return html`
      ${
        allAgents.length > 0
          ? html`
              <ha-list-base>
                ${availableAgents.map((agent) => {
                  const agentId = agent.agent_id;
                  const name = computeBackupAgentName(
                    this._localize,
                    agentId,
                    allAgents
                  );
                  const description = this._description(agentId);
                  const noCloudSubscription =
                    agentId === CLOUD_AGENT &&
                    this.cloudStatus?.logged_in &&
                    !this.cloudStatus.active_subscription;

                  return html`
                    <ha-list-item-base wrap-headline wrap-supporting-text>
                      ${this._renderAgentIcon(agentId)}
                      <div slot="headline" class="name">${name}</div>
                      ${
                        description
                          ? html`<div slot="supporting-text">
                              ${description}
                            </div>`
                          : nothing
                      }
                      ${
                        this.showSettings
                          ? html`
                              <ha-icon-button
                                id=${agentId}
                                slot="end"
                                path=${mdiCog}
                                .label=${this._localize(
                                  "ui.panel.config.backup.agents.location_settings"
                                )}
                                @click=${this._showAgentSettings}
                              ></ha-icon-button>
                            `
                          : nothing
                      }
                      <ha-switch
                        slot="end"
                        id=${agentId}
                        .accessibleLabel=${name}
                        .checked=${this._value.includes(agentId)}
                        .disabled=${
                          noCloudSubscription && !this._value.includes(agentId)
                        }
                        @change=${this._agentToggled}
                      ></ha-switch>
                    </ha-list-item-base>
                  `;
                })}
                ${
                  unavailableAgents.length > 0 && this.showSettings
                    ? html`
                        <p class="heading">
                          ${this._localize(
                            "ui.panel.config.backup.agents.unavailable_agents"
                          )}
                        </p>
                        ${unavailableAgents.map((agent) => {
                          const agentId = agent.agent_id;
                          const name = computeBackupAgentName(
                            this._localize,
                            agentId,
                            allAgents
                          );

                          return html`
                            <ha-list-item-base wrap-headline>
                              ${this._renderAgentIcon(agentId)}
                              <div slot="headline" class="name">${name}</div>
                              <ha-icon-button
                                id=${agentId}
                                slot="end"
                                path=${mdiDelete}
                                .label=${this._localize("ui.common.remove")}
                                @click=${this._deleteAgent}
                              ></ha-icon-button>
                            </ha-list-item-base>
                          `;
                        })}
                      `
                    : nothing
                }
              </ha-list-base>
            `
          : html`
              <p>
                ${this._localize("ui.panel.config.backup.agents.no_agents")}
              </p>
            `
      }
    `;
  }

  private _showAgentSettings(ev): void {
    const agentId = ev.currentTarget.id;
    navigate(`/config/backup/location/${agentId}`);
  }

  private _deleteAgent(ev): void {
    ev.stopPropagation();
    const agentId = ev.currentTarget.id;
    this.value = this._value.filter((agent) => agent !== agentId);
    fireEvent(this, "value-changed", { value: this.value });
  }

  private _agentToggled(ev) {
    ev.stopPropagation();
    const value = ev.currentTarget.checked;
    const agentId = ev.currentTarget.id;

    if (value) {
      this.value = [...this._value, agentId];
    } else {
      this.value = this._value.filter((agent) => agent !== agentId);
    }

    // Ensure we don't have duplicates, agents exist in the list and cloud is logged in
    this.value = [...new Set(this.value)];

    fireEvent(this, "value-changed", { value: this.value });
  }

  static styles = css`
    ha-list-base {
      --ha-row-item-padding-inline: 0;
    }
    ha-list-item-base .name {
      word-break: break-word;
    }
    ha-list-item-base img {
      width: 48px;
    }
    ha-list-item-base ha-svg-icon[slot="start"] {
      --mdc-icon-size: 48px;
      color: var(--primary-text-color);
    }
    ha-list-item-base::part(end) {
      gap: var(--ha-space-2);
    }
    .unencrypted-warning {
      display: flex;
      align-items: center;
      gap: var(--ha-space-1);
    }
    .dot {
      display: block;
      position: relative;
      width: 8px;
      height: 8px;
      background-color: var(--disabled-color);
      border-radius: var(--ha-border-radius-circle);
    }
    .dot.warning {
      background-color: var(--warning-color);
    }
    @media all and (max-width: 500px) {
      .separator {
        display: none;
      }
      ha-list-item-base [slot="supporting-text"] {
        display: flex;
        align-items: flex-start;
        flex-direction: column;
        justify-content: flex-start;
        gap: var(--ha-space-1);
      }
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-backup-config-agents": HaBackupConfigAgents;
  }
}
