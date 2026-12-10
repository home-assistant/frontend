import {
  mdiDotsVertical,
  mdiLinkVariant,
  mdiMagnify,
  mdiPower,
  mdiRefresh,
} from "@mdi/js";
import type { UnsubscribeFunc } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { ctrlOrCmdLabel } from "../../../common/keyboard/ctrl-or-cmd";
import { formatListWithAnds } from "../../../common/string/format-list";
import "../../../components/ha-alert";
import "../../../components/ha-button";
import "../../../components/ha-card";
import "../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-icon-button";
import "../../../components/ha-icon-next";
import "../../../components/ha-svg-icon";
import "../../../components/ha-tip";
import "../../../components/ha-tooltip";
import "../../../components/ha-top-app-bar-fixed";
import type { CloudStatus } from "../../../data/cloud";
import { domainToName } from "../../../data/integration";
import type { RepairsIssue } from "../../../data/repairs";
import {
  severitySort,
  subscribeRepairsIssueRegistry,
} from "../../../data/repairs";
import type { SystemState } from "../../../data/system_state";
import { subscribeSystemState } from "../../../data/system_state";
import type { UpdateEntity } from "../../../data/update";
import {
  checkForEntityUpdates,
  filterUpdateEntitiesParameterized,
} from "../../../data/update";
import { showQuickBar } from "../../../dialogs/quick-bar/show-dialog-quick-bar";
import { showRestartDialog } from "../../../dialogs/restart/show-dialog-restart";
import {
  showHostActionConfirmation,
  showRestartConfirmation,
} from "../../../dialogs/restart/show-restart-confirmation";
import { showShortcutsDialog } from "../../../dialogs/shortcuts/show-shortcuts-dialog";
import type { PageNavigation } from "../../../layouts/hass-tabs-subpage";
import { ChildPanelReady } from "../../../layouts/panel-ready";
import { SubscribeMixin } from "../../../mixins/subscribe-mixin";
import { haStyle } from "../../../resources/styles";
import type { HomeAssistant } from "../../../types";
import { documentationUrl } from "../../../util/documentation-url";
import { isMobileClient } from "../../../util/is_mobile";
import "../ha-config-section";
import { configSections } from "../config-sections";
import "../repairs/ha-config-repairs";
import "./ha-config-navigation";
import "./ha-config-updates";

type DashboardSummary<Key extends string, Item> = Record<Key, Item[]> & {
  total: number;
};

const randomTip = (openFn: any, hass: HomeAssistant, narrow: boolean) => {
  const weighted: string[] = [];
  let tips = [
    {
      content: hass.localize("ui.panel.config.tips.join", {
        forums: html`<a
          href="https://community.home-assistant.io"
          target="_blank"
          rel="noreferrer"
          >${hass.localize("ui.panel.config.tips.join_forums")}</a
        >`,
        social_media: html`<a
          href=${documentationUrl(hass, `/socials`)}
          target="_blank"
          rel="noreferrer"
          >${hass.localize("ui.panel.config.tips.social_media")}</a
        >`,
        discord: html`<a
          href=${documentationUrl(hass, `/join-chat`)}
          target="_blank"
          rel="noreferrer"
          >${hass.localize("ui.panel.config.tips.join_chat")}</a
        >`,
        blog: html`<a
          href=${documentationUrl(hass, `/blog`)}
          target="_blank"
          rel="noreferrer"
          >${hass.localize("ui.panel.config.tips.join_blog")}</a
        >`,
        newsletter: html`<span class="keep-together"
          ><a
            href="https://newsletter.openhomefoundation.org/"
            target="_blank"
            rel="noreferrer"
            >${hass.localize("ui.panel.config.tips.join_newsletter")}</a
          >
        </span>`,
      }),
      weight: 2,
      narrow: true,
    },
  ];

  if (hass?.enableShortcuts && !isMobileClient) {
    const localizeParam = {
      keyboard_shortcut: html`<a href="#" @click=${openFn}
        >${hass.localize("ui.tips.keyboard_shortcut")}</a
      >`,
    };

    if (hass.user?.is_admin) {
      tips.push({
        content: hass.localize("ui.tips.key_c_tip", localizeParam),
        weight: 1,
        narrow: false,
      });
    }
    tips.push(
      {
        content: hass.localize("ui.tips.key_m_tip", localizeParam),
        weight: 1,
        narrow: false,
      },
      {
        content: hass.localize("ui.tips.key_a_tip", localizeParam),
        weight: 1,
        narrow: false,
      },
      {
        content: hass.localize("ui.tips.key_shortcut_quick_search", {
          ...localizeParam,
          modifier: ctrlOrCmdLabel(hass.localize),
        }),
        weight: 1,
        narrow: false,
      }
    );
  }

  if (narrow) {
    tips = tips.filter((tip) => tip.narrow);
  }

  tips.forEach((tip) => {
    for (let i = 0; i < tip.weight; i++) {
      weighted.push(tip.content);
    }
  });

  return weighted[Math.floor(Math.random() * weighted.length)];
};

