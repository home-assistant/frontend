import type { ContextType } from "@lit/context";
import { mdiHelpCircleOutline } from "@mdi/js";
import { ERR_CONNECTION_LOST } from "home-assistant-js-websocket";
import { dump, JSON_SCHEMA, load } from "js-yaml";
import type { CSSResultGroup, TemplateResult, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { ifDefined } from "lit/directives/if-defined";
import { styleMap } from "lit/directives/style-map";
import { until } from "lit/directives/until";
import memoizeOne from "memoize-one";
import { consume } from "../../../../common/decorators/consume";
import { storage } from "../../../../common/decorators/storage";
import type { HASSDomEvent } from "../../../../common/dom/fire_event";
import { computeDomain } from "../../../../common/entity/compute_domain";
import { computeObjectId } from "../../../../common/entity/compute_object_id";
import {
  hasTemplate,
  isTemplate,
} from "../../../../common/string/has-template";
import type { LocalizeFunc } from "../../../../common/translations/localize";
import { sanitizeHttpUrl } from "../../../../common/url/sanitize-http-url";
import { sanitizeNavigationPath } from "../../../../common/url/sanitize-navigation-path";
import { extractSearchParam } from "../../../../common/url/search-params";
import { copyToClipboard } from "../../../../common/util/copy-clipboard";
import type { HaProgressButton } from "../../../../components/buttons/ha-progress-button";
import { showToast } from "../../../../util/toast";

import "../../../../components/entity/ha-entity-picker";
import "../../../../components/ha-alert";
import "../../../../components/ha-button";
import "../../../../components/ha-button-toggle-group";
import "../../../../components/ha-card";
import "../../../../components/buttons/ha-progress-button";
import "../../../../components/ha-expansion-panel";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-service-control";
import "../../../../components/ha-service-picker";
import "../../../../components/ha-yaml-editor";
import type { HaYamlEditor } from "../../../../components/ha-yaml-editor";
import {
  apiContext,
  configContext,
  internationalizationContext,
  servicesContext,
} from "../../../../data/context";
import { forwardHaptic } from "../../../../data/haptics";
import type { Action, ServiceAction } from "../../../../data/script";
import { migrateAutomationAction } from "../../../../data/script";
import {
  callExecuteScript,
  getServiceFieldDefaults,
  getServiceFieldVisibility,
  getServiceHiddenFields,
  serviceCallWillDisconnect,
} from "../../../../data/service";
import type { ServiceField } from "../../../../data/service";
import { haStyle } from "../../../../resources/styles";
import { performActionYamlSchema } from "../../automation/automation-yaml-schema";
import type { HomeAssistant, ToggleButton } from "../../../../types";
import { documentationUrlForVersion } from "../../../../util/documentation-url";
import { resolveMediaSource } from "../../../../data/media_source";
import { MatchMinHeightMixin } from "../../../../mixins/match-min-height-mixin";
import { withViewTransition } from "../../../../common/util/view-transition";
import { KeyboardShortcutMixin } from "../../../../mixins/keyboard-shortcut-mixin";

@customElement("tools-action")
class HaPanelDevAction extends MatchMinHeightMixin(
  KeyboardShortcutMixin(LitElement)
) {
  @property({ type: Boolean }) public narrow = false;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: servicesContext, subscribe: true })
  private _services!: ContextType<typeof servicesContext>;

  @state()
  @consume({
    context: configContext,
    subscribe: true,
    transform: (value) => value?.config?.version,
  })
  private _haVersion?: string;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _uiAvailable = true;

  @state() private _response?: {
    domain: string;
    service: string;
    result: Record<string, any> | null;
    media?: Promise<TemplateResult | typeof nothing>;
  };

  @state() private _error?: string;

  private _yamlValid = true;

  @state()
  @storage({
    key: "panel-dev-action-state-service-data",
    state: true,
    subscribe: false,
  })
  private _serviceData?: ServiceAction = { action: "", target: {}, data: {} };

  @state()
  @storage({
    key: "panel-dev-action-state-yaml-mode",
    state: true,
    subscribe: false,
  })
  private _yamlMode = false;

  @query("#yaml-editor") private _yamlEditor?: HaYamlEditor;

  @query(".ui-mode-content") private _uiModeContent?: HTMLElement;

  protected get matchMinHeightTarget(): HTMLElement | null {
    return this._yamlMode ? null : (this._uiModeContent ?? null);
  }

  protected willUpdate() {
    if (
      !this.hasUpdated &&
      this._serviceData?.action &&
      typeof this._serviceData.action !== "string"
    ) {
      this._serviceData.action = "";
    }
  }

  protected firstUpdated(params: PropertyValues<this>) {
    super.firstUpdated(params);
    this._i18n.loadBackendTranslation("services");
    this._i18n.loadBackendTranslation("selector");

    const serviceParam = extractSearchParam("service");
    if (serviceParam) {
      this._serviceData = {
        action: serviceParam,
        target: {},
        data: {},
      };
      if (this._yamlMode) {
        this.updateComplete.then(() =>
          this._yamlEditor?.setValue(this._serviceData)
        );
      }
    }
    this._checkUiSupported();
  }

  protected render() {
    const { target, fields } = this._fields(
      this._services,
      this._serviceData?.action
    );

    const modeButtons: ToggleButton[] = [
      {
        label: this._i18n.localize(
          "ui.panel.config.tools.tabs.actions.ui_mode"
        ),
        value: "ui",
      },
      {
        label: this._i18n.localize(
          "ui.panel.config.tools.tabs.actions.yaml_mode"
        ),
        value: "yaml",
      },
    ];

    const domain = this._serviceData?.action
      ? computeDomain(this._serviceData?.action)
      : undefined;

    const serviceName = this._serviceData?.action
      ? computeObjectId(this._serviceData?.action)
      : undefined;

    const descriptionPlaceholders =
      domain && serviceName
        ? this._services?.[domain]?.[serviceName]?.description_placeholders
        : undefined;

    return html`
      <div class="content">
        <ha-card>
          <div class="card-header">
            <div class="header-row">
              <div class="header-title">
                ${this._i18n.localize(
                  "ui.panel.config.tools.tabs.actions.title"
                )}
              </div>
              <ha-button-toggle-group
                size="s"
                class="yaml-mode-toggle"
                .buttons=${modeButtons}
                .active=${this._yamlMode ? "yaml" : "ui"}
                .disabled=${!this._uiAvailable}
                @value-changed=${this._modeChanged}
              ></ha-button-toggle-group>
            </div>
            <p class="secondary">
              ${this._i18n.localize(
                "ui.panel.config.tools.tabs.actions.description"
              )}
            </p>
          </div>
          ${
            this._yamlMode
              ? html`<div
                  class="card-content"
                  style=${styleMap(this._matchMinHeightStyle)}
                >
                  <ha-service-picker
                    .value=${this._serviceData?.action}
                    @value-changed=${this._serviceChanged}
                    show-service-id
                  ></ha-service-picker>
                  <ha-yaml-editor
                    id="yaml-editor"
                    .defaultValue=${this._serviceData}
                    .yamlFieldSchema=${performActionYamlSchema(
                      this._i18n.localize,
                      this._services
                    )}
                    @value-changed=${this._yamlChanged}
                  ></ha-yaml-editor>
                </div>`
              : html`
                  <ha-service-control
                    .value=${this._serviceData}
                    .narrow=${this.narrow}
                    show-service-id
                    @value-changed=${this._serviceDataChanged}
                    class="card-content ui-mode-content"
                  ></ha-service-control>
                `
          }
          ${
            this._error !== undefined
              ? html`<ha-alert alert-type="error">${this._error}</ha-alert>`
              : nothing
          }
          <div class="card-actions">
            ${
              !this._uiAvailable
                ? html`<span class="error"
                    >${this._i18n.localize(
                      "ui.panel.config.tools.tabs.actions.no_template_ui_support"
                    )}</span
                  >`
                : nothing
            }
            <ha-progress-button raised @click=${this._callService}>
              ${this._i18n.localize(
                "ui.panel.config.tools.tabs.actions.call_service"
              )}
            </ha-progress-button>
          </div>
        </ha-card>
      </div>
      ${
        this._response?.result
          ? html`<div class="content response">
              <ha-card
                .header=${this._i18n.localize(
                  "ui.panel.config.tools.tabs.actions.response"
                )}
              >
                <div class="card-content">
                  <ha-yaml-editor
                    read-only
                    auto-update
                    has-extra-actions
                    .value=${this._response.result}
                  >
                    <ha-button
                      appearance="plain"
                      slot="extra-actions"
                      @click=${this._copyTemplate}
                      >${this._i18n.localize(
                        "ui.panel.config.tools.tabs.actions.copy_clipboard_template"
                      )}</ha-button
                    >
                  </ha-yaml-editor>
                  ${until(this._response.media)}
                </div>
              </ha-card>
            </div>`
          : nothing
      }
      ${
        (this._yamlMode ? fields : this._filterSelectorFields(fields)).length
          ? html`<div class="content">
              <ha-expansion-panel
                .header=${
                  this._yamlMode
                    ? this._i18n.localize(
                        "ui.panel.config.tools.tabs.actions.all_parameters"
                      )
                    : this._i18n.localize(
                        "ui.panel.config.tools.tabs.actions.yaml_parameters"
                      )
                }
                outlined
                .expanded=${this._yamlMode}
              >
                ${
                  this._yamlMode
                    ? html`<div class="description">
                        <h3>
                          ${
                            target
                              ? html`
                                  ${this._i18n.localize(
                                    "ui.panel.config.tools.tabs.actions.accepts_target"
                                  )}
                                `
                              : ""
                          }
                        </h3>
                        ${
                          this._serviceData?.action
                            ? html` <a
                                href=${documentationUrlForVersion(
                                  this._haVersion ?? "",
                                  "/integrations/" +
                                    computeDomain(this._serviceData?.action)
                                )}
                                title=${this._i18n.localize(
                                  "ui.components.service-control.integration_doc"
                                )}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <ha-icon-button
                                  class="help-icon"
                                  .path=${mdiHelpCircleOutline}
                                  .label=${this._i18n.localize("ui.common.help")}
                                ></ha-icon-button>
                              </a>`
                            : ""
                        }
                      </div>`
                    : ""
                }
                <table class="attributes">
                  <tr>
                    <th>
                      ${this._i18n.localize(
                        "ui.panel.config.tools.tabs.actions.column_parameter"
                      )}
                    </th>
                    <th>
                      ${this._i18n.localize(
                        "ui.panel.config.tools.tabs.actions.column_description"
                      )}
                    </th>
                    <th>
                      ${this._i18n.localize(
                        "ui.panel.config.tools.tabs.actions.column_example"
                      )}
                    </th>
                  </tr>
                  ${(this._yamlMode
                    ? fields
                    : this._filterSelectorFields(fields)
                  ).map(
                    (field) =>
                      html` <tr>
                        <td><pre>${field.key}</pre></td>
                        <td>
                          ${
                            this._i18n.localize(
                              `component.${domain}.services.${serviceName}.fields.${field.key}.description`,
                              descriptionPlaceholders
                            ) || field.description
                          }
                        </td>
                        <td>
                          ${
                            this._i18n.localize(
                              `component.${domain}.services.${serviceName}.fields.${field.key}.example`,
                              descriptionPlaceholders
                            ) ||
                            (typeof field.example === "object"
                              ? html`<pre>${dump(field.example)}</pre>`
                              : field.example)
                          }
                        </td>
                      </tr>`
                  )}
                </table>
                ${
                  this._yamlMode
                    ? html`<ha-button
                        appearance="plain"
                        @click=${this._fillExampleData}
                        >${this._i18n.localize(
                          "ui.panel.config.tools.tabs.actions.fill_example_data"
                        )}</ha-button
                      >`
                    : ""
                }
              </ha-expansion-panel>
            </div>`
          : ""
      }
    `;
  }

  private async _copyTemplate(): Promise<void> {
    await copyToClipboard(
      `{% set ${this._serviceData?.response_variable || "action_response"} = ${JSON.stringify(this._response!.result)} %}`
    );
    showToast(this, {
      message: this._i18n.localize("ui.common.copied_clipboard"),
    });
  }

  private _filterSelectorFields = memoizeOne((fields) =>
    fields.filter((field) => !field.selector)
  );

  private _validateServiceData = (
    serviceData: ServiceAction | undefined,
    fields,
    target,
    visibility: ReturnType<typeof getServiceFieldVisibility>,
    defaults: ReturnType<typeof getServiceFieldDefaults>,
    yamlMode: boolean,
    localize: LocalizeFunc
  ): string | undefined => {
    const errorCategory = yamlMode ? "yaml" : "ui";
    if (!serviceData?.action) {
      return localize(
        `ui.panel.config.tools.tabs.actions.errors.${errorCategory}.no_action`
      );
    }
    const domain = computeDomain(serviceData.action);
    const service = computeObjectId(serviceData.action);
    if (!domain || !service) {
      return localize(
        `ui.panel.config.tools.tabs.actions.errors.${errorCategory}.invalid_action`
      );
    }
    const dataIsTemplate =
      typeof serviceData.data === "string" && isTemplate(serviceData.data);
    const hidden = dataIsTemplate
      ? new Set<string>()
      : getServiceHiddenFields(visibility, defaults, serviceData.data);
    if (
      target &&
      !dataIsTemplate &&
      !serviceData.target &&
      !serviceData.data?.entity_id &&
      !serviceData.data?.device_id &&
      !serviceData.data?.area_id
    ) {
      return localize(
        `ui.panel.config.tools.tabs.actions.errors.${errorCategory}.no_target`
      );
    }
    for (const field of fields) {
      if (
        field.required &&
        !dataIsTemplate &&
        !hidden.has(field.key) &&
        (!serviceData.data || serviceData.data[field.key] === undefined)
      ) {
        return localize(
          `ui.panel.config.tools.tabs.actions.errors.${errorCategory}.missing_required_field`,
          { key: field.key }
        );
      }
    }
    return undefined;
  };

  private _fields = memoizeOne(
    (
      serviceDomains: HomeAssistant["services"],
      domainService: string | undefined
    ): {
      target: boolean;
      fields: any[];
      visibility: ReturnType<typeof getServiceFieldVisibility>;
      defaults: ReturnType<typeof getServiceFieldDefaults>;
    } => {
      if (!serviceDomains || !domainService) {
        return { target: false, fields: [], visibility: [], defaults: {} };
      }
      const domain = computeDomain(domainService);
      const service = computeObjectId(domainService);
      if (!(domain in serviceDomains)) {
        return { target: false, fields: [], visibility: [], defaults: {} };
      }
      if (!(service in serviceDomains[domain])) {
        return { target: false, fields: [], visibility: [], defaults: {} };
      }
      const target = "target" in serviceDomains[domain][service];
      const fields = serviceDomains[domain][service].fields;
      const result: (ServiceField & { key: string })[] = [];

      const getFields = (flds: Record<string, ServiceField>) => {
        Object.keys(flds).forEach((field) => {
          const fieldData = flds[field];
          if (fieldData.fields) {
            getFields(fieldData.fields);
          } else {
            result.push({
              key: field,
              ...fieldData,
            });
          }
        });
      };

      getFields(fields as Record<string, ServiceField>);

      return {
        target,
        fields: result,
        visibility: getServiceFieldVisibility(fields),
        defaults: getServiceFieldDefaults(fields),
      };
    }
  );

  private async _callService(ev: Event) {
    const button = ev.currentTarget as HaProgressButton;

    if (this._yamlMode && !this._yamlValid) {
      forwardHaptic(this, "failure");
      button.actionError();
      this._error = this._i18n.localize(
        "ui.panel.config.tools.tabs.actions.errors.yaml.invalid_yaml"
      );
      return;
    }

    const { target, fields, visibility, defaults } = this._fields(
      this._services,
      this._serviceData?.action
    );

    this._error = this._validateServiceData(
      this._serviceData,
      fields,
      target,
      visibility,
      defaults,
      this._yamlMode,
      this._i18n.localize
    );

    if (this._error !== undefined) {
      forwardHaptic(this, "failure");
      button.actionError();
      return;
    }
    const [domain, service] = this._serviceData!.action!.split(".", 2);
    const script: Action[] = [];
    if (
      this._services?.[domain]?.[service] &&
      "response" in this._services[domain][service]
    ) {
      script.push({
        ...this._serviceData!,
        response_variable: "service_result",
      });
      script.push({ stop: "done", response_variable: "service_result" });
    } else {
      script.push(this._serviceData!);
    }
    button.progress = true;
    try {
      const result = (await callExecuteScript(this._api.callWS, script))
        .response;
      this._response = {
        domain,
        service,
        result,
        media:
          result && "media_source_id" in result
            ? resolveMediaSource(this._api.callWS, result.media_source_id).then(
                (resolved) =>
                  resolved.mime_type.startsWith("image/")
                    ? html`<img src=${resolved.url} alt="Media content" />`
                    : resolved.mime_type.startsWith("video/")
                      ? html`
                          <video
                            controls
                            src=${resolved.url}
                            alt="Video content"
                          ></video>
                        `
                      : resolved.mime_type.startsWith("audio/")
                        ? html`
                            <audio
                              controls
                              src=${resolved.url}
                              alt="Audio content"
                            ></audio>
                          `
                        : html`
                            <a
                              href=${ifDefined(
                                sanitizeHttpUrl(resolved.url) ??
                                  sanitizeNavigationPath(resolved.url)
                              )}
                              target="_blank"
                              rel="noreferrer"
                              ><ha-button>
                                ${this._i18n.localize(
                                  "ui.panel.config.tools.tabs.actions.open_media"
                                )}
                              </ha-button></a
                            >
                          `
              )
            : undefined,
      };
    } catch (err: any) {
      if (
        err.error?.code === ERR_CONNECTION_LOST &&
        serviceCallWillDisconnect(domain, service)
      ) {
        return;
      }
      forwardHaptic(this, "failure");
      button.actionError();

      let localizedErrorMessage: string | undefined;
      if (err.translation_domain && err.translation_key) {
        const localize = await this._i18n.loadBackendTranslation(
          "exceptions",
          err.translation_domain
        );
        localizedErrorMessage = localize(
          `component.${err.translation_domain}.exceptions.${err.translation_key}.message`,
          err.translation_placeholders
        );
      }
      this._error =
        localizedErrorMessage ||
        this._i18n.localize("ui.notification_toast.action_failed", {
          service: this._serviceData!.action!,
        }) + ` ${err.message}`;
      return;
    } finally {
      button.progress = false;
    }
    button.actionSuccess();
  }

  private _modeChanged(ev: HASSDomEvent<{ value: string }>) {
    ev.stopPropagation();
    this._setYamlMode(ev.detail.value === "yaml");
  }

  private async _setYamlMode(yamlMode: boolean) {
    if (yamlMode === this._yamlMode) {
      return;
    }
    await withViewTransition(() => {
      this._yamlMode = yamlMode;
      this._yamlValid = true;
      this._error = undefined;
    });
    if (yamlMode) {
      await this.updateComplete;
      this._yamlEditor?.focus();
    }
  }

  protected supportedShortcutsInInput(): SupportedShortcuts {
    return this._uiAvailable
      ? { Y: () => this._setYamlMode(!this._yamlMode) }
      : {};
  }

  private _yamlChanged(ev: HASSDomEvent<{ value: any; isValid: boolean }>) {
    if (!ev.detail.isValid) {
      this._yamlValid = false;
      return;
    }
    this._yamlValid = true;

    if (typeof ev.detail.value !== "object") {
      return;
    }

    if (this._serviceData?.action !== ev.detail.value.action) {
      this._error = undefined;
    }

    this._serviceData = migrateAutomationAction(
      ev.detail.value
    ) as ServiceAction;

    this._checkUiSupported();
  }

  private _checkUiSupported() {
    if (
      this._serviceData &&
      Object.entries(this._serviceData).some(
        ([key, val]) => !["data", "target"].includes(key) && hasTemplate(val)
      )
    ) {
      this._yamlMode = true;
      this._uiAvailable = false;
    } else {
      this._uiAvailable = true;
    }
  }

  private _serviceDataChanged(ev: HASSDomEvent<{ value: any }>) {
    if (this._serviceData?.action !== ev.detail.value.action) {
      this._error = undefined;
    }
    this._serviceData = ev.detail.value;
    this._checkUiSupported();
  }

  private _serviceChanged(ev: HASSDomEvent<{ value: any }>) {
    ev.stopPropagation();
    if (ev.detail.value) {
      this._serviceData = { action: ev.detail.value, data: {} };
      this._yamlEditor?.setValue(this._serviceData);
    }
    this._response = undefined;
    this._error = undefined;
    this._checkUiSupported();
  }

  private _fillExampleData() {
    const { fields } = this._fields(this._services, this._serviceData?.action);
    const domain = this._serviceData?.action
      ? computeDomain(this._serviceData?.action)
      : undefined;

    const serviceName = this._serviceData?.action
      ? computeObjectId(this._serviceData?.action)
      : undefined;

    const example = {};
    fields.forEach((field) => {
      if (field.example) {
        let value: any;
        try {
          value = load(field.example, { schema: JSON_SCHEMA });
        } catch (_err: any) {
          value =
            this._i18n.localize(
              `component.${domain}.services.${serviceName}.fields.${field.key}.example`,
              domain && serviceName
                ? this._services[domain][serviceName].description_placeholders
                : undefined
            ) || field.example;
        }
        example[field.key] = value;
      }
    });
    this._serviceData = { ...this._serviceData!, data: example };
    this._yamlEditor?.setValue(this._serviceData);
    this._checkUiSupported();
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        .content {
          padding: var(--ha-space-4) var(--ha-content-gutter);
          max-width: var(--ha-content-width-wide);
          margin: auto;
        }
        .card-header {
          display: flex;
          flex-direction: column;
          gap: var(--ha-space-1);
        }
        .header-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: var(--ha-space-2);
        }
        .header-title {
          flex: 1;
          min-width: 0;
        }
        .secondary {
          margin: 0;
          font-size: var(--ha-font-size-m);
          font-weight: var(--ha-font-weight-normal);
          line-height: normal;
          letter-spacing: normal;
          color: var(--secondary-text-color);
        }
        .card-content {
          display: flex;
          align-items: stretch;
          justify-content: flex-start;
          flex-direction: column;
          gap: var(--ha-space-4);
          margin: var(--ha-space-2);
          --service-control-padding: 0;
        }
        .card-content ha-yaml-editor {
          flex: 1;
          display: flex;
          flex-direction: column;
        }
        .yaml-mode-toggle {
          flex-shrink: 0;
        }
        .card-actions {
          display: flex;
          justify-content: flex-end;
          align-items: center;
          gap: var(--ha-space-2);
        }
        .card-actions .error {
          flex: 1;
          color: var(--error-color);
        }
        .attributes {
          width: 100%;
        }

        .attributes th {
          text-align: var(--float-start);
          background-color: var(--card-background-color);
          border-bottom: 1px solid var(--primary-text-color);
          direction: var(--direction);
        }

        .attributes tr {
          vertical-align: top;
          direction: ltr;
        }

        .attributes tr:nth-child(odd) {
          background-color: var(--table-row-background-color, #eee);
        }

        .attributes tr:nth-child(even) {
          background-color: var(--table-row-alternative-background-color, #eee);
        }

        .attributes td:nth-child(3) {
          white-space: pre-wrap;
          word-break: break-word;
        }

        .attributes td {
          padding: var(--ha-space-1);
          vertical-align: middle;
        }

        .help-icon {
          color: var(--secondary-text-color);
        }
        .description {
          justify-content: space-between;
          display: flex;
          align-items: center;
        }

        .response img {
          max-width: 100%;
          height: auto;
          margin-top: var(--ha-space-6);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "tools-action": HaPanelDevAction;
  }
}
