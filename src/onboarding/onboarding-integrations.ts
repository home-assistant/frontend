import type { ContextType } from "@lit/context";
import type { CSSResultGroup, PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, query, state } from "lit/decorators";
import { isComponentLoaded } from "../common/config/is_component_loaded";
import { consume } from "../common/decorators/consume";
import { transform } from "../common/decorators/transform";
import { fireEvent } from "../common/dom/fire_event";
import { stringCompare } from "../common/string/compare";
import "../components/ha-button";
import type { ConfigEntry } from "../data/config_entries";
import { subscribeConfigEntries } from "../data/config_entries";
import { subscribeConfigFlowInProgress } from "../data/config_flow";
import { ConnectionSubscriptionController } from "../data/connection-subscription-controller";
import {
  apiContext,
  configContext,
  internationalizationContext,
  uiContext,
} from "../data/context";
import { domainToName } from "../data/integration";
import { scanUSBDevices } from "../data/usb";
import type {
  HomeAssistantInternationalization,
  HomeAssistantUI,
} from "../types";
import "./integration-badge";
import { onBoardingStyles } from "./styles";

const HIDDEN_DOMAINS = new Set([
  "backup",
  "google_translate",
  "hassio",
  "met",
  "radio_browser",
  "rpi_power",
  "shopping_list",
  "sun",
]);

@customElement("onboarding-integrations")
class OnboardingIntegrations extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, boolean>({
    transformer: (value) => value?.themes?.darkMode ?? false,
  })
  private _darkMode = false;

  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: ContextType<typeof configContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _entries: ConfigEntry[] = [];

  @state() private _discoveredDomains: Set<string> = new Set<string>();

  @state() private _discoveredDomainsReceived = false;

  @state() private _entriesReceived = false;

  @query("h1") private _heading?: HTMLElement;

  constructor() {
    super();
    new ConnectionSubscriptionController(this, {
      subscribe: (connection) =>
        subscribeConfigFlowInProgress(connection, (messages) => {
          const discoveredDomains = new Set(this._discoveredDomains);
          messages.forEach((message) => {
            if (
              message.type === "removed" ||
              HIDDEN_DOMAINS.has(message.flow.handler)
            ) {
              return;
            }
            discoveredDomains.add(message.flow.handler);
          });
          this._discoveredDomains = discoveredDomains;
          this._i18n.loadBackendTranslation(
            "title",
            Array.from(discoveredDomains)
          );
          this._discoveredDomainsReceived = true;
        }),
    });
    new ConnectionSubscriptionController(this, {
      subscribe: (connection) =>
        subscribeConfigEntries(
          connection,
          (messages) => {
            this._entriesReceived = true;
            let fullUpdate = false;
            const newEntries: ConfigEntry[] = [];
            const integrations = new Set<string>();
            messages.forEach((message) => {
              if (message.type === null || message.type === "added") {
                if (HIDDEN_DOMAINS.has(message.entry.domain)) {
                  return;
                }
                newEntries.push(message.entry);
                integrations.add(message.entry.domain);
                if (message.type === null) {
                  fullUpdate = true;
                }
              } else if (message.type === "removed") {
                this._entries = this._entries!.filter(
                  (entry) => entry.entry_id !== message.entry.entry_id
                );
              } else if (message.type === "updated") {
                if (HIDDEN_DOMAINS.has(message.entry.domain)) {
                  return;
                }
                const newEntry = message.entry;
                this._entries = this._entries!.map((entry) =>
                  entry.entry_id === newEntry.entry_id ? newEntry : entry
                );
              }
            });
            if (!newEntries.length && !fullUpdate) {
              return;
            }
            this._i18n.loadBackendTranslation(
              "title",
              Array.from(integrations)
            );
            const existingEntries = fullUpdate ? [] : this._entries;
            this._entries = [...existingEntries!, ...newEntries];
          },
          { type: ["device", "hub", "service"] }
        ),
    });
  }

  protected render() {
    if (!this._discoveredDomainsReceived || !this._entriesReceived) {
      return nothing;
    }
    // Render discovered and existing entries together sorted by localized title.
    let uniqueDomains = new Set<string>();
    this._entries.forEach((entry) => {
      uniqueDomains.add(entry.domain);
    });
    uniqueDomains = new Set([...uniqueDomains, ...this._discoveredDomains]);
    let domains: [string, string][] = [];
    for (const domain of uniqueDomains.values()) {
      domains.push([domain, domainToName(this._i18n.localize, domain)]);
    }
    domains = domains.sort((a, b) =>
      stringCompare(a[0], b[0], this._i18n.locale.language)
    );

    const foundIntegrations = domains.length;

    // there is a possibility that the user has no integrations
    if (foundIntegrations === 0) {
      return html`
        <div class="all-set-icon">🎉</div>
        <h1 tabindex="-1">
          ${this._i18n.localize("ui.panel.page-onboarding.integration.all_set")}
        </h1>
        <p>
          ${this._i18n.localize("ui.panel.page-onboarding.integration.lets_start")}
        </p>
        <div class="footer">
          <ha-button @click=${this._finish}>
            ${this._i18n.localize("ui.panel.page-onboarding.integration.finish")}
          </ha-button>
        </div>
      `;
    }

    if (domains.length > 12) {
      domains = domains.slice(0, 11);
    }

    return html`
      <h1 tabindex="-1">
        ${this._i18n.localize("ui.panel.page-onboarding.integration.header")}
      </h1>
      <p>
        ${this._i18n.localize("ui.panel.page-onboarding.integration.intro")}
      </p>
      <div class="badges">
        ${domains.map(
          ([domain, title]) =>
            html`<integration-badge
              .domain=${domain}
              .title=${title}
              .darkOptimizedIcon=${this._darkMode}
            ></integration-badge>`
        )}
        ${
          foundIntegrations > domains.length
            ? html`<div class="more">
                ${this._i18n.localize(
                  "ui.panel.page-onboarding.integration.more_integrations",
                  { count: foundIntegrations - domains.length }
                )}
              </div>`
            : nothing
        }
      </div>
      <div class="footer">
        <ha-button @click=${this._finish}>
          ${this._i18n.localize("ui.panel.page-onboarding.integration.finish")}
        </ha-button>
      </div>
    `;
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    this._i18n.loadBackendTranslation("title");
    this._scanUSBDevices();
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    if (
      (changedProps.has("_discoveredDomainsReceived") ||
        changedProps.has("_entriesReceived")) &&
      this._discoveredDomainsReceived &&
      this._entriesReceived
    ) {
      this._heading?.focus();
    }
  }

  private async _scanUSBDevices() {
    if (!isComponentLoaded(this._hassConfig.config, "usb")) {
      return;
    }
    await scanUSBDevices(this._api.callWS);
  }

  private async _finish() {
    fireEvent(this, "onboarding-step", {
      type: "integration",
    });
  }

  static get styles(): CSSResultGroup {
    return [
      onBoardingStyles,
      css`
        .badges {
          margin-top: 24px;
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(106px, 1fr));
          row-gap: var(--ha-space-6);
        }
        .more {
          display: flex;
          justify-content: center;
          align-items: center;
          height: 100%;
        }
        .all-set-icon {
          font-size: 64px;
          text-align: center;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "onboarding-integrations": OnboardingIntegrations;
  }
}
