import type { PropertyValues } from "lit";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, queryAll, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { ifDefined } from "lit/directives/if-defined";
import { DragScrollController } from "../../../common/controllers/drag-scroll-controller";
import {
  ScrollFadeController,
  scrollFadeStyles,
} from "../../../common/controllers/scroll-fade-controller";
import { fireEvent } from "../../../common/dom/fire_event";
import "../../../components/ha-card";
import "../../../components/ha-icon";
import "../../../components/ha-icon-next";
import "../../../components/ha-state-icon";
import type { ActionHandlerEvent } from "../../../data/lovelace/action_handler";
import "../../../state-display/state-display";
import type { HomeAssistant } from "../../../types";
import { actionHandler } from "../common/directives/action-handler-directive";
import { hasAction } from "../common/has-action";
import "../heading-badges/hui-heading-badge";
import type { HuiHeadingBadge } from "../heading-badges/hui-heading-badge";
import type {
  LovelaceCard,
  LovelaceCardEditor,
  LovelaceGridOptions,
} from "../types";
import type { HeadingCardConfig } from "./types";

export const migrateHeadingCardConfig = (
  config: HeadingCardConfig
): HeadingCardConfig => {
  const newConfig = { ...config };
  if (newConfig.entities) {
    newConfig.badges = [...(newConfig.badges || []), ...newConfig.entities];
    delete newConfig.entities;
  }
  return newConfig;
};

@customElement("hui-heading-card")
export class HuiHeadingCard extends LitElement implements LovelaceCard {
  public static async getConfigElement(): Promise<LovelaceCardEditor> {
    await import("../editor/config-elements/hui-heading-card-editor");
    return document.createElement("hui-heading-card-editor");
  }

  public static getStubConfig(hass: HomeAssistant): HeadingCardConfig {
    return {
      type: "heading",
      icon: "mdi:fridge",
      heading: hass.localize("ui.panel.lovelace.cards.heading.default_heading"),
    };
  }

  @property({ attribute: false }) public hass?: HomeAssistant;

  @property({ type: Boolean }) public preview = false;

  @state() private _config?: HeadingCardConfig;

  @queryAll("hui-heading-badge")
  private _badges?: NodeListOf<HuiHeadingBadge>;

  private _dragScrollController = new DragScrollController(this, {
    selector: ".badges",
    enabled: false,
  });

  private _badgesScrollFade = new ScrollFadeController(this);

  public setConfig(config: HeadingCardConfig): void {
    this._config = {
      tap_action: {
        action: "none",
      },
      ...migrateHeadingCardConfig(config),
    };
  }

  protected shouldUpdate(changedProps: PropertyValues<this>): boolean {
    if (changedProps.has("hass")) {
      this._badges?.forEach((badge) => {
        badge.hass = this.hass;
      });
    }
    return changedProps.size > 1 || !changedProps.has("hass");
  }

  protected willUpdate(changedProperties: PropertyValues<this>): void {
    if (!changedProperties.size) {
      return;
    }

    this._dragScrollController.enabled = !this.preview;
  }

  public getCardSize(): number {
    return 1;
  }

  public getGridOptions(): LovelaceGridOptions {
    return {
      columns: "full",
      rows: "auto",
      min_columns: 3,
    };
  }

  private _handleAction(ev: ActionHandlerEvent) {
    fireEvent(this, "hass-action", {
      config: this._config!,
      action: ev.detail.action!,
    });
  }

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const actionable = hasAction(this._config.tap_action);

    const style = this._config.heading_style || "title";

    const badges = this._config.badges;
    const badgeDragging = this._dragScrollController.scrolling;

