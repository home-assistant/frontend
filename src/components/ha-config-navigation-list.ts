import type { ContextType } from "@lit/context";
import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property } from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import { consume } from "../common/decorators/consume";
import { configContext } from "../data/context";
import "./ha-icon";
import "./ha-icon-next";
import "./ha-svg-icon";
import "./item/ha-list-item-button";
import "./list/ha-list-nav";
import type { PageNavigation } from "../layouts/hass-tabs-subpage";

@customElement("ha-config-navigation-list")
class HaConfigNavigationList extends LitElement {
  @consume({ context: configContext, subscribe: true })
  private _config!: ContextType<typeof configContext>;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public pages!: PageNavigation[];

  @property({ attribute: "has-secondary", type: Boolean })
  public hasSecondary = false;

  @property() public label?: string;

  public render(): TemplateResult {
    return html`
      <ha-list-nav .ariaLabel=${this.label}>
        ${this.pages.map((page) => {
          const externalApp = page.path.endsWith("#external-app-configuration");
          return html`
            <ha-list-item-button
              .href=${externalApp ? undefined : page.path}
              .headline=${page.name}
              .supportingText=${this.hasSecondary ? page.description : undefined}
              @click=${externalApp ? this._handleExternalApp : undefined}
            >
              ${
                page.iconPath
                  ? html`<ha-svg-icon
                      slot="start"
                      class=${page.iconColor ? "icon-background" : ""}
                      style=${styleMap({ backgroundColor: page.iconColor })}
                      .path=${page.iconPath}
                      .secondaryPath=${page.iconSecondaryPath}
                      .viewBox=${page.iconViewBox}
                    ></ha-svg-icon>`
                  : html`<ha-icon slot="start" .icon=${page.icon}></ha-icon>`
              }
              ${
                page.badge
                  ? html`<span slot="end" class="badge">${page.badge}</span>`
                  : ""
              }
              ${
                !this.narrow
                  ? html`<ha-icon-next slot="end"></ha-icon-next>`
                  : ""
              }
            </ha-list-item-button>
          `;
        })}
      </ha-list-nav>
    `;
  }

  private _handleExternalApp() {
    this._config.auth.external!.fireMessage({ type: "config_screen/show" });
  }

  static styles: CSSResultGroup = css`
    ha-svg-icon,
    ha-icon,
    ha-icon-next {
      color: var(--secondary-text-color);
      height: 24px;
      width: 24px;
      display: block;
    }
    ha-svg-icon,
    ha-icon {
      padding: 8px;
    }
    .badge {
      align-self: center;
      font-size: var(--ha-font-size-s);
      color: var(--secondary-text-color);
      white-space: nowrap;
    }
    .icon-background {
      border-radius: var(--ha-border-radius-circle);
      color: #fff;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-navigation-list": HaConfigNavigationList;
  }
}
