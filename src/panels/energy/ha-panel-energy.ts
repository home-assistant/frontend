import type { Connection } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { LitElement, css, html } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import { navigate } from "../../common/navigate";
import { sanitizeNavigationPath } from "../../common/url/sanitize-navigation-path";
import "../../components/ha-alert";
import "../../components/ha-icon-button-arrow-prev";
import "../../components/ha-menu-button";
import {
  connectionContext,
  internationalizationContext,
} from "../../data/context";
import type { EnergyFrontendSystemData } from "../../data/frontend";
import { fetchFrontendSystemData } from "../../data/frontend";
import type { LovelaceConfig } from "../../data/lovelace/config/types";
import { haStyle } from "../../resources/styles";
import type {
  HomeAssistant,
  HomeAssistantInternationalization,
  PanelInfo,
} from "../../types";
import { generateLovelaceDashboardStrategy } from "../lovelace/strategies/get-strategy";
import "../lovelace/hui-root";
import type { Lovelace } from "../lovelace/types";
import { DEFAULT_POWER_COLLECTION_KEY } from "../../data/energy";

@customElement("ha-panel-energy")
class PanelEnergy extends LitElement {
  private _hass!: HomeAssistant;

  @query("hui-root") private _huiRoot?: HTMLElement & { hass?: HomeAssistant };

  @property({ attribute: false, noAccessor: true })
  public get hass(): HomeAssistant {
    return this._hass;
  }

  public set hass(hass: HomeAssistant) {
    this._hass = hass;
    if (this._huiRoot) {
      this._huiRoot.hass = hass;
    }
  }

  @property({ type: Boolean, reflect: true }) public narrow = false;

  @property({ attribute: false }) public panel?: PanelInfo;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @consume({
    context: connectionContext,
    subscribe: true,
    transform: ({ connection }) => connection,
  })
  private _connection!: Connection;

  @state() private _lovelace?: Lovelace;

  @state() private _config: EnergyFrontendSystemData = {};

  @property({ attribute: false }) public route?: {
    path: string;
    prefix: string;
  };

  @state() private _searchParms = new URLSearchParams(window.location.search);

  @state()
  private _error?: string;

  public willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    // Initial setup
    if (!this.hasUpdated) {
      this._setup();
      return;
    }

    if (!changedProps.has("_i18n")) {
      return;
    }

    const oldI18n = changedProps.get("_i18n") as
      HomeAssistantInternationalization | undefined;
    if (this._lovelace && oldI18n && oldI18n.localize !== this._i18n.localize) {
      this._setLovelace();
    }
  }

  private async _setup() {
    await Promise.all([
      this._i18n.loadFragmentTranslation("lovelace"),
      this._i18n.loadFragmentTranslation("energy"),
      this._loadSystemData(),
    ]);
    this._loadConfig();
  }

  private async _loadSystemData() {
    try {
      const data = await fetchFrontendSystemData(this._connection, "energy");
      this._config = data || {};
    } catch (_err) {
      this._config = {};
    }
  }

  private async _loadConfig() {
    try {
      this._error = undefined;
      await this._setLovelace();
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error("Failed to load energy config:", err);
      this._error = (err as Error).message || "Unknown error";
      return;
    }

    // Check if current path is valid, navigate to first view if not
    const views = this._lovelace!.config?.views || [];
    const validPaths = views.map((view) => view.path);
    const viewPath: string | undefined = this.route!.path.split("/")[1];
    if (!viewPath || !validPaths.includes(viewPath)) {
      navigate(`${this.route!.prefix}/${validPaths[0]}${location.search}`, {
        replace: true,
        keepDialogs: true,
      });
    } else {
      // Force hui-root to re-process the route by creating a new route object
      this.route = { ...this.route! };
    }
  }

  private async _setLovelace() {
    const config: LovelaceConfig = await generateLovelaceDashboardStrategy(
      {
        strategy: {
          type: "energy",
          default_collection:
            this.route?.path === "/now"
              ? DEFAULT_POWER_COLLECTION_KEY
              : undefined,
          hidden_cards: this._config.hidden_cards,
        },
      },
      this.hass
    );

    this._lovelace = {
      config: config,
      rawConfig: config,
      editMode: false,
      urlPath: "energy",
      mode: "generated",
      locale: this._i18n.locale,
      enableFullEditMode: () => undefined,
      saveConfig: async () => undefined,
      deleteConfig: async () => undefined,
      setEditMode: () => this._navigateConfig(),
      showToast: () => undefined,
    };
  }

  protected render() {
    if (this._error) {
      return html`
        <div class="centered">
          <ha-alert alert-type="error">
            ${this._i18n.localize("ui.panel.energy.error_loading_preferences", {
              error: this._error,
            })}
          </ha-alert>
        </div>
      `;
    }

    if (!this._lovelace) {
      return html`
        <div class="centered">
          <ha-spinner size="large"></ha-spinner>
        </div>
      `;
    }

    return html`
      <hui-root
        .hass=${this.hass}
        .narrow=${this.narrow}
        .lovelace=${this._lovelace}
        .route=${this.route}
        .panel=${this.panel}
        .backButton=${this._searchParms.has("historyBack")}
        .backPath=${
          sanitizeNavigationPath(this._searchParms.get("backPath")) || "/"
        }
        @reload-energy-panel=${this._reloadConfig}
      >
      </hui-root>
    `;
  }

  private _navigateConfig(ev?: Event) {
    ev?.stopPropagation();
    const viewPath = this.route?.path?.split("/")[1] || "";
    const tabMap: Record<string, string> = {
      overview: "electricity",
      electricity: "electricity",
      gas: "gas",
      heat: "heat",
      water: "water",
      now: "electricity",
    };
    const tab = tabMap[viewPath] || "electricity";
    navigate(`/config/energy/${tab}?historyBack=1`);
  }

  private async _reloadConfig() {
    await this._loadSystemData();
    this._loadConfig();
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        :host {
          --ha-view-sections-column-max-width: 100%;
          user-select: none;
        }
        .centered {
          width: 100%;
          height: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-panel-energy": PanelEnergy;
  }
}

declare global {
  interface HASSDomEvents {
    "reload-energy-panel": undefined;
  }
}
