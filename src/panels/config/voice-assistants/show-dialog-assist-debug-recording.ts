import { fireEvent } from "../../../common/dom/fire_event";

export interface AssistDebugRecordingDialogParams {
  directory: string;
  startRecording: (minutes: number) => void;
}

export const loadAssistDebugRecordingDialog = () =>
  import("./dialog-assist-debug-recording");

export const showAssistDebugRecordingDialog = (
  element: HTMLElement,
  params: AssistDebugRecordingDialogParams
): void => {
  fireEvent(element, "show-dialog", {
    dialogTag: "dialog-assist-debug-recording",
    dialogImport: loadAssistDebugRecordingDialog,
    dialogParams: params,
  });
};
