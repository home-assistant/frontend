import "@home-assistant/webawesome/dist/components/divider/divider";
import { mdiDotsVertical } from "@mdi/js";
import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import type { PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { consume } from "../../../common/decorators/consume";
import { transform } from "../../../common/decorators/transform";
import { navigate } from "../../../common/navigate";
import { extractSearchParam } from "../../../common/url/search-params";
import "../../../components/ha-card";
import "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import {
  configContext,
  connectionContext,
  internationalizationContext,
} from "../../../data/context";
import type { RepairsIssue } from "../../../data/repairs";
import {
  severitySort,
  subscribeRepairsIssueRegistry,
} from "../../../data/repairs";
import "../../../layouts/hass-subpage";
import "../../../layouts/hass-loading-screen";
import type {
  HomeAssistantConfig,
  HomeAssistantConnection,
  HomeAssistantInternationalization,
} from "../../../types";
import "./ha-config-repairs";
import { showIntegrationStartupDialog } from "./show-integration-startup-dialog";
import { showSystemInformationDialog } from "./show-system-information-dialog";
import type { HaDropdownSelectEvent } from "../../../components/ha-dropdown";

@customElement("ha-config-repairs-dashboard")
class HaConfigRepairsDashboard extends LitElement {
  @property({ type: Boolean }) public narrow = false;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, boolean>({
    transformer: ({ config }) =>
      isComponentLoaded(config, "system_health") ||
      isComponentLoaded(config, "hassio"),
  })
  private _hasSystemInformation = false;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, Connection>({
    transformer: ({ connection }) => connection,
  })
  private _connection?: Connection;

  @state() private _repairsIssues: RepairsIssue[] = [];

  @state() private _loaded = false;

  @state() private _showIgnored = false;

  private _unsubRepairs?: UnsubscribeFunc;

  private _getFilteredIssues = memoizeOne(
    (showIgnored: boolean, repairsIssues: RepairsIssue[]) =>
      showIgnored
        ? repairsIssues
        : repairsIssues.filter((issue) => !issue.ignored)
  );

  public connectedCallback(): void {
    super.connectedCallback();

    if (this.hasUpdated && !this._unsubRepairs) {
      this._subscribe();
    }

    const searchParam = extractSearchParam("dialog");

    if (searchParam === "system-health") {
      navigate("/config/repairs", { replace: true });
      showSystemInformationDialog(this);
    }
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._unsubscribe();
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (changedProps.has("_connection")) {
      this._unsubscribe();
    }
    const oldI18n = changedProps.get("_i18n") as
      HomeAssistantInternationalization | undefined;
    if (this._loaded && oldI18n && oldI18n.language !== this._i18n.language) {
      this._loadIssueTranslations();
    }
    if (!this._unsubRepairs) {
      this._subscribe();
    }
  }

  private _subscribe(): void {
    if (!this._connection || !this.isConnected) {
      return;
    }
    this._unsubRepairs = subscribeRepairsIssueRegistry(
      this._connection,
      (repairs) => {
        this._repairsIssues = repairs.issues.sort(
          (a, b) => severitySort[a.severity] - severitySort[b.severity]
        );
        this._loaded = true;
        this._loadIssueTranslations();
      }
    );
  }

  private _loadIssueTranslations(): void {
    const integrations = new Set<string>();
    for (const issue of this._repairsIssues) {
      integrations.add(issue.domain);
    }
    this._i18n.loadBackendTranslation("issues", [...integrations]);
  }

  private _unsubscribe(): void {
    this._unsubRepairs?.();
    this._unsubRepairs = undefined;
  }

  protected render(): TemplateResult {
    if (!this._loaded) {
      return html`<hass-loading-screen></hass-loading-screen>`;
    }

    const issues = this._getFilteredIssues(
      this._showIgnored,
      this._repairsIssues
    );

    return html`
      <hass-subpage
        back-path="/config/system"
        .narrow=${this.narrow}
        .header=${this._i18n.localize("ui.panel.config.repairs.caption")}
      >
        <div slot="toolbar-icon">
          <ha-dropdown @wa-select=${this._handleDropdownSelect}>
            <ha-icon-button
              slot="trigger"
              .label=${this._i18n.localize("ui.common.menu")}
              .path=${mdiDotsVertical}
            ></ha-icon-button>
            <ha-dropdown-item
              type="checkbox"
              value="toggle_ignored"
              .checked=${this._showIgnored}
            >
              ${this._i18n.localize("ui.panel.config.repairs.show_ignored")}
            </ha-dropdown-item>
            <wa-divider></wa-divider>
            ${
              this._hasSystemInformation
                ? html`
                    <ha-dropdown-item value="system_information">
                      ${this._i18n.localize(
                        "ui.panel.config.repairs.system_information"
                      )}
                    </ha-dropdown-item>
                  `
                : nothing
            }
            <ha-dropdown-item value="integration_startup_time">
              ${this._i18n.localize(
                "ui.panel.config.repairs.integration_startup_time"
              )}
            </ha-dropdown-item>
          </ha-dropdown>
        </div>
        <div class="content">
          <ha-card outlined>
            <div class="card-content">
              ${
                issues.length
                  ? html`
                      <div class="title" role="heading" aria-level="2">
                        ${this._i18n.localize("ui.panel.config.repairs.title", {
                          count: issues.length,
                        })}
                      </div>
                      <ha-config-repairs
                        .narrow=${this.narrow}
                        .repairsIssues=${issues}
                      ></ha-config-repairs>
                    `
                  : html`
                      <div class="no-repairs">
                        ${this._i18n.localize(
                          "ui.panel.config.repairs.no_repairs"
                        )}
                      </div>
                    `
              }
            </div>
          </ha-card>
        </div>
      </hass-subpage>
    `;
  }

  private _showSystemInformationDialog(): void {
    showSystemInformationDialog(this);
  }

  private _showIntegrationStartupDialog(): void {
    showIntegrationStartupDialog(this);
  }

  private _toggleIgnored(): void {
    this._showIgnored = !this._showIgnored;
  }

  private _handleDropdownSelect(ev: HaDropdownSelectEvent) {
    const action = ev.detail?.item?.value;

    switch (action) {
      case "toggle_ignored":
        this._toggleIgnored();
        break;
      case "system_information":
        this._showSystemInformationDialog();
        break;
      case "integration_startup_time":
        this._showIntegrationStartupDialog();
        break;
    }
  }

  static styles = css`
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
      margin-bottom: max(24px, var(--safe-area-inset-bottom));
    }

    .card-content {
      display: flex;
      justify-content: space-between;
      flex-direction: column;
      padding: 0;
    }

    .title {
      padding: var(--ha-space-4) var(--ha-space-4) 0;
      font-size: var(--ha-font-size-l);
    }

    .no-repairs {
      padding: 16px;
    }
    li[divider] {
      border-bottom-color: var(--divider-color);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-repairs-dashboard": HaConfigRepairsDashboard;
  }
}
