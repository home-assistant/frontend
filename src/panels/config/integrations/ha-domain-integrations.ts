import "@home-assistant/webawesome/dist/components/divider/divider";
import { mdiPlus } from "@mdi/js";
import type { TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, queryAll, state } from "lit/decorators";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import type { HASSDomCurrentTargetEvent } from "../../../common/dom/fire_event";
import { fireEvent } from "../../../common/dom/fire_event";
import { consume } from "../../../common/decorators/consume";
import { transform } from "../../../common/decorators/transform";
import { PROTOCOL_INTEGRATIONS } from "../../../common/integrations/protocolIntegrationPicked";
import { navigate } from "../../../common/navigate";
import { caseInsensitiveStringCompare } from "../../../common/string/compare";
import "../../../components/ha-button";
import "../../../components/ha-icon-next";
import "../../../components/ha-svg-icon";
import "../../../components/item/ha-list-item-button";
import type { HaListItemButton } from "../../../components/item/ha-list-item-button";
import "../../../components/list/ha-list-base";
import { localizeConfigFlowTitle } from "../../../data/config_flow";
import {
  apiContext,
  brandsAccessTokenContext,
  configContext,
  internationalizationContext,
  uiContext,
} from "../../../data/context";
import type { DataEntryFlowProgress } from "../../../data/data_entry_flow";
import {
  domainToName,
  fetchIntegrationManifest,
} from "../../../data/integration";
import type { Brand, Brands, Integration } from "../../../data/integrations";
import { findIntegration } from "../../../data/integrations";
import { showConfigFlowDialog } from "../../../dialogs/config-flow/show-dialog-config-flow";
import { haStyle } from "../../../resources/styles";
import type {
  HomeAssistantApi,
  HomeAssistantConfig,
  HomeAssistantInternationalization,
  HomeAssistantUI,
} from "../../../types";
import { brandsUrl } from "../../../util/brands-url";
import "./ha-integration-list-item";
import { showYamlIntegrationDialog } from "./show-add-integration-dialog";

export const standardToDomain = { zigbee: "zha", zwave: "zwave_js" } as const;

