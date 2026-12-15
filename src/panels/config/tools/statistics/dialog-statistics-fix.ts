import type { ContextType } from "@lit/context";
import type { HassEntityState } from "home-assistant-js-websocket";
import type { CSSResultGroup } from "lit";
import { html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../../common/decorators/consume";
import {
  consumeEntityStates,
  consumeLocalize,
} from "../../../../common/decorators/consume-context-entry";
import { transform } from "../../../../common/decorators/transform";
import { fireEvent } from "../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import "../../../../components/ha-button";
import "../../../../components/ha-dialog-footer";
import "../../../../components/ha-dialog";
import "../../../../components/ha-spinner";
import {
  apiContext,
  configContext,
  formattersContext,
} from "../../../../data/context";
import { clearStatistics, getStatisticLabel } from "../../../../data/recorder";
import { haStyle, haStyleDialog } from "../../../../resources/styles";
import type {
  HomeAssistantConfig,
  HomeAssistantFormatters,
} from "../../../../types";
import { documentationUrlForVersion } from "../../../../util/documentation-url";
import { showAlertDialog } from "../../../../dialogs/generic/show-dialog-box";
import type { DialogStatisticsFixParams } from "./show-dialog-statistics-fix";

@customElement("dialog-statistics-fix")
export class DialogStatisticsFix extends LitElement {
  @state() private _params?: DialogStatisticsFixParams;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  @transform<
    HomeAssistantFormatters,
    HomeAssistantFormatters["formatEntityName"]
  >({
    transformer: (formatters) => formatters?.formatEntityName,
  })
  private _formatEntityName!: HomeAssistantFormatters["formatEntityName"];

  @state()
  @consumeEntityStates({
    entityIdPath: ["_params", "issue", "data", "statistic_id"],
  })
  private _stateObjs?: Record<string, HassEntityState>;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, string | undefined>({
    transformer: (value) => value?.config?.version,
  })
  private _haVersion?: string;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _open = false;

  @state() private _clearing = false;

  public showDialog(params: DialogStatisticsFixParams): void {
    this._params = params;
    this._open = true;
  }

  public closeDialog(): void {
    this._open = false;
  }

  private _dialogClosed(): void {
    this._params = undefined;
    this._clearing = false;
    this._open = false;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  protected render() {
    if (!this._params) {
      return nothing;
    }

    const issue = this._params.issue;

    return html`
      <ha-dialog
        .open=${this._open}
        header-title=${this._localize(
          `ui.panel.config.tools.tabs.statistics.fix_issue.${issue.type}.title`
        )}
        @closed=${this._dialogClosed}
      >
        <p>
          ${this._localize(
            `ui.panel.config.tools.tabs.statistics.fix_issue.${issue.type}.info_text_1`,
            {
              name: getStatisticLabel(
                this._stateObjs ?? {},
                this._formatEntityName,
                issue.data.statistic_id,
                undefined
              ),
              statistic_id: issue.data.statistic_id,
              ...(issue.type === "mean_type_changed"
                ? {
                    metadata_mean_type: this._localize(
                      `ui.panel.config.tools.tabs.statistics.mean_type.${issue.data.metadata_mean_type}`
                    ),
                    state_mean_type: this._localize(
                      `ui.panel.config.tools.tabs.statistics.mean_type.${issue.data.state_mean_type}`
                    ),
                  }
                : {}),
            }
          )}<br /><br />
          ${this._localize(
            `ui.panel.config.tools.tabs.statistics.fix_issue.${issue.type}.info_text_2`,
            { statistic_id: issue.data.statistic_id }
          )}
          ${
            issue.type === "mean_type_changed"
              ? html`<br /><br />
                  ${this._localize(
                    "ui.panel.config.tools.tabs.statistics.fix_issue.mean_type_changed.info_text_3",
                    { statistic_id: issue.data.statistic_id }
                  )}`
              : issue.type === "entity_not_recorded"
                ? html`<br /><br />
                    <a
                      href=${documentationUrlForVersion(
                        this._haVersion ?? "",
                        "/integrations/recorder/#configure-filter"
                      )}
                      target="_blank"
                      rel="noreferrer noopener"
                    >
                      ${this._localize(
                        "ui.panel.config.tools.tabs.statistics.fix_issue.entity_not_recorded.info_text_3_link"
                      )}</a
                    >`
                : issue.type === "entity_no_longer_recorded"
                  ? html`<a
                        href=${documentationUrlForVersion(
                          this._haVersion ?? "",
                          "/integrations/recorder/#configure-filter"
                        )}
                        target="_blank"
                        rel="noreferrer noopener"
                      >
                        ${this._localize(
                          "ui.panel.config.tools.tabs.statistics.fix_issue.entity_no_longer_recorded.info_text_3_link"
                        )}</a
                      ><br /><br />
                      ${this._localize(
                        "ui.panel.config.tools.tabs.statistics.fix_issue.entity_no_longer_recorded.info_text_4"
                      )}`
                  : issue.type === "state_class_removed"
                    ? html`<ul>
                          <li>
                            ${this._localize(
                              "ui.panel.config.tools.tabs.statistics.fix_issue.state_class_removed.info_text_3"
                            )}
                          </li>
                          <li>
                            ${this._localize(
                              "ui.panel.config.tools.tabs.statistics.fix_issue.state_class_removed.info_text_4"
                            )}
                            <a
                              href="https://contributors.home-assistant.io/core/entities/sensor/#long-term-statistics"
                              target="_blank"
                              rel="noreferrer noopener"
                            >
                              ${this._localize(
                                "ui.panel.config.tools.tabs.statistics.fix_issue.state_class_removed.info_text_4_link"
                              )}</a
                            >
                          </li>
                          <li>
                            ${this._localize(
                              "ui.panel.config.tools.tabs.statistics.fix_issue.state_class_removed.info_text_5"
                            )}
                          </li>
                        </ul>
                        ${this._localize(
                          "ui.panel.config.tools.tabs.statistics.fix_issue.state_class_removed.info_text_6",
                          { statistic_id: issue.data.statistic_id }
                        )}`
                    : nothing
          }
        </p>

        <ha-dialog-footer slot="footer">
          ${
            issue.type !== "entity_not_recorded"
              ? html`<ha-button
                    appearance="plain"
                    slot="secondaryAction"
                    @click=${this._cancel}
                  >
                    ${this._localize("ui.common.close")}
                  </ha-button>
                  <ha-button
                    slot="primaryAction"
                    appearance="filled"
                    @click=${this._clearStatistics}
                    variant="danger"
                    .disabled=${this._clearing}
                    .loading=${this._clearing}
                  >
                    ${this._localize("ui.common.delete")}
                  </ha-button>`
              : html`<ha-button slot="primaryAction" @click=${this._cancel}>
                  ${this._localize("ui.common.ok")}
                </ha-button>`
          }
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _cancel(): void {
    this._params?.cancelCallback!();
    this.closeDialog();
  }

  private async _clearStatistics(): Promise<void> {
    this._clearing = true;
    try {
      await clearStatistics(this._api.callWS, [
        this._params!.issue.data.statistic_id,
      ]);
    } catch (err: any) {
      await showAlertDialog(this, {
        title:
          err.code === "timeout"
            ? this._localize(
                "ui.panel.config.tools.tabs.statistics.fix_issue.clearing_timeout_title"
              )
            : this._localize(
                "ui.panel.config.tools.tabs.statistics.fix_issue.clearing_failed"
              ),
        text:
          err.code === "timeout"
            ? this._localize(
                "ui.panel.config.tools.tabs.statistics.fix_issue.clearing_timeout_text"
              )
            : err.message,
      });
    } finally {
      this._clearing = false;
      this._params?.fixedCallback!();
      this.closeDialog();
    }
  }

  static get styles(): CSSResultGroup {
    return [haStyle, haStyleDialog];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-statistics-fix": DialogStatisticsFix;
  }
}
