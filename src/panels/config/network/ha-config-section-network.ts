import type { HassConfig } from "home-assistant-js-websocket";
import type { TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-card";
import "../../../components/ha-icon-next";
import "../../../components/item/ha-list-item-button";
import "../../../components/list/ha-list-nav";
import { configContext } from "../../../data/context";
import "../../../layouts/hass-subpage";
import type { HomeAssistantConfig, Route } from "../../../types";
import "./ha-config-http-form";
import "./ha-config-network";
import "./ha-config-url-form";
import "./supervisor-hostname";
import "./supervisor-network";

const NETWORK_BROWSERS = ["dhcp", "ssdp", "zeroconf"] as const;

@customElement("ha-config-section-network")
class HaConfigSectionNetwork extends LitElement {
  @property({ attribute: false }) public route!: Route;

  @property({ type: Boolean }) public narrow = false;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: (value) => value?.config,
  })
  private _config!: HassConfig;

  protected render(): TemplateResult {
    return html`
      <hass-subpage
        back-path="/config/system"
        .narrow=${this.narrow}
        .header=${this._localize("ui.panel.config.network.caption")}
      >
        <div class="content">
          ${
            isComponentLoaded(this._config, "hassio")
              ? html`<supervisor-hostname
                    .narrow=${this.narrow}
                  ></supervisor-hostname>
                  <supervisor-network></supervisor-network>`
              : ""
          }
          <ha-config-url-form></ha-config-url-form>
          <ha-config-http-form></ha-config-http-form>
          <ha-config-network></ha-config-network>
          ${
            NETWORK_BROWSERS.some((component) =>
              isComponentLoaded(this._config, component)
            )
              ? html`
                  <ha-card
                    outlined
                    class="discovery-card"
                    header=${this._localize(
                      "ui.panel.config.network.discovery.title"
                    )}
                  >
                    <ha-list-nav
                      .ariaLabel=${this._localize(
                        "ui.panel.config.network.discovery.title"
                      )}
                    >
                      ${NETWORK_BROWSERS.map(
                        (domain) => html`
                          <ha-list-item-button
                            wrap-headline
                            wrap-supporting-text
                            href="/config/${domain}"
                          >
                            <div slot="headline">
                              ${this._localize(
                                `ui.panel.config.network.discovery.${domain}`
                              )}
                            </div>
                            <div slot="supporting-text">
                              ${this._localize(
                                `ui.panel.config.network.discovery.${domain}_info`
                              )}
                            </div>
                            <ha-icon-next slot="end"></ha-icon-next>
                          </ha-list-item-button>
                        `
                      )}
                    </ha-list-nav>
                  </ha-card>
                `
              : ""
          }
        </div>
      </hass-subpage>
    `;
  }

  static styles = css`
    .content {
      padding: 28px var(--ha-content-gutter) 0;
      max-width: var(--ha-content-width-narrow);
      margin: 0 auto;
    }
    supervisor-hostname,
    supervisor-network,
    ha-config-url-form,
    ha-config-http-form,
    ha-config-network,
    .discovery-card {
      display: block;
      margin-bottom: 24px;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-section-network": HaConfigSectionNetwork;
  }
}
