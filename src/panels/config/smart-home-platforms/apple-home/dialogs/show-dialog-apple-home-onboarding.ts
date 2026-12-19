import { fireEvent } from "../../../../../common/dom/fire_event";

export type AppleHomeOnboardingDialogParams = Record<string, never>;

export const showAppleHomeOnboardingDialog = (
  element: HTMLElement,
  params: AppleHomeOnboardingDialogParams
) => {
  fireEvent(element, "show-dialog", {
    dialogTag: "dialog-apple-home-onboarding",
    dialogImport: () => import("./dialog-apple-home-onboarding"),
    dialogParams: params,
  });
};

export interface AppleHomeAddBridgeDialogParams {
  created?: (entryId: string) => void;
}

export const showAppleHomeAddBridgeDialog = (
  element: HTMLElement,
  params: AppleHomeAddBridgeDialogParams
) => {
  fireEvent(element, "show-dialog", {
    dialogTag: "dialog-apple-home-add-bridge",
    dialogImport: () => import("./dialog-apple-home-add-bridge"),
    dialogParams: params,
  });
};
