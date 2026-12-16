import { html, LitElement } from "lit";
import { customElement, state } from "lit/decorators";
import "./cloud/cloud-step-intro";
import "./cloud/cloud-step-signin";
import "./cloud/cloud-step-signup";
import type { HASSDomEvent } from "../../common/dom/fire_event";
import { fireEvent } from "../../common/dom/fire_event";
import { STEP } from "./voice-assistant-setup-dialog";

@customElement("ha-voice-assistant-setup-step-cloud")
export class HaVoiceAssistantSetupStepCloud extends LitElement {
  @state() private _state: "SIGNUP" | "SIGNIN" | "INTRO" = "INTRO";

  @state() private _email?: string;

  protected override render() {
    if (this._state === "SIGNUP") {
      return html`<cloud-step-signup
        @cloud-step=${this._cloudStep}
      ></cloud-step-signup>`;
    }
    if (this._state === "SIGNIN") {
      return html`<cloud-step-signin
        .email=${this._email}
        @cloud-step=${this._cloudStep}
      ></cloud-step-signin>`;
    }
    return html`<cloud-step-intro
      @cloud-step=${this._cloudStep}
    ></cloud-step-intro>`;
  }

  private _cloudStep(ev: HASSDomEvent<HASSDomEvents["cloud-step"]>) {
    if (ev.detail.step === "DONE") {
      fireEvent(this, "next-step", {
        step: STEP.PIPELINE,
        noPrevious: true,
      });
      return;
    }
    // Carried between the steps so switching does not lose a typed address.
    if (ev.detail.email !== undefined) {
      this._email = ev.detail.email;
    }
    this._state = ev.detail.step;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-voice-assistant-setup-step-cloud": HaVoiceAssistantSetupStepCloud;
  }
  interface HASSDomEvents {
    "cloud-step": { step: "SIGNUP" | "SIGNIN" | "DONE"; email?: string };
  }
}
