import type { ContextType } from "@lit/context";
import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property } from "lit/decorators";
import { keyed } from "lit/directives/keyed";
import { styleMap } from "lit/directives/style-map";
import { consume } from "../common/decorators/consume";
import { configContext } from "../data/context";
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
          const description = this.hasSecondary ? page.description : undefined;
          // Android System WebView 83 keeps the accessible name a <button> had
          // when it was created, so recreate the button row when its text
          // changes. Link rows are not affected, and recreating a focused row
          // loses keyboard focus.
          const key = externalApp
            ? `${page.path}|${page.name}|${description}`
            : page.path;
          return keyed(
            key,
            html`
              <ha-list-item-button
                .href=${externalApp ? undefined : page.path}
                .headline=${page.name}
                .supportingText=${description}
                @click=${externalApp ? this._handleExternalApp : undefined}
              >
                <ha-svg-icon
                  slot="start"
                  class=${page.iconColor ? "icon-background" : ""}
                  style=${styleMap({ backgroundColor: page.iconColor })}
                  .path=${page.iconPath}
                  .secondaryPath=${page.iconSecondaryPath}
                  .viewBox=${page.iconViewBox}
                ></ha-svg-icon>
                ${
                  !this.narrow
                    ? html`<ha-icon-next slot="end"></ha-icon-next>`
                    : ""
                }
              </ha-list-item-button>
            `
          );
        })}
      </ha-list-nav>
    `;
  }

  private _handleExternalApp() {
    this._config.auth.external!.fireMessage({ type: "config_screen/show" });
  }

  static styles: CSSResultGroup = css`
    ha-svg-icon,
    ha-icon-next {
      color: var(--secondary-text-color);
      height: 24px;
      width: 24px;
      display: block;
    }
    ha-svg-icon {
      padding: 8px;
    }
    .icon-background {
      border-radius: var(--ha-border-radius-circle);
      color: #fff;
    }
    ha-list-item-button::part(supporting-text) {
      white-space: normal;
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      overflow: hidden;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-navigation-list": HaConfigNavigationList;
  }
}
