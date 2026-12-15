import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import { consumeLocalize } from "../../../../../../common/decorators/consume-context-entry";
import { fireEvent } from "../../../../../../common/dom/fire_event";
import type { LocalizeFunc } from "../../../../../../common/translations/localize";
import type { HaCheckbox } from "../../../../../../components/ha-checkbox";
import { SecurityClass } from "../../../../../../data/zwave_js";

import "../../../../../../components/ha-alert";
import "../../../../../../components/ha-checkbox";

@customElement("zwave-js-add-node-grant-security-classes")
export class ZWaveJsAddNodeGrantSecurityClasses extends LitElement {
  @state() @consumeLocalize() private _localize!: LocalizeFunc;

  @property() public error?: string;

  @property({ attribute: false }) public securityClassOptions!: SecurityClass[];

  @property({ attribute: false })
  public selectedSecurityClasses: SecurityClass[] = [];

  render() {
    return html`
      ${
        this.error
          ? html`<ha-alert alert-type="error"> ${this.error} </ha-alert>`
          : nothing
      }
      <p>
        ${this._localize(
          "ui.panel.config.zwave_js.add_node.grant_security_classes.description"
        )}
      </p>
      <div class="flex-column">
        ${this.securityClassOptions
          .sort((a, b) => {
            // Put highest security classes at the top, S0 at the bottom
            if (a === SecurityClass.S0_Legacy) return 1;
            if (b === SecurityClass.S0_Legacy) return -1;
            return b - a;
          })
          .map(
            (securityClass) =>
              html`<ha-checkbox
                @change=${this._handleSecurityClassChange}
                .value=${securityClass.toString()}
                .checked=${this.selectedSecurityClasses.includes(securityClass)}
              >
                <b
                  >${this._localize(
                    `ui.panel.config.zwave_js.security_classes.${SecurityClass[securityClass]}.title`
                  )}</b
                >
                <div class="secondary">
                  ${this._localize(
                    `ui.panel.config.zwave_js.security_classes.${SecurityClass[securityClass]}.description`
                  )}
                </div>
              </ha-checkbox>`
          )}
      </div>
    `;
  }

  private _handleSecurityClassChange(ev: CustomEvent) {
    const checkbox = ev.currentTarget as HaCheckbox;
    const securityClass = Number(checkbox.value);
    if (
      checkbox.checked &&
      !this.selectedSecurityClasses.includes(securityClass)
    ) {
      fireEvent(this, "value-changed", {
        value: [...this.selectedSecurityClasses, securityClass],
      });
    } else if (!checkbox.checked) {
      fireEvent(this, "value-changed", {
        value: this.selectedSecurityClasses.filter(
          (val) => val !== securityClass
        ),
      });
    }
  }

  static styles = css`
    ha-alert {
      display: block;
      margin-bottom: 16px;
    }
    .flex-column {
      display: flex;
      flex-direction: column;
      gap: var(--ha-space-4);
    }
    .secondary {
      color: var(--secondary-text-color);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "zwave-js-add-node-grant-security-classes": ZWaveJsAddNodeGrantSecurityClasses;
  }
}
