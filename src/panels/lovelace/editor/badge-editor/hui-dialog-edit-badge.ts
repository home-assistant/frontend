import {
  mdiClose,
  mdiFullscreen,
  mdiFullscreenExit,
  mdiHelpCircleOutline,
} from "@mdi/js";
import type { ContextType } from "@lit/context";
import deepFreeze from "deep-freeze";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, query, state } from "lit/decorators";
import { classMap } from "lit/directives/class-map";
import { consume } from "../../../../common/decorators/consume";
import type { HASSDomEvent } from "../../../../common/dom/fire_event";
import { fireEvent } from "../../../../common/dom/fire_event";
import { ctrlOrCmdLabel } from "../../../../common/keyboard/ctrl-or-cmd";
import {
  configContext,
  fireEntityRelatedContext,
  internationalizationContext,
} from "../../../../data/context";
import {
  computeRTL,
  emitRTLDirection,
} from "../../../../common/util/compute_rtl";
import { stripDefaults } from "../../../../common/util/strip-defaults";
import { withViewTransition } from "../../../../common/util/view-transition";
import "../../../../components/ha-button";
import "../../../../components/ha-dialog-footer";
import "../../../../components/ha-dialog";
import "../../../../components/ha-icon-button";
import "../../../../components/ha-spinner";
import "../../../../components/ha-tooltip";
import type { LovelaceBadgeConfig } from "../../../../data/lovelace/config/badge";
import {
  getCustomBadgeEntry,
  isCustomType,
  stripCustomPrefix,
} from "../../../../data/lovelace_custom_cards";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../../dialogs/generic/show-dialog-box";
import type { HassDialog } from "../../../../dialogs/make-dialog-manager";
import { DirtyStateProviderMixin } from "../../../../mixins/dirty-state-provider-mixin";
import {
  haStyleDialog,
  haStyleDialogFixedTop,
} from "../../../../resources/styles";
import type {
  HomeAssistant,
  HomeAssistantInternationalization,
} from "../../../../types";
import { showSaveSuccessToast } from "../../../../util/toast-saved-success";
import { getWsErrorMessage } from "../../../../util/ws-error";
import "../../badges/hui-badge";
import { getConfigEntityId } from "../../common/get-config-entity-id";
import { getBadgeDefaultConfig } from "../get-badge-default-config";
import { getBadgeDocumentationURL } from "../get-dashboard-documentation-url";
import type { ConfigChangedEvent } from "../hui-element-editor";
import type { GUIModeChangedEvent } from "../types";
import "./hui-badge-element-editor";
import type { HuiBadgeElementEditor } from "./hui-badge-element-editor";
import type { EditBadgeDialogParams } from "./show-edit-badge-dialog";
import { KeyboardShortcutMixin } from "../../../../mixins/keyboard-shortcut-mixin";

declare global {
  // for fire event
  interface HASSDomEvents {
    "reload-lovelace": undefined;
  }
  // for add event listener
  interface HTMLElementEventMap {
    "reload-lovelace": HASSDomEvent<undefined>;
  }
}

