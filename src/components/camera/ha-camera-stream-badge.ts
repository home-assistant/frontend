import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import type { LocalizeFunc } from "../../common/translations/localize";
import type {
  CameraStreamStatus,
  CameraStreamType,
} from "../../data/camera-streams";

/** Names of the protocols, the same in every language. */
export const CAMERA_STREAM_TYPE_NAMES: Record<CameraStreamType, string> = {
  web_rtc: "WebRTC",
  hls: "HLS",
  mjpeg: "MJPEG",
};

/**
 * @element ha-camera-stream-badge
 *
 * @summary Shows over a camera stream whether it is live. The badge has no
 * click handling of its own: `ha-camera-player` opens the stream info dialog
 * when it is selected.
 */
@customElement("ha-camera-stream-badge")
export class HaCameraStreamBadge extends LitElement {
  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @property({ attribute: false }) public status?: CameraStreamStatus;

  protected render() {
    const status = this.status;
    if (!status) {
      return nothing;
    }
    const connection = status.disconnected
      ? "disconnected"
      : status.unavailable
        ? "unavailable"
        : status.connecting || !status.type
          ? "connecting"
          : "live";

    return html`
      <button type="button" class=${connection} aria-describedby="details">
        <span class="dot"></span>
        <span class="label"
          >${this._localize(`ui.components.camera-player.${connection}`)}</span
        >
      </button>
      <span id="details" hidden
        >${this._localize("ui.components.camera-player.show_details")}</span
      >
    `;
  }

  static styles = css`
    :host {
      display: inline-flex;
    }

    /* Readable on a dark and on a bright picture */
    button {
      display: inline-flex;
      align-items: center;
      gap: var(--ha-space-1);
      height: 28px;
      padding-inline: var(--ha-space-2);
      border: 1px solid rgba(255, 255, 255, 0.15);
      border-radius: var(--ha-border-radius-pill);
      background-color: rgba(0, 0, 0, 0.45);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      color: var(--ha-color-white);
      font-family: inherit;
      font-size: var(--ha-font-size-s);
      font-weight: var(--ha-font-weight-medium);
      line-height: 1;
      cursor: pointer;
    }

    button:focus-visible {
      outline: var(--wa-focus-ring-style) var(--wa-focus-ring-width)
        var(--ha-color-white);
      outline-offset: var(--wa-focus-ring-offset);
    }

    .dot {
      width: 8px;
      height: 8px;
      border-radius: var(--ha-border-radius-circle);
      background-color: var(--ha-color-green-60);
    }

    .connecting .dot {
      background-color: rgba(255, 255, 255, 0.8);
      animation: pulse 1.2s ease-in-out infinite;
    }

    .unavailable .dot {
      background-color: rgba(255, 255, 255, 0.5);
    }

    .disconnected .dot {
      background-color: var(--ha-color-red-60);
    }

    @keyframes pulse {
      50% {
        opacity: 0.3;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .connecting .dot {
        animation: none;
      }
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-camera-stream-badge": HaCameraStreamBadge;
  }
}
