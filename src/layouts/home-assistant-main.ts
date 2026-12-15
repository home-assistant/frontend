import { ContextProvider } from "@lit/context";
import type { PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import type { HASSDomEvent } from "../common/dom/fire_event";
import { listenMediaQuery } from "../common/dom/media_query";
import { storage } from "../common/decorators/storage";
import { DEBUG_SAFE_AREA_TOOL_STORAGE_KEY } from "../common/util/debug-safe-area";
import { narrowViewportContext } from "../data/context";
import { showNotificationDrawer } from "../dialogs/notifications/show-notification-drawer";
import type { HomeAssistant, Route } from "../types";
import "./partial-panel-resolver";

declare global {
  // for fire event
  interface HASSDomEvents {
    "hass-toggle-menu": undefined | { open?: boolean };
    "hass-show-notifications": undefined;
  }
  interface HTMLElementEventMap {
    "hass-toggle-menu": HASSDomEvent<HASSDomEvents["hass-toggle-menu"]>;
  }
}

@customElement("home-assistant-main")
export class HomeAssistantMain extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ attribute: false }) public route?: Route;

  @property({ type: Boolean }) public narrow = false;

  @state() private _externalSidebar = false;

  @storage({
    key: DEBUG_SAFE_AREA_TOOL_STORAGE_KEY,
    state: true,
    subscribe: true,
  })
  private _debugSafeAreaTool = false;

  private _narrowViewportProvider = new ContextProvider(this, {
    context: narrowViewportContext,
    initialValue: this.narrow,
  });

  constructor() {
    super();
    listenMediaQuery("(max-width: 870px)", (matches) => {
      this.narrow = matches;
    });
  }

  protected render(): TemplateResult {
    const isPanelReady =
      this.hass.panels && this.hass.userData && this.hass.systemData;
    const navigation = this._navigation;

    return html`
      <ha-snowflakes .narrow=${this.narrow}></ha-snowflakes>
      ${
        navigation
          ? html`<ha-navigation
              .narrow=${navigation === "bar"}
              .route=${this.route}
            ></ha-navigation>`
          : nothing
      }
      <div class="content">
        ${
          isPanelReady
            ? html`<partial-panel-resolver
                .hass=${this.hass}
                .route=${this.route}
              ></partial-panel-resolver>`
            : nothing
        }
      </div>
      ${
        this._debugSafeAreaTool
          ? html`<ha-debug-safe-area-tool></ha-debug-safe-area-tool>`
          : nothing
      }
    `;
  }

  /** Which navigation to show: a rail on wide screens, a bottom bar on narrow
   * screens, or none in kiosk mode and in an app that brings its own. */
  private get _navigation(): "rail" | "bar" | undefined {
    if (this.hass.kioskMode || this._externalSidebar) {
      return undefined;
    }
    return this.narrow ? "bar" : "rail";
  }

  protected firstUpdated() {
    import(/* webpackPreload: true */ "../components/navigation/ha-navigation");
    import("../components/ha-snowflakes");

    if (this.hass.auth.external) {
      this._externalSidebar =
        this.hass.auth.external.config.hasSidebar === true;
      import("../external_app/external_app_entrypoint").then((mod) =>
        mod.attachExternalToApp(this)
      );
    }

    // Only an app that brings its own navigation still opens it on request.
    this.addEventListener("hass-toggle-menu", () => {
      if (this._externalSidebar) {
        this.hass.auth.external!.fireMessage({
          type: "sidebar/show",
        });
      }
    });

    this.addEventListener("hass-show-notifications", () => {
      showNotificationDrawer(this, {
        narrow: this.narrow,
      });
    });
  }

  public willUpdate(changedProps: PropertyValues<this>) {
    if (changedProps.has("narrow")) {
      this._narrowViewportProvider.setValue(this.narrow);
    }

    if (this._debugSafeAreaTool) {
      import("../components/ha-debug-safe-area-tool");
    }
  }

  protected updated(changedProps: PropertyValues<this>) {
    super.updated(changedProps);
    const navigation = this._navigation ?? "none";
    if (this.getAttribute("navigation") !== navigation) {
      this.setAttribute("navigation", navigation);
      // Toasts render outside this element, so the document carries the
      // height of the bottom bar.
      document.documentElement.toggleAttribute(
        "ha-bottom-bar",
        navigation === "bar"
      );
    }
  }

  static styles = css`
    :host {
      display: block;
      height: 100%;
      color: var(--primary-text-color);
      /* remove the grey tap highlights in iOS on the fullscreen touch targets */
      -webkit-tap-highlight-color: rgba(0, 0, 0, 0);
      /* Keep the negative z-index panel backgrounds (the resolver's ::before
         and the Lovelace view background) in this host's stacking context.
         Isolating the conditionally rendered partial-panel-resolver instead
         can intermittently leave the Android WebView (Chromium 109-124)
         accessibility tree with an empty panel subtree while the page paints
         normally, which breaks UI automation such as the companion app E2E. */
      isolation: isolate;
      --ha-sidebar-width: 0px;
      --ha-top-app-bar-width: 100%;
      --safe-area-content-inset-left: var(--safe-area-inset-left);
      --safe-area-content-inset-right: var(--safe-area-inset-right);
    }
    :host([navigation="rail"]) {
      --ha-sidebar-width: calc(
        var(--ha-navigation-rail-width) + var(--safe-area-inset-left, 0px)
      );
      --ha-top-app-bar-width: calc(100% - var(--ha-sidebar-width));
      --safe-area-content-inset-left: 0px;
    }
    ha-navigation {
      position: fixed;
      z-index: 5;
    }
    :host([navigation="rail"]) ha-navigation {
      inset-block: 0;
      inset-inline-start: 0;
      width: var(--ha-sidebar-width);
    }
    :host([navigation="bar"]) ha-navigation {
      inset-inline: 0;
      bottom: 0;
      height: var(--ha-bottom-bar-height);
    }
    .content {
      height: 100%;
      box-sizing: border-box;
      padding-inline-start: var(--ha-sidebar-width);
    }
    /* Pages keep their fixed and scrolling content clear of the bottom safe
       area. The bottom bar covers that area and more, so pages treat the whole
       bar as unsafe. */
    :host([navigation="bar"]) .content {
      --safe-area-inset-bottom: var(--ha-bottom-bar-height);
    }
    partial-panel-resolver,
    ha-navigation {
      /* allow a light tap highlight on the actual interface elements  */
      -webkit-tap-highlight-color: rgba(0, 0, 0, 0.1);
    }
    partial-panel-resolver {
      display: block;
      height: 100%;
    }
    partial-panel-resolver::before {
      content: "";
      position: fixed;
      inset: 0;
      z-index: -1;
      pointer-events: none;
      background: var(--ha-panel-background, var(--primary-background-color));
      background-attachment: scroll !important;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "home-assistant-main": HomeAssistantMain;
  }
}
