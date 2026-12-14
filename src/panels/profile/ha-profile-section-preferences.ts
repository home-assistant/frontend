import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import { transform } from "../../common/decorators/transform";
import type { LocalizeFunc } from "../../common/translations/localize";
import "../../components/ha-button";
import "../../components/ha-card";
import "../../components/item/ha-row-item";
import { configContext, connectionContext } from "../../data/context";
import type { CoreFrontendUserData } from "../../data/frontend";
import { subscribeFrontendUserData } from "../../data/frontend";
import { showEditSidebarDialog } from "../../dialogs/sidebar/show-dialog-edit-sidebar";
import "../../layouts/hass-subpage";
import { haStyle } from "../../resources/styles";
import type {
  HomeAssistantConfig,
  HomeAssistantConnection,
  Route,
} from "../../types";
import "./ha-entity-id-picker-row";
import "./ha-pick-dashboard-row";

@customElement("ha-profile-section-preferences")
class HaProfileSectionPreferences extends LitElement {
  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, boolean>({
    transformer: ({ user }) => !!user?.is_admin,
  })
  private _isAdmin = false;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, Connection>({
    transformer: ({ connection }) => connection,
  })
  private _connection?: Connection;

  @state() private _coreUserData?: CoreFrontendUserData | null;

  private _unsubCoreData?: Promise<UnsubscribeFunc>;

  private _subscribeCoreData() {
    this._unsubscribeCoreData();
    if (!this._connection) {
      return;
    }
    this._unsubCoreData = subscribeFrontendUserData(
      this._connection,
      "core",
      ({ value }) => {
        this._coreUserData = value;
      }
    );
  }

  private _unsubscribeCoreData() {
    if (this._unsubCoreData) {
      this._unsubCoreData.then((unsub) => unsub());
      this._unsubCoreData = undefined;
    }
  }

  public connectedCallback() {
    super.connectedCallback();
    if (this.hasUpdated) {
      this._subscribeCoreData();
    }
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    if (changedProps.has("_connection")) {
      this._subscribeCoreData();
    }
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._unsubscribeCoreData();
  }

  protected render(): TemplateResult {
    return html`
      <hass-subpage
        .narrow=${this.narrow}
        back-path="/profile"
        .header=${this._localize("ui.panel.profile.user_preferences_header")}
      >
        <div class="container">
          <ha-card
            .header=${this._localize(
              "ui.panel.profile.user_preferences_header"
            )}
          >
            <div class="card-content">
              ${this._localize("ui.panel.profile.user_preferences_detail")}
            </div>
            <ha-pick-dashboard-row
              .narrow=${this.narrow}
            ></ha-pick-dashboard-row>
            <ha-row-item>
              <span slot="headline"
                >${this._localize(
                  "ui.panel.profile.customize_sidebar.header"
                )}</span
              >
              <span slot="supporting-text"
                >${this._localize(
                  "ui.panel.profile.customize_sidebar.description"
                )}</span
              >
              <ha-button
                slot="end"
                appearance="plain"
                size="s"
                @click=${this._customizeSidebar}
              >
                ${this._localize("ui.panel.profile.customize_sidebar.button")}
              </ha-button>
            </ha-row-item>
            ${
              this._isAdmin
                ? html`
                    <ha-entity-id-picker-row
                      .coreUserData=${this._coreUserData}
                    ></ha-entity-id-picker-row>
                  `
                : ""
            }
          </ha-card>
        </div>
      </hass-subpage>
    `;
  }

  private _customizeSidebar() {
    showEditSidebarDialog(this);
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
    "ha-profile-section-preferences": HaProfileSectionPreferences;
  }
}
