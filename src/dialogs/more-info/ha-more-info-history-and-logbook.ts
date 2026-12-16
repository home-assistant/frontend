import type { HassConfig, HassEntityState } from "home-assistant-js-websocket";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../common/decorators/consume";
import { consumeEntityState } from "../../common/decorators/consume-context-entry";
import { transform } from "../../common/decorators/transform";
import { configContext } from "../../data/context";
import type { HomeAssistantConfig } from "../../types";
import {
  computeShowHistoryComponent,
  computeShowLogBookComponent,
} from "./const";
import "./ha-more-info-history";
import "./ha-more-info-logbook";

@customElement("ha-more-info-history-and-logbook")
export class MoreInfoHistoryAndLogbook extends LitElement {
  @property({ attribute: false }) public entityId!: string;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: (value) => value?.config,
  })
  private _hassConfig?: HassConfig;

  @state()
  @consumeEntityState({ entityIdPath: ["entityId"] })
  private _stateObj?: HassEntityState;

  protected render() {
    if (!this._hassConfig) {
      return nothing;
    }
    return html`
      ${
        computeShowHistoryComponent(this._hassConfig, this.entityId)
          ? html`
              <ha-more-info-history
                .entityId=${this.entityId}
              ></ha-more-info-history>
            `
          : ""
      }
      ${
        computeShowLogBookComponent(this._hassConfig, this._stateObj)
          ? html`
              <ha-more-info-logbook
                .entityId=${this.entityId}
              ></ha-more-info-logbook>
            `
          : ""
      }
    `;
  }

  static styles = css`
    ha-more-info-history,
    ha-more-info-logbook {
      display: block;
    }
    ha-more-info-history + ha-more-info-logbook {
      margin-top: var(--ha-space-4);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-more-info-history-and-logbook": MoreInfoHistoryAndLogbook;
  }
}
