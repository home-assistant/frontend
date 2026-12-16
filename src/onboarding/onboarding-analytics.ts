import type { ContextType } from "@lit/context";
import { mdiOpenInNew } from "@mdi/js";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, query, state } from "lit/decorators";
import { consume } from "../common/decorators/consume";
import { consumeLocalize } from "../common/decorators/consume-context-entry";
import { transform } from "../common/decorators/transform";
import { fireEvent, type HASSDomEvent } from "../common/dom/fire_event";
import type { LocalizeFunc } from "../common/translations/localize";
import "../components/ha-analytics";
import "../components/ha-button";
import "../components/ha-spinner";
import "../components/ha-svg-icon";
import type { Analytics } from "../data/analytics";
import {
  getAnalyticsDetails,
  setAnalyticsPreferences,
} from "../data/analytics";
import { apiContext, configContext } from "../data/context";
import { onboardAnalyticsStep } from "../data/onboarding";
import type { HomeAssistantConfig } from "../types";
import { documentationUrlForVersion } from "../util/documentation-url";
import { onBoardingStyles } from "./styles";

@customElement("onboarding-analytics")
class OnboardingAnalytics extends LitElement {
  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, string | undefined>({
    transformer: (value) => value?.config?.version,
  })
  private _version?: string;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _error?: string;

  // Undefined while we are still waiting for the analytics integration to be
  // set up (Home Assistant may still be starting up during onboarding).
  @state() private _analyticsDetails?: Analytics;

  private _retryTimeout?: number;

  @query("h1", true) private _heading?: HTMLElement;

  protected render(): TemplateResult {
    return html`
      <h1 tabindex="-1">
        ${this._localize("ui.panel.page-onboarding.analytics.header")}
      </h1>
      <p>${this._localize("ui.panel.page-onboarding.analytics.intro")}</p>
      <p>
        <a
          href=${documentationUrlForVersion(
            this._version ?? "",
            "/integrations/analytics/"
          )}
          target="_blank"
          rel="noreferrer"
        >
          ${this._localize("ui.panel.page-onboarding.analytics.learn_more")}
          <ha-svg-icon .path=${mdiOpenInNew}></ha-svg-icon>
        </a>
      </p>
      ${
        this._analyticsDetails
          ? html`
              <ha-analytics
                translation_key_panel="page-onboarding"
                @analytics-preferences-changed=${this._preferencesChanged}
                .analytics=${this._analyticsDetails}
              >
              </ha-analytics>
            `
          : html`
              <div class="loading">
                <ha-spinner></ha-spinner>
                <p>
                  ${this._localize("ui.panel.page-onboarding.analytics.waiting")}
                </p>
              </div>
            `
      }
      ${this._error ? html`<div class="error">${this._error}</div>` : ""}
      <div class="footer">
        <ha-button @click=${this._save} .disabled=${!this._analyticsDetails}>
          ${this._localize("ui.panel.page-onboarding.analytics.finish")}
        </ha-button>
      </div>
    `;
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    this._heading?.focus();
    this.addEventListener("keypress", (ev) => {
      if (ev.key === "Enter" && ev.composedPath()[0] !== this._heading) {
        this._save(ev);
      }
    });
    this._loadAnalyticsDetails();
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this._retryTimeout) {
      clearTimeout(this._retryTimeout);
      this._retryTimeout = undefined;
    }
  }

  private async _loadAnalyticsDetails(): Promise<void> {
    try {
      // The analytics integration registers its WebSocket commands during
      // setup, but only stores its data once the config entry is set up. On a
      // fresh install we can reach this step before that happened, so keep
      // retrying until it is ready instead of failing on save.
      this._analyticsDetails = await getAnalyticsDetails(this._api.callWS);
      this._error = undefined;
    } catch (err: any) {
      if (err.code === "not_found") {
        this._retryTimeout = window.setTimeout(
          () => this._loadAnalyticsDetails(),
          1000
        );
        return;
      }
      this._error = err.message;
    }
  }

  private _preferencesChanged(
    event: HASSDomEvent<HASSDomEvents["analytics-preferences-changed"]>
  ): void {
    this._analyticsDetails = {
      ...this._analyticsDetails!,
      preferences: event.detail.preferences,
    };
  }

  private async _save(ev) {
    ev.preventDefault();
    if (!this._analyticsDetails) {
      return;
    }
    try {
      await setAnalyticsPreferences(
        this._api.callWS,
        this._analyticsDetails!.preferences
      );

      await onboardAnalyticsStep(this._api.callApi);
      fireEvent(this, "onboarding-step", {
        type: "analytics",
      });
    } catch (err: any) {
      alert(`Failed to save: ${err.message}`);
    }
  }

  static get styles(): CSSResultGroup {
    return [
      onBoardingStyles,
      css`
        .error {
          color: var(--error-color);
        }
        .loading {
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          padding: 24px 0;
        }
        a {
          color: var(--primary-color);
          text-decoration: none;
          --mdc-icon-size: 14px;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "onboarding-analytics": OnboardingAnalytics;
  }
}
