import type { ContextType } from "@lit/context";
import { mdiBugPlay, mdiDownload } from "@mdi/js";
import type { CSSResultGroup, PropertyValues, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { createRef, ref } from "lit/directives/ref";
import memoizeOne from "memoize-one";
import { consume } from "../../common/decorators/consume";
import { dynamicElement } from "../../common/dom/dynamic-element-directive";
import { fireEvent, type HASSDomEvent } from "../../common/dom/fire_event";
import { isNavigationClick } from "../../common/dom/is-navigation-click";
import { stopKeydownEnterSpacePropagation } from "../../common/dom/stop_propagation";
import "../../components/ha-alert";
import "../../components/ha-button";
import { computeInitialHaFormData } from "../../components/ha-form/compute-initial-ha-form-data";
import { getHiddenSchemaFields } from "../../components/ha-form/conditions";
import "../../components/ha-form/ha-form";
import type {
  HaFormSchema,
  HaFormSelector,
} from "../../components/ha-form/types";
import "../../components/ha-markdown";
import "../../components/ha-spinner";
import "../../components/ha-svg-icon";
import { autocompleteLoginFields } from "../../data/auth";
import {
  apiContext,
  configContext,
  internationalizationContext,
} from "../../data/context";
import {
  dirtyStateContext,
  type DirtyStateContext,
} from "../../data/context/dirty-state";
import type { DataEntryFlowStepForm } from "../../data/data_entry_flow";
import type { IntegrationLogInfo } from "../../data/integration";
import { LogSeverity, setIntegrationLogLevel } from "../../data/integration";
import {
  checkDebugLogDownloadAvailable,
  downloadIntegrationDebugLog,
} from "../../data/integration_debug_log";
import { previewModule } from "../../data/preview";
import { haStyle } from "../../resources/styles";
import type {
  HomeAssistantInternationalization,
  ValueChangedEvent,
} from "../../types";
import { showAlertDialog } from "../generic/show-dialog-box";
import type { FlowConfig } from "./show-dialog-data-entry-flow";
import { configFlowContentStyles } from "./styles";

@customElement("step-flow-form")
class StepFlowForm extends LitElement {
  @property({ attribute: false }) public flowConfig!: FlowConfig;

  @property({ type: Boolean }) public narrow = false;

  @property({ type: Boolean, attribute: "autofocus" }) public autoFocus = false;

  @property({ attribute: false }) public step!: DataEntryFlowStepForm;

  // The integration domain this flow belongs to. Unlike `step.handler`, this is
  // the domain even for options flows (where the handler is the config entry id).
  @property({ attribute: false }) public domain?: string;

  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  @consume({ context: configContext, subscribe: true })
  private _hassConfig!: ContextType<typeof configContext>;

  @state() private _loading = false;

  @state() private _stepData?: Record<string, any>;

  @state() private _previewErrors?: Record<string, string>;

  @state() private _submitErrors?: Record<string, string>;

  @state() private _errorMsg?: string;

  // Undefined until the current log level of the integration is known
  @state() private _debugLogging?: boolean;

  @state() private _debugLoggingChanging = false;

  // Set when downloading the log failed after debug logging was disabled
  @state() private _debugLogReady = false;

  @consume({ context: dirtyStateContext, subscribe: true })
  @state()
  private _dirtyState?: DirtyStateContext<Record<string, unknown>, "form">;

  private _errors?: Record<string, string>;

  private _formRef = createRef<HTMLElementTagNameMap["ha-form"]>();

  static shadowRootOptions: ShadowRootInit = {
    ...LitElement.shadowRootOptions,
    delegatesFocus: true,
  };

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener("keydown", this._handleKeyDown);
  }

  private handleReadOnlyFields = memoizeOne((schema) => {
    function handleReadOnlyField(field: HaFormSchema) {
      return {
        ...field,
        ...(Object.values((field as HaFormSelector)?.selector ?? {})[0]
          ?.read_only
          ? { disabled: true }
          : {}),
      };
    }
    return schema?.map((field: HaFormSchema) =>
      field.type === "expandable" && field.schema
        ? {
            ...field,
            schema: field.schema.map((sectionField) =>
              handleReadOnlyField(sectionField)
            ),
          }
        : handleReadOnlyField(field)
    );
  });

  protected render(): TemplateResult {
    const step = this.step;
    const stepData = this._stepDataProcessed;

    return html`
      <div class="content" @click=${this._clickHandler}>
        ${this.flowConfig.renderShowFormStepDescription(
          this._i18n.localize,
          this.step
        )}
        ${
          this._errorMsg
            ? html`<ha-alert alert-type="error">${this._errorMsg}</ha-alert>`
            : nothing
        }
        ${
          step.data_schema.length || this._errors
            ? html`<ha-form
                ${ref(this._formRef)}
                ?autofocus=${this.autoFocus}
                .narrow=${this.narrow}
                .data=${stepData}
                .disabled=${this._loading}
                @value-changed=${this._stepDataChanged}
                .schema=${autocompleteLoginFields(
                  this.handleReadOnlyFields(step.data_schema)
                )}
                .error=${this._errors}
                .computeLabel=${this._labelCallback}
                .computeHelper=${this._helperCallback}
                .computeError=${this._errorCallback}
                .localizeValue=${this._localizeValueCallback}
                .context=${{ handler: step.handler, domain: this.domain }}
              ></ha-form>`
            : nothing
        }
        ${this._renderDebugLogging()}
      </div>
      ${
        step.preview
          ? html`<div class="preview" @set-flow-errors=${this._setError}>
              <h3>
                ${this._i18n.localize(
                  "ui.panel.config.integrations.config_flow.preview"
                )}:
              </h3>
              ${dynamicElement(`flow-preview-${previewModule(step.preview)}`, {
                domain: step.preview,
                flowType: this.flowConfig.flowType,
                handler: step.handler,
                stepId: step.step_id,
                flowId: step.flow_id,
                stepData,
              })}
            </div>`
          : nothing
      }
    `;
  }

  // A base error is a failure of the setup itself, like a device that cannot
  // be reached, where debug logs can show the cause. Field errors are not.
  private get _offerDebugLogging(): boolean {
    return (
      this.flowConfig.flowType === "config_flow" &&
      !!this.domain &&
      !!this.step.errors?.base
    );
  }

  private _renderDebugLogging() {
    if (!this._offerDebugLogging || this._debugLogging === undefined) {
      return nothing;
    }
    if (!this._debugLogging && this._debugLogReady) {
      return html`<ha-alert
        alert-type="info"
        class="debug-logging"
        dismissable
        .title=${this._i18n.localize(
          "ui.panel.config.integrations.config_entry.debug_log_ready"
        )}
        @alert-dismissed-clicked=${this._dismissDebugLogReady}
        @keydown=${stopKeydownEnterSpacePropagation}
      >
        ${this._i18n.localize(
          "ui.panel.config.integrations.config_entry.debug_log_ready_description"
        )}
        <div class="debug-log-download">
          <ha-button
            size="s"
            appearance="filled"
            .loading=${this._debugLoggingChanging}
            @click=${this._retryDownloadDebugLog}
          >
            <ha-svg-icon slot="start" .path=${mdiDownload}></ha-svg-icon>
            ${this._i18n.localize("ui.common.download")}
          </ha-button>
        </div>
      </ha-alert>`;
    }
    if (!this._debugLogging) {
      return html`<ha-alert
        alert-type="info"
        class="debug-logging"
        @keydown=${stopKeydownEnterSpacePropagation}
      >
        ${this._i18n.localize(
          "ui.panel.config.integrations.config_flow.debug_logging_suggestion"
        )}
        <ha-button
          slot="action"
          size="s"
          .loading=${this._debugLoggingChanging}
          @click=${this._enableDebugLogging}
        >
          ${this._i18n.localize("ui.common.enable")}
        </ha-button>
      </ha-alert>`;
    }
    return html`<ha-alert
      alert-type="warning"
      class="debug-logging"
      .narrow=${this.narrow}
      .title=${this._i18n.localize(
        "ui.panel.config.integrations.config_entry.debug_logging_enabled"
      )}
      @keydown=${stopKeydownEnterSpacePropagation}
    >
      <ha-svg-icon slot="icon" .path=${mdiBugPlay}></ha-svg-icon>
      ${this._i18n.localize(
        "ui.panel.config.integrations.config_flow.debug_logging_on"
      )}
      <ha-button
        slot="action"
        size="s"
        variant="warning"
        appearance="filled"
        .loading=${this._debugLoggingChanging}
        @click=${this._disableAndDownloadDebugLog}
      >
        ${this._i18n.localize(
          "ui.panel.config.integrations.config_flow.disable_and_download_log"
        )}
      </ha-button>
    </ha-alert>`;
  }

  private async _fetchDebugLogging() {
    try {
      const logInfos = await this._api.callWS<IntegrationLogInfo[]>({
        type: "logger/log_info",
      });
      this._debugLogging = logInfos.some(
        (logInfo) =>
          logInfo.domain === this.domain && logInfo.level === LogSeverity.DEBUG
      );
    } catch (_err) {
      // Without the current level, the suggestion is not shown
    }
  }

  private async _enableDebugLogging() {
    this._debugLoggingChanging = true;
    try {
      await setIntegrationLogLevel(
        this._api.callWS,
        this.domain!,
        LogSeverity[LogSeverity.DEBUG],
        "once"
      );
      this._debugLogging = true;
      this._debugLogReady = false;
    } catch (err: unknown) {
      this._showDebugLoggingError(
        "ui.panel.config.integrations.config_flow.error_debug_logging",
        err
      );
    } finally {
      this._debugLoggingChanging = false;
    }
  }

  private async _disableAndDownloadDebugLog() {
    const domain = this.domain!;
    this._debugLoggingChanging = true;
    try {
      try {
        await setIntegrationLogLevel(
          this._api.callWS,
          domain,
          LogSeverity[LogSeverity.NOTSET],
          "once"
        );
      } catch (err: unknown) {
        this._showDebugLoggingError(
          "ui.panel.config.integrations.config_flow.error_debug_logging",
          err
        );
        return;
      }
      this._debugLogging = false;
      if (
        checkDebugLogDownloadAvailable(
          this,
          this._i18n.localize,
          this._hassConfig.config
        )
      ) {
        await this._downloadDebugLog(domain);
      }
    } finally {
      this._debugLoggingChanging = false;
    }
  }

  private async _retryDownloadDebugLog() {
    this._debugLoggingChanging = true;
    try {
      await this._downloadDebugLog(this.domain!);
    } finally {
      this._debugLoggingChanging = false;
    }
  }

  // On failure, keeps a download action so the log can be fetched again
  private async _downloadDebugLog(domain: string) {
    try {
      await downloadIntegrationDebugLog(
        this._api.callWS,
        this._hassConfig.config,
        domain
      );
      this._debugLogReady = false;
    } catch (err: unknown) {
      this._debugLogReady = true;
      this._showDebugLoggingError(
        "ui.panel.config.integrations.config_flow.error_downloading_debug_log",
        err
      );
    }
  }

  private _dismissDebugLogReady() {
    this._debugLogReady = false;
  }

  private _showDebugLoggingError(
    key:
      | "ui.panel.config.integrations.config_flow.error_debug_logging"
      | "ui.panel.config.integrations.config_flow.error_downloading_debug_log",
    err: unknown
  ) {
    showAlertDialog(this, {
      text: this._i18n.localize(key, {
        error:
          (err as { message?: string })?.message ??
          this._i18n.localize("ui.common.unknown_error"),
      }),
    });
  }

  private _setError(ev: HASSDomEvent<DataEntryFlowStepForm["errors"]>) {
    this._previewErrors = ev.detail ?? undefined;
  }

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    this.addEventListener("keydown", this._handleKeyDown);
    this._dirtyState?.setState(this._stepDataProcessed, "form");
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);
    if (changedProps.has("_loading")) {
      fireEvent(this, "flow-step-footer-state-changed", {
        loading: this._loading,
      });
    }
  }

  public override focus(_options?: FocusOptions): void {
    this._formRef.value?.focus();
  }

  protected willUpdate(changedProps: PropertyValues): void {
    super.willUpdate(changedProps);
    if (changedProps.has("step") && this.step?.preview) {
      import(`./previews/flow-preview-${previewModule(this.step.preview)}`);
    }
    if (changedProps.has("step") && this._offerDebugLogging) {
      this._fetchDebugLogging();
    }

    if (
      changedProps.has("step") ||
      changedProps.has("_previewErrors") ||
      changedProps.has("_submitErrors")
    ) {
      this._errors =
        this.step.errors || this._previewErrors || this._submitErrors
          ? {
              ...this.step.errors,
              ...this._previewErrors,
              ...this._submitErrors,
            }
          : undefined;
    }
  }

  private _clickHandler(ev: MouseEvent) {
    if (isNavigationClick(ev, false)) {
      fireEvent(this, "flow-update", {
        step: undefined,
      });
    }
  }

  private _handleKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === "Enter") {
      this._submitStep();
    }
  };

  private get _stepDataProcessed() {
    if (this._stepData !== undefined) {
      return this._stepData;
    }

    this._stepData = computeInitialHaFormData(this.step.data_schema);
    return this._stepData;
  }

  private async _submitStep(): Promise<void> {
    const stepData = this._stepData || {};

    const checkAllRequiredFields = (
      schema: readonly HaFormSchema[],
      data: Record<string, any>
    ) => {
      const hidden = getHiddenSchemaFields(schema, data);
      return schema.every(
        (field) =>
          hidden.has(field.name) ||
          ((!field.required || !["", undefined].includes(data[field.name])) &&
            (field.type !== "expandable" ||
              (!field.required && data[field.name] === undefined) ||
              checkAllRequiredFields(field.schema, data[field.name])))
      );
    };

    const allRequiredInfoFilledIn =
      stepData === undefined
        ? // If no data filled in, just check that any field is required
          this.step.data_schema.find((field) => field.required) === undefined
        : // If data is filled in, make sure all required fields are
          checkAllRequiredFields(this.step.data_schema, stepData);

    if (!allRequiredInfoFilledIn) {
      this._errorMsg = this._i18n.localize(
        "ui.panel.config.integrations.config_flow.not_all_required_fields"
      );
      return;
    }

    this._loading = true;
    this._errorMsg = undefined;
    this._submitErrors = undefined;

    const flowId = this.step.flow_id;

    const hiddenFields = getHiddenSchemaFields(this.step.data_schema, stepData);

    const toSendData: Record<string, unknown> = {};
    Object.keys(stepData).forEach((key) => {
      if (hiddenFields.has(key)) {
        // Hidden fields are not part of the submitted config
        return;
      }
      const value = stepData[key];
      const isEmpty = [undefined, ""].includes(value);
      const field = this.step.data_schema?.find((f) => f.name === key);
      const selector = (field as HaFormSelector)?.selector ?? {};
      const read_only = (
        Object.values(selector)[0] as { read_only?: boolean } | null | undefined
      )?.read_only;
      if (!isEmpty && !read_only) {
        toSendData[key] = value;
      }
    });

    try {
      const step = await this.flowConfig.handleFlowStep(
        this._api.callApi,
        this._i18n.loadBackendTranslation,
        this.step.flow_id,
        toSendData
      );

      // make sure we're still showing the same step as when we
      // fired off request.
      if (!this.step || flowId !== this.step.flow_id) {
        return;
      }

      this._previewErrors = undefined;
      fireEvent(this, "flow-update", {
        step,
      });
    } catch (err: any) {
      if (err && err.body) {
        if (err.body.message) {
          this._errorMsg = err.body.message;
        }
        if (err.body.errors) {
          this._submitErrors = err.body.errors;
        }
        if (!err.body.message && !err.body.errors) {
          this._errorMsg = "Unknown error occurred";
        }
      } else {
        this._errorMsg = "Unknown error occurred";
      }
    } finally {
      this._loading = false;
    }
  }

  public submit(): Promise<void> {
    return this._submitStep();
  }

  private _stepDataChanged(
    ev: ValueChangedEvent<Record<string, unknown>>
  ): void {
    this._stepData = ev.detail.value;
    this._dirtyState?.setState(this._stepData, "form");
  }

  private _labelCallback = (field: HaFormSchema, _data, options): string =>
    this.flowConfig.renderShowFormStepFieldLabel(
      this._i18n.localize,
      this.step,
      field,
      options
    );

  private _helperCallback = (
    field: HaFormSchema,
    options
  ): string | TemplateResult =>
    this.flowConfig.renderShowFormStepFieldHelper(
      this._i18n.localize,
      this.step,
      field,
      options
    );

  private _errorCallback = (error: string) =>
    this.flowConfig.renderShowFormStepFieldError(
      this._i18n.localize,
      this.step,
      error
    );

  private _localizeValueCallback = (
    key: string,
    values?: Record<string, string>
  ) =>
    this.flowConfig.renderShowFormStepFieldLocalizeValue(
      this._i18n.localize,
      this.step,
      key,
      values
    );

  static get styles(): CSSResultGroup {
    return [
      haStyle,
      configFlowContentStyles,
      css`
        .error {
          color: red;
        }

        ha-alert,
        ha-form {
          margin-top: var(--ha-space-6);
          display: block;
        }

        ha-alert.debug-logging ha-button::part(label) {
          white-space: nowrap;
        }
        .debug-log-download {
          margin-top: var(--ha-space-2);
        }
      `,
    ];
  }
}

declare global {
  interface HASSDomEvents {
    "set-flow-errors": { errors: DataEntryFlowStepForm["errors"] };
  }
  interface HTMLElementTagNameMap {
    "step-flow-form": StepFlowForm;
  }
}