@customElement("ha-config-dashboard")
class HaConfigDashboard extends SubscribeMixin(LitElement) {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ attribute: false }) public cloudStatus?: CloudStatus;

  @state() private _tip?: string;

  @state() private _repairsIssues: DashboardSummary<"issues", RepairsIssue> = {
    issues: [],
    total: 0,
  };

  @state() private _systemState?: SystemState;

  public constructor() {
    super();
    new ChildPanelReady(this);
  }

  private _pages = memoizeOne(
    (
      cloudStatus,
      isCloudLoaded,
      hasExternalSettings,
      isAppsInfoDismissed,
      isHassioLoaded
    ) => {
      const filterApps = (pages: PageNavigation[]) =>
        isAppsInfoDismissed && !isHassioLoaded
          ? pages.filter((page) => page.path !== "/config/apps")
          : pages;
      return [
        isCloudLoaded
          ? filterApps([
              {
                component: "cloud",
                path: "/config/cloud",
                name: "Home Assistant Link",
                info: cloudStatus,
                iconPath: mdiLinkVariant,
                iconColor: "#3B808E",
                translationKey: "cloud",
              },
              ...configSections.dashboard,
            ])
          : filterApps(configSections.dashboard),
        hasExternalSettings ? configSections.dashboard_external_settings : [],
        configSections.dashboard_2,
        configSections.dashboard_3,
      ];
    }
  );

  public hassSubscribe(): UnsubscribeFunc[] {
    return [
      subscribeRepairsIssueRegistry(this.hass.connection!, (repairs) => {
        const repairsIssues = repairs.issues.filter((issue) => !issue.ignored);

        this._repairsIssues = {
          issues: repairsIssues
            .sort((a, b) => severitySort[a.severity] - severitySort[b.severity])
            .slice(0, repairsIssues.length === 3 ? repairsIssues.length : 2),
          total: repairsIssues.length,
        };

        const integrations = new Set<string>();
        for (const issue of this._repairsIssues.issues) {
          integrations.add(issue.domain);
        }
        this.hass.loadBackendTranslation("issues", [...integrations]);
      }),
      subscribeSystemState(this.hass.connection!, (systemState) => {
        this._systemState = systemState;
      }),
    ];
  }

  protected render(): TemplateResult {
    const quickBarLabel = [
      this.hass.localize("ui.dialogs.quick-bar.title"),
      this.hass.enableShortcuts && !isMobileClient
        ? `(${ctrlOrCmdLabel(this.hass.localize)} + K)`
        : undefined,
    ]
      .filter(Boolean)
      .join(" ");

    const { updates: canInstallUpdates, total: totalUpdates } =
      this._filterUpdateEntitiesParameterized(
        this.hass.states,
        this.hass.entities,
        this.hass.formatEntityName
      );

    const { issues: repairsIssues, total: totalRepairIssues } =
      this._repairsIssues;

    const restartRequired = Boolean(
      this._systemState?.host_reboot_required ||
      this._systemState?.home_assistant_restart_required
    );

    return html`
      <ha-top-app-bar-fixed .narrow=${this.narrow}>
        <div slot="title">${this.hass.localize("panel.config")}</div>

        <ha-icon-button
          slot="actionItems"
          id="button-quick-bar"
          .label=${quickBarLabel}
          .path=${mdiMagnify}
          hide-title
          @click=${this._showQuickBar}
        ></ha-icon-button>
        <ha-tooltip placement="bottom" for="button-quick-bar"
          >${quickBarLabel}</ha-tooltip
        >
        <ha-dropdown slot="actionItems" @wa-select=${this._handleMenuAction}>
          <ha-icon-button
            slot="trigger"
            .label=${this.hass.localize("ui.common.menu")}
            .path=${mdiDotsVertical}
          ></ha-icon-button>

          <ha-dropdown-item value="check-updates">
            ${this.hass.localize("ui.panel.config.updates.check_updates")}
            <ha-svg-icon slot="icon" .path=${mdiRefresh}></ha-svg-icon>
          </ha-dropdown-item>

          <ha-dropdown-item value="restart">
            ${this.hass.localize(
              "ui.panel.config.system_dashboard.restart_homeassistant"
            )}
            <ha-svg-icon slot="icon" .path=${mdiPower}></ha-svg-icon>
          </ha-dropdown-item>
        </ha-dropdown>

        <ha-config-section
          .narrow=${this.narrow}
          .isWide=${this.isWide}
          full-width
        >
          ${
            restartRequired || repairsIssues.length || canInstallUpdates.length
              ? html`<div class="dashboard-alerts">
                  ${restartRequired ? this._renderRestartRequired() : nothing}
                  ${
                    repairsIssues.length
                      ? html`
                          <ha-card outlined class="dashboard-alert-card">
                            <div
                              class="dashboard-alert-title"
                              role="heading"
                              aria-level="2"
                            >
                              <a href="/config/repairs?historyBack=1">
                                ${this.hass.localize(
                                  "ui.panel.config.repairs.title",
                                  {
                                    count: totalRepairIssues,
                                  }
                                )}
                                <ha-icon-next></ha-icon-next>
                              </a>
                            </div>
                            <ha-config-repairs
                              .hass=${this.hass}
                              .narrow=${this.narrow}
                              .repairsIssues=${repairsIssues}
                            ></ha-config-repairs>
                          </ha-card>
                        `
                      : ""
                  }
                  ${
                    canInstallUpdates.length
                      ? html`
                          <ha-card outlined class="dashboard-alert-card">
                            <div
                              class="dashboard-alert-title"
                              role="heading"
                              aria-level="2"
                            >
                              <a href="/config/updates?historyBack=1">
                                ${this.hass.localize(
                                  "ui.panel.config.updates.title",
                                  {
                                    count: totalUpdates,
                                  }
                                )}
                                <ha-icon-next></ha-icon-next>
                              </a>
                            </div>
                            <ha-config-updates
                              .narrow=${this.narrow}
                              .updateEntities=${canInstallUpdates}
                            ></ha-config-updates>
                          </ha-card>
                        `
                      : ""
                  }
                </div>`
              : ""
          }
          ${this._pages(
            this.cloudStatus,
            isComponentLoaded(this.hass.config, "cloud"),
            this.hass.auth.external?.config.hasSettingsScreen,
            this.hass.userData?.apps_info_dismissed,
            isComponentLoaded(this.hass.config, "hassio")
          ).map((categoryPages) =>
            categoryPages.length === 0
              ? nothing
              : html`
                  <ha-card outlined>
                    <ha-config-navigation
                      .hass=${this.hass}
                      .narrow=${this.narrow}
                      .pages=${categoryPages}
                    ></ha-config-navigation>
                  </ha-card>
                `
          )}
          <ha-tip>${this._tip}</ha-tip>
        </ha-config-section>
      </ha-top-app-bar-fixed>
    `;
  }

  protected override updated(changedProps: PropertyValues<this>): void {
    super.updated(changedProps);

    if (!this._tip && changedProps.has("hass")) {
      this._tip = randomTip(this._openShortcutDialog, this.hass, this.narrow);
    }
  }

  private _openShortcutDialog(ev: Event) {
    ev.preventDefault();

    showShortcutsDialog(this);
  }

  private _filterUpdateEntitiesParameterized = memoizeOne(
    (
      entities: HomeAssistant["states"],
      entityRegistry: HomeAssistant["entities"],
      formatEntityName: HomeAssistant["formatEntityName"]
    ): DashboardSummary<"updates", UpdateEntity> => {
      const updates = filterUpdateEntitiesParameterized(
        entities,
        formatEntityName,
        false,
        false
      ).filter((entity) => !entityRegistry[entity.entity_id]?.hidden);

      return {
        updates: updates.slice(0, updates.length === 3 ? updates.length : 2),
        total: updates.length,
      };
    }
  );

  private _showQuickBar(): void {
    showQuickBar(this, { showHint: this.hass.enableShortcuts });
  }

  private _renderRestartRequired() {
    const reboot = this._systemState!.host_reboot_required;
    const sources = reboot
      ? []
      : this._systemState!.home_assistant_restart_sources.map((domain) =>
          domainToName(this.hass.localize, domain)
        );

    const message = this.hass.localize(
      reboot
        ? "ui.panel.config.dashboard.reboot_required"
        : "ui.panel.config.dashboard.restart_required"
    );

    return html`
      <ha-alert alert-type="warning" .title=${sources.length ? message : ""}>
        ${
          sources.length
            ? this.hass.localize("ui.panel.config.dashboard.restart_sources", {
                integrations: formatListWithAnds(this.hass.locale, sources),
              })
            : message
        }
        <ha-button
          appearance="filled"
          size="s"
          variant="warning"
          slot="action"
          @click=${this._confirmRestart}
        >
          ${this.hass.localize(
            reboot
              ? "ui.panel.config.dashboard.reboot"
              : "ui.panel.config.dashboard.restart"
          )}
        </ha-button>
      </ha-alert>
    `;
  }

  private _confirmRestart() {
    if (this._systemState?.host_reboot_required) {
      showHostActionConfirmation(this, this.hass, "reboot");
    } else {
      showRestartConfirmation(this, this.hass);
    }
  }

  private async _handleMenuAction(ev: HaDropdownSelectEvent) {
    const action = ev.detail.item.value;
    switch (action) {
      case "check-updates":
        checkForEntityUpdates(this, this.hass);
        break;
      case "restart":
        showRestartDialog(this);
        break;
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        ha-config-section {
          margin: auto;
          margin-top: -32px;
          max-width: var(--ha-content-width-narrow);
          padding-inline: var(--ha-content-gutter);
        }

        ha-card {
          overflow: hidden;
          margin-bottom: 0;
        }
        ha-card a {
          text-decoration: none;
          color: var(--primary-text-color);
        }

        .dashboard-alerts {
          display: flex;
          flex-direction: column;
          gap: var(--ha-space-4);
        }

        .dashboard-alert-title {
          padding: var(--ha-space-4) var(--ha-space-4) var(--ha-space-2);
          font-size: var(--ha-font-size-l);
        }

        .dashboard-alert-title a {
          display: inline-flex;
          align-items: center;
          gap: var(--ha-space-2);
        }

        .dashboard-alert-title ha-icon-next {
          color: var(--secondary-text-color);
          width: 20px;
          height: 20px;
        }

        @media all and (max-width: 600px) {
          ha-card {
            border-width: 1px 0;
            border-radius: var(--ha-border-radius-square);
            box-shadow: unset;
            box-sizing: border-box;
            width: calc(
              100% + var(--safe-area-inset-left, 0px) +
                var(--safe-area-inset-right, 0px)
            );
            margin-left: calc(-1 * var(--safe-area-inset-left, 0px));
            margin-right: calc(-1 * var(--safe-area-inset-right, 0px));
            padding-left: var(--safe-area-inset-left, 0px);
            padding-right: var(--safe-area-inset-right, 0px);
          }
          ha-config-section {
            margin-top: -42px;
            padding-inline: 0;
          }
        }

        ha-tip {
          margin-bottom: 8px;
        }

        .new {
          color: var(--primary-color);
        }

        .keep-together {
          display: inline-block;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-dashboard": HaConfigDashboard;
  }
}
