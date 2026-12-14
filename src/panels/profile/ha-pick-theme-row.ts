import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import type { PropertyValues, TemplateResult } from "lit";
import { html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { consume } from "../../common/decorators/consume";
import { consumeLocalize } from "../../common/decorators/consume-context-entry";
import { transform } from "../../common/decorators/transform";
import { fireEvent, type HASSDomEvent } from "../../common/dom/fire_event";
import type { LocalizeFunc } from "../../common/translations/localize";
import "../../components/ha-button";
import "../../components/ha-settings-row";
import "../../components/ha-theme-settings";
import {
  configContext,
  connectionContext,
  uiContext,
} from "../../data/context";
import {
  saveThemePreferences,
  subscribeThemePreferences,
} from "../../data/theme";
import type { Themes } from "../../data/ws-themes";
import type {
  HomeAssistantConfig,
  HomeAssistantConnection,
  HomeAssistantUI,
  ThemeSettings,
} from "../../types";
import { documentationUrlForVersion } from "../../util/documentation-url";
import { clearSelectedThemeState } from "../../util/ha-pref-storage";

interface ThemeState {
  themes: Themes;
  selectedTheme: ThemeSettings | null;
}

@customElement("ha-pick-theme-row")
export class HaPickThemeRow extends LitElement {
  @property({ type: Boolean }) public narrow = false;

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
    transformer: function (this: HaPickThemeRow, ui) {
      return ui ? this._pickThemeState(ui.themes, ui.selectedTheme) : undefined;
    },
  })
  private _themeState?: ThemeState;

  @state()
  @consume({ context: configContext, subscribe: true })
  @transform<HomeAssistantConfig, string | undefined>({
    transformer: (value) => value?.config?.version,
  })
  private _haVersion?: string;

  @state()
  @consume({ context: connectionContext, subscribe: true })
  @transform<HomeAssistantConnection, Connection>({
    transformer: (value) => value?.connection,
  })
  private _connection?: Connection;

  @state() private _userTheme?: ThemeSettings | null;

  @state() private _migrating = false;

  private _unsubThemePreferences?: Promise<UnsubscribeFunc>;

  private _subscribedConnection?: Connection;

  public connectedCallback() {
    super.connectedCallback();
    this._subscribeThemePreferences();
  }

  public disconnectedCallback() {
    super.disconnectedCallback();
    this._unsubscribeThemePreferences();
  }

  protected updated(changedProps: PropertyValues) {
    super.updated(changedProps);
    if (changedProps.has("_connection")) {
      this._subscribeThemePreferences();
    }
  }

  private _subscribeThemePreferences() {
    if (this._connection === this._subscribedConnection) {
      return;
    }
    this._unsubscribeThemePreferences();
    if (!this._connection || !this.isConnected) {
      return;
    }
    this._subscribedConnection = this._connection;
    this._unsubThemePreferences = subscribeThemePreferences(
      this._connection,
      ({ value }) => {
        this._userTheme = value;
      }
    ).catch(() => {
      this._userTheme = undefined;
      return () => undefined;
    });
  }

  private _unsubscribeThemePreferences() {
    this._unsubThemePreferences?.then((unsub) => unsub());
    this._unsubThemePreferences = undefined;
    this._subscribedConnection = undefined;
  }

  protected render(): TemplateResult {
    const themes = this._themeState?.themes.themes;
    const hasThemes = themes && Object.keys(themes).length;

    const localTheme = this._getLocalTheme();
    const showMigration =
      this._userTheme !== undefined &&
      this._userTheme === null &&
      localTheme !== null;

    return html`
      <ha-theme-settings
        .selectedTheme=${this._themeState?.selectedTheme}
        .narrow=${this.narrow}
        .heading=${this._localize("ui.panel.profile.themes.header")}
        .description=${html`
          ${
            !hasThemes
              ? this._localize("ui.panel.profile.themes.error_no_theme")
              : nothing
          }
          <a
            href=${documentationUrlForVersion(
              this._haVersion ?? "",
              "/integrations/frontend/#defining-themes"
            )}
            target="_blank"
            rel="noreferrer"
          >
            ${this._localize("ui.panel.profile.themes.link_promo")}
          </a>
        `}
        .labels=${{
          theme: this._localize("ui.panel.profile.themes.dropdown_label"),
          noTheme: this._localize("ui.panel.profile.themes.use_default"),
          mode: this._localize("ui.panel.profile.themes.theme_mode"),
          autoMode: this._localize("ui.panel.profile.themes.dark_mode.auto"),
          lightMode: this._localize("ui.panel.profile.themes.dark_mode.light"),
          darkMode: this._localize("ui.panel.profile.themes.dark_mode.dark"),
          colors: this._localize("ui.panel.profile.themes.colors"),
          primaryColor: this._localize("ui.panel.profile.themes.primary_color"),
          accentColor: this._localize("ui.panel.profile.themes.accent_color"),
          reset: this._localize("ui.panel.profile.themes.reset"),
        }}
        .themePickerDisabled=${!hasThemes}
        include-default
        @theme-settings-changed=${this._themeSettingsChanged}
      ></ha-theme-settings>
      ${
        showMigration
          ? html`
              <ha-settings-row .narrow=${this.narrow}>
                <span slot="heading">
                  ${this._localize("ui.panel.profile.themes.migrate_header")}
                </span>
                <span slot="description">
                  ${this._localize(
                    "ui.panel.profile.themes.migrate_description"
                  )}
                </span>
                <ha-button
                  appearance="plain"
                  size="s"
                  .disabled=${this._migrating}
                  @click=${this._migrateThemePreferences}
                >
                  ${this._localize("ui.panel.profile.themes.migrate_button")}
                </ha-button>
              </ha-settings-row>
            `
          : nothing
      }
    `;
  }

  private _themeSettingsChanged(ev: HASSDomEvent<Partial<ThemeSettings>>) {
    fireEvent(this, "settheme", ev.detail);
  }

  private _getLocalTheme(): ThemeSettings | null {
    return this._themeState?.selectedTheme ?? null;
  }

  private async _migrateThemePreferences() {
    const localTheme = this._getLocalTheme();
    if (!localTheme || !this._connection) {
      return;
    }
    this._migrating = true;
    try {
      await saveThemePreferences(this._connection, localTheme);
      clearSelectedThemeState();
      fireEvent(this, "hass-notification", {
        message: this._localize("ui.panel.profile.themes.migrate_success"),
      });
    } catch (_err: any) {
      fireEvent(this, "hass-notification", {
        message: this._localize("ui.panel.profile.themes.migrate_failed"),
      });
    } finally {
      this._migrating = false;
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-pick-theme-row": HaPickThemeRow;
  }
}
