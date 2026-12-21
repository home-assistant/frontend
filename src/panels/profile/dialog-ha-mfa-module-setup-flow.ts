import type { ContextType } from "@lit/context";
import type { CSSResultGroup, PropertyValues } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { ifDefined } from "lit/directives/if-defined";
import { customElement, state } from "lit/decorators";
import "../../components/ha-button";
import "../../components/ha-dialog-footer";
import "../../components/ha-dialog";
import "../../components/ha-form/ha-form";
import type { HaFormSchema } from "../../components/ha-form/types";
import "../../components/ha-markdown";
import "../../components/ha-spinner";
import { consume } from "../../common/decorators/consume";
import { fireEvent } from "../../common/dom/fire_event";
import { autocompleteLoginFields } from "../../data/auth";
import { apiContext, internationalizationContext } from "../../data/context";
import type {
  DataEntryFlowStep,
  DataEntryFlowStepForm,
} from "../../data/data_entry_flow";
import { DirtyStateProviderMixin } from "../../mixins/dirty-state-provider-mixin";
import { haStyleDialog } from "../../resources/styles";
import type {
  HomeAssistantInternationalization,
  ValueChangedEvent,
} from "../../types";
import type { MfaModuleSetupFlowDialogParams } from "./show-ha-mfa-module-setup-flow-dialog";

let instance = 0;

@customElement("ha-mfa-module-setup-flow")
class HaMfaModuleSetupFlow extends DirtyStateProviderMixin<
  Record<string, unknown>
