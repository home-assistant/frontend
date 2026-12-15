import type { ContextType } from "@lit/context";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-card";
import "../../../components/item/ha-list-item-button";
import "../../../components/list/ha-list-base";
import {
  apiContext,
  brandsAccessTokenContext,
  configContext,
  uiContext,
} from "../../../data/context";
import type {
  IntegrationManifest,
  IntegrationSetup,
} from "../../../data/integration";
import {
  domainToName,
  fetchIntegrationManifests,
  fetchIntegrationSetups,
} from "../../../data/integration";
import type { HomeAssistantConfig, HomeAssistantUI } from "../../../types";
import { brandsUrl } from "../../../util/brands-url";
import { documentationUrlForVersion } from "../../../util/documentation-url";

@customElement("integrations-startup-time")
class IntegrationsStartupTime extends LitElement {
  @property({ type: Boolean }) public narrow = false;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _config!: HomeAssistantConfig;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, boolean | undefined>({
    transformer: ({ themes }) => themes?.darkMode,
  })
  private _darkMode?: boolean;

  @state()
  @consume({ context: brandsAccessTokenContext, subscribe: true })
  // @ts-ignore re-render trigger only, its value is never read
  private _brandsAccessToken?: string;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _manifests?: Record<string, IntegrationManifest>;

  @state() private _setups?: IntegrationSetup[];

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    this._fetchManifests();
    this._fetchSetups();
  }

  protected render() {
    if (!this._setups) {
      return nothing;
    }

    return html`
      <ha-list-base>
        ${this._setups?.map((setup) => {
          const manifest = this._manifests && this._manifests[setup.domain];
          const docLink =
            (manifest
              ? manifest.is_built_in
                ? documentationUrlForVersion(
                    this._config.config.version,
                    `/integrations/${manifest.domain}`
                  )
                : manifest.documentation
              : "") || "";

          const setupSeconds = setup.seconds?.toFixed(2);
          return html`
            <ha-list-item-button .href=${docLink} target="_blank">
              <img
                alt=""
                loading="lazy"
                src=${brandsUrl(
                  {
                    domain: setup.domain,
                    type: "icon",
                    darkOptimized: this._darkMode,
                  },
                  this._config.auth?.data.hassUrl
                )}
                crossorigin="anonymous"
                referrerpolicy="no-referrer"
                slot="start"
              />
              <span slot="headline">
                ${domainToName(this._localize, setup.domain, manifest)}
              </span>
              <span slot="supporting-text">${setup.domain}</span>
              <span slot="end">
                ${setupSeconds ? html`${setupSeconds} s` : ""}
              </span>
            </ha-list-item-button>
          `;
        })}
      </ha-list-base>
    `;
  }

  private async _fetchManifests() {
    const manifests = {};
    for (const manifest of await fetchIntegrationManifests(this._api.callWS)) {
      manifests[manifest.domain] = manifest;
    }
    this._manifests = manifests;
  }

  private async _fetchSetups() {
    const setups = await fetchIntegrationSetups(this._api.callWS);
    this._setups = setups.sort((a, b) => {
      if (a.seconds === b.seconds) {
        return 0;
      }
      if (a.seconds === undefined) {
        return 1;
      }
      if (b.seconds === undefined) {
        return 1;
      }
      return b.seconds - a.seconds;
    });
  }

  static styles = css`
    img {
      display: block;
      max-height: 40px;
      max-width: 40px;
      border-radius: var(--ha-border-radius-square);
    }
    span[slot="end"] {
      font-size: var(--ha-font-size-s);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "integrations-startup-time": IntegrationsStartupTime;
  }
}
