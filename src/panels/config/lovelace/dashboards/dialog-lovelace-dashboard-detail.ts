import { mdiClose, mdiFullscreen, mdiFullscreenExit } from "@mdi/js";
import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, query, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { is } from "superstruct";
import { consume } from "../../../../common/decorators/consume";
import {
  fireEvent,
  type HASSDomEvent,
} from "../../../../common/dom/fire_event";
import { slugify } from "../../../../common/string/slugify";
import { deepEqual } from "../../../../common/util/deep-equal";
import { nextRender } from "../../../../common/util/render-status";
import "../../../../components/ha-alert";
import "../../../../components/ha-button";
import "../../../../components/ha-dialog-footer";
import "../../../../components/ha-form/ha-form";
import "../../../../components/ha-dialog";
import "../../../../components/ha-dialog-header";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-svg-icon";
import "../../../../components/ha-tab-group";
import "../../../../components/ha-tab-group-tab";
import type { SchemaUnion } from "../../../../components/ha-form/types";
import { internationalizationContext } from "../../../../data/context";
import {
  navigationConfigFromForm,
  resolveNavigationSettings,
  type NavigationSettings,
} from "../../../../data/lovelace/config/navigation-settings";
import type { LovelaceConfig } from "../../../../data/lovelace/config/types";
import type { LovelaceDashboard } from "../../../../data/lovelace/dashboard";
import { DirtyStateProviderMixin } from "../../../../mixins/dirty-state-provider-mixin";
import {
  haStyleDialog,
  haStyleDialogFixedTop,
} from "../../../../resources/styles";
import type {
  HomeAssistantInternationalization,
  ValueChangedEvent,
} from "../../../../types";
import { navigationStruct } from "../../../lovelace/editor/structs/navigation-struct";
import "../../../lovelace/editor/view-editor/hui-view-background-editor";
import "../../../lovelace/hui-navigation-preview";
import "./ha-dashboard-navigation-editor";
import type { LovelaceDashboardDetailsDialogParams } from "./show-dialog-lovelace-dashboard-detail";
import { pickAvailableDashboardUrlPath } from "./pick-available-dashboard-url-path";

const TABS = ["tab-settings", "tab-background", "tab-navigation"] as const;
const NAVIGATION = "ui.panel.config.lovelace.dashboards.detail.navigation";

interface DashboardDetailState {
  dashboard: Partial<LovelaceDashboard>;
  background?: LovelaceConfig["background"];
  navigation?: LovelaceConfig["navigation"];
}

