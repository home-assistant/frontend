import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import type { PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { styleMap } from "lit/directives/style-map";
import { consume } from "../common/decorators/consume";
import { connectionContext, uiContext } from "../data/context";
import { subscribeLabFeature } from "../data/labs";

type SnowflakeShape = "dendrite" | "crystal" | "spark" | "pellet";

const SNOWFLAKE_PATHS: Record<SnowflakeShape, string> = {
  // Original detailed crystal from ha-snowflakes.ts[span_0](start_span)[span_0](end_span)
  dendrite:
    "M7.991 0a.644.644 0 0 1 .283 1.221v2.553l.986-.988a.645.645 0 0 1 .612-.839.644.644 0 1 1-.222 1.247l-1.376 1.38V7.52l1.65-.954.466-1.879a.645.645 0 0 1 .1-1.042.643.643 0 1 1 .445 1.189l-.363 1.356 3.145-1.82a.643.643 0 1 1 .282.49l-2.205 1.277 1.347.361a.643.643 0 1 1-.158.543l-1.88-.505L8.573 8l1.632.945 1.858-.535a.64.64 0 0 1 .95-.434.643.643 0 1 1-.805.98l-1.354.364L14 11.14a.641.641 0 0 1 .914.855.643.643 0 0 1-1.197-.366l-2.205-1.276.36 1.35a.642.642 0 0 1 .419.95.643.643 0 1 1-.967-.816l-.503-1.884L8.273 8.48v1.909l1.39 1.344a.644.644 0 1 1 .208 1.252.644.644 0 0 1-.606-.852l-.991-.994v3.64A.644.644 0 0 1 7.99 16a.644.644 0 0 1-.282-1.221v-2.553l-.986.988a.645.645 0 0 1-.612.839.644.644 0 1 1 .222-1.247l1.376-1.38V8.5l-1.632.945-.467 1.879q.079.068.134.163a.643.643 0 1 1-.68-.31l.364-1.357-3.145 1.82A.643.643 0 1 1 2 11.15l2.205-1.276-1.347-.361a.643.643 0 1 1 .158-.543l1.88.505L7.444 8l-1.65-.954-1.857.534a.64.64 0 0 1-.95.434.643.643 0 1 1 .805-.98l1.354-.364L2 4.85a.641.641 0 0 1-.914-.855.643.643 0 0 1 1.197.366l2.205 1.276-.36-1.35a.642.642 0 0 1-.419-.95.643.643 0 1 1 .967.816l.503 1.884L7.71 7.5V5.611L6.32 4.267a.644.644 0 1 1-.208-1.252.644.644 0 0 1 .607.852l.991.994V1.22A.644.644 0 0 1 7.991 0",
  // Simpler 6-arm asterisk/crystal
  crystal:
    "M8 1.2v13.6M2.1 4.6l11.8 6.8M13.9 4.6L2.1 11.4M6.2 2.5 8 4.3l1.8-1.8M6.2 13.5 8 11.7l1.8 1.8M2.5 6.4l2.2.3-.6 2.1M13.5 9.6l-2.2-.3.6-2.1M11.7 12.6l-.3-2.2 2.1.6M4.3 3.4l.3 2.2-2.1-.6",
  // Soft 4-point sparkle
  spark: "M8 1.5 9.8 6.2 14.5 8 9.8 9.8 8 14.5 6.2 9.8 1.5 8 6.2 6.2Z",
  // Rounded graupel / snow pellet
  pellet: "M8 3.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z",
};

const SNOWFLAKE_SHAPES: SnowflakeShape[] = [
  "dendrite",
  "crystal",
  "spark",
  "pellet",
];

interface Snowflake {
  id: number;
  shape: SnowflakeShape;
  left: number;
  size: number;
  duration: number;
  delay: number;
  rotation: number;
  opacity: number;
}

@customElement("ha-snowflakes")
export class HaSnowflakes extends LitElement {
  @property({ type: Boolean }) public narrow = false;

  @consume({
    context: connectionContext,
    subscribe: true,
    transform: ({ connection }) => connection,
  })
  private _connection?: Connection;

  @state()
  @consume({
    context: uiContext,
    subscribe: true,
    transform: ({ themes }) => themes?.darkMode,
  })
  private _darkMode?: boolean;

  @state() private _enabled = false;

  @state() private _snowflakes: Snowflake[] = [];

  private _maxSnowflakes = 50;

  private _labFeatureConnection?: Connection;

  private _unsubLabFeature?: Promise<UnsubscribeFunc>;

  public connectedCallback() {
    super.connectedCallback();
    this._subscribeLabFeature();
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._unsubscribeLabFeature();
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    if (changedProps.has("_connection")) {
      this._subscribeLabFeature();
    }
  }

  private _subscribeLabFeature() {
    if (this._connection === this._labFeatureConnection) {
      return;
    }
    this._unsubscribeLabFeature();
    if (!this._connection || !this.isConnected) {
      return;
    }
    const connection = this._connection;
    this._labFeatureConnection = connection;
    this._unsubLabFeature = subscribeLabFeature(
      connection,
      "frontend",
      "winter_mode",
      (feature) => {
        if (this._labFeatureConnection === connection) {
          this._enabled = feature.enabled;
        }
      }
    );
  }

  private _unsubscribeLabFeature() {
    this._unsubLabFeature?.then((unsub) => unsub()).catch(() => undefined);
    this._unsubLabFeature = undefined;
    this._labFeatureConnection = undefined;
  }

  private _generateSnowflakes() {
    if (!this._enabled) {
      this._snowflakes = [];
      return;
    }

    const snowflakes: Snowflake[] = [];
    for (let i = 0; i < this._maxSnowflakes; i++) {
      snowflakes.push({
        id: i,
        shape:
          SNOWFLAKE_SHAPES[Math.floor(Math.random() * SNOWFLAKE_SHAPES.length)],
        left: Math.random() * 100, // Random position from 0-100%[span_1](start_span)[span_1](end_span)
        size: Math.random() * 12 + 8, // Random size between 8-20px[span_2](start_span)[span_2](end_span)
        duration: Math.random() * 8 + 8, // Random duration between 8-16s[span_3](start_span)[span_3](end_span)
        delay: Math.random() * 8, // Random delay between 0-8s[span_4](start_span)[span_4](end_span)
        rotation: Math.random() * 720 - 360, // Random starting rotation -360 to 360deg[span_5](start_span)[span_5](end_span)
        opacity: Math.random() * 0.35 + 0.45, // Random opacity between 0.45-0.8
      });
    }
    this._snowflakes = snowflakes;
  }

  protected willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    if (changedProps.has("_enabled")) {
      this._generateSnowflakes();
    }
  }

  protected render() {
    if (!this._enabled) {
      return nothing;
    }

    return html`
      <div
        class="snowflakes ${this._darkMode ? "dark" : "light"}"
        aria-hidden="true"
      >
        ${this._snowflakes.map((flake) => {
          const isCrystal = flake.shape === "crystal";
          return html`
            <svg
              class="snowflake ${
                this.narrow && flake.id >= 30 ? "hide-narrow" : ""
              }"
              style=${styleMap({
                left: `${flake.left}%`,
                width: `${flake.size}px`,
                height: `${flake.size}px`,
                "animation-duration": `${flake.duration}s`,
                "animation-delay": `${flake.delay}s`,
                "--rotation": `${flake.rotation}deg`,
                "--opacity": `${flake.opacity}`,
              })}
              viewBox="0 0 16 16"
              fill=${isCrystal ? "none" : "currentColor"}
              stroke=${isCrystal ? "currentColor" : "none"}
              stroke-width=${isCrystal ? "1.1" : "0"}
              stroke-linecap="round"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path d=${SNOWFLAKE_PATHS[flake.shape]} />
            </svg>
          `;
        })}
      </div>
    `;
  }

  static readonly styles = css`
    :host {
      display: block;
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 9999;
      overflow: hidden;
    }

    .snowflakes {
      position: absolute;
      top: -10%;
      left: 0;
      width: 100%;
      height: 110%;
      pointer-events: none;
    }

    .snowflake {
      position: absolute;
      top: -10%;
      opacity: var(--opacity, 0.7);
      user-select: none;
      pointer-events: none;
      animation: fall linear infinite;
    }

    .light .snowflake {
      color: #00bcd4;
    }

    .dark .snowflake {
      color: #fff;
    }

    .snowflake.hide-narrow {
      display: none;
    }

    @keyframes fall {
      0% {
        transform: translateY(-10vh) translateX(0) rotate(var(--rotation));
      }
      25% {
        transform: translateY(30vh) translateX(10px)
          rotate(calc(var(--rotation) + 25deg));
      }
      50% {
        transform: translateY(60vh) translateX(-10px)
          rotate(calc(var(--rotation) + 50deg));
      }
      75% {
        transform: translateY(85vh) translateX(10px)
          rotate(calc(var(--rotation) + 75deg));
      }
      100% {
        transform: translateY(120vh) translateX(0)
          rotate(calc(var(--rotation) + 100deg));
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .snowflake {
        animation: none;
        display: none;
      }
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-snowflakes": HaSnowflakes;
  }
}
