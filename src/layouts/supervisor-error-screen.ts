import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement } from "lit";
import { customElement, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../common/decorators/consume";
import { consumeLocalize } from "../common/decorators/consume-context-entry";
import { transform } from "../common/decorators/transform";
import { applyThemesOnElement } from "../common/dom/apply_themes_on_element";
import type { LocalizeFunc } from "../common/translations/localize";
import "../components/ha-card";
import { configContext, uiContext } from "../data/context";
import type { Themes } from "../data/ws-themes";
import { haStyle } from "../resources/styles";
import type {
  HomeAssistantConfig,
  HomeAssistantUI,
  ThemeSettings,
} from "../types";
import { documentationUrlForVersion } from "../util/documentation-url";
import "./hass-subpage";

interface ThemeState {
  themes: Themes;
  selectedTheme: ThemeSettings | null;
}

@customElement("supervisor-error-screen")
class SupervisorErrorScreen extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  private _pickThemeState = memoizeOne(
    (themes: Themes, selectedTheme: ThemeSettings | null): ThemeState => ({
      themes,
      selectedTheme,
    })
  );

  @state()
  @consume({ context: uiContext, subscribe: true })
  @transform<HomeAssistantUI, ThemeState>({
    transformer: function (this: SupervisorErrorScreen, ui) {
      return ui?.themes
        ? this._pickThemeState(ui.themes, ui.selectedTheme)
        : undefined;
    },
  })
  private _themeState?: ThemeState;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, string | undefined>({
    transformer: (value) => value?.config?.version,
  })
  private _haVersion?: string;

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    if (changedProps.has("_themeState")) {
      this._applyTheme();
    }
  }

  protected render(): TemplateResult {
    return html`
      <hass-subpage .header=${this._localize("ui.errors.supervisor.title")}>
        <ha-card header="Troubleshooting">
          <div class="card-content">
            <ol>
              <li>${this._localize("ui.errors.supervisor.wait")}</li>
              <li>
                <a
                  class="supervisor_error-link"
                  href="http://homeassistant.local:4357"
                  target="_blank"
                  rel="noreferrer"
                >
                  ${this._localize("ui.errors.supervisor.observer")}
                </a>
              </li>
              <li>${this._localize("ui.errors.supervisor.reboot")}</li>
              <li>
                <a href="/config/info" target="_parent">
                  ${this._localize("ui.errors.supervisor.system_health")}
                </a>
              </li>
              <li>
                <a
                  href=${documentationUrlForVersion(
                    this._haVersion ?? "",
                    "/help/"
                  )}
                  target="_blank"
                  rel="noreferrer"
                >
                  ${this._localize("ui.errors.supervisor.ask")}
                </a>
              </li>
            </ol>
          </div>
        </ha-card>
      </hass-subpage>
    `;
  }

  private _applyTheme() {
    if (!this._themeState) {
      return;
    }
    const { themes, selectedTheme } = this._themeState;
    const themeName =
      selectedTheme?.theme ||
      (themes.darkMode && themes.default_dark_theme
        ? themes.default_dark_theme
        : themes.default_theme);

    applyThemesOnElement(
      this.parentElement,
      themes,
      themeName,
      selectedTheme,
      true
    );
  }

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      css`
        a {
          color: var(--mdc-theme-primary);
        }

        ha-card {
          width: 600px;
          margin: auto;
          padding: 8px;
        }
        @media all and (max-width: 500px) {
          ha-card {
            width: calc(100vw - 32px);
          }
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "supervisor-error-screen": SupervisorErrorScreen;
  }
}
