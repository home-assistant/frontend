import type { LocalizeFunc } from "../../../common/translations/localize";
import type { HaFormSchema } from "../../../components/ha-form/types";

type EditorTranslationBase = `ui.panel.lovelace.editor.${string}`;

export interface EditorTranslations {
  computeLabel: (schema: HaFormSchema) => string;
  computeHelper: (schema: HaFormSchema) => string | undefined;
  localizeValue: (key: string) => string;
}

const GENERIC_ACTIONS = new Set(["hold_action", "double_tap_action"]);

const isGenericAction = (schema: HaFormSchema) =>
  GENERIC_ACTIONS.has(schema.name) &&
  "selector" in schema &&
  "ui_action" in schema.selector;

const isTitledGroup = (schema: HaFormSchema) =>
  schema.type === "expandable" || schema.type === "section";

export const editorTranslations = (
  localize: LocalizeFunc,
  base: EditorTranslationBase
): EditorTranslations => ({
  computeLabel: (schema) => {
    if (isTitledGroup(schema)) {
      return localize(`${base}.sections.${schema.name}.name`);
    }
    return localize(`${base}.data.${schema.name}`);
  },
  computeHelper: (schema) => {
    if (isTitledGroup(schema)) {
      return localize(`${base}.sections.${schema.name}.description`);
    }
    const description = localize(`${base}.data_description.${schema.name}`);
    if (description || !isGenericAction(schema)) {
      return description;
    }
    return localize(
      `ui.panel.lovelace.editor.action-editor.descriptions.${schema.name}`
    );
  },
  localizeValue: (key) => localize(`${base}.selector.${key}`),
});
