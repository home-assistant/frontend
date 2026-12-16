import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { isComponentLoaded } from "../../common/config/is_component_loaded";
import { consume } from "../../common/decorators/consume";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import { transform } from "../../common/decorators/transform";
import type { LocalizeFunc } from "../../common/translations/localize";
import "../../components/ha-card";
import { configContext, uiContext } from "../../data/context";
import { isExternal } from "../../data/external";
import "../../layouts/hass-subpage";
import { haStyle } from "../../resources/styles";
import type { HomeAssistantConfig, HomeAssistantUI, Route } from "../../types";
import { isMobileClient } from "../../util/is_mobile";
import "./ha-enable-shortcuts-row";
import "./ha-force-narrow-row";
import "./ha-push-notifications-row";
import "./ha-set-suspend-row";
import "./ha-set-vibrate-row";

@customElement("ha-profile-section-browser")
class HaProfileSectionBrowser extends LitElement {
  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, HomeAssistantUI["dockedSidebar"]>({
    transformer: ({ dockedSidebar }) => dockedSidebar,
  })
  private _dockedSidebar!: HomeAssistantUI["dockedSidebar"];

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HomeAssistantConfig["config"]>({
    transformer: ({ config }) => config,
  })
  private _config!: HomeAssistantConfig["config"];

  protected render(): TemplateResult {
    return html`
      <hass-subpage
        .narrow=${this.narrow}
        back-path="/profile"
        .header=${this._localize(
          isExternal
            ? "ui.panel.profile.mobile_app_settings"
            : "ui.panel.profile.browser_settings"
        )}
      >
        <div class="container">
          <ha-card
            .header=${this._localize(
              isExternal
                ? "ui.panel.profile.mobile_app_settings"
                : "ui.panel.profile.browser_settings"
            )}
          >
            <div class="card-content">
              ${this._localize("ui.panel.profile.client_settings_detail")}
            </div>
            ${
              this._dockedSidebar !== "auto" || !this.narrow
                ? html`<ha-force-narrow-row></ha-force-narrow-row>`
                : ""
            }
            ${
              "vibrate" in navigator
                ? html`<ha-set-vibrate-row></ha-set-vibrate-row>`
                : ""
            }
            ${
              !isExternal && isComponentLoaded(this._config, "html5.notify")
                ? html`<ha-push-notifications-row></ha-push-notifications-row>`
                : ""
            }
            <ha-set-suspend-row></ha-set-suspend-row>
            ${
              !isMobileClient
                ? html`
                    <ha-enable-shortcuts-row
                      id="shortcuts"
                    ></ha-enable-shortcuts-row>
                  `
                : ""
            }
          </ha-card>
        </div>
      </hass-subpage>
    `;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        :host {
          user-select: initial;
        }

        .container {
          padding: var(--ha-space-2) var(--ha-content-gutter)
            calc(var(--ha-space-4) + var(--safe-area-inset-bottom));
        }

        ha-card {
          margin: 0 auto var(--ha-space-4);
          max-width: var(--ha-content-width-narrow);
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-profile-section-browser": HaProfileSectionBrowser;
  }
}