@customElement("hui-dialog-edit-badge")
export class HuiDialogEditBadge
  extends DirtyStateProviderMixin<LovelaceBadgeConfig>()(
    KeyboardShortcutMixin(LitElement)
  )
  implements HassDialog<EditBadgeDialogParams>
{
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ type: Boolean, reflect: true }) public large = false;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: ContextType<typeof configContext>;

  @state() private _params?: EditBadgeDialogParams;

  @state() private _open = false;

  @state() private _animateWidth = false;

  private _largeBeforeCodeEditor = false;

  @state() private _badgeConfig?: LovelaceBadgeConfig;

  @state() private _saving = false;

  @state() private _error?: string;

  @state() private _guiModeAvailable? = true;

  @query("hui-badge-element-editor")
  private _badgeEditorEl?: HuiBadgeElementEditor;

  @state() private _GUImode = true;

  @state() private _documentationURL?: string;

  public async showDialog(params: EditBadgeDialogParams): Promise<void> {
    this._params = params;
    this._GUImode = true;
    this._guiModeAvailable = true;
    this._open = true;

    this._badgeConfig = params.badgeConfig;

    this.large = false;
    this._animateWidth = false;
    if (this._badgeConfig && !Object.isFrozen(this._badgeConfig)) {
      this._badgeConfig = deepFreeze(this._badgeConfig);
    }
    const effectiveDefaults = this._badgeConfig?.type
      ? await getBadgeDefaultConfig(this._badgeConfig.type)
      : undefined;
    const normalize = (config: LovelaceBadgeConfig) =>
      stripDefaults(config, effectiveDefaults);
    if (params.isNew && this._badgeConfig) {
      this._initDirtyTracking({ type: "deep" }, { type: "" }, normalize);
      this._updateDirtyState(this._badgeConfig);
    } else {
      this._initDirtyTracking({ type: "deep" }, this._badgeConfig, normalize);
    }
  }

  public closeDialog(): boolean {
    if (this.isEffectiveDirtyState) {
      this._confirmCancel();
      return false;
    }
    this._open = false;
    return true;
  }

  private _dialogClosed(): void {
    this._open = false;
    this._params = undefined;
    this._badgeConfig = undefined;
    this._error = undefined;
    this._documentationURL = undefined;
    this._updateRelatedContext(undefined);
    fireEvent(this, "dialog-closed", { dialog: this.localName });
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (!changedProps.has("_badgeConfig")) {
      return;
    }

    if (this._badgeConfig && this._documentationURL === undefined) {
      const oldConfig = changedProps.get("_badgeConfig") as LovelaceBadgeConfig;

      if (oldConfig?.type !== this._badgeConfig.type) {
        this._documentationURL = this._badgeConfig.type
          ? getBadgeDocumentationURL(
              this._hassConfig.config.version,
              this._badgeConfig.type
            )
          : undefined;
      }
    }

    this._updateRelatedContext(
      this._badgeConfig ? getConfigEntityId(this._badgeConfig) : undefined
    );
  }

  private _relatedEntityId?: string;

  private _updateRelatedContext(entityId: string | undefined): void {
    if (entityId === this._relatedEntityId) {
      return;
    }
    this._relatedEntityId = entityId;
    fireEntityRelatedContext(this, entityId);
  }

  protected render() {
    if (!this._params || !this._badgeConfig) {
      return nothing;
    }

    let heading: string;
    if (this._badgeConfig.type) {
      let badgeName: string | undefined;
      if (isCustomType(this._badgeConfig.type)) {
        // prettier-ignore
        badgeName = getCustomBadgeEntry(
          stripCustomPrefix(this._badgeConfig.type)
        )?.name;
        // Trim names that end in " Card" so as not to redundantly duplicate it
        if (badgeName?.toLowerCase().endsWith(" badge")) {
          badgeName = badgeName.substring(0, badgeName.length - 6);
        }
      } else {
        badgeName = this._i18n.localize(
          `ui.panel.lovelace.editor.badge.${this._badgeConfig.type}.name`
        );
      }
      heading = this._i18n.localize(
        "ui.panel.lovelace.editor.edit_badge.typed_header",
        { type: badgeName }
      );
    } else {
      heading = this._i18n.localize(
        "ui.panel.lovelace.editor.edit_badge.header"
      );
    }

    return html`
      <ha-dialog
        .open=${this._open}
        .accessibleLabel=${heading}
        .width=${this.large ? "full" : "large"}
        class=${classMap({
          "animate-width": this._animateWidth,
          "yaml-mode": !this._GUImode,
        })}
        @dialog-set-fullscreen=${this._stopWidthAnimation}
        .preventScrimClose=${this.isEffectiveDirtyState}
        @keydown=${this._ignoreKeydown}
        @closed=${this._dialogClosed}
      >
        <ha-icon-button
          slot="headerNavigationIcon"
          @click=${this._cancel}
          .label=${this._i18n.localize("ui.common.close")}
          .path=${mdiClose}
        ></ha-icon-button>
        <span slot="headerTitle">${heading}</span>
        <ha-icon-button
          slot="headerActionItems"
          class="enlarge"
          .path=${this.large ? mdiFullscreenExit : mdiFullscreen}
          .label=${this._i18n.localize(
            this.large
              ? "ui.panel.lovelace.editor.edit_badge.shrink"
              : "ui.panel.lovelace.editor.edit_badge.enlarge"
          )}
          @click=${this._toggleLarge}
        ></ha-icon-button>
        ${
          this._documentationURL !== undefined
            ? html`
                <ha-icon-button
                  .path=${mdiHelpCircleOutline}
                  slot="headerActionItems"
                  .href=${this._documentationURL}
                  .label=${this._i18n.localize("ui.panel.lovelace.menu.help")}
                  target="_blank"
                  rel="noreferrer"
                  dir=${emitRTLDirection(
                    computeRTL(
                      this._i18n.language,
                      this._i18n.translationMetadata.translations
                    )
                  )}
                ></ha-icon-button>
              `
            : nothing
        }
        <div class="content">
          <div class="element-editor">
            <hui-badge-element-editor
              autofocus
              .hass=${this.hass}
              .lovelace=${this._params.lovelaceConfig}
              .value=${this._badgeConfig}
              in-dialog
              @config-changed=${this._handleConfigChanged}
              @GUImode-changed=${this._handleGUIModeChanged}
              @editor-save=${this._save}
            ></hui-badge-element-editor>
          </div>
          <div class="element-preview">
            <hui-badge
              .hass=${this.hass}
              .config=${this._badgeConfig}
              preview
              class=${this._error ? "blur" : ""}
            ></hui-badge>
            ${
              this._error
                ? html`
                    <ha-spinner
                      size="small"
                      .accessibleLabel=${this._i18n.localize(
                        "ui.panel.lovelace.editor.edit_badge.preview_error"
                      )}
                    ></ha-spinner>
                  `
                : ``
            }
          </div>
        </div>
        <ha-dialog-footer slot="footer">
          ${
            this._badgeConfig !== undefined
              ? html`
                  <ha-button
                    appearance="plain"
                    slot="secondaryAction"
                    @click=${this._toggleMode}
                    .disabled=${!this._guiModeAvailable}
                    class="gui-mode-button"
                    id="toggle-editor-mode"
                  >
                    ${this._i18n.localize(
                      !this._badgeEditorEl || this._GUImode
                        ? "ui.panel.lovelace.editor.edit_badge.show_code_editor"
                        : "ui.panel.lovelace.editor.edit_badge.show_visual_editor"
                    )}
                  </ha-button>
                  <ha-tooltip
                    slot="secondaryAction"
                    for="toggle-editor-mode"
                    association="description"
                  >
                    ${ctrlOrCmdLabel(this._i18n.localize)}+Shift+Y
                  </ha-tooltip>
                `
              : nothing
          }
          <ha-button
            appearance="plain"
            slot="secondaryAction"
            @click=${this._cancel}
          >
            ${this._i18n.localize("ui.common.cancel")}
          </ha-button>
          <ha-button
            slot="primaryAction"
            ?disabled=${!this._canSave || this._saving || !this.isDirtyState}
            @click=${this._save}
            .loading=${this._saving}
          >
            ${this._i18n.localize("ui.common.save")}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private _toggleLarge() {
    this._animateWidth = true;
    this.large = !this.large;
  }

  // The code editor's fullscreen changes the height at once, so the width must not lag behind
  private _stopWidthAnimation() {
    this._animateWidth = false;
  }

  private _ignoreKeydown(ev: KeyboardEvent) {
    ev.stopPropagation();
  }

  private _handleConfigChanged(
    ev: HASSDomEvent<ConfigChangedEvent<LovelaceBadgeConfig>>
  ) {
    const config = deepFreeze(ev.detail.config);
    this._badgeConfig = config;
    this._error = ev.detail.error;
    this._guiModeAvailable = ev.detail.guiModeAvailable;
    this._updateDirtyState(config);
  }

  private _handleGUIModeChanged(ev: HASSDomEvent<GUIModeChangedEvent>): void {
    ev.stopPropagation();
    // Fired again on every error while staying in the same mode
    if (ev.detail.guiMode !== this._GUImode) {
      if (ev.detail.guiMode) {
        this.large = this._largeBeforeCodeEditor;
      } else {
        this._largeBeforeCodeEditor = this.large;
        this.large = true;
      }
    }
    this._GUImode = ev.detail.guiMode;
    this._guiModeAvailable = ev.detail.guiModeAvailable;
  }

  private _toggleMode(): void {
    this._animateWidth = true;
    withViewTransition(() => {
      this._badgeEditorEl?.toggleMode();
    });
  }

  protected supportedShortcutsInInput(): SupportedShortcuts {
    return this._params && this._guiModeAvailable
      ? { Y: () => this._toggleMode() }
      : {};
  }

  private get _canSave(): boolean {
    if (this._saving) {
      return false;
    }
    if (this._badgeConfig === undefined) {
      return false;
    }
    if (this._badgeEditorEl && this._badgeEditorEl.hasError) {
      return false;
    }
    return true;
  }

  private async _confirmCancel() {
    // Make sure the open state of this dialog is handled before the open state of confirm dialog
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
    const confirm = await showConfirmationDialog(this, {
      title: this._i18n.localize(
        "ui.panel.lovelace.editor.edit_badge.unsaved_changes"
      ),
      text: this._i18n.localize(
        "ui.panel.lovelace.editor.edit_badge.confirm_cancel"
      ),
      dismissText: this._i18n.localize("ui.common.stay"),
      confirmText: this._i18n.localize("ui.common.leave"),
    });
    if (confirm) {
      this._cancel();
    }
  }

  private _cancel(ev?: Event) {
    if (ev) {
      ev.stopPropagation();
    }
    this._discardDirtyStateChanges();
    this.closeDialog();
  }

  private async _save(): Promise<void> {
    if (!this._canSave) {
      return;
    }
    if (!this.isDirtyState) {
      this.closeDialog();
      return;
    }
    this._saving = true;
    try {
      await this._params!.saveBadgeConfig(this._badgeConfig!);
      this._saving = false;
      this._markDirtyStateClean();
      showSaveSuccessToast(this, this._i18n.localize);
      this.closeDialog();
    } catch (err) {
      this._saving = false;
      showAlertDialog(this, {
        text: this._i18n.localize(
          "ui.panel.lovelace.editor.edit_badge.saving_failed",
          {
            error:
              getWsErrorMessage(err) ??
              this._i18n.localize("ui.common.unknown_error"),
          }
        ),
      });
    }
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleDialog,
      haStyleDialogFixedTop,
      css`
        :host {
          --code-mirror-max-height: calc(100vh - 176px);
        }

        ha-dialog {
          --dialog-z-index: 6;
          --dialog-content-padding: var(--ha-space-2);
        }

        .content {
          width: 100%;
          max-width: 100%;
        }

        @media all and (max-width: 450px), all and (max-height: 500px) {
          /* overrule the ha-style-dialog max-height on small screens */
          .content {
            width: 100%;
            max-width: 100%;
            gap: var(--ha-space-3);
          }
        }

        @media all and (min-width: 451px) and (min-height: 501px) {
          :host([large]) .content {
            max-width: none;
          }
        }

        .center {
          margin-left: auto;
          margin-right: auto;
        }

        .content {
          display: flex;
          flex-direction: column;
        }

        .content .element-editor {
          margin: 0 10px;
        }

        @media (min-width: 1000px) {
          .content {
            flex-direction: row;
          }
          .content > * {
            flex-basis: 0;
            flex-grow: 1;
            flex-shrink: 1;
            min-width: 0;
          }
        }
        .hidden {
          display: none;
        }
        .element-editor {
          margin-bottom: 8px;
        }
        .blur {
          filter: blur(2px) grayscale(100%);
        }
        .element-preview {
          position: relative;
          height: max-content;
          background: var(--primary-background-color);
          padding: 10px;
          border-radius: var(--ha-border-radius-sm);
          position: sticky;
          top: 0;
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
        }
        .element-preview ha-spinner {
          top: calc(50% - 14px);
          left: calc(50% - 14px);
          position: absolute;
          z-index: 10;
        }
        .gui-mode-button {
          margin-right: auto;
          margin-inline-end: auto;
          margin-inline-start: initial;
        }
        ha-dialog ha-icon-button[slot="headerActionItems"] {
          color: var(--secondary-text-color);
        }
        @supports (min-height: min(1px, 2px)) {
          @media (min-width: 1000px) {
            ha-dialog.yaml-mode {
              /* Minus the toolbar of the code editor */
              --code-mirror-min-height: min(
                500px,
                var(--code-mirror-max-height, 100vh) - 28px
              );
            }
          }
        }
        ha-dialog.animate-width {
          --ha-dialog-width-transition:
            min-width var(--ha-animation-duration-normal) ease-out,
            max-width var(--ha-animation-duration-normal) ease-out;
        }
        ha-dialog[fullscreen] .enlarge {
          display: none;
        }
        @media (max-width: 999px) {
          .enlarge {
            display: none;
          }
        }
      `,
    ];
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-dialog-edit-badge": HuiDialogEditBadge;
  }
}
