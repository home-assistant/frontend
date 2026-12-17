import { mdiCellphone, mdiEarth, mdiLock, mdiMonitor, mdiTune } from "@mdi/js";
import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { isComponentLoaded } from "../../common/config/is_component_loaded";
import { consume } from "../../common/decorators/consume";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import { fireEvent } from "../../common/dom/fire_event";
import type { LocalizeFunc } from "../../common/translations/localize";
import "../../components/ha-button";
import "../../components/ha-card";
import "../../components/ha-config-navigation-list";
import "../../components/user/ha-user-badge";
import "./ha-pick-theme-row";
import { configContext } from "../../data/context";
import { isExternal } from "../../data/external";
import { showConfirmationDialog } from "../../dialogs/generic/show-dialog-box";
import "../../layouts/hass-subpage";
import type { PageNavigation } from "../../layouts/hass-tabs-subpage";
import { haStyle } from "../../resources/styles";
import type { HomeAssistantConfig, Route } from "../../types";
import { showEditProfileDialog } from "./show-dialog-edit-profile";

@customElement("ha-profile-dashboard")
class HaProfileDashboard extends LitElement {
  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: HomeAssistantConfig;

  protected render(): TemplateResult {
    const pages: PageNavigation[] = [
      {
        path: "/profile/preferences",
        name: this._localize("ui.panel.profile.user_preferences_header"),
        description: this._localize(
          "ui.panel.profile.user_preferences_description"
        ),
        iconPath: mdiTune,
      },
      {
        path: "/profile/localization",
        name: this._localize("ui.panel.profile.localization_header"),
        description: this._localize(
          "ui.panel.profile.localization_description"
        ),
        iconPath: mdiEarth,
      },
      {
        path: "/profile/browser",
        name: this._localize(
          isExternal
            ? "ui.panel.profile.mobile_app_settings"
            : "ui.panel.profile.browser_settings"
        ),
        description: this._localize("ui.panel.profile.browser_description"),
        iconPath: isExternal ? mdiCellphone : mdiMonitor,
      },
      {
        path: "/profile/security",
        name: this._localize("ui.panel.profile.tabs.security"),
        description: this._localize("ui.panel.profile.security_description"),
        iconPath: mdiLock,
      },
    ];

    return html`
      <hass-subpage
        main-page
        .narrow=${this.narrow}
        .header=${this._localize("panel.profile")}
      >
        <div class="container">
          <ha-card>
            <div class="card-content">
              <div class="heading">
                <ha-user-badge .user=${this._hassConfig.user}></ha-user-badge>
                <div class="details">
                  ${this._hassConfig.user!.name}
                  ${
                    this._hassConfig.user!.is_owner
                      ? html`<br /><small
                            >${this._localize(
                              "ui.panel.profile.is_owner"
                            )}</small
                          >`
                      : ""
                  }
                </div>
                <div class="actions">
                  ${
                    isComponentLoaded(this._hassConfig.config, "person")
                      ? html`<ha-button
                          appearance="plain"
                          @click=${this._handleEditProfile}
                        >
                          ${this._localize(
                            "ui.panel.profile.edit_profile.button"
                          )}
                        </ha-button>`
                      : nothing
                  }
                  <ha-button
                    variant="danger"
                    appearance="plain"
                    @click=${this._handleLogOut}
                  >
                    ${this._localize("ui.panel.profile.logout")}
                  </ha-button>
                </div>
              </div>
            </div>
          </ha-card>
          <ha-card .header=${this._localize("ui.panel.profile.themes.header")}>
            <ha-pick-theme-row .narrow=${this.narrow}></ha-pick-theme-row>
          </ha-card>
          <ha-card outlined>
            <ha-config-navigation-list
              .pages=${pages}
              has-secondary
              .label=${this._localize("panel.profile")}
            ></ha-config-navigation-list>
          </ha-card>
        </div>
      </hass-subpage>
    `;
  }

  private _handleEditProfile() {
    showEditProfileDialog(this);
  }

  private _handleLogOut() {
    showConfirmationDialog(this, {
      title: this._localize("ui.panel.profile.logout_title"),
      text: this._localize("ui.panel.profile.logout_text"),
      confirmText: this._localize("ui.panel.profile.logout"),
      confirm: () => fireEvent(this, "hass-logout"),
      destructive: true,
    });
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

        ha-card[outlined] {
          overflow: hidden;
        }

        .heading {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: var(--ha-space-2) var(--ha-space-4);
        }

        ha-user-badge {
          flex-shrink: 0;
          width: var(--ha-space-10);
          height: var(--ha-space-10);
        }

        .details {
          flex: 1 1 auto;
          min-width: 0;
          overflow-wrap: anywhere;
          font-size: var(--ha-font-size-xl);
          font-weight: var(--ha-font-weight-normal);
          line-height: var(--ha-line-height-condensed);
          color: var(--primary-text-color);
        }

        .details small {
          font-size: var(--ha-font-size-m);
          color: var(--secondary-text-color);
        }

        .actions {
          display: flex;
          flex-wrap: wrap;
          justify-content: flex-end;
          margin-inline-start: auto;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-profile-dashboard": HaProfileDashboard;
  }
}
