import type { ContextType } from "@lit/context";
import type { HassEntityState } from "home-assistant-js-websocket";
import type {
  CSSResult,
  LitElement,
  PropertyValues,
  TemplateResult,
} from "lit";
import { css, html } from "lit";
import { property, query, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import { consumeEntityState } from "../../../common/decorators/consume-context-entry";
import { goBack, navigate } from "../../../common/navigate";
import { debounce } from "../../../common/util/debounce";
import { afterNextRender } from "../../../common/util/render-status";
import "../../../components/animation/ha-fade-in";
import "../../../components/ha-spinner"; // used by renderLoading() provided to both editors
import type { AutomationMigrationReport } from "../../../data/automation";
import {
  parseConfigSaveError,
  validateConfigErrors,
  type ConfigValidationError,
  type ValidationSectionKeys,
} from "../../../data/config";
import {
  apiContext,
  fireRelatedContext,
  fullEntitiesContext,
  internationalizationContext,
  servicesContext,
} from "../../../data/context";
import { UNAVAILABLE } from "../../../data/entity/entity";
import type { EntityRegistryEntry } from "../../../data/entity/entity_registry";
import {
  showAlertDialog,
  showConfirmationDialog,
} from "../../../dialogs/generic/show-dialog-box";
import { showMoreInfoDialog } from "../../../dialogs/more-info/show-ha-more-info-dialog";
import { DirtyStateProviderMixin } from "../../../mixins/dirty-state-provider-mixin";
import type { Constructor, HomeAssistant, Route } from "../../../types";
import { showToast } from "../../../util/toast";
import {
  BLUEPRINT_PATH,
  errorMessage,
  errorsEqual,
  mapErrorsToConfig,
  NO_ERRORS,
  rowPathsShifted,
} from "./automation-errors";
import { missingActionFieldErrors } from "./automation-missing-fields";
import { renderErrorsAlert } from "./automation-error-templates";
import type { EntityRegistryUpdate } from "./automation-save-dialog/show-dialog-automation-save";
import { showEditorToast } from "./editor-toast";

const CONFIG_ERRORS_TOAST_ID = "config-errors";

const REVALIDATE_DELAY = 500;

interface ErrorsEditorElement extends HTMLElement {
  revealErrors(): Promise<void>;
}

/** Minimum config shape shared by both AutomationConfig and ScriptConfig. */
interface BaseEditorConfig {
  alias?: string;
}

/** Shared CSS styles for both automation and script editors. */
export const automationScriptEditorStyles: CSSResult = css`
  :host {
    --ha-automation-editor-max-width: var(--ha-automation-editor-width, 1540px);
  }
  ha-fade-in {
    display: flex;
    justify-content: center;
    align-items: center;
    height: 100%;
  }
  .yaml-mode {
    height: 100%;
    display: flex;
    flex-direction: column;
    padding-bottom: 0;
  }
  ha-yaml-editor {
    flex-grow: 1;
    --actions-border-radius: var(--ha-border-radius-square);
    --code-mirror-height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  p {
    margin-bottom: 0;
  }
  ha-button[slot="fab"] {
    position: fixed;
    right: calc(16px + var(--safe-area-inset-right, 0px));
    bottom: calc(-80px - var(--safe-area-inset-bottom));
    transition: bottom 0.3s;
    --ha-button-box-shadow: var(--ha-box-shadow-l);
  }
  ha-button[slot="fab"].dirty {
    bottom: calc(16px + var(--safe-area-inset-bottom, 0px));
  }
  ha-tooltip ha-svg-icon {
    width: 12px;
  }
  ha-tooltip .shortcut {
    direction: ltr;
    display: inline-flex;
    flex-direction: row;
    align-items: center;
    gap: 2px;
  }
`;

export interface EditorDomainHooks<TConfig> {
  fetchFileConfig(
    callApi: HomeAssistant["callApi"],
    id: string
  ): Promise<TConfig>;
  normalizeConfig(raw: TConfig, report?: AutomationMigrationReport): TConfig;
  /** The parts of the config `validate_config` checks, none for blueprints. */
  validationSections(
    config: TConfig
  ): Partial<Record<"triggers" | "conditions" | "actions", unknown>>;
  validationSectionKeys?: ValidationSectionKeys;
  domain: "automation" | "script";
}

interface AutomationEditorConfig<TConfig> {
  config: TConfig;
  entityRegistryUpdate?: EntityRegistryUpdate;
}

export const AutomationScriptEditorMixin = <TConfig extends BaseEditorConfig>(
  superClass: Constructor<LitElement>
) => {
  class AutomationScriptEditorClass extends DirtyStateProviderMixin<
    AutomationEditorConfig<TConfig>
  >()(superClass) {
    @state()
    @consume({ context: internationalizationContext, subscribe: true })
    protected i18n!: ContextType<typeof internationalizationContext>;

    @consume({ context: apiContext, subscribe: true })
    protected api!: ContextType<typeof apiContext>;

    @consume({ context: servicesContext, subscribe: true })
    private _actionServices?: ContextType<typeof servicesContext>;

    @property({ attribute: "is-wide", type: Boolean }) public isWide = false;

    @property({ type: Boolean }) public narrow = false;

    @property({ attribute: false }) public route!: Route;

    @property({ attribute: false }) public entityId: string | null = null;

    @state()
    @consume({ context: fullEntitiesContext, subscribe: true })
    entityRegistry?: EntityRegistryEntry[];

    @state() protected yamlErrors?: string;

    @state() protected currentEntityId?: string;

    @state()
    @consumeEntityState({ entityIdPath: ["currentEntityId"] })
    protected currentStateObj?: HassEntityState | null;

    @state() protected mode: "gui" | "yaml" = "gui";

    @state() protected readOnly = false;

    @state() protected saving = false;

    @state() protected deprecatedConfigMigrated = false;

    @state() protected configErrors: ConfigValidationError[] = NO_ERRORS;

    @state() protected config?: TConfig;

    @state() protected blueprintConfig?: TConfig;

    @state()
    @consume({
      context: fullEntitiesContext,
      subscribe: true,
      transform: function (this: AutomationScriptEditorClass, value) {
        return value?.find(
          ({ entity_id }) => entity_id === this.currentEntityId
        );
      },
      watch: ["currentEntityId"],
    })
    protected registryEntry?: EntityRegistryEntry;

    protected entityRegistryUpdate?: EntityRegistryUpdate;

    protected domainHooks!: EditorDomainHooks<TConfig>;

    protected get dashboardPath(): string {
      return `/config/${this.domainHooks.domain}/dashboard`;
    }

    protected entityRegCreated?: (
      value: PromiseLike<EntityRegistryEntry> | EntityRegistryEntry
    ) => void;

    private _relatedContextAreaId?: string;

    @query("manual-automation-editor, manual-script-editor")
    private _errorsEditor?: ErrorsEditorElement;

    // Validation responses of an older run are dropped
    private _validationRun = 0;

    // Errors may be hidden for a moment while core checks moved rows, the
    // editor keeps revalidating until they are fixed or saved
    private _errorsActive = false;

    protected willUpdate(changedProps: PropertyValues): void {
      super.willUpdate(changedProps);
      if (
        changedProps.has("currentEntityId") ||
        changedProps.has("entityRegistry")
      ) {
        this._setRelatedContext();
      }
      // Errors set in the same update already belong to the current config
      if (
        changedProps.has("config") &&
        !changedProps.has("configErrors") &&
        this._errorsActive
      ) {
        // The YAML editor lists errors with their paths, it has no rows
        if (
          this.mode === "gui" &&
          rowPathsShifted(changedProps.get("config"), this.config)
        ) {
          // Until core checks the new paths, errors would show on wrong rows
          const kept = this.config
            ? this._unvalidatedErrors(this.config, this.configErrors)
            : NO_ERRORS;
          if (!errorsEqual(kept, this.configErrors)) {
            this.configErrors = kept.length ? kept : NO_ERRORS;
          }
          this._validateConfig();
        } else {
          this._revalidate();
        }
      }
    }

    public disconnectedCallback() {
      super.disconnectedCallback();
      // Pending validations must not touch errors or the toast anymore
      this._validationRun++;
      this._revalidate.cancel();
      this._closeErrorsToast();
    }

    /** Shows the errors of saving `submitted`, the config sent to core. */
    protected async showSaveErrors(err: unknown, submitted: TConfig) {
      const { message, errors } = parseConfigSaveError(err);
      if (!errors.length) {
        this._showSaveFailedToast(message);
        return;
      }
      this._validationRun++;
      const submittedErrors = mapErrorsToConfig(submitted, errors);
      // Rows moved while saving are checked again before showing their errors
      this._setConfigErrors(
        rowPathsShifted(submitted, this.config)
          ? this._unvalidatedErrors(submitted, submittedErrors)
          : submittedErrors
      );
      // Shown before revalidating, so a later save that succeeds closes it
      this._showSaveFailedToast(
        errors.length === 1
          ? errorMessage(this.i18n.localize, errors[0])
          : this.i18n.localize(
              "ui.panel.config.automation.editor.errors.problems_found",
              { count: errors.length }
            )
      );
      if (submitted !== this.config) {
        await this._validateConfig();
      }
      await this._revealErrors();
    }

    /**
     * Core saves actions without their required fields, and only logs an error
     * when they run. Marks those fields after saving, the config stays saved.
     */
    protected async showMissingFields(config: TConfig) {
      const errors = this._missingFieldErrors(config);
      if (!errors.length || config !== this.config) {
        return;
      }
      this._validationRun++;
      this._setConfigErrors(errors);
      showEditorToast(this, {
        id: CONFIG_ERRORS_TOAST_ID,
        message:
          errors.length === 1
            ? errorMessage(
                this.i18n.localize,
                errors[0],
                String(errors[0].path[errors[0].path.length - 1])
              )
            : this.i18n.localize(
                "ui.panel.config.automation.editor.errors.problems_found",
                { count: errors.length }
              ),
      });
      await this._revealErrors();
    }

    private _missingFieldErrors(config: TConfig): ConfigValidationError[] {
      const { actions } = this.domainHooks.validationSections(config);
      return this._actionServices && actions
        ? missingActionFieldErrors(this._actionServices, actions, [
            this.domainHooks.validationSectionKeys?.actions ?? "actions",
          ])
        : NO_ERRORS;
    }

    protected async checkValidation() {
      if (!this.currentEntityId || !this.config) {
        return;
      }
      if (this.currentStateObj?.state !== UNAVAILABLE) {
        return;
      }
      const config = this.config;
      const sections = this.domainHooks.validationSections(config);
      if (!Object.keys(sections).length) {
        return;
      }
      const run = ++this._validationRun;
      let errors: ConfigValidationError[];
      try {
        errors = await validateConfigErrors(
          this.api.callWS,
          sections,
          this.domainHooks.validationSectionKeys
        );
      } catch (_err: unknown) {
        // The unavailable alert still shows, only the rows stay unmarked
        return;
      }
      if (run !== this._validationRun || !errors.length) {
        return;
      }
      const mapped = mapErrorsToConfig(config, errors);
      if (config === this.config) {
        this._setConfigErrors(mapped);
        return;
      }
      // The editor changed the config meanwhile, e.g. when it turned a
      // condition written as a string into an object
      this._setConfigErrors(
        rowPathsShifted(config, this.config) ? NO_ERRORS : mapped
      );
      await this._validateConfig();
    }

    private _setConfigErrors(errors: ConfigValidationError[]) {
      this._errorsActive = true;
      if (!errorsEqual(errors, this.configErrors)) {
        this.configErrors = errors.length ? errors : NO_ERRORS;
      }
    }

    /** Errors revalidating doesn't update, like an invalid mode from saving. */
    private _unvalidatedErrors(
      config: TConfig,
      errors: ConfigValidationError[]
    ): ConfigValidationError[] {
      const sectionKeys = this.domainHooks.validationSectionKeys ?? {};
      const sections = Object.entries(
        this.domainHooks.validationSections(config)
      ).map(([key, value]) => ({ key: sectionKeys[key] ?? key, value }));
      return errors.filter((error) => {
        const section = sections.find(({ key }) => key === error.path[0]);
        // Core skips missing sections, so errors about one stay, but errors
        // of its removed rows go
        return (
          !section || (section.value === undefined && error.path.length === 1)
        );
      });
    }

    private async _revealErrors() {
      await this.updateComplete;
      if (this.mode === "gui") {
        await this._errorsEditor?.revealErrors();
      }
    }

    /** All errors, for the editors that have no rows to show them on. */
    protected renderConfigErrorsAlert() {
      return renderErrorsAlert(
        this.i18n.localize,
        this.configErrors,
        BLUEPRINT_PATH
      );
    }

    private _showSaveFailedToast(problems: string) {
      showEditorToast(this, {
        id: CONFIG_ERRORS_TOAST_ID,
        message: this.i18n.localize(
          "ui.panel.config.automation.editor.errors.save_failed",
          { problems }
        ),
      });
    }

    private _closeErrorsToast() {
      // A removed editor can't reach the toast manager by bubbling
      const host = this.isConnected
        ? this
        : document.querySelector<HTMLElement>("home-assistant");
      if (!host) {
        return;
      }
      showToast(host, {
        id: CONFIG_ERRORS_TOAST_ID,
        message: "",
        duration: 0,
      });
    }

    // While errors are shown, fixed problems clear and new ones show while
    // editing. Errors outside the validated sections, like an invalid mode,
    // wait for the next save.
    private _revalidate = debounce(() => {
      this._validateConfig();
    }, REVALIDATE_DELAY);

    /** Validates the sections of the current config. */
    private async _validateConfig() {
      this._revalidate.cancel();
      const config = this.config;
      if (!config || !this._errorsActive) {
        return;
      }
      const sections = this.domainHooks.validationSections(config);
      // Blueprint inputs can't be validated on their own, so their errors
      // only last until the next edit
      if (!Object.keys(sections).length) {
        this.clearConfigErrors();
        return;
      }
      const sectionKeys = this.domainHooks.validationSectionKeys ?? {};
      const run = ++this._validationRun;
      let sectionErrors: ConfigValidationError[];
      try {
        sectionErrors = await validateConfigErrors(
          this.api.callWS,
          sections,
          sectionKeys
        );
      } catch (_err: unknown) {
        return;
      }
      if (run !== this._validationRun || config !== this.config) {
        return;
      }
      const errors = [
        ...this._unvalidatedErrors(config, this.configErrors),
        ...mapErrorsToConfig(config, sectionErrors),
        ...this._missingFieldErrors(config),
      ];
      if (!errors.length) {
        this.clearConfigErrors();
        return;
      }
      this._setConfigErrors(errors);
    }

    protected clearConfigErrors() {
      this._errorsActive = false;
      this._validationRun++;
      this._revalidate.cancel();
      this.configErrors = NO_ERRORS;
      this._closeErrorsToast();
    }

    private _setRelatedContext(): void {
      const areaId = this.currentEntityId
        ? this.entityRegistry?.find(
            ({ entity_id }) => entity_id === this.currentEntityId
          )?.area_id || undefined
        : undefined;

      if (areaId === this._relatedContextAreaId) {
        return;
      }

      this._relatedContextAreaId = areaId;
      fireRelatedContext(
        this,
        areaId
          ? {
              itemType: "area",
              itemId: areaId,
            }
          : undefined
      );
    }

    protected renderLoading(): TemplateResult {
      return html`
        <ha-fade-in .delay=${500}>
          <ha-spinner size="large"></ha-spinner>
        </ha-fade-in>
      `;
    }

    protected showSettings() {
      showMoreInfoDialog(this, {
        entityId: this.currentEntityId!,
        view: "settings",
      });
    }

    protected async switchUiMode() {
      if (this.yamlErrors) {
        const result = await showConfirmationDialog(this, {
          text: html`${this.i18n.localize(
              "ui.panel.config.automation.editor.switch_ui_yaml_error"
            )}<br /><br />${this.yamlErrors}`,
          confirmText: this.i18n.localize("ui.common.continue"),
          destructive: true,
          dismissText: this.i18n.localize("ui.common.cancel"),
        });
        if (!result) {
          return;
        }
      }
      this.yamlErrors = undefined;
      this.mode = "gui";
    }

    protected switchYamlMode() {
      this.mode = "yaml";
    }

    protected takeControlSave() {
      this.readOnly = false;
      // Force dirty: set baseline to null so current config always differs
      this._initDirtyTracking(
        { type: "deep", compareKeyOrder: true },
        {
          config: null as unknown as TConfig,
          entityRegistryUpdate: this.entityRegistryUpdate,
        }
      );
      this._updateDirtyState({
        config: this.config!,
        entityRegistryUpdate: this.entityRegistryUpdate,
      });
      this.blueprintConfig = undefined;
    }

    protected revertBlueprint() {
      this.config = this.blueprintConfig;
      if (this.mode === "yaml") {
        this.renderRoot.querySelector("ha-yaml-editor")?.setValue(this.config);
      }
      this.blueprintConfig = undefined;
      this.readOnly = false;
    }

    protected backTapped = async () => {
      const result = await this.confirmUnsavedChanged();
      if (result) {
        afterNextRender(() => goBack(this.dashboardPath));
      }
    };

    protected async promptDiscardChanges() {
      return this.confirmUnsavedChanged(false);
    }

    /**
     * Asks whether unsaved changes should be discarded.
     * Subclasses must override this to show a confirmation dialog.
     * @param addHistory false while a navigation is already in flight.
     * @returns true to proceed (discard/save changes), false to cancel.
     */
    protected confirmUnsavedChanged(_addHistory = true): Promise<boolean> {
      return Promise.resolve(true);
    }

    protected async loadConfig(id: string) {
      const hooks = this.domainHooks;
      const domain = hooks.domain;
      this.clearConfigErrors();
      try {
        const config = await hooks.fetchFileConfig(this.api.callApi, id);
        if (!this.isConnected) {
          return;
        }
        this.readOnly = false;
        const report: AutomationMigrationReport = { deprecated: false };
        this.config = hooks.normalizeConfig(config, report);
        // The config is loaded as its migrated (clean) version, so it never
        // looks dirty. Surface an alert offering to save when deprecated
        // options were migrated.
        this.deprecatedConfigMigrated = report.deprecated;
        this._initDirtyTracking(
          { type: "deep", compareKeyOrder: true },
          {
            config: this.config,
            entityRegistryUpdate: this.entityRegistryUpdate,
          }
        );
        this.checkValidation();
      } catch (err: any) {
        if (!this.isConnected) {
          return;
        }
        if (err.status_code !== 404) {
          const alertText =
            err.body?.message || err.body || err.error || "Unknown error";
          await showAlertDialog(this, {
            title: this.i18n.localize(
              `ui.panel.config.${domain}.editor.load_error_unknown`,
              { err_no: err.status_code ?? "unknown" }
            ),
            text: html`<pre>${alertText}</pre>`,
          });
          goBack(this.dashboardPath);
          return;
        }
        const entity = this.entityRegistry?.find(
          (ent) => ent.platform === domain && ent.unique_id === id
        );
        if (entity) {
          navigate(`/config/${domain}/show/${entity.entity_id}`, {
            replace: true,
          });
          return;
        }
        await showAlertDialog(this, {
          text: this.i18n.localize(
            `ui.panel.config.${domain}.editor.load_error_not_editable`
          ),
        });
        goBack(this.dashboardPath);
      }
    }
  }
  return AutomationScriptEditorClass;
};
