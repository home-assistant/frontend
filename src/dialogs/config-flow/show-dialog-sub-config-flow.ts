import { html, nothing } from "lit";
import type { ConfigEntry } from "../../data/config_entries";
import { domainToName } from "../../data/integration";
import {
  createSubConfigFlow,
  deleteSubConfigFlow,
  fetchSubConfigFlow,
  handleSubConfigFlowStep,
} from "../../data/sub_config_flow";
import type { DataEntryFlowDialogParams } from "./show-dialog-data-entry-flow";
import {
  loadDataEntryFlowDialog,
  showFlowDialog,
} from "./show-dialog-data-entry-flow";

export const loadSubConfigFlowDialog = loadDataEntryFlowDialog;

export const showSubConfigFlowDialog = (
  element: HTMLElement,
  configEntry: ConfigEntry,
  flowType: string,
  dialogParams: Omit<DataEntryFlowDialogParams, "flowConfig"> & {
    subEntryId?: string;
  }
): void =>
  showFlowDialog(element, dialogParams, {
    flowType: "config_subentries_flow",
    showDevices: true,
    createFlow: async (
      callApi,
      loadBackendTranslation,
      loadFragmentTranslation,
      handler
    ) => {
      const [step] = await Promise.all([
        createSubConfigFlow(
          callApi,
          handler,
          flowType,
          dialogParams.subEntryId
        ),
        loadFragmentTranslation("config"),
        loadBackendTranslation("config_subentries", configEntry.domain),
        loadBackendTranslation("selector", configEntry.domain),
        // Used as fallback if no header defined for step
        loadBackendTranslation("title", configEntry.domain),
        // Shared abort reasons live in the homeassistant integration
        loadBackendTranslation("config", "homeassistant"),
      ]);
      return step;
    },
    fetchFlow: async (
      callApi,
      loadBackendTranslation,
      loadFragmentTranslation,
      flowId
    ) => {
      const step = await fetchSubConfigFlow(callApi, flowId);
      flowType = (step.handler as unknown as [string, string])[1];
      await loadFragmentTranslation("config");
      await loadBackendTranslation("config_subentries", configEntry.domain);
      await loadBackendTranslation("selector", configEntry.domain);
      await loadBackendTranslation("config", "homeassistant");
      return step;
    },
    handleFlowStep: (callApi, _loadBackendTranslation, flowId, data) =>
      handleSubConfigFlowStep(callApi, flowId, data),
    deleteFlow: deleteSubConfigFlow,

    renderAbortDescription(localize, step) {
      // A translation domain means the reason is shared by several integrations
      // and is defined once under `config`, not per subentry type
      const description = step.translation_domain
        ? localize(
            `component.${step.translation_domain}.config.abort.${step.reason}`,
            step.description_placeholders
          )
        : localize(
            `component.${configEntry.domain}.config_subentries.${flowType}.abort.${step.reason}`,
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
          `component.${step.translation_domain || configEntry.domain}.config_subentries.${flowType}.step.${step.step_id}.title`,
          step.description_placeholders
        ) || localize(`component.${configEntry.domain}.title`)
      );
    },

    renderShowFormStepDescription(localize, step) {
      const description = localize(
        `component.${step.translation_domain || configEntry.domain}.config_subentries.${flowType}.step.${step.step_id}.description`,
        step.description_placeholders
      );
      return description
        ? html`
            <ha-markdown allow-svg breaks .content=${description}></ha-markdown>
          `
        : "";
    },

    renderShowFormStepFieldLabel(localize, step, field, options) {
      if (field.type === "expandable") {
        return (
          localize(
            `component.${configEntry.domain}.config_subentries.${flowType}.step.${step.step_id}.sections.${field.name}.name`,
            step.description_placeholders
          ) || field.name
        );
      }

      const prefix = options?.path?.[0] ? `sections.${options.path[0]}.` : "";

      return (
        localize(
          `component.${configEntry.domain}.config_subentries.${flowType}.step.${step.step_id}.${prefix}data.${field.name}`,
          step.description_placeholders
        ) || field.name
      );
    },

    renderShowFormStepFieldHelper(localize, step, field, options) {
      if (field.type === "expandable") {
        return localize(
          `component.${step.translation_domain || configEntry.domain}.config_subentries.${flowType}.step.${step.step_id}.sections.${field.name}.description`,
          step.description_placeholders
        );
      }

      const prefix = options?.path?.[0] ? `sections.${options.path[0]}.` : "";

      const description = localize(
        `component.${step.translation_domain || configEntry.domain}.config_subentries.${flowType}.step.${step.step_id}.${prefix}data_description.${field.name}`,
        step.description_placeholders
      );

      return description
        ? html`<ha-markdown breaks .content=${description}></ha-markdown>`
        : "";
    },

    renderShowFormStepFieldError(localize, step, error) {
      return (
        localize(
          `component.${step.translation_domain || step.translation_domain || configEntry.domain}.config_subentries.${flowType}.error.${error}`,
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
          `component.${configEntry.domain}.config_subentries.${flowType}.step.${step.step_id}.submit`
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
          `component.${configEntry.domain}.config_subentries.${flowType}.step.${step.step_id}.title`
        ) ||
        localize(
          "ui.panel.config.integrations.config_flow.external_step.open_site"
        )
      );
    },

    renderExternalStepDescription(localize, step) {
      const description = localize(
        `component.${step.translation_domain || configEntry.domain}.config_subentries.${flowType}.step.${step.step_id}.description`,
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
        `component.${step.translation_domain || configEntry.domain}.config_subentries.${flowType}.create_entry.${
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
          `component.${configEntry.domain}.config_subentries.${flowType}.step.${step.step_id}.title`
        ) || localize(`component.${configEntry.domain}.title`)
      );
    },

    renderShowFormProgressDescription(localize, step) {
      const description = localize(
        `component.${step.translation_domain || configEntry.domain}.config_subentries.${flowType}.progress.${step.progress_action}`,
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
          `component.${configEntry.domain}.config_subentries.${flowType}.step.${step.step_id}.title`,
          step.description_placeholders
        ) || localize(`component.${configEntry.domain}.title`)
      );
    },

    renderMenuDescription(localize, step) {
      const description = localize(
        `component.${step.translation_domain || configEntry.domain}.config_subentries.${flowType}.step.${step.step_id}.description`,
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
        `component.${step.translation_domain || configEntry.domain}.config_subentries.${flowType}.step.${step.step_id}.menu_options.${option}`,
        step.description_placeholders
      );
    },

    renderMenuOptionDescription(localize, step, option) {
      return localize(
        `component.${step.translation_domain || configEntry.domain}.config_subentries.${flowType}.step.${step.step_id}.menu_option_descriptions.${option}`,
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
