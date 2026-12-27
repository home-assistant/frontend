import type { LocalizeFunc } from "../common/translations/localize";
import { showToast } from "./toast";

export const showSaveSuccessToast = (el: HTMLElement, localize: LocalizeFunc) =>
  showToast(el, {
    message: localize("ui.common.successfully_saved"),
  });
