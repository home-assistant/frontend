import { css, LitElement, nothing, unsafeCSS } from "lit";
import type { PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators";
import { computeCssColor } from "../../../common/color/compute-color";
import { consume } from "../../../common/decorators/consume";
import { transform } from "../../../common/decorators/transform";
import { applyThemesOnElement } from "../../../common/dom/apply_themes_on_element";
import { uiContext } from "../../../data/context";
import {
  DEFAULT_SECTION_BACKGROUND_OPACITY,
  resolveSectionBackground,
  type LovelaceSectionBackgroundConfig,
} from "../../../data/lovelace/config/section";
import type { Themes } from "../../../data/ws-themes";
import type { HomeAssistantUI } from "../../../types";

@customElement("hui-section-background")
export class HuiSectionBackground extends LitElement {
  @property({ attribute: false })
  public background?: boolean | LovelaceSectionBackgroundConfig;

  @property({ attribute: false })
  public theme?: string;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, Themes>({
    transformer: ({ themes }) => themes,
  })
  private _themes?: Themes;

  protected render() {
    return nothing;
  }

  protected willUpdate(changedProperties: PropertyValues) {
    super.willUpdate(changedProperties);
    if (changedProperties.has("background")) {
      const resolved = resolveSectionBackground(this.background);
      if (resolved) {
        const color = resolved.color ? computeCssColor(resolved.color) : null;
        this.style.setProperty("--section-background-color", color);
        const opacity =
          resolved.opacity !== undefined ? `${resolved.opacity}%` : null;
        this.style.setProperty("--section-background-opacity", opacity);
      }
    }
    if (
      this._themes &&
      (changedProperties.has("theme") || changedProperties.has("_themes"))
    ) {
      applyThemesOnElement(this, this._themes, this.theme);
    }
  }

  static styles = css`
    :host {
      position: absolute;
      inset: 0;
      border-radius: inherit;
      background-color: var(
        --section-background-color,
        var(--ha-section-background-color, var(--secondary-background-color))
      );
      opacity: var(
        --section-background-opacity,
        ${unsafeCSS(DEFAULT_SECTION_BACKGROUND_OPACITY)}%
      );
      z-index: 0;
      pointer-events: none;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-section-background": HuiSectionBackground;
  }
}
