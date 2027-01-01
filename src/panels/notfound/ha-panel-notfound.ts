import type { PropertyValues } from "lit";
import { LitElement, html, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import { internationalizationContext } from "../../data/context";
import type { LovelaceConfig } from "../../data/lovelace/config/types";
import { NOT_FOUND_PANEL } from "../../data/panel";
import type {
  HomeAssistant,
  HomeAssistantInternationalization,
  PanelInfo,
  Route,
} from "../../types";
import type { EmptyStateCardConfig } from "../lovelace/cards/types";
import "../lovelace/hui-root";
import type { Lovelace } from "../lovelace/types";

@customElement("ha-panel-notfound")
class HaPanelNotFound extends LitElement {
  private _hass!: HomeAssistant;

  @property({ attribute: false, noAccessor: true })
  public get hass(): HomeAssistant {
    return this._hass;
  }

  public set hass(hass: HomeAssistant) {
    this._hass = hass;
    if (this._root) {
      this._root.hass = hass;
    }
  }

  @query("hui-root") private _root?: HTMLElementTagNameMap["hui-root"];

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route?: Route;

  @property({ attribute: false }) public panel?: PanelInfo;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state() private _lovelace?: Lovelace;

  public willUpdate(changedProps: PropertyValues) {
    if (!this.hasUpdated) {
      this._setup();
      return;
    }

    if (changedProps.has("_i18n")) {
      const oldI18n = changedProps.get("_i18n") as
        HomeAssistantInternationalization | undefined;
      if (oldI18n && oldI18n.localize !== this._i18n.localize) {
        this._setLovelace();
      }
    }
  }

  private async _setup() {
    await this._i18n.loadFragmentTranslation("lovelace");
    this._setLovelace();
  }

  protected render() {
    if (!this._lovelace) {
      return nothing;
    }

    return html`
      <hui-root
        .hass=${this._hass}
        .narrow=${this.narrow}
        .lovelace=${this._lovelace}
        .route=${this.route}
        .panel=${this.panel}
        no-edit
      ></hui-root>
    `;
  }

  private _setLovelace() {
    const config: LovelaceConfig = {
      views: [
        {
          type: "panel",
          cards: [
            {
              type: "empty-state",
              content_only: true,
              icon: "mdi:lock",
              title: this._i18n.localize("ui.panel.notfound.no_access_title"),
              content: this._i18n.localize(
                "ui.panel.notfound.no_access_content"
              ),
              buttons: [
                {
                  text: this._i18n.localize(
                    "ui.panel.notfound.no_access_go_to_profile"
                  ),
                  tap_action: {
                    action: "navigate",
                    navigation_path: "/profile/dashboard",
                  },
                },
              ],
            } as EmptyStateCardConfig,
          ],
        },
      ],
    };

    this._lovelace = {
      config: config,
      rawConfig: config,
      editMode: false,
      urlPath: NOT_FOUND_PANEL,
      mode: "generated",
      locale: this._i18n.locale,
      enableFullEditMode: () => undefined,
      saveConfig: async () => undefined,
      deleteConfig: async () => undefined,
      setEditMode: () => undefined,
      showToast: () => undefined,
    };
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-panel-notfound": HaPanelNotFound;
  }
}
