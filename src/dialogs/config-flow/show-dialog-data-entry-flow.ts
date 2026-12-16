import type { TemplateResult } from "lit";
import { fireEvent } from "../../common/dom/fire_event";
import type { HaFormSchema } from "../../components/ha-form/types";
import type {
  DataEntryFlowStep,
  DataEntryFlowStepAbort,
  DataEntryFlowStepCreateEntry,
  DataEntryFlowStepExternal,
  DataEntryFlowStepForm,
  DataEntryFlowStepMenu,
  DataEntryFlowStepProgress,
  FlowType,
} from "../../data/data_entry_flow";
import type { IntegrationManifest } from "../../data/integration";
import type { LocalizeFunc } from "../../common/translations/localize";
import type {
  HomeAssistantApi,
  HomeAssistantInternationalization,
} from "../../types";

type CallApi = HomeAssistantApi["callApi"];

type LoadBackendTranslation =
  HomeAssistantInternationalization["loadBackendTranslation"];

type LoadFragmentTranslation =
  HomeAssistantInternationalization["loadFragmentTranslation"];

export interface FlowConfig {
  flowType: FlowType;

  showDevices: boolean;

  createFlow(
    callApi: CallApi,
    loadBackendTranslation: LoadBackendTranslation,
    loadFragmentTranslation: LoadFragmentTranslation,
    handler: string
  ): Promise<DataEntryFlowStep>;

  fetchFlow(
    callApi: CallApi,
    loadBackendTranslation: LoadBackendTranslation,
    loadFragmentTranslation: LoadFragmentTranslation,
    flowId: string
  ): Promise<DataEntryFlowStep>;

  handleFlowStep(
    callApi: CallApi,
    loadBackendTranslation: LoadBackendTranslation,
    flowId: string,
    data: Record<string, any>
  ): Promise<DataEntryFlowStep>;

  deleteFlow(callApi: CallApi, flowId: string): Promise<unknown>;

  renderAbortHeader?(
    localize: LocalizeFunc,
    step: DataEntryFlowStepAbort
  ): string;

  renderAbortSubheader?(
    localize: LocalizeFunc,
    step: DataEntryFlowStepAbort
  ): string | TemplateResult;

  renderAbortDescription(
    localize: LocalizeFunc,
    step: DataEntryFlowStepAbort
  ): TemplateResult | string;

  renderShowFormStepHeader(
    localize: LocalizeFunc,
    step: DataEntryFlowStepForm
  ): string;

  renderShowFormStepSubheader?(
    localize: LocalizeFunc,
    step: DataEntryFlowStepForm
  ): string | TemplateResult;

  renderShowFormStepDescription(
    localize: LocalizeFunc,
    step: DataEntryFlowStepForm
  ): TemplateResult | "";

  renderShowFormStepFieldLabel(
    localize: LocalizeFunc,
    step: DataEntryFlowStepForm,
    field: HaFormSchema,
    options: { path?: string[]; [key: string]: any }
  ): string;

  renderShowFormStepFieldHelper(
    localize: LocalizeFunc,
    step: DataEntryFlowStepForm,
    field: HaFormSchema,
    options: { path?: string[]; [key: string]: any }
  ): TemplateResult | string;

  renderShowFormStepFieldError(
    localize: LocalizeFunc,
    step: DataEntryFlowStepForm,
    error: string
  ): string;

  renderShowFormStepFieldLocalizeValue(
    localize: LocalizeFunc,
    step: DataEntryFlowStepForm,
    key: string,
    values?: Record<string, string>
  ): string;

  renderShowFormStepSubmitButton(
    localize: LocalizeFunc,
    step: DataEntryFlowStepForm
  ): string;

  renderExternalStepHeader(
    localize: LocalizeFunc,
    step: DataEntryFlowStepExternal
  ): string;

  renderExternalStepDescription(
    localize: LocalizeFunc,
    step: DataEntryFlowStepExternal
  ): TemplateResult | "";

  renderCreateEntryDescription(
    localize: LocalizeFunc,
    step: DataEntryFlowStepCreateEntry
  ): TemplateResult | "";

  renderShowFormProgressHeader(
    localize: LocalizeFunc,
    step: DataEntryFlowStepProgress
  ): string;

  renderShowFormProgressSubheader?(
    localize: LocalizeFunc,
    step: DataEntryFlowStepProgress
  ): string | TemplateResult;

  renderShowFormProgressDescription(
    localize: LocalizeFunc,
    step: DataEntryFlowStepProgress
  ): TemplateResult | "";

  renderMenuHeader(localize: LocalizeFunc, step: DataEntryFlowStepMenu): string;

  renderMenuSubheader?(
    localize: LocalizeFunc,
    step: DataEntryFlowStepMenu
  ): string | TemplateResult;

  renderMenuDescription(
    localize: LocalizeFunc,
    step: DataEntryFlowStepMenu
  ): TemplateResult | "";

  renderMenuOption(
    localize: LocalizeFunc,
    step: DataEntryFlowStepMenu,
    option: string
  ): string;

  renderMenuOptionDescription(
    localize: LocalizeFunc,
    step: DataEntryFlowStepMenu,
    option: string
  ): string;

  renderLoadingDescription(
    localize: LocalizeFunc,
    loadingReason: LoadingReason,
    handler?: string,
    step?: DataEntryFlowStep | null
  ): string;
}

export type LoadingReason =
  "loading_handlers" | "loading_flow" | "loading_step";

/**
 * Load the translations a step resolves against when it points at another
 * integration, which owns strings shared between integrations.
 */
export const loadFlowStepTranslations = async (
  loadBackendTranslation: LoadBackendTranslation,
  step: DataEntryFlowStep
): Promise<void> => {
  if ("translation_domain" in step && step.translation_domain) {
    await loadBackendTranslation("config", step.translation_domain);
  }
};

export interface DataEntryFlowDialogParams {
  startFlowHandler?: string;
  searchQuery?: string;
  continueFlowId?: string;
  manifest?: IntegrationManifest | null;
  domain?: string;
  dialogClosedCallback?: (params: {
    flowFinished: boolean;
    entryId?: string;
  }) => void;
  flowConfig: FlowConfig;
  dialogParentElement?: HTMLElement;
  navigateToResult?: boolean;
  carryOverDevices?: string[];
}

export const loadDataEntryFlowDialog = () => import("./dialog-data-entry-flow");

export const showFlowDialog = (
  element: HTMLElement,
  dialogParams: Omit<DataEntryFlowDialogParams, "flowConfig">,
  flowConfig: FlowConfig
): void => {
  fireEvent(element, "show-dialog", {
    dialogTag: "dialog-data-entry-flow",
    dialogImport: loadDataEntryFlowDialog,
    dialogParams: {
      ...dialogParams,
      flowConfig,
      dialogParentElement: element,
    },
  });
};
