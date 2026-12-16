import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { ifDefined } from "lit/directives/if-defined";
import { consume } from "../../../common/decorators/consume";
import { transform } from "../../../common/decorators/transform";
import { fireEvent } from "../../../common/dom/fire_event";
import "../../../components/ha-card";
import { connectionContext } from "../../../data/context";
import type { ActionHandlerEvent } from "../../../data/lovelace/action_handler";
import type { HomeAssistantConnection } from "../../../types";
import { actionHandler } from "../common/directives/action-handler-directive";
import { hasAction, hasAnyAction } from "../common/has-action";
import type { LovelaceHeaderFooter } from "../types";
import type { PictureHeaderFooterConfig } from "./types";

@customElement("hui-picture-header-footer")
export class HuiPictureHeaderFooter
  extends LitElement
  implements LovelaceHeaderFooter
{
  public static getStubConfig(): Record<string, unknown> {
    return {
      image:
        "https://www.home-assistant.io/images/lovelace/header-footer/balloons-header.png",
      tap_action: { action: "none" },
      hold_action: { action: "none" },
    };
  }

  @property() public type!: "header" | "footer";

  @state() protected _config?: PictureHeaderFooterConfig;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, HomeAssistantConnection["hassUrl"]>({
    transformer: ({ hassUrl }) => hassUrl,
  })
  private _hassUrl!: HomeAssistantConnection["hassUrl"];

  public getCardSize(): number {
    return 3;
  }

  public setConfig(config: PictureHeaderFooterConfig): void {
    if (!config || !config.image) {
      throw new Error("Image required");
    }

    this._config = config;
  }

  protected render() {
    if (!this._config) {
      return nothing;
    }

    const clickable = hasAnyAction(this._config);

    return html`
      <img
        alt=${ifDefined(this._config?.alt_text)}
        @action=${this._handleAction}
        .actionHandler=${actionHandler({
          hasHold: hasAction(this._config!.hold_action),
          hasDoubleClick: hasAction(this._config!.double_tap_action),
        })}
        tabindex=${ifDefined(clickable ? 0 : undefined)}
        class=${classMap({
          clickable,
        })}
        src=${this._hassUrl(this._config.image)}
      />
    `;
  }

  static styles = css`
    img.clickable {
      cursor: pointer;
    }

    img {
      display: block;
      width: 100%;
      -webkit-touch-callout: none;
    }
  `;

  private _handleAction(ev: ActionHandlerEvent) {
    fireEvent(this, "hass-action", {
      config: this._config!,
      action: ev.detail.action,
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-picture-header-footer": HuiPictureHeaderFooter;
  }
}
