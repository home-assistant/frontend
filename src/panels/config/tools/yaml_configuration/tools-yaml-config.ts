import type { ContextType } from "@lit/context";
import { mdiContentCopy } from "@mdi/js";
import type { CSSResultGroup, TemplateResult, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { componentsWithService } from "../../../../common/config/components_with_service";
import { consume } from "../../../../common/decorators/consume";
import type { HASSDomCurrentTargetEvent } from "../../../../common/dom/fire_event";
import { stringCompare } from "../../../../common/string/compare";
import { copyToClipboard } from "../../../../common/util/copy-clipboard";
import "../../../../components/buttons/ha-call-service-button";
import "../../../../components/ha-alert";
import "../../../../components/ha-button";
import "../../../../components/ha-card";
import "../../../../components/ha-icon-button";
import type { HaIconButton } from "../../../../components/ha-icon-button";
import "../../../../components/ha-spinner";
import {
  apiContext,
  internationalizationContext,
  servicesContext,
} from "../../../../data/context";
import type { CheckConfigResult } from "../../../../data/core";
import { checkCoreConfig } from "../../../../data/core";
import { domainToName } from "../../../../data/integration";
import { showRestartDialog } from "../../../../dialogs/restart/show-dialog-restart";
import { haStyle } from "../../../../resources/styles";
import type { Route, TranslationDict } from "../../../../types";
import { showToast } from "../../../../util/toast";

type ReloadableDomain = Exclude<
  keyof TranslationDict["ui"]["panel"]["config"]["tools"]["tabs"]["yaml"]["section"]["reloading"],
  "heading" | "introduction" | "reload"
>;

interface TranslatedReloadableItem {
  domain: ReloadableDomain | "frontend";
  name: string;
  service?: string;
}

@customElement("tools-yaml-config")
export class ToolsYamlConfig extends LitElement {
  @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @state() private _validating = false;

  @state() private _reloadableItems: TranslatedReloadableItem[] = [];

  @state() private _validateResult?: CheckConfigResult;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: servicesContext, subscribe: true })
  private _services!: ContextType<typeof servicesContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._validateResult = undefined;
  }

  protected willUpdate(changedProperties: PropertyValues) {
    super.willUpdate(changedProperties);
    if (
      this._services &&
      (changedProperties.has("_services") || changedProperties.has("_i18n"))
    ) {
      this._reloadableItems = (
        componentsWithService(this._services, "reload") as ReloadableDomain[]
      )
        .map<TranslatedReloadableItem>((domain) => ({
          domain,
          name:
            this._i18n.localize(
              `ui.panel.config.tools.tabs.yaml.section.reloading.${domain}`
            ) ||
            this._i18n.localize(
              "ui.panel.config.tools.tabs.yaml.section.reloading.reload",
              { domain: domainToName(this._i18n.localize, domain) }
            ),
        }))
        .concat([
          {
            domain: "frontend",
            service: "reload_themes",
            name: this._i18n.localize(
              `ui.panel.config.tools.tabs.yaml.section.reloading.themes`
            ),
          },
        ])
        .sort((a, b) =>
          stringCompare(a.name, b.name, this._i18n.locale.language)
        );
    }
  }

  protected render(): TemplateResult {
    return html`
      <div class="content">
        <ha-card
          outlined
          header=${this._i18n.localize(
            "ui.panel.config.tools.tabs.yaml.section.validation.heading"
          )}
        >
          <div class="card-content">
            ${this._i18n.localize(
              "ui.panel.config.tools.tabs.yaml.section.validation.introduction"
            )}
            ${
              !this._validateResult
                ? this._validating
                  ? html`<div
                      class="validate-container layout vertical center-center"
                    >
                      <ha-spinner></ha-spinner>
                    </div> `
                  : nothing
                : html`
                    <div class="validate-result ${
                      this._validateResult.result === "invalid" ? "invalid" : ""
                    }">
                        ${
                          this._validateResult.result === "valid"
                            ? this._i18n.localize(
                                "ui.panel.config.tools.tabs.yaml.section.validation.valid"
                              )
                            : this._i18n.localize(
                                "ui.panel.config.tools.tabs.yaml.section.validation.invalid"
                              )
                        }
                    </div>

                    ${
                      this._validateResult.errors
                        ? html`<ha-alert
                            alert-type="error"
                            .title=${this._i18n.localize(
                              "ui.panel.config.tools.tabs.yaml.section.validation.errors"
                            )}
                          >
                            <!-- prettier-ignore -->
                            <pre class="validate-log">${
                              this._validateResult.errors
                            }</pre>
                            <ha-icon-button
                              slot="action"
                              .path=${mdiContentCopy}
                              .label=${this._i18n.localize(
                                "ui.panel.config.tools.tabs.yaml.section.validation.copy_errors"
                              )}
                              data-value=${this._validateResult.errors}
                              @click=${this._copyLog}
                            ></ha-icon-button>
                          </ha-alert>`
                        : ""
                    }
                    ${
                      this._validateResult.warnings
                        ? html`<ha-alert
                            alert-type="warning"
                            .title=${this._i18n.localize(
                              "ui.panel.config.tools.tabs.yaml.section.validation.warnings"
                            )}
                          >
                            <!-- prettier-ignore -->
                            <pre class="validate-log">${
                              this._validateResult.warnings
                            }</pre>
                            <ha-icon-button
                              slot="action"
                              .path=${mdiContentCopy}
                              .label=${this._i18n.localize(
                                "ui.panel.config.tools.tabs.yaml.section.validation.copy_warnings"
                              )}
                              data-value=${this._validateResult.warnings}
                              @click=${this._copyLog}
                            ></ha-icon-button>
                          </ha-alert>`
                        : ""
                    }
                  </div>
                `
            }
          </div>
          <div class="card-actions">
            <ha-button appearance="plain" @click=${this._validateConfig}>
              ${this._i18n.localize(
                "ui.panel.config.tools.tabs.yaml.section.validation.check_config"
              )}
            </ha-button>
            <ha-button
              variant="danger"
              appearance="plain"
              @click=${this._restart}
              .disabled=${this._validateResult?.result === "invalid"}
            >
              ${this._i18n.localize(
                "ui.panel.config.tools.tabs.yaml.section.server_management.restart"
              )}
            </ha-button>
          </div>
        </ha-card>
        <ha-card
          outlined
          header=${this._i18n.localize(
            "ui.panel.config.tools.tabs.yaml.section.reloading.heading"
          )}
        >
          <div class="card-content">
            ${this._i18n.localize(
              "ui.panel.config.tools.tabs.yaml.section.reloading.introduction"
            )}
          </div>
          <div class="card-actions">
            <ha-call-service-button domain="homeassistant" service="reload_all"
              >${this._i18n.localize(
                "ui.panel.config.tools.tabs.yaml.section.reloading.all"
              )}
            </ha-call-service-button>
          </div>
          <div class="card-actions">
            <ha-call-service-button
              domain="homeassistant"
              service="reload_core_config"
              >${this._i18n.localize(
                "ui.panel.config.tools.tabs.yaml.section.reloading.core"
              )}
            </ha-call-service-button>
          </div>
          ${this._reloadableItems.map(
            (reloadable) => html`
              <div class="card-actions">
                <ha-call-service-button
                  .domain=${reloadable.domain}
                  .service=${reloadable.service || "reload"}
                  >${reloadable.name}
                </ha-call-service-button>
              </div>
            `
          )}
        </ha-card>
      </div>
    `;
  }

  private async _copyLog(ev: HASSDomCurrentTargetEvent<HaIconButton>) {
    const value = ev.currentTarget.dataset.value;

    if (value === undefined) {
      return;
    }

    await copyToClipboard(value);
    showToast(this, {
      message: this._i18n.localize("ui.common.copied_clipboard"),
    });
  }

  private async _validateConfig() {
    this._validating = true;
    this._validateResult = undefined;

    this._validateResult = await checkCoreConfig(this._api.callApi);
    this._validating = false;
  }

  private async _restart() {
    await this._validateConfig();
    if (this._validateResult?.result === "invalid") {
      return;
    }
    showRestartDialog(this);
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        .validate-container {
          height: 60px;
        }

        .validate-result {
          color: var(--success-color);
          font-weight: var(--ha-font-weight-medium);
          margin: 1em 0;
          text-align: center;
        }

        .validate-result.invalid {
          color: var(--error-color);
        }

        .validate-log {
          white-space: pre-wrap;
          direction: ltr;
          margin: 0;
        }

        ha-alert + ha-alert {
          display: block;
          margin-top: var(--ha-space-2);
        }

        .content {
          padding: var(--ha-space-7) var(--ha-content-gutter) var(--ha-space-4);
          max-width: var(--ha-content-width-narrow);
          margin: 0 auto;
        }

        ha-card {
          margin-top: var(--ha-space-6);
        }

        .card-actions {
          display: flex;
          justify-content: space-between;
          padding: var(--ha-space-1);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "tools-yaml-config": ToolsYamlConfig;
  }
}
