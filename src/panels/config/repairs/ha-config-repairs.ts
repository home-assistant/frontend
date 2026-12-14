import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { STRINGS_SEPARATOR_DOT } from "../../../common/const";
import { relativeTime } from "../../../common/datetime/relative_time";
import { consume } from "../../../common/decorators/consume";
import { transform } from "../../../common/decorators/transform";
import { capitalizeFirstLetter } from "../../../common/string/capitalize-first-letter";
import "../../../components/item/ha-list-item-button";
import "../../../components/list/ha-list-base";
import {
  apiContext,
  brandsAccessTokenContext,
  configContext,
  connectionContext,
  internationalizationContext,
  uiContext,
} from "../../../data/context";
import { domainToName } from "../../../data/integration";
import type { StatisticsValidationResult } from "../../../data/recorder";
import {
  STATISTIC_TYPES,
  updateStatisticsIssues,
} from "../../../data/recorder";
import {
  fetchRepairsIssueData,
  type RepairsIssue,
} from "../../../data/repairs";
import { showConfigFlowDialog } from "../../../dialogs/config-flow/show-dialog-config-flow";
import type {
  HomeAssistantApi,
  HomeAssistantConfig,
  HomeAssistantConnection,
  HomeAssistantInternationalization,
  HomeAssistantUI,
} from "../../../types";
import { brandsUrl } from "../../../util/brands-url";
import { fixStatisticsIssue } from "../tools/statistics/fix-statistics";
import { showVacuumSegmentMappingDialog } from "../entities/dialogs/show-dialog-vacuum-segment-mapping";
import { showRepairsFlowDialog } from "../../../dialogs/repairs-flow/show-dialog-repair-flow";
import { showRepairsIssueDialog } from "./show-repair-issue-dialog";

