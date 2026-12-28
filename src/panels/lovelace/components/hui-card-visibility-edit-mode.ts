import { mdiEye, mdiEyeOff } from "@mdi/js";
import type { HassEntity } from "home-assistant-js-websocket";
import type { CSSResultGroup } from "lit";
import { LitElement, css, html } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import {
  consumeEntityState,
  consumeLocalize,
} from "../../../common/decorators/consume-context-entry";
import type { HASSDomEvent } from "../../../common/dom/fire_event";
import { fireEvent } from "../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../common/translations/localize";
import "../../../components/ha-svg-icon";
import { formattersContext } from "../../../data/context";
import type { HomeAssistantFormatters } from "../../../types";

@customElement("hui-card-visibility-edit-mode")
export class HuiCardVisibilityEditMode extends LitElement {
  @property({ attribute: false }) public itemId!: string;

  @property({ type: Boolean, reflect: true, attribute: "item-hidden" })
  public itemHidden = false;

  @state()
  @consumeLocalize()
  private _localize!: LocalizeFunc;

  @state()
  @consumeEntityState({ entityIdPath: ["itemId"] })
  private _stateObj?: HassEntity | null;

  @state()
  @consume({ context: formattersContext, subscribe: true })
  private _formatters!: HomeAssistantFormatters;

  protected render() {
    const name = this._stateObj
      ? this._formatters.formatEntityName(this._stateObj)
      : this.itemId;
    return html`
      <div class="card-wrapper" inert><slot></slot></div>
      <button
        type="button"
        class="control"
        aria-label=${this._localize(
          `ui.components.items-display-editor.${this.itemHidden ? "show" : "hide"}`,
          { label: name }
        )}
        @click=${this._toggle}
      >
        <ha-svg-icon
          .path=${this.itemHidden ? mdiEyeOff : mdiEye}
        ></ha-svg-icon>
      </button>
    `;
  }

  private _toggle(): void {
    fireEvent(this, "item-visibility-changed", {
      id: this.itemId,
      hidden: !this.itemHidden,
    });
  }

  static styles: CSSResultGroup = css`
    :host {
      display: block;
      position: relative;
      height: 100%;
      border-radius: var(--ha-card-border-radius, var(--ha-border-radius-lg));
    }
    .card-wrapper {
      height: 100%;
    }
    :host([item-hidden]) .card-wrapper {
      opacity: 0.8;
    }
    :host([item-hidden])::after {
      content: "";
      position: absolute;
      inset: 0;
      border: 2px dotted var(--secondary-text-color);
      border-radius: inherit;
      pointer-events: none;
    }
    .control {
      position: absolute;
      inset: 0;
      z-index: 1;
      display: flex;
      align-items: flex-end;
      justify-content: flex-end;
      margin: 0;
      padding: var(--ha-space-2);
      border: none;
      background: none;
      border-radius: inherit;
      cursor: pointer;
      color: var(--primary-text-color);
    }
    .control:hover ha-svg-icon {
      background: var(--ha-color-fill-neutral-normal-hover);
    }
    .control:focus-visible {
      outline: 2px solid var(--primary-color);
    }
    .control ha-svg-icon {
      display: flex;
      padding: var(--ha-space-1);
      border-radius: var(--ha-border-radius-circle);
      background: var(--secondary-background-color);
      box-shadow: var(--ha-box-shadow-s);
      --mdc-icon-size: 20px;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "hui-card-visibility-edit-mode": HuiCardVisibilityEditMode;
  }
  interface HTMLElementEventMap {
    "item-visibility-changed": HASSDomEvent<
      HASSDomEvents["item-visibility-changed"]
    >;
  }
  interface HASSDomEvents {
    "item-visibility-changed": { id: string; hidden: boolean };
  }
}
