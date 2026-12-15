import { html, nothing } from "lit";
import { keyed } from "lit/directives/keyed";
import { styleMap } from "lit/directives/style-map";
import "../../components/ha-icon";
import type { NavigationSettings } from "../../data/lovelace/config/navigation-settings";
import type { NavigationFeedback } from "./navigation-feedback";

// Use the same surface for the live dashboard and the editor. Key by
// selection so moving the opacity slider doesn't restart the entrance.
export function renderConfirmation(
  message: NonNullable<NavigationFeedback["message"]>,
  settings: NavigationSettings,
  held = false
) {
  const opacity = settings.confirmation_opacity;
  // Give the edge more contrast on transparent surfaces. Ease it back
  // as the panel darkens without dimming the white glyphs themselves.
  const shadowOpacity = 0.35 + 0.65 * (1 - opacity) ** 2;
  return keyed(
    message,
    html`<div
      class="confirmation-area"
      aria-hidden="true"
      style=${styleMap({
        "--confirmation-scale": String(settings.confirmation_scale),
        "--confirmation-opacity": `${opacity * 100}%`,
        "--confirmation-shadow-opacity": `${shadowOpacity * 100}%`,
        "--confirmation-duration": `${message.duration}ms`,
        "--confirmation-top": `${message.top}px`,
      })}
    >
      <div class="tab-confirmation" ?data-held=${held}>
        ${message.icon ? html`<ha-icon .icon=${message.icon}></ha-icon>` : nothing}
        <bdi dir="auto">${message.title}</bdi>
      </div>
    </div>`
  );
}