@customElement("ha-domain-integrations")
export class HaDomainIntegrations extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HomeAssistantConfig["config"]>({
    transformer: ({ config }) => config,
  })
  private _hassConfig!: HomeAssistantConfig["config"];

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, string>({
    transformer: ({ auth }) => auth.data.hassUrl,
  })
  private _hassUrl!: string;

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

  @consume({ context: apiContext, subscribe: true })
  private _api!: HomeAssistantApi;

  @property() public domain!: string;

  @property({ attribute: false }) public integration?: Brand | Integration;

  @property({ attribute: false })
  public flowsInProgress?: DataEntryFlowProgress[];

  @property({ attribute: false })
  public navigateToResult = false;

  @property({ attribute: false })
  public showManageLink = false;

  @property({ type: Boolean, reflect: true }) public boxed = false;

  /** An integration with more than one discovered device gets one row. */
  @property({ attribute: false }) public groupFlows = false;

  /** Names integrations that have no translated title, like most that aren't set up. */
  @property({ attribute: false }) public brands?: Brands;

  /** Opens the config flow, which keeps it to open dialogs after the add dialog has closed. */
  @property({ attribute: false }) public dialogParent?: HTMLElement;

  @queryAll("ha-list-item-button.flow-group")
  private _flowGroups!: NodeListOf<HaListItemButton & { domain: string }>;

  protected render() {
    // Only show manage link if not already on the integrations dashboard
    const manage =
      this.showManageLink &&
      !location.pathname.startsWith("/config/integrations");
    return html`<div class="box">
      <ha-list-base>
        ${
          this.flowsInProgress?.length
            ? html`<h3>
                  ${this._i18n.localize("ui.panel.config.integrations.discovered")}
                </h3>
                ${
                  this.groupFlows
                    ? this._renderFlowGroups(this.flowsInProgress)
                    : this.flowsInProgress.map((flow) => this._renderFlow(flow))
                }
                <wa-divider></wa-divider>
                ${
                  this.integration &&
                  "integrations" in this.integration &&
                  this.integration.integrations
                    ? html`<h3>
                        ${this._i18n.localize(
                          "ui.panel.config.integrations.available_integrations"
                        )}
                      </h3>`
                    : nothing
                }`
            : nothing
        }
        ${
          this.integration?.iot_standards
            ? this.integration.iot_standards
                .filter((standard) =>
                  (PROTOCOL_INTEGRATIONS as readonly string[]).includes(
                    standardToDomain[standard] || standard
                  )
                )
                .map((standard) => {
                  const domain: (typeof PROTOCOL_INTEGRATIONS)[number] =
                    standardToDomain[standard] || standard;
                  return html`<ha-list-item-button
                    .domain=${domain}
                    @click=${this._standardPicked}
                  >
                    <img
                      slot="start"
                      loading="lazy"
                      alt=""
                      src=${brandsUrl(
                        {
                          domain,
                          type: "icon",
                          darkOptimized: this._darkMode,
                        },
                        this._hassUrl
                      )}
                      crossorigin="anonymous"
                      referrerpolicy="no-referrer"
                    />
                    <span slot="headline"
                      >${this._i18n.localize(
                        `ui.panel.config.integrations.add_${domain}_device`
                      )}</span
                    >
                    <ha-icon-next slot="end"></ha-icon-next>
                  </ha-list-item-button>`;
                })
            : nothing
        }
        ${
          this.integration &&
          "integrations" in this.integration &&
          this.integration.integrations
            ? Object.entries(this.integration.integrations)
                .filter(([, val]) => val.integration_type !== "hardware")
                .sort((a, b) => {
                  if (a[1].config_flow && !b[1].config_flow) {
                    return -1;
                  }
                  if (b[1].config_flow && !a[1].config_flow) {
                    return 0;
                  }
                  return caseInsensitiveStringCompare(
                    a[1].name || domainToName(this._i18n.localize, a[0]),
                    b[1].name || domainToName(this._i18n.localize, b[0]),
                    this._i18n.locale.language
                  );
                })
                .map(
                  ([dom, val]) =>
                    html`<ha-integration-list-item
                      .domain=${dom}
                      .integration=${{
                        ...val,
                        domain: dom,
                        name:
                          val.name || domainToName(this._i18n.localize, dom),
                        is_built_in: val.is_built_in !== false,
                        cloud: val.iot_class?.startsWith("cloud_"),
                      }}
                      .opensFlow=${!val.iot_standards}
                      @click=${this._integrationPicked}
                    >
                    </ha-integration-list-item>`
                )
            : nothing
        }
        ${
          (PROTOCOL_INTEGRATIONS as readonly string[]).includes(this.domain)
            ? html`<ha-list-item-button
                .domain=${this.domain}
                @click=${this._standardPicked}
              >
                <img
                  slot="start"
                  loading="lazy"
                  alt=""
                  src=${brandsUrl(
                    {
                      domain: this.domain,
                      type: "icon",
                      darkOptimized: this._darkMode,
                    },
                    this._hassUrl
                  )}
                  crossorigin="anonymous"
                  referrerpolicy="no-referrer"
                />
                <span slot="headline"
                  >${this._i18n.localize(
                    `ui.panel.config.integrations.add_${
                      this.domain as (typeof PROTOCOL_INTEGRATIONS)[number]
                    }_device`
                  )}</span
                >
                <ha-icon-next slot="end"></ha-icon-next>
              </ha-list-item-button>`
            : nothing
        }
        ${
          this.integration &&
          "config_flow" in this.integration &&
          this.integration.config_flow
            ? html`${
                this.flowsInProgress?.length
                  ? html`<ha-list-item-button
                      .domain=${this.domain}
                      @click=${this._integrationPicked}
                      .integration=${{
                        ...this.integration,
                        domain: this.domain,
                        name:
                          this.integration.name ||
                          domainToName(this._i18n.localize, this.domain),
                        is_built_in: this.integration.is_built_in !== false,
                        cloud: this.integration.iot_class?.startsWith("cloud_"),
                      }}
                    >
                      <span slot="headline">
                        ${this._i18n.localize(
                          "ui.panel.config.integrations.new_flow",
                          {
                            integration:
                              this.integration.name ||
                              domainToName(this._i18n.localize, this.domain),
                          }
                        )}
                      </span>
                      <ha-svg-icon slot="end" .path=${mdiPlus}></ha-svg-icon>
                    </ha-list-item-button>`
                  : html`<ha-integration-list-item
                      .domain=${this.domain}
                      .integration=${{
                        ...this.integration,
                        domain: this.domain,
                        name:
                          this.integration.name ||
                          domainToName(this._i18n.localize, this.domain),
                        is_built_in: this.integration.is_built_in !== false,
                        cloud: this.integration.iot_class?.startsWith("cloud_"),
                      }}
                      opens-flow
                      @click=${this._integrationPicked}
                    >
                    </ha-integration-list-item>`
              }`
            : nothing
        }
        ${
          manage && !this.boxed
            ? html`<ha-list-item-button @click=${this._manageDiscovered}>
                <span slot="headline"
                  >${this._i18n.localize(
                    "ui.panel.config.integrations.manage_discovered"
                  )}</span
                >
                <span slot="supporting-text"
                  >${this._i18n.localize(
                    "ui.panel.config.integrations.manage_discovered_description"
                  )}</span
                >
                <ha-icon-next slot="end"></ha-icon-next>
              </ha-list-item-button>`
            : nothing
        }
      </ha-list-base>
      ${
        manage && this.boxed
          ? html`<div class="footer">
              <div class="footer-bar">
                <ha-button
                  appearance="plain"
                  size="s"
                  @click=${this._manageDiscovered}
                >
                  ${this._i18n.localize(
                    "ui.panel.config.integrations.manage_discovered"
                  )}
                </ha-button>
              </div>
            </div>`
          : nothing
      }
    </div>`;
  }

  public async focusFlowGroup(domain: string) {
    await this.updateComplete;
    [...this._flowGroups].find((row) => row.domain === domain)?.focus();
  }

  private _renderFlowGroups(flows: DataEntryFlowProgress[]) {
    const groups = new Map<string, DataEntryFlowProgress[]>();
    flows.forEach((flow) => {
      groups.set(flow.handler, [...(groups.get(flow.handler) || []), flow]);
    });
    if (groups.size === 1) {
      return flows.map((flow) => this._renderFlow(flow));
    }
    return [...groups.entries()].map(([domain, group]) =>
      group.length === 1
        ? this._renderFlow(group[0])
        : html`<ha-list-item-button
            class="flow-group"
            .domain=${domain}
            @click=${this._flowGroupPicked}
          >
            ${this._renderIcon(domain)}
            <span slot="headline">${this._domainName(domain)}</span>
            <span slot="supporting-text"
              >${this._i18n.localize(
                "ui.panel.config.integrations.discovered_devices",
                { count: group.length }
              )}</span
            >
            <ha-icon-next slot="end"></ha-icon-next>
          </ha-list-item-button>`
    );
  }

  private _renderFlow(flow: DataEntryFlowProgress) {
    return html`<ha-list-item-button
      .flow=${flow}
      @click=${this._flowInProgressPicked}
    >
      ${this._renderIcon(flow.handler)}
      <span slot="headline"
        >${localizeConfigFlowTitle(this._i18n.localize, flow)}</span
      >
      <span slot="supporting-text">${this._domainName(flow.handler)}</span>
      <ha-svg-icon slot="end" .path=${mdiPlus}></ha-svg-icon>
    </ha-list-item-button>`;
  }

  private _domainName(domain: string) {
    return (
      findIntegration(this.brands, domain)?.name ||
      domainToName(this._i18n.localize, domain)
    );
  }

  private _renderIcon(domain: string): TemplateResult {
    return html`<img
      alt=""
      slot="start"
      loading="lazy"
      src=${brandsUrl(
        {
          domain,
          type: "icon",
          darkOptimized: this._darkMode,
        },
        this._hassUrl
      )}
      crossorigin="anonymous"
      referrerpolicy="no-referrer"
    />`;
  }

  private _flowGroupPicked(
    ev: HASSDomCurrentTargetEvent<HTMLElement & { domain: string }>
  ) {
    fireEvent(this, "discovered-group-picked", {
      domain: ev.currentTarget.domain,
    });
  }

  private async _integrationPicked(
    ev: HASSDomCurrentTargetEvent<HTMLElement & { domain: string }>
  ) {
    const domain = ev.currentTarget.domain;

    if (
      ["cloud", "google_assistant", "alexa"].includes(domain) &&
      isComponentLoaded(this._hassConfig, "cloud")
    ) {
      navigate("/config/cloud");
      return;
    }

    const integration = (ev.currentTarget as any).integration;

    if (integration.supported_by) {
      // @ts-ignore
      fireEvent(this, "supported-by", { integration });
      return;
    }

    if (integration.iot_standards) {
      // @ts-ignore
      fireEvent(this, "select-brand", {
        brand: integration.domain,
      });
      return;
    }

    if (
      (domain === this.domain &&
        (("integration_type" in this.integration! &&
          !this.integration.config_flow) ||
          (!("integration_type" in this.integration!) &&
            (!this.integration!.integrations ||
              !(domain in this.integration!.integrations))))) ||
      // config_flow being undefined means its false
      (!("integration_type" in this.integration!) &&
        !this.integration!.integrations?.[domain]?.config_flow)
    ) {
      const manifest = await fetchIntegrationManifest(this._api, domain);
      showYamlIntegrationDialog(this, { manifest });
      return;
    }

    showConfigFlowDialog(this.dialogParent ?? this, {
      startFlowHandler: domain,
      navigateToResult: this.navigateToResult,
      manifest: await fetchIntegrationManifest(this._api, domain),
    });
    fireEvent(this, "close-dialog");
  }

  private async _flowInProgressPicked(ev: Event) {
    const flow: DataEntryFlowProgress = (ev.currentTarget as any).flow;
    showConfigFlowDialog(this.dialogParent ?? this, {
      continueFlowId: flow.flow_id,
      navigateToResult: this.navigateToResult,
      manifest: await fetchIntegrationManifest(this._api, flow.handler),
    });
    fireEvent(this, "close-dialog");
  }

  private _manageDiscovered() {
    fireEvent(this, "close-dialog");
    navigate("/config/integrations/dashboard?historyBack=1");
  }

  private _standardPicked(
    ev: HASSDomCurrentTargetEvent<HTMLElement & { domain: string }>
  ) {
    fireEvent(this, "protocol-picked", {
      domain: ev.currentTarget.domain,
      brand: this.domain,
    });
  }

  static styles = [
    haStyle,
    css`
      :host {
        display: block;
        --ha-row-item-padding-inline: var(--ha-space-6);
      }
      h3 {
        margin: var(--ha-space-2) var(--ha-space-6) 0;
        color: var(--secondary-text-color);
        font-size: var(--ha-font-size-m);
        font-weight: var(--ha-font-weight-medium);
      }
      h3:first-of-type {
        margin-top: 0;
      }
      img {
        width: 32px;
        height: 32px;
      }
      wa-divider {
        margin-top: var(--ha-space-2);
      }
      ha-icon-next {
        color: var(--ha-color-text-secondary);
      }
      ha-svg-icon[slot="end"] {
        color: var(--primary-color);
      }
      .box {
        display: contents;
      }
      :host([boxed]) {
        --ha-row-item-padding-inline: var(--ha-space-3);
        display: flex;
        flex-direction: column;
        flex: 1;
        height: 100%;
        min-height: 0;
      }
      :host([boxed]) .box {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
        overflow: auto;
        /* Bouncing would move the sticky footer */
        overscroll-behavior: none;
      }
      :host([boxed]) ha-list-base {
        flex-shrink: 0;
        padding-block-end: var(--ha-space-2);
      }
      /* hidden would make it a scroll container and break the sticky title */
      :host([boxed]) ha-list-base::part(base) {
        overflow-x: clip;
      }
      :host([boxed]) h3 {
        position: sticky;
        top: 0;
        z-index: 1;
        display: flex;
        align-items: center;
        box-sizing: border-box;
        min-height: var(--ha-space-10);
        margin: 0;
        padding-block: var(--ha-space-2);
        padding-inline: var(--ha-space-8) var(--ha-space-3);
        background-color: var(--card-background-color);
        color: var(--primary-text-color);
        font-weight: var(--ha-font-weight-medium);
      }
      :host([boxed]) ha-list-item-button {
        padding: 0 var(--ha-space-4) var(--ha-space-2);
        box-sizing: border-box;
        --ha-list-item-focus-radius: var(--ha-border-radius-lg);
      }
      :host([boxed]) ha-list-item-button::part(base) {
        border: 1px solid var(--ha-color-border-neutral-quiet);
        border-radius: var(--ha-border-radius-lg);
        overflow: hidden;
      }
      :host([boxed]) wa-divider {
        display: none;
      }
      .footer {
        position: sticky;
        bottom: 0;
        z-index: 1;
        margin-top: auto;
        padding: var(--ha-space-6) var(--ha-space-4) var(--ha-space-3);
        background: linear-gradient(
          to bottom,
          transparent,
          var(--card-background-color) var(--ha-space-6)
        );
        pointer-events: none;
      }
      .footer-bar {
        display: flex;
        justify-content: center;
        padding: var(--ha-space-1);
        border-radius: var(--ha-border-radius-xl);
        background-color: var(--ha-color-surface-low);
        pointer-events: auto;
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-domain-integrations": HaDomainIntegrations;
  }

  interface HASSDomEvents {
    "discovered-group-picked": { domain: string };
    "protocol-picked": { domain: string; brand?: string };
  }
}
