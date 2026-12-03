import type { ContextType } from "@lit/context";
import { css, html, LitElement, nothing } from "lit";
import { customElement, state } from "lit/decorators";
import { consume } from "../../../common/decorators/consume";
import type { LocalizeKeys } from "../../../common/translations/localize";
import "../../../components/ha-button";
import "../../../components/ha-dialog";
import "../../../components/ha-dialog-footer";
import "../../../components/ha-domain-icon";
import { internationalizationContext } from "../../../data/context";
import { DialogMixin } from "../../../dialogs/dialog-mixin";
import type { DiscoveredDeviceDialogParams } from "./show-dialog-discovered-device";
import {
  discoveryDetails,
  discoverySource,
} from "./show-dialog-discovered-device";

@customElement("dialog-discovered-device")
class DialogDiscoveredDevice extends DialogMixin<DiscoveredDeviceDialogParams>(
  LitElement
) {
  @state()
  @consume({ context: internationalizationContext, subscribe: true })
  private _i18n!: ContextType<typeof internationalizationContext>;

  @state() private _ignoring = false;

  protected render() {
    if (!this.params) {
      return nothing;
    }
    const { flow, title, integrationName } = this.params;
    const localize = this._i18n.localize;
    const details = discoveryDetails(flow);

    return html`
      <ha-dialog open .headerTitle=${integrationName}>
        <div class="device">
          <ha-domain-icon
            brand-fallback
            .domain=${flow.handler}
          ></ha-domain-icon>
          <div>
            <div class="name">${title}</div>
            <div class="secondary">
              ${localize(
                `ui.panel.config.integrations.discovered_view.source.${discoverySource(flow)}` as LocalizeKeys
              )}
            </div>
          </div>
        </div>
        <p>
          ${localize(
            "ui.panel.config.integrations.discovered_device.description",
            { integration: integrationName }
          )}
        </p>
        <dl>
          <dt>
            ${localize(
              "ui.panel.config.integrations.discovered_device.integration"
            )}
          </dt>
          <dd>${integrationName}</dd>
          ${
            details.length
              ? html`<dt>
                    ${localize(
                      "ui.panel.config.integrations.discovered_device.details"
                    )}
                  </dt>
                  <dd class="code">${details.join(" · ")}</dd>`
              : nothing
          }
        </dl>
        <ha-dialog-footer slot="footer">
          ${
            this.params.ignore
              ? html`<ha-button
                  appearance="plain"
                  slot="secondaryAction"
                  .loading=${this._ignoring}
                  @click=${this._ignore}
                >
                  ${localize("ui.panel.config.integrations.ignore.ignore")}
                </ha-button>`
              : nothing
          }
          <ha-button slot="primaryAction" @click=${this._add}>
            ${localize("ui.common.add")}
          </ha-button>
        </ha-dialog-footer>
      </ha-dialog>
    `;
  }

  private async _add() {
    const add = this.params!.add;
    await this.closeDialog();
    add();
  }

  private async _ignore() {
    this._ignoring = true;
    try {
      await this.params!.ignore!();
    } finally {
      this._ignoring = false;
    }
    this.closeDialog();
  }

  static styles = css`
    .device {
      display: flex;
      align-items: center;
      gap: var(--ha-space-4);
    }
    ha-domain-icon {
      display: flex;
      --mdc-icon-size: 48px;
      flex: none;
    }
    .name {
      font-size: var(--ha-font-size-xl);
      font-weight: var(--ha-font-weight-medium);
    }
    .secondary {
      color: var(--ha-color-text-secondary);
    }
    p {
      margin: var(--ha-space-4) 0;
    }
    dl {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: var(--ha-space-2) var(--ha-space-4);
      margin: 0;
      padding: var(--ha-space-3) var(--ha-space-4);
      border-radius: var(--ha-border-radius-lg);
      background-color: var(--ha-color-fill-neutral-quiet-resting);
    }
    dt {
      color: var(--ha-color-text-secondary);
    }
    dd {
      margin: 0;
    }
    .code {
      font-family: var(--ha-font-family-code);
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    "dialog-discovered-device": DialogDiscoveredDevice;
  }
}
