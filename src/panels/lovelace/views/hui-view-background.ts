import type { ContextType } from "@lit/context";
import type { HassEntityState } from "home-assistant-js-websocket";
import { css, LitElement, nothing } from "lit";
import type { PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { consumeEntityState } from "../../../common/decorators/consume-context-entry";
import { transform } from "../../../common/decorators/transform";
import {
  apiContext,
  connectionContext,
  uiContext,
} from "../../../data/context";
import type { LovelaceViewBackgroundConfig } from "../../../data/lovelace/config/view";
import type { Themes } from "../../../data/ws-themes";
import type { HomeAssistantConnection, HomeAssistantUI } from "../../../types";
import {
  getImageEntityIdFromMediaSourceContentId,
  isMediaSourceContentId,
  resolveMediaSourceWithCache,
} from "../../../data/media_source";
import { computeImageUrl } from "../../../data/image";

@customElement("hui-view-background")
export class HUIViewBackground extends LitElement {
  @property({ attribute: false }) background?:
    string | LovelaceViewBackgroundConfig | undefined;

  @state({ attribute: false }) resolvedImage?: string;

  @state() private _entityId?: string;

  @state()
  @consumeEntityState({ entityIdPath: ["_entityId"] })
  private _stateObj?: HassEntityState;

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, Themes>({
    transformer: ({ themes }) => themes,
  })
  // @ts-ignore re-applies the theme background only, its value is never read
  private _themes?: Themes;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, HomeAssistantConnection["hassUrl"]>({
    transformer: ({ hassUrl }) => hassUrl,
  })
  private _hassUrl!: HomeAssistantConnection["hassUrl"];

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  protected render() {
    return nothing;
  }

  private _getBackgroundImage(
    background?: string | LovelaceViewBackgroundConfig
  ): string | undefined {
    if (typeof background === "string") {
      return background;
    }
    if (typeof background?.image === "object") {
      return background.image.media_content_id;
    }
    return background?.image;
  }

  private async _fetchMedia() {
    const backgroundImage = this._getBackgroundImage(this.background);

    if (!backgroundImage || !isMediaSourceContentId(backgroundImage)) {
      this.resolvedImage = undefined;
      return;
    }

    let resolvedUrl: string | undefined;
    if (this._entityId) {
      const stateObj = this._stateObj;
      if (stateObj) {
        const url = computeImageUrl(stateObj);
        if (url) {
          const image = new Image();
          image.src = this._hassUrl(url);
          try {
            await image.decode();
            const newStateObj = this._stateObj;
            // Discard if stale
            if (!newStateObj || url !== computeImageUrl(newStateObj)) {
              return;
            }
            resolvedUrl = url;
          } catch {
            resolvedUrl = undefined;
          }
        }
      }
    } else {
      try {
        resolvedUrl = (
          await resolveMediaSourceWithCache(this._api.callWS, backgroundImage)
        ).url;
      } catch {
        resolvedUrl = undefined;
      }
    }
    // Discard if the background changed while resolving
    if (this._getBackgroundImage(this.background) === backgroundImage) {
      this.resolvedImage = resolvedUrl;
    }
  }

  private _applyTheme() {
    const computedStyles = getComputedStyle(this);
    const themeBackground =
      computedStyles.getPropertyValue("--lovelace-background") ||
      computedStyles.getPropertyValue("--ha-panel-background");
    const fixedBackground = this._isFixedBackground(
      this.background || themeBackground
    );
    const viewBackground = this._computeBackgroundProperty(this.background);
    this.toggleAttribute("fixed-background", fixedBackground);
    this.style.setProperty("--view-background", viewBackground);

    const viewBackgroundOpacity = this._computeBackgroundOpacityProperty(
      this.background
    );
    this.style.setProperty("--view-background-opacity", viewBackgroundOpacity);
  }

  private _isFixedBackground(
    background?: string | LovelaceViewBackgroundConfig
  ) {
    if (typeof background === "string") {
      return background.split(" ").includes("fixed");
    }
    if (typeof background === "object" && background.attachment === "fixed") {
      return true;
    }
    return false;
  }

  private _computeBackgroundProperty(
    background?: string | LovelaceViewBackgroundConfig
  ) {
    if (typeof background === "object" && background.image) {
      const image = this._getBackgroundImage(background) || "";
      if (isMediaSourceContentId(image) && !this.resolvedImage) {
        return null;
      }
      const alignment = background.alignment ?? "center";
      const size = background.size ?? "cover";
      const repeat = background.repeat ?? "no-repeat";
      return `${alignment} / ${size} ${repeat} url('${this._hassUrl(this.resolvedImage || image)}')`;
    }
    if (typeof background === "string") {
      if (isMediaSourceContentId(background) && !this.resolvedImage) {
        return null;
      }
      return this.resolvedImage || background;
    }
    return null;
  }

  private _computeBackgroundOpacityProperty(
    background?: string | LovelaceViewBackgroundConfig
  ) {
    if (typeof background === "object" && background.image) {
      if (background.opacity) {
        return `${background.opacity}%`;
      }
    }
    return null;
  }

  protected willUpdate(changedProperties: PropertyValues) {
    super.willUpdate(changedProperties);
    if (changedProperties.has("background")) {
      const backgroundImage = this._getBackgroundImage(this.background);
      this._entityId =
        backgroundImage && isMediaSourceContentId(backgroundImage)
          ? getImageEntityIdFromMediaSourceContentId(backgroundImage)
          : undefined;
    }
    if (
      changedProperties.has("background") ||
      changedProperties.has("resolvedImage") ||
      changedProperties.has("_themes")
    ) {
      this._applyTheme();
    }
  }

  protected updated(changedProperties: PropertyValues) {
    super.updated(changedProperties);
    if (
      changedProperties.has("background") ||
      (this._entityId && changedProperties.has("_stateObj"))
    ) {
      this._fetchMedia();
    }
  }

  static styles = css`
    /* Fixed background hack for Safari iOS */
    :host([fixed-background]) {
      display: block;
      z-index: -1;
      position: fixed;
      background-attachment: scroll !important;
    }
    :host(:not([fixed-background])) {
      z-index: -1;
      position: absolute;
    }
    :host {
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      height: 100%;
      width: 100%;
      background: var(
        --view-background,
        var(
          --lovelace-background,
          var(--ha-panel-background, var(--primary-background-color))
        )
      );
      opacity: var(--view-background-opacity);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-view-background": HUIViewBackground;
  }
}
