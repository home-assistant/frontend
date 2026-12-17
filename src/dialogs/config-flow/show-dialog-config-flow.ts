import { html, nothing } from "lit";
import {
  createConfigFlow,
  deleteConfigFlow,
  fetchConfigFlow,
  handleConfigFlowStep,
} from "../../data/config_flow";
import { domainToName } from "../../data/integration";
import type { DataEntryFlowDialogParams } from "./show-dialog-data-entry-flow";
import {
  loadDataEntryFlowDialog,
  loadFlowStepTranslations,
  showFlowDialog,
} from "./show-dialog-data-entry-flow";

export const loadConfigFlowDialog = loadDataEntryFlowDialog;

export const showConfigFlowDialog = (
  element: HTMLElement,
  dialogParams: Omit<DataEntryFlowDialogParams, "flowConfig"> & {
    entryId?: string;
  }
): void =>
  showFlowDialog(element, dialogParams, {
    flowType: "config_flow",
    showDevices: true,
    createFlow: async (
      callApi,
      loadBackendTranslation,
      loadFragmentTranslation,
      handler
    ) => {
      const [step] = await Promise.all([
        createConfigFlow(callApi, handler, dialogParams.entryId),
        loadFragmentTranslation("config"),
        loadBackendTranslation("config", handler),
        loadBackendTranslation("selector", handler),
        // Used as fallback if no header defined for step
        loadBackendTranslation("title", handler),
      ]);
      await loadFlowStepTranslations(loadBackendTranslation, step);
      return step;
    },
    fetchFlow: async (
      callApi,
      loadBackendTranslation,
      loadFragmentTranslation,
      flowId
    ) => {
      const [step] = await Promise.all([
        fetchConfigFlow(callApi, flowId),
        loadFragmentTranslation("config"),
      ]);
      await Promise.all([
        loadBackendTranslation("config", step.handler),
        loadBackendTranslation("selector", step.handler),
        // Used as fallback if no header defined for step
        loadBackendTranslation("title", step.handler),
      ]);
      await loadFlowStepTranslations(loadBackendTranslation, step);
      return step;
    },
    handleFlowStep: async (callApi, loadBackendTranslation, flowId, data) => {
      const step = await handleConfigFlowStep(callApi, flowId, data);
      await loadFlowStepTranslations(loadBackendTranslation, step);
      return step;
    },
    deleteFlow: deleteConfigFlow,

    renderAbortDescription(localize, step) {
      const description = localize(
        `component.${step.translation_domain || step.handler}.config.abort.${step.reason}`,
        step.description_placeholders
      );

      return description
        ? html`
            <ha-markdown allow-svg breaks .content=${description}></ha-markdown>
          `
        : step.reason;
    },

    renderShowFormStepHeader(localize, step) {
      return (
        localize(
          `component.${step.translation_domain || step.handler}.config.step.${step.step_id}.title`,
          step.description_placeholders
        ) || localize(`component.${step.handler}.title`)
      );
    },

    renderShowFormStepDescription(localize, step) {
      const description = localize(
        `component.${step.translation_domain || step.handler}.config.step.${step.step_id}.description`,
        step.description_placeholders
      );
      return description
        ? html`
            <ha-markdown
              .allowDataUrl=${step.handler === "zwave_js"}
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
            `component.${step.handler}.config.step.${step.step_id}.sections.${field.name}.name`,
            step.description_placeholders
          ) || field.name
        );
      }

      const prefix = options?.path?.[0] ? `sections.${options.path[0]}.` : "";

      return (
        localize(
          `component.${step.handler}.config.step.${step.step_id}.${prefix}data.${field.name}`,
          step.description_placeholders
        ) || field.name
      );
    },

    renderShowFormStepFieldHelper(localize, step, field, options) {
      if (field.type === "expandable") {
        return localize(
          `component.${step.translation_domain || step.handler}.config.step.${step.step_id}.sections.${field.name}.description`,
          step.description_placeholders
        );
      }

      const prefix = options?.path?.[0] ? `sections.${options.path[0]}.` : "";

      const description = localize(
        `component.${step.translation_domain || step.handler}.config.step.${step.step_id}.${prefix}data_description.${field.name}`,
        step.description_placeholders
      );

      return description
        ? html`<ha-markdown breaks .content=${description}></ha-markdown>`
        : "";
    },

    renderShowFormStepFieldError(localize, step, error) {
      return (
        localize(
          `component.${step.translation_domain || step.translation_domain || step.handler}.config.error.${error}`,
          step.description_placeholders
        ) || error
      );
    },

    renderShowFormStepFieldLocalizeValue(localize, step, key, values) {
      return localize(`component.${step.handler}.selector.${key}`, values);
    },

    renderShowFormStepSubmitButton(localize, step) {
      return (
        localize(
          `component.${step.handler}.config.step.${step.step_id}.submit`
        ) ||
        localize(
          `ui.panel.config.integrations.config_flow.${
            step.last_step === false ? "next" : "submit"
          }`
        )
      );
    },

    renderExternalStepHeader(localize, step) {
      return (
        localize(
          `component.${step.handler}.config.step.${step.step_id}.title`
        ) ||
        localize(
          "ui.panel.config.integrations.config_flow.external_step.open_site"
        )
      );
    },

    renderExternalStepDescription(localize, step) {
      const description = localize(
        `component.${step.translation_domain || step.handler}.config.step.${step.step_id}.description`,
        step.description_placeholders
      );

      return html`
        <p>
          ${localize(
            "ui.panel.config.integrations.config_flow.external_step.description"
          )}
        </p>
        ${
          description
            ? html`
                <ha-markdown
                  allow-svg
                  breaks
                  .content=${description}
                ></ha-markdown>
              `
            : ""
        }
      `;
    },

    renderCreateEntryDescription(localize, step) {
      const description = localize(
        `component.${step.translation_domain || step.handler}.config.create_entry.${
          step.description || "default"
        }`,
        step.description_placeholders
      );

      return html`
        ${
          description
            ? html`
                <ha-markdown
                  allow-svg
                  breaks
                  .content=${description}
                ></ha-markdown>
              `
            : nothing
        }
      `;
    },

    renderShowFormProgressHeader(localize, step) {
      return (
        localize(
          `component.${step.handler}.config.step.${step.step_id}.title`
        ) || localize(`component.${step.handler}.title`)
      );
    },

    renderShowFormProgressDescription(localize, step) {
      const description = localize(
        `component.${step.translation_domain || step.handler}.config.progress.${step.progress_action}`,
        step.description_placeholders
      );
      return description
        ? html`
            <ha-markdown allow-svg breaks .content=${description}></ha-markdown>
          `
        : "";
    },

    renderMenuHeader(localize, step) {
      return (
        localize(
          `component.${step.handler}.config.step.${step.step_id}.title`
        ) || localize(`component.${step.handler}.title`)
      );
    },

    renderMenuDescription(localize, step) {
      const description = localize(
        `component.${step.translation_domain || step.handler}.config.step.${step.step_id}.description`,
        step.description_placeholders
      );
      return description
        ? html`
            <ha-markdown allow-svg breaks .content=${description}></ha-markdown>
          `
        : "";
    },

    renderMenuOption(localize, step, option) {
      return localize(
        `component.${step.translation_domain || step.handler}.config.step.${step.step_id}.menu_options.${option}`,
        step.description_placeholders
      );
    },

    renderMenuOptionDescription(localize, step, option) {
      return localize(
        `component.${step.translation_domain || step.handler}.config.step.${step.step_id}.menu_option_descriptions.${option}`,
        step.description_placeholders
      );
    },

    renderLoadingDescription(localize, reason, handler, step) {
      if (reason !== "loading_flow" && reason !== "loading_step") {
        return "";
      }
      const domain = step?.handler || handler;
      return localize(
        `ui.panel.config.integrations.config_flow.loading.${reason}`,
        {
          integration: domain
            ? domainToName(localize, domain)
            : // when we are continuing a config flow, we only know the ID and not the domain
              localize(
                "ui.panel.config.integrations.config_flow.loading.fallback_title"
              ),
        }
      );
    },
  });
