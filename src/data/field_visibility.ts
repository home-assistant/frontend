import { ensureArray } from "../common/array/ensure-array";
import { hasTemplate } from "../common/string/has-template";
import { deepEqual } from "../common/util/deep-equal";
import {
  getConditionFields,
  getHiddenFields,
} from "../components/ha-form/conditions";
import type {
  HaFormCondition,
  HaFormDataContainer,
  HaFormVisible,
} from "../components/ha-form/types";
import { fillFieldDefaults, type FieldWithDefault } from "./selector";

export interface FieldWithVisibility extends FieldWithDefault {
  visible?: HaFormVisible;
}

type FieldData = Record<string, unknown>;

// Like in config flows and blueprints, a field without a value is evaluated
// with its default. A template is only known when the automation runs, so a
// condition on a field holding one never hides anything.
export const getHiddenFieldKeys = (
  fields: [string, FieldWithVisibility][],
  data: FieldData | undefined
): Set<string> => {
  const values: HaFormDataContainer = {};
  for (const [key, field] of fields) {
    if (field.default !== undefined) {
      values[key] = field.default as HaFormDataContainer[string];
    } else if (
      field.required &&
      field.selector &&
      "boolean" in field.selector
    ) {
      // fillFieldDefaults sets these to false, evaluate them the same way
      values[key] = false;
    }
  }
  const templates = new Set<string>();
  for (const [key, value] of Object.entries(data ?? {})) {
    if (value !== undefined) {
      values[key] = value as HaFormDataContainer[string];
    }
    if (hasTemplate(value)) {
      templates.add(key);
    }
  }
  const readsTemplate = (condition: HaFormCondition) =>
    getConditionFields(condition).some((field) => templates.has(field));
  const visibility = fields.map(
    ([key, field]): [string, HaFormVisible | undefined] => {
      if (field.visible === undefined || typeof field.visible === "boolean") {
        return [key, field.visible];
      }
      const conditions = ensureArray(field.visible);
      return [key, conditions.filter((condition) => !readsTemplate(condition))];
    }
  );
  return getHiddenFields(visibility, values);
};

// Hidden fields get no default. Values already set are kept, so opening an
// item does not change it.
export const fillVisibleFieldDefaults = (
  fields: [string, FieldWithVisibility][],
  data: FieldData,
  loadDefaults: boolean,
  skipDefault?: (field: FieldWithDefault) => boolean
): { values: FieldData; changed: boolean } => {
  const filled = fillFieldDefaults(
    data,
    fields,
    loadDefaults,
    skipDefault
  ).values;
  const values = { ...filled };
  getHiddenFieldKeys(fields, filled).forEach((key) => {
    if (!(key in data)) {
      delete values[key];
    }
  });
  return { values, changed: !deepEqual(values, data) };
};

// Hidden fields lose their value, and fields that show again get their default
// back, like in a new item.
export const applyFieldVisibility = (
  fields: [string, FieldWithVisibility][],
  oldData: FieldData | undefined,
  data: FieldData
): { data: FieldData; hidden: Set<string> } => {
  let previous = oldData;
  let current = data;
  // A restored default can hide or show other fields, settle until nothing
  // changes. The bound guards against conditions that keep flipping.
  for (let i = 0; i <= fields.length; i++) {
    const hidden = getHiddenFieldKeys(fields, current);
    const wasHidden = previous
      ? getHiddenFieldKeys(fields, previous)
      : new Set();
    const visibleData = { ...current };
    hidden.forEach((key) => delete visibleData[key]);
    const next = fillFieldDefaults(
      visibleData,
      fields.filter(([key]) => wasHidden.has(key) && !hidden.has(key)),
      true
    ).values;
    if (deepEqual(next, current)) {
      return { data: next, hidden };
    }
    previous = current;
    current = next;
  }
  return { data: current, hidden: getHiddenFieldKeys(fields, current) };
};
