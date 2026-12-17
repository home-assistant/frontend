import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-top-app-bar-fixed";
import "../../../components/skeleton/ha-skeleton";
import "../../../layouts/hass-loading-screen";
import type { ViewSkeletonLayout } from "../common/view-skeleton-layout";
import { rememberedViewLayout } from "../common/view-skeleton-layout";

/* As long as a card's skeleton waits before it shows */
const SKELETON_DELAY = 500;

/**
 * Shown while a dashboard's config loads. Where the view was shown before at
 * this width, it draws where its cards and badges were as skeletons, so they
 * carry on into the cards' own skeletons. Otherwise, as on a dashboard's
 * first visit, it's the loading screen with its spinner.
 */
@customElement("hui-dashboard-loading")
export class HuiDashboardLoading extends LitElement {
  @property({ type: Boolean }) public narrow = false;

  /** The view to draw, as `<dashboard url path>/<view path>` */
  @property({ attribute: false }) public layoutKey?: string;

  @state() @consumeLocalize() private _localize?: LocalizeFunc;

  @state() private _width?: number;

  /* When the layout was first drawn */
  private _drawnAt?: number;

  private _resizeObserver = new ResizeObserver(() => {
    this._width = this.getBoundingClientRect().width;
  });

  /** Whether the skeleton has been showing, past its wait */
  public get skeletonShowing(): boolean {
    return (
      this._drawnAt !== undefined &&
      performance.now() - this._drawnAt >= SKELETON_DELAY
    );
  }

  public connectedCallback() {
    super.connectedCallback();
    this._resizeObserver.observe(this);
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._resizeObserver.disconnect();
  }

  private get _layout(): ViewSkeletonLayout | undefined {
    return this._width && this.layoutKey
      ? rememberedViewLayout(this.layoutKey, this._width)
      : undefined;
  }

  protected render() {
    const layout = this._layout;

    if (!layout) {
      return html`
        <hass-loading-screen
          rootnav
          .narrow=${this.narrow}
        ></hass-loading-screen>
      `;
    }

    return html`
      <ha-top-app-bar-fixed .narrow=${this.narrow}>
        <div
          class="layout"
          role="progressbar"
          aria-label=${this._localize?.("ui.common.loading") || "Loading"}
          style=${styleMap({ height: `${layout.height}px` })}
        >
          ${layout.blocks.map(
            (block) => html`
              <div
                class="block ${block.kind}"
                style=${styleMap({
                  left: `${block.x}px`,
                  top: `${block.y}px`,
                  width: `${block.width}px`,
                  height: `${block.height}px`,
                })}
              >
                <ha-skeleton></ha-skeleton>
              </div>
            `
          )}
        </div>
      </ha-top-app-bar-fixed>
    `;
  }

  protected updated(changedProperties: PropertyValues<this>) {
    super.updated(changedProperties);

    // The spinner in its place, as at a width with no layout, starts the wait
    // again for the next layout drawn
    if (!this._layout) {
      this._drawnAt = undefined;
    } else if (this._drawnAt === undefined) {
      this._drawnAt = performance.now();
    }
  }

  static readonly styles: CSSResultGroup = css`
    :host {
      display: block;
      height: 100%;
      background-color: var(--primary-background-color);
    }
    /* Waits before it shows, as a card's skeleton does */
    .layout {
      position: relative;
      animation: appear var(--ha-animation-duration-normal, 250ms) ease-in
        ${SKELETON_DELAY}ms both;
    }
    @keyframes appear {
      from {
        opacity: 0;
      }
      to {
        opacity: 1;
      }
    }
    .block {
      position: absolute;
      display: flex;
      align-items: center;
    }
    ha-skeleton {
      width: 100%;
      height: 100%;
    }
    .card ha-skeleton {
      --ha-skeleton-border-radius: var(
        --ha-card-border-radius,
        var(--ha-border-radius-lg)
      );
    }
    .badge ha-skeleton {
      --ha-skeleton-border-radius: var(
        --ha-badge-border-radius,
        var(--ha-border-radius-pill)
      );
    }
    /* A heading is a line of text at the start of its row */
    .heading ha-skeleton {
      width: min(40%, 200px);
      height: var(--ha-font-size-l, 1rem);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-dashboard-loading": HuiDashboardLoading;
  }
}