@customElement("ha-config-repairs")
class HaConfigRepairs extends LitElement {
  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false })
  public repairsIssues?: RepairsIssue[];

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, string | undefined>({
    transformer: ({ auth }) => auth?.data.hassUrl,
  })
  private _hassUrl?: string;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, boolean | undefined>({
    transformer: ({ themes }) => themes?.darkMode,
  })
  private _darkMode?: boolean;

  @state()
  @consume({ context: brandsAccessTokenContext, subscribe: true })
  // @ts-ignore re-render trigger only, its value is never read
  private _brandsAccessToken?: string;

  @consume({ context: connectionContext, subscribe: true })
  private _connection!: HomeAssistantConnection;

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  private _interval?: number;

  public connectedCallback(): void {
    super.connectedCallback();
    window.clearInterval(this._interval);
    this._interval = window.setInterval(() => this.requestUpdate(), 60000);
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    window.clearInterval(this._interval);
    this._interval = undefined;
  }

  protected render() {
    if (!this.repairsIssues?.length) {
      return nothing;
    }

    const issues = this.repairsIssues;

    return html`
      <ha-list-base
        aria-label=${this._i18n.localize("ui.panel.config.repairs.caption")}
      >
        ${issues.map((issue) => {
          const domainName = domainToName(this._i18n.localize, issue.domain);

          const createdBy =
            issue.created && domainName
              ? this._i18n.localize("ui.panel.config.repairs.created_at_by", {
                  date: capitalizeFirstLetter(
                    relativeTime(new Date(issue.created), this._i18n.locale)
                  ),
                  integration: domainName,
                })
              : "";

          return html`
            <ha-list-item-button
              .hasMeta=${!this.narrow}
              .issue=${issue}
              class=${issue.ignored ? "ignored" : ""}
              @click=${this._openShowMoreDialog}
            >
              <img
                slot="start"
                alt=${domainName}
                loading="lazy"
                src=${brandsUrl(
                  {
                    domain: issue.issue_domain || issue.domain,
                    type: "icon",
                    darkOptimized: this._darkMode,
                  },
                  this._hassUrl
                )}
                .title=${domainName}
                crossorigin="anonymous"
                referrerpolicy="no-referrer"
              />
              <span slot="headline">
                ${
                  this._i18n.localize(
                    `component.${issue.domain}.issues.${issue.translation_key || issue.issue_id}.title`,
                    issue.translation_placeholders || {}
                  ) ||
                  `${issue.domain}: ${issue.translation_key || issue.issue_id}`
                }
              </span>
              <span slot="supporting-text">
                ${
                  issue.severity === "critical" || issue.severity === "error"
                    ? html`<span class="error"
                        >${this._i18n.localize(
                          `ui.panel.config.repairs.${issue.severity}`
                        )}</span
                      >`
                    : nothing
                }
                ${
                  (issue.severity === "critical" ||
                    issue.severity === "error") &&
                  issue.created
                    ? STRINGS_SEPARATOR_DOT
                    : nothing
                }
                ${
                  createdBy
                    ? html`<span .title=${createdBy}>${createdBy}</span>`
                    : nothing
                }
                ${
                  issue.ignored
                    ? ` · ${this._i18n.localize(
                        "ui.panel.config.repairs.dialog.ignored_in_version_short",
                        { version: issue.dismissed_version }
                      )}`
                    : nothing
                }
              </span>
              ${
                !this.narrow
                  ? html`<ha-icon-next slot="end"></ha-icon-next>`
                  : nothing
              }
            </ha-list-item-button>
          `;
        })}
      </ha-list-base>
    `;
  }

  private async _openShowMoreDialog(ev): Promise<void> {
    const issue = ev.currentTarget.issue as RepairsIssue;
    if (issue.is_fixable) {
      showRepairsFlowDialog(this, issue);
    } else if (
      issue.domain === "homeassistant" &&
      issue.translation_key === "config_entry_reauth"
    ) {
      const data = await fetchRepairsIssueData(
        this._connection.connection,
        issue.domain,
        issue.issue_id
      );
      if (data.issue_data && "flow_id" in data.issue_data) {
        showConfigFlowDialog(this, {
          continueFlowId: data.issue_data.flow_id as string,
        });
      }
    } else if (
      issue.domain === "vacuum" &&
      issue.translation_key === "segments_changed"
    ) {
      const data = await fetchRepairsIssueData(
        this._connection.connection,
        issue.domain,
        issue.issue_id
      );
      if (
        data.issue_data &&
        "entity_id" in data.issue_data &&
        typeof data.issue_data.entity_id === "string"
      ) {
        showVacuumSegmentMappingDialog(this, {
          entityId: data.issue_data.entity_id,
        });
      }
    } else if (
      issue.domain === "sensor" &&
      issue.translation_key &&
      STATISTIC_TYPES.includes(issue.translation_key as any)
    ) {
      this._i18n.loadFragmentTranslation("config");
      const data = await fetchRepairsIssueData(
        this._connection.connection,
        issue.domain,
        issue.issue_id
      );
      if (data.issue_data && "issue_type" in data.issue_data) {
        await fixStatisticsIssue(this, {
          type: data.issue_data
            .issue_type as StatisticsValidationResult["type"],
          data: data.issue_data as any,
        });
        updateStatisticsIssues(this._api.callWS);
      }
    } else {
      showRepairsIssueDialog(this, {
        issue,
      });
    }
  }

  static styles = css`
    .ignored {
      opacity: var(--light-secondary-opacity);
    }
    button.show-more {
      color: var(--primary-color);
      text-align: left;
      cursor: pointer;
      background: none;
      border-width: initial;
      border-style: none;
      border-color: initial;
      border-image: initial;
      padding: 16px;
      font: inherit;
    }
    button.show-more:focus {
      outline: none;
      text-decoration: underline;
    }
    ha-list-item-button img[slot="start"] {
      width: 40px;
      height: 40px;
    }
    ha-list-item-button ha-icon-next[slot="end"] {
      color: var(--secondary-text-color);
    }
    ha-list-item-button span[slot="supporting-text"] {
      white-space: nowrap;
    }
    .error {
      color: var(--error-color);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-repairs": HaConfigRepairs;
  }
}
