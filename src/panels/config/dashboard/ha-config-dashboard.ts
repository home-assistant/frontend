import {
  mdiDotsVertical,
  mdiLinkVariant,
  mdiMagnify,
  mdiPower,
  mdiRefresh,
} from "@mdi/js";
import type {
  Connection,
  HassEntityStates,
  UnsubscribeFunc,
} from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { consume } from "../../../common/decorators/consume";
import { preserveUnchangedEntityStatesRecord } from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import { computeDomain } from "../../../common/entity/compute_domain";
import { ctrlOrCmdLabel } from "../../../common/keyboard/ctrl-or-cmd";
import { formatListWithAnds } from "../../../common/string/format-list";
import type { LocalizeFunc } from "../../../common/translations/localize";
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
import {
  apiContext,
  configContext,
  connectionContext,
  entitiesContext,
  formattersContext,
  internationalizationContext,
  statesContext,
  uiContext,
} from "../../../data/context";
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
import { haStyle } from "../../../resources/styles";
import type {
  HomeAssistant,
  HomeAssistantApi,
  HomeAssistantConfig,
  HomeAssistantConnection,
  HomeAssistantFormatters,
  HomeAssistantInternationalization,
  HomeAssistantUI,
} from "../../../types";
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

const randomTip = (
  openFn: any,
  localize: LocalizeFunc,
  hassConfig: HomeAssistantConfig,
  enableShortcuts: boolean,
  narrow: boolean,
  seed: number
) => {
  const weighted: string[] = [];
  let tips = [
    {
      content: localize("ui.panel.config.tips.join", {
        forums: html`<a
          href="https://community.home-assistant.io"
          target="_blank"
          rel="noreferrer"
          >${localize("ui.panel.config.tips.join_forums")}</a
        >`,
        social_media: html`<a
          href=${documentationUrl(hassConfig, `/socials`)}
          target="_blank"
          rel="noreferrer"
          >${localize("ui.panel.config.tips.social_media")}</a
        >`,
        discord: html`<a
          href=${documentationUrl(hassConfig, `/join-chat`)}
          target="_blank"
          rel="noreferrer"
          >${localize("ui.panel.config.tips.join_chat")}</a
        >`,
        blog: html`<a
          href=${documentationUrl(hassConfig, `/blog`)}
          target="_blank"
          rel="noreferrer"
          >${localize("ui.panel.config.tips.join_blog")}</a
        >`,
        newsletter: html`<span class="keep-together"
          ><a
            href="https://newsletter.openhomefoundation.org/"
            target="_blank"
            rel="noreferrer"
            >${localize("ui.panel.config.tips.join_newsletter")}</a
          >
        </span>`,
      }),
      weight: 2,
      narrow: true,
    },
  ];

  if (enableShortcuts && !isMobileClient) {
    const localizeParam = {
      keyboard_shortcut: html`<a href="#" @click=${openFn}
        >${localize("ui.tips.keyboard_shortcut")}</a
      >`,
    };

    if (hassConfig.user?.is_admin) {
      tips.push({
        content: localize("ui.tips.key_c_tip", localizeParam),
        weight: 1,
        narrow: false,
      });
    }
    tips.push(
      {
        content: localize("ui.tips.key_m_tip", localizeParam),
        weight: 1,
        narrow: false,
      },
      {
        content: localize("ui.tips.key_a_tip", localizeParam),
        weight: 1,
        narrow: false,
      },
      {
        content: localize("ui.tips.key_shortcut_quick_search", {
          ...localizeParam,
          modifier: ctrlOrCmdLabel(localize),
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

  return weighted[Math.floor(seed * weighted.length)];
};

@customElement("ha-config-dashboard")
class HaConfigDashboard extends LitElement {
  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ attribute: false }) public cloudStatus?: CloudStatus;

  private _tipSeed = Math.random();

  @state() private _repairsIssues: DashboardSummary<"issues", RepairsIssue> = {
    issues: [],
    total: 0,
  };

  @state() private _systemState?: SystemState;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: HomeAssistantConfig;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, boolean>({
    transformer: (value) => !!value?.enableShortcuts,
  })
  private _enableShortcuts = false;

  @state()
  @consume({ context: statesContext, subscribe: true })
  @transform<HassEntityStates, HassEntityStates>({
    transformer: function (this: HaConfigDashboard, states) {
      const updates: HassEntityStates = {};
      for (const [entityId, stateObj] of Object.entries(states ?? {})) {
        if (computeDomain(entityId) === "update") {
          updates[entityId] = stateObj;
        }
      }
      return preserveUnchangedEntityStatesRecord(this._updateStates, updates);
    },
  })
  private _updateStates: HassEntityStates = {};

  @state()
  @consume({ context: entitiesContext, subscribe: true })
  private _entities!: HomeAssistant["entities"];

  @state()
  @consume({ context: formattersContext, subscribe: true })
  @transform<
    HomeAssistantFormatters,
    HomeAssistantFormatters["formatEntityName"]
  >({
    transformer: (value) => value?.formatEntityName,
  })
  private _formatEntityName!: HomeAssistantFormatters["formatEntityName"];

  @state()
  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, Connection>({
    transformer: (value) => value?.connection,
  })
  private _connection?: Connection;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  private _unsubs?: UnsubscribeFunc[];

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

  private _subscribe(): void {
    if (this._unsubs || !this._connection || !this.isConnected) {
      return;
    }
    this._unsubs = [
      subscribeRepairsIssueRegistry(this._connection, (repairs) => {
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
        this._i18n.loadBackendTranslation("issues", [...integrations]);
      }),
      subscribeSystemState(this._connection, (systemState) => {
        this._systemState = systemState;
      }),
    ];
  }

  private _unsubscribe(): void {
    this._unsubs?.forEach((unsub) => unsub());
    this._unsubs = undefined;
  }

  protected render(): TemplateResult {
    const quickBarLabel = [
      this._i18n.localize("ui.dialogs.quick-bar.title"),
      this._enableShortcuts && !isMobileClient
        ? `(${ctrlOrCmdLabel(this._i18n.localize)} + K)`
        : undefined,
    ]
      .filter(Boolean)
      .join(" ");

    const { updates: canInstallUpdates, total: totalUpdates } =
      this._filterUpdateEntitiesParameterized(
        this._updateStates,
        this._entities,
        this._formatEntityName
      );

    const { issues: repairsIssues, total: totalRepairIssues } =
      this._repairsIssues;

    const tip = this._tip(
      this._i18n.localize,
      this._hassConfig,
      this._enableShortcuts,
      this.narrow
    );

    const restartRequired = Boolean(
      this._systemState?.host_reboot_required ||
      this._systemState?.home_assistant_restart_required
    );

    return html`
      <ha-top-app-bar-fixed .narrow=${this.narrow}>
        <div slot="title">${this._i18n.localize("panel.config")}</div>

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
            .label=${this._i18n.localize("ui.common.menu")}
            .path=${mdiDotsVertical}
          ></ha-icon-button>

          <ha-dropdown-item value="check-updates">
            ${this._i18n.localize("ui.panel.config.updates.check_updates")}
            <ha-svg-icon slot="icon" .path=${mdiRefresh}></ha-svg-icon>
          </ha-dropdown-item>

          <ha-dropdown-item value="restart">
            ${this._i18n.localize(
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
                                ${this._i18n.localize(
                                  "ui.panel.config.repairs.title",
                                  {
                                    count: totalRepairIssues,
                                  }
                                )}
                                <ha-icon-next></ha-icon-next>
                              </a>
                            </div>
                            <ha-config-repairs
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
                                ${this._i18n.localize(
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
            isComponentLoaded(this._hassConfig.config, "cloud"),
            this._hassConfig.auth.external?.config.hasSettingsScreen,
            this._hassConfig.userData?.apps_info_dismissed,
            isComponentLoaded(this._hassConfig.config, "hassio")
          ).map((categoryPages) =>
            categoryPages.length === 0
              ? nothing
              : html`
                  <ha-card outlined>
                    <ha-config-navigation
                      .narrow=${this.narrow}
                      .pages=${categoryPages}
                    ></ha-config-navigation>
                  </ha-card>
                `
          )}
          <ha-tip>${tip}</ha-tip>
        </ha-config-section>
      </ha-top-app-bar-fixed>
    `;
  }

  protected override updated(changedProps: PropertyValues): void {
    super.updated(changedProps);

    if (changedProps.has("_connection")) {
      this._unsubscribe();
    }
    this._subscribe();
  }

  private _tip = memoizeOne(
    (
      localize: LocalizeFunc,
      hassConfig: HomeAssistantConfig,
      enableShortcuts: boolean,
      narrow: boolean
    ) =>
      randomTip(
        this._openShortcutDialog,
        localize,
        hassConfig,
        enableShortcuts,
        narrow,
        this._tipSeed
      )
  );

  private _openShortcutDialog(ev: Event) {
    ev.preventDefault();

    showShortcutsDialog(this);
  }

  private _filterUpdateEntitiesParameterized = memoizeOne(
    (
      entities: HassEntityStates,
      entityRegistry: HomeAssistant["entities"],
      formatEntityName: HomeAssistantFormatters["formatEntityName"]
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
    showQuickBar(this, { showHint: this._enableShortcuts });
  }

  private _renderRestartRequired() {
    const reboot = this._systemState!.host_reboot_required;
    const sources = reboot
      ? []
      : this._systemState!.home_assistant_restart_sources.map((domain) =>
          domainToName(this._i18n.localize, domain)
        );

    const message = this._i18n.localize(
      reboot
        ? "ui.panel.config.dashboard.reboot_required"
        : "ui.panel.config.dashboard.restart_required"
    );

    return html`
      <ha-alert alert-type="warning" .title=${sources.length ? message : ""}>
        ${
          sources.length
            ? this._i18n.localize("ui.panel.config.dashboard.restart_sources", {
                integrations: formatListWithAnds(this._i18n.locale, sources),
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
          ${this._i18n.localize(
            reboot
              ? "ui.panel.config.dashboard.reboot"
              : "ui.panel.config.dashboard.restart"
          )}
        </ha-button>
      </ha-alert>
    `;
  }

  private _confirmRestart() {
    if (!this._connection) {
      return;
    }
    if (this._systemState?.host_reboot_required) {
      showHostActionConfirmation(
        this,
        this._i18n.localize,
        this._connection,
        this._api.callWS,
        "reboot"
      );
    } else {
      showRestartConfirmation(
        this,
        this._i18n.localize,
        this._connection,
        this._api.callService
      );
    }
  }

  private async _handleMenuAction(ev: HaDropdownSelectEvent) {
    const action = ev.detail.item.value;
    switch (action) {
      case "check-updates":
        if (this._connection) {
          checkForEntityUpdates(
            this,
            this._updateStates,
            this._i18n.localize,
            this._connection,
            this._api.callService
          );
        }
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
