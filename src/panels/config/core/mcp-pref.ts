import type { ContextType } from "@lit/context";
import { mdiCog, mdiContentCopy, mdiDotsVertical } from "@mdi/js";
import type { TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../../common/decorators/consume";
import { transform } from "../../../common/decorators/transform";
import { copyToClipboard } from "../../../common/util/copy-clipboard";
import "../../../components/ha-alert";
import "../../../components/ha-button";
import "../../../components/ha-card";
import "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-icon-button";
import "../../../components/ha-spinner";
import type { ConfigEntry } from "../../../data/config_entries";
import {
  deleteConfigEntry,
  enableConfigEntry,
  getConfigEntries,
} from "../../../data/config_entries";
import {
  createConfigFlow,
  handleConfigFlowStep,
} from "../../../data/config_flow";
import {
  apiContext,
  brandsAccessTokenContext,
  configContext,
  connectionContext,
  internationalizationContext,
  uiContext,
} from "../../../data/context";
import type { LLMApi } from "../../../data/llm";
import { fetchLLMApis } from "../../../data/llm";
import { showConfigFlowDialog } from "../../../dialogs/config-flow/show-dialog-config-flow";
import { showOptionsFlowDialog } from "../../../dialogs/config-flow/show-dialog-options-flow";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../dialogs/generic/show-dialog-box";
import type { HomeAssistantConfig, HomeAssistantUI } from "../../../types";
import { brandsUrl } from "../../../util/brands-url";
import { documentationUrlForVersion } from "../../../util/documentation-url";
import { showToast } from "../../../util/toast";

const MCP_SERVER_DOMAIN = "mcp_server";

@customElement("mcp-pref")
export class MCPPref extends LitElement {
  @property({ type: Boolean, reflect: true }) public narrow = false;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  private _connection!: ContextType<typeof connectionContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, string | undefined>({
    transformer: (value) => value?.config?.version,
  })
  private _haVersion?: string;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, boolean | undefined>({
    transformer: (value) => value?.themes?.darkMode,
  })
  private _darkMode?: boolean;

  @state()
  @consume({ context: brandsAccessTokenContext, subscribe: true })
  // @ts-ignore re-render trigger only, its value is never read
  private _brandsAccessToken?: string;

  @state() private _entry?: ConfigEntry | null;

  @state() private _apis?: LLMApi[];

  @state() private _error?: string;

  @state() private _enabling = false;

  private _sortedApis = memoizeOne((apis: LLMApi[], language: string) =>
    [...apis].sort((a, b) => a.name.localeCompare(b.name, language))
  );

  protected firstUpdated() {
    this._load();
  }

  protected render() {
    const enabled = this._entry && !this._entry.disabled_by;
    return html`
      <ha-card outlined>
        <div class="card-header">
          <h1>
            <img
              alt=""
              src=${brandsUrl(
                {
                  domain: MCP_SERVER_DOMAIN,
                  type: "icon",
                  darkOptimized: this._darkMode,
                },
                this._connection.hassUrl()
              )}
              crossorigin="anonymous"
              referrerpolicy="no-referrer"
            />${this._i18n.localize("ui.panel.config.mcp.header")}
          </h1>
          ${
            enabled
              ? html`
                  <div class="header-actions">
                    <ha-dropdown>
                      <ha-icon-button
                        slot="trigger"
                        .label=${this._i18n.localize("ui.common.menu")}
                        .path=${mdiDotsVertical}
                      ></ha-icon-button>
                      <ha-dropdown-item
                        variant="danger"
                        @click=${this._disable}
                      >
                        ${this._i18n.localize("ui.panel.config.mcp.disable")}
                      </ha-dropdown-item>
                    </ha-dropdown>
                  </div>
                `
              : nothing
          }
        </div>
        <div class="card-content">
          <p>
            ${this._i18n.localize(
              enabled
                ? "ui.panel.config.mcp.description"
                : "ui.panel.config.mcp.description_disabled",
              {
                documentation_link: html`<a
                  href=${documentationUrlForVersion(
                    this._haVersion ?? "",
                    "/integrations/mcp_server/"
                  )}
                  target="_blank"
                  rel="noreferrer"
                  >${this._i18n.localize("ui.panel.config.mcp.documentation")}</a
                >`,
              }
            )}
          </p>
          ${
            this._entry === undefined && this._error === undefined
              ? html`
                  <div class="loading">
                    <ha-spinner></ha-spinner>
                  </div>
                `
              : nothing
          }
          ${
            this._error !== undefined
              ? html`
                  <ha-alert
                    alert-type="error"
                    .title=${this._i18n.localize("ui.panel.config.mcp.error_load")}
                  >
                    ${this._error}
                  </ha-alert>
                `
              : nothing
          }
          ${enabled ? this._renderEnabled() : nothing}
        </div>
        ${
          this._entry === null || this._entry?.disabled_by
            ? html`
                <div class="card-actions centered">
                  <ha-button
                    appearance="filled"
                    .loading=${this._enabling}
                    .disabled=${this._enabling}
                    @click=${this._enable}
                  >
                    ${this._i18n.localize("ui.panel.config.mcp.enable")}
                  </ha-button>
                </div>
              `
            : nothing
        }
      </ha-card>
    `;
  }

  private _renderEnabled() {
    return html`
      ${this._renderUrlRow(
        this._i18n.localize("ui.panel.config.mcp.your_api_header"),
        this._mcpPath(),
        html`<ha-icon-button
          .label=${this._i18n.localize("ui.panel.config.mcp.configure")}
          .path=${mdiCog}
          @click=${this._configure}
        ></ha-icon-button>`
      )}
      ${
        this._apis?.length
          ? html`
              <p class="section">
                ${this._i18n.localize("ui.panel.config.mcp.apis_header")}
              </p>
              ${this._sortedApis(this._apis, this._i18n.locale.language).map(
                (api) => this._renderUrlRow(api.name, this._mcpPath(api.id))
              )}
            `
          : nothing
      }
    `;
  }

  private _renderUrlRow(name: string, path: string, action?: TemplateResult) {
    // Only the path is shown, so screenshots do not reveal the host
    return html`
      <div class="url-row">
        <div class="url-info">
          <span class="name">${name}</span>
          <span class="url">…${path}</span>
        </div>
        ${action}
        <ha-icon-button
          .label=${this._i18n.localize("ui.panel.config.mcp.copy_url")}
          .path=${mdiContentCopy}
          data-url=${this._connection.hassUrl(path)}
          @click=${this._copyUrl}
        ></ha-icon-button>
      </div>
    `;
  }

  private _mcpPath(apiId?: string) {
    return `/api/mcp${apiId ? `/${apiId}` : ""}`;
  }

  private async _load() {
    this._error = undefined;
    try {
      const entries = await getConfigEntries(this._api, {
        domain: MCP_SERVER_DOMAIN,
      });
      this._entry = entries.length ? entries[0] : null;
      if (this._entry && !this._entry.disabled_by) {
        this._apis = await fetchLLMApis(this._api.callWS);
      }
    } catch (err: any) {
      this._error = err?.message || "";
    }
  }

  private async _enable() {
    if (this._entry?.disabled_by) {
      await this._enableEntry(this._entry.entry_id);
      return;
    }
    this._enabling = true;
    try {
      // The config flow only asks for confirmation, so submit it directly
      let step = await createConfigFlow(this._api.callApi, MCP_SERVER_DOMAIN);
      if (step.type === "form") {
        step = await handleConfigFlowStep(this._api.callApi, step.flow_id, {});
      }
      if (step.type === "form") {
        showConfigFlowDialog(this, {
          continueFlowId: step.flow_id,
          dialogClosedCallback: () => {
            this._load();
          },
        });
        return;
      }
      await this._load();
    } catch (err: any) {
      showAlertDialog(this, {
        title: this._i18n.localize("ui.panel.config.mcp.error_enable"),
        text: err?.message,
      });
    } finally {
      this._enabling = false;
    }
  }

  private async _enableEntry(entryId: string) {
    let result: { require_restart: boolean };
    try {
      result = await enableConfigEntry(this._api.callWS, entryId);
    } catch (err: any) {
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.integrations.config_entry.disable_error"
        ),
        text: err?.message,
      });
      return;
    }
    if (result.require_restart) {
      showAlertDialog(this, {
        text: this._i18n.localize(
          "ui.panel.config.integrations.config_entry.enable_restart_confirm"
        ),
      });
    }
    await this._load();
  }

  private _configure() {
    showOptionsFlowDialog(this, this._entry!, {
      dialogClosedCallback: () => {
        this._load();
      },
    });
  }

  private async _disable() {
    const confirmed = await showConfirmationDialog(this, {
      title: this._i18n.localize("ui.panel.config.mcp.disable_confirm_title"),
      text: this._i18n.localize("ui.panel.config.mcp.disable_confirm_text"),
      confirmText: this._i18n.localize("ui.panel.config.mcp.disable"),
      destructive: true,
    });
    if (!confirmed) {
      return;
    }
    try {
      await deleteConfigEntry(this._api, this._entry!.entry_id);
    } catch (err: any) {
      showAlertDialog(this, {
        title: this._i18n.localize("ui.panel.config.mcp.error_delete_entry"),
        text: err?.message,
      });
      return;
    }
    this._entry = null;
    this._apis = undefined;
  }

  private async _copyUrl(ev: Event) {
    const url = (ev.currentTarget as HTMLElement).getAttribute("data-url")!;
    await copyToClipboard(url);
    showToast(this, {
      message: this._i18n.localize("ui.common.copied_clipboard"),
    });
  }

  static styles = css`
    .card-header {
      display: flex;
      align-items: center;
    }
    .card-header h1 {
      display: flex;
      align-items: center;
      margin: 0;
      font: inherit;
    }
    .card-header img {
      max-width: 28px;
      margin-right: 16px;
      margin-inline-end: 16px;
      margin-inline-start: initial;
    }
    .header-actions {
      display: flex;
      align-items: center;
      margin-inline-start: auto;
    }
    a {
      color: var(--primary-color);
    }
    .url-row {
      display: flex;
      align-items: center;
      gap: var(--ha-space-2);
      border: 1px solid var(--divider-color);
      border-radius: var(--ha-border-radius-lg);
      padding: var(--ha-space-2) var(--ha-space-2) var(--ha-space-2)
        var(--ha-space-4);
    }
    .url-row + .url-row {
      margin-top: var(--ha-space-2);
    }
    .url-info {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-width: 0;
    }
    .url {
      color: var(--secondary-text-color);
      font-size: var(--ha-font-size-s);
      word-break: break-all;
    }
    .section {
      margin: var(--ha-space-4) 0 var(--ha-space-2);
    }
    .loading {
      display: flex;
      justify-content: center;
      padding: var(--ha-space-6) 0;
    }
    .card-actions.centered {
      display: flex;
      justify-content: center;
      border-top: none;
      padding-top: 0;
      padding-bottom: 16px;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "mcp-pref": MCPPref;
  }
}
