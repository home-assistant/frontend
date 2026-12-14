import type { HassConfig } from "home-assistant-js-websocket";
import type { TemplateResult } from "lit";
import { LitElement, css, html } from "lit";
import { customElement, state } from "lit/decorators";
import { isComponentLoaded } from "../../common/config/is_component_loaded";
import { consume } from "../../common/decorators/consume";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import { transform } from "../../common/decorators/transform";
import type { LocalizeFunc } from "../../common/translations/localize";
import { pushSupported } from "../../components/ha-push-notifications-toggle";
import "../../components/item/ha-row-item";
import { configContext } from "../../data/context";
import type { HomeAssistantConfig } from "../../types";
import {
  documentationUrlForVersion,
  SECURE_CONNECTION_DOCUMENTATION_PATH,
} from "../../util/documentation-url";

@customElement("ha-push-notifications-row")
class HaPushNotificationsRow extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, HassConfig>({
    transformer: ({ config }) => config,
  })
  private _config!: HassConfig;

  protected render(): TemplateResult {
    const platformLoaded = isComponentLoaded(this._config, "html5.notify");
    let description: string;
    let documentationPath = "/integrations/html5";

    if (!window.isSecureContext) {
      description = this._localize(
        "ui.components.secure_connection_required.push_notifications"
      );
      documentationPath = SECURE_CONNECTION_DOCUMENTATION_PATH;
    } else if (!pushSupported) {
      description = this._localize(
        "ui.panel.profile.push_notifications.error_not_supported"
      );
    } else if (!platformLoaded) {
      description = this._localize(
        "ui.panel.profile.push_notifications.error_load_platform"
      );
    } else {
      description = this._localize(
        "ui.panel.profile.push_notifications.description"
      );
    }

    const isDisabled = !platformLoaded || !pushSupported;
    const label = this._localize("ui.panel.profile.push_notifications.header");

    return html`
      <ha-row-item>
        <span slot="headline">${label}</span>
        <span slot="supporting-text"
          >${description}
          <a
            href=${documentationUrlForVersion(
              this._config.version,
              documentationPath
            )}
            target="_blank"
            rel="noreferrer"
            >${this._localize(
              "ui.panel.profile.push_notifications.link_promo"
            )}</a
          ></span
        >
        <ha-push-notifications-toggle
          slot="end"
          .accessibleLabel=${label}
          .disabled=${isDisabled}
        ></ha-push-notifications-toggle>
      </ha-row-item>
    `;
  }

  static styles = css`
    a {
      color: var(--primary-color);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-push-notifications-row": HaPushNotificationsRow;
  }
}
