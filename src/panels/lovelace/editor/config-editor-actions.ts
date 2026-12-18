import type { HaFormSchema } from "../../../components/ha-form/types";
import { ACTION_RELATED_CONTEXT } from "../components/hui-action-editor";
import type {
  LovelaceConfigEditorAction,
  LovelaceConfigEditorActions,
} from "../types";

const actionSchema = (
  name: string,
  action: LovelaceConfigEditorAction
): HaFormSchema => ({
  name,
  selector: {
    ui_action: {
      default_action: action.default ?? "none",
      ...(action.actions ? { actions: action.actions } : {}),
    },
  },
  context: ACTION_RELATED_CONTEXT,
});

export const actionsSchema = (
  actions: LovelaceConfigEditorActions
): HaFormSchema[] => {
  const alwaysShown: HaFormSchema[] = [];
  const optional: HaFormSchema[] = [];

  for (const [name, action] of Object.entries(actions)) {
    const schema = actionSchema(name, action);
    if (action.optional) {
      optional.push(schema);
      continue;
    }
    if (alwaysShown.length) {
      alwaysShown.push({ name: "", type: "divider" });
    }
    alwaysShown.push(schema);
  }

  if (!optional.length) {
    return alwaysShown;
  }

  return [
    ...alwaysShown,
    { name: "", type: "optional_actions", flatten: true, schema: optional },
  ];
};