    return html`
      <ha-card>
        <div class="container">
          <div
            class="content ${style}"
            @action=${this._handleAction}
            .actionHandler=${actionHandler()}
            role=${ifDefined(actionable ? "button" : undefined)}
            tabindex=${ifDefined(actionable ? "0" : undefined)}
          >
            ${
              this._config.icon
                ? html`<ha-icon .icon=${this._config.icon}></ha-icon>`
                : nothing
            }
            ${
              this._config.heading && style === "subtitle"
                ? html`<h3 class="heading">${this._config.heading}</h3>`
                : this._config.heading
                  ? html`<h2 class="heading">${this._config.heading}</h2>`
                  : nothing
            }
            ${actionable ? html`<ha-icon-next></ha-icon-next>` : nothing}
          </div>
          ${
            badges?.length
              ? html`
                  <div
                    class=${classMap({
                      badges: true,
                      draggable: !this.preview,
                      "scroll-fade-start": this._badgesScrollFade.start,
                      "scroll-fade-end": this._badgesScrollFade.end,
                      dragging: badgeDragging,
                    })}
                    ${this._badgesScrollFade.target()}
                  >
                    <div class="badges-row">
                      ${badges.map(
                        (config) => html`
                          <hui-heading-badge
                            .config=${config}
                            .hass=${this.hass}
                            .preview=${this.preview}
                          >
                          </hui-heading-badge>
                        `
                      )}
                    </div>
                  </div>
                `
              : nothing
          }
        </div>
      </ha-card>
    `;
  }

  static styles = css`
    ${scrollFadeStyles}

    ha-card {
      background: none;
      backdrop-filter: none;
      border: none;
      box-shadow: none;
      padding: 0;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      height: 100%;
      min-height: 24px;
    }
    [role="button"] {
      cursor: pointer;
    }
    ha-icon-next {
      display: inline-block;
      transition: transform 180ms ease-in-out;
    }
    .container {
      padding: 0 var(--ha-space-1);
      display: flex;
      flex-direction: row;
      justify-content: space-between;
      flex-wrap: nowrap;
      align-items: center;
      overflow: visible;
      gap: var(--ha-space-2);
    }
    .content:hover ha-icon-next {
      transform: translateX(calc(4px * var(--scale-direction)));
    }
    .container .content {
      flex: 0 1 max-content;
      min-width: 0;
    }
    .container .content:not(:only-child) {
      flex: 1 0 var(--ha-heading-card-title-min-width, 150px);
      max-width: max-content;
      min-width: 0;
    }
    .content {
      display: flex;
      flex-direction: row;
      align-items: center;
      gap: var(--ha-space-2);
      color: var(--ha-heading-card-title-color, var(--primary-text-color));
      font-size: var(--ha-heading-card-title-font-size, var(--ha-font-size-l));
      font-weight: var(
        --ha-heading-card-title-font-weight,
        var(--ha-font-weight-normal)
      );
      line-height: var(
        --ha-heading-card-title-line-height,
        var(--ha-line-height-normal)
      );
      letter-spacing: 0.1px;
      --mdc-icon-size: 18px;
    }
    .content ha-icon,
    .content ha-icon-next {
      display: flex;
      flex: none;
    }
    .content .heading {
      margin: 0;
      font-style: normal;
      font-size: inherit;
      font-weight: inherit;
      line-height: inherit;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      flex-shrink: 1;
      min-width: 0;
    }
    .content.subtitle {
      color: var(--ha-heading-card-subtitle-color, var(--secondary-text-color));
      font-size: var(
        --ha-heading-card-subtitle-font-size,
        var(--ha-font-size-m)
      );
      font-weight: var(
        --ha-heading-card-subtitle-font-weight,
        var(--ha-font-weight-medium)
      );
      line-height: var(
        --ha-heading-card-subtitle-line-height,
        var(--ha-line-height-condensed)
      );
    }
    .badges {
      position: relative;
      display: flex;
      flex: 0 1 auto;
      min-width: 0;
      overflow: auto;
      max-width: 100%;
      scrollbar-color: var(--scrollbar-thumb-color) transparent;
      scrollbar-width: none;
    }
    .badges.draggable:is(.scroll-fade-start, .scroll-fade-end) {
      cursor: grab;
    }
    .badges-row {
      display: flex;
      flex-direction: row;
      align-items: center;
      flex-wrap: nowrap;
      justify-content: flex-start;
      gap: var(--ha-space-2);
      margin: 0;
    }
    .badges-row > * {
      min-width: fit-content;
    }
    .badges.dragging {
      cursor: grabbing;
      pointer-events: none;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-heading-card": HuiHeadingCard;
  }
}