>()(LitElement) {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: HomeAssistantInternationalization;

  @consume({ context: apiContext, subscribe: true })
  private _api!: ContextType<typeof apiContext>;

  private _params?: MfaModuleSetupFlowDialogParams;

  @state() private _dialogClosedCallback?: (params: {
    flowFinished: boolean;
  }) => void;

  @state() private _instance?: number;

  @state() private _loading = false;

  @state() private _open = false;

  @state() private _stepData: any = {};

  @state() private _step?: DataEntryFlowStep;

  @state() private _errorMessage?: string;

  public showDialog(params: MfaModuleSetupFlowDialogParams) {
    this._params = params;
    this._instance = instance++;
    this._dialogClosedCallback = params.dialogClosedCallback;
    this._open = true;
  }

  protected willUpdate(changedProps: PropertyValues) {
    super.willUpdate(changedProps);
    if (
      changedProps.has("_instance") &&
      this._instance !== undefined &&
      this._params
    ) {
      this._fetchFirstStep(this._params, this._instance);
    }
  }

  private async _fetchFirstStep(
    { continueFlowId, mfaModuleId }: MfaModuleSetupFlowDialogParams,
    curInstance: number
  ) {
    const step = await (continueFlowId
      ? this._api.callWS({
          type: "auth/setup_mfa",
          flow_id: continueFlowId,
        })
      : this._api.callWS({
          type: "auth/setup_mfa",
          mfa_module_id: mfaModuleId,
        }));
    if (curInstance !== this._instance) return;

    this._processStep(step);
  }

  public closeDialog() {
    this._open = false;
  }

  private _dialogClosed() {
    fireEvent(this, "dialog-closed", { dialog: this.localName });
    if (this._step) {
      this._flowDone();
      return;
    }

    this._resetDialogState();
  }

  protected render() {
    if (this._instance === undefined) {
      return nothing;
    }
    return html`
      <ha-dialog
        .open=${this._open}
        .preventScrimClose=${this.isDirtyState}
        header-title=${this._computeStepTitle()}
        @closed=${this._dialogClosed}
      >
        <div>
          ${
            this._errorMessage
              ? html`<div class="error">${this._errorMessage}</div>`
              : ""
          }
          ${
            !this._step
              ? html`<div class="init-spinner">
                  <ha-spinner></ha-spinner>
                </div>`
              : html`${
                  this._step.type === "abort"
                    ? html` <ha-markdown
                        allow-svg
                        breaks
                        .content=${this._i18n.localize(
                          `component.auth.mfa_setup.${this._step.handler}.abort.${this._step.reason}`
                        )}
                      ></ha-markdown>`
                    : this._step.type === "create_entry"
                      ? html`<p>
                          ${this._i18n.localize(
                            "ui.panel.profile.mfa_setup.step_done",
                            { step: this._step.title || this._step.handler }
                          )}
                        </p>`
                      : this._step.type === "form"
                        ? html`<ha-markdown
                              allow-svg
                              breaks
                              .content=${this._i18n.localize(
                                `component.auth.mfa_setup.${
                                  this._step!.handler
                                }.step.${
                                  (this._step! as DataEntryFlowStepForm).step_id
                                }.description`,
                                this._step!.description_placeholders
                              )}
                            ></ha-markdown>
                            <ha-form
                              autofocus
                              .data=${this._stepData}
                              .schema=${autocompleteLoginFields(
                                this._step.data_schema
                              )}
                              .error=${this._step.errors}
                              .computeLabel=${this._computeLabel}
                              .computeError=${this._computeError}
                              @value-changed=${this._stepDataChanged}
                            ></ha-form>`
                        : ""
                }`
          }
        </div>
        <ha-dialog-footer slot="footer">
          <ha-button
            slot=${
              this._step?.type === "form" ? "secondaryAction" : "primaryAction"
            }
            appearance=${ifDefined(
              this._step?.type === "form" ? "plain" : undefined
            )}
            @click=${this.closeDialog}
            >${this._i18n.localize(
              ["abort", "create_entry"].includes(this._step?.type || "")
                ? "ui.panel.profile.mfa_setup.close"
                : "ui.common.cancel"
            )}</ha-button
          >
          ${
            this._step?.type === "form"
              ? html`<ha-button
                  slot="primaryAction"
                  .disabled=${this._isSubmitDisabled()}
                  @click=${this._submitStep}
                  >${this._i18n.localize(
                    "ui.panel.profile.mfa_setup.submit"
                  )}</ha-button
                >`
              : nothing
          }
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  static get styles(): CSSResultGroup {
    return [
      haStyleDialog,
      css`
        .error {
          color: red;
        }
        ha-markdown {
          --markdown-svg-background-color: white;
          --markdown-svg-color: black;
          display: block;
          margin: 0 auto;
        }
        ha-markdown a {
          color: var(--primary-color);
        }
        ha-markdown-element p {
          text-align: center;
        }
        ha-markdown-element svg {
          display: block;
          margin: 0 auto;
        }
        ha-markdown-element code {
          background-color: transparent;
        }
        ha-form {
          display: block;
          margin-top: var(--ha-space-4);
        }
        ha-markdown-element > *:last-child {
          margin-bottom: revert;
        }
        .init-spinner {
          padding: 10px 100px 34px;
          text-align: center;
        }
      `,
    ];
  }

  protected firstUpdated(changedProperties: PropertyValues<this>) {
    super.firstUpdated(changedProperties);
    this._i18n.loadBackendTranslation("mfa_setup", "auth");
    this.addEventListener("keypress", (ev) => {
      if (ev.key === "Enter") {
        this._submitStep();
      }
    });
  }

  private _stepDataChanged(ev: ValueChangedEvent<Record<string, unknown>>) {
    this._stepData = ev.detail.value;
    this._updateDirtyState(this._stepData);
  }

  private _submitStep() {
    if (this._isSubmitDisabled()) {
      return;
    }

    this._loading = true;
    this._errorMessage = undefined;

    const curInstance = this._instance;

    this._api
      .callWS({
        type: "auth/setup_mfa",
        flow_id: this._step!.flow_id,
        user_input: this._stepData,
      })
      .then(
        (step) => {
          if (curInstance !== this._instance) {
            return;
          }

          this._processStep(step);
          this._loading = false;
        },
        (err) => {
          this._errorMessage =
            (err && err.body && err.body.message) || "Unknown error occurred";
          this._loading = false;
        }
      );
  }

  private _isSubmitDisabled() {
    return this._loading || this._hasMissingRequiredFields();
  }

  private _hasMissingRequiredFields(
    schema: readonly HaFormSchema[] = this._step?.type === "form"
      ? this._step.data_schema
      : []
  ): boolean {
    for (const field of schema) {
      if ("schema" in field) {
        if (this._hasMissingRequiredFields(field.schema)) {
          return true;
        }
        continue;
      }

      if (!field.required) {
        continue;
      }

      if (
        field.default !== undefined ||
        field.description?.suggested_value !== undefined
      ) {
        continue;
      }

      if (this._isEmptyValue(this._stepData[field.name])) {
        return true;
      }
    }

    return false;
  }

  private _isEmptyValue(value: unknown): boolean {
    if (value === undefined || value === null) {
      return true;
    }

    if (typeof value === "string") {
      return value.trim() === "";
    }

    if (Array.isArray(value)) {
      return value.length === 0;
    }

    if (typeof value === "object") {
      return Object.keys(value as Record<string, unknown>).length === 0;
    }

    return false;
  }

  private _processStep(step) {
    if (!step.errors) step.errors = {};
    this._step = step;
    // We got a new form if there are no errors.
    if (Object.keys(step.errors).length === 0) {
      this._stepData = {};
      this._initDirtyTracking({ type: "shallow" }, {});
    }
  }

  private _flowDone() {
    const flowFinished = Boolean(
      this._step && ["create_entry", "abort"].includes(this._step.type)
    );

    this._dialogClosedCallback!({
      flowFinished,
    });
    this._resetDialogState();
  }

  private _resetDialogState() {
    this._errorMessage = undefined;
    this._step = undefined;
    this._stepData = {};
    this._dialogClosedCallback = undefined;
    this._params = undefined;
    this._instance = undefined;
  }

  private _computeStepTitle() {
    return this._step?.type === "abort"
      ? this._i18n.localize("ui.panel.profile.mfa_setup.title_aborted")
      : this._step?.type === "create_entry"
        ? this._i18n.localize("ui.panel.profile.mfa_setup.title_success")
        : this._step?.type === "form"
          ? this._i18n.localize(
              `component.auth.mfa_setup.${this._step.handler}.step.${this._step.step_id}.title`
            )
          : "";
  }

  private _computeLabel = (schema) =>
    this._i18n.localize(
      `component.auth.mfa_setup.${this._step!.handler}.step.${
        (this._step! as DataEntryFlowStepForm).step_id
      }.data.${schema.name}`
    ) || schema.name;

  private _computeError = (error) =>
    this._i18n.localize(
      `component.auth.mfa_setup.${this._step!.handler}.error.${error}`
    ) || error;
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-mfa-module-setup-flow": HaMfaModuleSetupFlow;
  }
}
