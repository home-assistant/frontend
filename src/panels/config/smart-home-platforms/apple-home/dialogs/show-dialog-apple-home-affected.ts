import { fireEvent } from "../../../../../common/dom/fire_event";
import type { HomeKitUnmatched } from "../../../../../data/homekit";

export interface AppleHomeAffectedDialogParams {
  /** Names of the paired entities the change no longer shares */
  entities: string[];
  resolve?: (choice: HomeKitUnmatched | null) => void;
}

export const showAppleHomeAffectedDialog = (
  element: HTMLElement,
  params: AppleHomeAffectedDialogParams
) =>
  new Promise<HomeKitUnmatched | null>((resolve) => {
    fireEvent(element, "show-dialog", {
      dialogTag: "dialog-apple-home-affected",
      dialogImport: () => import("./dialog-apple-home-affected"),
      dialogParams: { ...params, resolve },
    });
  });