@customElement("dialog-lovelace-dashboard-detail")
export class DialogLovelaceDashboardDetail extends DirtyStateProviderMixin<DashboardDetailState>()(
  LitElement
) {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @state() private _params?: LovelaceDashboardDetailsDialogParams;

  @state() private _open = false;

  @state() private _urlPathChanged = false;

  @state() private _data?: Partial<LovelaceDashboard>;

  @state() private _error?: Record<string, string>;

  @state() private _submitting = false;

  @state() private _currTab: (typeof TABS)[number] = TABS[0];

  @state() private _config?: LovelaceConfig;

  @state() private _previewOpen = false;

  @query("ha-dialog") private _editor?: HTMLElementTagNameMap["ha-dialog"];

  @query("dialog") private _preview?: HTMLDialogElement;

  @query(".open-preview")
  private _openPreviewButton?: HTMLElementTagNameMap["ha-button"];

  private _editorScroll = 0;

  private _navigationSettings = memoizeOne(resolveNavigationSettings);

  public showDialog(params: LovelaceDashboardDetailsDialogParams) {
    this._params = params;
    this._error = undefined;
    this._urlPathChanged = false;
    this._currTab = params.navigationSource?.fileMode
      ? "tab-navigation"
      : TABS[0];
    this._config = params.lovelaceConfig;
    this._open = true;
    this._initDirtyTracking(
      { type: "deep" },
      {
        dashboard: params.dashboard ?? {},
        background: params.lovelaceConfig?.background,
        navigation: params.lovelaceConfig?.navigation,
      }
    );
    if (this._params.dashboard) {
      this._data = this._params.dashboard;
    } else {
      this._data = {
        show_in_sidebar: true,
        icon: this._params.suggestions?.icon,
        title: this._params.suggestions?.title ?? "",
        require_admin: false,
        mode: "storage",
      };
      if (this._params.suggestions?.title) {
        this._fillUrlPath(this._params.suggestions.title);
      }
      this._trackChanges();
    }
  }

  public closeDialog() {
    this._preview?.close();
    this._previewOpen = false;
    this._open = false;
  }

  private _dialogClosed() {
    this._params = undefined;
    this._data = undefined;
    this._config = undefined;
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  protected render() {
    if (!this._params || !this._data) {
      return nothing;
    }

    const filePreview = this._params.navigationSource?.fileMode;
    const yamlMode = filePreview || this._params.dashboard?.mode === "yaml";

    const titleInvalid = !this._data.title || !this._data.title.trim();
    const dialogTitle = this._params.urlPath
      ? this._data.title ||
        this._i18n.localize(
          "ui.panel.config.lovelace.dashboards.detail.edit_dashboard"
        )
      : this._i18n.localize(
          "ui.panel.config.lovelace.dashboards.detail.new_dashboard"
        );
    const showConfigTabs =
      this._params.dashboard?.mode !== "yaml" &&
      Boolean(this._params.lovelaceConfig) &&
      Boolean(this._params.saveConfig);

    const navigation =
      filePreview || (showConfigTabs && this._currTab === "tab-navigation");
    const cancelButton = html`
      <ha-button
        appearance="plain"
        slot="secondaryAction"
        @click=${this.closeDialog}
      >
        ${this._i18n.localize("ui.common.cancel")}
      </ha-button>
    `;

    return html`
      <ha-dialog
        ?hidden=${this._previewOpen}
        ?navigation=${navigation}
        .open=${this._open}
        .accessibleLabel=${dialogTitle}
        header-title=${filePreview ? this._i18n.localize("ui.panel.lovelace.menu.preview_navigation") : showConfigTabs ? nothing : dialogTitle}
        width=${showConfigTabs || filePreview ? "large" : "medium"}
        .preventScrimClose=${this.isDirtyState}
        @closed=${this._dialogClosed}
      >
        ${
          showConfigTabs
            ? html`
                <ha-dialog-header show-border slot="header">
                  <ha-icon-button
                    slot="navigationIcon"
                    @click=${this.closeDialog}
                    .label=${this._i18n.localize("ui.common.close")}
                    .path=${mdiClose}
                  ></ha-icon-button>
                  <h2 slot="title">${dialogTitle}</h2>
                  <ha-tab-group @wa-tab-show=${this._handleTabChanged}>
                    ${TABS.map(
                      (tab) => html`
                        <ha-tab-group-tab
                          slot="nav"
                          .panel=${tab}
                          .active=${this._currTab === tab}
                        >
                          <span
                            >${this._i18n.localize(
                              tab === "tab-navigation"
                                ? `${NAVIGATION}.tab`
                                : `ui.panel.lovelace.editor.edit_view.${tab.replace("-", "_")}`
                            )}</span
                          >
                        </ha-tab-group-tab>
                      `
                    )}
                  </ha-tab-group>
                </ha-dialog-header>
              `
            : nothing
        }
        <div>
          ${this._renderContent(this._params, this._data, showConfigTabs)}
        </div>
        <ha-dialog-footer slot="footer">
          ${
            filePreview
              ? nothing
              : navigation
                ? html`
                    <ha-button
                      class="reset"
                      slot="secondaryAction"
                      appearance="plain"
                      @click=${this._resetNavigation}
                      .disabled=${
                        this._submitting ||
                        deepEqual(
                          this._config?.navigation,
                          navigationConfigFromForm(
                            resolveNavigationSettings(),
                            this._config?.navigation
                          )
                        )
                      }
                      >${this._i18n.localize(`${NAVIGATION}.reset`)}</ha-button
                    >
                    ${cancelButton}
                  `
                : this._params.urlPath
                  ? html`
                      ${
                        this._params.dashboard?.mode === "storage"
                          ? html`
                              <ha-button
                                slot="secondaryAction"
                                variant="danger"
                                appearance="plain"
                                @click=${this._deleteDashboard}
                                .disabled=${this._submitting}
                              >
                                ${this._i18n.localize(
                                  "ui.panel.config.lovelace.dashboards.detail.delete"
                                )}
                              </ha-button>
                            `
                          : cancelButton
                      }
                    `
                  : cancelButton
          }
          <ha-button
            slot="primaryAction"
            @click=${this._updateDashboard}
            .disabled=${
              !yamlMode &&
              ((this._error && "url_path" in this._error) ||
                titleInvalid ||
                this._submitting ||
                !this.isDirtyState)
            }
            ?autofocus=${yamlMode}
          >
            ${
              filePreview
                ? this._i18n.localize("ui.common.close")
                : this._params.urlPath
                  ? this._params.dashboard?.mode === "storage"
                    ? this._i18n.localize(
                        "ui.panel.config.lovelace.dashboards.detail.update"
                      )
                    : this._i18n.localize("ui.common.close")
                  : this._i18n.localize(
                      "ui.panel.config.lovelace.dashboards.detail.create"
                    )
            }
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
      ${
        this._previewOpen
          ? html`
              <dialog
                aria-label=${this._i18n.localize(`${NAVIGATION}.full_size`)}
                @close=${this._previewClosed}
                @keydown=${this._previewKeyDown}
              >
                <hui-navigation-preview
                  full
                  .source=${this._params.navigationSource}
                  .settings=${this._navigationSettings(this._config?.navigation)}
                ></hui-navigation-preview>
                <ha-button
                  class="exit-preview"
                  size="l"
                  autofocus
                  @click=${this._exitPreview}
                >
                  <ha-svg-icon
                    slot="start"
                    .path=${mdiFullscreenExit}
                  ></ha-svg-icon>
                  ${this._i18n.localize(`${NAVIGATION}.exit_preview`)}
                </ha-button>
              </dialog>
            `
          : nothing
      }
    `;
  }

  private _renderContent(
    params: LovelaceDashboardDetailsDialogParams,
    data: Partial<LovelaceDashboard>,
    showConfigTabs: boolean
  ): string | TemplateResult<1> | typeof nothing {
    const filePreview = params.navigationSource?.fileMode;
    if (!filePreview && params.dashboard?.mode === "yaml") {
      return this._i18n.localize(
        "ui.panel.config.lovelace.dashboards.cant_edit_yaml"
      );
    }

    if (filePreview || (this._currTab === "tab-navigation" && showConfigTabs)) {
      const config = this._config?.navigation;
      return html`
        ${this._error?.base ? html`<ha-alert alert-type="error">${this._error.base}</ha-alert>` : nothing}
        ${
          !is(config, navigationStruct)
            ? html`<ha-alert alert-type="warning">
                ${this._i18n.localize(`${NAVIGATION}.invalid`)}
              </ha-alert>`
            : nothing
        }
        ${filePreview ? html`<ha-alert alert-type="info">${this._i18n.localize(`${NAVIGATION}.file_preview`)}</ha-alert>` : nothing}
        <ha-dashboard-navigation-editor
          .source=${params.navigationSource}
          .settings=${this._navigationSettings(config)}
          @value-changed=${this._navigationChanged}
        >
          <ha-button
            class="open-preview"
            slot="action"
            appearance="filled"
            @click=${this._enterPreview}
          >
            <ha-svg-icon slot="start" .path=${mdiFullscreen}></ha-svg-icon>
            ${this._i18n.localize(`${NAVIGATION}.full_size`)}
          </ha-button>
        </ha-dashboard-navigation-editor>
      `;
    }

    if (this._currTab === "tab-background" && showConfigTabs) {
      return html`
        ${
          this._error?.base
            ? html`<ha-alert alert-type="error">${this._error.base}</ha-alert>`
            : nothing
        }
        <hui-view-background-editor
          .config=${this._config}
          @background-config-changed=${this._backgroundConfigChanged}
        ></hui-view-background-editor>
      `;
    }

    return html`
      <ha-form
        autofocus
        .schema=${this._schema(params, data.require_admin)}
        .data=${data}
        .error=${this._error}
        .computeLabel=${this._computeLabel}
        .computeHelper=${this._computeHelper}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }

  private async _enterPreview() {
    this._editorScroll = this._editor?.bodyContainer.scrollTop ?? 0;
    this._previewOpen = true;
    await this.updateComplete;
    this._preview?.showModal();
  }

  private _previewKeyDown(ev: KeyboardEvent) {
    // Escape dismisses only the preview, never the editor beneath it.
    if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      this._exitPreview();
    }
  }

  private _exitPreview() {
    this._preview?.close();
  }

  private async _previewClosed() {
    this._previewOpen = false;
    // Allow the native dialog to finish restoring its previous focus first.
    await nextRender();
    if (!this._open || this._previewOpen) return;
    if (this._editor) this._editor.bodyContainer.scrollTop = this._editorScroll;
    this._openPreviewButton?.focus({ preventScroll: true });
  }

  private _schema = memoizeOne(
    (params: LovelaceDashboardDetailsDialogParams, requireAdmin?: boolean) =>
      [
        {
          name: "title",
          required: true,
          selector: {
            text: {},
          },
        },
        {
          name: "icon",
          required: false,
          selector: {
            icon: {},
          },
        },
        ...(!params.dashboard
          ? ([
              {
                name: "url_path",
                required: true,
                selector: { text: {} },
              },
            ] as const)
          : []),
        {
          name: "require_admin",
          required: true,
          disabled: params.isDefault && !requireAdmin,
          selector: {
            boolean: {},
          },
        },
        {
          name: "show_in_sidebar",
          required: true,
          selector: {
            boolean: {},
          },
        },
      ] as const
  );

  private _computeLabel = (
    entry: SchemaUnion<ReturnType<typeof this._schema>>
  ): string =>
    this._i18n.localize(
      `ui.panel.config.lovelace.dashboards.detail.${
        entry.name === "show_in_sidebar"
          ? "show_sidebar"
          : entry.name === "url_path"
            ? "url"
            : entry.name
      }`
    );

  private _computeHelper = (
    entry: SchemaUnion<ReturnType<typeof this._schema>>
  ): string =>
    entry.name === "require_admin" && entry.disabled
      ? this._i18n.localize(
          "ui.panel.config.lovelace.dashboards.panel_detail.require_admin_helper"
        )
      : "";

  private _valueChanged(
    ev: HASSDomEvent<{ value: Partial<LovelaceDashboard> }>
  ) {
    this._error = undefined;
    if (ev.detail.value.url_path !== this._data?.url_path) {
      this._urlPathChanged = true;
      if (
        !ev.detail.value.url_path ||
        ev.detail.value.url_path === "lovelace" ||
        !/^[a-zA-Z0-9_-]+-[a-zA-Z0-9_-]+$/.test(ev.detail.value.url_path)
      ) {
        this._error = {
          url_path: this._i18n.localize(
            "ui.panel.config.lovelace.dashboards.detail.url_error_msg"
          ),
        };
      }
    }
    if (ev.detail.value.title !== this._data?.title) {
      this._data = ev.detail.value;
      if (ev.detail.value.title) {
        this._fillUrlPath(ev.detail.value.title);
      }
    } else {
      this._data = ev.detail.value;
    }
    this._trackChanges();
  }

  private _backgroundConfigChanged(
    ev: HASSDomEvent<{ config: LovelaceConfig }>
  ) {
    this._config = ev.detail.config;
    this._trackChanges();
  }

  private _navigationChanged(ev: ValueChangedEvent<NavigationSettings>) {
    this._setNavigation(ev.detail.value);
  }

  private _resetNavigation() {
    this._setNavigation(resolveNavigationSettings(), true);
  }

  private _setNavigation(settings: NavigationSettings, reset = false) {
    if (!this._config) {
      return;
    }
    const initial = this._params?.lovelaceConfig?.navigation;
    // Undoing a change must restore a partial document exactly, so switching
    // back to the original choices does not dirty an otherwise untouched form.
    const navigation =
      !reset &&
      is(initial, navigationStruct) &&
      deepEqual(settings, resolveNavigationSettings(initial))
        ? initial
        : navigationConfigFromForm(settings, initial);
    const config = { ...this._config };
    if (navigation === undefined) {
      delete config.navigation;
    } else {
      config.navigation = navigation;
    }
    this._config = config;
    this._trackChanges();
  }

  private _trackChanges() {
    if (this._data) {
      this._updateDirtyState({
        dashboard: this._data,
        background: this._config?.background,
        navigation: this._config?.navigation,
      });
    }
  }

  private _fillUrlPath(title: string) {
    if (this._urlPathChanged || !title) {
      return;
    }

    const slugifyTitle = slugify(title, "-");
    const baseSlug = slugifyTitle.includes("-")
      ? slugifyTitle
      : `dashboard-${slugifyTitle}`;
    this._data = {
      ...this._data,
      url_path:
        this._params?.takenUrlPaths !== undefined
          ? pickAvailableDashboardUrlPath(baseSlug, this._params.takenUrlPaths)
          : baseSlug,
    };
    this._trackChanges();
  }

  private async _updateDashboard() {
    if (!this._params || !this._data) {
      return;
    }

    if (
      this._params.navigationSource?.fileMode ||
      (this._params.urlPath && this._params.dashboard?.mode === "yaml")
    ) {
      this.closeDialog();
      return;
    }
    this._submitting = true;
    try {
      if (this._params.dashboard) {
        if (!deepEqual(this._params.dashboard, this._data)) {
          await this._params.updateDashboard({
            require_admin: this._data.require_admin ?? false,
            show_in_sidebar: this._data.show_in_sidebar ?? true,
            icon: this._data.icon || undefined,
            title: this._data.title ?? "",
          });
        }
      } else if (this._params.createDashboard) {
        await this._params.createDashboard({
          require_admin: this._data.require_admin ?? false,
          show_in_sidebar: this._data.show_in_sidebar ?? true,
          icon: this._data.icon || undefined,
          title: this._data.title ?? "",
          url_path: this._data.url_path ?? "",
          mode: "storage",
        });
      }
      if (
        this._config &&
        this._params.saveConfig &&
        this._params.lovelaceConfig &&
        (this._config.background !== this._params.lovelaceConfig.background ||
          this._config.navigation !== this._params.lovelaceConfig.navigation)
      ) {
        await this._params.saveConfig(this._config);
      }
      this._markDirtyStateClean();
      this.closeDialog();
    } catch (err: any) {
      let localizedErrorMessage: string | undefined;
      if (err?.translation_domain && err?.translation_key) {
        const localize = await this._i18n.loadBackendTranslation(
          "exceptions",
          err.translation_domain
        );
        localizedErrorMessage = localize(
          `component.${err.translation_domain}.exceptions.${err.translation_key}.message`,
          err.translation_placeholders
        );
      }
      this._error = {
        base: localizedErrorMessage || err?.message || "Unknown error",
      };
    } finally {
      this._submitting = false;
    }
  }

  private _handleTabChanged(
    ev: HASSDomEvent<{
      name: (typeof TABS)[number];
    }>
  ) {
    if (ev.detail.name === this._currTab) {
      return;
    }
    this._currTab = ev.detail.name;
  }

  private async _deleteDashboard() {
    if (!this._params) {
      return;
    }

    this._submitting = true;
    try {
      if (await this._params.removeDashboard()) {
        this.closeDialog();
      }
    } finally {
      this._submitting = false;
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleDialog,
      haStyleDialogFixedTop,
      css`
        ha-dialog {
          --dialog-content-padding: var(--ha-space-6);
        }

        ha-dialog[hidden] {
          display: none;
        }

        ha-dialog[navigation] {
          --dialog-content-padding: var(--ha-space-5) var(--ha-space-6);
        }

        ha-dialog[navigation] ha-button {
          --ha-button-height: 44px;
        }

        .reset {
          margin-inline-end: auto;
        }

        @media (max-width: 480px) {
          ha-dialog[navigation] {
            --dialog-content-padding: var(--ha-space-3) var(--ha-space-4);
          }
          ha-dialog[navigation] ha-dialog-footer ha-button::part(button) {
            padding-inline: var(--ha-space-2);
          }
        }

        /* Use a separate top layer so the real dashboard stays visible and
           inert. Keep the editor mounted, including unsaved field values. */
        dialog {
          position: fixed;
          inset: 0;
          margin: 0;
          padding: 0;
          border: none;
          width: 100%;
          height: 100%;
          max-width: none;
          max-height: none;
          overflow: hidden;
          color: var(--primary-text-color);
          background: transparent;
        }

        dialog::backdrop {
          background: transparent;
        }

        .exit-preview {
          position: absolute;
          z-index: 1;
          inset-inline: 0;
          bottom: calc(var(--ha-space-6) + var(--safe-area-inset-bottom, 0px));
          width: fit-content;
          max-width: calc(100% - var(--ha-space-4));
          margin-inline: auto;
          border-radius: var(--ha-border-radius-pill);
          box-shadow: var(--ha-box-shadow-l);
        }

        h2 {
          margin: 0;
          font-size: inherit;
          font-weight: inherit;
        }

        ha-tab-group-tab {
          flex: 1;
        }

        ha-tab-group-tab::part(base) {
          width: 100%;
          justify-content: center;
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-lovelace-dashboard-detail": DialogLovelaceDashboardDetail;
  }
}
