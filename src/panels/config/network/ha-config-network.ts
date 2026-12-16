import type { ContextType } from "@lit/context";
import type { HassConfig } from "home-assistant-js-websocket";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { isComponentLoaded } from "../../../common/config/is_component_loaded";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-alert";
import "../../../components/ha-card";
import "../../../components/ha-button";
import "../../../components/ha-network";
import "../../../components/ha-settings-row";
import { apiContext, configContext } from "../../../data/context";
import { fetchNetworkInfo } from "../../../data/hassio/network";
import type { NetworkConfig } from "../../../data/network";
import { getNetworkConfig, setNetworkConfig } from "../../../data/network";
import { haStyle } from "../../../resources/styles";
import type { HomeAssistantConfig } from "../../../types";

@customElement("ha-config-network")
class ConfigNetwork extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: (value) => value?.config,
  })
  private _config!: HassConfig;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _networkConfig?: NetworkConfig;

  @state() private _error?: { code: string; message: string };

  protected render() {
    if (!isComponentLoaded(this._config, "network")) {
      return nothing;
    }

    return html`
      <ha-card
        outlined
        header=${this._localize("ui.panel.config.network.network_adapter")}
      >
        <div class="card-content">
          ${
            this._error
              ? html`
                  <ha-alert alert-type="error"
                    >${this._error.message || this._error.code}</ha-alert
                  >
                `
              : ""
          }
          <p>
            ${this._localize("ui.panel.config.network.network_adapter_info")}
          </p>
          <ha-network
            @network-config-changed=${this._configChanged}
            .networkConfig=${this._networkConfig}
          ></ha-network>
        </div>
        <div class="card-actions">
          <ha-button @click=${this._save}>
            ${this._localize(
              "ui.panel.config.core.section.core.core_config.save_button"
            )}
          </ha-button>
        </div>
      </ha-card>
    `;
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    if (isComponentLoaded(this._config, "network")) {
      this._load();
    }
  }

  private async _load() {
    this._error = undefined;
    try {
      const coreNetwork = await getNetworkConfig(this._api.callWS);
      if (isComponentLoaded(this._config, "hassio")) {
        const supervisorNetwork = await fetchNetworkInfo(this._api.callWS);
        const interfaces = new Set(
          supervisorNetwork.interfaces.map((int) => int.interface)
        );
        if (interfaces.size) {
          coreNetwork.adapters = coreNetwork.adapters.filter((adapter) =>
            interfaces.has(adapter.name)
          );
        }
      }
      this._networkConfig = coreNetwork;
    } catch (err: any) {
      this._error = err.message || err;
    }
  }

  private async _save() {
    this._error = undefined;
    try {
      await setNetworkConfig(
        this._api.callWS,
        this._networkConfig?.configured_adapters || []
      );
    } catch (err: any) {
      this._error = err.message || err;
    }
  }

  private _configChanged(event: CustomEvent): void {
    this._networkConfig = {
      ...this._networkConfig!,
      configured_adapters: event.detail.configured_adapters,
    };
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        .error {
          color: var(--error-color);
        }

        ha-settings-row {
          padding: 0;
        }

        .card-actions {
          display: flex;
          flex-direction: row-reverse;
          justify-content: space-between;
          align-items: center;
        }
      `, // row-reverse so we tab first to "save"
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-network": ConfigNetwork;
  }
}
