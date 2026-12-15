import {
  mdiAlertCircle,
  mdiChevronDown,
  mdiCogOutline,
  mdiContentCopy,
  mdiDelete,
  mdiDevices,
  mdiDotsVertical,
  mdiDownload,
  mdiHandExtendedOutline,
  mdiHeartPulse,
  mdiPlayCircleOutline,
  mdiPlus,
  mdiProgressHelper,
  mdiReload,
  mdiReloadAlert,
  mdiRenameBox,
  mdiShapeOutline,
  mdiStopCircleOutline,
  mdiTextBoxOutline,
  mdiWrench,
} from "@mdi/js";
import type { ContextType } from "@lit/context";
import type { TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import memoizeOne from "memoize-one";
import { consume } from "../../../common/decorators/consume";
import { transform } from "../../../common/decorators/transform";
import { navigate } from "../../../common/navigate";
import { formatListWithAnds } from "../../../common/string/format-list";
import { copyToClipboard } from "../../../common/util/copy-clipboard";
import "../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/item/ha-list-item-button";
import "../../../components/item/ha-row-item";
import "../../../components/list/ha-list-base";
import {
  deleteApplicationCredential,
  fetchApplicationCredentialsConfigEntry,
} from "../../../data/application_credential";
import { getSignedPath } from "../../../data/auth";
import type { DisableConfigEntryResult } from "../../../data/config_entries";
import {
  deleteConfigEntry,
  disableConfigEntry,
  enableConfigEntry,
  ERROR_STATES,
  RECOVERABLE_STATES,
  reloadConfigEntry,
  updateConfigEntry,
} from "../../../data/config_entries";
import {
  apiContext,
  configContext,
  internationalizationContext,
  uiContext,
} from "../../../data/context";
import { groupDevicesByParent } from "../../../data/device/device_registry";
import { showConfigEntryHealthDialog } from "./show-dialog-config-entry-health";
import type { DiagnosticInfo } from "../../../data/diagnostics";
import { getConfigEntryDiagnosticsDownloadUrl } from "../../../data/diagnostics";
import type { EntityRegistryEntry } from "../../../data/entity/entity_registry";
import type { IntegrationManifest } from "../../../data/integration";
import {
  domainToName,
  fetchIntegrationManifest,
  getConfigPanelPath,
} from "../../../data/integration";
import { showConfigEntrySystemOptionsDialog } from "../../../dialogs/config-entry-system-options/show-dialog-config-entry-system-options";
import { showConfigFlowDialog } from "../../../dialogs/config-flow/show-dialog-config-flow";
import { showOptionsFlowDialog } from "../../../dialogs/config-flow/show-dialog-options-flow";
import { showSubConfigFlowDialog } from "../../../dialogs/config-flow/show-dialog-sub-config-flow";
import { haStyle } from "../../../resources/styles";
import type { HomeAssistantUI } from "../../../types";
import { documentationUrl } from "../../../util/documentation-url";
import { fileDownload } from "../../../util/file_download";
import { showToast } from "../../../util/toast";
import {
  showAlertDialog,
  showConfirmationDialog,
  showPromptDialog,
} from "../../lovelace/custom-card-helpers";
import "./ha-config-entry-device-row";
import type { ConfigEntryData } from "./ha-config-integration-page";
import "./ha-config-sub-entry-row";
import { renderConfigEntryError } from "./render-config-entry-error";
import { offerMarketplaceUninstall } from "./offer-marketplace-uninstall";

@customElement("ha-config-entry-row")
export class HaConfigEntryRow extends LitElement {
  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ attribute: false }) public manifest?: IntegrationManifest;

  @property({ attribute: false }) public diagnosticHandler?: DiagnosticInfo;

  @property({ attribute: false }) public entities!: EntityRegistryEntry[];

  @property({ attribute: false }) public data!: ConfigEntryData;

  /** The loaded integrations that lose this integration with this entry. */
  @property({ attribute: false }) public dependents?: IntegrationManifest[];

  @state() private _expanded = true;

  @state() private _devicesExpanded = true;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, HomeAssistantUI["panels"]>({
    transformer: ({ panels }) => panels,
  })
  private _panels!: HomeAssistantUI["panels"];

  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: ContextType<typeof configContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  protected render() {
    const item = this.data.entry;

    let stateText: Parameters<typeof this._i18n.localize> | undefined;
    let stateTextExtra: TemplateResult | string | undefined;
    let icon: string = mdiAlertCircle;

    if (!item.disabled_by && item.state === "not_loaded") {
      stateText = ["ui.panel.config.integrations.config_entry.not_loaded"];
    } else if (item.state === "setup_in_progress") {
      icon = mdiProgressHelper;
      stateText = [
        "ui.panel.config.integrations.config_entry.setup_in_progress",
      ];
    } else if (ERROR_STATES.includes(item.state)) {
      if (item.state === "setup_retry") {
        icon = mdiReloadAlert;
      }
      stateText = [
        `ui.panel.config.integrations.config_entry.state.${item.state}`,
      ];
      stateTextExtra = renderConfigEntryError(this._i18n, item);
    }

    const entities = this._getEntities();
    const ownDevices = [...this.data.devices, ...this.data.services];

    const allDevices = [
      ...this.data.devices,
      ...this.data.subEntries.flatMap((s) => s.devices),
    ];
    const allServices = [
      ...this.data.services,
      ...this.data.subEntries.flatMap((s) => s.services),
    ];

    const statusLine: (TemplateResult | string)[] = [];

    if (item.disabled_by) {
      statusLine.push(
        this._i18n.localize(
          "ui.panel.config.integrations.config_entry.disable.disabled_cause",
          {
            cause:
              this._i18n.localize(
                `ui.panel.config.integrations.config_entry.disable.disabled_by.${item.disabled_by}`
              ) || item.disabled_by,
          }
        )
      );
      if (item.state === "failed_unload") {
        statusLine.push(`.
        ${this._i18n.localize(
          "ui.panel.config.integrations.config_entry.disable_restart_confirm"
        )}.`);
      }
    } else if (!allDevices.length && !allServices.length && entities.length) {
      statusLine.push(
        html`<a
          href=${`/config/entities?historyBack=1&config_entry=${item.entry_id}`}
          >${this._i18n.localize(
            "ui.panel.config.integrations.config_entry.entities",
            { count: entities.length }
          )}</a
        >`
      );
    }

    const configPanel = this._configPanel(item.domain, this._panels);

    const subEntries = this.data.subEntries;

    return html` <div
      class=${classMap({
        "config-entry-wrapper": true,
        "state-not-loaded": !item.disabled_by && item.state === "not_loaded",
        "state-failed-unload": item!.state === "failed_unload",
        "state-setup": item!.state === "setup_in_progress",
        "state-error": ERROR_STATES.includes(item!.state),
        "state-disabled": item.disabled_by !== null,
      })}
    >
      <ha-row-item>
        ${
          subEntries.length || ownDevices.length
            ? html`<ha-icon-button
                class="expand-button ${classMap({ expanded: this._expanded })}"
                .path=${mdiChevronDown}
                .label=${this._i18n.localize(
                  this._expanded ? "ui.common.collapse" : "ui.common.expand"
                )}
                slot="start"
                @click=${this._toggleExpand}
              ></ha-icon-button>`
            : nothing
        }
        <div slot="headline">
          ${item.title || domainToName(this._i18n.localize, item.domain)}
        </div>
        <div slot="supporting-text">
          <div>${statusLine}</div>
          ${
            stateText
              ? html`
                  <div class="message">
                    <ha-svg-icon .path=${icon}></ha-svg-icon>
                    <div>
                      ${this._i18n.localize(...stateText)}${
                        stateTextExtra ? html`: ${stateTextExtra}` : nothing
                      }
                    </div>
                  </div>
                `
              : nothing
          }
        </div>
        ${
          item.disabled_by === "user"
            ? html`<ha-button slot="end" @click=${this._handleEnable}>
                ${this._i18n.localize("ui.common.enable")}
              </ha-button>`
            : configPanel && !stateText
              ? html`<ha-icon-button
                  .path=${mdiCogOutline}
                  .label=${this._i18n.localize(
                    "ui.panel.config.integrations.config_entry.configure"
                  )}
                  slot="end"
                  class="link"
                  href=${`/${configPanel}?config_entry=${item.entry_id}`}
                >
                </ha-icon-button>`
              : item.supports_options
                ? html`
                    <ha-icon-button
                      slot="end"
                      @click=${this._showOptions}
                      .path=${mdiCogOutline}
                      .label=${this._i18n.localize(
                        "ui.panel.config.integrations.config_entry.configure"
                      )}
                    >
                    </ha-icon-button>
                  `
                : nothing
        }
        <ha-dropdown slot="end" @wa-select=${this._handleMenuAction}>
          <ha-icon-button
            slot="trigger"
            .label=${this._i18n.localize("ui.common.menu")}
            .path=${mdiDotsVertical}
          ></ha-icon-button>
          ${
            allDevices.length
              ? html`
                  <a
                    href=${
                      allDevices.length === 1
                        ? `/config/devices/device/${allDevices[0].id}`
                        : `/config/devices/dashboard?historyBack=1&config_entry=${item.entry_id}&status=disabled`
                    }
                  >
                    <ha-dropdown-item value="devices">
                      <ha-svg-icon
                        .path=${mdiDevices}
                        slot="icon"
                      ></ha-svg-icon>
                      ${this._i18n.localize(
                        `ui.panel.config.integrations.config_entry.devices`,
                        { count: allDevices.length }
                      )}
                      <ha-icon-next slot="details"></ha-icon-next>
                    </ha-dropdown-item>
                  </a>
                `
              : nothing
          }
          ${
            allServices.length
              ? html`
                  <a
                    href=${
                      allServices.length === 1
                        ? `/config/devices/device/${allServices[0].id}`
                        : `/config/devices/dashboard?historyBack=1&config_entry=${item.entry_id}&status=disabled`
                    }
                  >
                    <ha-dropdown-item value="services">
                      <ha-svg-icon
                        .path=${mdiHandExtendedOutline}
                        slot="icon"
                      ></ha-svg-icon>
                      ${this._i18n.localize(
                        `ui.panel.config.integrations.config_entry.services`,
                        { count: allServices.length }
                      )}
                      <ha-icon-next slot="details"></ha-icon-next>
                    </ha-dropdown-item>
                  </a>
                `
              : nothing
          }
          ${
            entities.length
              ? html`
                  <a
                    href=${`/config/entities?historyBack=1&config_entry=${item.entry_id}`}
                  >
                    <ha-dropdown-item value="entities">
                      <ha-svg-icon
                        .path=${mdiShapeOutline}
                        slot="icon"
                      ></ha-svg-icon>
                      ${this._i18n.localize(
                        `ui.panel.config.integrations.config_entry.entities`,
                        { count: entities.length }
                      )}
                      <ha-icon-next slot="details"></ha-icon-next>
                    </ha-dropdown-item>
                  </a>
                `
              : nothing
          }
          ${
            ERROR_STATES.includes(item.state)
              ? html`
                  <a
                    href=${`/config/logs?search=${encodeURIComponent(item.domain)}`}
                  >
                    <ha-dropdown-item value="logs">
                      <ha-svg-icon
                        slot="icon"
                        .path=${mdiTextBoxOutline}
                      ></ha-svg-icon>
                      ${this._i18n.localize("ui.panel.config.logs.caption")}
                      <ha-icon-next slot="details"></ha-icon-next>
                    </ha-dropdown-item>
                  </a>
                `
              : nothing
          }
          <ha-dropdown-item value="health">
            <ha-svg-icon slot="icon" .path=${mdiHeartPulse}></ha-svg-icon>
            ${this._i18n.localize(
              "ui.panel.config.integrations.config_entry.health.menu"
            )}
          </ha-dropdown-item>
          ${
            !item.disabled_by &&
            RECOVERABLE_STATES.includes(item.state) &&
            item.supports_unload &&
            item.source !== "system"
              ? html`
                  <ha-dropdown-item value="reload">
                    <ha-svg-icon slot="icon" .path=${mdiReload}></ha-svg-icon>
                    ${this._i18n.localize(
                      "ui.panel.config.integrations.config_entry.reload"
                    )}
                  </ha-dropdown-item>
                `
              : nothing
          }

          <ha-dropdown-item value="rename">
            <ha-svg-icon slot="icon" .path=${mdiRenameBox}></ha-svg-icon>
            ${this._i18n.localize(
              "ui.panel.config.integrations.config_entry.rename"
            )}
          </ha-dropdown-item>

          <ha-dropdown-item value="copy">
            <ha-svg-icon slot="icon" .path=${mdiContentCopy}></ha-svg-icon>
            ${this._i18n.localize(
              "ui.panel.config.integrations.config_entry.copy"
            )}
          </ha-dropdown-item>

          ${Object.keys(item.supported_subentry_types).map(
            (flowType) =>
              html`<ha-dropdown-item value="subentry_${flowType}">
                <ha-svg-icon slot="icon" .path=${mdiPlus}></ha-svg-icon>
                ${this._i18n.localize(
                  `component.${item.domain}.config_subentries.${flowType}.initiate_flow.user`
                )}
              </ha-dropdown-item>`
          )}

          <wa-divider></wa-divider>

          ${
            this.diagnosticHandler && item.state === "loaded"
              ? html`
                  <a
                    href=${getConfigEntryDiagnosticsDownloadUrl(item.entry_id)}
                    target="_blank"
                    rel="noreferrer"
                    @click=${this._signUrl}
                  >
                    <ha-dropdown-item value="diagnostics">
                      <ha-svg-icon
                        slot="icon"
                        .path=${mdiDownload}
                      ></ha-svg-icon>
                      ${this._i18n.localize(
                        "ui.panel.config.integrations.config_entry.download_diagnostics"
                      )}
                    </ha-dropdown-item>
                  </a>
                `
              : nothing
          }
          ${
            !item.disabled_by &&
            item.supports_reconfigure &&
            item.source !== "system"
              ? html`
                  <ha-dropdown-item value="reconfigure">
                    <ha-svg-icon slot="icon" .path=${mdiWrench}></ha-svg-icon>
                    ${this._i18n.localize(
                      "ui.panel.config.integrations.config_entry.reconfigure"
                    )}
                  </ha-dropdown-item>
                `
              : nothing
          }

          <ha-dropdown-item value="system_options">
            <ha-svg-icon slot="icon" .path=${mdiCogOutline}></ha-svg-icon>
            ${this._i18n.localize(
              "ui.panel.config.integrations.config_entry.system_options"
            )}
          </ha-dropdown-item>
          ${
            item.disabled_by === "user"
              ? html`
                  <ha-dropdown-item value="enable">
                    <ha-svg-icon
                      slot="icon"
                      .path=${mdiPlayCircleOutline}
                    ></ha-svg-icon>
                    ${this._i18n.localize("ui.common.enable")}
                  </ha-dropdown-item>
                `
              : item.source !== "system"
                ? html`
                    <ha-dropdown-item variant="danger" value="disable">
                      <ha-svg-icon
                        slot="icon"
                        .path=${mdiStopCircleOutline}
                      ></ha-svg-icon>
                      ${this._i18n.localize("ui.common.disable")}
                    </ha-dropdown-item>
                  `
                : nothing
          }
          ${
            item.source !== "system"
              ? html`
                  <ha-dropdown-item variant="danger" value="delete">
                    <ha-svg-icon slot="icon" .path=${mdiDelete}></ha-svg-icon>
                    ${this._i18n.localize(
                      "ui.panel.config.integrations.config_entry.delete"
                    )}
                  </ha-dropdown-item>
                `
              : nothing
          }
        </ha-dropdown>
      </ha-row-item>
      <ha-list-base>
        ${
          this._expanded
            ? subEntries.length
              ? html`${
                  ownDevices.length
                    ? html`<div class="devices">
                        <ha-list-item-button
                          @click=${this._toggleOwnDevices}
                          class="toggle-devices-row ${classMap({
                            expanded: this._devicesExpanded,
                          })}"
                        >
                          <ha-svg-icon
                            class="expand-icon ${classMap({
                              expanded: this._devicesExpanded,
                            })}"
                            .path=${mdiChevronDown}
                            slot="start"
                          ></ha-svg-icon>
                          <span slot="headline"
                            >${this._i18n.localize(
                              "ui.panel.config.integrations.config_entry.devices_without_subentry"
                            )}</span
                          >
                        </ha-list-item-button>
                        ${
                          this._devicesExpanded
                            ? groupDevicesByParent(ownDevices).map(
                                ({ device, isChild, isLastChild }) =>
                                  html`<ha-config-entry-device-row
                                    .narrow=${this.narrow}
                                    .entry=${item}
                                    .device=${device}
                                    .entities=${entities}
                                    .isChild=${isChild}
                                    .isLastChild=${isLastChild}
                                  ></ha-config-entry-device-row>`
                              )
                            : nothing
                        }
                      </div>`
                    : nothing
                }
                ${subEntries.map(
                  (subEntryData) => html`
                    <ha-config-sub-entry-row
                      .narrow=${this.narrow}
                      .manifest=${this.manifest}
                      .diagnosticHandler=${this.diagnosticHandler}
                      .entities=${this.entities}
                      .entry=${item}
                      .data=${subEntryData}
                      data-entry-id=${item.entry_id}
                    ></ha-config-sub-entry-row>
                  `
                )}`
              : html`
                  ${groupDevicesByParent(ownDevices).map(
                    ({ device, isChild, isLastChild }) =>
                      html`<ha-config-entry-device-row
                        .narrow=${this.narrow}
                        .entry=${item}
                        .device=${device}
                        .entities=${entities}
                        .isChild=${isChild}
                        .isLastChild=${isLastChild}
                      ></ha-config-entry-device-row>`
                  )}
                `
            : nothing
        }
      </ha-list-base>
    </div>`;
  }

  private _configPanel = memoizeOne(getConfigPanelPath);

  private _getEntities = (): EntityRegistryEntry[] =>
    this.entities.filter(
      (entity) => entity.config_entry_id === this.data.entry.entry_id
    );

  private _toggleExpand() {
    this._expanded = !this._expanded;
  }

  private _toggleOwnDevices() {
    this._devicesExpanded = !this._devicesExpanded;
  }

  private _handleMenuAction = (ev: HaDropdownSelectEvent) => {
    ev.stopPropagation();
    const value = ev.detail.item.value;
    if (value === "reload") {
      this._handleReload();
      return;
    }
    if (value === "health") {
      showConfigEntryHealthDialog(this, {
        entry: this.data.entry,
        entities: this._getEntities(),
        manifest: this.manifest,
      });
      return;
    }
    if (value === "rename") {
      this._handleRename();
      return;
    }
    if (value === "copy") {
      this._handleCopy();
      return;
    }
    if (value === "reconfigure") {
      this._handleReconfigure();
      return;
    }
    if (value === "system_options") {
      this._handleSystemOptions();
      return;
    }
    if (value === "enable") {
      this._handleEnable();
      return;
    }
    if (value === "disable") {
      this._handleDisable();
      return;
    }
    if (value === "delete") {
      this._handleDelete();
      return;
    }
    if (value?.startsWith("subentry_")) {
      const flowType = value.substring(9);
      this._addSubEntry(flowType);
    }
    // devices, services, entities, diagnostics are handled by href navigation
  };

  private _showOptions() {
    showOptionsFlowDialog(this, this.data.entry, { manifest: this.manifest });
  }

  // Return an application credentials id for this config entry to prompt the
  // user for removal. This is best effort so we don't stop overall removal
  // if the integration isn't loaded or there is some other error.
  private async _applicationCredentialForRemove(entryId: string) {
    try {
      return (
        await fetchApplicationCredentialsConfigEntry(this._api.callWS, entryId)
      ).application_credentials_id;
    } catch (_err: any) {
      // We won't prompt the user to remove credentials
      return null;
    }
  }

  private async _removeApplicationCredential(applicationCredentialsId: string) {
    const confirmed = await showConfirmationDialog(this, {
      title: this._i18n.localize(
        "ui.panel.config.integrations.config_entry.application_credentials.delete_title"
      ),
      text: html`${this._i18n.localize(
          "ui.panel.config.integrations.config_entry.application_credentials.delete_prompt"
        )},
        <br />
        <br />
        ${this._i18n.localize(
          "ui.panel.config.integrations.config_entry.application_credentials.delete_detail"
        )}
        <br />
        <br />
        <a
          href=${documentationUrl(
            this._hassConfig,
            "/integrations/application_credentials/"
          )}
          target="_blank"
          rel="noreferrer"
        >
          ${this._i18n.localize(
            "ui.panel.config.integrations.config_entry.application_credentials.learn_more"
          )}
        </a>`,
      destructive: true,
      confirmText: this._i18n.localize("ui.common.remove"),
      dismissText: this._i18n.localize(
        "ui.panel.config.integrations.config_entry.application_credentials.dismiss"
      ),
    });
    if (!confirmed) {
      return;
    }
    try {
      await deleteApplicationCredential(
        this._api.callWS,
        applicationCredentialsId
      );
    } catch (err: any) {
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.integrations.config_entry.application_credentials.delete_error_title"
        ),
        text: err.message,
      });
    }
  }

  private _handleReload = async () => {
    const result = await reloadConfigEntry(
      this._api.callApi,
      this.data.entry.entry_id
    );
    const locale_key = result.require_restart
      ? "reload_restart_confirm"
      : "reload_confirm";
    // The row can move between sections when the entry state changes on reload
    const host =
      (this.isConnected
        ? this
        : document.querySelector<HTMLElement>("home-assistant")) ?? this;
    showToast(host, {
      message: this._i18n.localize(
        `ui.panel.config.integrations.config_entry.${locale_key}`
      ),
    });
  };

  private _handleReconfigure = async () => {
    showConfigFlowDialog(this, {
      startFlowHandler: this.data.entry.domain,
      manifest: await fetchIntegrationManifest(
        this._api,
        this.data.entry.domain
      ),
      entryId: this.data.entry.entry_id,
      navigateToResult: true,
    });
  };

  private _handleCopy = async () => {
    await copyToClipboard(this.data.entry.entry_id);
    showToast(this, {
      message:
        this._i18n.localize("ui.common.copied_clipboard") ||
        "Copied to clipboard",
    });
  };

  private _handleRename = async () => {
    const newName = await showPromptDialog(this, {
      title: this._i18n.localize("ui.panel.config.integrations.rename_dialog"),
      defaultValue: this.data.entry.title,
      inputLabel: this._i18n.localize(
        "ui.panel.config.integrations.rename_input_label"
      ),
    });
    if (newName === null) {
      return;
    }
    await updateConfigEntry(this._api.callWS, this.data.entry.entry_id, {
      title: newName,
    });
  };

  private async _signUrl(ev) {
    const anchor = ev.currentTarget;
    ev.preventDefault();
    const signedUrl = await getSignedPath(
      this._api.callWS,
      anchor.getAttribute("href")
    );
    fileDownload(signedUrl.path);
  }

  private _handleDisable = async () => {
    const entryId = this.data.entry.entry_id;

    const confirmed = await showConfirmationDialog(this, {
      title: this._i18n.localize(
        "ui.panel.config.integrations.config_entry.disable_confirm_title",
        { title: this.data.entry.title }
      ),
      text: this._i18n.localize(
        "ui.panel.config.integrations.config_entry.disable_confirm_text"
      ),
      confirmText: this._i18n.localize("ui.common.disable"),
      dismissText: this._i18n.localize("ui.common.cancel"),
      destructive: true,
    });

    if (!confirmed) {
      return;
    }
    let result: DisableConfigEntryResult;
    try {
      result = await disableConfigEntry(this._api.callWS, entryId);
    } catch (err: any) {
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.integrations.config_entry.disable_error"
        ),
        text: err.message,
      });
      return;
    }
    if (result.require_restart) {
      showAlertDialog(this, {
        text: this._i18n.localize(
          "ui.panel.config.integrations.config_entry.disable_restart_confirm"
        ),
      });
    }
  };

  private _handleEnable = async () => {
    const entryId = this.data.entry.entry_id;

    let result: DisableConfigEntryResult;
    try {
      result = await enableConfigEntry(this._api.callWS, entryId);
    } catch (err: any) {
      showAlertDialog(this, {
        title: this._i18n.localize(
          "ui.panel.config.integrations.config_entry.disable_error"
        ),
        text: err.message,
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
  };

  private _handleDelete = async () => {
    const entryId = this.data.entry.entry_id;

    const applicationCredentialsId =
      await this._applicationCredentialForRemove(entryId);

    const text = this._i18n.localize(
      "ui.panel.config.integrations.config_entry.delete_confirm_text"
    );
    const confirmed = await showConfirmationDialog(this, {
      title: this._i18n.localize(
        "ui.panel.config.integrations.config_entry.delete_confirm_title",
        { title: this.data.entry.title }
      ),
      text: this.dependents?.length
        ? html`${text}<br /><br />${this._i18n.localize(
              "ui.panel.config.integrations.config_entry.delete_confirm_dependents",
              {
                count: this.dependents.length,
                integrations: formatListWithAnds(
                  this._i18n.locale,
                  this.dependents.map((manifest) =>
                    domainToName(this._i18n.localize, manifest.domain, manifest)
                  )
                ),
                name: domainToName(
                  this._i18n.localize,
                  this.data.entry.domain,
                  this.manifest
                ),
              }
            )}`
        : text,
      confirmText: this._i18n.localize("ui.common.delete"),
      dismissText: this._i18n.localize("ui.common.cancel"),
      destructive: true,
    });

    if (!confirmed) {
      return;
    }
    const result = await deleteConfigEntry(this._api, entryId);

    const restartAlert = result.require_restart
      ? showAlertDialog(this, {
          text: this._i18n.localize(
            "ui.panel.config.integrations.config_entry.restart_confirm"
          ),
        })
      : undefined;
    const credentialPrompt = applicationCredentialsId
      ? this._removeApplicationCredential(applicationCredentialsId)
      : undefined;

    // Only a custom integration can come from the Marketplace
    if (this.manifest?.is_built_in) {
      return;
    }

    // Asked after what deleting the entry asked, uninstalling can take this
    // row away with the dialogs it opened
    await Promise.all([restartAlert, credentialPrompt]);
    if (
      await offerMarketplaceUninstall(
        this,
        this._api.callWS,
        this._i18n.localize,
        this._i18n.loadBackendTranslation,
        this._hassConfig.config,
        this.data.entry.domain
      )
    ) {
      // Nothing of the integration is left to show on its page
      navigate("/config/integrations/dashboard", { replace: true });
    }
  };

  private _handleSystemOptions = () => {
    showConfigEntrySystemOptionsDialog(this, {
      entry: this.data.entry,
      manifest: this.manifest,
    });
  };

  private _addSubEntry = (flowType: string) => {
    showSubConfigFlowDialog(this, this.data.entry, flowType, {
      startFlowHandler: this.data.entry.entry_id,
    });
  };

  static styles = [
    haStyle,
    css`
      :host {
        display: block;
        position: relative;
      }
      :host(.highlight)::after {
        position: absolute;
        inset: 0;
        pointer-events: none;
        border-radius: var(--ha-card-border-radius, var(--ha-border-radius-lg));
        box-shadow:
          0 0 0 1px rgba(var(--rgb-info-color), 0.5),
          0 0 12px rgba(var(--rgb-info-color), 0.28);
        content: "";
      }
      .expand-button {
        margin: 0 -12px;
        transition: transform 150ms cubic-bezier(0.4, 0, 0.2, 1);
      }
      .expand-button.expanded {
        transform: rotate(180deg);
      }
      .expand-icon {
        transition: transform 150ms cubic-bezier(0.4, 0, 0.2, 1);
      }
      .expand-icon.expanded {
        transform: rotate(180deg);
      }
      .config-entry-wrapper {
        border: 1px solid var(--divider-color);
        border-radius: var(--ha-card-border-radius, var(--ha-border-radius-lg));
        background-color: var(--card-background-color);
      }
      :host([narrow]) {
        margin-left: -12px;
        margin-right: -12px;
      }
      .devices {
        border: 1px solid var(--divider-color);
        border-radius: var(--ha-card-border-radius, var(--ha-border-radius-lg));
        margin: 16px;
        margin-top: 0;
        background-color: var(--card-background-color);
      }
      ha-icon-button {
        color: var(--ha-color-fill-neutral-loud-resting);
      }
      ha-icon-button.link {
        color: var(--ha-color-text-secondary);
      }
      .toggle-devices-row {
        overflow: hidden;
        border-radius: var(--ha-card-border-radius, var(--ha-border-radius-lg));
      }
      .toggle-devices-row.expanded {
        border-bottom-left-radius: 0;
        border-bottom-right-radius: 0;
      }
      ha-dropdown a {
        text-decoration: none;
      }
      .state-error {
        --state-message-color: var(--ha-color-on-danger-normal);
        background-color: var(--ha-color-fill-danger-quiet-resting);
      }
      .state-failed-unload {
        --state-message-color: var(--ha-color-on-warning-normal);
      }
      .state-not-loaded {
        --state-message-color: var(--ha-color-text-primary);
      }
      .state-failed-unload,
      .state-not-loaded {
        background-color: var(--ha-color-fill-warning-quiet-resting);
      }
      .state-setup {
        --state-message-color: var(--ha-color-text-secondary);
      }
      .state-disabled [slot="headline"],
      .state-disabled [slot="supporting-text"] {
        color: var(--ha-color-text-disabled);
      }
      .message {
        display: flex;
        align-items: center;
        gap: var(--ha-space-2);
        font-weight: var(--ha-font-weight-bold);
      }
      .message ha-svg-icon {
        flex-shrink: 0;
        color: var(--state-message-color);
      }
      .message div {
        flex: 1;
        white-space: normal;
        overflow-wrap: break-word;
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 7;
        overflow: hidden;
        text-overflow: ellipsis;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-entry-row": HaConfigEntryRow;
  }
}
