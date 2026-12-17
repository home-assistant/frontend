import type { ContextType } from "@lit/context";
import { mdiOpenInNew, mdiPuzzle, mdiStorePlus } from "@mdi/js";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { styleMap } from "lit/directives/style-map";
import { consume } from "../../../../common/decorators/consume";
import { loadImage } from "../../../../common/dom/load-image";
import { isExternalHassUrl } from "../../../../common/url/hass-url";
import { waitForMs } from "../../../../common/util/wait";
import "../../../../components/ha-app-icon";
import "../../../../components/ha-button";
import "../../../../components/ha-svg-icon";
import {
  apiContext,
  configContext,
  internationalizationContext,
} from "../../../../data/context";
import { supervisorUrl } from "../../../../data/hassio/common";
import type { StoreAddon } from "../../../../data/supervisor/store";
import { fetchSupervisorStore } from "../../../../data/supervisor/store";
import { documentationUrl } from "../../../../util/documentation-url";
import type { FeaturedApp } from "../common/empty-state";
import {
  FEATURED_APPS,
  SCATTER_INSTANT_COUNT,
  SCATTER_NARROW_QUERY,
  SCATTER_REVEAL_INTERVAL,
} from "../common/empty-state";

/**
 * @element supervisor-apps-empty-state
 *
 * @summary Empty state of the installed apps page, with popular apps from the
 * store fading in one after another around it.
 */
@customElement("supervisor-apps-empty-state")
export class SupervisorAppsEmptyState extends LitElement {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state()
  @consume({ context: configContext, subscribe: true })
  private _config!: ContextType<typeof configContext>;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @state() private _loadedIcons: ReadonlySet<string> = new Set();

  private _storeAppsLoad?: Promise<StoreAddon[]>;

  private _revealingIcons = false;

  public connectedCallback(): void {
    super.connectedCallback();
    // Continue with the icons that didn't show before the page was left
    if (this.hasUpdated) {
      this._loadStoreApps();
    }
  }

  protected firstUpdated(): void {
    this._loadStoreApps();
  }

  protected render() {
    return html`
      <div class="scatter" aria-hidden="true">
        ${FEATURED_APPS.map((app, index) => {
          if (!this._loadedIcons.has(app.slug)) {
            return nothing;
          }
          return html`
            <div
              class=${classMap({ bubble: true, side: Boolean(app.side) })}
              style=${styleMap({
                "--x": `${app.x}%`,
                "--y": `${app.y}%`,
                "--size": `${app.size}px`,
                "--tilt": `${app.tilt}deg`,
                "--index": String(index),
                "--dx": `${app.dx}px`,
                "--dy": `${app.dy}px`,
              })}
            >
              <ha-app-icon .slug=${app.slug} has-icon></ha-app-icon>
            </div>
          `;
        })}
      </div>
      <div class="content">
        <ha-svg-icon class="icon" .path=${mdiPuzzle}></ha-svg-icon>
        <h2>
          ${this._i18n.localize("ui.panel.config.apps.installed.empty_header")}
        </h2>
        <p>
          ${this._i18n.localize("ui.panel.config.apps.installed.empty_text")}
        </p>
        <ha-button size="l" href="/config/apps/available">
          <ha-svg-icon slot="start" .path=${mdiStorePlus}></ha-svg-icon>
          ${this._i18n.localize("ui.panel.config.apps.installed.add_app")}
        </ha-button>
        <ha-button
          class="learn-more"
          appearance="plain"
          href=${documentationUrl(this._config, "/apps/")}
          target="_blank"
          rel="noreferrer"
          size="s"
        >
          ${this._i18n.localize("ui.panel.config.common.learn_more")}
          <ha-svg-icon slot="end" .path=${mdiOpenInNew}></ha-svg-icon>
        </ha-button>
      </div>
    `;
  }

  private async _loadStoreApps(): Promise<void> {
    // Reconnects while the store loads share its request
    this._storeAppsLoad ??= this._fetchStoreApps();
    this._revealIcons(await this._storeAppsLoad);
  }

  private async _fetchStoreApps(): Promise<StoreAddon[]> {
    try {
      return (await fetchSupervisorStore(this._api.callWS)).addons;
    } catch (_err: unknown) {
      // The apps are decoration only
      return [];
    }
  }

