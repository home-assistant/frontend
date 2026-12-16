import type { HassConfig, HassEntityState } from "home-assistant-js-websocket";
import { css, html, LitElement } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import { consumeEntityState } from "../../common/decorators/consume-context-entry";
import { transform } from "../../common/decorators/transform";
import { computeDomain } from "../../common/entity/compute_domain";
import { configContext } from "../../data/context";
import type { ExtEntityRegistryEntry } from "../../data/entity/entity_registry";
import type { HomeAssistant, HomeAssistantConfig } from "../../types";
import {
  computeShowHistoryComponent,
  computeShowLogBookComponent,
  computeShowNewMoreInfo,
  computeShowUnavailableInfo,
  DOMAINS_FULL_HEIGHT_MORE_INFO,
  DOMAINS_NO_INFO,
  DOMAINS_WITH_MORE_INFO,
} from "./const";
import "./ha-more-info-history";
import "./ha-more-info-logbook";
import "./ha-more-info-unavailable";
import "./more-info-content";
import type { MoreInfoContent } from "./more-info-content";

@customElement("ha-more-info-info")
export class MoreInfoInfo extends LitElement {
  private _hass?: HomeAssistant;

  @property({ attribute: false, noAccessor: true })
  public get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  public set hass(hass: HomeAssistant | undefined) {
    this._hass = hass;
    if (this._content) {
      this._content.hass = hass;
    }
  }

  @property({ attribute: false }) public entityId!: string;

  @property({ attribute: false }) public entry?: ExtEntityRegistryEntry | null;

  @property({ attribute: false }) public editMode?: boolean;

  @property({ attribute: false }) public data?: Record<string, any>;

  @state()
  @consumeEntityState({ entityIdPath: ["entityId"] })
  private _stateObj?: HassEntityState;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig | undefined>({
    transformer: (value) => value?.config,
  })
  private _hassConfig?: HassConfig;

  @query("more-info-content") private _content?: MoreInfoContent;

  protected render() {
    const entityId = this.entityId;
    const stateObj = this._stateObj;

    if (!stateObj || computeShowUnavailableInfo(stateObj)) {
      return html`<ha-more-info-unavailable
        .entry=${this.entry}
        .stateObj=${stateObj}
      ></ha-more-info-unavailable>`;
    }

    const domain = computeDomain(entityId);
    const isNewMoreInfo = computeShowNewMoreInfo(stateObj);
    const isFullHeight =
      isNewMoreInfo || DOMAINS_FULL_HEIGHT_MORE_INFO.includes(domain);

    return html`
      <div class="container" data-domain=${domain}>
        <div class="content">
          ${
            DOMAINS_NO_INFO.includes(domain) || isNewMoreInfo
              ? ""
              : html`
                  <state-card-content
                    in-dialog
                    .stateObj=${stateObj}
                  ></state-card-content>
                `
          }
          ${
            DOMAINS_WITH_MORE_INFO.includes(domain) ||
            !this._hassConfig ||
            !computeShowHistoryComponent(this._hassConfig, entityId)
              ? ""
              : html`<ha-more-info-history
                  .entityId=${this.entityId}
                ></ha-more-info-history>`
          }
          ${
            DOMAINS_WITH_MORE_INFO.includes(domain) ||
            !this._hassConfig ||
            !computeShowLogBookComponent(this._hassConfig, stateObj)
              ? ""
              : html`<ha-more-info-logbook
                  .entityId=${this.entityId}
                ></ha-more-info-logbook>`
          }
          <more-info-content
            ?full-height=${isFullHeight}
            .stateObj=${stateObj}
            .hass=${this._hass}
            .entry=${this.entry}
            .editMode=${this.editMode}
            .data=${this.data}
          ></more-info-content>
        </div>
      </div>
    `;
  }

  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      flex: 1;
      height: 100%;
    }
    .container {
      display: flex;
      flex-direction: column;
      flex: 1;
    }

    .content {
      display: flex;
      flex-direction: column;
      flex: 1;
      padding: var(--ha-space-6);
      padding-bottom: max(var(--safe-area-inset-bottom), var(--ha-space-6));
    }

    [data-domain="camera"] .content {
      padding: 0;
    }

    more-info-content {
      position: relative;
      display: flex;
      flex-direction: column;
    }
    more-info-content[full-height] {
      flex: 1;
    }

    state-card-content,
    ha-more-info-history,
    ha-more-info-logbook:not(:last-child) {
      display: block;
      margin-bottom: var(--ha-space-4);
    }

    ha-more-info-history,
    ha-more-info-logbook {
      margin-inline: calc(var(--ha-space-6) * -1);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-more-info-info": MoreInfoInfo;
  }
}
