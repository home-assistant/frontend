import { fireEvent } from "../../common/dom/fire_event";
import type { CameraStreamStatus, StreamType } from "../../data/camera-streams";

export interface CameraStreamInfo {
  status: CameraStreamStatus;
  /** The stream types the camera supports, undefined while unknown */
  supportedTypes?: StreamType[];
}

export interface CameraStreamInfoDialogParams {
  /** Calls back with the current info right away and on every change */
  subscribe: (callback: (info: CameraStreamInfo) => void) => () => void;
}

export const showCameraStreamInfoDialog = (
  element: HTMLElement,
  params: CameraStreamInfoDialogParams
) =>
  fireEvent(element, "show-dialog", {
    dialogTag: "dialog-camera-stream-info",
    dialogImport: () => import("./dialog-camera-stream-info"),
    dialogParams: params,
  });
