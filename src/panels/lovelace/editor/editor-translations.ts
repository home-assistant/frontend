import type { LocalizeFunc } from "../../../common/translations/localize";
import type { HaFormSchema } from "../../../components/ha-form/types";

type EditorTranslationBase = `ui.panel.lovelace.editor.${string}`;

export interface EditorTranslations {
  computeLabel: (schema: HaFormSchema) => string;
  computeHelper: (schema: HaFormSchema) => string | undefined;
  localizeValue: (key: string) => string;
}

export const editorTranslations = (
  localize: LocalizeFunc,
  base: EditorTranslationBase
): EditorTranslations => ({
  computeLabel: (schema) => {
    if (schema.type === "expandable") {
      return localize(`${base}.sections.${schema.name}.name`);
    }
    return localize(`${base}.data.${schema.name}`);
  },
  computeHelper: (schema) => {
    if (schema.type === "expandable") {
      return localize(`${base}.sections.${schema.name}.description`);
    }
    return localize(`${base}.data_description.${schema.name}`);
  },
  localizeValue: (key) => localize(`${base}.selector.${key}`),
});
