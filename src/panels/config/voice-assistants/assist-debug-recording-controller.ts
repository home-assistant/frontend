import type { ReactiveController, ReactiveControllerHost } from "lit";
import type { AssistDebugRecording } from "../../../data/assist_pipeline";
import {
  getAssistDebugRecording,
  setAssistDebugRecording,
} from "../../../data/assist_pipeline";
import type { HomeAssistantApi } from "../../../types";

export const DEBUG_RECORDING_DURATIONS = [
  { key: "15m", minutes: 15 },
  { key: "30m", minutes: 30 },
  { key: "1h", minutes: 60 },
  { key: "4h", minutes: 4 * 60 },
  { key: "1d", minutes: 24 * 60 },
  { key: "7d", minutes: 7 * 24 * 60 },
] as const;

/** Tracks which assistants record their audio for debugging. */
export class AssistDebugRecordingController implements ReactiveController {
  public state?: AssistDebugRecording;

  private _expiryTimer?: number;

  constructor(
    private _host: ReactiveControllerHost,
    private _callWS: () => HomeAssistantApi["callWS"]
  ) {
    this._host.addController(this);
  }

  public hostDisconnected(): void {
    window.clearTimeout(this._expiryTimer);
  }

  public get configuredInYaml(): boolean {
    return this.state?.configured_in_yaml ?? false;
  }

  public async refresh(): Promise<void> {
    this._setState(await getAssistDebugRecording(this._callWS()));
  }

  public expiresAt(pipelineId: string): Date | undefined {
    const expires = this.state?.pipelines[pipelineId];
    if (!expires) {
      return undefined;
    }
    const date = new Date(expires);
    return date.getTime() > Date.now() ? date : undefined;
  }

  public isRecording(pipelineId: string): boolean {
    return this.configuredInYaml || this.expiresAt(pipelineId) !== undefined;
  }

  public async start(pipelineId: string, minutes: number): Promise<void> {
    this._setState(
      await setAssistDebugRecording(this._callWS(), pipelineId, true, minutes)
    );
  }

  public async stop(pipelineId: string): Promise<void> {
    this._setState(
      await setAssistDebugRecording(this._callWS(), pipelineId, false)
    );
  }

  private _setState(state: AssistDebugRecording): void {
    this.state = state;
    this._scheduleRerender();
    this._host.requestUpdate();
  }

  private _scheduleRerender(): void {
    window.clearTimeout(this._expiryTimer);
    const next = Object.values(this.state?.pipelines ?? {})
      .map((expires) => Date.parse(expires))
      .filter((expires) => expires > Date.now())
      .sort((a, b) => a - b)[0];
    if (next === undefined) {
      return;
    }
    // Rerender when the earliest recording stops
    this._expiryTimer = window.setTimeout(
      () => {
        this._host.requestUpdate();
        this._scheduleRerender();
      },
      next - Date.now() + 1000
    );
  }
}
