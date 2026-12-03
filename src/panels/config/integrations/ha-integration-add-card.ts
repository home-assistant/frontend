import { mdiPlus, mdiRadar } from "@mdi/js";
import type { CSSResultGroup } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-card";
import "../../../components/ha-ripple";
import "../../../components/ha-svg-icon";
import "../../../components/item/ha-row-item";

/**
 * The first tile on the integrations page. Opens the add dialog and tells how
 * many discovered devices wait there.
 */
@customElement("ha-integration-add-card")
export class HaIntegrationAddCard extends LitElement {
  @property({ type: Number }) public discovered = 0;

  // The search typed on the page, carried over to the dialog
  @property() public search?: string;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  protected render() {
    const discovered = this.discovered > 0;
    return html`
      <ha-card outlined class=${discovered ? "discovered" : ""}>
        <button class="ripple-anchor">
          <ha-ripple></ha-ripple>
          <ha-row-item>
            <div slot="start" class="icon">
              <ha-svg-icon .path=${mdiPlus}></ha-svg-icon>
            </div>
            <span slot="headline" class="name">
              ${this._localize(
                "ui.panel.config.integrations.add_device_or_integration"
              )}
            </span>
            <span slot="supporting-text" class="supporting">
              ${
                this.search
                  ? this._localize(
                      "ui.panel.config.integrations.add_card.search",
                      { term: this.search }
                    )
                  : discovered
                    ? html`<ha-svg-icon .path=${mdiRadar}></ha-svg-icon>
                        ${this._localize(
                          "ui.panel.config.integrations.add_card.discovered",
                          { count: this.discovered }
                        )}`
                    : this._localize(
                        "ui.panel.config.integrations.add_card.none_discovered"
                      )
              }
            </span>
            ${
              discovered && !this.search
                ? html`<span slot="end" class="badge">${this.discovered}</span>`
                : nothing
            }
          </ha-row-item>
        </button>
      </ha-card>
    `;
  }

  static styles: CSSResultGroup = css`
    :host {
      display: block;
    }
    ha-card {
      height: 100%;
      overflow: hidden;
      --ha-card-border-color: var(--ha-color-border-primary-quiet);
      background-color: var(--ha-color-fill-primary-quiet-resting);
    }
    ha-card:hover {
      background-color: var(--ha-color-fill-primary-quiet-hover);
    }
    ha-card.discovered {
      --ha-card-border-color: var(--primary-color);
    }
    .ripple-anchor {
      all: unset;
      display: flex;
      flex-direction: column;
      height: 100%;
      width: 100%;
      position: relative;
      cursor: pointer;
      box-sizing: border-box;
      --ha-ripple-hover-color: transparent;
    }
    ha-card:has(.ripple-anchor:focus-visible) {
      outline: var(--ha-border-width-md) solid var(--primary-color);
      outline-offset: 2px;
    }
    ha-row-item {
      --ha-row-item-padding-block: var(--ha-space-4);
      --ha-row-item-padding-inline: var(--ha-space-4);
      --ha-row-item-gap: var(--ha-space-4);
    }
    ha-row-item::part(headline) {
      font-size: var(--ha-font-size-l);
      color: var(--primary-color);
      font-weight: var(--ha-font-weight-medium);
    }
    .icon {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 40px;
      height: 40px;
      border-radius: var(--ha-border-radius-circle);
      background-color: var(--primary-color);
      color: var(--text-primary-color);
    }
    .name {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .supporting {
      display: flex;
      align-items: center;
      gap: var(--ha-space-1);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .supporting ha-svg-icon {
      --mdc-icon-size: 16px;
      color: var(--primary-color);
      flex: none;
    }
    .badge {
      display: flex;
      align-items: center;
      justify-content: center;
      min-width: 24px;
      height: 24px;
      padding: 0 var(--ha-space-2);
      box-sizing: border-box;
      border-radius: var(--ha-border-radius-pill);
      background-color: var(--primary-color);
      color: var(--text-primary-color);
      font-size: var(--ha-font-size-s);
      font-weight: var(--ha-font-weight-medium);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-integration-add-card": HaIntegrationAddCard;
  }
}
