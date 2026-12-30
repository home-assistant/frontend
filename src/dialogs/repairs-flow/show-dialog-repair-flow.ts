import { html, nothing } from "lit";
import type { LocalizeFunc } from "../../common/translations/localize";
import type { DataEntryFlowStep } from "../../data/data_entry_flow";
import { domainToName } from "../../data/integration";
import type { RepairsIssue } from "../../data/repairs";
import {
  createRepairsFlow,
  deleteRepairsFlow,
  fetchRepairsFlow,
  handleRepairsFlowStep,
} from "../../data/repairs";
import type { DataEntryFlowDialogParams } from "../config-flow/show-dialog-data-entry-flow";
import {
  loadDataEntryFlowDialog,
  showFlowDialog,
} from "../config-flow/show-dialog-data-entry-flow";
import "./dialog-repairs-issue-subtitle";

const mergePlaceholders = (issue: RepairsIssue, step: DataEntryFlowStep) =>
  step.description_placeholders && issue.translation_placeholders
    ? { ...issue.translation_placeholders, ...step.description_placeholders }
    : step.description_placeholders ||
      issue.translation_placeholders ||
      undefined;

const renderIssueDescription = (localize: LocalizeFunc, issue: RepairsIssue) =>
  issue.breaks_in_ha_version
    ? html`
        <ha-alert alert-type="warning">
          ${localize("ui.panel.config.repairs.dialog.breaks_in_version", {
            version: issue.breaks_in_ha_version,
          })} </ha-alert
        ><br />
      `
    : "";

export const loadRepairFlowDialog = loadDataEntryFlowDialog;

