import { startOfYesterday } from "date-fns";
import type { HassConfig, HassEntityState } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { isComponentLoaded } from "../../common/config/is_component_loaded";
import { consume } from "../../common/decorators/consume";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../common/decorators/consume-context-entry";
import { transform } from "../../common/decorators/transform";
import type { LocalizeFunc } from "../../common/translations/localize";
import { createSearchParam } from "../../common/url/search-params";
import { configContext } from "../../data/context";
import "../../panels/logbook/ha-logbook";
import { haStyle } from "../../resources/styles";
import type { HomeAssistantConfig } from "../../types";

@customElement("ha-more-info-logbook")
export class MoreInfoLogbook extends LitElement {
  @property({ attribute: false }) public entityId!: string;

  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: (value) => value?.config,
  })
  private _hassConfig?: HassConfig;

  @state()
  @consumeEntityState({ entityIdPath: ["entityId"] })
  private _stateObj?: HassEntityState;

  private _showMoreHref = "";

  private _time = { recent: 86400 };

  private _entityIdAsList = memoizeOne((entityId: string) => [entityId]);

  protected render() {
    if (
      !this._hassConfig ||
      !isComponentLoaded(this._hassConfig, "logbook") ||
      !this.entityId ||
      !this._stateObj
    ) {
      return nothing;
    }

    return html`
      <div class="header">
        <h2>${this._localize("ui.dialogs.more_info_control.logbook")}</h2>
        <a href=${this._showMoreHref}
          >${this._localize("ui.dialogs.more_info_control.show_more")}</a
        >
      </div>
      <ha-logbook
        .time=${this._time}
        .entityIds=${this._entityIdAsList(this.entityId)}
        name-detail="none"
        max-entries="100"
        narrow
        no-icon
        graph-color
      ></ha-logbook>
    `;
  }

  protected willUpdate(changedProps: PropertyValues<this>): void {
    super.willUpdate(changedProps);

    if (changedProps.has("entityId") && this.entityId) {
      const params = {
        entity_id: this.entityId,
        start_date: startOfYesterday().toISOString(),
        back: "1",
      };

      this._showMoreHref = `/logbook?${createSearchParam(params)}`;
    }
  }

  static get styles() {
    return [
      haStyle,
      css`
        ha-logbook {
          --logbook-max-height: 250px;
          --logbook-horizontal-padding: var(--ha-space-6);
        }
        @media all and (max-width: 450px), all and (max-height: 500px) {
          ha-logbook {
            --logbook-max-height: unset;
          }
        }
        .header {
          display: flex;
          flex-direction: row;
          justify-content: space-between;
          align-items: center;
          margin-bottom: var(--ha-space-2);
          padding-inline: var(--ha-space-6);
        }
        .header > a,
        a:visited {
          color: var(--primary-color);
        }
        h2 {
          margin: 0;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-more-info-logbook": MoreInfoLogbook;
  }
}
