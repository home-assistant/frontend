import type { HaFormSchema } from "../../../../components/ha-form/types";
import type { SelectOption } from "../../../../data/selector";

interface CustomizableListSchemaParams {
  field: string;
  options: readonly string[] | readonly SelectOption[];
  translationKey?: string;
}

export const customizableListSchema = ({
  field,
  options,
  translationKey,
}: CustomizableListSchemaParams) =>
  [
    {
      name: "customize",
      selector: { boolean: {} },
    },
    {
      name: field,
      visible: { field: "customize", value: true },
      selector: {
        select: {
          mode: "list",
          reorder: true,
          multiple: true,
          translation_key: translationKey,
          options,
        },
      },
    },
  ] as const satisfies readonly HaFormSchema[];

export const customizableStateListSchema = (field: string, attribute: string) =>
  [
    {
      name: "customize",
      selector: { boolean: {} },
    },
    {
      name: field,
      visible: { field: "customize", value: true },
      selector: {
        state: { attribute, multiple: true, reorder: true },
      },
    },
  ] as const satisfies readonly HaFormSchema[];

// `customize` is form-only and never stored in the config.
export const customizableListData = <T extends object>(
  config: T,
  field: string
): T & { customize: boolean } => ({
  ...config,
  customize: (config as Record<string, unknown>)[field] !== undefined,
});

// Dropping the field lets the feature fall back to its own default.
export const processCustomizableListValue = <T extends object>(
  value: T & { customize?: boolean },
  field: string,
  defaults: readonly string[]
): T => {
  const { customize, ...rest } = value;
  const config = rest as Record<string, unknown>;
  if (customize && !config[field]) {
    config[field] = [...defaults];
  } else if (!customize) {
    delete config[field];
  }
  return config as unknown as T;
};