export const showRepairsFlowDialog = (
  element: HTMLElement,
  issue: RepairsIssue,
  dialogParams?: Omit<DataEntryFlowDialogParams, "flowConfig">
): void =>
  showFlowDialog(
    element,
    {
      startFlowHandler: issue.domain,
      domain: issue.domain,
      ...dialogParams,
    },
    {
      flowType: "repair_flow",
      showDevices: false,
      createFlow: async (callApi, loadBackendTranslation, _, handler) => {
        const [step] = await Promise.all([
          createRepairsFlow(callApi, handler, issue.issue_id),
          loadBackendTranslation("issues", issue.domain),
          loadBackendTranslation("selector", issue.domain),
        ]);
        return step;
      },
      fetchFlow: async (callApi, loadBackendTranslation, _, flowId) => {
        const [step] = await Promise.all([
          fetchRepairsFlow(callApi, flowId),
          loadBackendTranslation("issues", issue.domain),
          loadBackendTranslation("selector", issue.domain),
        ]);
        return step;
      },
      handleFlowStep: (callApi, _loadBackendTranslation, flowId, data) =>
        handleRepairsFlowStep(callApi, flowId, data),
      deleteFlow: deleteRepairsFlow,

      renderAbortHeader(localize) {
        return localize("ui.dialogs.repair_flow.form.header");
      },

      renderAbortSubheader() {
        return html`
          <dialog-repairs-issue-subtitle
            .issue=${issue}
          ></dialog-repairs-issue-subtitle>
        `;
      },

      renderAbortDescription(localize, step) {
        const description = localize(
          `component.${issue.domain}.issues.${
            issue.translation_key || issue.issue_id
          }.fix_flow.abort.${step.reason}`,
          mergePlaceholders(issue, step)
        );

        return html`${renderIssueDescription(localize, issue)}
        ${
          description
            ? html`
                <ha-markdown
                  breaks
                  allow-svg
                  .content=${description}
                ></ha-markdown>
              `
            : step.reason
        }`;
      },

      renderShowFormStepHeader(localize, step) {
        return (
          localize(
            `component.${issue.domain}.issues.${
              issue.translation_key || issue.issue_id
            }.fix_flow.step.${step.step_id}.title`,
            mergePlaceholders(issue, step)
          ) || localize("ui.dialogs.repair_flow.form.header")
        );
      },

      renderShowFormStepSubheader() {
        return html`
          <dialog-repairs-issue-subtitle
            .issue=${issue}
          ></dialog-repairs-issue-subtitle>
        `;
      },

      renderShowFormStepDescription(localize, step) {
        const description = localize(
          `component.${issue.domain}.issues.${
            issue.translation_key || issue.issue_id
          }.fix_flow.step.${step.step_id}.description`,
          mergePlaceholders(issue, step)
        );
        return html`${renderIssueDescription(localize, issue)}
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
        }`;
      },

      renderShowFormStepFieldLabel(localize, step, field, options) {
        return localize(
          `component.${issue.domain}.issues.${
            issue.translation_key || issue.issue_id
          }.fix_flow.step.${step.step_id}.${options?.prefix ? `section.${options.prefix[0]}.` : ""}data.${field.name}`,
          mergePlaceholders(issue, step)
        );
      },

      renderShowFormStepFieldHelper(localize, step, field, options) {
        const description = localize(
          `component.${issue.domain}.issues.${
            issue.translation_key || issue.issue_id
          }.fix_flow.step.${step.step_id}.${options?.prefix ? `section.${options.prefix[0]}.` : ""}data_description.${field.name}`,
          mergePlaceholders(issue, step)
        );
        return html`${renderIssueDescription(localize, issue)}
        ${
          description
            ? html`<ha-markdown breaks .content=${description}></ha-markdown>`
            : nothing
        }`;
      },

      renderShowFormStepFieldError(localize, step, error) {
        return localize(
          `component.${issue.domain}.issues.${
            issue.translation_key || issue.issue_id
          }.fix_flow.error.${error}`,
          mergePlaceholders(issue, step)
        );
      },

      renderShowFormStepFieldLocalizeValue(localize, _step, key, values) {
        return localize(`component.${issue.domain}.selector.${key}`, values);
      },

      renderShowFormStepSubmitButton(localize, step) {
        return (
          localize(
            `component.${issue.domain}.issues.${
              issue.translation_key || issue.issue_id
            }.fix_flow.step.${step.step_id}.submit`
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

      renderCreateEntryDescription(localize, step) {
        const description = localize(
          `component.${issue.domain}.issues.${
            issue.translation_key || issue.issue_id
          }.fix_flow.create_entry.${step.description || "default"}`,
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
              : html`<p>
                  ${localize("ui.dialogs.repair_flow.success.description")}
                </p>`
          }
        `;
      },

      renderShowFormProgressHeader(localize, step) {
        return (
          localize(
            `component.${issue.domain}.issues.step.${
              issue.translation_key || issue.issue_id
            }.fix_flow.${step.step_id}.title`,
            mergePlaceholders(issue, step)
          ) || localize(`component.${issue.domain}.title`)
        );
      },

      renderShowFormProgressSubheader() {
        return html`
          <dialog-repairs-issue-subtitle
            .issue=${issue}
          ></dialog-repairs-issue-subtitle>
        `;
      },

      renderShowFormProgressDescription(localize, step) {
        const description = localize(
          `component.${issue.domain}.issues.${
            issue.translation_key || issue.issue_id
          }.fix_flow.progress.${step.progress_action}`,
          mergePlaceholders(issue, step)
        );
        return html`${renderIssueDescription(localize, issue)}${
          description
            ? html`
                <ha-markdown
                  allow-svg
                  breaks
                  .content=${description}
                ></ha-markdown>
              `
            : nothing
        }`;
      },

      renderMenuHeader(localize, step) {
        return (
          localize(
            `component.${issue.domain}.issues.${
              issue.translation_key || issue.issue_id
            }.fix_flow.step.${step.step_id}.title`,
            mergePlaceholders(issue, step)
          ) || localize(`component.${issue.domain}.title`)
        );
      },

      renderMenuSubheader() {
        return html`
          <dialog-repairs-issue-subtitle
            .issue=${issue}
          ></dialog-repairs-issue-subtitle>
        `;
      },

      renderMenuDescription(localize, step) {
        const description = localize(
          `component.${issue.domain}.issues.${
            issue.translation_key || issue.issue_id
          }.fix_flow.step.${step.step_id}.description`,
          mergePlaceholders(issue, step)
        );
        return html`${renderIssueDescription(localize, issue)}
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
        }`;
      },

      renderMenuOption(localize, step, option) {
        return (
          localize(
            `component.${issue.domain}.issues.${
              issue.translation_key || issue.issue_id
            }.fix_flow.step.${step.step_id}.menu_options.${option}`,
            mergePlaceholders(issue, step)
          ) ||
          // Newer backends can offer options this frontend has no
          // translation for yet — show the raw option key instead of
          // an empty menu entry
          option
        );
      },

      renderMenuOptionDescription(localize, step, option) {
        return localize(
          `component.${issue.domain}.issues.${
            issue.translation_key || issue.issue_id
          }.fix_flow.step.${step.step_id}.menu_option_descriptions.${option}`,
          mergePlaceholders(issue, step)
        );
      },

      renderLoadingDescription(localize, reason) {
        return (
          localize(
            `component.${issue.domain}.issues.${
              issue.translation_key || issue.issue_id
            }.fix_flow.loading`
          ) ||
          (reason === "loading_flow" || reason === "loading_step"
            ? localize(`ui.dialogs.repair_flow.loading.${reason}`, {
                integration: domainToName(localize, issue.domain),
              })
            : "")
        );
      },
    }
  );
