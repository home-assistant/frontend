import type { Auth } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import type { CastManager } from "../../../cast/cast_manager";
import {
  castSendShowLovelaceView,
  ensureConnectedCastSession,
} from "../../../cast/receiver_messages";
import { consume } from "../../../common/decorators/consume";
import { transform } from "../../../common/decorators/transform";
import "../../../components/ha-button";
import "../../../components/ha-icon";
import { configContext } from "../../../data/context";
import type { HomeAssistantConfig } from "../../../types";
import type { CastConfig, LovelaceRow } from "../entity-rows/types";

@customElement("hui-cast-row")
class HuiCastRow extends LitElement implements LovelaceRow {
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, Auth>({
    transformer: ({ auth }) => auth,
  })
  private _auth!: Auth;

  @state() private _config?: CastConfig;

  @state() private _castManager?: CastManager | null;

  @state() private _noHTTPS = false;

  private _removeCastListeners?: (() => void)[];

  public connectedCallback() {
    super.connectedCallback();
    if (this._castManager) {
      this._attachCastListeners(this._castManager);
      this.requestUpdate();
    }
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._detachCastListeners();
  }

  public setConfig(config: CastConfig): void {
    this._config = {
      icon: "mdi:television",
      name: "Home Assistant Cast",
      view: 0,
      ...config,
    };
  }

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const active =
      this._castManager &&
      this._castManager.status &&
      this._config.view === this._castManager.status.lovelacePath &&
      this._config.dashboard === this._castManager.status.urlPath;

    return html`
      <ha-icon .icon=${this._config.icon}></ha-icon>
      <div class="flex">
        <div class="name">${this._config.name}</div>
        ${
          this._noHTTPS
            ? html` Cast requires HTTPS `
            : this._castManager === undefined
              ? nothing
              : this._castManager === null
                ? html` Cast API unavailable `
                : this._castManager.castState === "NO_DEVICES_AVAILABLE"
                  ? html` No devices found `
                  : html`
                      <div class="controls">
                        <google-cast-launcher></google-cast-launcher>
                        <ha-button
                          @click=${this._sendLovelace}
                          class=${classMap({ inactive: !active })}
                          appearance="plain"
                          size="s"
                          .disabled=${!this._castManager.status}
                        >
                          SHOW
                        </ha-button>
                      </div>
                    `
        }
      </div>
    `;
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    if (location.protocol === "http:" && location.hostname !== "localhost") {
      this._noHTTPS = true;
    }
    import("../../../cast/cast_manager").then(({ getCastManager }) =>
      getCastManager(this._auth).then(
        (mgr) => {
          this._castManager = mgr;
          if (this.isConnected) {
            this._attachCastListeners(mgr);
          }
        },
        () => {
          this._castManager = null;
        }
      )
    );
  }

  protected updated(changedProps: PropertyValues<this>) {
    super.updated(changedProps);
    if (this._config && this._config.hide_if_unavailable) {
      this.style.display =
        !this._castManager ||
        this._castManager.castState === "NO_DEVICES_AVAILABLE"
          ? "none"
          : "";
    }
  }

  private _attachCastListeners(mgr: CastManager) {
    this._detachCastListeners();
    const update = () => {
      this.requestUpdate();
    };
    this._removeCastListeners = [
      mgr.addEventListener("connection-changed", update),
      mgr.addEventListener("state-changed", update),
    ];
  }

  private _detachCastListeners() {
    this._removeCastListeners?.forEach((remove) => remove());
    this._removeCastListeners = undefined;
  }

  private async _sendLovelace() {
    await ensureConnectedCastSession(this._castManager!, this._auth);
    castSendShowLovelaceView(
      this._castManager!,
      this._auth.data.hassUrl,
      this._config!.view!,
      this._config!.dashboard
    );
  }

  static styles = css`
    :host {
      display: flex;
      align-items: center;
    }
    ha-icon {
      padding: 8px;
      color: var(--state-icon-color);
    }
    .flex {
      flex: 1;
      margin-left: 16px;
      margin-inline-start: 16px;
      margin-inline-end: initial;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .name {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .controls {
      display: flex;
      align-items: center;
    }
    google-cast-launcher {
      margin-right: 0.57em;
      margin-inline-end: -0.57em;
      margin-inline-start: initial;
      cursor: pointer;
      display: inline-block;
      height: 24px;
      width: 24px;
    }
    .inactive {
      padding: 0 4px;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-cast-row": HuiCastRow;
  }
}
