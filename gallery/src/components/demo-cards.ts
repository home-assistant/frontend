import type { PropertyValues } from "lit";
import { html, css, LitElement } from "lit";
import { customElement, property, state } from "lit/decorators";
import "../../../src/components/ha-switch";
import { handleAction } from "../../../src/panels/lovelace/common/handle-action";
import type { HomeAssistant } from "../../../src/types";
import "./demo-card";
import type { DemoCardConfig } from "./demo-card";
import "../ha-demo-options";

@customElement("demo-cards")
class DemoCards extends LitElement {
  @property({ attribute: false }) public configs!: DemoCardConfig[];

  @property({ attribute: false }) public hass!: HomeAssistant;

  @state() private _showConfig = false;

  protected firstUpdated(changedProps: PropertyValues<this>) {
    super.firstUpdated(changedProps);
    // Handles card actions like the app's action mixin
    this.addEventListener("hass-action", (ev) => {
      ev.stopPropagation();
      const node = (ev.composedPath()[0] as HTMLElement | undefined) ?? this;
      handleAction(node, this.hass, ev.detail.config, ev.detail.action);
    });
  }

  render() {
    return html`
      <ha-demo-options>
        <ha-switch @change=${this._showConfigToggled}>Show config</ha-switch>
      </ha-demo-options>
      <div id="container">
        <div class="cards">
          ${this.configs.map(
            (config) => html`
              <demo-card
                .config=${config}
                .showConfig=${this._showConfig}
                .hass=${this.hass}
              ></demo-card>
            `
          )}
        </div>
      </div>
    `;
  }

  private _showConfigToggled(ev) {
    this._showConfig = ev.target.checked;
  }

  static styles = css`
    .cards {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
    }
    demo-card {
      margin: 16px 16px 32px;
    }
    ha-switch {
      margin-right: 16px;
    }
    #container {
      background-color: var(--primary-background-color);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "demo-cards": DemoCards;
  }
}