  private async _revealIcons(storeApps: StoreAddon[]): Promise<void> {
    // The store can answer after the page was left
    if (this._revealingIcons || !this.isConnected) {
      return;
    }
    this._revealingIcons = true;
    try {
      // Same CORS mode as ha-app-icon, so its image comes from the cache
      const crossOrigin = isExternalHassUrl() ? undefined : "anonymous";
      const load = (app: FeaturedApp) =>
        loadImage(supervisorUrl(`addons/${app.slug}/icon`), crossOrigin);
      const reveal = (app: FeaturedApp) => {
        this._loadedIcons = new Set([...this._loadedIcons, app.slug]);
      };
      const available = new Set(
        storeApps
          .filter((app) => app.available && app.icon)
          .map((app) => app.slug)
      );
      const featured = FEATURED_APPS.filter((app) => available.has(app.slug));
      const pending = featured.filter(
        (app) => !this._loadedIcons.has(app.slug)
      );
      // The first apps show right away, so the page doesn't look empty
      const instant = pending.filter(
        (app) => featured.indexOf(app) < SCATTER_INSTANT_COUNT
      );

      await Promise.all(
        instant.map(async (app) => {
          if ((await load(app)) && this.isConnected) {
            reveal(app);
          }
        })
      );

      // The rest one after another, with a pause between two that show
      let lastReveal = performance.now();
      for (const app of pending) {
        if (instant.includes(app)) {
          continue;
        }
        if (!this.isConnected) {
          return;
        }
        // eslint-disable-next-line no-await-in-loop
        if (!(await load(app))) {
          continue;
        }
        if (!app.side || !matchMedia(SCATTER_NARROW_QUERY).matches) {
          // eslint-disable-next-line no-await-in-loop
          await waitForMs(
            Math.max(
              0,
              lastReveal + SCATTER_REVEAL_INTERVAL - performance.now()
            )
          );
          if (!this.isConnected) {
            return;
          }
          lastReveal = performance.now();
        }
        reveal(app);
      }
    } finally {
      this._revealingIcons = false;
    }
  }

  static styles = css`
    :host {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      min-height: 100%;
      padding: var(--ha-space-4);
      overflow: hidden;
    }

    .scatter {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      direction: ltr;
      pointer-events: none;
    }

    .bubble {
      position: absolute;
      left: var(--x);
      top: var(--y);
      display: flex;
      box-sizing: border-box;
      width: var(--size);
      height: var(--size);
      margin: calc(var(--size) / -2);
      padding: calc(var(--size) / 6);
      border-radius: var(--ha-border-radius-xl);
      background-color: var(--card-background-color);
      box-shadow: var(--ha-box-shadow-s);
      opacity: 0.7;
      transform: rotate(var(--tilt));
      animation:
        appear calc(3 * var(--ha-animation-duration-slow)) ease-out backwards,
        drift calc(16s + var(--index) * 0.9s) ease-in-out
          calc(var(--index) * -2.3s) infinite;
    }

    ha-app-icon {
      --ha-app-icon-size: 100%;
    }

    .content {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      max-width: 500px;
      text-align: center;
    }

    .icon {
      --mdc-icon-size: 80px;
    }

    h2 {
      margin-block: var(--ha-space-5);
      font-family: var(--ha-font-family-heading);
      font-size: var(--ha-font-size-3xl);
      font-weight: var(--ha-font-weight-normal);
      line-height: var(--ha-line-height-condensed);
    }

    p {
      margin: 0 0 var(--ha-space-6);
    }

    .learn-more {
      margin-top: var(--ha-space-3);
    }

    @keyframes appear {
      from {
        opacity: 0;
        scale: 0.6;
      }
    }

    @keyframes drift {
      0%,
      100% {
        transform: translate(0, 0) rotate(var(--tilt));
      }
      25% {
        transform: translate(var(--dx), calc(-1 * var(--dy)))
          rotate(calc(var(--tilt) + 4deg));
      }
      50% {
        transform: translate(calc(-0.4 * var(--dx)), var(--dy))
          rotate(calc(var(--tilt) - 3deg));
      }
      75% {
        transform: translate(calc(-1 * var(--dx)), calc(-0.3 * var(--dy)))
          rotate(var(--tilt));
      }
    }

    /* Same width as SCATTER_NARROW_QUERY */
    @media (max-width: 600px) {
      .bubble {
        scale: 0.8;
      }
      .bubble.side {
        display: none;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .bubble {
        animation: appear var(--ha-animation-duration-slow) backwards;
      }
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "supervisor-apps-empty-state": SupervisorAppsEmptyState;
  }
}
