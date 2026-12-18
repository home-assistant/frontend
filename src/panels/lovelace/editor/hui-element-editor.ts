import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { property, query, state } from "lit/decorators";
import { cache } from "lit/directives/cache";
import { consumeLocalize } from "../../../common/decorators/consume-context-entry";
import type { HASSDomEvent } from "../../../common/dom/fire_event";
import { fireEvent } from "../../../common/dom/fire_event";
import { handleStructError } from "../../../common/structs/handle-errors";
import type { LocalizeFunc } from "../../../common/translations/localize";
import { deepEqual } from "../../../common/util/deep-equal";
import "../../../components/animation/ha-fade-in";
import "../../../components/ha-alert";
import "../../../components/skeleton/ha-skeleton";
import "../../../components/skeleton/ha-skeleton-text";
import { skeletonOr } from "../../../components/skeleton/skeleton-arrival";
import "../../../components/ha-yaml-editor";
import type { HaYamlEditor } from "../../../components/ha-yaml-editor";
import type { LovelaceConfig } from "../../../data/lovelace/config/types";
import { hasCustomType } from "../../../data/lovelace_custom_cards";
import { LegacyHassStatesController } from "../../../state/legacy-hass-states";
import type { HomeAssistant } from "../../../types";
import type {
  LovelaceConfigForm,
  LovelaceGenericElementEditor,
} from "../types";
import type { HuiFormEditor } from "./config-elements/hui-form-editor";
import { GUISupportError } from "./gui-support-error";
import type {
  EditDetailElementEvent,
  EditSubElementEvent,
  GUIModeChangedEvent,
  SubElementEditorConfig,
} from "./types";

export interface ConfigChangedEvent<T extends object = object> {
  config: T;
  error?: string;
  guiModeAvailable?: boolean;
}

declare global {
  interface HASSDomEvents {
    "config-changed": ConfigChangedEvent;
    "GUImode-changed": GUIModeChangedEvent;
    "edit-detail-element": EditDetailElementEvent;
    "edit-sub-element": EditSubElementEvent;
  }
}

export interface UIConfigChangedEvent<T extends object = object> extends Event {
  detail: {
    config: T;
  };
}

export abstract class HuiElementEditor<
  T extends object = object,
  C = any,
> extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ attribute: false }) public lovelace?: LovelaceConfig;

  @property({ attribute: false }) public context?: C;

  @property({ type: Boolean, attribute: "in-dialog" })
  public inDialog = false;

  @state() @consumeLocalize() protected _localize!: LocalizeFunc;

  @state() private _config?: T;

  @state() protected _configElement?: LovelaceGenericElementEditor;

  // Editors of custom elements expect a new `hass` on every state change.
  private _legacyHassStates = new LegacyHassStatesController(this, {
    getHass: () => this.hass,
    onHass: (hass) => {
      if (this._configElement) {
        this._configElement.hass = hass;
      }
    },
  });

  @state() private _subElementEditorConfig?: SubElementEditorConfig;

  @state() private _guiMode = true;

  // Error: Configuration broken - do not save
  @state() private _errors?: string[];

  // Warning: GUI editor can't handle configuration - ok to save
  @state() private _warnings?: string[];

  @state() private _guiSupported?: boolean;

  @state() private _loading = false;

  @state() private _yamlError = false;

  @query("ha-yaml-editor") _yamlEditor?: HaYamlEditor;

  private _loadCount = 0;

  public get value(): T | undefined {
    return this._config;
  }

  public set value(config: T | undefined) {
    // Compare symbols to detect callback changes (e.g., preview click handlers)
    if (
      this._config &&
      deepEqual(config, this._config, { compareSymbols: true })
    ) {
      return;
    }
    this._config = config;
    this._errors = undefined;
    this._setConfig();
  }

  private _setConfig(): void {
    if (!this._errors && !this._yamlError) {
      try {
        this._updateConfigElement();
      } catch (err: any) {
        this._errors = [err.message];
      }
    }

    this.updateComplete.then(() => {
      fireEvent(this, "config-changed", {
        config: this.value!,
        error: this._errors?.join(", "),
        guiModeAvailable: !(
          this.hasWarning ||
          this.hasError ||
          this._guiSupported === false
        ),
      });
    });
  }

  public get hasWarning(): boolean {
    return this._warnings !== undefined && this._warnings.length > 0;
  }

  public get hasError(): boolean {
    return (
      this._yamlError || (this._errors !== undefined && this._errors.length > 0)
    );
  }

  public get GUImode(): boolean {
    return this._guiMode;
  }

  public set GUImode(guiMode: boolean) {
    this._guiMode = guiMode;
    this.updateComplete.then(() => {
      fireEvent(this as HTMLElement, "GUImode-changed", {
        guiMode,
        guiModeAvailable: !(
          this.hasWarning ||
          this.hasError ||
          this._guiSupported === false
        ),
      });
    });
  }

  public async toggleMode() {
    if (!this.GUImode) {
      this._yamlEditor?.disableCodeEditorFullscreen();
    }
    this.GUImode = !this.GUImode;
    if (!this.GUImode) {
      await this.updateComplete;
      this._yamlEditor?.focus();
    }
  }

  public focusYamlEditor() {
    if (this._configElement?.focusYamlEditor) {
      this._configElement.focusYamlEditor();
    }
    if (!this._yamlEditor) {
      return;
    }
    this._yamlEditor.focus();
  }

  protected async getConfigElement(): Promise<
    LovelaceGenericElementEditor | undefined
  > {
    return undefined;
  }

  protected async getConfigForm(): Promise<LovelaceConfigForm | undefined> {
    return undefined;
  }

  protected renderConfigElement(): TemplateResult {
    return html`${this._configElement}`;
  }

  private _renderSubElement() {
    return html`
      <hui-sub-element-editor
        .hass=${this.hass}
        .config=${this._subElementEditorConfig}
        @go-back=${this._goBack}
        @config-changed=${this._subElementChanged}
      >
      </hui-sub-element-editor>
    `;
  }

  private _subElementChanged(ev: CustomEvent): void {
    ev.stopPropagation();

    const value = ev.detail.config;

    this._subElementEditorConfig = {
      ...this._subElementEditorConfig!,
      elementConfig: value,
    };

    this._subElementEditorConfig.saveElementConfig?.(value);
  }

  private _goBack(ev): void {
    ev.stopPropagation();
    this._subElementEditorConfig = undefined;
  }

  private async _editSubElement(
    ev: HASSDomEvent<EditSubElementEvent>
  ): Promise<void> {
    ev.stopPropagation();

    await import("./hui-sub-element-editor");

    this._subElementEditorConfig = {
      type: ev.detail.type,
      elementConfig: ev.detail.config,
      context: ev.detail.context,
      saveElementConfig: ev.detail.saveConfig,
    };
  }

  private _renderLoading() {
    return html`
      <ha-fade-in .duration=${300} easing="ease-in">
        <div
          class="loading"
          role="progressbar"
          aria-label=${this._localize("ui.common.loading")}
        >
          <div class="loading-field">
            <ha-skeleton-text></ha-skeleton-text>
            <ha-skeleton class="input"></ha-skeleton>
          </div>
          <div class="loading-field">
            <ha-skeleton-text></ha-skeleton-text>
            <div class="boxes">
              <ha-skeleton class="box"></ha-skeleton>
              <ha-skeleton class="box"></ha-skeleton>
              <ha-skeleton class="box"></ha-skeleton>
            </div>
          </div>
        </div>
      </ha-fade-in>
    `;
  }

  protected render(): TemplateResult {
    return html`
      <div class="wrapper">
        ${
          this.GUImode
            ? html`
                <div
                  class="gui-editor"
                  @edit-sub-element=${this._editSubElement}
                >
                  ${skeletonOr(this._loading, this._renderLoading(), () =>
                    cache(
                      this._subElementEditorConfig
                        ? this._renderSubElement()
                        : this.renderConfigElement()
                    )
                  )}
                </div>
              `
            : html`
                <div class="yaml-editor">
                  <ha-yaml-editor
                    .defaultValue=${this._config}
                    .inDialog=${this.inDialog}
                    @value-changed=${this._handleYAMLChanged}
                    @keydown=${this._ignoreKeydown}
                    dir="ltr"
                  ></ha-yaml-editor>
                </div>
              `
        }
        ${
          this._guiSupported === false && this._loading === false
            ? html`
                <ha-alert
                  alert-type="info"
                  .title=${this._localize(
                    "ui.errors.config.visual_editor_not_supported"
                  )}
                >
                  ${this._localize(
                    "ui.errors.config.visual_editor_not_supported_reason_type"
                  )}
                  <br />
                  ${this._localize("ui.errors.config.edit_in_yaml_supported")}
                </ha-alert>
              `
            : nothing
        }
        ${
          this._errors?.length
            ? html`
                <ha-alert
                  alert-type="error"
                  .title=${this._localize(
                    "ui.errors.config.configuration_error"
                  )}
                >
                  <ul>
                    ${this._errors.map((error) => html`<li>${error}</li>`)}
                  </ul>
                </ha-alert>
              `
            : nothing
        }
        ${
          this.hasWarning
            ? html`
                <ha-alert
                  alert-type="warning"
                  .title=${this._localize(
                    "ui.errors.config.visual_editor_not_supported"
                  )}
                >
                  <ul>
                    ${this._warnings!.map((warning) => html`<li>${warning}</li>`)}
                  </ul>
                  ${this._localize("ui.errors.config.edit_in_yaml_supported")}
                </ha-alert>
              `
            : nothing
        }
      </div>
    `;
  }

  protected updated(changedProperties: PropertyValues<this>) {
    super.updated(changedProperties);

    if (this._configElement && changedProperties.has("hass")) {
      this._configElement.hass = this._legacyHassStates.apply(this.hass);
    }
    if (
      this._configElement &&
      "lovelace" in this._configElement &&
      changedProperties.has("lovelace")
    ) {
      this._configElement.lovelace = this.lovelace;
    }
    if (this._configElement && changedProperties.has("context")) {
      this._configElement.context = this.context;
    }
  }

  private _handleUIConfigChanged(ev: UIConfigChangedEvent<T>) {
    ev.stopPropagation();
    if (!this.GUImode) return;
    const config = ev.detail.config;
    Object.keys(config).forEach((key) => {
      if (config[key] === undefined) {
        delete config[key];
      }
    });
    this.value = config as unknown as T;
  }

  private _handleYAMLChanged(ev: CustomEvent) {
    ev.stopPropagation();
    if (ev.detail.isValid) {
      this._config = ev.detail.value;
      this._errors = undefined;
      this._yamlError = false;
    } else {
      this._yamlError = true;
    }
    this._setConfig();
  }

  protected async unloadConfigElement(): Promise<void> {
    this._legacyHassStates.setActive(false);
    this._configElement = undefined;
    this._guiSupported = undefined;
  }

  protected async loadConfigElement(): Promise<void> {
    if (this._configElement) {
      return;
    }

    this._loading = true;

    let configElement = await this.getConfigElement();

    if (!configElement) {
      const form = await this.getConfigForm();
      if (form) {
        await import("./config-elements/hui-form-editor");
        configElement = document.createElement("hui-form-editor");
        const { schema, assertConfig, computeLabel, computeHelper } = form;
        (configElement as HuiFormEditor).schema = schema;
        if (computeLabel) {
          (configElement as HuiFormEditor).computeLabel = computeLabel;
        }
        if (computeHelper) {
          (configElement as HuiFormEditor).computeHelper = computeHelper;
        }
        if (assertConfig) {
          (configElement as HuiFormEditor).assertConfig = assertConfig;
        }
      }
    }

    if (configElement) {
      this._legacyHassStates.setActive(
        hasCustomType([this.value as { type?: string } | undefined])
      );
      configElement.hass = this._legacyHassStates.apply(this.hass);
      if ("lovelace" in configElement) {
        configElement.lovelace = this.lovelace;
      }
      configElement.context = this.context;
      configElement.addEventListener("config-changed", (ev) =>
        this._handleUIConfigChanged(ev as UIConfigChangedEvent<T>)
      );
      this._guiSupported = true;
    } else {
      this._guiSupported = false;
    }

    this._configElement = configElement;
  }

  private async _updateConfigElement(): Promise<void> {
    if (!this.value) {
      return;
    }
    const loadNum = ++this._loadCount;
    try {
      this._errors = undefined;
      this._warnings = undefined;

      await this.loadConfigElement();

      if (this._configElement) {
        // Setup GUI editor and check that it can handle the current config
        try {
          this._configElement.setConfig(this.value);
        } catch (err: any) {
          const msgs = handleStructError(this._localize, err);
          throw new GUISupportError(
            "Config is not supported",
            msgs.warnings,
            msgs.errors
          );
        }
      } else {
        this._guiSupported = false;
        this.GUImode = false;
      }
    } catch (err: any) {
      if (loadNum !== this._loadCount) {
        return;
      }
      if (err instanceof GUISupportError) {
        this._warnings = err.warnings ?? [err.message];
        this._errors = err.errors || undefined;
      } else {
        this._errors = [err.message];
      }
      this.GUImode = false;
    } finally {
      if (loadNum === this._loadCount) {
        this._loading = false;
      }
    }
  }

  private _ignoreKeydown(ev: KeyboardEvent) {
    ev.stopPropagation();
  }

  static styles = css`
    :host {
      display: flex;
    }
    .wrapper {
      width: 100%;
    }
    .gui-editor,
    .yaml-editor {
      padding: 8px 0px;
    }
    ha-code-editor {
      --code-mirror-max-height: calc(100vh - 245px);
    }
    .loading {
      display: flex;
      flex-direction: column;
      gap: var(--ha-space-6);
    }
    .loading-field {
      display: flex;
      flex-direction: column;
      gap: var(--ha-space-2);
    }
    .loading ha-skeleton-text {
      --ha-skeleton-text-width: 120px;
    }
    .loading .input {
      height: 56px;
    }
    .loading .boxes {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: var(--ha-space-3);
    }
    .loading .box {
      height: 96px;
      --ha-skeleton-border-radius: var(
        --ha-card-border-radius,
        var(--ha-border-radius-lg)
      );
    }
  ` as CSSResultGroup;
}
