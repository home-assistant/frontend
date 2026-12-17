import { html } from "lit";
import type { ConfigEntry } from "../../data/config_entries";
import { domainToName } from "../../data/integration";
import {
  createOptionsFlow,
  deleteOptionsFlow,
  fetchOptionsFlow,
  handleOptionsFlowStep,
} from "../../data/options_flow";
import type { DataEntryFlowDialogParams } from "./show-dialog-data-entry-flow";
import {
  loadDataEntryFlowDialog,
  showFlowDialog,
} from "./show-dialog-data-entry-flow";

export const loadOptionsFlowDialog = loadDataEntryFlowDialog;

export const showOptionsFlowDialog = (
  element: HTMLElement,
  configEntry: ConfigEntry,
  dialogParams?: Omit<DataEntryFlowDialogParams, "flowConfig">
): void =>
  showFlowDialog(
    element,
    {
      startFlowHandler: configEntry.entry_id,
      domain: configEntry.domain,
      ...dialogParams,
    },
    {
      flowType: "options_flow",
      showDevices: false,
      createFlow: async (
        callApi,
        loadBackendTranslation,
        loadFragmentTranslation,
        handler
      ) => {
        const [step] = await Promise.all([
          createOptionsFlow(callApi, handler),
          loadFragmentTranslation("config"),
          loadBackendTranslation("options", configEntry.domain),
          loadBackendTranslation("selector", configEntry.domain),
        ]);
        return step;
      },
      fetchFlow: async (
        callApi,
        loadBackendTranslation,
        loadFragmentTranslation,
        flowId
      ) => {
        const [step] = await Promise.all([
          fetchOptionsFlow(callApi, flowId),
          loadFragmentTranslation("config"),
          loadBackendTranslation("options", configEntry.domain),
          loadBackendTranslation("selector", configEntry.domain),
        ]);
        return step;
      },
      handleFlowStep: (callApi, _loadBackendTranslation, flowId, data) =>
        handleOptionsFlowStep(callApi, flowId, data),
      deleteFlow: deleteOptionsFlow,

      renderAbortDescription(localize, step) {
        const description = localize(
          `component.${step.translation_domain || configEntry.domain}.options.abort.${step.reason}`,
          step.description_placeholders
        );

        return description
          ? html`
              <ha-markdown
                breaks
                allow-svg
                .content=${description}
              ></ha-markdown>
            `
          : step.reason;
      },

      renderShowFormStepHeader(localize, step) {
        return (
          localize(
            `component.${step.translation_domain || configEntry.domain}.options.step.${step.step_id}.title`,
            step.description_placeholders
          ) || localize(`ui.dialogs.options_flow.form.header`)
        );
      },

      renderShowFormStepDescription(localize, step) {
        const description = localize(
          `component.${step.translation_domain || configEntry.domain}.options.step.${step.step_id}.description`,
          step.description_placeholders
        );
        return description
          ? html`
              <ha-markdown
                allow-svg
                breaks
                .content=${description}
              ></ha-markdown>
            `
          : "";
      },

      renderShowFormStepFieldLabel(localize, step, field, options) {
        if (field.type === "expandable") {
          return (
            localize(
              `component.${configEntry.domain}.options.step.${step.step_id}.sections.${field.name}.name`,
              step.description_placeholders
            ) || field.name
          );
        }

        const prefix = options?.path?.[0] ? `sections.${options.path[0]}.` : "";

        return (
          localize(
            `component.${configEntry.domain}.options.step.${step.step_id}.${prefix}data.${field.name}`,
            step.description_placeholders
          ) || field.name
        );
      },

      renderShowFormStepFieldHelper(localize, step, field, options) {
        if (field.type === "expandable") {
          return localize(
            `component.${step.translation_domain || configEntry.domain}.options.step.${step.step_id}.sections.${field.name}.description`,
            step.description_placeholders
          );
        }

        const prefix = options?.path?.[0] ? `sections.${options.path[0]}.` : "";

        const description = localize(
          `component.${step.translation_domain || configEntry.domain}.options.step.${step.step_id}.${prefix}data_description.${field.name}`,
          step.description_placeholders
        );
        return description
          ? html`<ha-markdown breaks .content=${description}></ha-markdown>`
          : "";
      },

      renderShowFormStepFieldError(localize, step, error) {
        return (
          localize(
            `component.${step.translation_domain || configEntry.domain}.options.error.${error}`,
            step.description_placeholders
          ) || error
        );
      },

      renderShowFormStepFieldLocalizeValue(localize, _step, key, values) {
        return localize(
          `component.${configEntry.domain}.selector.${key}`,
          values
        );
      },

      renderShowFormStepSubmitButton(localize, step) {
        return (
          localize(
            `component.${configEntry.domain}.options.step.${step.step_id}.submit`
          ) ||
          localize(
            `ui.panel.config.integrations.config_flow.${
              step.last_step === false ? "next" : "submit"
            }`
          )
        );
      },

      renderExternalStepHeader(_localize, _step) {
        return "";
      },

      renderExternalStepDescription(_localize, _step) {
        return "";
      },

      renderCreateEntryDescription(localize, _step) {
        return html`
          <p>${localize(`ui.dialogs.options_flow.success.description`)}</p>
        `;
      },

      renderShowFormProgressHeader(localize, step) {
        return (
          localize(
            `component.${configEntry.domain}.options.step.${step.step_id}.title`
          ) || localize(`component.${configEntry.domain}.title`)
        );
      },

      renderShowFormProgressDescription(localize, step) {
        const description = localize(
          `component.${step.translation_domain || configEntry.domain}.options.progress.${step.progress_action}`,
          step.description_placeholders
        );
        return description
          ? html`
              <ha-markdown
                allow-svg
                breaks
                .content=${description}
              ></ha-markdown>
            `
          : "";
      },

      renderMenuHeader(localize, step) {
        return (
          localize(
            `component.${configEntry.domain}.options.step.${step.step_id}.title`
          ) || localize(`component.${configEntry.domain}.title`)
        );
      },

      renderMenuDescription(localize, step) {
        const description = localize(
          `component.${step.translation_domain || configEntry.domain}.options.step.${step.step_id}.description`,
          step.description_placeholders
        );
        return description
          ? html`
              <ha-markdown
                allow-svg
                breaks
                .content=${description}
              ></ha-markdown>
            `
          : "";
      },

      renderMenuOption(localize, step, option) {
        return localize(
          `component.${step.translation_domain || configEntry.domain}.options.step.${step.step_id}.menu_options.${option}`,
          step.description_placeholders
        );
      },

      renderMenuOptionDescription(localize, step, option) {
        return localize(
          `component.${step.translation_domain || configEntry.domain}.options.step.${step.step_id}.menu_option_descriptions.${option}`,
          step.description_placeholders
        );
      },

      renderLoadingDescription(localize, reason) {
        return (
          localize(`component.${configEntry.domain}.options.loading`) ||
          (reason === "loading_flow" || reason === "loading_step"
            ? localize(`ui.dialogs.options_flow.loading.${reason}`, {
                integration: domainToName(localize, configEntry.domain),
              })
            : "")
        );
      },
    }
  );
