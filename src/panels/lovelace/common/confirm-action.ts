import type { LocalizeFunc } from "../../../common/translations/localize";
import type { ConfirmationRestrictionConfig } from "../../../data/lovelace/config/action";
import { showConfirmationDialog } from "../../../dialogs/generic/show-dialog-box";

export const confirmAction = async (
  node: HTMLElement,
  userId: string | undefined,
  localize: LocalizeFunc,
  config: ConfirmationRestrictionConfig,
  action: string
): Promise<boolean> => {
  if (config.exemptions && config.exemptions.some((e) => e.user === userId)) {
    return true;
  }

  return showConfirmationDialog(node, {
    text:
      config.text ||
      localize("ui.panel.lovelace.cards.actions.action_confirmation", {
        action,
      }),
    title: config.title,
    dismissText: config.dismiss_text,
    confirmText: config.confirm_text,
  });
};
